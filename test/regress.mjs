// v13.4.5 regression tests: day locks, Off / Normal after the lock, timetable recalc after 1 AM, widget date, offline queue. node test/regress.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const PIN = '1234';
const at = (s) => Date.parse(s + ':00+05:30');
const plain = (v) => JSON.parse(JSON.stringify(v));

/** The app's server (gas/Code.gs) over the synthetic AFM (and FR) workbooks. */
function appWorld(now, { fr = false, through = '2026-12-06' } = {}) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), ctx);
  ctx.__NOW = at(now);
  vm.runInContext(`__buildWorld(${JSON.stringify({ variant: 'A', lifeVariant: 'A', loggedThroughISO: through, lifeThroughISO: through })}); __props.API_KEY = '${PIN}';`, ctx);
  if (fr) vm.runInContext(`__buildFrBook({ days: '2027-01-17' })`, ctx);
  vm.runInContext(read('gas/Code.gs'), ctx);
  const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((${code}) ?? null)`, ctx));
  const plan = (s) => (s === 'FR' ? `__books.FR_BOOK.getSheetByName('Daily Plan')` : `__books.AFM_BOOK.getSheetByName('AFM Daily Plan')`);
  const rowJs = (iso, s) => `${plan(s)}.values.find((r) => r[0] instanceof Date && Utilities.formatDate(r[0], 'Asia/Kolkata', 'yyyy-MM-dd') === '${iso}')`;
  return {
    ctx, run,
    call: (fn, arg) => run(`${fn}(${JSON.stringify({ apiKey: PIN, ...arg })})`),
    setNow: (s) => { ctx.__NOW = at(s); },
    /** [locked lecture hrs (W), locked revision hrs (X)] */
    lock: (iso, s) => run(`${rowJs(iso, s)}.slice(22, 24)`),
    setCell: (iso, col, v, s) => run(`(${rowJs(iso, s)}[${col}] = ${JSON.stringify(v)}, 1)`),
    /** Summary column B by row number; js = a code string, so Dates can be written too. */
    setSummary: (row, js) => run(`(__books.AFM_BOOK.getSheetByName('Summary').values[${row - 1}][1] = ${js}, 1)`),
    b10: () => run(`(() => { const v = __books.AFM_BOOK.getSheetByName('Summary').values[9][1]; return v instanceof Date ? Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd') : v; })()`),
    lockTo: (iso) => run(`lockPastPlanTargets_(__books.AFM_BOOK, '${iso}', { caller: 'test' })`),
    backups: () => run(`(__books.AFM_BOOK.getSheetByName('Lock backup') || { values: [] }).values.slice(1)`)
  };
}

/** The source of one top-level function of a page script (closing brace at the function's own indent). */
function fnSource(page, name) {
  const m = new RegExp(`^( *)function ${name}\\(`, 'm').exec(page);
  if (!m) throw new Error('function not found: ' + name);
  const end = page.indexOf(`\n${m[1]}}`, m.index);
  return page.slice(m.index, end + m[1].length + 2);
}

/** Four 1-hour lectures A..D. */
const LECS = ['A', 'B', 'C', 'D'].map((code, i) => ({ code, topic: code, concepts: '', startHrs: i, durHrs: 1, endHrs: i + 1 }));

/** The page's own recalc code with a small appState, localStorage and clock. */
function recalcPage(page, now, todayISO) {
  const src = ['getIstStudyDayISO', 'getIstNowMins', 'tlParseHHMM_', 'tlLoad_', 'tlSave_', 'tlPositions_', 'recalcTimetableFromNow_', 'resetTimetableAnchor_'].map((n) => fnSource(page, n)).join('\n');
  const ctx = vm.createContext({});
  vm.runInContext(`
    var RealDate = Date, NOW = ${at(now)}, store = {}, toasts = [], reloads = 0;
    Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
    var localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
    var TIMELINE_KEY = 't', TL_DEFAULTS_ = { startMin: 390, breakMin: 15, lunchStartMin: 810, lunchMin: 60 };
    var tlClampInt_ = (v, lo, hi, d) => { const n = Math.round(Number(v)); return isFinite(n) && v !== '' && v !== null && v !== undefined ? Math.max(lo, Math.min(hi, n)) : d; };
    var appState = { todayISO: '${todayISO}', basePrevCumHrs: 2, overall: { watchedHrs: 3 }, lectures: ${JSON.stringify(LECS)}, todayStopLec: 'C', todayStopTimeHrs: 1 };
    function renderTimetable_() {} function showToast(s) { toasts.push(s); } function loadFromSheet() { reloads++; }
    ${src}`, ctx);
  return { go: (code) => plain(vm.runInContext(`(${code}) ?? null`, ctx)), setNow: (s) => { ctx.NOW = at(s); } };
}
const WIDGETS = ['widgets/07a_AFM_WC27_Widget_iPhone_v12.5.js', 'widgets/07b_AFM_WC27_Widget_iPad_v12.5.js'];

