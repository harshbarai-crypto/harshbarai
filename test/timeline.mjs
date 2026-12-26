// v13.4.0 Today's Timetable: the pure timeline core from gas/AppScript.html, run as is. node test/timeline.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const page = read('gas/AppScript.html');
const from = page.indexOf('// ===== v13.4.0 TIMELINE CORE'), to = page.indexOf('// ===== end TIMELINE CORE =====');
assert.ok(from > 0 && to > from, 'timeline core block found in gas/AppScript.html');
const ctx = vm.createContext({});
vm.runInContext(page.slice(from, to) + '\nthis.buildTimeline_ = buildTimeline_;', ctx);
const build = (inp) => JSON.parse(JSON.stringify(ctx.buildTimeline_(inp)));

/** Lectures in course order from [code, hours] pairs. */
function lecList(pairs) {
  let t = 0;
  return pairs.map(([code, dur]) => { const l = { code, topic: 'Topic ' + code, concepts: '', startHrs: t, durHrs: dur, endHrs: t + dur }; t += dur; return l; });
}
const L = lecList([['1_1', 1], ['1_2', 1.5], ['2_1', 0.5], ['2_2', 2], ['3_1', 1.25], ['3_2', 0.75]]);
const base = { lectures: L, startPosHrs: 0, curPosHrs: 0, startMin: 390, breakMin: 15, lunchStartMin: 810, lunchMin: 60, target: { kind: 'hrs', hrs: 3 }, anchor: null, nowMin: null };
const run = (over) => build({ ...base, ...over });
const shape = (tl) => tl.blocks.map((b) => (b.kind === 'lec' ? `${b.code}${b.cont ? '+' : ''}@${Math.round(b.startMin)}-${Math.round(b.endMin)}` : `${b.kind}@${Math.round(b.startMin)}-${Math.round(b.endMin)}`));
const lecs = (tl) => tl.blocks.filter((b) => b.kind === 'lec');
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

/** Chronological, no overlaps, nothing inside lunch, positions continuous, minutes add up. */
function assertSound(tl, inp) {
  const L0 = inp.lunchStartMin, L1 = inp.lunchStartMin + inp.lunchMin;
  for (let i = 1; i < tl.blocks.length; i++) assert.ok(tl.blocks[i].startMin >= tl.blocks[i - 1].endMin - 1e-6, `block ${i} starts before the one before ends`);
  const ls = lecs(tl);
  for (const b of ls) {
    assert.ok(b.endMin >= b.startMin && !(inp.lunchMin > 0 && b.startMin < L1 - 1e-6 && b.endMin > L0 + 1e-6), `${b.code} runs into lunch`);
    near(b.endMin - b.startMin, (b.posEndHrs - b.posStartHrs) * 60, `${b.code} minutes = video minutes at 1.0x`);
  }
  for (let i = 1; i < ls.length; i++) near(ls[i].posStartHrs, ls[i - 1].posEndHrs, 'positions continue');
  if (ls.length) { near(ls[0].posStartHrs, tl.startPosHrs, 'starts at today\'s position'); near(ls.at(-1).posEndHrs, tl.endPosHrs, 'ends at the target'); near(ls.at(-1).cumMin, tl.lecMin, 'cumulative = total'); }
}

