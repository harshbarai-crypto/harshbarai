// 04_locks.ts: Summary!B10, Day off = Y, AFM / FR. "BUG" = pins today's wrong behaviour (see docs/POST_FREEZE_AUDIT.md).
import assert from 'node:assert/strict';
import { appWorld, at, suite } from './helpers.mjs';

const NIGHT = '2026-12-20T01:30'; // study day 20 Dec
const locked = () => { const w = appWorld(NIGHT); w.lockTo('2026-12-20'); return w; };
const onEdit = (w, row, old, nr = 1) => w.run(`onEdit({ range: __books.AFM_BOOK.getSheetByName('Summary').getRange(${row}, 2, ${nr}, 1), oldValue: ${JSON.stringify(old)} })`);
const saveOff = (w, iso, now) => w.call('saveEndOfDay', { targetISO: iso, isRain: true, clientTs: at(now), clientMutationId: 'm' + now });

await suite('locks', {
  'locks every day from B10 up to (not including) today, then moves B10 to today': () => {
    const w = locked();
    assert.deepEqual(w.lock('2026-11-29'), ['', ''], 'the day before B10 is left alone');
    assert.deepEqual(w.lock('2026-12-07'), [4, 1], 'Mon');
    assert.deepEqual(w.lock('2026-12-20'), ['', ''], 'today is not locked');
    assert.equal(w.b10(), '2026-12-20');
  },
  'a second run the same day changes nothing': () => {
    const w = locked(), n = w.backups().length;
    assert.equal(w.lockTo('2026-12-20').lockedRows, 0);
    assert.equal(w.backups().length, n);
  },
  'B10 never moves back when the cutoff is older': () => {
    const w = locked();
    w.lockTo('2026-12-10');
    assert.equal(w.b10(), '2026-12-20');
  },
  'every changed day has a backup row holding the old and new values': () => {
    const w = appWorld(NIGHT), { lockedRows } = w.lockTo('2026-12-20');
    const rows = w.backups().filter((r) => r[1] === 'test');
    assert.equal(rows.length, lockedRows);
    assert.deepEqual(rows.find((r) => r[2] === '2026-12-07').slice(3), ['', '', '2026-11-30', 4, 1, '2026-12-20']);
  },
  'a failed backup write stops the lock before any target or B10 changes': () => {
    const w = appWorld(NIGHT);
    w.run(`(__books.AFM_BOOK.insertSheet = () => { throw new Error('no backup tab'); }, __books.AFM_BOOK.sheets = __books.AFM_BOOK.sheets.filter((s) => s.name !== 'Lock backup'), 1)`);
    assert.throws(() => w.lockTo('2026-12-20'), /no backup tab/);
    assert.deepEqual(w.lock('2026-12-07'), ['', '']);
    assert.equal(w.b10(), '2026-11-30');
  },
  'a busy script lock stops the run and writes nothing': () => {
    const w = appWorld(NIGHT);
    w.run('(__lockOk = false, 1)');
    assert.throws(() => w.lockTo('2026-12-20'));
    assert.deepEqual(w.lock('2026-12-07'), ['', '']);
  },
  'Day off = Y locks as 0 / 0, also as "y" and with spaces around it': () => {
    for (const y of ['Y', 'y', ' Y ']) {
      const w = appWorld(NIGHT);
      w.setCell('2026-12-08', 18, y);
      w.lockTo('2026-12-20');
      assert.deepEqual(w.lock('2026-12-08'), [0, 0], JSON.stringify(y));
    }
  },
  '"Yes" or TRUE in Day off is not an off day: only Y counts': () => {
    for (const v of ['Yes', true]) {
      const w = appWorld(NIGHT);
      w.setCell('2026-12-08', 18, v);
      w.lockTo('2026-12-20');
      assert.deepEqual(w.lock('2026-12-08'), [4, 1], String(v));
    }
  },
  'Y wins over a WFH override; without Y the override is what gets locked': () => {
    const w = appWorld(NIGHT);
    for (const iso of ['2026-12-08', '2026-12-09']) { w.setCell(iso, 31, 7); w.setCell(iso, 32, 0); }
    w.setCell('2026-12-08', 18, 'Y');
    w.lockTo('2026-12-20');
    assert.deepEqual(w.lock('2026-12-08'), [0, 0]);
    assert.deepEqual(w.lock('2026-12-09'), [7, 0]);
  },
  'editing the weekday lecture rate locks the past at the old rate, not the new one': () => {
    const w = appWorld(NIGHT);
    w.setSummary(4, 9);
    onEdit(w, 4, '4');
    assert.deepEqual(w.lock('2026-12-07'), [4, 1]);
    w.lockTo('2026-12-20');
    assert.deepEqual(w.lock('2026-12-07'), [4, 1], 'and it stays so');
  },
  'a multi-cell paste over the rates locks nothing and leaves a note in Health': () => {
    const w = appWorld(NIGHT);
    onEdit(w, 4, undefined, 3);
    assert.deepEqual(w.lock('2026-12-07'), ['', '']);
    assert.match(w.run('__props').LAST_ONEDIT_ERROR ?? '', /one cell at a time/);
  },
  'blank rows, text dates and missing lock columns never crash the lock': () => {
    const w = appWorld(NIGHT);
    w.run(`(__books.AFM_BOOK.getSheetByName('AFM Daily Plan').values.splice(70, 0, [], ['', '', ''], ['note, not a date']), 1)`);
    assert.ok(w.lockTo('2026-12-20').lockedRows > 0);
    assert.deepEqual(w.lock('2026-12-18'), [4, 1], 'days after the blank rows are locked too');
    const v = appWorld(NIGHT);
    v.run(`(__books.AFM_BOOK.getSheetByName('AFM Daily Plan').values[3][22] = 'something else', 1)`);
    assert.equal(v.lockTo('2026-12-20').lockedRows, 0);
  },
  'midnight: at 00:59 yesterday is still the study day, at 01:00 the nightly run locks it': () => {
    const w = appWorld('2026-12-09T00:59');
    w.run('autoCloseDay_()');
    assert.deepEqual(w.lock('2026-12-08'), ['', '']);
    assert.deepEqual(w.lock('2026-12-07'), [4, 1]);
    w.setNow('2026-12-09T01:00');
    w.run('autoCloseDay_()');
    assert.deepEqual(w.lock('2026-12-08'), [4, 1]);
  },
  'FR: the nightly run locks FR and AFM each in its own workbook, with their own rates': () => {
    const w = appWorld('2027-01-19T01:30', { fr: true });
    w.run('autoCloseDay_()');
    const fr = w.lock('2027-01-18', 'FR');
    assert.ok(fr.every((v) => typeof v === 'number') && fr[0] + fr[1] > 0, 'FR day locked: ' + fr);
    assert.deepEqual(w.lock('2026-12-07'), [4, 1], 'AFM day keeps the AFM rate');
  },
  'FR: a Day Mode change writes only the FR workbook': () => {
    const w = appWorld('2027-01-18T10:00', { fr: true }), afm = () => w.run('__books.AFM_BOOK.sheets.map((s) => s.values)');
    const before = afm();
    w.call('setDayMode', { subject: 'FR', targetISO: '2027-01-18', mode: 'off' });
    assert.deepEqual(afm(), before);
  },
  'BUG P1-1: a blank, text or #REF! B10 re-prices days that were already locked': () => {
    for (const bad of ["''", "'30 Nov'", "'#REF!'"]) {
      const w = locked();
      w.setSummary(4, 9); // the weekday rate has gone up since
      w.setSummary(10, bad);
      assert.equal(w.lockTo('2026-12-20').lockedRows, 13, bad);
      assert.deepEqual(w.lock('2026-12-07'), [9, 1], 'should stay [4, 1]');
    }
  },
  'BUG P2-1: moving B10 forward by hand skips the days in between for good': () => {
    const w = appWorld(NIGHT);
    w.setSummary(10, `__istDate('2026-12-15')`);
    w.lockTo('2026-12-20');
    assert.deepEqual(w.lock('2026-12-07'), ['', ''], 'should be [4, 1]');
    w.lockTo('2026-12-21');
    assert.deepEqual(w.lock('2026-12-07'), ['', '']);
  },
  'BUG P1-4: Off set back to Normal after the lock keeps 0 / 0': () => {
    const w = appWorld('2026-12-08T21:00');
    w.call('setDayMode', { targetISO: '2026-12-08', mode: 'off' });
    w.setNow('2026-12-09T01:10');
    w.run('autoCloseDay_()');
    w.call('setDayMode', { targetISO: '2026-12-08', mode: 'normal' });
    w.setNow('2026-12-10T01:10');
    w.run('autoCloseDay_()');
    assert.deepEqual(w.lock('2026-12-08'), [0, 0], 'should be [4, 1]');
  },
  'BUG P1-4: a day marked off after its lock keeps its full target': () => {
    const now = '2026-12-09T08:00', w = appWorld(now);
    w.run('autoCloseDay_()');
    saveOff(w, '2026-12-08', now);
    assert.deepEqual(w.lock('2026-12-08'), [4, 1], 'should be [0, 0]');
  },
  'BUG P2-3: a load during the lock leaves the old plan in the 3-minute copy': () => {
    const w = appWorld(NIGHT);
    // another phone opens the app after the lock starts and before it has written
    w.run(`(() => { const s = __books.AFM_BOOK.getSheetByName('Lock backup') || __books.AFM_BOOK.insertSheet('Lock backup'); const own = s.appendRow; let once = true;
      s.appendRow = function (r) { if (once) { once = false; getAppState({ apiKey: '1234' }); } return own.call(this, r); }; return 1; })()`);
    w.lockTo('2026-12-20');
    assert.equal(w.call('getAppState').planConfig.newHoursFromISO, '2026-11-30', 'should be 2026-12-20');
    assert.equal(w.call('getAppState', { forceFresh: true }).planConfig.newHoursFromISO, '2026-12-20');
  }
});