/** What a widget's own getTodayIstISO() answers on a phone set to India time. */
function widgetDate(src, now) {
  const ctx = vm.createContext({});
  vm.runInContext(`var RealDate = Date; Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(${at(now)}); } getTimezoneOffset() { return -330; } };`, ctx);
  return vm.runInContext(`${fnSource(src, 'getTodayIstISO')}; getTodayIstISO()`, ctx);
}

/** flushOfflineQueue() from the page over the real google.script.run stand-in of the installed app (build_pwa.mjs), with one queued save. */
function queuePage(page, pwaBuild, response) {
  const from = pwaBuild.indexOf('const gasRpcShim = `<script>'), to = pwaBuild.indexOf('</script>`', from);
  const shim = vm.runInNewContext(pwaBuild.slice(from, to).replace('const gasRpcShim = `<script>', '`') + '`', { GAS_RPC_URL: 'https://example.invalid/exec', JSON });
  const ctx = vm.createContext({ setTimeout, clearTimeout, AbortController, URLSearchParams });
  const names = ['getOfflineQueueMap', 'setOfflineQueueMap', 'getRejectedQueueMap', 'setRejectedQueueMap', 'flushOfflineQueue'];
  vm.runInContext(`
    var store = {}, sent = 0, res = ${JSON.stringify(response)};
    var localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    var window = this; window.location = { search: '' }; window.prompt = () => null;
    var fetch = async () => { sent++; if (res.networkError) throw new TypeError('Load failed'); return { ok: res.status === 200, status: res.status, text: async () => res.text }; };
    ${shim}
    var OFFLINE_Q_KEY = 'q', REJECTED_Q_KEY = 'r', SUBJECT_ = 'AFM', serverSubjectOk_ = true, offlineFlushInFlight = false, appState = {}, lastSyncTs = 0;
    function hasGasRun() { return true; } function captureUiModeReadToken_() { return {}; } function applyIncomingAppState_(d) { appState = d; }
    function getLocalApiKey() { return '1234'; } function nextMutationId_() { return 'x'; }
    function updateUndoSnapshotFromWriteMeta_() {} function saveLocalCache() {} function renderAll() {} function updateHealthUI() {}
    ${names.map((n) => fnSource(page, n)).join('\n')}
    setOfflineQueueMap({ '2026-12-26': { targetISO: '2026-12-26', clientMutationId: 'm1' } });`, ctx);
  return {
    flush: async () => { vm.runInContext('flushOfflineQueue()', ctx); for (let i = 0; i < 50 && vm.runInContext('offlineFlushInFlight', ctx); i++) await new Promise((r) => setTimeout(r, 5)); },
    queued: () => plain(vm.runInContext('Object.keys(getOfflineQueueMap())', ctx)),
    rejected: () => plain(vm.runInContext('Object.keys(getRejectedQueueMap())', ctx)),
    sent: () => ctx.sent
  };
}

const NIGHT = '2026-12-20T01:30', W = 22, X = 23;
const page = read('gas/AppScript.html'), pwa = read('build_pwa.mjs');

/** Like the real AFM sheet: W/X already hold old numbers (7 / 0) for every day still to come. */
function prefilled(now, opts) {
  const w = appWorld(now, opts);
  w.run(`(() => { for (const r of __books.AFM_BOOK.getSheetByName('AFM Daily Plan').values) if (r[0] instanceof Date && Utilities.formatDate(r[0], 'Asia/Kolkata', 'yyyy-MM-dd') >= '2026-11-30') { r[${W}] = 7; r[${X}] = 0; } return 1; })()`);
  return w;
}
const save = (w, o) => w.call('saveEndOfDay', { allowHistoricalEdit: true, ...o });