const tests = {
  'Partial first lecture: resumes mid-lecture, then a break, then the next lecture': () => {
    const tl = run({ startPosHrs: 0.5, curPosHrs: 0.5, target: { kind: 'hrs', hrs: 2 } });
    assert.deepEqual(shape(tl), ['1_1@390-420', 'break@420-435', '1_2@435-525']);
    const [a] = lecs(tl);
    near(a.resumeAtHrs, 0.5, 'resume at 30 min into 1_1');
    near(tl.lecMin, 120, '2h of lectures');
    assert.equal(tl.stopCode, '1_2');
    assertSound(tl, base);
  },
  'Breaks only between lectures (none before the first or after the last); 0 min = none': () => {
    const tl = run({ target: { kind: 'hrs', hrs: 4.25 } }); // 1_1, 1_2, 2_1, part of 2_2
    assert.equal(tl.blocks.filter((b) => b.kind === 'break').length, 3);
    assert.equal(tl.blocks[0].kind, 'lec');
    assert.equal(tl.blocks.at(-1).kind, 'lec');
    assert.equal(run({ breakMin: 0, target: { kind: 'hrs', hrs: 4.25 } }).blocks.filter((b) => b.kind === 'break').length, 0);
    near(lecs(tl).at(-1).posEndHrs, 4.25, 'the last lecture is cut at the target');
  },
  'Lunch window splits a lecture at its start and the rest continues after it': () => {
    const inp = { startMin: 720, lunchStartMin: 780, lunchMin: 60, target: { kind: 'hrs', hrs: 2 }, lectures: lecList([['A', 2]]) };
    const tl = run(inp);
    assert.deepEqual(shape(tl), ['A@720-780', 'lunch@780-840', 'A+@840-900']);
    assert.equal(lecs(tl)[1].cont, true);
    assertSound(tl, { ...base, ...inp });
  },
  'A piece under 10 min before lunch waits: the lecture starts after lunch': () => {
    const tl = run({ startMin: 775, lunchStartMin: 780, target: { kind: 'hrs', hrs: 1 }, lectures: lecList([['A', 1]]) });
    assert.deepEqual(shape(tl), ['break@775-780', 'lunch@780-840', 'A@840-900']);
  },
  'A break that reaches lunch ends there, and no extra break after lunch': () => {
    const tl = run({ startMin: 710, lunchStartMin: 780, target: { kind: 'hrs', hrs: 2 }, lectures: lecList([['A', 1], ['B', 1]]) });
    assert.deepEqual(shape(tl), ['A@710-770', 'break@770-780', 'lunch@780-840', 'B@840-900']);
  },
  'Start inside lunch = lunch first; start after lunch or lectures done before it = no lunch': () => {
    assert.deepEqual(shape(run({ startMin: 800, lunchStartMin: 780, target: { kind: 'hrs', hrs: 1 }, lectures: lecList([['A', 1]]) })), ['lunch@800-840', 'A@840-900']);
    assert.deepEqual(shape(run({ startMin: 900, target: { kind: 'hrs', hrs: 1 }, lectures: lecList([['A', 1]]) })), ['A@900-960']);
    assert.equal(run({ target: { kind: 'hrs', hrs: 2.5 } }).blocks.some((b) => b.kind === 'lunch'), false);
    assert.equal(run({ lunchMin: 0, startMin: 720, target: { kind: 'hrs', hrs: 3 } }).blocks.some((b) => b.kind === 'lunch'), false);
  },
  'Stop at lecture: ends with that lecture; already passed = nothing; beyond the list = capped': () => {
    const tl = run({ startPosHrs: 0.5, target: { kind: 'lec', code: '2_1' } });
    assert.equal(tl.stopCode, '2_1');
    near(tl.endPosHrs, 3, 'end of 2_1');
    assert.deepEqual(lecs(tl).map((b) => b.code), ['1_1', '1_2', '2_1']);
    const passed = run({ startPosHrs: 2.6, target: { kind: 'lec', code: '1_2' } });
    assert.equal(passed.targetPassed, true);
    assert.equal(passed.blocks.length, 0);
    const capped = run({ startPosHrs: 6, target: { kind: 'hrs', hrs: 5 } });
    assert.equal(capped.capped, true);
    near(capped.endPosHrs, 7, 'last lecture end');
    assert.equal(run({ target: { kind: 'lec', code: 'NOPE' } }).targetMissing, true);
  },
  'Status from the logged stop: done / live (now) / next; all done at the end': () => {
    const st = (cur) => lecs(run({ curPosHrs: cur, target: { kind: 'hrs', hrs: 3 } })).map((b) => b.status);
    assert.deepEqual(st(0), ['next', 'todo', 'todo']);
    assert.deepEqual(st(1.2), ['done', 'live', 'next']);
    assert.deepEqual(st(1), ['done', 'next', 'todo'], 'exactly at a lecture end: the next one is up next');
    const end = run({ curPosHrs: 3, target: { kind: 'hrs', hrs: 3 } });
    assert.equal(end.allDone, true);
    assert.equal(end.behindMin, null);
  },
  'Behind: now vs where the plan says you should be': () => {
    near(run({ curPosHrs: 0, nowMin: 540 }).behindMin, 150, 'not started at 9:00, plan started 6:30');
    near(run({ curPosHrs: 0.5, nowMin: 420 }).behindMin, 0, 'half of 1_1 done at 7:00 = on time');
    near(run({ curPosHrs: 1, nowMin: 455 }).behindMin, -10, '1_1 (1h) done at 7:35, 1_2 starts 7:45 = 10 min early');
  },
  'Recalc from now: done part keeps its planned times, the rest flows from now': () => {
    const plan = run({ curPosHrs: 1.5, target: { kind: 'hrs', hrs: 3 } });
    const tl = run({ curPosHrs: 1.5, anchor: { atMin: 600, posHrs: 1.5 }, nowMin: 600, target: { kind: 'hrs', hrs: 3 } });
    assert.equal(tl.anchored, true);
    assert.deepEqual(shape(tl), ['1_1@390-450', 'break@450-465', '1_2@465-495', '1_2@600-660', 'break@660-675', '2_1@675-705']);
    assert.deepEqual(lecs(tl).map((b) => b.status), ['done', 'done', 'next', 'todo']);
    near(tl.behindMin, 0, 'on time right after the recalc');
    assert.ok(tl.finishMin > plan.finishMin, 'finish moves later');
    assertSound(tl, base);
  },
  'Recalc from now respects a lunch still ahead, and never shows lunch twice': () => {
    const tl = run({ curPosHrs: 1, anchor: { atMin: 760, posHrs: 1 }, target: { kind: 'hrs', hrs: 3 } });
    assert.deepEqual(shape(tl), ['1_1@390-450', '1_2@760-810', 'lunch@810-870', '1_2+@870-910', 'break@910-925', '2_1@925-955']);
    assert.equal(tl.blocks.filter((b) => b.kind === 'lunch').length, 1);
  },
  'A stale anchor (before today\'s start or past the target) is ignored': () => {
    assert.equal(run({ startPosHrs: 1, anchor: { atMin: 600, posHrs: 0.5 } }).anchored, false);
    assert.equal(run({ anchor: { atMin: 600, posHrs: 3 } }).anchored, false);
  },
  'Real lecture lists: AFM and FR, a 12h day with breaks and lunch, sound and fast': () => {
    const fake = vm.createContext({});
    vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), fake);
    fake.__NOW = Date.parse('2027-01-18T10:00:00+05:30');
    vm.runInContext(`__buildWorld({ variant: 'A', lifeVariant: 'none', loggedThroughISO: '2026-12-06' }); __props.API_KEY = '1234'; __buildFrBook({ days: '2027-01-17' });`, fake);
    vm.runInContext(read('gas/Code.gs'), fake);
    for (const subject of ['AFM', 'FR']) {
      const s = JSON.parse(vm.runInContext(`JSON.stringify(getAppState({ apiKey: '1234', subject: '${subject}' }))`, fake));
      const total = s.lectures.at(-1).endHrs;
      for (const startPos of [0, s.basePrevCumHrs, total - 3]) {
        const inp = { ...base, lectures: s.lectures, startPosHrs: startPos, curPosHrs: startPos + 2.3, target: { kind: 'hrs', hrs: 12 }, nowMin: 700 };
        const t0 = performance.now();
        const tl = build(inp);
        const ms = performance.now() - t0;
        assertSound(tl, inp);
        assert.ok(ms < 50, `${subject}: ${ms.toFixed(1)} ms`);
        assert.ok(lecs(tl).length > 0);
      }
    }
  }
};

let bad = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('✓ ' + name); } catch (e) { bad++; console.log(`✗ ${name}\n   ${String(e.message).split('\n').slice(0, 6).join('\n   ')}`); }
}
console.log(bad ? `${bad} of ${Object.keys(tests).length} timeline tests fail` : `all ${Object.keys(tests).length} timeline tests pass`);
process.exit(bad ? 1 : 0);
