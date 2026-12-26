// The proposed fixes 01-08: applied together to a throwaway copy, built there, then checked against the bugs. The repo itself is not changed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyPatches, appWorld, loggerWorld, queuePage, read, recalcPage, refuseCache, root, suite, timelineCore, LECS, WIDGETS, widgetDate } from '../../../test/audit/helpers.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-fixes-'));
process.on('exit', () => { fs.rmSync(dir, { recursive: true, force: true }); });
for (const p of ['src', 'gas', 'scripts', 'widgets', 'test', 'tsconfig.json', 'package.json', 'build_pwa.mjs']) fs.cpSync(path.join(root, p), path.join(dir, p), { recursive: true });
fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
const patches = fs.readdirSync(path.join(root, 'drafts/jan2027/fixes')).filter((f) => /^0[1-68].*\.patch$/.test(f)).sort();
execFileSync('git', ['apply', ...patches.map((p) => path.join(root, 'drafts/jan2027/fixes', p))], { cwd: dir, stdio: 'pipe' });
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'], { cwd: dir, stdio: 'pipe' }); // fails on any type error
execFileSync(process.execPath, ['scripts/build-server.mjs'], { cwd: dir, stdio: 'pipe' });
const fixed = (now, o) => appWorld(now, { ...o, base: dir });
const page = read('gas/AppScript.html', dir);
const NIGHT = '2026-12-20T01:30';