const tests = {
  'locks: old numbers filled in for days to come are replaced, night after night': () => {
    const w = prefilled('2026-12-07T01:42');
    for (const [night, iso] of [['2026-12-07', '2026-12-06'], ['2026-12-08', '2026-12-07'], ['2026-12-09', '2026-12-08'], ['2026-12-10', '2026-12-09']]) {
      w.setNow(night + 'T01:42');
      w.run('autoCloseDay_()');
      assert.notDeepEqual(w.lock(iso), [7, 0], iso);
      assert.equal(w.b10(), night);
    }
    assert.deepEqual([w.lock('2026-12-07'), w.lock('2026-12-09'), w.lock('2026-12-10')], [[4, 1], [4, 1], [7, 0]], 'locked, locked, still to come');
  },
  'locks: a blank, text, broken or moved-back B10 never re-prices a locked day, and the next days still lock': () => {
    for (const make of [appWorld, prefilled]) for (const bad of ["''", "'30 Nov'", "'#REF!'", 'new Date(2026, 11, 1)']) {
      const w = make(NIGHT);
      w.lockTo('2026-12-20');
      const before = ['2026-12-01', '2026-12-07', '2026-12-18'].map((d) => w.lock(d));
      w.setSummary(4, 9); // the weekday rate has gone up since
      w.setSummary(10, bad);
      w.setNow('2026-12-23T01:42');
      w.lockTo('2026-12-23');
      assert.deepEqual(['2026-12-01', '2026-12-07', '2026-12-18'].map((d) => w.lock(d)), before, bad);
      assert.deepEqual(w.lock('2026-12-21'), [9, 1], bad);
      assert.equal(w.b10(), '2026-12-23');
    }
  },
  'locks: the history is read as text or as real dates, and a far date in it is ignored': () => {
    const w = prefilled(NIGHT);
    w.lockTo('2026-12-20');
    w.run(`(() => { const s = __books.AFM_BOOK.getSheetByName('Lock backup'); s.values.forEach((r, i) => { if (i && typeof r[8] === 'string') { const [y, m, d] = r[8].split('-').map(Number); r[8] = new Date(y, m - 1, d); } });
      s.appendRow(['', 'x', '2026-12-19', 1, 1, '2027-12-01', 1, 1, '2027-12-01']); return 1; })()`);
    w.setSummary(4, 9); w.setSummary(10, "''");
    w.setNow('2026-12-22T01:42');
    w.lockTo('2026-12-22');
    assert.deepEqual([w.lock('2026-12-07'), w.lock('2026-12-21')], [[4, 1], [9, 1]]);
  },
  'day off: Off back to Normal after the lock gets the rate of today, with a backup row': () => {
    for (const make of [appWorld, prefilled]) {
      const w = make(NIGHT), D = '2026-12-08';
      w.call('setDayMode', { targetISO: D, mode: 'off' });
      w.lockTo('2026-12-20');
      assert.deepEqual(w.lock(D), [0, 0]);
      w.setSummary(4, 9);
      w.call('setDayMode', { targetISO: D, mode: 'normal' });
      assert.deepEqual(w.lock(D), [9, 1]);
      const b = w.backups().at(-1);
      assert.deepEqual([b[1], b[2], b[3], b[4], b[6], b[7]], ['relockDay_', D, 0, 0, 9, 1]);
      assert.equal(w.b10(), '2026-12-20');
      assert.deepEqual([w.lock('2026-12-07'), w.lock('2026-12-09')], [[4, 1], [4, 1]], 'other days are not touched');
    }
  },
  'day off: Off, WFH and the rain button after the lock, and Undo': () => {
    const w = prefilled(NIGHT), D = '2026-12-08', E = '2026-12-18';
    w.lockTo('2026-12-20');
    w.call('setDayMode', { targetISO: D, mode: 'wfh', lecHrs: 7, revHrs: 2 });
    assert.deepEqual(w.lock(D), [7, 2]);
    w.call('setDayMode', { targetISO: D, mode: 'off' });
    assert.deepEqual(w.lock(D), [0, 0]);
    const m = save(w, { targetISO: E, isRain: true, clientTs: at(NIGHT), clientMutationId: 'r1' }).lastWriteMeta;
    assert.deepEqual(w.lock(E), [0, 0]);
    save(w, { ...m.priorSnapshot, expectedRowRevision: m.rowRevision, clientTs: at(NIGHT) + 5000, clientMutationId: 'r2' });
    assert.deepEqual(w.lock(E), [4, 1]);
  },
  'day off: a normal save, the same mode again, today and days to come never touch W/X or the backup tab': () => {
    for (const make of [appWorld, prefilled]) {
      const w = make(NIGHT), D = '2026-12-18', days = [D, '2026-12-20', '2026-12-24'];
      w.lockTo('2026-12-20');
      const before = days.map((d) => w.lock(d)), rows = w.backups().length;
      assert.deepEqual(before[0], [4, 1]);
      w.setSummary(4, 9);
      w.call('setDayMode', { targetISO: D, mode: 'normal' });
      save(w, { targetISO: D, notes: 'n', isDone: true, clientTs: at(NIGHT), clientMutationId: 's1' });
      for (const d of days.slice(1)) for (const mode of ['off', 'normal']) w.call('setDayMode', { targetISO: d, mode });
      assert.deepEqual(days.map((d) => w.lock(d)), before);
      assert.equal(w.backups().length, rows);
    }
  },
  'day off: FR days work the same and never touch AFM': () => {
    const w = appWorld('2027-01-19T01:30', { fr: true }), D = '2027-01-18';
    w.run('autoCloseDay_()');
    const afm = w.lock('2026-12-07'), was = w.lock(D, 'FR');
    w.setNow('2027-01-20T10:00');
    w.call('setDayMode', { subject: 'FR', targetISO: D, mode: 'off' });
    assert.deepEqual(w.lock(D, 'FR'), [0, 0]);
    w.call('setDayMode', { subject: 'FR', targetISO: D, mode: 'normal' });
    assert.deepEqual([w.lock(D, 'FR'), w.lock('2026-12-07')], [was, afm]);
  },
  'timetable: recalc past 1 AM on yesterday\'s screen loads the new day; 12:30 AM still counts as the same night': () => {
    const p = recalcPage(page, '2026-12-27T01:01', '2026-12-26');
    p.go('recalcTimetableFromNow_()');
    assert.deepEqual([p.go('tlLoad_().anchor'), p.go('reloads')], [null, 1]);
    const same = recalcPage(page, '2026-12-27T00:30', '2026-12-26');
    same.go('recalcTimetableFromNow_()');
    assert.deepEqual([same.go('tlLoad_().anchor.atMin'), same.go('reloads')], [1470, 0]);
  },
  'timetable: recalc when ahead of the plan never overlaps blocks and keeps every hour': () => {
    const ctx = vm.createContext({});
    vm.runInContext(page.slice(page.indexOf('// ===== v13.4.0 TIMELINE CORE'), page.indexOf('// ===== end TIMELINE CORE =====')) + '\nthis.build = buildTimeline_;', ctx);
    for (const startMin of [300, 390, 780]) for (const lunchMin of [0, 60]) for (let atMin = startMin; atMin < 1700; atMin += 61) for (let posHrs = 0; posHrs < 4; posHrs += 0.25) {
      const tl = plain(ctx.build({ lectures: LECS, startPosHrs: 0, curPosHrs: posHrs, startMin, breakMin: 15, lunchStartMin: 810, lunchMin, target: { kind: 'hrs', hrs: 4 }, anchor: { atMin, posHrs }, nowMin: atMin }));
      const what = JSON.stringify({ startMin, lunchMin, atMin, posHrs });
      tl.blocks.forEach((b, i) => { if (i) assert.ok(b.startMin >= tl.blocks[i - 1].endMin - 1e-6, what); });
      assert.ok(Math.abs(tl.blocks.filter((b) => b.kind === 'lec').reduce((s, b) => s + b.endMin - b.startMin, 0) - 240) < 1e-6, what);
    }
  },
  'widgets: the study day is right around the clock': () => {
    for (const f of WIDGETS) for (const [t, d] of [['00:30', '25'], ['00:59', '25'], ['01:00', '26'], ['04:20', '26'], ['06:29', '26'], ['12:00', '26'], ['23:59', '26']]) {
      assert.equal(widgetDate(read(f), `2026-12-26T${t}`), `2026-12-${d}`, t);
    }
  },
  'offline queue: a Google outage keeps the save queued; a real refusal goes to Sync Issues': async () => {
    for (const res of [{ status: 503, text: '' }, { status: 429, text: '' }, { status: 200, text: '<html>quota</html>' }, { networkError: true }]) {
      const q = queuePage(page, pwa, res);
      await q.flush();
      assert.deepEqual([q.queued(), q.rejected()], [['2026-12-26'], []], JSON.stringify(res));
    }
    const q = queuePage(page, pwa, { status: 200, text: JSON.stringify({ ok: false, error: 'Read-only mode: owner PIN required.' }) });
    await q.flush();
    assert.deepEqual([q.queued(), q.rejected()], [[], ['2026-12-26']]);
  }
};

let bad = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { await fn(); console.log('✓ ' + name); } catch (e) { bad++; console.log(`✗ ${name}\n   ${String(e.stack).split('\n').slice(0, 14).join('\n   ')}`); }
}
console.log(bad ? `${bad} of ${Object.keys(tests).length} regression tests fail` : `all ${Object.keys(tests).length} regression tests pass`);
process.exit(bad ? 1 : 0);
