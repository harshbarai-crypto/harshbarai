// Today's Timetable: "Recalc from now", late nights and midnight. "BUG" = pins today's wrong behaviour.
import assert from 'node:assert/strict';
import { LECS, read, recalcPage, suite, timelineCore } from './helpers.mjs';

const build = timelineCore();
const base = { lectures: LECS, startPosHrs: 0, curPosHrs: 0, startMin: 390, breakMin: 15, lunchStartMin: 810, lunchMin: 60, target: { kind: 'hrs', hrs: 4 }, anchor: null, nowMin: null };
const run = (over) => build({ ...base, ...over });
const shape = (tl) => tl.blocks.map((b) => `${b.code ?? b.kind}@${Math.round(b.startMin)}-${Math.round(b.endMin)}`);
const lecs = (tl) => tl.blocks.filter((b) => b.kind === 'lec');
const overlaps = (tl) => tl.blocks.some((b, i) => i > 0 && b.startMin < tl.blocks[i - 1].endMin - 1e-6);

const page = read('gas/AppScript.html');

await suite('timetable', {
  'recalc when behind: done lectures keep their times, the rest flows from now': () => {
    const tl = run({ curPosHrs: 1, anchor: { atMin: 600, posHrs: 1 }, nowMin: 600 });
    assert.deepEqual(shape(tl), ['A@390-450', 'B@600-660', 'break@660-675', 'C@675-735', 'break@735-750', 'D@750-810']);
    assert.equal(tl.behindMin, 0);
    assert.equal(tl.anchored, true);
  },
  'recalc mid-lecture resumes at the exact position': () => {
    const tl = run({ curPosHrs: 1.5, anchor: { atMin: 600, posHrs: 1.5 }, nowMin: 600 });
    const b = lecs(tl).filter((x) => x.code === 'B');
    assert.deepEqual(b.map((x) => [x.posStartHrs, x.posEndHrs]), [[1, 1.5], [1.5, 2]]);
    assert.equal(b[1].resumeAtHrs, 0.5);
    assert.equal(b[1].startMin, 600);
  },
  'recalc inside lunch waits for the end of lunch': () => {
    assert.deepEqual(shape(run({ startMin: 700, curPosHrs: 1, anchor: { atMin: 820, posHrs: 1 } })).slice(1, 3), ['lunch@820-870', 'B@870-930']);
  },
  'recalc after lunch adds no second lunch': () => {
    const tl = run({ startMin: 780, curPosHrs: 1, anchor: { atMin: 1000, posHrs: 1 } });
    assert.ok(tl.blocks.filter((b) => b.kind === 'lunch').length <= 1);
    assert.ok(!overlaps(tl));
  },
  'recalc with nothing done, or before the start time, simply starts now': () => {
    const tl = run({ anchor: { atMin: 300, posHrs: 0 }, nowMin: 300 });
    assert.equal(tl.blocks[0].startMin, 300);
    assert.equal(tl.finishMin, 585);
  },
  'an anchor at or past the target, or before today, is ignored': () => {
    for (const posHrs of [4, 9, -1]) assert.equal(run({ anchor: { atMin: 600, posHrs } }).anchored, false, String(posHrs));
  },
  'late night: a plan that crosses midnight counts on past 1440 with no jump': () => {
    const tl = run({ startMin: 1380, target: { kind: 'hrs', hrs: 2 } });
    assert.deepEqual(shape(tl), ['A@1380-1440', 'break@1440-1455', 'B@1455-1515']);
  },
  'recalc at 00:30 stays on the same night: 24:30, after the evening lectures': () => {
    const p = recalcPage(page, '2026-12-27T00:30', '2026-12-26');
    p.go('recalcTimetableFromNow_()');
    assert.deepEqual(p.go('tlLoad_().anchor'), { atMin: 1470, posHrs: 3 });
    const tl = run({ startMin: 1260, curPosHrs: 2, anchor: { atMin: 1470, posHrs: 2 }, nowMin: 1470 });
    assert.ok(!overlaps(tl));
    assert.equal(tl.finishMin, 1605);
  },
  '00:59 is minute 1499, 01:00 is minute 60 of the new study day': () => {
    const p = recalcPage(page, '2026-12-27T00:59', '2026-12-26');
    assert.deepEqual([p.go('getIstNowMins().mins'), p.go('getIstStudyDayISO()')], [1499, '2026-12-26']);
    p.setNow('2026-12-27T01:00');
    assert.deepEqual([p.go('getIstNowMins().mins'), p.go('getIstStudyDayISO()')], [60, '2026-12-27']);
  },
  'a new study day drops the old anchor and target but keeps start, break and lunch': () => {
    const p = recalcPage(page, '2026-12-26T22:00', '2026-12-26');
    p.go(`tlSave_({ ...tlLoad_(), startMin: 420, breakMin: 20, hrs: 6 })`);
    p.go('recalcTimetableFromNow_()');
    p.go(`(appState.todayISO = '2026-12-27', 1)`);
    const cfg = p.go('tlLoad_()');
    assert.deepEqual([cfg.anchor, cfg.hrs, cfg.startMin, cfg.breakMin], [null, null, 420, 20]);
  },
  'Reset removes the anchor': () => {
    const p = recalcPage(page, '2026-12-26T15:00', '2026-12-26');
    p.go('recalcTimetableFromNow_()');
    p.go('resetTimetableAnchor_()');
    assert.equal(p.go('tlLoad_().anchor'), null);
  },
  'damaged saved settings fall back to the defaults': () => {
    const p = recalcPage(page, '2026-12-26T15:00', '2026-12-26');
    for (const bad of ['{oops', '"text"', 'null', JSON.stringify({ iso: '2026-12-26', startMin: 'x', breakMin: 9999, anchor: { atMin: '9' } })]) {
      p.go(`(store.t = ${JSON.stringify(bad)}, 1)`);
      const cfg = p.go('tlLoad_()');
      assert.equal(cfg.startMin, 390, bad);
      assert.equal(cfg.anchor, null, bad);
      assert.ok(cfg.breakMin <= 120);
    }
  },
  'no lectures, bad lectures or a zero target give an empty plan, never an error': () => {
    for (const over of [{ lectures: [] }, { lectures: null }, { lectures: [null, {}, { code: 'Z', startHrs: 2, endHrs: 2 }] }, { target: { kind: 'hrs', hrs: 0 } }, { target: null }]) {
      const tl = run({ anchor: { atMin: 600, posHrs: 0 }, ...over });
      assert.deepEqual(tl.blocks, []);
      assert.equal(tl.finishMin, null);
    }
  },
  'BUG P1-2: recalc after 1 AM on yesterday\'s screen jumps the plan back 24 hours': () => {
    const p = recalcPage(page, '2026-12-27T01:01', '2026-12-26');
    p.go('recalcTimetableFromNow_()');
    assert.deepEqual(p.go('tlLoad_()').anchor, { atMin: 61, posHrs: 3 }, 'minute 61, saved under 26 Dec');
    const tl = run({ startMin: 1260, curPosHrs: 2, anchor: { atMin: 61, posHrs: 2 }, nowMin: 61 });
    assert.equal(overlaps(tl), true);
    assert.deepEqual(shape(tl).slice(0, 3), ['A@1260-1320', 'B@1335-1395', 'C@61-121']);
  },
  'BUG P2-2: recalc when ahead of plan puts the next lecture on top of a done one': () => {
    const tl = run({ curPosHrs: 2, anchor: { atMin: 450, posHrs: 2 }, nowMin: 450 });
    assert.deepEqual(shape(tl).slice(0, 3), ['A@390-450', 'B@465-525', 'C@450-510']);
  }
});
