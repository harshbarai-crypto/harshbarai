// v13.4.5 / v13.4.7 regression tests: day locks and rates, Off / Normal after the lock, caches, timetable recalc after 1 AM,
// loads and saves that answer late, widget date, offline queue. node test/regress.mjs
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

/** Runs a whole widget over stand-ins for Scriptable's objects. Returns the texts it shows, the URLs it asks and the files it keeps. */
async function runWidget(src, { family = 'small', param = null, answer = null, files = {}, keychain = {}, now }) {
  const texts = [], asked = [];
  const any = () => new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : k === 'addText' || k === 'drawTextInRect' ? (t) => { texts.push(String(t)); return any(); } : any()),
    set: () => true, apply: () => any(), construct: () => any()
  });
  const ctx = vm.createContext({
    args: { widgetParameter: param }, config: { widgetFamily: family, runsInWidget: true }, Script: { setWidget() {}, complete() {} },
    Keychain: { contains: (k) => k in keychain, get: (k) => keychain[k] }, Device: { isUsingDarkAppearance: () => true },
    FileManager: { local: () => ({ documentsDirectory: () => '/d', joinPath: (a, b) => a + '/' + b, writeString: (f, t) => { files[f] = t; }, fileExists: (f) => f in files, readString: (f) => files[f] }) },
    Request: class { constructor(url) { this.url = url; asked.push(url); } async loadJSON() { if (!answer) throw new Error('offline'); return answer(this.url); } }
  });
  for (const n of ['ListWidget', 'LinearGradient', 'Point', 'Size', 'Rect', 'Path', 'DrawContext', 'Color', 'Font', 'SFSymbol', 'DateFormatter']) ctx[n] = any();
  vm.runInContext(`{ const R = Date; Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(${at(now)}); } static now() { return ${at(now)}; } getTimezoneOffset() { return -330; } }; }`, ctx);
  await vm.runInContext(`(async () => {${src}\n})()`, ctx);
  return { texts, asked, files };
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