await suite('proposed fixes', {
  'all seven app patches apply and build': () => { assert.equal(patches.length, 7); },
  '01: a blank, text or broken B10 no longer re-prices locked days; blank days are still locked': () => {
    for (const bad of ["''", "'30 Nov'", "'#REF!'"]) {
      const w = fixed(NIGHT);
      w.lockTo('2026-12-20');
      w.setSummary(4, 9);
      w.setSummary(10, bad);
      w.setCell('2026-12-08', 22, ''); w.setCell('2026-12-08', 23, '');
      assert.equal(w.lockTo('2026-12-20').lockedRows, 1, bad);
      assert.deepEqual(w.lock('2026-12-07'), [4, 1]);
      assert.deepEqual(w.lock('2026-12-08'), [9, 1]);
    }
  },
  '02: after the lock the next load shows the new B10 at once': () => {
    const w = fixed(NIGHT);
    w.run(`(() => { const s = __books.AFM_BOOK.getSheetByName('Lock backup') || __books.AFM_BOOK.insertSheet('Lock backup'); const own = s.appendRow; let once = true;
      s.appendRow = function (r) { if (once) { once = false; getAppState({ apiKey: '1234' }); } return own.call(this, r); }; return 1; })()`);
    w.lockTo('2026-12-20');
    assert.equal(w.call('getAppState').planConfig.newHoursFromISO, '2026-12-20');
  },
  '03: recalc after 1 AM loads the new day instead of jumping back': () => {
    const p = recalcPage(page, '2026-12-27T01:01', '2026-12-26');
    p.go('recalcTimetableFromNow_()');
    assert.deepEqual([p.go('tlLoad_().anchor'), p.go('reloads')], [null, 1]);
    const same = recalcPage(page, '2026-12-27T00:30', '2026-12-26');
    same.go('recalcTimetableFromNow_()');
    assert.deepEqual([same.go('tlLoad_().anchor.atMin'), same.go('reloads')], [1470, 0]);
  },
  '03: no two timetable blocks overlap, at any time and position': () => {
    const build = timelineCore(page);
    let n = 0;
    for (const startMin of [300, 390, 780, 1260]) for (const breakMin of [0, 15, 45]) for (const lunchMin of [0, 60]) for (let atMin = startMin; atMin < 1700; atMin += 37) for (let posHrs = 0; posHrs < 4; posHrs += 0.25) {
      const tl = build({ lectures: LECS, startPosHrs: 0, curPosHrs: posHrs, startMin, breakMin, lunchStartMin: 810, lunchMin, target: { kind: 'hrs', hrs: 4 }, anchor: { atMin, posHrs }, nowMin: atMin });
      const what = JSON.stringify({ startMin, breakMin, lunchMin, atMin, posHrs });
      tl.blocks.forEach((b, i) => { if (i) assert.ok(b.startMin >= tl.blocks[i - 1].endMin - 1e-6, what); });
      const lecs = tl.blocks.filter((b) => b.kind === 'lec');
      assert.ok(Math.abs(lecs.reduce((s, b) => s + b.endMin - b.startMin, 0) - 240) < 1e-6, 'all four hours are there: ' + what);
      n++;
    }
    assert.ok(n > 5000);
  },
  '04: both widgets have the right study day around the clock': () => {
    for (const f of WIDGETS) for (const [t, d] of [['00:30', '25'], ['00:59', '25'], ['01:00', '26'], ['04:20', '26'], ['06:29', '26'], ['12:00', '26'], ['23:59', '26']]) {
      assert.equal(widgetDate(read(f, dir), `2026-12-26T${t}`), `2026-12-${d}`, t);
    }
  },
  '05: a refused copy costs only speed: the app loads, Life data included': () => {
    for (const part of ['life_data_feed', 'APPSTATE']) {
      const w = fixed('2026-12-06T10:00'), ref = appWorld('2026-12-06T10:00').call('getAppState');
      w.run(refuseCache(part));
      assert.deepEqual(w.call('getAppState'), ref, part);
    }
  },
  '06: a Google outage keeps the save in the queue; a real refusal still goes to Sync Issues': async () => {
    const pwa = read('build_pwa.mjs', dir);
    for (const res of [{ status: 503, text: '' }, { status: 429, text: '' }, { status: 200, text: '<html>quota</html>' }]) {
      const q = queuePage(page, pwa, res);
      await q.flush();
      assert.deepEqual([q.queued(), q.rejected()], [['2026-12-26'], []], JSON.stringify(res));
    }
    const q = queuePage(page, pwa, { status: 200, text: JSON.stringify({ ok: false, error: 'Read-only mode: owner PIN required.' }) });
    await q.flush();
    assert.deepEqual(q.rejected(), ['2026-12-26']);
  },
  '08: Off back to Normal after the lock gets the target back, at the rate of today': () => {
    const w = fixed(NIGHT), D = '2026-12-08';
    w.call('setDayMode', { targetISO: D, mode: 'off' });
    w.lockTo('2026-12-20');
    assert.deepEqual(w.lock(D), [0, 0]);
    w.setSummary(4, 9);
    w.call('setDayMode', { targetISO: D, mode: 'normal' });
    assert.deepEqual(w.lock(D), [9, 1]);
    const b = w.backups().at(-1);
    assert.deepEqual([b[1], b[2], b[3], b[4], b[6], b[7]], ['relockDay_', D, 0, 0, 9, 1]);
    assert.equal(w.b10(), '2026-12-20', 'the lock date does not move');
    assert.deepEqual([w.lock('2026-12-07'), w.lock('2026-12-09')], [[4, 1], [4, 1]], 'other locked days are not touched');
  },
  '08: Off or WFH after the lock is taken over too, from both buttons, and Undo works': () => {
    const w = fixed(NIGHT), D = '2026-12-08';
    w.lockTo('2026-12-20');
    w.call('setDayMode', { targetISO: D, mode: 'wfh', lecHrs: 7, revHrs: 2 });
    assert.deepEqual(w.lock(D), [7, 2]);
    w.call('setDayMode', { targetISO: D, mode: 'off' });
    assert.deepEqual(w.lock(D), [0, 0]);
    const w2 = fixed(NIGHT);
    w2.lockTo('2026-12-20');
    const E = '2026-12-19', rain = w2.call('saveEndOfDay', { targetISO: E, isRain: true, clientTs: Date.parse(NIGHT + ':00+05:30'), clientMutationId: 'r1', allowHistoricalEdit: true });
    assert.deepEqual(w2.lock(E), [0, 0]);
    const m = rain.lastWriteMeta;
    w2.call('saveEndOfDay', { ...m.priorSnapshot, expectedRowRevision: m.rowRevision, clientTs: Date.parse(NIGHT + ':00+05:30') + 5000, clientMutationId: 'r2', allowHistoricalEdit: true });
    assert.notDeepEqual(w2.lock(E), [0, 0], 'Undo brings the target back');
  },
  '08: a normal save, the same mode again or a day not locked yet never changes a lock': () => {
    const w = fixed(NIGHT), D = '2026-12-18';
    w.lockTo('2026-12-20');
    const before = w.lock(D), rows = w.backups().length;
    assert.deepEqual(before, [4, 1]);
    w.setSummary(4, 9); w.setSummary(5, 9); w.setSummary(6, 9);
    w.call('setDayMode', { targetISO: D, mode: 'normal' });
    w.call('saveEndOfDay', { targetISO: D, notes: 'n', isDone: true, clientTs: Date.parse(NIGHT + ':00+05:30'), clientMutationId: 's1', allowHistoricalEdit: true });
    w.call('setDayMode', { targetISO: '2026-12-20', mode: 'off' });
    assert.deepEqual(w.lock(D), before);
    assert.deepEqual(w.lock('2026-12-20'), ['', '']);
    assert.equal(w.backups().length, rows);
  },
  '08: FR days work the same and never touch AFM': () => {
    const w = fixed('2027-01-19T01:30', { fr: true }), D = '2027-01-18';
    w.run('autoCloseDay_()');
    const afm = w.lock('2026-12-07'), rows = w.backups().length;
    w.setNow('2027-01-20T10:00');
    w.call('setDayMode', { subject: 'FR', targetISO: D, mode: 'off' });
    assert.deepEqual(w.lock(D, 'FR'), [0, 0]);
    assert.deepEqual([w.lock('2026-12-07'), w.backups().length], [afm, rows]);
  },
  '01: old numbers already in W/X for days to come are replaced, never taken for locked days': () => {
    const w = fixed('2026-12-07T01:42');
    for (const d of ['2026-12-06', '2026-12-07', '2026-12-08']) { w.setCell(d, 22, 7); w.setCell(d, 23, 0); }
    for (const night of ['2026-12-07', '2026-12-08', '2026-12-09']) { w.setNow(night + 'T01:42'); w.run('autoCloseDay_()'); }
    assert.deepEqual([w.lock('2026-12-07'), w.lock('2026-12-08')], [[4, 1], [4, 1]]);
  },
  '07 Logger: missing sleep is reported, and the same event_id can bring it later': () => {
    const { 'Logger.gs': src } = applyPatches({ 'Logger.gs': read('test/audit/fixtures/Logger.v13.1.2.gs') }, ['drafts/jan2027/fixes/07-logger-say-when-sleep-is-missing.patch']);
    const w = loggerWorld([src]), D = '2027-01-10';
    const first = w.post({ date: D, steps: 5, sleep_intervals: [], event_id: 'm' });
    assert.deepEqual([first.ok, first.warning], [true, 'no_overnight_sleep']);
    const good = { date: D, steps: 5, sleep_intervals: [{ start: '2027-01-10 00:30', end: '2027-01-10 08:00', stage: 'core' }], event_id: 'm' };
    assert.equal('warning' in w.post(good), false);
    assert.equal(w.cell(D, 'sleep_overnight_min'), '450');
    assert.equal(w.post(good).action, 'duplicate_event');
    assert.equal(w.post({ date: D, steps: 5, sleep_intervals: [], event_id: 'm' }).warning, 'no_overnight_sleep');
    assert.equal(w.cell(D, 'sleep_overnight_min'), '450', 'a later empty copy never erases the night');
  },
  '07 fits together with the append_log patch, in either order': () => {
    const src = { 'Logger.gs': read('test/audit/fixtures/Logger.v13.1.2.gs') }, a = 'drafts/jan2027/fixes/07-logger-say-when-sleep-is-missing.patch', b = 'drafts/jan2027/append-log/Logger.append_log.patch';
    assert.equal(applyPatches(src, [a, b])['Logger.gs'], applyPatches(src, [b, a])['Logger.gs']);
  }
});
