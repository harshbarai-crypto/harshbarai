// Shared by the January 2027 audit tests: fake Apps Script worlds, patch application and a small test runner.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
export const read = (p, base = root) => fs.readFileSync(path.join(base, p), 'utf8');
export const PIN = '1234';
export const at = (s) => Date.parse(s + ':00+05:30');
export const plain = (v) => JSON.parse(JSON.stringify(v));

/** The app's server (gas/Code.gs) over the synthetic AFM (and FR) workbooks. base = another checkout, e.g. with fixes applied. */
export function appWorld(now, { fr = false, through = '2026-12-06', base = root } = {}) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), ctx);
  ctx.__NOW = at(now);
  vm.runInContext(`__buildWorld(${JSON.stringify({ variant: 'A', lifeVariant: 'A', loggedThroughISO: through, lifeThroughISO: through })}); __props.API_KEY = '${PIN}';`, ctx);
  if (fr) vm.runInContext(`__buildFrBook({ days: '2027-01-17' })`, ctx);
  vm.runInContext(read('gas/Code.gs', base), ctx);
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

/** A sheet fake that also knows number formats, the leading-apostrophe rule and time cells shown as HH:mm. */
const LOGGER_FAKES = `
  __Range.prototype.setNumberFormat = function (f) { (this.sheet.formats ||= {})[this.r + ':' + this.c] = f; return this; };
  __Range.prototype.getNumberFormats = function () { return this.getValues().map((row, i) => row.map((_, j) => (this.sheet.formats || {})[(this.r + i) + ':' + (this.c + j)] || '')); };
  __Range.prototype.getDisplayValues = function () {
    const f = this.getNumberFormats();
    return this.getValues().map((row, i) => row.map((v, j) => (f[i][j] === 'HH:mm' && typeof v === 'number'
      ? __pad(Math.floor(Math.round(v * 1440) / 60)) + ':' + __pad(Math.round(v * 1440) % 60) : __display(v))));
  };
  __Sheet.prototype.appendRow = function (row) { // text that starts with ' is stored without it; a bare "=..." would become a formula
    __log.push(['appendRow', this.name]);
    this.values.splice(this.getLastRow(), 0, row.map((v) => (typeof v === 'string' ? (v[0] === "'" ? v.slice(1) : (v[0] === '=' ? { formula: v } : v)) : v)));
    return this;
  };`;

export const RAW_HEADERS = ['date', 'sleep_overnight_min', 'sleep_onset_at', 'wake_at', 'iphone_app_min_prev_day', 'home_departure_time', 'library_arrival_time',
  'library_departure_time', 'office_arrival_time', 'office_departure_time', 'home_arrival_time', 'steps', 'exercise_min', 'resting_hr_bpm', 'hrv_sdnn_ms',
  'train_ping_leave_time', 'in_bed_at', 'felt_off_sick', 'notes'];
export const LOG_HEADERS = ['timestamp', 'date', 'category', 'summary', 'entry'];

