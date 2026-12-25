// AFM WC 27 and FR WC 27 must never mix: reads, saves, saved data, caches and the nightly jobs. node test/subjects.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const PIN = '1234';
const at = (s) => Date.parse(s + ':00+05:30');

function world({ now, fr = {}, afmThrough = '2026-12-06' }) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), ctx);
  ctx.__NOW = at(now);
  const life = { variant: 'A', lifeVariant: 'A', loggedThroughISO: afmThrough, lifeThroughISO: afmThrough };
  vm.runInContext(`__buildWorld(${JSON.stringify(life)}); __props.API_KEY = '${PIN}';`, ctx);
  if (fr) vm.runInContext(`__buildFrBook(${JSON.stringify(fr)})`, ctx);
  vm.runInContext(read('gas/Code.gs'), ctx);
  const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((${code}) ?? null)`, ctx));
  return {
    run,
    call: (fn, arg) => run(`${fn}(${JSON.stringify({ apiKey: PIN, ...arg })})`),
    book: (id) => run(`__books.${id}.sheets.map((s) => [s.name, s.values])`),
    props: () => run('__props'),
    setNow: (s) => { ctx.__NOW = at(s); }
  };
}
const diffKeys = (a, b) => Object.keys(b).filter((k) => a[k] !== b[k]);
const log = (iso, stopLec, extra) => ({ targetISO: iso, stopLec, stopTime: '0:30:00', revisedTill: '', notes: '', isDone: true, clientTs: at(iso + 'T20:00'), clientMutationId: 'm1', ...extra });

const tests = {
  'AFM reply is the same whether FR is connected or not, and carries no subject': () => {
    const now = '2026-12-06T10:00';
    const without = world({ now, fr: null }).call('getAppState'), withFr = world({ now }).call('getAppState');
    assert.deepEqual(withFr, without);
    assert.equal('subject' in withFr, false);
  },
  'FR reads its own sheet: 273 lectures, 377.3h, 11 matches, starts after 27_2': () => {
    const s = world({ now: '2027-01-16T08:00' }).call('getAppState', { subject: 'FR' });
    assert.equal(s.subject, 'FR');
    assert.equal(s.lectures.length, 273);
    assert.equal(s.lectures.at(-1).code, '131_5');
    assert.equal(s.overall.mainSyllabusHrs, 377.3);
    assert.equal(s.overall.watchedHrs, 77.86);
    assert.equal(s.studyStats.goal.lecLeftHrs, 299.4);
    assert.equal(s.fixtures.length, 11);
    assert.deepEqual(s.fixtures.map((f) => f.status).slice(0, 4), ['WON', 'WON', 'LIVE', 'UPCOMING']);
    assert.ok(Math.abs(s.fixtures.at(-1).endHrs - 377.3) < 0.01, 'the last match ends with the syllabus');
    assert.ok(s.fixtures.every((f) => f.hrs > 10 && f.hrs < 55), 'every match ends on a real lecture (no 15h fallback)');
    assert.deepEqual(s.warnings, []);
  },
  'FR lectures from before the plan (1_1 to 27_2) are watched, but never pending revision, pace or score': () => {
    const s = world({ now: '2027-01-16T08:00' }).call('getAppState', { subject: 'FR' });
    assert.equal(s.overall.watchedHrs, 77.86);
    assert.equal(s.overall.openHrs, 77.86);
    assert.equal(s.overall.revDebtMins, 0);
    assert.equal(s.studyStats.oldestUnrevCode, '');
    assert.equal(s.quantStats.littlesLaw.revDebtHrs, 0);
    assert.equal(s.guardrails.revisionLock.active, false);
    assert.equal(s.studyStats.goal.revTotalHrs, 99.8); // (377.3 - 77.86) / 3, not 125.8
    assert.equal(s.studyStats.goal.revLeftHrs, 99.8);
    assert.equal(s.studyStats.goal.needPerDay, 3.6); // was 3.8
    assert.equal(s.studyStats.ptsBreakdown.rev, 20); // was 0
    assert.equal(s.studyStats.worm.target, 477.1);
    assert.equal(s.coachCards.some((c) => c.id === 'rev_aging'), false);
  },
  'FR day one: its own lectures and revision count, nothing from before': () => {
    const w = world({ now: '2027-01-16T21:00' });
    w.call('saveEndOfDay', { subject: 'FR', ...log('2027-01-16', '29_2', { stopTime: '0:07:33', revisedTill: '29_1' }) });
    w.setNow('2027-01-17T08:00');
    const s = w.call('getAppState', { subject: 'FR' }), day = s.v1146.backlogLedger.find((r) => r.iso === '2027-01-16');
    assert.equal(day.lecActual, 3.5);
    assert.equal(day.revActual, 1.1); // 28_1 to 29_1 = 3.37h of lectures / 3; was 0
    assert.equal(day.revBacklog, 0);
    assert.equal(s.liveMatch.innings[0].runs, 21); // was 193
    assert.equal(s.liveMatch.runs, 193); // the match total still counts every hour watched
    assert.equal(s.quantStats.spi, 0.51); // (3.5 + 1.12) / 9; was 12
    assert.equal(s.studyStats.goal.revLeftHrs, 98.7);
    assert.ok(s.disciplineIndex.L < 1, 'revision behind plan shows: the old 26h is not counted as done');
  },
  'FR: "Revised till" a lecture from before the plan moves nothing': () => {
    const w = world({ now: '2027-01-18T21:00', fr: { days: '2027-01-17' } });
    const before = w.call('getAppState', { subject: 'FR' }).overall;
    for (const code of ['5_1', '27_2']) {
      const s = w.call('saveEndOfDay', { subject: 'FR', ...log('2027-01-18', '31_1', { revisedTill: code, clientMutationId: code, confirmBackwards: true }) });
      assert.equal(s.overall.revisedLectureHrs, before.revisedLectureHrs, code);
      assert.equal(s.todayRevDoneMins, 0, code);
    }
  },
  'AFM starts at 1_1, so it has no opening hours': () => {
    assert.equal('openHrs' in world({ now: '2026-12-06T10:00' }).call('getAppState').overall, false);
  },
  'FR lectures past sheet row 220 can be logged': () => {
    const w = world({ now: '2027-03-22T21:00', fr: { days: '2027-03-21' } });
    const s = w.call('saveEndOfDay', { subject: 'FR', ...log('2027-03-22', '129_1') });
    assert.equal(s.todayStopLec, '129_1');
    assert.equal(s.liveMatch.id, 11);
  },
  'an FR save writes only the FR sheet and FR_ keys': () => {
    const w = world({ now: '2027-01-18T21:00', fr: { days: '2027-01-17' } });
    const afm = w.book('AFM_BOOK'), life = w.book('LIFE_BOOK'), p0 = w.props();
    const s = w.call('saveEndOfDay', { subject: 'FR', ...log('2027-01-18', '31_1') });
    assert.equal(s.subject, 'FR');
    assert.equal(s.todayStopLec, '31_1');
    assert.deepEqual(w.book('AFM_BOOK'), afm);
    assert.deepEqual(w.book('LIFE_BOOK'), life);
    const changed = diffKeys(p0, w.props());
    assert.ok(changed.length > 0 && changed.every((k) => k.startsWith('FR_')), changed.join());
  },
  'an AFM save (with or without a subject) never touches FR': () => {
    for (const subject of [undefined, 'AFM']) {
      const w = world({ now: '2026-12-07T21:00' });
      const fr = w.book('FR_BOOK'), p0 = w.props();
      w.call('saveEndOfDay', { subject, ...log('2026-12-07', w.run('__lecList[70].code'), { confirmBackwards: true }) });
      assert.deepEqual(w.book('FR_BOOK'), fr);
      assert.ok(diffKeys(p0, w.props()).every((k) => !k.startsWith('FR_')));
    }
  },
  'the same day saved in both subjects is not a conflict, and FR undo leaves AFM alone': () => {
    const w = world({ now: '2027-01-05T21:00', fr: { start: '2027-01-01', days: '2027-01-04' }, afmThrough: '2027-01-04' });
    w.call('saveEndOfDay', { ...log('2027-01-05', w.run('__lecList.at(-1).code'), { clientTs: at('2027-01-05T21:00'), confirmBackwards: true }) });
    const afm = w.book('AFM_BOOK');
    const s = w.call('saveEndOfDay', { subject: 'FR', ...log('2027-01-05', '35_1', { clientTs: at('2027-01-05T20:00') }) });
    const prior = s.lastWriteMeta;
    assert.equal(s.todayStopLec, '35_1');
    const u = w.call('saveEndOfDay', { subject: 'FR', ...prior.priorSnapshot, expectedRowRevision: prior.rowRevision, clientMutationId: 'u1', clientTs: at('2027-01-05T21:00') });
    assert.equal(u.todayStopLec, '');
    assert.deepEqual(w.book('AFM_BOOK'), afm);
  },
  'switching back and forth never serves the other subject from a cache': () => {
    const w = world({ now: '2027-01-05T10:00', fr: { start: '2027-01-01', days: '2027-01-04' }, afmThrough: '2027-01-04' });
    const a1 = w.call('getAppState'), f1 = w.call('getAppState', { subject: 'FR' });
    const a2 = w.call('getAppState'), f2 = w.call('getAppState', { subject: 'FR' });
    assert.deepEqual(a2, a1);
    assert.deepEqual(f2, f1);
    assert.notEqual(a1.lectures.length, f1.lectures.length);
    assert.equal('subject' in w.run(`getAppState('${PIN}')`), false, 'an old client (PIN only) after an FR call still gets AFM');
  },
  'modes are kept per subject': () => {
    const w = world({ now: '2027-01-05T10:00', fr: { start: '2027-01-01' } });
    w.call('saveUiModes', { subject: 'FR', scenarioMode: 'backlog' });
    assert.equal(w.call('getAppState', { subject: 'FR' }).uiModes.scenario.mode, 'backlog');
    assert.equal(w.call('getAppState').uiModes.scenario.mode, 'normal');
  },
  'weekend mode in FR changes only the FR row': () => {
    const w = world({ now: '2027-01-17T09:00', fr: {} });
    const afm = w.book('AFM_BOOK');
    w.call('setDayMode', { subject: 'FR', targetISO: '2027-01-17', mode: 'off' });
    assert.deepEqual(w.book('AFM_BOOK'), afm);
    assert.equal(w.run(`__books.FR_BOOK.getSheetByName('Daily Plan').values[5][18]`), 'Y');
  },
  'FR not connected: a clear error, nothing written, and never the AFM sheet': () => {
    const w = world({ now: '2027-01-05T21:00', fr: null });
    const afm = w.book('AFM_BOOK'), p0 = w.props();
    assert.throws(() => w.call('getAppState', { subject: 'FR' }), /FR sheet not connected yet: set FR_SPREADSHEET_ID/);
    assert.throws(() => w.call('saveEndOfDay', { subject: 'FR', ...log('2027-01-05', '29_1') }), /not connected/);
    assert.deepEqual(w.book('AFM_BOOK'), afm);
    assert.deepEqual(w.props(), p0);
  },
  'not connected: a friend without the PIN is told so, other errors stay hidden': () => {
    const w = world({ now: '2027-01-05T10:00', fr: null });
    const post = (body) => JSON.parse(w.run(`doPost({ postData: { contents: ${JSON.stringify(JSON.stringify(body))} } }).text`));
    assert.match(post({ fn: 'getAppState', args: [{ subject: 'FR' }] }).error, /^FR sheet not connected yet/);
    assert.equal(post({ fn: 'getAppState', args: [{ subject: 'DT' }] }).error, 'Request failed.');
  },
  'an edited FR lecture shows on the next open; AFM keeps its cache': () => {
    const w = world({ now: '2027-01-18T10:00', fr: { days: '2027-01-17' } });
    w.call('getAppState', { subject: 'FR' });
    w.run(`(__books.FR_BOOK.getSheetByName('Lectures').values[3][6] = __timeCell(3), 1)`);
    assert.equal(w.call('getAppState', { subject: 'FR', forceFresh: true }).lectures[0].durHrs, 3);
  },
  'an edited FR lecture also shows on an ordinary open, once the 3-minute quick copy is gone': () => {
    const w = world({ now: '2027-01-18T10:00', fr: { days: '2027-01-17' } });
    w.call('getAppState', { subject: 'FR' });
    w.run(`(__books.FR_BOOK.getSheetByName('Lectures').values[3][6] = __timeCell(3), 1)`);
    w.run(`(Object.keys(__cache).filter((k) => /APPSTATE_\\d/.test(k)).forEach((k) => { delete __cache[k]; }), 1)`); // 3 minutes later
    assert.equal(w.call('getAppState', { subject: 'FR' }).lectures[0].durHrs, 3);
  },
  'a save made while a load is reading the sheet is never hidden by an old quick copy': () => {
    for (const force of [false, true]) {
      const w = world({ now: '2027-01-18T21:00', fr: { days: '2027-01-17' } });
      w.run(`(function () { // the save lands right after the load has read the Daily Plan
        const real = __Range.prototype.getValues; let armed = true;
        __Range.prototype.getValues = function () {
          const v = real.call(this);
          if (armed && this.sheet.name === 'Daily Plan') { armed = false; __Range.prototype.getValues = real;
            saveEndOfDay({ subject: 'FR', apiKey: __props.API_KEY, targetISO: '2027-01-18', stopLec: '35_1', stopTime: '0:20:00', clientTs: Date.now(), clientMutationId: 'm1' }); }
          return v;
        };
        return 1;
      })()`);
      w.call('getAppState', { subject: 'FR', forceFresh: force });
      assert.equal(w.call('getAppState', { subject: 'FR' }).todayStopLec, '35_1', force ? 'full re-read' : 'ordinary load');
    }
  },
  'a save in the split second while a load stores its quick copy: neither the reply nor the next open shows old numbers': () => {
    const save = `saveEndOfDay({ subject: 'FR', apiKey: __props.API_KEY, targetISO: '2027-01-18', stopLec: '35_1', stopTime: '0:20:00', clientTs: Date.now(), clientMutationId: 'm1' })`;
    const isCopy = String.raw`/APPSTATE_\d/.test(k)`;
    const a = world({ now: '2027-01-18T21:00', fr: { days: '2027-01-17' } });
    a.run(`(function () { const get = CacheService.getScriptCache; let armed = true; // the whole save lands between the check and the put
      CacheService.getScriptCache = function () { const c = get(), put = c.put; c.put = function (k, v, s) { if (armed && ${isCopy}) { armed = false; ${save}; } return put.call(c, k, v, s); }; return c; }; return 1; })()`);
    a.call('getAppState', { subject: 'FR' });
    assert.equal(a.call('getAppState', { subject: 'FR' }).todayStopLec, '35_1', 'next open');
    const b = world({ now: '2027-01-18T21:00', fr: { days: '2027-01-17' } });
    b.run(`(function () { const old = JSON.stringify(getAppState({ subject: 'FR', apiKey: __props.API_KEY })); // an old copy appears right after the write
      const get = CacheService.getScriptCache, flush = SpreadsheetApp.flush; let step = 0;
      SpreadsheetApp.flush = function () { step = 1; return flush(); };
      CacheService.getScriptCache = function () { const c = get(), g = c.get; c.get = function (k) { if (step === 1 && ${isCopy}) { step = 2; return old; } return g.call(c, k); }; return c; }; return 1; })()`);
    assert.equal(b.run(save).todayStopLec, '35_1', 'reply to the save');
  },
  'a new FR daily rate never changes past days: the 1 AM job has locked them': () => {
    const w = world({ now: '2027-01-20T01:10', fr: { days: '2027-01-19' }, afmThrough: '2027-01-04' });
    const locked = () => w.run(`__books.FR_BOOK.getSheetByName('Daily Plan').values.slice(4, 8).map((r) => [r[22], r[23]])`);
    w.run('autoCloseDay_()');
    assert.deepEqual(locked(), [[3.5, 5.5], [3, 5], [5, 0], [5, 0]]);
    w.run(`(__books.FR_BOOK.getSheetByName('Summary').values[3][1] = 6, 1)`);
    w.setNow('2027-01-21T01:10');
    w.run('autoCloseDay_()');
    assert.deepEqual(locked(), [[3.5, 5.5], [3, 5], [5, 0], [5, 0]]);
  },
  'the sheet audit covers both subjects': () => {
    const w = world({ now: '2027-01-18T10:00', fr: { days: '2027-01-17' } });
    w.run(`(__activeEmail = __ownerEmail, 1)`);
    w.run(`(__books.FR_BOOK.getSheetByName('Summary').values[12][1] = '#REF!', 1)`);
    w.run('runLiveAudits()');
    assert.match(w.props().FR_LAST_ONEDIT_ERROR, /Error sweep FAILED/);
    assert.equal(w.props().LAST_ONEDIT_ERROR, undefined);
  },
  'an unknown subject is refused before anything is written': () => {
    const w = world({ now: '2026-12-07T21:00' });
    const afm = w.book('AFM_BOOK');
    assert.throws(() => w.call('saveEndOfDay', { subject: 'DT', ...log('2026-12-07', '1_1') }), /Unknown subject/);
    assert.deepEqual(w.book('AFM_BOOK'), afm);
  },
  'FR needs the PIN to save, and the friend view stays private': () => {
    const w = world({ now: '2027-01-18T21:00', fr: { days: '2027-01-17' } });
    const fr = w.book('FR_BOOK');
    assert.throws(() => w.run(`saveEndOfDay(${JSON.stringify({ subject: 'FR', ...log('2027-01-18', '31_1') })})`), /owner PIN required/);
    assert.deepEqual(w.book('FR_BOOK'), fr);
    const f = w.run(`getAppState({ subject: 'FR' })`);
    assert.equal(f.subject, 'FR');
    assert.equal(f.readOnly, true);
    assert.equal(f.lifeData, null);
  },
  'the 1 AM job closes both; a broken FR sheet never stops AFM': () => {
    const ok = world({ now: '2027-01-05T01:10', fr: { start: '2027-01-01', days: '2027-01-04' }, afmThrough: '2027-01-04' });
    ok.run('autoCloseDay_()');
    assert.equal(ok.run(`__books.FR_BOOK.getSheetByName('Daily Plan').values[7][10]`), 'Yes');
    assert.ok(ok.props().LAST_AUTOCLOSE_TS && ok.props().FR_LAST_AUTOCLOSE_TS);
    const bad = world({ now: '2027-01-05T01:10', fr: { start: '2027-01-01' }, afmThrough: '2027-01-04' });
    bad.run(`(__props.FR_SPREADSHEET_ID = 'GONE')`);
    bad.run('autoCloseDay_()');
    assert.ok(bad.props().LAST_AUTOCLOSE_TS);
    assert.match(bad.props().FR_LAST_ONEDIT_ERROR, /FR_SPREADSHEET_ID/);
    assert.equal(bad.props().LAST_ONEDIT_ERROR, undefined);
  },
  'the weekly backup saves one file per subject': () => {
    const w = world({ now: '2027-01-18T02:10', fr: { days: '2027-01-17' } });
    w.run('weeklyBackupCsv_()');
    assert.deepEqual(w.run('__files.map((f) => f.name)'), ['AFM_Daily_Plan_2027-01-18.csv', 'FR_Daily_Plan_2027-01-18.csv']);
  },
  'the widget still gets AFM': () => {
    const w = world({ now: '2026-12-06T10:00' });
    const j = w.run(`doGet({ parameter: { api: '1', k: '${PIN}' } }).text`);
    assert.equal(JSON.parse(j).score, w.call('getAppState').liveMatch.runs + '-' + w.call('getAppState').liveMatch.wickets);
  },
  'FR works before its first day and after its last': () => {
    for (const now of ['2026-12-22T12:00', '2027-06-01T12:00']) {
      const s = world({ now, fr: { days: now > '2027' ? '2027-04-01' : '' } }).call('getAppState', { subject: 'FR' });
      assert.equal(s.outOfPlanRange, true);
      assert.equal(s.lectures.length, 273);
      assert.ok(!('error' in (s.life ?? {})), JSON.stringify(s.life));
    }
  }
};

let bad = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('✓ ' + name); } catch (e) { bad++; console.log(`✗ ${name}\n   ${String(e.message).split('\n').slice(0, 12).join('\n   ')}`); }
}
console.log(bad ? `${bad} of ${Object.keys(tests).length} subject tests failed` : `all ${Object.keys(tests).length} subject tests pass`);
process.exit(bad ? 1 : 0);
