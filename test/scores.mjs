// v13.3.0 scores: Schedule and Lagging fade with k = 7, and the forecast's P50 / P80 / P95. node test/scores.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const NOW = '2026-12-06T21:00', LOGGED = '2026-12-05';

/** Yesterday's and earlier logged rows of the Daily Plan get `ahead` (hours, minus = behind) from the callback. */
function state(ahead) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), ctx);
  ctx.__NOW = Date.parse(NOW + ':00+05:30');
  vm.runInContext(`__buildWorld(${JSON.stringify({ variant: 'A', lifeVariant: 'none', loggedThroughISO: LOGGED })}); __props.API_KEY = '1234';`, ctx);
  if (ahead) {
    ctx.__ahead = ahead;
    vm.runInContext(`(function () { const rows = __books.AFM_BOOK.getSheetByName('AFM Daily Plan').values, c = rows[3].indexOf('Ahead / behind (hrs)');
      const logged = rows.slice(4).filter((r) => r[0] instanceof Date && Utilities.formatDate(r[0], 'Asia/Kolkata', 'yyyy-MM-dd') <= '${LOGGED}');
      logged.forEach((r, i) => { r[c] = __ahead(logged.length - 1 - i); }); })()`, ctx); // 0 = the last logged day
  }
  vm.runInContext(read('gas/Code.gs'), ctx);
  return JSON.parse(vm.runInContext(`JSON.stringify(getAppState({ apiKey: '1234' }))`, ctx));
}
function weekly(variant, now) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), ctx);
  ctx.__NOW = Date.parse(now + ':00+05:30');
  vm.runInContext(`__buildWorld(${JSON.stringify({ variant, lifeVariant: 'none', loggedThroughISO: now.slice(0, 10) })}); __props.API_KEY = '1234';`, ctx);
  vm.runInContext(read('gas/Code.gs'), ctx);
  return JSON.parse(vm.runInContext(`JSON.stringify(getAppState({ apiKey: '1234' }))`, ctx));
}
const lag = (ahead) => state(ahead).disciplineIndex;

const tests = {
  'Lagging: half an hour behind costs almost nothing, not everything': () => {
    const onPlan = lag(() => 0), half = lag(() => -0.5);
    assert.ok(onPlan.L - half.L > 0 && onPlan.L - half.L < 0.03, `${onPlan.L} -> ${half.L}`);
  },
  'Lagging: further behind is always lower, and never quite 0': () => {
    const L = [0, 5, 10, 25, 50, 100].map((h) => lag(() => -h).L);
    assert.deepEqual([...L].sort((a, b) => b - a), L);
    assert.ok(new Set(L).size === L.length && L.at(-1) > 0, L.join(' '));
  },
  'Lagging: one good day helps a little; the last 28 study days count, older ones do not': () => {
    const bad = lag(() => -50), oneGood = lag((ago) => (ago === 0 ? 0 : -50)), oldBad = lag((ago) => (ago < 40 ? 0 : -50)), good = lag(() => 0);
    assert.ok(oneGood.L > bad.L && oneGood.L - bad.L < 0.05, `${bad.L} -> ${oneGood.L}`);
    assert.equal(oldBad.L, good.L);
  },
  'Lagging: being ahead gives no bonus': () => assert.equal(lag(() => 20).L, lag(() => 0).L),
  'Schedule: 25 x e^(-days / 7), from today only': () => {
    for (const h of [0, 4, 9, 22, 50]) {
      const st = state(() => -h).studyStats;
      assert.equal(st.ptsBreakdown.sched, Math.round(25 * Math.exp(-st.daysBehind / 7)), `${h}h behind`);
    }
  },
  'Schedule: the table shown in the app (0, 2, 5 and 10 days = 25, 19, 12, 6)': () => {
    assert.deepEqual([0, 2, 5, 10].map((d) => Math.round(25 * Math.exp(-d / 7))), [25, 19, 12, 6]);
  },
  'Forecast: 2,000 futures, P50 <= P80 <= P95, lectures never after everything': () => {
    const m = state().quantStats.monteCarlo;
    assert.equal(m.runs, 2000);
    assert.ok(m.p50ISO <= m.p80ISO && m.p80ISO <= m.p95ISO, [m.p50ISO, m.p80ISO, m.p95ISO].join(' '));
    assert.ok(m.lecP50ISO <= m.lecP80ISO && m.lecP80ISO <= m.lecP95ISO);
    assert.ok(m.lecP50ISO <= m.p50ISO && m.lecP80ISO <= m.p80ISO && m.lecP95ISO <= m.p95ISO);
  },
  'Leak by Weekday: lecture + revision hours a day add up to the overall average': () => {
    const st = state().studyStats, days = st.dowHeatmap;
    assert.equal(days.length, 7);
    assert.ok(days.every((d) => typeof d.revAvg === 'number' && d.revAvg >= 0) && days.some((d) => d.revAvg > 0));
    const lec = days.reduce((a, d) => a + d.lecAvg * d.n, 0), rev = days.reduce((a, d) => a + d.revAvg * d.n, 0), n = days.reduce((a, d) => a + d.n, 0);
    assert.ok(lec > rev, 'lecture hours are the bigger part'); // rounding: 0.05h a day at most
    assert.ok(Math.abs((lec + rev) / n - st.overall.avg) < 0.15, `${(lec + rev) / n} vs ${st.overall.avg}`);
  },
  'Weekly Output: Mon to Sun weeks, W0 only for days before the first Monday, the last one = This Week on Form': () => {
    for (const [variant, now, first] of [['A', NOW, 1], ['B', NOW, 0], ['A', '2026-12-07T10:00', 1], ['B', '2026-10-03T10:00', 0]]) {
      const st = weekly(variant, now).studyStats, wk = st.weeklyHistory, today = now.slice(0, 10), last = wk.at(-1);
      assert.deepEqual(wk.map((w) => w.wk), wk.map((_, i) => first + i));
      for (const w of wk) {
        assert.equal(new Date(w.endISO).getUTCDay(), 0, `${w.endISO} is a Sunday`);
        if (w.wk > 0) assert.equal(new Date(w.startISO).getUTCDay(), 1, `${w.startISO} is a Monday`);
        assert.equal(w.isCurrent, w === last);
      }
      assert.ok(last.startISO <= today && last.endISO >= today);
      assert.deepEqual([last.lec, last.rev], [st.thisWeekLecHrs, st.thisWeekRevHrs]);
      if (last.wk > 0) assert.deepEqual([last.lecPlan, last.revPlan], [st.thisWeekLecTargetHrs, st.thisWeekRevTargetHrs]);
    }
  },
  'Weekly Output: the weeks add up to every lecture hour watched': () => {
    const s = weekly('A', NOW), lec = s.studyStats.weeklyHistory.reduce((a, w) => a + w.lec, 0);
    assert.ok(Math.abs(lec - s.overall.watchedHrs) < 0.6, `${lec} vs ${s.overall.watchedHrs}`); // rounding: 0.05h a week at most
  },
  'Forecast: the same day always gives the same dates': () => {
    assert.deepEqual(state().quantStats.monteCarlo, state().quantStats.monteCarlo);
  }
};
let bad = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('✓ ' + name); } catch (e) { bad++; console.log(`✗ ${name}\n   ${String(e.message).split('\n').slice(0, 5).join('\n   ')}`); }
}
console.log(bad ? `${bad} of ${Object.keys(tests).length} score tests fail` : `all ${Object.keys(tests).length} score tests pass`);
process.exit(bad ? 1 : 0);