/** The Life Data Logger over an empty Life Data workbook. sources = the .gs texts of the project. */
export function loggerWorld(sources, { now = '2027-01-10T21:00', props = {} } = {}) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + LOGGER_FAKES, ctx);
  ctx.__NOW = at(now);
  vm.runInContext(`
    __props = ${JSON.stringify({ API_KEY: PIN, LIFE_DATA_SPREADSHEET_ID: 'LIFE', ...props })};
    __books.LIFE = new __Book('LIFE');
    __books.LIFE.add('Daily Raw', [${JSON.stringify(RAW_HEADERS)}]);
    __books.LIFE.add('Daily Log', [${JSON.stringify(LOG_HEADERS)}]);`, ctx);
  for (const s of sources) vm.runInContext(s, ctx);
  const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((${code}) ?? null)`, ctx));
  const postRaw = (text) => JSON.parse(run(`doPost({ postData: { contents: ${JSON.stringify(text)} } })`).text);
  const shown = (iso) => run(`(() => { const s = __books.LIFE.getSheetByName('Daily Raw'); const i = s.values.findIndex((r) => r[0] === '${iso}');
    return i < 0 ? null : s.getRange(i + 1, 1, 1, ${RAW_HEADERS.length}).getDisplayValues()[0]; })()`);
  return {
    ctx, run, postRaw,
    setNow: (s) => { ctx.__NOW = at(s); },
    post: (body) => postRaw(JSON.stringify({ key: PIN, ...body })),
    /** One field of a Daily Raw row, as shown in the sheet ('' = blank, null = no row). */
    cell: (iso, field) => shown(iso)?.[RAW_HEADERS.indexOf(field)] ?? null,
    rows: (tab) => run(`__books.LIFE.getSheetByName('${tab}').values.slice(1)`),
    writes: () => run(`__log.filter((l) => /^(set|append|insert)/.test(l[0])).length`)
  };
}

/** Applies patches with "git apply" to copies of the files ({ name: text }) and returns the new texts. */
export function applyPatches(files, patchPaths) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-patch-'));
  try {
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
    execFileSync('git', ['apply', ...patchPaths.map((p) => path.join(root, p))], { cwd: dir, stdio: 'pipe' });
    return Object.fromEntries(Object.keys(files).map((n) => [n, fs.readFileSync(path.join(dir, n), 'utf8')]));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The pure timetable core of an AppScript.html. */
export function timelineCore(page = read('gas/AppScript.html')) {
  const from = page.indexOf('// ===== v13.4.0 TIMELINE CORE'), to = page.indexOf('// ===== end TIMELINE CORE =====');
  if (from < 0 || to < from) throw new Error('timeline core not found');
  const ctx = vm.createContext({});
  vm.runInContext(page.slice(from, to) + '\nthis.build = buildTimeline_;', ctx);
  return (inp) => plain(ctx.build(inp));
}

/** The source of one top-level function of a page script (closing brace at the function's own indent). */
export function fnSource(page, name) {
  const m = new RegExp(`^( *)function ${name}\\(`, 'm').exec(page);
  if (!m) throw new Error('function not found: ' + name);
  const end = page.indexOf(`\n${m[1]}}`, m.index);
  return page.slice(m.index, end + m[1].length + 2);
}

/** Four 1-hour lectures A..D. */
export const LECS = ['A', 'B', 'C', 'D'].map((code, i) => ({ code, topic: code, concepts: '', startHrs: i, durHrs: 1, endHrs: i + 1 }));

/** The page's own recalc code with a small appState, localStorage and clock. */
export function recalcPage(page, now, todayISO) {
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
export const WIDGETS = ['widgets/07a_AFM_WC27_Widget_iPhone_v12.5.js', 'widgets/07b_AFM_WC27_Widget_iPad_v12.5.js'];

/** What a widget's own getTodayIstISO() answers on a phone set to India time. */
export function widgetDate(src, now) {
  const ctx = vm.createContext({});
  vm.runInContext(`var RealDate = Date; Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(${at(now)}); } getTimezoneOffset() { return -330; } };`, ctx);
  return vm.runInContext(`${fnSource(src, 'getTodayIstISO')}; getTodayIstISO()`, ctx);
}

const cachePutRule = (refuse) => `(() => { const own = CacheService.getScriptCache; CacheService.getScriptCache = () => { const c = own(), put = c.put;
  c.put = (k, v) => { if (${refuse}) throw new Error('Argument too large: value'); put(k, v); }; return c; }; return 1; })()`;
/** Makes the fake CacheService refuse values over 100 KB, like the real one. */
export const LIMIT_CACHE = cachePutRule('String(v).length > 102400');
/** Makes it refuse every value whose key contains this text. */
export const refuseCache = (part) => cachePutRule(`k.includes('${part}')`);

/** flushOfflineQueue() from the page over the real google.script.run stand-in of the installed app (build_pwa.mjs), with one queued save. */
export function queuePage(page, pwaBuild, response) {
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

/** Runs { name: fn }; prints one line per test and exits 1 on any failure. */
export async function suite(title, tests) {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try { await fn(); console.log('✓ ' + name); } catch (e) { bad++; console.log(`✗ ${name}\n   ${String(e?.stack ?? e).split('\n').slice(0, 12).join('\n   ')}`); }
  }
  const n = Object.keys(tests).length;
  console.log(`RESULT ${title}: ${n - bad}/${n} pass`);
  process.exitCode = bad ? 1 : 0;
}
