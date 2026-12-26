// v13.4.0 Day Mode on any day (AFM and FR): Normal / WFH (presets or custom L / R) / Off (Y). node test/daymode.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const PIN = '1234';
const at = (s) => Date.parse(s + ':00+05:30');
const S = 18, AF = 31, AG = 32; // Day off? (Y), Override lecture hrs, Override revision hrs (0-based columns)

function world(now, { fr = false } = {}) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), ctx);
  ctx.__NOW = at(now);
  vm.runInContext(`__buildWorld(${JSON.stringify({ variant: 'A', lifeVariant: 'A', loggedThroughISO: '2026-12-06', lifeThroughISO: '2026-12-06' })}); __props.API_KEY = '${PIN}';`, ctx);
  if (fr) vm.runInContext(`__buildFrBook({ days: '2027-01-17' })`, ctx);
  vm.runInContext(read('gas/Code.gs'), ctx);
  const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((${code}) ?? null)`, ctx));
  const call = (fn, arg) => run(`${fn}(${JSON.stringify({ apiKey: PIN, ...arg })})`);
  const sheetOf = (subject) => (subject === 'FR' ? `__books.FR_BOOK.getSheetByName('Daily Plan')` : `__books.AFM_BOOK.getSheetByName('AFM Daily Plan')`);
  /** [S, AF, AG] of the date's Daily Plan row. */
  const cells = (iso, subject) => run(`(function () {
    const rows = ${sheetOf(subject)}.values;
    const row = rows.find((r) => r[0] instanceof Date && Utilities.formatDate(r[0], 'Asia/Kolkata', 'yyyy-MM-dd') === '${iso}');
    return [row[${S}], row[${AF}], row[${AG}]];
  })()`);
  return { run, call, cells, book: (id) => run(`__books.${id}.sheets.map((s) => [s.name, s.values])`), log: () => run('__log') };
}
const noWrite = (st) => { const { dayModeWrite: _w, ...rest } = st; return rest; };

const tests = {
  'AFM weekday WFH, custom L / R: AF:AG written, S cleared, the reply is the fresh state': () => {
    const w = world('2026-12-14T10:00'); // Mon
    w.run(`(function () { const s = __books.AFM_BOOK.getSheetByName('AFM Daily Plan'); const r = s.values.findIndex((x) => x[1] === 'Mon' && x[0] instanceof Date && Utilities.formatDate(x[0], 'Asia/Kolkata', 'yyyy-MM-dd') === '2026-12-14'); s.values[r][${S}] = 'Y'; })()`);
    const st = w.call('setDayMode', { targetISO: '2026-12-14', mode: 'wfh', lecHrs: 7.5, revHrs: 1.25 });
    assert.deepEqual(w.cells('2026-12-14'), ['', 7.5, 1.25]);
    assert.deepEqual(st.dayModeWrite, { ok: true, targetISO: '2026-12-14', mode: 'wfh', lecHrs: 7.5, revHrs: 1.25 });
    assert.equal(st.todayISO, '2026-12-14');
    assert.equal(st.todayDayMode, 'wfh');
    assert.deepEqual(st.todayOverride, { lecHrs: 7.5, revHrs: 1.25 });
    assert.equal(st.todayWeekendMode, null, 'weekday: the old weekend field stays null');
    assert.deepEqual(noWrite(st), w.call('getAppState', { forceFresh: true }), 'same as a fresh load');
  },
  'AFM weekday presets 7L / 10L / 12L write 0h revision when R is left out': () => {
    const w = world('2026-12-15T10:00'); // Tue
    for (const h of [7, 10, 12]) {
      const st = w.call('setDayMode', { mode: 'wfh', lecHrs: h });
      assert.deepEqual(w.cells('2026-12-15'), ['', h, 0]);
      assert.deepEqual(st.todayOverride, { lecHrs: h, revHrs: 0 });
    }
  },
  'AFM weekday revision-only WFH: 0L / 3R keeps the 0 (not read as blank)': () => {
    const w = world('2026-12-15T10:00');
    const st = w.call('setDayMode', { mode: 'wfh', lecHrs: 0, revHrs: 3 });
    assert.deepEqual(w.cells('2026-12-15'), ['', 0, 3]);
    assert.deepEqual(st.todayOverride, { lecHrs: 0, revHrs: 3 });
    assert.equal(st.todayDayMode, 'wfh');
  },
  'AFM weekday Normal clears AF:AG and S; Off (Y) sets S and clears AF:AG': () => {
    const w = world('2026-12-16T10:00'); // Wed
    w.call('setDayMode', { mode: 'wfh', lecHrs: 10 });
    let st = w.call('setDayMode', { mode: 'off' });
    assert.deepEqual(w.cells('2026-12-16'), ['Y', '', '']);
    assert.equal(st.todayDayMode, 'off');
    assert.equal(st.todayIsPlannedOff, true);
    st = w.call('setDayMode', { mode: 'normal' });
    assert.deepEqual(w.cells('2026-12-16'), ['', '', '']);
    assert.equal(st.todayDayMode, 'normal');
    assert.deepEqual(st.todayOverride, { lecHrs: null, revHrs: null });
  },
  'Weekend keeps the 1-tap modes: WFH (5h) = 5L / 0R, plus custom L / R': () => {
    const w = world('2026-12-12T10:00'); // Sat
    let st = w.call('setDayMode', { mode: 'wfh' });
    assert.deepEqual(w.cells('2026-12-12'), ['', 5, 0]);
    assert.equal(st.todayWeekendMode, 'wfh');
    assert.equal(st.todayDayMode, 'wfh');
    st = w.call('setDayMode', { mode: 'wfh', lecHrs: 6, revHrs: 2 });
    assert.deepEqual(w.cells('2026-12-12'), ['', 6, 2]);
    assert.deepEqual(st.todayOverride, { lecHrs: 6, revHrs: 2 });
    st = w.call('setDayMode', { mode: 'off' });
    assert.equal(st.todayWeekendMode, 'off');
    st = w.call('setDayMode', { mode: 'normal' });
    assert.deepEqual(w.cells('2026-12-12'), ['', '', '']);
    assert.equal(st.todayWeekendMode, 'normal');
  },
  'Older clients: setDayMode(iso, mode, pin) still works on a weekend': () => {
    const w = world('2026-12-12T10:00');
    w.run(`setDayMode('2026-12-13', 'wfh', '${PIN}')`);
    assert.deepEqual(w.cells('2026-12-13'), ['', 5, 0]);
  },
  'Refused, nothing written: weekday WFH without hours, bad hours, 0L / 0R, bad mode, no PIN': () => {
    const w = world('2026-12-14T10:00');
    const before = w.book('AFM_BOOK');
    assert.throws(() => w.call('setDayMode', { mode: 'wfh' }), /needs lecture hours/);
    for (const lecHrs of [-1, 17, 'abc']) assert.throws(() => w.call('setDayMode', { mode: 'wfh', lecHrs }), /Invalid lecture hours/);
    assert.throws(() => w.call('setDayMode', { mode: 'wfh', lecHrs: 7, revHrs: 11 }), /Invalid revision hours/);
    assert.throws(() => w.call('setDayMode', { mode: 'wfh', lecHrs: 0, revHrs: 0 }), /use Off \(Y\)/);
    assert.throws(() => w.call('setDayMode', { mode: 'party' }), /Invalid day mode/);
    assert.throws(() => w.run(`setDayMode({ mode: 'off' })`), /Unauthorized|Read-only/);
    assert.deepEqual(w.book('AFM_BOOK'), before);
  },
  'AF:AG go in one write (side by side), S in another; no other cell is touched': () => {
    const w = world('2026-12-14T10:00');
    const n = w.log().length;
    w.call('setDayMode', { mode: 'wfh', lecHrs: 7 });
    const writes = w.log().slice(n).filter((e) => e[0] === 'setValues' || e[0] === 'setValue');
    assert.deepEqual(writes.map((e) => [e[0], e[3], e[4]]), [['setValues', AF + 1, '[[7,0]]'], ['setValue', S + 1, '""']]);
  },
  'Reload shows it: the quick copy is replaced, and a normal (cached) load sees WFH': () => {
    const w = world('2026-12-14T10:00');
    w.call('getAppState'); // fills the 3-minute quick copy with the old row
    const gen = w.run(`__cache.AFM_APPSTATE_GEN`);
    w.call('setDayMode', { mode: 'wfh', lecHrs: 12 });
    assert.notEqual(w.run(`__cache.AFM_APPSTATE_GEN`), gen, 'appStateGen bumped');
    const st = w.call('getAppState');
    assert.equal(st.todayDayMode, 'wfh');
    assert.deepEqual(st.todayOverride, { lecHrs: 12, revHrs: 0 });
  },
  'Friend view never shows the Day Mode or the override hours': () => {
    const w = world('2026-12-14T10:00');
    w.call('setDayMode', { mode: 'wfh', lecHrs: 7 });
    const friend = w.run(`getAppState({})`);
    assert.equal('todayDayMode' in friend, false);
    assert.equal('todayOverride' in friend, false);
  },
  'FR weekday: WFH custom, Normal and Off write the FR sheet only (no onEdit needed)': () => {
    const w = world('2027-01-18T10:00', { fr: true }); // Mon
    const afm = w.book('AFM_BOOK');
    let st = w.call('setDayMode', { subject: 'FR', mode: 'wfh', lecHrs: 10, revHrs: 0.5 });
    assert.deepEqual(w.cells('2027-01-18', 'FR'), ['', 10, 0.5]);
    assert.equal(st.subject, 'FR');
    assert.equal(st.todayDayMode, 'wfh');
    assert.deepEqual(st.todayOverride, { lecHrs: 10, revHrs: 0.5 });
    st = w.call('setDayMode', { subject: 'FR', mode: 'off' });
    assert.deepEqual(w.cells('2027-01-18', 'FR'), ['Y', '', '']);
    assert.equal(st.todayDayMode, 'off');
    st = w.call('setDayMode', { subject: 'FR', mode: 'normal' });
    assert.deepEqual(w.cells('2027-01-18', 'FR'), ['', '', '']);
    assert.equal(st.todayDayMode, 'normal');
    assert.deepEqual(w.book('AFM_BOOK'), afm, 'AFM untouched');
    assert.equal(w.run(`__cache.AFM_APPSTATE_GEN`) === w.run(`__cache.FR_AFM_APPSTATE_GEN`), false, 'FR bumps its own appStateGen');
  },
  'FR weekend: WFH (5h) and a custom L / R': () => {
    const w = world('2027-01-23T10:00', { fr: true }); // Sat
    w.call('setDayMode', { subject: 'FR', mode: 'wfh' });
    assert.deepEqual(w.cells('2027-01-23', 'FR'), ['', 5, 0]);
    const st = w.call('setDayMode', { subject: 'FR', mode: 'wfh', lecHrs: 4, revHrs: 4 });
    assert.deepEqual(w.cells('2027-01-23', 'FR'), ['', 4, 4]);
    assert.deepEqual(st.todayOverride, { lecHrs: 4, revHrs: 4 });
  }
};

let bad = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('✓ ' + name); } catch (e) { bad++; console.log(`✗ ${name}\n   ${String(e.message).split('\n').slice(0, 6).join('\n   ')}`); }
}
console.log(bad ? `${bad} of ${Object.keys(tests).length} day mode tests fail` : `all ${Object.keys(tests).length} day mode tests pass`);
process.exit(bad ? 1 : 0);
