// AFM WC 27 · 02_gas.ts · v13.4.7
// Apps Script plumbing: script properties, cache, the script lock, the PIN check and the workbook.

type Spreadsheet = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;
type Range = GoogleAppsScript.Spreadsheet.Range;

const props = (): GoogleAppsScript.Properties.Properties => PropertiesService.getScriptProperties();
const cache = (): GoogleAppsScript.Cache.Cache => CacheService.getScriptCache();
const prop = (key: string): string => str(props().getProperty(key));

/** Runs fn under the script lock. busyMsg: tryLock(10s) and throw it; none: waitLock(5s). */
function withScriptLock<T>(busyMsg: string | null, fn: () => T): T {
  const lock = LockService.getScriptLock();
  try {
    if (busyMsg === null) lock.waitLock(5000);
    else if (!lock.tryLock(10000)) throw new Error(busyMsg);
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function readJsonProp(key: string): unknown {
  const raw = prop(key).trim();
  return raw !== '' ? (JSON.parse(raw) as unknown) : null;
}

function recordOnEditError_(err: unknown, source = 'onEdit'): void {
  const message = errMsg(err);
  console.error(source + ' error:', message);
  Logger.log(source + ' error: ' + message);
  props().setProperty(subjectKey('LAST_ONEDIT_ERROR'), JSON.stringify({ ts: formatTimestampIST_(), source, message }));
}

// ---- App state cache (3 min, so new phone pings show quickly) ----
const APP_STATE_CACHE_TTL_SEC_ = 180;
const appStateCacheKey = (studyISO: string): string => subjectKey('AFM_APPSTATE_') + CONFIG.VERSION + '_' + studyISO;

// Changes on every invalidation. A load that began before a save must not store its older result after it (getAppState).
const appStateGenKey = (): string => subjectKey('AFM_APPSTATE_GEN');
const appStateGen = (): string => str(cache().get(appStateGenKey()));

/** Call after a write too: a load that ran during the write may have stored the old numbers. */
function invalidateAppStateCache_(): void {
  const now = Date.now();
  cache().put(appStateGenKey(), `${now}_${Math.random()}`, 21600);
  cache().remove(appStateCacheKey(getCurrentStudyDayISO_(now)));
  cache().remove(appStateCacheKey(getCurrentStudyDayISO_(now - 86400000)));
}

// ---- PIN (API_KEY). Unset = open mode (read-only for everyone). 10 wrong PINs lock out for 15 min. ----
const AUTH_FAILS_KEY = 'AUTH_FAILS';
let REQUEST_AUTHED_ = false;

const apiKey = (): string => prop('API_KEY').trim();
const authFails = (): number => numOrDefault(parseInt(str(cache().get(AUTH_FAILS_KEY)), 10), 0);
const isAuthLockedOut_ = (): boolean => authFails() >= 10;

function safeTimingEqual_(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function verifyApiKey_(provided: string): boolean {
  const key = apiKey();
  if (isAuthLockedOut_() || key === '' || provided === '') return false;
  if (!safeTimingEqual_(provided, key)) {
    cache().put(AUTH_FAILS_KEY, String(authFails() + 1), 900);
    return false;
  }
  cache().remove(AUTH_FAILS_KEY);
  return true;
}

/** The PIN from a string or { apiKey | key | k }. */
function extractApiKey_(arg: unknown): string {
  if (typeof arg === 'string') return arg.trim();
  if (!isObj(arg)) return '';
  const v = [arg.apiKey, arg.key, arg.k].find((x) => typeof x === 'string');
  return typeof v === 'string' ? v.trim() : '';
}

function assertClientAuthorized_(arg: unknown): void {
  if (isAuthLockedOut_()) throw new Error('Too many failed PIN attempts. Please wait 15 minutes and try again.');
  const key = extractApiKey_(arg);
  if (apiKey() === '' || key === '' || !verifyApiKey_(key)) throw new Error('Read-only mode: owner PIN required.');
  REQUEST_AUTHED_ = true;
}

/** Owner maintenance (runLiveAudits) only from the signed-in owner's editor session. */
function assertOwnerOnly_(): void {
  const active = Session.getActiveUser().getEmail().trim().toLowerCase();
  const effective = Session.getEffectiveUser().getEmail().trim().toLowerCase();
  if (active === '' || active !== effective) throw new Error('Unauthorized: owner editor session required.');
}

/** This subject's workbook, by its Script Property (no silent fallback when set). Only AFM may use the bound sheet. */
function getSubjectSpreadsheet_(): Spreadsheet {
  const { id: subject, sheetProp } = SUBJECT_;
  const id = prop(sheetProp).trim();
  if (id !== '') {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      throw new Error(`Configured ${sheetProp} "${id}" failed to open (refusing active-sheet fallback): ${errMsg(e)}`);
    }
  }
  if (subject !== 'AFM') throw new Error(`${subject} sheet not connected yet: set ${sheetProp} in Script Properties.`);
  const active = SpreadsheetApp.getActiveSpreadsheet() as Spreadsheet | null;
  if (!active) throw new Error('AFM spreadsheet unavailable: set AFM_SPREADSHEET_ID in Script Properties.');
  return active;
}

/** Exact tab name first, then the first tab whose name contains it. */
function getSheet_(ss: Spreadsheet, name: string): Sheet {
  const low = name.toLowerCase();
  const sh = ss.getSheetByName(name) ?? ss.getSheets().find((s) => s.getName().toLowerCase().includes(low));
  if (!sh) throw new Error('Sheet tab not found: ' + name);
  return sh;
}

/** CacheService refuses values over 100 KB. The cache is only a speed-up, so a refused copy must never fail the request. */
function cachePutSafe_(key: string, value: string, ttlSec: number): boolean {
  try {
    cache().put(key, value, ttlSec);
    return true;
  } catch (e) {
    console.error('cache put skipped:', key, errMsg(e));
    return false;
  }
}