/** The page's own load and save-reply code over a google.script.run stand-in: calls = what was asked, answered by hand. */
function loadPage(now) {
  const names = ['updateUndoSnapshotFromWriteMeta_', 'applyIncomingAppState_', 'loadFromSheet', 'loadEnded_', 'onLoadFailed_'];
  const vars = page.slice(page.indexOf('    const LOAD_RETRY_WAITS_MS_'), page.indexOf('\n\n', page.indexOf('    let freshWanted_')));
  const ctx = vm.createContext({});
  vm.runInContext(`
    var RealDate = Date, NOW = ${at(now)}, timers = [], calls = [], toasts = [], renders = 0;
    Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
    var setTimeout = (fn, ms) => { timers.push({ fn, at: NOW + ms }); return timers.length; }, clearTimeout = (id) => { if (id) timers[id - 1].fn = null; };
    var localStorage = { setItem() {} }, UNDO_SNAP_KEY = 'u', document = { getElementById: () => null, hidden: false };
    var SUBJECT_ = 'AFM', serverSubjectOk_ = false, appState = null, lastSavedSnapshot = null, lastSyncTs = 0, isLogDirty = false, pendingBootDraft_ = null, lastAckedUiModeRev = 0;
    var google = { script: { get run() { const c = {}; const r = { withSuccessHandler(f) { c.ok = f; return r; }, withFailureHandler(f) { c.fail = f; return r; }, getAppState(a) { c.arg = a; calls.push(c); } }; return r; } } };
    function hasGasRun() { return true; } function isMySubject_(d) { return (d.subject || 'AFM') === SUBJECT_; } function isLoadRunning_() { return !!activeLoad_; } function captureUiModeReadToken_() { return {}; } function getLocalApiKey() { return '1'; }
    function hideLoadingOverlay_() {} function updateHealthUI() {} function flushOfflineQueue() {} function saveLocalCache() {} function populateDropdowns() {} function isPhoneOffline_() { return false; }
    function renderAll() { renders++; } function subjectUnavailable_() {} function lastSyncLabel_() { return ''; } function showToast(t) { toasts.push(t); }
    ${vars}
    var shownReadAt_ = 0;
    ${names.map((n) => fnSource(page, n)).join('\n')}`, ctx);
  const go = (code) => plain(vm.runInContext(`(${code}) ?? null`, ctx));
  return {
    go, asks: () => go('calls.map((c) => !!c.arg.forceFresh)'),
    answer: (i, data) => go(`(calls[${i}].ok(${JSON.stringify(data)}), 1)`), cutOff: (i) => go(`(calls[${i}].fail({ name: 'AbortError', message: 'timeout' }), 1)`),
    wait: (ms) => go(`(() => { NOW += ${ms}; for (const t of timers) if (t.fn && t.at <= NOW) { const f = t.fn; t.fn = null; f(); } return 1; })()`)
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
      assert.deepEqual([w.lock('2026-12-21'), w.lock('2026-12-22')], [[4, 1], [9, 1]], bad + ': the missed day at the last rate known then');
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
  'locks: moving B10 forward by hand locks the days it jumps over, at the rates they showed; B10 stays as typed': () => {
    const serial = (iso) => String(Date.parse(iso + 'T00:00Z') / 86400000 + 25569);
    for (const make of [appWorld, prefilled]) for (const [typed, last] of [['2026, 11, 20', '2026-12-19'], ['2026, 11, 28', '2026-12-19'], ['2026, 11, 18', '2026-12-17']]) {
      const w = make('2026-12-15T01:42');
      w.lockTo('2026-12-15'); // then the nightly job fails for days
      w.setNow('2026-12-20T10:00');
      w.setSummary(10, `new Date(${typed})`);
      const b10 = w.b10(), before = w.lock('2026-12-20');
      w.run(`(onEdit({ range: __books.AFM_BOOK.getSheetByName('Summary').getRange(10, 2), oldValue: '${serial('2026-12-15')}' }), 1)`);
      assert.deepEqual(w.lock('2026-12-15'), [4, 1], typed);
      assert.notDeepEqual(w.lock(last), make === prefilled ? [7, 0] : ['', ''], typed);
      assert.deepEqual([w.lock('2026-12-20'), w.b10()], [before, b10], typed);
      assert.equal(w.run(`__props.LAST_ONEDIT_ERROR`), null);
    }
  },
  'locks: days that showed typed numbers because B10 was in the future keep them; blank ones are filled at night': () => {
    const w = appWorld('2026-12-15T01:42');
    w.lockTo('2026-12-15');
    w.setSummary(10, 'new Date(2026, 11, 28)');
    w.setCell('2026-12-15', W, 6); w.setCell('2026-12-15', X, 2);
    w.setNow('2026-12-17T01:42');
    w.run('autoCloseDay_()');
    assert.deepEqual([w.lock('2026-12-15'), w.lock('2026-12-16'), w.lock('2026-12-17')], [[6, 2], [4, 1], ['', '']]);
    assert.equal(w.b10(), '2026-12-28');
  },
  'rates: a day the 1 AM job missed keeps its own rate when the rate is changed afterwards (AFM and FR)': () => {
    for (const s of ['AFM', 'FR']) {
      const [d0, d1, d2, d3] = s === 'FR' ? ['2027-01-18', '2027-01-19', '2027-01-20', '2027-01-21'] : ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'], subject = s === 'FR' ? { subject: 'FR' } : {};
      const w = appWorld(d1 + 'T01:42', { fr: true });
      const setRate = (v) => w.run(`(__books.${s}_BOOK.getSheetByName('Summary').values[3][1] = ${v}, 1)`);
      setRate(5);
      w.run('autoCloseDay_()');
      w.setNow(d1 + 'T10:00'); w.call('getAppState', { ...subject, forceFresh: true });
      w.setNow(d2 + 'T10:00'); setRate(9); w.call('getAppState', { ...subject, forceFresh: true }); // the night of d2 was missed
      w.setNow(d3 + 'T01:42'); w.run('autoCloseDay_()');
      assert.deepEqual([d0, d1, d2].map((d) => w.lock(d, s)[0]), [5, 5, 9], s);
    }
  },
  'rates: an ordinary night still locks yesterday at the rate in the sheet, even if the app was never opened': () => {
    const w = appWorld('2027-01-19T01:42', { fr: true });
    w.run('autoCloseDay_()');
    w.run(`(__books.FR_BOOK.getSheetByName('Summary').values[3][1] = 8, 1)`);
    w.setNow('2027-01-20T01:42'); w.run('autoCloseDay_()');
    assert.equal(w.lock('2027-01-19', 'FR')[0], 8);
    const notes = w.run('JSON.parse(__props.FR_RATE_HISTORY)');
    assert.deepEqual(notes.map((n) => [n.iso, n.r[0]]).at(-1), ['2027-01-19', 8]);
  },
  'rates: a broken history, or no room to write it, never stops the lock or the app': () => {
    const w = appWorld('2026-12-20T01:42');
    w.run(`(__props.RATE_HISTORY = 'x{', 1)`);
    w.lockTo('2026-12-20');
    assert.deepEqual(w.lock('2026-12-07'), [4, 1]);
    w.run(`(__failProps = ['RATE_HISTORY'], __books.AFM_BOOK.getSheetByName('Summary').values[3][1] = 8, 1)`);
    assert.equal(w.call('getAppState', { forceFresh: true }).planConfig.wdLec, 8);
    assert.equal(w.lockTo('2026-12-22').lockedRows, 2);
  },
  'cache: a load while the lock or the nightly Done check is writing never leaves the old plan behind': () => {
    const w = appWorld('2026-12-20T01:42');
    w.run(`(() => { const s = __books.AFM_BOOK.getSheetByName('Lock backup') || __books.AFM_BOOK.insertSheet('Lock backup'); const own = s.appendRow; let once = true;
      s.appendRow = function (r) { if (once) { once = false; getAppState({ apiKey: '1234' }); } return own.call(this, r); }; return 1; })()`);
    w.lockTo('2026-12-20');
    assert.equal(w.call('getAppState').planConfig.newHoursFromISO, '2026-12-20');
    const n = appWorld('2026-12-07T01:42'); // 6 Dec was logged but not marked Done
    n.run(`(() => { globalThis.__gens = []; const own = SpreadsheetApp.flush; SpreadsheetApp.flush = () => { getAppState({ apiKey: '1234' }); __gens.push(__cache.AFM_APPSTATE_GEN); return own(); }; return 1; })()`);
    n.setCell('2026-12-06', 9, '');
    n.run('autoCloseDay_()');
    assert.ok(n.run('__gens.length') >= 2, 'the lock and the Done check both wrote');
    assert.notEqual(n.run('__cache.AFM_APPSTATE_GEN'), n.run('__gens.at(-1)'), 'cleared once more after the last write');
  },
  'cache: a copy Google refuses costs only speed; the app and the Life data still load': () => {
    for (const part of ['life_data_feed', 'APPSTATE_1', 'lec']) {
      const w = appWorld('2026-12-06T10:00'), ref = appWorld('2026-12-06T10:00').call('getAppState');
      w.run(`(() => { const own = CacheService.getScriptCache; CacheService.getScriptCache = () => { const c = own(), put = c.put;
        c.put = (k, v) => { if (k.toLowerCase().includes('${part}'.toLowerCase())) throw new Error('Argument too large: value'); put(k, v); }; return c; }; return 1; })()`);
      assert.deepEqual(w.call('getAppState'), ref, part);
      assert.ok(ref.lifeData && !ref.lifeData.error);
    }
  },
  'loads: a pull-to-refresh that is cut off shows the quick copy, and reads once more only if that copy is older than the pull': () => {
    const t0 = at('2026-12-26T10:00');
    for (const [readAt, more] of [[t0 - 120000, 1], [t0 + 9000, 0]]) {
      const p = loadPage('2026-12-26T10:00');
      p.go('(loadFromSheet(true, { forceFresh: true }), 1)');
      p.wait(25000); p.cutOff(0); p.wait(1500);
      assert.deepEqual(p.asks(), [true, false]);
      p.answer(1, { todayISO: 'x', readAt });
      assert.equal(p.go('appState.readAt'), readAt, 'shown at once');
      assert.deepEqual(p.asks(), more ? [true, false, true] : [true, false]);
      if (!more) continue;
      p.wait(25000); p.cutOff(2); p.wait(1500);
      p.answer(3, { todayISO: 'x', readAt });
      p.wait(60000);
      assert.deepEqual(p.asks(), [true, false, true, false], 'then it stops: no endless reloading');
    }
  },
  'loads: an ordinary load, and a server that sends no time, work as before': () => {
    const p = loadPage('2026-12-26T10:00');
    p.go('(loadFromSheet(true), 1)');
    p.answer(0, { todayISO: 'a' });
    p.go('(loadFromSheet(true, { forceFresh: true }), 1)');
    p.wait(25000); p.cutOff(1); p.wait(1500); p.answer(2, { todayISO: 'b' });
    assert.deepEqual([p.asks(), p.go('appState.todayISO')], [[false, true, false], 'b']);
  },
  'saves: a late reply to an older save never replaces newer data or takes over Undo': () => {
    const p = loadPage('2026-12-26T10:00');
    const reply = (n, readAt) => JSON.stringify({ n, readAt, lastWriteMeta: { targetISO: 'd' + n, rowRevision: String(readAt), priorSnapshot: { targetISO: 'd' + n } } });
    const land = (r) => p.go(`(applyIncomingAppState_(${r}, {}, true), updateUndoSnapshotFromWriteMeta_(${r}), 1)`);
    land(reply(2, 2000)); land(reply(1, 1000));
    assert.deepEqual([p.go('appState.n'), p.go('lastSavedSnapshot.targetISO')], [2, 'd2']);
    land(reply(3, 3000));
    assert.deepEqual([p.go('appState.n'), p.go('lastSavedSnapshot.targetISO')], [3, 'd3']);
    p.go(`(applyIncomingAppState_({ n: 4 }, {}, true), 1)`);
    assert.equal(p.go('appState.n'), 4, 'a server without the time stamp: as before');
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
  'widgets: the parameter FR shows FR on every size, with its own offline copy; without it AFM is as before': async () => {
    const w = appWorld('2027-01-20T10:00', { fr: true }), EXEC = 'https://script.google.com/macros/s/' + 'x'.repeat(20) + '/exec';
    const answer = (url) => w.run(`JSON.parse(doGet({ parameter: ${JSON.stringify(Object.fromEntries(new URL(url).searchParams))} }).text)`);
    const now = '2027-01-20T10:00';
    for (const f of WIDGETS) {
      const src = read(f), files = {};
      const go = (o) => runWidget(src, { answer, files, now, ...o });
      for (const [param, tail] of [[null, '/exec?api=1'], ['AFM', '/exec?api=1'], [' fr ', '/exec?api=1&subject=FR'], [EXEC, EXEC + '?api=1'], [`{"subject":"FR"}`, '/exec?api=1&subject=FR'],
        [`{"url":"${EXEC}","key":"1234"}`, EXEC + '?api=1&k=1234'], [`{"url":"${EXEC}","key":"1234","subject":"fr"}`, EXEC + '?api=1&k=1234&subject=FR']]) {
        const { asked } = await go({ param });
        assert.ok(asked.length === 1 && asked[0].endsWith(tail), `${param}: ${asked}`);
      }
      assert.equal((await go({ param: 'FR', keychain: { AFM_WC27_API_KEY: '1234' } })).asked[0].split('?')[1], 'api=1&k=1234&subject=FR');
      const [afm, fr] = Object.keys(files).sort((a, b) => a.length - b.length);
      assert.equal(Object.keys(files).length, 2);
      assert.match(fr, /\/fr_afm_wc27_widget_/);
      assert.notEqual(files[afm], files[fr]);
      for (const family of f.includes('07a') ? ['small', 'medium', 'large', 'accessoryCircular'] : ['small', 'large', 'extraLarge']) {
        const [a, b] = [await go({ family }), await go({ family, param: 'FR' })];
        assert.ok(!a.texts.some((t) => /\bFR\b/.test(t)) && b.texts.some((t) => /\bFR\b/.test(t)) && !b.texts.some((t) => /AFM/.test(t)), `${f} ${family}: ${b.texts}`);
      }
      const off = await runWidget(src, { family: 'large', param: 'FR', files: { [afm]: files[afm] }, now });
      assert.ok(off.texts.includes('Offline — open FR WC 27 to sync.'), 'offline with only an AFM copy: says so, never shows AFM numbers');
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
