"use strict";
// AFM WC 27 · Code.gs · v13.4.7
// GENERATED from src/server/*.ts by `npm run build`. Do not edit here: edit the .ts files.
const APP_ = (function () {
// ---- 00_config.ts ----
// AFM WC 27 · 00_config.ts · v13.4.7
// AFM World Cup Tracker: the Apps Script server. Settings and the shapes every other file shares.
const OPPONENTS = [
    { id: 1, chapter: 'Portfolio Mgmt', opp: 'New Zealand', code: 'NZL', color: '#111827', lastLec: 'Amend_PM', specialist: false, tier: 'A' },
    { id: 2, chapter: 'Mutual Funds + VaR', opp: 'Sri Lanka', code: 'SL', color: '#1d4ed8', lastLec: 'Amend_MF', specialist: false, tier: 'B' },
    { id: 3, chapter: 'Valuation of Securities', opp: 'South Africa', code: 'RSA', color: '#15803d', lastLec: 'Amend_VoS', specialist: false, tier: 'A' },
    { id: 4, chapter: 'Business Valuation', opp: 'Zimbabwe', code: 'ZIM', color: '#b91c1c', lastLec: 'Amend_BV', specialist: false, tier: 'B' },
    { id: 5, chapter: 'Mergers & Restructuring', opp: 'Pakistan', code: 'PAK', color: '#166534', lastLec: 'Amend_Mergers', specialist: false, tier: 'A' },
    { id: 6, chapter: 'Adv Capital Budgeting', opp: 'West Indies', code: 'WI', color: '#7f1d1d', lastLec: 'Amend_ACB', specialist: false, tier: 'B' },
    { id: 7, chapter: 'Forex Exposure & Risk', opp: 'Australia', code: 'AUS', color: '#ca8a04', lastLec: 'Amend_Forex', specialist: true, tier: 'A' },
    { id: 8, chapter: 'Intl Financial Mgmt', opp: 'Bangladesh', code: 'BAN', color: '#047857', lastLec: 'Amend_IFM', specialist: false, tier: 'B' },
    { id: 9, chapter: 'Derivatives Analysis', opp: 'England', code: 'ENG', color: '#dc2626', lastLec: 'Amend_Deriv', specialist: true, tier: 'A' },
    { id: 10, chapter: 'Interest Rate Risk Mgmt', opp: 'Afghanistan', code: 'AFG', color: '#1e40af', lastLec: 'Amend_IRRM', specialist: false, tier: 'B' },
    { id: 11, chapter: 'Theory + AI Qs (Bonus)', opp: 'Ireland', code: 'IRE', color: '#15803d', lastLec: 'AI Qs Part 3', specialist: false, tier: 'C' }
];
const SHEETS = { SUMMARY: 'Summary', DAILY: 'Daily Plan', LECTURES: 'Lectures', LOCK_BACKUP: 'Lock backup' };
const MAIN_SYLLABUS_END_LEC = 'Amend_IRRM';
const CONFIG = {
    VERSION: '13.4.7',
    DEADLINE_ISO: '2026-12-31', // lectures finish line (Summary "Hard deadline" wins)
    REV_DEADLINE_ISO: '2027-01-05', // 3:1 revision finish line (Summary "Revision deadline" wins)
    DEFAULT_MAIN_SYLLABUS_HRS: 246.07,
    TZ: 'Asia/Kolkata',
    ROLLOVER_HOUR_IST: 1,
    REV_RATIO: 3,
    REV_MINS_PER_3HRS: 60,
    SURGE_CAP_HRS: 2.0,
    HIT_THRESHOLD_PCT: 90,
    COLLAPSE_THRESHOLD_PCT: 50,
    WEIGHTS: { lec: 35, sched: 25, rev: 20, nmt: 20 },
    BEHIND_DECAY_DAYS: 7, // k: Schedule and Lagging keep exp(-days behind / 7) of their points (5 days = 49%, 10 days = 24%)
    MAX_DAILY_ROWS: 300,
    MAX_LECTURE_ROWS: 400, // FR's list is 273 lectures long
    CACHE_KEY_LECS: 'afm_lecs_v5',
    BACKUP_FOLDER: 'AFM_WC27_Backups',
    DEFAULT_PLAN: {
        wdLec: 4.0, satLec: 6.25, sunLec: 5.0, wdRev: 1.0, satRev: 2.75, sunRev: 3.0,
        newHoursFromISO: '2026-11-30', deadlineISO: '2026-12-31', revDeadlineISO: '2027-01-05'
    }
};
// v13.0.0 Commute tab: study (the app's own lectures + revision) vs commute, every day benchmarked on Mon 7 Dec.
const COMMUTE_ = {
    BENCHMARK_ISO: '2026-12-07',
    FROM_ISO: '2026-11-30', // the first day with geofence pings
    FLOOR_MIN: 270, // 4.5h study floor
    FAST_TRAIN_MAX_MIN: 90, // office -> home in 90 min or less (normal 120)
    LEG_MAX_MIN: 720, // a leg outside 0..12h is a bad ping (a long leg in range is a detour, below)
    DETOUR_LEG_MIN: 180, // any one leg over 3h (e.g. cricket after office, 18:00 -> 23:30) = a detour day, kept out of commute stats
    OVERNIGHT_HOME_MAX_MIN: 300, // a home arrival before 5:00 AM, earlier than the office exit, is the same night (18:00 -> 00:30)
    TRAVEL_STEPS: 5000, // no ping but this many steps = left home (commute days 7.8k-12k steps, home days under 4.6k)
    RECENT_DAYS: 14, // commute days only (home days are left out of the list)
    STRETCH_MIN: 15, // travel this far over (or under) its own route's median = stretched (or fast)
    STRETCH_SHOW_DAYS: 3, // the stretched-days study line needs at least this many stretched days
    NOTE_MAX: 80 // the day's Log-tab Notes text, one line, shown as context in Recent Days
};
// v12.8.11 Office DLS ("Fair Target"): judges how a weekday went when office ran long or short.
const OFFICE_DLS_ = {
    NORMAL_OFF_DEP_MIN: 1080, // 6:00 PM normal office exit
    NORMAL_COMMUTE_MIN: 120, // 2h office -> home
    NORMAL_HOME_ARR_MIN: 1200, // 8:00 PM normal home arrival
    SETTLE_MIN: 45, // bath + dinner after reaching home
    MORNING_FLOOR_HRS: 3.75, // 3h morning + 45m lunch banked by 2:15 PM
    MAX_EARLY_EXTRA_HRS: 3.0 // an early day adds at most 3h
};

// ---- 00_subjects.ts ----
// AFM WC 27 · 00_subjects.ts · v13.4.7
// The two tournaments: AFM WC 27 and FR WC 27. Each has its own workbook, matches, finish line and saved data.
// AFM is the default everywhere (widget, triggers, older clients), and its keys carry no prefix.
/** FR 10 Regular (Bhavik Chokshi): 35 chapters in teaching order, grouped into 11 matches. */
const FR_OPPONENTS = [
    { id: 1, chapter: 'Applicability + PPE', opp: 'New Zealand', code: 'NZL', color: '#111827', lastLec: '8_1', specialist: false, tier: 'A' },
    { id: 2, chapter: 'Intangibles + Impairment', opp: 'Sri Lanka', code: 'SL', color: '#1d4ed8', lastLec: '17_2', specialist: false, tier: 'A' },
    { id: 3, chapter: 'Inventories to Grants', opp: 'Zimbabwe', code: 'ZIM', color: '#b91c1c', lastLec: '30_1', specialist: false, tier: 'B' },
    { id: 4, chapter: 'Share Based Pay + Leases', opp: 'South Africa', code: 'RSA', color: '#15803d', lastLec: '44_1', specialist: false, tier: 'A' },
    { id: 5, chapter: 'Provisions + Emp Benefits', opp: 'Bangladesh', code: 'BAN', color: '#047857', lastLec: '52_1', specialist: false, tier: 'B' },
    { id: 6, chapter: 'Financial Instruments', opp: 'Australia', code: 'AUS', color: '#ca8a04', lastLec: '67_2', specialist: true, tier: 'A' },
    { id: 7, chapter: 'EPS to Income Taxes', opp: 'Pakistan', code: 'PAK', color: '#166534', lastLec: '85_1', specialist: false, tier: 'B' },
    { id: 8, chapter: 'Business Combinations', opp: 'West Indies', code: 'WI', color: '#7f1d1d', lastLec: '97_2', specialist: false, tier: 'A' },
    { id: 9, chapter: 'Consolidation + JV', opp: 'England', code: 'ENG', color: '#dc2626', lastLec: '113_1', specialist: true, tier: 'A' },
    { id: 10, chapter: 'Forex + Revenue', opp: 'Afghanistan', code: 'AFG', color: '#1e40af', lastLec: '127_2', specialist: false, tier: 'B' },
    { id: 11, chapter: 'First-time + Theory', opp: 'Ireland', code: 'IRE', color: '#15803d', lastLec: '131_5', specialist: false, tier: 'C' }
];
const SUBJECTS = {
    AFM: {
        id: 'AFM', sheetProp: 'AFM_SPREADSHEET_ID', keyPrefix: '', opponents: OPPONENTS,
        mainEndLec: MAIN_SYLLABUS_END_LEC, defaultMainHrs: CONFIG.DEFAULT_MAIN_SYLLABUS_HRS
    },
    FR: { id: 'FR', sheetProp: 'FR_SPREADSHEET_ID', keyPrefix: 'FR_', opponents: FR_OPPONENTS, mainEndLec: '131_5', defaultMainHrs: 377.3 }
};
/** The subject this request works on. Every web call sets it first (useSubject_), so nothing carries over. */
let SUBJECT_ = SUBJECTS.AFM;
/** { subject: 'FR' } picks FR; no subject = AFM. Anything else is refused, never guessed. */
function useSubject_(arg) {
    const id = isObj(arg) ? str(arg.subject).trim() : '';
    if (id !== '' && id !== 'AFM' && id !== 'FR')
        throw new Error('Unknown subject: ' + id.slice(0, 20));
    SUBJECT_ = SUBJECTS[id === 'FR' ? 'FR' : 'AFM'];
}
/** A cache key or Script Property name of the current subject. */
const subjectKey = (key) => SUBJECT_.keyPrefix + key;
/** Runs a nightly job for AFM, then for FR once its workbook is connected. An FR problem never stops AFM, or the reverse. */
function runForSubjects_(source, job) {
    try {
        useSubject_(null);
        return job();
    }
    finally {
        if (prop(SUBJECTS.FR.sheetProp).trim() !== '')
            runFrJob(source, job);
        useSubject_(null);
    }
}
function runFrJob(source, job) {
    try {
        useSubject_({ subject: 'FR' });
        job();
    }
    catch (e) {
        recordOnEditError_(e, 'FR ' + source);
    }
}

// ---- 01_util.ts ----
// AFM WC 27 · 01_util.ts · v13.4.7
// Small pure helpers: text, numbers, dates. IST dates are 'yyyy-MM-dd' strings everywhere.
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** String(v || ''): falsy cells (blank, 0, false) read as ''. */
function str(v) {
    return Boolean(v) ? String(v) : '';
}
function txt(v) {
    return str(v).trim();
}
/** Number(v) || 0 */
function num(v) {
    const n = Number(v);
    return Number.isNaN(n) ? 0 : n;
}
function isNum(v) {
    return typeof v === 'number' && isFinite(v);
}
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const sum = (xs) => xs.reduce((s, v) => s + v, 0);
const pos = (v) => Math.max(0, num(v));
/** The old `String(e && e.message ? e.message : e)`. */
function errMsg(e) {
    const m = isObj(e) ? e.message : undefined;
    return Boolean(m) ? String(m) : String(e);
}
/** v11.1.4: stop formula injection (leading = + - @ tab CR gets a quote) and cap length. */
function sanitizeSheetText_(val, maxLen) {
    let s = val;
    if (maxLen !== undefined && maxLen > 0 && s.length > maxLen)
        s = s.slice(0, maxLen);
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}
/** Real calendar 'yyyy-MM-dd' (rejects 2026-02-30). */
function isValidCalendarIso_(s) {
    const str = txt(s);
    if (!ISO_RE.test(str))
        return false;
    const [y, m, d] = isoParts(str);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}
/** Google Sheets formula error tokens, so they never coerce to 0 / Planned Off. */
function isSheetErrorVal_(val) {
    return typeof val === 'string' && /^#(?:N\/A|VALUE!|REF!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)$/i.test(val.trim());
}
function shortLecCode_(code) {
    return str(code).replace(/^Amend_/i, 'A_');
}
function isoParts(iso) {
    var _a, _b, _c;
    const p = iso.split('-').map(Number);
    return [(_a = p[0]) !== null && _a !== void 0 ? _a : NaN, (_b = p[1]) !== null && _b !== void 0 ? _b : NaN, (_c = p[2]) !== null && _c !== void 0 ? _c : NaN];
}
function isoUtc(iso) {
    const [y, m, d] = isoParts(iso);
    return new Date(Date.UTC(y, m - 1, d));
}
function utcIso(d) {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function addDaysISO_(iso, days) {
    const [y, m, d] = isoParts(iso);
    return utcIso(new Date(Date.UTC(y, m - 1, d + days)));
}
function diffDaysISO_(isoA, isoB) {
    return Math.round((isoUtc(isoB).getTime() - isoUtc(isoA).getTime()) / 86400000);
}
function isoDow_(iso) {
    return isoUtc(iso).getUTCDay();
}
const isWeekdayDow = (dow) => dow >= 1 && dow <= 5;
function formatDateISO_(d, tz = CONFIG.TZ) {
    return d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : str(d);
}
function formatShortDate_(d, tz = CONFIG.TZ) {
    return Utilities.formatDate(d, tz, 'EEE d MMM');
}
function formatTimestampIST_(d = new Date()) {
    return Utilities.formatDate(d, CONFIG.TZ, 'yyyy-MM-dd HH:mm:ss');
}
/** 'Mon 7 Dec' */
function formatIsoToShort_(iso) {
    var _a, _b;
    if (!ISO_RE.test(iso))
        return iso;
    const d = isoUtc(iso);
    return `${(_a = DAY_NAMES[d.getUTCDay()]) !== null && _a !== void 0 ? _a : ''} ${d.getUTCDate()} ${(_b = MONTHS[d.getUTCMonth()]) !== null && _b !== void 0 ? _b : ''}`;
}
/** '7 Dec' */
function formatIsoToDayMon_(iso) {
    var _a;
    if (!ISO_RE.test(iso))
        return iso;
    const [, m, d] = isoParts(iso);
    return `${d} ${(_a = MONTHS[m - 1]) !== null && _a !== void 0 ? _a : ''}`;
}
/** Study day in IST; the day rolls over at 01:00 IST. */
function getCurrentStudyDayISO_(nowMs = Date.now()) {
    return formatDateISO_(new Date(nowMs - CONFIG.ROLLOVER_HOUR_IST * 3600 * 1000));
}
/**
 * Sheet duration cell to hours. Date cells use IST wall time (fixes the 1899-12-30 LMT shift) and keep
 * durations of 24h+ (1899-12-31 = +24h). Text 'H:MM[:SS]' and plain numbers also parse.
 */
function toHours_(val) {
    var _a;
    if (val instanceof Date)
        return dateCellHours(val);
    if (typeof val === 'number')
        return isFinite(val) && val >= 0 ? val : 0;
    const s = txt(val);
    return (_a = clockTextHours(s)) !== null && _a !== void 0 ? _a : (/^\d+(?:\.\d+)?$/.test(s) ? Number(s) : 0);
}
function dateCellHours(val) {
    const [y, m, d] = isoParts(Utilities.formatDate(val, CONFIG.TZ, 'yyyy-MM-dd'));
    const [hh = 0, mm = 0, ss = 0] = Utilities.formatDate(val, CONFIG.TZ, 'HH:mm:ss').split(':').map(Number);
    const dCnt = y >= 1899 && y <= 1900 ? Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000) : 0;
    const extraDays = dCnt > 0 && dCnt <= 31 ? dCnt : 0;
    return extraDays * 24 + hh + mm / 60 + ss / 3600;
}
/** 'H:MM[:SS]' text to hours; null when it is not a clock duration. */
function clockTextHours(s) {
    if (!/^\d{1,3}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s))
        return null;
    const [h = 0, mi = 0, sec] = s.split(':').map(Number);
    return mi <= 59 && (sec === undefined || sec < 60) ? h + mi / 60 + (sec !== null && sec !== void 0 ? sec : 0) / 3600 : null;
}
function medianOf(nums) {
    var _a, _b, _c;
    const a = nums.filter(isNum).sort((x, y) => x - y);
    if (a.length === 0)
        return null;
    const mid = Math.floor(a.length / 2);
    return a.length % 2 === 1 ? ((_a = a[mid]) !== null && _a !== void 0 ? _a : 0) : (((_b = a[mid - 1]) !== null && _b !== void 0 ? _b : 0) + ((_c = a[mid]) !== null && _c !== void 0 ? _c : 0)) / 2;
}
function indexBy(items, key) {
    const out = {};
    for (const it of items)
        out[key(it)] = it;
    return out;
}
/** First non-empty string (the old `a || b || ''`). */
const firstStr = (...xs) => { var _a; return (_a = xs.find((x) => typeof x === 'string' && x !== '')) !== null && _a !== void 0 ? _a : ''; };
/** 125 -> '2h 5m', 45 -> '45m', 60 -> '1h'. */
function fmtHm(mins) {
    const m = Math.max(0, Math.round(mins));
    const hh = Math.floor(m / 60), mm = m % 60;
    return hh > 0 ? `${hh}h${mm > 0 ? ` ${mm}m` : ''}` : `${mm}m`;
}
const isObj = (v) => typeof v === 'object' && v !== null;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/** Number(v), with 0 and NaN taking the default (the old `Number(v) || d`). */
function numOrDefault(v, d) {
    const n = Number(v);
    return n === 0 || Number.isNaN(n) ? d : n;
}

// ---- 02_gas.ts ----
// AFM WC 27 · 02_gas.ts · v13.4.7
// Apps Script plumbing: script properties, cache, the script lock, the PIN check and the workbook.
const props = () => PropertiesService.getScriptProperties();
const cache = () => CacheService.getScriptCache();
const prop = (key) => str(props().getProperty(key));
/** Runs fn under the script lock. busyMsg: tryLock(10s) and throw it; none: waitLock(5s). */
function withScriptLock(busyMsg, fn) {
    const lock = LockService.getScriptLock();
    try {
        if (busyMsg === null)
            lock.waitLock(5000);
        else if (!lock.tryLock(10000))
            throw new Error(busyMsg);
        return fn();
    }
    finally {
        lock.releaseLock();
    }
}
function readJsonProp(key) {
    const raw = prop(key).trim();
    return raw !== '' ? JSON.parse(raw) : null;
}
function recordOnEditError_(err, source = 'onEdit') {
    const message = errMsg(err);
    console.error(source + ' error:', message);
    Logger.log(source + ' error: ' + message);
    props().setProperty(subjectKey('LAST_ONEDIT_ERROR'), JSON.stringify({ ts: formatTimestampIST_(), source, message }));
}
// ---- App state cache (3 min, so new phone pings show quickly) ----
const APP_STATE_CACHE_TTL_SEC_ = 180;
const appStateCacheKey = (studyISO) => subjectKey('AFM_APPSTATE_') + CONFIG.VERSION + '_' + studyISO;
// Changes on every invalidation. A load that began before a save must not store its older result after it (getAppState).
const appStateGenKey = () => subjectKey('AFM_APPSTATE_GEN');
const appStateGen = () => str(cache().get(appStateGenKey()));
/** Call after a write too: a load that ran during the write may have stored the old numbers. */
function invalidateAppStateCache_() {
    const now = Date.now();
    cache().put(appStateGenKey(), `${now}_${Math.random()}`, 21600);
    cache().remove(appStateCacheKey(getCurrentStudyDayISO_(now)));
    cache().remove(appStateCacheKey(getCurrentStudyDayISO_(now - 86400000)));
}
// ---- PIN (API_KEY). Unset = open mode (read-only for everyone). 10 wrong PINs lock out for 15 min. ----
const AUTH_FAILS_KEY = 'AUTH_FAILS';
let REQUEST_AUTHED_ = false;
const apiKey = () => prop('API_KEY').trim();
const authFails = () => numOrDefault(parseInt(str(cache().get(AUTH_FAILS_KEY)), 10), 0);
const isAuthLockedOut_ = () => authFails() >= 10;
function safeTimingEqual_(a, b) {
    if (a.length === 0 || a.length !== b.length)
        return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++)
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}
function verifyApiKey_(provided) {
    const key = apiKey();
    if (isAuthLockedOut_() || key === '' || provided === '')
        return false;
    if (!safeTimingEqual_(provided, key)) {
        cache().put(AUTH_FAILS_KEY, String(authFails() + 1), 900);
        return false;
    }
    cache().remove(AUTH_FAILS_KEY);
    return true;
}
/** The PIN from a string or { apiKey | key | k }. */
function extractApiKey_(arg) {
    if (typeof arg === 'string')
        return arg.trim();
    if (!isObj(arg))
        return '';
    const v = [arg.apiKey, arg.key, arg.k].find((x) => typeof x === 'string');
    return typeof v === 'string' ? v.trim() : '';
}
function assertClientAuthorized_(arg) {
    if (isAuthLockedOut_())
        throw new Error('Too many failed PIN attempts. Please wait 15 minutes and try again.');
    const key = extractApiKey_(arg);
    if (apiKey() === '' || key === '' || !verifyApiKey_(key))
        throw new Error('Read-only mode: owner PIN required.');
    REQUEST_AUTHED_ = true;
}
/** Owner maintenance (runLiveAudits) only from the signed-in owner's editor session. */
function assertOwnerOnly_() {
    const active = Session.getActiveUser().getEmail().trim().toLowerCase();
    const effective = Session.getEffectiveUser().getEmail().trim().toLowerCase();
    if (active === '' || active !== effective)
        throw new Error('Unauthorized: owner editor session required.');
}
/** This subject's workbook, by its Script Property (no silent fallback when set). Only AFM may use the bound sheet. */
function getSubjectSpreadsheet_() {
    const { id: subject, sheetProp } = SUBJECT_;
    const id = prop(sheetProp).trim();
    if (id !== '') {
        try {
            return SpreadsheetApp.openById(id);
        }
        catch (e) {
            throw new Error(`Configured ${sheetProp} "${id}" failed to open (refusing active-sheet fallback): ${errMsg(e)}`);
        }
    }
    if (subject !== 'AFM')
        throw new Error(`${subject} sheet not connected yet: set ${sheetProp} in Script Properties.`);
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (!active)
        throw new Error('AFM spreadsheet unavailable: set AFM_SPREADSHEET_ID in Script Properties.');
    return active;
}
/** Exact tab name first, then the first tab whose name contains it. */
function getSheet_(ss, name) {
    var _a;
    const low = name.toLowerCase();
    const sh = (_a = ss.getSheetByName(name)) !== null && _a !== void 0 ? _a : ss.getSheets().find((s) => s.getName().toLowerCase().includes(low));
    if (!sh)
        throw new Error('Sheet tab not found: ' + name);
    return sh;
}
/** CacheService refuses values over 100 KB. The cache is only a speed-up, so a refused copy must never fail the request. */
function cachePutSafe_(key, value, ttlSec) {
    try {
        cache().put(key, value, ttlSec);
        return true;
    }
    catch (e) {
        console.error('cache put skipped:', key, errMsg(e));
        return false;
    }
}

// ---- 03_sheets.ts ----
// AFM WC 27 · 03_sheets.ts · v13.4.7
// Reading the workbook: header lookup, the Daily Plan grid, the Summary plan and the Lectures list.
/** First row (of the top 15) holding a cell equal to header, else row 0. */
function findHeaderRow_(values, header) {
    const target = header.toLowerCase();
    const r = values.slice(0, 15).findIndex((row) => row.some((c) => txt(c).toLowerCase() === target));
    return Math.max(0, r);
}
function buildColMap_(headerRow) {
    const map = {};
    (headerRow !== null && headerRow !== void 0 ? headerRow : []).forEach((h, idx) => {
        const key = txt(h).toLowerCase();
        if (key !== '')
            map[key] = idx;
    });
    return map;
}
/** Per candidate: exact header, else the first header containing it. */
function findCol_(cols, candidates) {
    var _a;
    for (const cand of candidates) {
        const exact = cols[cand];
        if (exact !== undefined)
            return exact;
        const key = Object.keys(cols).find((k) => k.includes(cand));
        if (key !== undefined)
            return (_a = cols[key]) !== null && _a !== void 0 ? _a : -1;
    }
    return -1;
}
const DAILY_COLS = {
    date: ['date'], day: ['day'], lecHrs: ['lecture hrs'], revHrs: ['revision hrs'], done: ['done?'], notes: ['notes'],
    stopLec: ['stopped at: lecture'], stopTime: ['stopped at: time'], ahead: ['ahead'], planPos: ['plan position'],
    startPos: ['start pos'], dayOff: ['day off'], revTill: ['revised till'], testHrs: ['test hrs'],
    lockLec: ['locked lecture'], lockRev: ['locked revision'], ovLec: ['override lecture'], ovRev: ['override revision']
};
function dailyLayout(vals) {
    const hdr = findHeaderRow_(vals, 'Date');
    const cols = buildColMap_(vals[hdr]);
    const col = {};
    for (const k of Object.keys(DAILY_COLS))
        col[k] = findCol_(cols, DAILY_COLS[k]);
    return { vals, hdr, col };
}
function readDaily(ss) {
    const sheet = getSheet_(ss, SHEETS.DAILY);
    const rows = Math.min(sheet.getLastRow(), CONFIG.MAX_DAILY_ROWS);
    const width = Math.min(sheet.getLastColumn(), 36);
    return { ...dailyLayout(sheet.getRange(1, 1, rows, width).getValues()), sheet, width };
}
/** Rows below the header whose Date cell is a real date. r is the 0-based index (sheet row = r + 1). */
function datedRows(g) {
    var _a;
    const out = [];
    for (let r = g.hdr + 1; r < g.vals.length; r++) {
        const row = (_a = g.vals[r]) !== null && _a !== void 0 ? _a : [];
        const d = row[g.col.date];
        if (d instanceof Date)
            out.push({ r, iso: formatDateISO_(d), row });
    }
    return out;
}
const cellAt = (row, c) => (c >= 0 ? row[c] : undefined);
const isY = (v) => txt(v).toUpperCase() === 'Y';
const numCell = (v) => (typeof v === 'number' ? v : null);
const blankAsEmpty = (v) => (v === '' || v === undefined ? '' : v);
function dayTypeOf(dayText) {
    const s = dayText.trim().toLowerCase();
    if (s.startsWith('sat'))
        return 'sat';
    return s.startsWith('sun') ? 'sun' : 'wd';
}
const RATE_KEYS = ['wdLec', 'satLec', 'sunLec', 'wdRev', 'satRev', 'sunRev'];
function rateFor(rates, dt) {
    return { lec: rates[`${dt}Lec`], rev: rates[`${dt}Rev`] };
}
const PLAN_LABELS = [
    ['weekday lecture', 'wdLec'], ['saturday lecture', 'satLec'], ['sunday lecture', 'sunLec'],
    ['weekday revision', 'wdRev'], ['saturday revision', 'satRev'], ['sunday revision', 'sunRev'],
    ['new hours apply', 'newHoursFromISO'], ['hard deadline', 'deadlineISO'], ['revision deadline', 'revDeadlineISO']
];
/** Summary tab rows (label, value) over the defaults. The revision deadline is never before the lecture one. */
function parsePlanConfig_(summaryRows) {
    const cfg = { ...CONFIG.DEFAULT_PLAN };
    for (const row of summaryRows) {
        if (row.length < 2)
            continue;
        const lbl = txt(row[0]).toLowerCase();
        const val = row[1];
        const hit = PLAN_LABELS.find(([label]) => lbl.includes(label));
        if (!hit)
            continue;
        const key = hit[1];
        if (key.endsWith('ISO')) {
            const iso = isoCell(val);
            if (iso !== null)
                cfg[key] = iso;
        }
        else if (typeof val === 'number' && !isNaN(val)) {
            cfg[key] = val;
        }
    }
    if (cfg.revDeadlineISO === '' || cfg.revDeadlineISO < cfg.deadlineISO)
        cfg.revDeadlineISO = cfg.deadlineISO;
    return cfg;
}
/** A Date cell or 'yyyy-MM-dd…' text as 'yyyy-MM-dd'; anything else is null. */
function isoCell(val) {
    if (val instanceof Date)
        return formatDateISO_(val);
    return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim()) ? val.trim().slice(0, 10) : null;
}
function readSummary(ss) {
    const sheet = getSheet_(ss, SHEETS.SUMMARY);
    return { sheet, plan: parsePlanConfig_(sheet.getRange(1, 1, Math.min(sheet.getLastRow(), 15), 2).getValues()) };
}
/** Long names are cut at a whole word with '…' (v12.8.1). */
function shortLabel(full) {
    if (full.length <= 72)
        return full;
    const cut = full.slice(0, 71);
    const sp = cut.lastIndexOf(' ');
    return (sp > 40 ? cut.slice(0, sp) : cut).replace(/[\s,;:·–-]+$/, '') + '…';
}
function parseLectures_(lecVals) {
    var _a;
    if (lecVals.length === 0)
        return [];
    const hdr = findHeaderRow_(lecVals, 'Lecture');
    const cols = buildColMap_(lecVals[hdr]);
    const c = {
        code: findCol_(cols, ['lecture']), topic: findCol_(cols, ['topic']), concepts: findCol_(cols, ['concepts']),
        dur: findCol_(cols, ['time @ speed', 'duration']), cum: findCol_(cols, ['cum. start'])
    };
    const lectures = [];
    let runningHrs = 0;
    for (const row of lecVals.slice(hdr + 1)) {
        const code = txt(row[c.code]);
        if (code === '' || code.toUpperCase() === 'TOTAL')
            continue;
        const durHrs = toHours_(row[c.dur]);
        const cumStart = (_a = numCell(cellAt(row, c.cum))) !== null && _a !== void 0 ? _a : runningHrs;
        const concepts = txt(cellAt(row, c.concepts));
        const label = shortLabel(firstStr(concepts, txt(row[c.topic])));
        const item = { code, topic: concepts !== '' ? '' : label, concepts: concepts !== '' ? label : '', startHrs: r3(cumStart), durHrs: r3(durHrs), endHrs: r3(cumStart + durHrs) };
        lectures.push(item);
        runningHrs = item.endHrs;
    }
    return lectures;
}

// ---- 04_locks.ts ----
// AFM WC 27 · 04_locks.ts · v13.4.7
// Past-day target locks (Daily Plan W/X + Summary!B10), their audit tab, and the onEdit trigger.
const LOCK_BACKUP_HEADERS = ['Timestamp (IST)', 'Function', 'Row date', 'Old W', 'Old X', 'Old B10', 'New W', 'New X', 'New B10'];
/** Audit rows go to the hidden "Lock backup" tab BEFORE any W/X/B10 write; a failure here aborts the write. */
function appendLockBackupRows_(ss, rows) {
    if (rows.length === 0)
        return;
    let sh = ss.getSheetByName(SHEETS.LOCK_BACKUP);
    if (!sh) {
        sh = ss.insertSheet(SHEETS.LOCK_BACKUP);
        sh.appendRow(LOCK_BACKUP_HEADERS);
        sh.hideSheet();
    }
    else {
        if (sh.getLastRow() === 0)
            sh.appendRow(LOCK_BACKUP_HEADERS);
        if (!sh.isSheetHidden())
            sh.hideSheet();
    }
    for (const row of rows)
        sh.appendRow(row);
}
/**
 * How far the locks have got, from the "New B10" column of the audit tab ('' = no lock yet). Filled W/X cells alone don't
 * mean "locked": the AFM sheet has old numbers in them for days to come. Dates after todayISO (a typo in B10) don't count.
 */
function lockedUntil(ss, todayISO) {
    const sh = ss.getSheetByName(SHEETS.LOCK_BACKUP);
    const rows = sh ? sh.getLastRow() - 1 : 0;
    if (!sh || rows < 1)
        return '';
    const vals = sh.getRange(2, LOCK_BACKUP_HEADERS.length, rows, 1).getValues();
    return vals.map((r) => { var _a; return (_a = isoCell(r[0])) !== null && _a !== void 0 ? _a : ''; }).reduce((max, iso) => (iso > max && iso <= todayISO ? iso : max), '');
}
/**
 * Locks Daily Plan W (lecture hrs) and X (revision hrs) for every unlocked day before cutoffISO
 * (B10 <= day < cutoff) at the rates in force before the edit, then moves Summary!B10 forward (never back).
 * Days a hand-moved B10 jumped over are caught up too. Without an edit, a missed day gets the rates it really had.
 */
function lockPastPlanTargets_(ss, cutoffISO, editCtx) {
    invalidateAppStateCache_();
    return withScriptLock('Busy locking past targets — please retry.', () => {
        const g = readDaily(ss);
        const sum = readSummary(ss);
        if (lockColsMissing(g))
            return { lockedRows: 0 };
        const run = lockRunOf(sum.plan, cutoffISO, lockedUntil(ss, cutoffISO), editCtx);
        const { oldB10 } = run, advance = run.newB10 !== oldB10;
        const { updates, backup } = pastLockChanges(g, run);
        if (backup.length === 0 && advance)
            backup.push([run.ts, run.fnName, cutoffISO, '', '', oldB10, '', '', run.newB10]);
        appendLockBackupRows_(ss, backup);
        writeLockCells(g, updates);
        if (advance) {
            const [y, m, d] = isoParts(cutoffISO);
            sum.sheet.getRange(10, 2).setValue(new Date(y, m - 1, d));
        }
        SpreadsheetApp.flush();
        invalidateAppStateCache_(); // again: a load that ran during the writes may have cached the old targets
        return { lockedRows: updates.length, cutoffISO };
    });
}
function lockRunOf(plan, cutoffISO, doneUntil, editCtx) {
    const oldB10 = plan.newHoursFromISO, edited = (editCtx === null || editCtx === void 0 ? void 0 : editCtx.editedRow) !== undefined;
    const run = {
        cutoffISO, doneUntil, oldB10, newB10: cutoffISO > oldB10 ? cutoffISO : oldB10, ts: formatTimestampIST_(),
        skippedFrom: firstStr(editCtx === null || editCtx === void 0 ? void 0 : editCtx.skippedFrom, '9999'), ratesOn: edited ? () => ratesBeforeEdit(plan, editCtx) : ratesByDay(plan, cutoffISO),
        fnName: editCtx === undefined ? 'lockPastPlanTargets_' : firstStr(str(editCtx.caller), 'onEdit')
    };
    if (edited)
        noteRates_(plan, getCurrentStudyDayISO_());
    return run;
}
function lockColsMissing(g) {
    const { date, day, lockLec, lockRev } = g.col;
    return g.vals.length < 5 || g.width < 24 || [date, day, lockLec, lockRev].some((c) => c < 0);
}
/** The plan rates as they were before this edit (the edited Summary cell's old value). */
function ratesBeforeEdit(plan, editCtx) {
    var _a;
    const rates = { ...plan };
    const key = RATE_KEYS[((_a = editCtx === null || editCtx === void 0 ? void 0 : editCtx.editedRow) !== null && _a !== void 0 ? _a : 0) - 4];
    if (key !== undefined && typeof (editCtx === null || editCtx === void 0 ? void 0 : editCtx.oldValue) === 'number')
        rates[key] = editCtx.oldValue;
    return rates;
}
function rateNotes() {
    try {
        const v = readJsonProp(subjectKey('RATE_HISTORY'));
        return Array.isArray(v) ? v.filter((n) => isObj(n) && typeof n.iso === 'string' && Array.isArray(n.r) && n.r.length === RATE_KEYS.length) : [];
    }
    catch {
        return [];
    }
}
/** Never throws: it runs while the app loads. Writes only when a rate differs from the last note. */
function noteRates_(rates, iso) {
    try {
        const notes = rateNotes(), last = notes[notes.length - 1], r = RATE_KEYS.map((k) => rates[k]);
        if (last && (last.iso > iso || last.r.join() === r.join()))
            return;
        props().setProperty(subjectKey('RATE_HISTORY'), JSON.stringify([...notes.filter((n) => n.iso !== iso), { iso, r }].slice(-12)));
    }
    catch (e) {
        console.error('rate history:', errMsg(e));
    }
}
/** Yesterday (the day a normal 1 AM run locks) has the current rates; a day missed before that has the ones noted for it. */
function ratesByDay(plan, cutoffISO) {
    const yesterday = addDaysISO_(cutoffISO, -1), notes = rateNotes();
    noteRates_(plan, yesterday);
    return (iso) => {
        const note = iso < yesterday ? notes.filter((n) => n.iso <= iso).pop() : undefined;
        return note ? Object.fromEntries(RATE_KEYS.map((k, i) => [k, note.r[i]])) : plan;
    };
}
/** Before B10: only days it was moved past by hand. Already filled ones stay, unless that move is the edit being handled. */
function staysAsIs(run, iso, isFilled) {
    if (iso < run.doneUntil && isFilled)
        return true; // locked before: a blank, broken or moved-back B10 never re-prices it
    if (run.oldB10 === '' || iso >= run.oldB10)
        return false;
    return run.doneUntil === '' || iso < run.doneUntil || (isFilled && iso < run.skippedFrom);
}
/** W/X for each unlocked day before the cutoff that changes, with one backup row per change. */
function pastLockChanges(g, run) {
    const updates = [];
    const backup = [];
    for (const { r, iso, row } of datedRows(g)) {
        if (iso >= run.cutoffISO)
            break;
        const oldW = blankAsEmpty(row[g.col.lockLec]);
        const oldX = blankAsEmpty(row[g.col.lockRev]);
        if (staysAsIs(run, iso, oldW !== '' && oldX !== ''))
            continue;
        const { w, x } = lockedTargetsOf(g, row, run.ratesOn(iso));
        if (oldW === w && oldX === x)
            continue;
        updates.push({ row: r + 1, w, x });
        backup.push([run.ts, run.fnName, iso, oldW, oldX, run.oldB10, w, x, run.newB10]);
    }
    return { updates, backup };
}
function lockedTargetsOf(g, row, rates) {
    var _a, _b;
    if (isY(cellAt(row, g.col.dayOff)))
        return { w: 0, x: 0 };
    const base = rateFor(rates, dayTypeOf(txt(row[g.col.day])));
    return { w: (_a = numCell(cellAt(row, g.col.ovLec))) !== null && _a !== void 0 ? _a : base.lec, x: (_b = numCell(cellAt(row, g.col.ovRev))) !== null && _b !== void 0 ? _b : base.rev };
}
function samePlanCells(a, b) {
    return isY(a.dayOff) === isY(b.dayOff) && numCell(a.ovLec) === numCell(b.ovLec) && numCell(a.ovRev) === numCell(b.ovRev);
}
/**
 * Off, Normal or WFH is about to change on a day that is already locked: lock it again, with a backup row. Call it before
 * the day's own cells are written, so a failed try can simply be sent again. The day's old rate isn't stored, so Normal
 * gets today's rate. A day whose off mark and overrides stay as they are is never re-priced.
 */
function relockDay_(ss, g, ref, next) {
    var _a;
    const { col } = g;
    const old = { dayOff: cellAt(ref.row, col.dayOff), ovLec: cellAt(ref.row, col.ovLec), ovRev: cellAt(ref.row, col.ovRev) };
    if (lockColsMissing(g) || samePlanCells(old, next))
        return;
    const { plan } = readSummary(ss), b10 = plan.newHoursFromISO;
    if (ref.iso >= b10 && ref.iso >= lockedUntil(ss, getCurrentStudyDayISO_()))
        return; // not locked yet: the nightly run will do it
    const row = [...ref.row];
    for (const k of ['dayOff', 'ovLec', 'ovRev'])
        if (col[k] >= 0)
            row[col[k]] = (_a = next[k]) !== null && _a !== void 0 ? _a : '';
    const { w, x } = lockedTargetsOf(g, row, plan);
    const oldW = blankAsEmpty(ref.row[col.lockLec]), oldX = blankAsEmpty(ref.row[col.lockRev]);
    if (oldW === w && oldX === x)
        return;
    appendLockBackupRows_(ss, [[formatTimestampIST_(), 'relockDay_', ref.iso, oldW, oldX, b10, w, x, b10]]);
    writeLockCells(g, [{ row: ref.r + 1, w, x }]);
}
function writeLockCells(g, updates) {
    const { lockLec, lockRev } = g.col;
    for (const u of updates) {
        if (lockRev === lockLec + 1) {
            g.sheet.getRange(u.row, lockLec + 1, 1, 2).setValues([[u.w, u.x]]);
        }
        else {
            g.sheet.getRange(u.row, lockLec + 1).setValue(u.w);
            g.sheet.getRange(u.row, lockRev + 1).setValue(u.x);
        }
    }
}
function findDoubleDeductedTestDays(g, plan) {
    const issues = [];
    for (const { r, iso, row } of datedRows(g)) {
        if (plan.newHoursFromISO !== '' && iso >= plan.newHoursFromISO)
            break;
        const testH = num(cellAt(row, g.col.testHrs));
        if (testH <= 0 || isY(cellAt(row, g.col.dayOff)) || typeof cellAt(row, g.col.ovLec) === 'number')
            continue;
        const current = num(cellAt(row, g.col.lockLec));
        const curX = g.col.lockRev >= 0 ? blankAsEmpty(row[g.col.lockRev]) : '';
        const expected = rateFor(plan, dayTypeOf(txt(row[g.col.day]))).lec;
        if (Math.abs(current - Math.max(0, expected - testH)) < 0.05 && current < expected - 0.1) {
            issues.push({ iso, row: r + 1, field: 'W', current, curX, expected });
        }
    }
    return issues;
}
/** C1f: finds locked test days whose W had the test hours taken off twice. dryRun (default) writes nothing. */
function repairLockedTargets_(dryRun) {
    invalidateAppStateCache_();
    const isDry = !(dryRun === false || (typeof dryRun === 'object' && dryRun.dryRun === false));
    const scan = () => {
        const ss = getSubjectSpreadsheet_();
        const { plan } = readSummary(ss);
        const g = readDaily(ss);
        const issues = findDoubleDeductedTestDays(g, plan);
        if (!isDry && issues.length > 0 && g.col.lockLec >= 0) {
            const ts = formatTimestampIST_();
            const b10 = plan.newHoursFromISO;
            appendLockBackupRows_(ss, issues.map((i) => [ts, 'repairLockedTargets', i.iso, i.current, i.curX, b10, i.expected, i.curX, b10]));
            for (const i of issues)
                g.sheet.getRange(i.row, g.col.lockLec + 1).setValue(i.expected);
            SpreadsheetApp.flush();
            invalidateAppStateCache_();
        }
        const result = { dryRun: isDry, issues: issues.map(({ iso, row, field, current, expected }) => ({ iso, row, field, current, expected })) };
        Logger.log(JSON.stringify(result));
        return result;
    };
    return isDry ? scan() : withScriptLock('Busy repairing locked targets — please retry.', scan);
}
/** Simple trigger: drop caches; a Summary!B4:B9 rate edit, or a new B10, first locks past days at the old rate. */
function onEdit(e) {
    try {
        if (!(e === null || e === void 0 ? void 0 : e.range))
            return;
        const sh = e.range.getSheet();
        invalidateAppStateCache_();
        const name = sh.getName().toLowerCase();
        if (name.includes(SHEETS.LECTURES.toLowerCase())) {
            cache().remove(subjectKey(CONFIG.CACHE_KEY_LECS));
            return;
        }
        if (name.includes(SHEETS.SUMMARY.toLowerCase()) && touchesRateCells(e.range))
            lockAfterRateEdit(e.range, e.oldValue);
    }
    catch (err) {
        recordOnEditError_(err);
    }
}
/** The edit overlaps Summary!B4:B10: the plan rates and the day they apply from. */
function touchesRateCells(range) {
    const r = range.getRow(), c = range.getColumn();
    return c <= 2 && c + range.getNumColumns() - 1 >= 2 && r <= 10 && r + range.getNumRows() - 1 >= 4;
}
function lockAfterRateEdit(range, old) {
    const hasOld = old !== undefined && old !== '';
    if ((range.getNumRows() > 1 || range.getNumColumns() > 1) && !hasOld) {
        recordOnEditError_(new Error('Multi-cell paste on Summary!B4:B10 skipped past-day lock — edit one cell at a time so prior targets are preserved.'));
        return;
    }
    const oldValue = hasOld && !isNaN(Number(old)) ? Number(old) : null;
    if (range.getRow() === 10) {
        lockDaysJumpedOver(range.getSheet().getParent(), oldValue);
        return;
    }
    lockPastPlanTargets_(range.getSheet().getParent(), getCurrentStudyDayISO_(), { editedRow: range.getRow(), oldValue, caller: 'onEdit' });
    props().deleteProperty(subjectKey('LAST_ONEDIT_ERROR'));
}
/** B10 was just moved by hand. Past days between its old and new date showed the plan rates until now, so they are locked at those. B10 stays as typed. */
function lockDaysJumpedOver(ss, oldSerial) {
    const today = getCurrentStudyDayISO_(), typed = readSummary(ss).plan.newHoursFromISO;
    const from = oldSerial === null ? '' : utcIso(new Date(Date.UTC(1899, 11, 30) + Math.floor(oldSerial) * 86400000)); // a date cell's old value is a day number
    lockPastPlanTargets_(ss, typed < today ? typed : today, { editedRow: 10, caller: 'onEdit', skippedFrom: from });
}

// ---- 10_facts.ts ----
// AFM WC 27 · 10_facts.ts · v13.4.7
// Daily Plan rows -> per-day facts (watched, revised, trust) and the running syllabus position.
const SHEET_ERROR_FIELDS = [
    ['lecHrs', 'lecTargetHrs', 'Lecture hrs'], ['revHrs', 'revTargetHrs', 'Revision hrs'], ['planPos', 'planPos', 'Plan position'],
    ['startPos', 'startPos', 'Start pos'], ['testHrs', 'testHrs', 'Test hrs'], ['stopLec', 'stopLec', 'Stopped at lecture'],
    ['stopTime', 'stopTime', 'Stopped at time'], ['revTill', 'revTill', 'Revised till'], ['ahead', 'aheadHrs', 'Ahead/behind']
];
/** A number, or numeric text; anything else is null. */
function optNumCell(v) {
    if (isNum(v))
        return v;
    return txt(v) !== '' && !isNaN(Number(v)) ? Number(v) : null;
}
/** One Daily Plan row's own cells (no running totals). Formula errors become warnings and read as empty. */
function parseDayCells(row, col, iso, warnings) {
    const at = (k) => cellAt(row, col[k]);
    const err = sheetErrorCols(at, iso, warnings);
    const ok = (k) => !err.has(k);
    const read = (k, conv, empty) => (ok(k) ? conv(at(k)) : empty);
    const dayShort = txt(at('day'));
    const dayType = dayTypeOf(dayShort);
    const lecTargetHrs = read('lecHrs', num, 0);
    const revTargetHrs = read('revHrs', num, 0);
    const dayOffY = isY(at('dayOff'));
    const isDayOff = dayOffY || (ok('lecHrs') && ok('revHrs') && lecTargetHrs <= 0 && revTargetHrs <= 0);
    const ovLecHrs = optNumCell(at('ovLec')), ovRevHrs = optNumCell(at('ovRev'));
    const wfh = ovLecHrs === 5 && ovRevHrs === 0;
    const notes = txt(at('notes'));
    const isRainExplicit = isDayOff && /\brain\b/i.test(notes);
    return {
        dayShort, dayType, lecTargetHrs, revTargetHrs, dayOffY, isDayOff, notes, isRainExplicit,
        hasRowErr: err.size > 0, lecErr: !ok('lecHrs'),
        weekendMode: weekendModeOf(dayType, dayOffY, wfh),
        dayPlan: dayPlanOf(dayOffY, ovLecHrs, ovRevHrs),
        done: txt(at('done')).toLowerCase() === 'yes',
        stopLec: read('stopLec', txt, ''),
        stopTimeHrs: read('stopTime', toHours_, 0),
        revTill: read('revTill', txt, ''),
        isSick: /\b(sick|fever|ill|unwell)\b/i.test(notes),
        planPos: read('planPos', num, null),
        startPos: read('startPos', num, 0),
        aheadHrs: read('ahead', (v) => (typeof v === 'number' && !isNaN(v) ? v : null), null),
        testHrs: read('testHrs', num, 0)
    };
}
/** Columns holding a formula error (#REF! etc.), each with a warning. */
function sheetErrorCols(at, iso, warnings) {
    const err = new Set();
    for (const [k, field, label] of SHEET_ERROR_FIELDS) {
        const raw = at(k);
        if (!isSheetErrorVal_(raw))
            continue;
        err.add(k);
        warnings.push({ code: 'sheet_error', iso, field, value: String(raw), message: `Sheet formula error in ${label} on ${formatIsoToShort_(iso)}: ${String(raw)}` });
    }
    return err;
}
function weekendModeOf(dayType, dayOffY, wfh) {
    if (dayType === 'wd')
        return null;
    if (dayOffY)
        return 'off';
    return wfh ? 'wfh' : 'normal';
}
/** v13.4.0: the Day Mode the row's own cells say, on any day. An override in either AF or AG counts as WFH. */
function dayPlanOf(dayOffY, lecHrs, revHrs) {
    if (dayOffY)
        return { mode: 'off', lecHrs, revHrs };
    return { mode: lecHrs !== null || revHrs !== null ? 'wfh' : 'normal', lecHrs, revHrs };
}
function buildChapters(lecByCode) {
    let prevEnd = 0;
    return SUBJECT_.opponents.map((o) => {
        var _a, _b;
        const endHrs = (_b = (_a = lecByCode[o.lastLec]) === null || _a === void 0 ? void 0 : _a.endHrs) !== null && _b !== void 0 ? _b : prevEnd + 15;
        const hrs = Math.max(0.5, endHrs - prevEnd);
        const ch = { ...o, startHrs: prevEnd, endHrs, hrs: r1(hrs), target: Math.round(hrs * 6) };
        prevEnd = endHrs;
        return ch;
    });
}
function buildDailyFacts_(lectures, dailyVals, todayISO, plan) {
    var _a, _b;
    const lecByCode = indexBy(lectures, (l) => l.code);
    const ctx = { lecByCode, mainSyllabusHrs: (_b = (_a = lecByCode[SUBJECT_.mainEndLec]) === null || _a === void 0 ? void 0 : _a.endHrs) !== null && _b !== void 0 ? _b : SUBJECT_.defaultMainHrs, todayISO, warnings: [] };
    const layout = dailyLayout(dailyVals);
    const w = {
        openHrs: 0, todayRowIdx: -1, prevCumHrs: 0, latestCumHrs: 0, latestPlanPosAsOfYest: 0,
        latestRevTill: '', prevRevTill: '', prevRevLecHrsRunning: 0, hasSeenRevTill: false,
        latestStopLec: '', latestStopTimeHrs: 0, daysElapsed: 0, offDates: [], testDates: [], pendingGap: [], dailyRows: []
    };
    for (const { r, iso, row } of datedRows(layout)) {
        const c = parseDayCells(row, layout.col, iso, ctx.warnings);
        walkDay(w, ctx, { r, iso, c, label: formatShortDate_(row[layout.col.date]) });
    }
    return factsOf(w, ctx, lectures, plan);
}
function walkDay(w, ctx, d) {
    const { iso, c } = d;
    const isPastOrToday = iso <= ctx.todayISO;
    if (w.dailyRows.length === 0)
        startAt(w, Math.min(ctx.mainSyllabusHrs, c.startPos));
    if (isPastOrToday)
        warnUnknownCodes(ctx, iso, c);
    const stopL = ctx.lecByCode[c.stopLec], revL = plannedRevision(w, ctx.lecByCode[c.revTill]);
    const validStop = stopL !== undefined && isPastOrToday;
    const cumAtDay = validStop ? advanceStop(w, c, stopL) : w.prevCumHrs;
    const revLecEndDay = revL ? Math.min(ctx.mainSyllabusHrs, revL.endHrs) : w.prevRevLecHrsRunning;
    const calc = {
        ...d, stopFound: stopL !== undefined, validStop, cumAtDay, revLecEndDay,
        watchedHrs: validStop ? Math.max(0, cumAtDay - w.prevCumHrs) : 0,
        revDoneHrs: revL && isPastOrToday ? revisedHrsOf(w, revLecEndDay) : 0
    };
    const credit = creditOf(w, ctx, calc);
    closeDay(w, ctx, calc, revL !== undefined);
    const day = dayRowOf(ctx, calc, credit);
    if (credit.isGap)
        w.pendingGap.push(day);
    w.dailyRows.push(day);
}
/**
 * The first row's start position is the opening syllabus position: lectures watched before the plan began.
 * Revision opens there too, so those lectures are never pending and the first "Revised till" counts from there.
 */
function startAt(w, startPos) {
    if (startPos <= 0)
        return;
    w.openHrs = startPos;
    w.prevRevLecHrsRunning = startPos;
    w.hasSeenRevTill = true;
    w.prevCumHrs = startPos;
    w.latestCumHrs = Math.max(w.latestCumHrs, startPos);
}
function warnUnknownCodes(ctx, iso, c) {
    if (c.stopLec !== '' && !ctx.lecByCode[c.stopLec]) {
        ctx.warnings.push({ code: 'unknown_code', iso, field: 'stopLec', value: c.stopLec, message: `Unknown lecture code "${c.stopLec}" on ${formatIsoToShort_(iso)}` });
    }
    if (c.revTill !== '' && !ctx.lecByCode[c.revTill]) {
        ctx.warnings.push({ code: 'unknown_code', iso, field: 'revTill', value: c.revTill, message: `Unknown revision code "${c.revTill}" on ${formatIsoToShort_(iso)}` });
    }
}
/** Syllabus hours at this day's stop; the furthest stop so far becomes the latest position. */
function advanceStop(w, c, stopL) {
    const stopAt = Math.min(stopL.durHrs, c.stopTimeHrs);
    const cum = stopL.startHrs + stopAt;
    if (cum >= w.latestCumHrs) {
        w.latestCumHrs = cum;
        w.latestStopLec = c.stopLec;
        w.latestStopTimeHrs = stopAt;
    }
    return cum;
}
/** A "Revised till" from before the plan began moves nothing: those lectures are outside this plan's revision. */
function plannedRevision(w, revL) {
    return revL && w.openHrs > 0 && revL.endHrs <= w.openHrs + 0.02 ? undefined : revL;
}
/** With no opening position, the first-ever "Revised till" is the baseline (0h that day); later ones add (lecture hrs / 3). */
function revisedHrsOf(w, revLecEndDay) {
    const first = !w.hasSeenRevTill;
    w.hasSeenRevTill = true;
    if (!first)
        return Math.max(0, (revLecEndDay - w.prevRevLecHrsRunning) / CONFIG.REV_RATIO);
    w.prevRevLecHrsRunning = revLecEndDay;
    return 0;
}
/** An unlogged past study day joins the gap; the next logged stop's hours are shared across it. */
function creditOf(w, ctx, d) {
    const { iso, c, watchedHrs } = d;
    if (isUnloggedStudyDay(ctx, d)) {
        ctx.warnings.push({ code: 'unlogged_day', iso, message: 'Unlogged past study day on ' + formatIsoToShort_(iso) });
        return { creditedWatchedHrs: watchedHrs, scoreWatchedHrs: watchedHrs, dataTrust: 'unlogged', isGap: true };
    }
    if (!d.validStop || w.pendingGap.length === 0)
        return { creditedWatchedHrs: watchedHrs, scoreWatchedHrs: watchedHrs, dataTrust: 'real', isGap: false };
    const share = watchedHrs / (w.pendingGap.length + 1);
    for (const g of w.pendingGap) {
        g.creditedWatchedHrs = share;
        g.scoreWatchedHrs = Math.min(share, g.lecTargetHrs * 0.45);
        g.pct = pctOfTarget(g.scoreWatchedHrs, g.lecTargetHrs);
    }
    w.pendingGap.length = 0;
    return { creditedWatchedHrs: share, scoreWatchedHrs: Math.min(share, c.lecTargetHrs > 0 ? c.lecTargetHrs : share), dataTrust: 'estimated', isGap: false };
}
/** A past day that should have had lectures but has no stop and no revision logged. */
function isUnloggedStudyDay(ctx, d) {
    const { c } = d;
    const isPastStudyDay = d.iso < ctx.todayISO && !c.isDayOff && c.testHrs <= 0 && c.lecTargetHrs > 0;
    return isPastStudyDay && !d.stopFound && d.revDoneHrs <= 0.01;
}
function pctOfTarget(hrs, targetHrs) {
    return targetHrs > 0 ? Math.round((hrs / targetHrs) * 100) : 100;
}
/** Past days move the running totals; today notes its sheet row. */
function closeDay(w, ctx, d, revFound) {
    const { iso, c } = d;
    noteLatest(w, ctx, d, revFound);
    if (iso === ctx.todayISO)
        w.todayRowIdx = d.r + 1;
    if (c.dayOffY)
        w.offDates.push(iso);
    if (c.testHrs > 0)
        w.testDates.push(iso);
    if (iso >= ctx.todayISO)
        return;
    w.daysElapsed++;
    if (d.stopFound)
        w.prevCumHrs = Math.max(w.prevCumHrs, d.cumAtDay);
    if (!revFound)
        return;
    w.prevRevTill = c.revTill;
    w.prevRevLecHrsRunning = Math.max(w.prevRevLecHrsRunning, d.revLecEndDay);
}
function noteLatest(w, ctx, d, revFound) {
    const { iso, c } = d;
    if (revFound && iso <= ctx.todayISO)
        w.latestRevTill = c.revTill;
    if (c.planPos !== null && (iso < ctx.todayISO || (iso === ctx.todayISO && c.done)))
        w.latestPlanPosAsOfYest = c.planPos;
}
function dayRowOf(ctx, d, credit) {
    const { iso, c, watchedHrs, revDoneHrs } = d;
    const revLogged = revDoneHrs > 0.01 && (iso < ctx.todayISO || c.done);
    return {
        sheetRow: d.r + 1, iso, label: d.label, dayShort: c.dayShort, dayType: c.dayType,
        lecTargetHrs: c.lecTargetHrs, revTargetHrs: c.revTargetHrs, isDayOff: c.isDayOff, isRainExplicit: c.isRainExplicit,
        isPlannedOff: c.isDayOff && !c.isRainExplicit, isSick: c.isSick,
        logged: d.stopFound || c.isDayOff || c.testHrs > 0 || revLogged,
        dataTrust: c.hasRowErr ? 'error' : credit.dataTrust, done: c.done, stopLec: c.stopLec, stopTimeHrs: c.stopTimeHrs,
        watchedHrs, creditedWatchedHrs: credit.creditedWatchedHrs, scoreWatchedHrs: credit.scoreWatchedHrs,
        revDoneHrs, hasRevProgress: revDoneHrs > 0.01, isRevOnlyWin: watchedHrs <= 0.01 && revDoneHrs > 0.01,
        pct: c.lecErr ? null : pctOfTarget(credit.scoreWatchedHrs, c.lecTargetHrs),
        cumHrs: d.cumAtDay, planPos: c.planPos, startPos: c.startPos, aheadHrs: c.aheadHrs,
        testHrs: c.testHrs, revTill: c.revTill, notes: c.notes, weekendMode: c.weekendMode, dayPlan: c.dayPlan
    };
}
function factsOf(w, ctx, lectures, plan) {
    var _a;
    const { lecByCode, mainSyllabusHrs, todayISO, warnings } = ctx;
    const { dailyRows, latestCumHrs, openHrs } = w;
    const exactToday = dailyRows.find((d) => d.iso === todayISO);
    const outOfPlanRange = !exactToday && dailyRows.length > 0;
    if (outOfPlanRange) {
        warnings.push({ code: 'out_of_plan_range', iso: todayISO, message: `Today (${formatIsoToShort_(todayISO)}) is outside Daily Plan rows` });
    }
    const todayObj = (_a = exactToday !== null && exactToday !== void 0 ? exactToday : dailyRows[Math.min(dailyRows.length - 1, Math.max(0, w.daysElapsed))]) !== null && _a !== void 0 ? _a : null;
    const syllabusHrsOf = (code) => { var _a, _b; return Math.max(openHrs, Math.min(mainSyllabusHrs, (_b = (_a = lecByCode[code]) === null || _a === void 0 ? void 0 : _a.endHrs) !== null && _b !== void 0 ? _b : 0)); };
    const revisedLectureHrs = syllabusHrsOf(w.latestRevTill);
    const unrevisedLecHrs = Math.max(0, Math.min(mainSyllabusHrs, latestCumHrs) - revisedLectureHrs);
    return {
        lectures, lecByCode, mainSyllabusHrs, chapters: buildChapters(lecByCode), dailyRows, warnings, outOfPlanRange,
        todayObj, todayRowIdx: exactToday ? w.todayRowIdx : -1, basePrevCumHrs: w.prevCumHrs, latestCumHrs,
        latestAheadHrs: w.latestPlanPosAsOfYest > 0 ? latestCumHrs - w.latestPlanPosAsOfYest : 0,
        latestRevTill: w.latestRevTill, prevRevLectureHrs: syllabusHrsOf(w.prevRevTill), latestStopLec: w.latestStopLec,
        latestStopTimeHrs: w.latestStopTimeHrs, daysElapsed: w.daysElapsed, offDates: w.offDates, testDates: w.testDates,
        ...todayMins(todayObj, plan),
        revisedLectureHrs,
        revDebtMins: Math.round((unrevisedLecHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS),
        revDoneHrs: (((revisedLectureHrs - openHrs) / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS) / 60,
        openHrs, revTotalHrs: (mainSyllabusHrs - openHrs) / CONFIG.REV_RATIO
    };
}
/** Today's minutes; with no Daily Plan row, the weekday plan and nothing done. */
function todayMins(t, plan) {
    if (t === null) {
        return {
            todayWatchedMins: 0, todayTargetMins: Math.round(numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec) * 60),
            todayRevTargetMins: Math.round(numOrDefault(plan.wdRev, CONFIG.DEFAULT_PLAN.wdRev) * 60), todayRevDoneMins: 0
        };
    }
    return {
        todayWatchedMins: Math.round(t.watchedHrs * 60), todayTargetMins: Math.round(t.lecTargetHrs * 60),
        todayRevTargetMins: Math.round(t.revTargetHrs * 60), todayRevDoneMins: Math.round(t.revDoneHrs * 60)
    };
}

// ---- 11_fair.ts ----
// AFM WC 27 · 11_fair.ts · v13.4.7
// How a day is judged. Plan Target = lectures + revision target (syllabus truth). Fair Target (office DLS)
// lowers it when office ran late and raises it when office ended early; it judges hits, streaks and crashes only.
const dayTotTgtHrs_ = (d) => pos(d.lecTargetHrs) + pos(d.revTargetHrs);
const dayTotCreditHrs_ = (d) => pos(d.creditedWatchedHrs) + pos(d.revDoneHrs);
const dayTotScoreHrs_ = (d) => pos(d.scoreWatchedHrs) + pos(d.revDoneHrs);
const dayFairTgtHrs_ = (d) => (isNum(d.fairTargetHrs) ? Math.max(0, d.fairTargetHrs) : dayTotTgtHrs_(d));
function dayFairPct_(d) {
    const t = dayFairTgtHrs_(d);
    return t > 0 ? (dayTotScoreHrs_(d) / t) * 100 : null;
}
/** Lecture hours with an unlogged gap shared across its days. */
const dayCreditLecHrs_ = (d) => pos(d.creditedWatchedHrs);
/** Effective home arrival for an office weekday (a library stop after office counts as study, not office). */
function officeHomeArrMin(h) {
    if (h.offArr === '' && h.offDep === '')
        return null; // no office ping = no DLS (WFH / personal outing)
    const offArr = lifeClockMin_(h.offArr), offDep = lifeClockMin_(h.offDep);
    const libArr = lifeClockMin_(h.libArr), homeArr = lifeClockMin_(h.homeArr);
    const officeRef = offDep !== null && offDep !== void 0 ? offDep : offArr;
    const viaOffice = offDep !== null ? offDep + OFFICE_DLS_.NORMAL_COMMUTE_MIN : null;
    if (libArr !== null && officeRef !== null && libArr > officeRef)
        return viaOffice;
    return homeArr !== null && homeArr !== void 0 ? homeArr : viaOffice;
}
/** Stamps fairTargetHrs / fairMode / officeLostHrs on every row. Only weekday study days with an office ping. */
function applyOfficeFairTargets_(facts, life) {
    var _a;
    const byDate = indexBy((_a = life === null || life === void 0 ? void 0 : life.history) !== null && _a !== void 0 ? _a : [], (h) => h.date);
    const capMin = sleepPlan_(life).paceCapMin;
    for (const d of facts.dailyRows) {
        const planT = dayTotTgtHrs_(d);
        d.fairTargetHrs = planT;
        d.fairMode = null;
        d.officeLostHrs = 0;
        const h = byDate[d.iso];
        const homeArr = h && !skipsOfficeFair(d, planT) ? officeHomeArrMin(h) : null;
        if (homeArr !== null)
            stampOfficeFair(d, planT, homeArr, capMin);
    }
}
function skipsOfficeFair(d, planT) {
    return d.dayType !== 'wd' || d.isDayOff || d.testHrs > 0 || planT <= 0;
}
/** Home late: the evening runway to the cap sets the target (never below the morning floor). Home early: a bit more. */
function stampOfficeFair(d, planT, homeArr, capMin) {
    const K = OFFICE_DLS_;
    d.dlsHomeArrMin = homeArr;
    if (homeArr < K.NORMAL_HOME_ARR_MIN) {
        const fair = r2(planT + Math.min(K.MAX_EARLY_EXTRA_HRS, (K.NORMAL_HOME_ARR_MIN - homeArr) / 60));
        if (fair > planT + 0.05) {
            d.fairTargetHrs = fair;
            d.fairMode = 'early_office';
        }
        return;
    }
    if (!(homeArr > K.NORMAL_HOME_ARR_MIN))
        return;
    const floor = Math.min(planT, K.MORNING_FLOOR_HRS);
    const runway = Math.max(0, (capMin - (homeArr + K.SETTLE_MIN)) / 60);
    const fair = r2(Math.max(floor, Math.min(planT, floor + runway)));
    if (fair >= planT - 0.05)
        return;
    d.fairTargetHrs = fair;
    d.fairMode = 'late_office';
    d.officeLostHrs = r2(planT - fair);
}
/**
 * v12.8.12: when a guardrail pulls tonight's cap before the pace cap, today's Fair Target uses that cap for its
 * evening runway, so obeying it never turns today red. Today, office days only; never raises, never below the floor.
 */
function applyGuardrailCapToFair_(facts, life, hardCapMin, todayISO) {
    var _a;
    const sp = sleepPlan_(life);
    const hard = hardCapMin !== null && hardCapMin !== void 0 ? hardCapMin : sp.paceCapMin;
    facts.tonightCapMin = hard;
    const d = ((_a = facts.todayObj) === null || _a === void 0 ? void 0 : _a.iso) === todayISO ? facts.todayObj : null;
    if (!d || !(hard < sp.paceCapMin) || d.dlsHomeArrMin === undefined)
        return;
    const planT = dayTotTgtHrs_(d);
    if (planT <= 0)
        return;
    const floor = Math.min(planT, OFFICE_DLS_.MORNING_FLOOR_HRS);
    const preCap = dayFairTgtHrs_(d);
    const runway = Math.max(0, (hard - (d.dlsHomeArrMin + OFFICE_DLS_.SETTLE_MIN)) / 60);
    const capped = r2(Math.max(floor, Math.min(preCap, floor + runway)));
    if (capped >= preCap - 0.005)
        return;
    d.fairTargetHrs = capped;
    d.fairCapMin = hard;
    d.capLostHrs = r2(preCap - capped);
    settleCapMode(d, capped, planT);
}
function settleCapMode(d, capped, planT) {
    if (capped > planT + 0.05)
        d.fairMode = 'early_office';
    else if (capped < planT - 0.05)
        d.fairMode = d.fairMode === 'late_office' ? 'late_office' : 'guardrail_cap';
    else {
        d.fairMode = null;
        d.fairTargetHrs = planT;
    }
}

// ---- 12_baseline.ts ----
// AFM WC 27 · 12_baseline.ts · v13.4.7
// Life workbook side tabs: the 6-month Health Baseline (RHR, HRV, social jetlag) and the Settings row in force.
/** Social jetlag = mean sleep midpoint on free mornings (Sat/Sun) minus work mornings (Mon-Fri), in hours. */
function socialJetlagFromMids_(mids) {
    let fS = 0, fN = 0, wS = 0, wN = 0;
    for (const m of mids) {
        const dow = isoDow_(m.iso);
        if (dow === 0 || dow === 6) {
            fS += m.mid;
            fN++;
        }
        else {
            wS += m.mid;
            wN++;
        }
    }
    if (fN < 2 || wN < 2)
        return { hrs: null, freeN: fN, workN: wN };
    return { hrs: Math.round((fS / fN - wS / wN) / 60 * 100) / 100, freeN: fN, workN: wN };
}
/** A night's sleep midpoint (minutes) when onset and wake make a sane night (under 16h). */
function sleepMid(on, wk) {
    return on !== null && wk !== null && wk > on && wk - on <= 960 ? (on + wk) / 2 : null;
}
/** v12.8.7: 6-month baseline (last 183 days of the tab): mean RHR, HRV, and social jetlag. */
function parseHealthBaseline_(values) {
    var _a, _b;
    if (values.length < 3)
        return null;
    const hdr = headerOf(values);
    const cols = ['date', 'sleep_onset_at', 'wake_at', 'resting_hr_bpm', 'hrv_sdnn_ms'].map((h) => hdr.indexOf(h));
    const cD = cols[0];
    if (cD < 0)
        return null;
    const rows = values.slice(1).map((row) => ({ iso: normalizeFeedDateIso_(row[cD]), row })).filter((r) => r.iso !== '');
    if (rows.length === 0)
        return null;
    rows.sort((a, b) => Number(a.iso > b.iso) - Number(a.iso < b.iso));
    const toIso = (_b = (_a = rows[rows.length - 1]) === null || _a === void 0 ? void 0 : _a.iso) !== null && _b !== void 0 ? _b : '';
    const fromIso = addDaysISO_(toIso, -182);
    const s = baselineSamples(rows.filter((x) => x.iso >= fromIso), cols);
    const avg = (xs) => (xs.length > 0 ? r1(sum(xs) / xs.length) : null);
    return { fromISO: fromIso, toISO: toIso, rhr: avg(s.rhr), hrv: avg(s.hrv), jetlag: socialJetlagFromMids_(s.mids) };
}
/** Plausible RHR and HRV readings and sane sleep midpoints. */
function baselineSamples(rows, cols) {
    const [, cOn, cWk, cR, cH] = cols;
    const rhr = [], hrv = [], mids = [];
    for (const { iso, row } of rows) {
        const r = toFiniteNumOrNull_(cellOf(row, cR)), h = toFiniteNumOrNull_(cellOf(row, cH));
        if (r !== null && r > 30 && r < 140)
            rhr.push(r);
        if (h !== null && h > 0 && h < 250)
            hrv.push(h);
        const mid = sleepMid(parseBedtimeRelMin_(cellOf(row, cOn)), parseClockMin_(cellOf(row, cWk)));
        if (mid !== null)
            mids.push({ iso, mid });
    }
    return { rhr, hrv, mids };
}
/** Settings tab: the row with the latest effective_from on or before today. */
function parseLifeSettings_(values, todayISO) {
    if (values.length < 2)
        return null;
    const hdr = headerOf(values);
    const c = (name) => hdr.indexOf(name);
    let pick = null, pickIso = '';
    for (const row of values.slice(1)) {
        if (row.every((v) => v === ''))
            continue;
        const iso = c('effective_from') >= 0 ? normalizeFeedDateIso_(row[c('effective_from')]) : '';
        if (iso > todayISO)
            continue;
        if (!pick || (iso !== '' && iso >= pickIso)) {
            pick = row;
            pickIso = firstStr(iso, pickIso);
        }
    }
    if (!pick)
        return null;
    const p = pick;
    return {
        effectiveFrom: pickIso,
        wakeTargetMin: parseClockMin_(cellOf(p, c('wake_target_time'))),
        sleepTargetMin: toFiniteNumOrNull_(cellOf(p, c('sleep_target_min'))),
        lateExitMin: parseClockMin_(cellOf(p, c('late_exit_time'))),
        libraryPlanStart: normalizeFeedTimeStr_(cellOf(p, c('library_plan_start'))),
        libraryPlanEnd: normalizeFeedTimeStr_(cellOf(p, c('library_plan_end')))
    };
}

// ---- 12_lifefeed.ts ----
// AFM WC 27 · 12_lifefeed.ts · v13.4.7
// Read-only Life Data feed (separate workbook, Script Property LIFE_DATA_SPREADSHEET_ID):
// 'WC27 Feed' (daily summary), 'Daily Raw' (sleep times + location pings), 'Settings', 'Health Baseline …'.
const SHEET_ERROR_RE_ = /^#(?:N\/A|VALUE!|REF!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)$/i;
const isSheetErrorToken_ = (v) => typeof v === 'string' && SHEET_ERROR_RE_.test(v.trim());
/** Real calendar date from a Date cell or 'yyyy-MM-dd…' text, else ''. */
function normalizeFeedDateIso_(val) {
    if (val instanceof Date && !isNaN(val.getTime()))
        return formatDateISO_(val);
    if (isSheetErrorToken_(val))
        return '';
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(txt(val));
    return (m === null || m === void 0 ? void 0 : m[1]) !== undefined && isValidCalendarIso_(m[1]) ? m[1] : '';
}
function toFiniteNumOrNull_(val) {
    if (val === null || val === undefined || typeof val === 'boolean')
        return null;
    if (typeof val === 'number')
        return isFinite(val) ? val : null;
    const s = String(val).trim();
    if (s === '' || isSheetErrorToken_(s))
        return null;
    const n = Number(/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s);
    return isFinite(n) ? n : null;
}
function toBoolOrNull_(val) {
    if (val === null || val === undefined || val === '')
        return null;
    if (typeof val === 'boolean')
        return val;
    if (typeof val === 'number')
        return isFinite(val) ? val !== 0 : null;
    const s = String(val).trim().toLowerCase();
    if (['true', 'yes', 'y', '1'].includes(s))
        return true;
    return ['false', 'no', 'n', '0'].includes(s) ? false : null;
}
function toCircuitStatus_(val) {
    if (typeof val !== 'string' || isSheetErrorToken_(val))
        return '';
    const s = val.trim();
    return s === 'GREEN' || s === 'AMBER' || s === 'RED' ? s : '';
}
/** 'HH:mm' (IST) from a Date, an ISO timestamp with zone, or 'h:mm[:ss][ AM|PM]' text; anything else ''. */
function normalizeFeedTimeStr_(val) {
    var _e;
    if (val instanceof Date)
        return isNaN(val.getTime()) ? '' : Utilities.formatDate(val, CONFIG.TZ, 'HH:mm');
    if (val === null || val === undefined)
        return '';
    const s = String(val).trim();
    if (s === '' || isSheetErrorToken_(s))
        return '';
    return (_e = zonedClock(s)) !== null && _e !== void 0 ? _e : plainClock(s);
}
/** '2026-05-01T21:05:00+05:30' -> IST 'HH:mm' ('' when invalid); null when the text has no zone. */
function zonedClock(s) {
    var _e;
    const z = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.exec(s);
    if (!z)
        return null;
    const ok = normalizeFeedDateIso_(z[1]) !== '' && Number(z[2]) <= 23 && Number(z[3]) <= 59 && Number((_e = z[4]) !== null && _e !== void 0 ? _e : 0) <= 59;
    const dt = new Date(s.replace(' ', 'T'));
    return ok && !isNaN(dt.getTime()) ? Utilities.formatDate(dt, CONFIG.TZ, 'HH:mm') : '';
}
/** '[yyyy-MM-dd ]h:mm[:ss][ AM|PM]' -> 'HH:mm', else ''. */
function plainClock(s) {
    var _e;
    const m = /^(?:(\d{4}-\d{2}-\d{2})[T\s])?(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)?$/i.exec(s);
    if (!m || (m[1] !== undefined && normalizeFeedDateIso_(m[1]) === '') || Number((_e = m[4]) !== null && _e !== void 0 ? _e : 0) > 59)
        return '';
    const h = hour24(Number(m[2]), str(m[5]).toUpperCase());
    const mm = Number(m[3]);
    return h === null || h > 23 || mm > 59 ? '' : `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
function hour24(h, ap) {
    if (ap === '')
        return h;
    if (h < 1 || h > 12)
        return null;
    if (ap === 'PM' && h < 12)
        return h + 12;
    return ap === 'AM' && h === 12 ? 0 : h;
}
/** 'HH:mm' -> minutes since midnight, else null. */
function lifeClockMin_(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(txt(hhmm));
    if (!m)
        return null;
    const h = Number(m[1]), mm = Number(m[2]);
    return h <= 23 && mm <= 59 ? h * 60 + mm : null;
}
const parseClockMin_ = (val) => lifeClockMin_(normalizeFeedTimeStr_(val));
/** Sleep onset relative to midnight: 18:00-23:59 -> negative, 00:00-11:59 -> positive, noon-6 PM -> null. */
function parseBedtimeRelMin_(val) {
    const m = parseClockMin_(val);
    if (m === null)
        return null;
    if (m >= 18 * 60)
        return m - 1440;
    return m < 12 * 60 ? m : null;
}
/** Minutes (any day offset) -> '9:05 PM'. */
function formatRelMinClock_(relMin) {
    if (relMin === null || relMin === undefined || !isFinite(relMin))
        return '';
    const mNorm = ((Math.round(relMin) % 1440) + 1440) % 1440;
    const h24 = Math.floor(mNorm / 60), mm = mNorm % 60;
    return `${numOrDefault(h24 % 12, 12)}:${mm < 10 ? '0' : ''}${mm} ${h24 >= 12 ? 'PM' : 'AM'}`;
}
const feedAge = (todayISO, iso) => diffDaysISO_(iso, todayISO);
function computeBedtime7d_(rows, todayISO) {
    var _e, _f, _g;
    const windowDays = 7, minObs = 3;
    const startISO = addDaysISO_(todayISO, -(windowDays - 1));
    const vals = rows
        .flatMap((r) => (isNum(r.bedtimeRelMin) && r.date >= startISO && r.date <= todayISO ? [r.bedtimeRelMin] : []))
        .sort((a, b) => a - b);
    const n = vals.length;
    const base = { windowDays, n, missingNights: Math.max(0, windowDays - n) };
    if (n === 0)
        return { ...base, medianLabel: '', swingMin: null, lateCount: 0, latePct: 0, isDrifting: false };
    const mid = Math.floor(n / 2);
    const medianRelMin = n % 2 === 1 ? ((_e = vals[mid]) !== null && _e !== void 0 ? _e : 0) : Math.round((((_f = vals[mid - 1]) !== null && _f !== void 0 ? _f : 0) + ((_g = vals[mid]) !== null && _g !== void 0 ? _g : 0)) / 2);
    const mean = sum(vals) / n;
    const variance = n > 1 ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n : 0;
    const swingMin = Math.round(Math.sqrt(variance));
    const lateCount = vals.filter((v) => v >= 0).length;
    const latePct = Math.round((lateCount / n) * 100);
    return {
        ...base, medianLabel: formatRelMinClock_(medianRelMin), swingMin, lateCount, latePct,
        isDrifting: n >= minObs && (swingMin > 45 || latePct > 20)
    };
}
/** v12.8.17: latest Physical Circuit Breaker status on or before today, with that day's own values. */
function latestCircuit_(rows, todayISO) {
    const it = [...rows].reverse().find((r) => r.date <= todayISO && r.circuitStatus !== '');
    if (!it)
        return { status: '', date: '', ageDays: null, rhrDelta28d: null, hrvLnZ28d: null, restingHrBpm: null, hrvSdnnMs: null, sleepMin: null };
    return {
        status: it.circuitStatus, date: it.date, ageDays: feedAge(todayISO, it.date),
        rhrDelta28d: it.rhrDelta28d, hrvLnZ28d: it.hrvLnZ28d, restingHrBpm: it.restingHrBpm, hrvSdnnMs: it.hrvSdnnMs, sleepMin: it.sleepMin
    };
}
const headerOf = (values) => { var _e; return ((_e = values[0]) !== null && _e !== void 0 ? _e : []).map((h) => txt(h).toLowerCase()); };
const cellOf = (row, idx) => (idx >= 0 && row.length > idx ? row[idx] : undefined);
function parseRawDays(values, todayISO) {
    const out = {};
    if (!values || values.length < 2)
        return out;
    const hdr = headerOf(values);
    const idx = (name, fallback = -1) => (hdr.includes(name) ? hdr.indexOf(name) : fallback);
    const c = {
        date: idx('date', 0), sleep: idx('sleep_overnight_min', 1), onset: idx('sleep_onset_at', 2), wake: idx('wake_at', 3),
        homeDep: idx('home_departure_time'), libArr: idx('library_arrival_time'), offArr: idx('office_arrival_time'),
        offDep: idx('office_departure_time'), libDep: idx('library_departure_time'), homeArr: idx('home_arrival_time'),
        train: idx('train_ping_leave_time'), phone: idx('iphone_app_min_prev_day'), steps: idx('steps'),
        rhr: idx('resting_hr_bpm'), hrv: idx('hrv_sdnn_ms')
    };
    for (const rr of values.slice(1)) {
        if (rr.length === 0)
            continue;
        const iso = normalizeFeedDateIso_(rr[c.date]);
        if (iso === '' || iso > todayISO)
            continue;
        const time = (i) => normalizeFeedTimeStr_(cellOf(rr, i));
        const n = (i) => toFiniteNumOrNull_(cellOf(rr, i));
        const bed = parseBedtimeRelMin_(cellOf(rr, c.onset));
        const wake = parseClockMin_(cellOf(rr, c.wake));
        const day = {
            bedtimeRelMin: bed, bedtimeLabel: formatRelMinClock_(bed), wakeMin: wake, wakeLabel: formatRelMinClock_(wake),
            rawSleepMin: n(c.sleep), homeDepartureTime: time(c.homeDep), libraryArrivalTime: time(c.libArr),
            officeArrivalTime: time(c.offArr), officeDepartureTime: time(c.offDep), libraryDepartureTime: time(c.libDep),
            homeArrivalTime: time(c.homeArr), trainLeaveTime: time(c.train), phonePrevMin: n(c.phone), steps: n(c.steps),
            restingHrBpm: n(c.rhr), hrvSdnnMs: n(c.hrv)
        };
        if (Object.values(day).some((v) => v !== null && v !== ''))
            out[iso] = day;
    }
    return out;
}
const NO_RAW = {
    bedtimeRelMin: null, bedtimeLabel: '', wakeMin: null, wakeLabel: '', rawSleepMin: null, homeDepartureTime: '', libraryArrivalTime: '',
    officeArrivalTime: '', officeDepartureTime: '', libraryDepartureTime: '', homeArrivalTime: '', trainLeaveTime: '',
    phonePrevMin: null, steps: null, restingHrBpm: null, hrvSdnnMs: null
};
/** WC27 Feed values win; Daily Raw fills the gaps. feed = null for a Daily-Raw-only day. */
function feedRow(iso, raw, feed) {
    var _e, _f, _g, _h;
    const rw = raw !== null && raw !== void 0 ? raw : NO_RAW;
    const cell = (k) => feed === null || feed === void 0 ? void 0 : feed[k];
    const n = (k) => toFiniteNumOrNull_(cell(k));
    const screenPrev = n('screenPrev');
    return {
        date: iso,
        sleepMin: (_e = n('sleep')) !== null && _e !== void 0 ? _e : rw.rawSleepMin,
        sleep7dAvgMin: n('sleep7d'),
        screenTimeMin: screenPrev !== null && screenPrev !== void 0 ? screenPrev : n('appOnDate'),
        ...(feed ? { screenTimeDate: screenPrev !== null ? addDaysISO_(iso, -1) : iso } : {}),
        libraryArrivalTime: firstStr(normalizeFeedTimeStr_(cell('libArr')), rw.libraryArrivalTime),
        steps: (_f = n('steps')) !== null && _f !== void 0 ? _f : rw.steps,
        exerciseMin: n('exMin'),
        restingHrBpm: (_g = n('rhr')) !== null && _g !== void 0 ? _g : rw.restingHrBpm,
        hrvSdnnMs: (_h = n('hrv')) !== null && _h !== void 0 ? _h : rw.hrvSdnnMs,
        homeDepartureTime: rw.homeDepartureTime,
        officeArrivalTime: rw.officeArrivalTime,
        officeDepartureTime: firstStr(normalizeFeedTimeStr_(cell('offDep')), rw.officeDepartureTime),
        isLateOfficeExit: toBoolOrNull_(cell('lateExit')),
        bedtimeRelMin: rw.bedtimeRelMin, bedtimeLabel: rw.bedtimeLabel,
        wakeMin: rw.wakeMin, wakeLabel: rw.wakeLabel,
        libraryDepartureTime: rw.libraryDepartureTime, homeArrivalTime: rw.homeArrivalTime,
        trainLeaveTime: rw.trainLeaveTime, phonePrevMin: rw.phonePrevMin,
        circuitStatus: toCircuitStatus_(cell('circuit')), rhrDelta28d: n('rhrDelta28'), hrvLnZ28d: n('hrvLnZ28')
    };
}
/** True when the feed row says anything (pings after the library-departure column don't count, as before). */
function feedRowHasAny(r) {
    const nums = [r.sleepMin, r.sleep7dAvgMin, r.screenTimeMin, r.steps, r.exerciseMin, r.restingHrBpm, r.hrvSdnnMs, r.bedtimeRelMin, r.wakeMin, r.rhrDelta28d, r.hrvLnZ28d];
    const texts = [r.libraryArrivalTime, r.officeDepartureTime, r.homeDepartureTime, r.officeArrivalTime, r.circuitStatus];
    return nums.some((v) => v !== null) || texts.some((t) => t !== '') || r.isLateOfficeExit !== null;
}
const FEED_COLS = {
    sleep: ['sleep_overnight_min'], sleep7d: ['sleep_7night_avg_min', 'sleep_7d_avg_min'], screenPrev: ['iphone_app_min_prev_day'],
    libArr: ['library_arrival_time'], appOnDate: ['app_minutes_on_date'], steps: ['steps'],
    exMin: ['exercise_min'], rhr: ['resting_hr_bpm'], hrv: ['hrv_sdnn_ms'], offDep: ['office_departure_time'],
    lateExit: ['is_late_office_exit'], circuit: ['circuit_status'], rhrDelta28: ['rhr_delta_28d'], hrvLnZ28: ['hrv_ln_z_28d']
};
function parseFeedDays(values, todayISO, rawByDate) {
    var _e;
    const out = {};
    const hdr = headerOf(values);
    const cDate = hdr.indexOf('date');
    if (values.length < 2 || cDate < 0)
        return out;
    const cols = Object.entries(FEED_COLS).map(([k, names]) => { var _e; return [k, (_e = names.map((nm) => hdr.indexOf(nm)).find((i) => i >= 0)) !== null && _e !== void 0 ? _e : -1]; });
    for (const row of values.slice(1)) {
        const iso = normalizeFeedDateIso_(row[cDate]);
        if (iso === '' || iso > todayISO)
            continue;
        const cells = Object.fromEntries(cols.map(([k, i]) => [k, cellOf(row, i)]));
        const r = feedRow(iso, (_e = rawByDate[iso]) !== null && _e !== void 0 ? _e : null, cells);
        if (feedRowHasAny(r))
            out[iso] = r;
    }
    return out;
}
function emptyLifeData(todayISO, configured) {
    return {
        configured, ageDays: null, isStale: configured, today: null, yesterdayHrv: null,
        latestMovement: null, latestHr: null, bedtime7d: computeBedtime7d_([], todayISO), circuit: latestCircuit_([], todayISO), recent: []
    };
}
function toLifeDay(r) {
    var _e, _f, _g, _h;
    return {
        date: r.date, sleepMin: r.sleepMin, wakeMin: r.wakeMin, bedtimeRelMin: r.bedtimeRelMin, phonePrevMin: (_e = r.phonePrevMin) !== null && _e !== void 0 ? _e : null,
        steps: r.steps, restingHrBpm: r.restingHrBpm, hrvSdnnMs: r.hrvSdnnMs, homeDep: r.homeDepartureTime, libArr: r.libraryArrivalTime,
        libDep: (_f = r.libraryDepartureTime) !== null && _f !== void 0 ? _f : '', offArr: r.officeArrivalTime, offDep: r.officeDepartureTime, homeArr: (_g = r.homeArrivalTime) !== null && _g !== void 0 ? _g : '',
        trainLeave: (_h = r.trainLeaveTime) !== null && _h !== void 0 ? _h : ''
    };
}
const roundOrNull = (v) => (isNum(v) ? Math.round(v) : null);
function todaySignals(byDate, recent, todayISO, circuit) {
    var _e, _f, _g;
    const t = (_e = byDate[todayISO]) !== null && _e !== void 0 ? _e : feedRow(todayISO, null, null);
    const sleep7dRow = [byDate[todayISO], byDate[addDaysISO_(todayISO, -1)]].find((r) => r !== undefined && r.sleep7dAvgMin !== null);
    const latest = [...recent].reverse();
    const fresh = (r) => feedAge(todayISO, r.date) <= 2;
    const screen = latest.find((r) => r.screenTimeMin !== null && fresh(r));
    const lib = latest.find((r) => r.libraryArrivalTime !== '' && fresh(r));
    return {
        date: todayISO, sleepMin: roundOrNull(t.sleepMin), sleep7dAvgMin: roundOrNull(sleep7dRow === null || sleep7dRow === void 0 ? void 0 : sleep7dRow.sleep7dAvgMin),
        screenTimeMin: roundOrNull(screen === null || screen === void 0 ? void 0 : screen.screenTimeMin), screenTimeDate: screen ? (_f = screen.screenTimeDate) !== null && _f !== void 0 ? _f : screen.date : '',
        libraryArrivalTime: (_g = lib === null || lib === void 0 ? void 0 : lib.libraryArrivalTime) !== null && _g !== void 0 ? _g : '',
        todayLibraryArrivalTime: t.libraryArrivalTime, todayHomeDepartureTime: t.homeDepartureTime,
        todayOfficeArrivalTime: t.officeArrivalTime, todayOfficeDepartureTime: t.officeDepartureTime,
        todaySteps: roundOrNull(t.steps),
        wakeMin: t.wakeMin, wakeLabel: t.wakeLabel, circuit
    };
}
function yesterdayHrvOf(byDate, recent, todayISO) {
    const yestISO = addDaysISO_(todayISO, -1);
    const y = byDate[yestISO];
    if (y && y.hrvSdnnMs !== null)
        return { date: yestISO, value: r1(y.hrvSdnnMs), isFallbackDate: false };
    const prior = [...recent].reverse().find((r) => r.hrvSdnnMs !== null && r.date < todayISO);
    return prior && prior.hrvSdnnMs !== null && feedAge(todayISO, prior.date) <= 3
        ? { date: prior.date, value: r1(prior.hrvSdnnMs), isFallbackDate: true }
        : null;
}
function parseLifeDataFeedRows_(values, todayISO, rawValues) {
    var _e, _f;
    const rawByDate = parseRawDays(rawValues, todayISO);
    const byDate = parseFeedDays(values, todayISO, rawByDate);
    for (const [iso, raw] of Object.entries(rawByDate))
        if (raw && !byDate[iso])
            byDate[iso] = feedRow(iso, raw, null);
    const parsed = Object.values(byDate).filter((r) => r !== undefined).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (parsed.length === 0)
        return emptyLifeData(todayISO, true);
    const recent = parsed.slice(-14).map(({ libraryDepartureTime: _a, homeArrivalTime: _b, phonePrevMin: _c, trainLeaveTime: _d, ...rest }) => rest);
    const ageDays = feedAge(todayISO, (_f = (_e = recent[recent.length - 1]) === null || _e === void 0 ? void 0 : _e.date) !== null && _f !== void 0 ? _f : '');
    const latest = [...recent].reverse();
    const circuit = latestCircuit_(parsed, todayISO);
    return {
        configured: true, ageDays, isStale: ageDays > 2, ...healthFreshness(parsed, todayISO),
        today: todaySignals(byDate, recent, todayISO, circuit),
        yesterdayHrv: yesterdayHrvOf(byDate, recent, todayISO),
        latestMovement: latestMovementOf(latest), latestHr: latestHrOf(latest),
        bedtime7d: computeBedtime7d_(parsed, todayISO), circuit, recent, history: parsed.map(toLifeDay)
    };
}
/** The newest day with any health reading; missing when none or 2+ days old. */
function healthFreshness(parsed, todayISO) {
    var _e;
    const health = [...parsed].reverse().find((r) => [r.sleepMin, r.wakeMin, r.steps, r.restingHrBpm, r.hrvSdnnMs].some((v) => v !== null));
    return { latestHealthDate: (_e = health === null || health === void 0 ? void 0 : health.date) !== null && _e !== void 0 ? _e : '', healthMissing: health ? feedAge(todayISO, health.date) >= 2 : true };
}
function latestMovementOf(latest) {
    const move = latest.find((r) => r.steps !== null);
    if ((move === null || move === void 0 ? void 0 : move.steps) === undefined || move.steps === null)
        return null;
    return { date: move.date, steps: Math.round(move.steps), exerciseMin: roundOrNull(move.exerciseMin) };
}
function latestHrOf(latest) {
    const hr = latest.find((r) => r.restingHrBpm !== null);
    if ((hr === null || hr === void 0 ? void 0 : hr.restingHrBpm) === undefined || hr.restingHrBpm === null)
        return null;
    return { date: hr.date, value: Math.round(hr.restingHrBpm) };
}
const gridOf = (sh, maxRows, maxCols) => sh.getRange(1, 1, Math.min(sh.getLastRow(), maxRows), Math.min(sh.getLastColumn(), maxCols)).getValues();
function readLifeWorkbook(lifeSs, todayISO) {
    const feedSheet = lifeSs.getSheetByName('WC27 Feed');
    if (!feedSheet)
        return { ...emptyLifeData(todayISO, true), error: 'WC27 Feed tab not found' };
    const feedValues = feedSheet.getLastRow() >= 2 && feedSheet.getLastColumn() >= 1 ? gridOf(feedSheet, 1500, 20) : [];
    const raw = readDailyRaw(lifeSs);
    const result = parseLifeDataFeedRows_(feedValues, todayISO, raw.values);
    if (raw.error !== '')
        result.rawError = raw.error;
    const settings = lifeSs.getSheetByName('Settings');
    if (settings && settings.getLastRow() >= 2)
        result.settings = parseLifeSettings_(gridOf(settings, 60, 20), todayISO);
    const base = lifeSs.getSheets().find((sh) => /^health baseline/i.test(sh.getName()));
    if (base && base.getLastRow() >= 3)
        result.baseline = parseHealthBaseline_(gridOf(base, 800, 10));
    const analysis = readAnalysis_(lifeSs, todayISO);
    result.analysis = analysis.days;
    if (analysis.error !== '')
        result.analysisError = analysis.error;
    return result;
}
/** The Daily Raw tab is optional; a read error is kept and shown, never thrown. */
function readDailyRaw(lifeSs) {
    try {
        const raw = lifeSs.getSheetByName('Daily Raw');
        return { values: raw && raw.getLastRow() >= 2 && raw.getLastColumn() >= 4 ? gridOf(raw, 1500, 16) : null, error: '' };
    }
    catch (e) {
        const error = errMsg(e);
        console.error('Daily Raw read error:', error);
        return { values: null, error };
    }
}
/** Cached 3 min per study day; pull-to-refresh (forceFresh) skips the cache so a new ping shows at once. */
function readLifeDataFeed_(todayISO, forceFresh) {
    var _e;
    const sheetId = prop('LIFE_DATA_SPREADSHEET_ID').trim();
    if (sheetId === '')
        return emptyLifeData(todayISO, false);
    const cacheKey = 'wc27_life_data_feed_v10_' + todayISO; // v10: + Analysis rows
    try {
        const cached = forceFresh ? '' : str(cache().get(cacheKey));
        if (cached !== '')
            return JSON.parse(cached);
        const result = readLifeWorkbook(SpreadsheetApp.openById(sheetId), todayISO);
        if (((_e = result.error) !== null && _e !== void 0 ? _e : '') === '')
            cachePutSafe_(cacheKey, JSON.stringify(result), 180);
        return result;
    }
    catch (err) {
        return { ...emptyLifeData(todayISO, true), error: errMsg(err) };
    }
}

// ---- 13_match.ts ----
// AFM WC 27 · 13_match.ts · v13.4.7
// The live match: each chapter is a match (6 runs per lecture hour); each study day is an innings.
/** How a finished day bats: badge, dismissal text and wickets lost (0-2). */
function judgeDay(d) {
    if (d.testHrs > 0)
        return { badge: 'test day', dismissal: `not out (Mock Test ${d.testHrs}h)`, wickets: 0, pct: null };
    if (d.dataTrust === 'unlogged')
        return { badge: 'b unlogged', dismissal: 'b Unlogged (2W)', wickets: 2, pct: null };
    const tgt = dayFairTgtHrs_(d);
    if (tgt <= 0)
        return { badge: 'rest', dismissal: 'rest (no target)', wickets: 0, pct: null };
    const pct = Math.round((dayTotCreditHrs_(d) / tgt) * 100);
    if (pct >= 115)
        return { badge: '6s 1', dismissal: `not out (${pct}%)`, wickets: 0, pct };
    if (pct >= CONFIG.HIT_THRESHOLD_PCT)
        return { badge: pct >= 100 ? '4s 1' : 'safe', dismissal: `not out (${pct}%)`, wickets: 0, pct };
    const wickets = pct >= 65 ? 1 : 2;
    const kind = pct < CONFIG.COLLAPSE_THRESHOLD_PCT ? 'Collapse' : 'Short';
    return { badge: 'b ' + kind.toLowerCase(), dismissal: `b ${kind} (${pct}% · ${wickets}W)`, wickets, pct };
}
const BATTING = { badge: 'batting', dismissal: 'batting (in progress)', wickets: 0, pct: null };
function computeMatch_(facts, todayISO) {
    const { chapters, dailyRows, latestCumHrs } = facts;
    const found = chapters.findIndex((ch) => latestCumHrs < ch.endHrs - 0.05);
    const liveIdx = found === -1 ? chapters.length - 1 : found;
    const live = chapters[liveIdx];
    if (!live)
        throw new Error('No chapters.');
    markChapters(chapters, liveIdx, latestCumHrs);
    const innings = matchInningsOf(facts, todayISO, live, chapters[liveIdx - 1]);
    return { liveChapterIdx: liveIdx, liveMatch: live, wins: liveIdx, ...innings, weekBalls: weekBallsOf(dailyRows, todayISO) };
}
function markChapters(chapters, liveIdx, latestCumHrs) {
    chapters.forEach((ch, idx) => {
        if (idx < liveIdx) {
            ch.status = 'WON';
            ch.result = `Chased ${ch.target}`;
        }
        else if (idx === liveIdx) {
            const need = Math.max(0, ch.target - Math.max(0, Math.round((latestCumHrs - ch.startHrs) * 6)));
            ch.status = 'LIVE';
            ch.result = `Need ${need} (${(need / 6).toFixed(1)}h)`;
        }
        else {
            ch.status = 'UPCOMING';
            ch.result = `Target ${ch.target}`;
        }
    });
}
const runsIn = (live, hrs) => Math.round((hrs - live.startHrs) * 6);
function matchInningsOf(facts, todayISO, live, prevChapter) {
    const m = { live, prevChapter, todayISO };
    const matchInnings = [], fow = [];
    let matchWickets = 0, matchOversDec = 0, cumStart = facts.openHrs; // runs from before the plan belong to no innings
    for (const d of facts.dailyRows) {
        const dayStart = cumStart;
        cumStart = d.cumHrs;
        if (!inLiveMatch(d, dayStart, live, todayISO))
            continue;
        const { inn, j, overs } = inningsOf(m, d, dayStart);
        matchOversDec += overs;
        // v12.8.6: no new fall of wicket once all 10 are down
        if (j.wickets > 0 && matchWickets < 10) {
            matchWickets = Math.min(10, matchWickets + j.wickets);
            fow.push(`${matchWickets}-${Math.max(0, runsIn(live, d.cumHrs))} (${d.dayShort}, ${j.pct === null ? 'unlogged' : `${j.pct}%`})`);
        }
        matchInnings.push(inn);
    }
    return { matchInnings, fow, matchWickets, matchOversDec };
}
/** One day's innings; today bats on (no verdict) until it is marked done. */
function inningsOf(m, d, dayStart) {
    const { live, prevChapter } = m;
    const plannedHrs = plannedInMatch(d, live);
    const runs = Math.max(0, runsIn(live, Math.max(d.cumHrs, live.startHrs)) - runsIn(live, Math.max(dayStart, live.startHrs)));
    const batting = d.iso === m.todayISO && !d.done;
    const j = batting ? BATTING : judgeDay(d);
    const carried = prevChapter && dayStart < live.startHrs && d.cumHrs > live.startHrs ? carryNote(d, runs, prevChapter) : '';
    return {
        inn: { day: d.label, badge: j.badge, dismissal: j.dismissal + carried, runs, balls: Math.round(plannedHrs * 6), isShort: j.wickets > 0, dls: Boolean(d.fairMode) && !batting },
        j, overs: batting ? Math.min(plannedHrs, d.creditedWatchedHrs) : plannedHrs
    };
}
/** v12.8.19: a day belongs to this match by where its batting STARTED (0.05h = the 3-minute chapter tolerance). */
function inLiveMatch(d, dayStart, live, todayISO) {
    if (d.iso > todayISO || d.isDayOff)
        return false;
    return !(dayStart < live.startHrs - 0.05 && d.cumHrs <= live.startHrs + 0.05);
}
/** Planned lecture hours inside this match (a day's plan can start in the previous one). */
function plannedInMatch(d, live) {
    return d.planPos !== null && d.planPos > live.startHrs ? Math.min(d.lecTargetHrs, Math.max(0, d.planPos - live.startHrs)) : d.lecTargetHrs;
}
/** A day that crossed into this match notes the runs it scored in the previous one. */
function carryNote(d, runs, prevChapter) {
    const priorRuns = Math.max(0, Math.round(d.creditedWatchedHrs * 6) - runs);
    return priorRuns > 0 ? ` · ${priorRuns} runs in M${prevChapter.id}` : '';
}
function weekBallsOf(dailyRows, todayISO) {
    const rawTodayIdx = dailyRows.findIndex((d) => d.iso === todayISO);
    const todayListIdx = rawTodayIdx >= 0 ? rawTodayIdx : Math.max(0, dailyRows.length - 1);
    return dailyRows.slice(Math.max(0, todayListIdx - 6), Math.min(dailyRows.length, todayListIdx + 2)).map((d) => ballOf(d, todayISO));
}
function ballOf(d, todayISO) {
    const pending = { label: d.dayShort, status: 'pending' };
    if (d.iso > todayISO || (d.iso === todayISO && !d.done) || d.isDayOff)
        return pending;
    if (d.testHrs > 0)
        return { label: d.dayShort, status: 'hit' };
    const pct = dayFairPct_(d);
    if (pct === null)
        return pending; // no target = rest day, never a free hit
    return { label: d.dayShort, status: pct < CONFIG.HIT_THRESHOLD_PCT ? 'short' : 'hit', dls: Boolean(d.fairMode) };
}

// ---- 14_stats.ts ----
// AFM WC 27 · 14_stats.ts · v13.4.7
// Study stats: the goal (two finish lines), recent form, Performance Index, streaks, hours lost.
function calcStats_(arr) {
    var _a;
    if (arr.length === 0)
        return { n: 0, avg: 0, median: 0, mode: 0, sd: 0, variance: 0, cv: 0, q1: 0, iqr: 0, min: 0, max: 0 };
    const s = [...arr].sort((a, b) => a - b);
    const at = (i) => { var _a; return (_a = s[i]) !== null && _a !== void 0 ? _a : 0; };
    const n = s.length;
    const mean = sum(s) / n;
    const mid = Math.floor(n / 2);
    const median = n % 2 !== 0 ? at(mid) : (at(mid - 1) + at(mid)) / 2;
    const variance = s.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
    const sd = Math.sqrt(variance);
    const q1 = at(Math.floor((n - 1) * 0.25)), q3 = at(Math.floor((n - 1) * 0.75));
    const freq = new Map();
    let mode = at(0), bestCount = 0;
    for (const v of s) {
        const b = Math.round(v * 2) / 2;
        const f = ((_a = freq.get(b)) !== null && _a !== void 0 ? _a : 0) + 1;
        freq.set(b, f);
        if (f > bestCount || (f === bestCount && b > mode)) {
            bestCount = f;
            mode = b;
        }
    }
    return {
        n, avg: r1(mean), median: r1(median), mode, sd: r2(sd), variance: r2(variance), cv: Math.round(mean > 0 ? (sd / mean) * 100 : 0),
        q1: r1(q1), iqr: r1(q3 - q1), min: r1(at(0)), max: r1(at(n - 1))
    };
}
/** v12.8.6: the goal = main lectures by the Hard deadline + their 3:1 revision by the Revision deadline. */
function goalDeadlines_(plan) {
    const lecISO = firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO);
    const revISO = firstStr(plan.revDeadlineISO, CONFIG.REV_DEADLINE_ISO);
    return { lecISO, revISO: revISO < lecISO ? lecISO : revISO };
}
function computeGoal_(facts, todayISO, plan) {
    const dl = goalDeadlines_(plan);
    const rate = (k) => num(plan[k]);
    const today = todayLeftHrs(facts, todayISO);
    const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
    const revTotal = facts.revTotalHrs;
    const revLeft = Math.max(0, revTotal - facts.revDoneHrs);
    const tot = { wd: rate('wdLec') + rate('wdRev'), sat: rate('satLec') + rate('satRev'), sun: rate('sunLec') + rate('sunRev') };
    const n = countPlanDays({ todayISO, dl, offSet: new Set(facts.offDates), today, tot });
    // Past a finish line with work left: no per-day number (null); the cards say "Past deadline"
    const lecPerDay = perDayOrNull(lecLeft, n.lecDays);
    const revPerDay = perDayOrNull(revLeft, n.revDays);
    // Weekdays at plan hours -> what every Saturday and Sunday has to carry
    const weTotal = n.nWeRev > 0 ? Math.max(0, (lecLeft + revLeft - today.lec - today.rev - n.nWdRev * tot.wd) / n.nWeRev) : null;
    const weLec = n.nWeLec > 0 ? Math.max(0, (lecLeft - today.lec - n.nWdLec * rate('wdLec')) / n.nWeLec) : null;
    return {
        lecDeadlineISO: dl.lecISO, revDeadlineISO: dl.revISO,
        lecLeftHrs: r1(lecLeft), revLeftHrs: r1(revLeft), revTotalHrs: r1(revTotal), totalLeftHrs: r1(lecLeft + revLeft), revDays: n.revDays,
        lecPerDay: lecPerDay === null ? null : r1(lecPerDay), revPerDay: revPerDay === null ? null : r1(revPerDay),
        needPerDay: r1((lecPerDay !== null && lecPerDay !== void 0 ? lecPerDay : lecLeft) + (revPerDay !== null && revPerDay !== void 0 ? revPerDay : revLeft)),
        wdTargetHrs: r1(tot.wd), weekendNeedHrs: weTotal === null ? null : r1(Math.max(weTotal, weLec !== null && weLec !== void 0 ? weLec : 0)), planCapHrs: r1(n.planCap)
    };
}
/** Today's unfinished hours. Closed = logged as done or a real day off ("Y"); a 0-hour buffer row still counts as a day. */
function todayLeftHrs(facts, todayISO) {
    const today = facts.dailyRows.find((d) => d.iso === todayISO);
    if (!today)
        return { closed: false, lec: 0, rev: 0 };
    if (today.done || facts.offDates.includes(todayISO))
        return { closed: true, lec: 0, rev: 0 };
    return { closed: false, lec: Math.max(0, today.lecTargetHrs - today.watchedHrs), rev: Math.max(0, today.revTargetHrs - today.revDoneHrs) };
}
/** Study days left before each deadline (days off skipped), split weekday/weekend, and the plan hours they hold. */
function countPlanDays(g) {
    const n = { lecDays: 0, revDays: 0, nWdLec: 0, nWeLec: 0, nWdRev: 0, nWeRev: 0, planCap: 0 };
    for (let off = 0; off < 400; off++) {
        const iso = addDaysISO_(g.todayISO, off);
        if (iso > g.dl.revISO)
            break;
        if (g.offSet.has(iso) || (off === 0 && g.today.closed))
            continue;
        const inLec = iso <= g.dl.lecISO;
        n.revDays++;
        if (inLec)
            n.lecDays++;
        if (off === 0)
            n.planCap += g.today.lec + g.today.rev;
        else
            countFutureDay(n, isoDow_(iso), inLec, g.tot);
    }
    return n;
}
function countFutureDay(n, dow, inLec, tot) {
    if (isWeekdayDow(dow)) {
        n.planCap += tot.wd;
        n.nWdRev++;
        if (inLec)
            n.nWdLec++;
        return;
    }
    n.planCap += dow === 6 ? tot.sat : tot.sun;
    n.nWeRev++;
    if (inLec)
        n.nWeLec++;
}
/** Hours a day to finish by the deadline; null when past it with work left. */
function perDayOrNull(left, days) {
    if (days > 0)
        return left / days;
    return left > 0.01 ? null : 0;
}
const DOW_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Hours lost vs the Fair Target on a missed day: weekends, the library block (first 3h), office/home (the rest). */
function lossOf(d, fT, hT) {
    const shortH = Math.max(0, fT - hT);
    if (d.dayType !== 'wd')
        return { lib: 0, offHome: 0, wknd: shortH };
    const lib = Math.max(0, Math.min(3.0, fT) - hT);
    return { lib, offHome: Math.max(0, shortH - lib), wknd: 0 };
}
function isReserveLecture_(lec, mainCap) {
    if (!lec)
        return true;
    const c = lec.code.trim().toLowerCase();
    return c.startsWith('theory') || c.startsWith('ai_') || c.startsWith('ai ') || lec.startHrs >= mainCap - 0.02;
}
function oldestUnrevised(facts, todayISO) {
    const first = facts.lectures.find((l) => !isReserveLecture_(l, facts.mainSyllabusHrs) && l.endHrs > facts.revisedLectureHrs + 0.02 && l.startHrs < facts.latestCumHrs - 0.02);
    if (!first)
        return { code: '', days: 0 };
    const watched = facts.dailyRows.find((d) => d.iso <= todayISO && d.cumHrs >= first.endHrs - 0.05);
    return { code: first.code, days: watched ? Math.max(0, diffDaysISO_(watched.iso, todayISO)) : 0 };
}
function weekTotals(rows, todayISO) {
    const dow = isoDow_(todayISO);
    const monIso = addDaysISO_(todayISO, -(dow === 0 ? 6 : dow - 1));
    const sunIso = addDaysISO_(monIso, 6);
    let lecDone = 0, lecTgt = 0, revDone = 0, revTgt = 0;
    for (const d of rows) {
        if (d.iso >= monIso && d.iso <= todayISO) {
            lecDone += d.creditedWatchedHrs;
            revDone += d.revDoneHrs;
        }
        if (d.iso >= monIso && d.iso <= sunIso && !d.isDayOff) {
            lecTgt += d.lecTargetHrs;
            revTgt += d.revTargetHrs;
        }
    }
    return {
        thisWeekLecHrs: r1(lecDone), thisWeekLecTargetHrs: r1(numOrDefault(lecTgt, 32)),
        thisWeekRevHrs: r1(revDone), thisWeekRevTargetHrs: r1(numOrDefault(revTgt, 10.75))
    };
}
/**
 * v13.4.3: actual vs planned hours of every Mon-Sun week so far (rows go top to bottom, by date), counted like weekTotals.
 * W1 starts on the first Monday; the days before it are W0. The current week carries its full plan.
 */
function weeklyHistoryOf(rows, todayISO) {
    const weeks = [];
    for (const d of rows) {
        const dow = isoDow_(d.iso);
        const sunIso = addDaysISO_(d.iso, dow === 0 ? 0 : 7 - dow);
        let w = weeks[weeks.length - 1];
        if ((w === null || w === void 0 ? void 0 : w.endISO) !== sunIso) {
            if (d.iso > todayISO)
                break;
            w = { wk: w ? w.wk + 1 : Number(dow === 1), startISO: d.iso, endISO: sunIso, lec: 0, rev: 0, lecPlan: 0, revPlan: 0 };
            weeks.push(w);
        }
        if (d.iso <= todayISO) {
            w.lec += d.creditedWatchedHrs;
            w.rev += d.revDoneHrs;
        }
        if (!d.isDayOff) {
            w.lecPlan += d.lecTargetHrs;
            w.revPlan += d.revTargetHrs;
        }
    }
    return weeks.map((w) => ({ ...w, lec: r1(w.lec), rev: r1(w.rev), lecPlan: r1(w.lecPlan), revPlan: r1(w.revPlan), isCurrent: w.endISO >= todayISO }));
}
const typeAcc = () => ({ vals: [], tot: [], act: 0, tgt: 0 });
function newStatsAcc() {
    return {
        byType: { wd: typeAcc(), sat: typeAcc(), sun: typeAcc() }, allVals: [], totAll: [], lecVals: [],
        evalList: [], last7: [], underHalfPcts: [], dowMap: new Map(DOW_KEYS.map((k) => [k, { n: 0, lA: 0, lT: 0, rN: 0, rA: 0, rT: 0 }])),
        hitDays: 0, evalDays: 0, curStreak: 0, maxStreak: 0, curMissStreak: 0, maxMissStreak: 0,
        bounceOpps: 0, bounceHits: 0, prevWasMiss: false, lossLib: 0, lossOffHome: 0, lossWknd: 0,
        combAct: 0, combTgt: 0, chapHrsSum: 0, chapDaysCnt: 0
    };
}
function computeStats_(facts, match, todayISO, plan) {
    const { dailyRows } = facts;
    const ctx = { todayISO, defWdLec: numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec), liveStartHrs: match.liveMatch.startHrs };
    const a = newStatsAcc();
    for (const d of dailyRows) {
        if (d.iso > todayISO)
            break;
        if (d.iso === todayISO && !d.done)
            continue;
        statDay(a, d, ctx);
    }
    const out = { ovStats: calcStats_(a.allVals), goal: computeGoal_(facts, todayISO, plan), todayISO };
    return {
        ...formStats(a, out.ovStats), ...perfOf(a, facts, todayISO), ...habitStats(a, facts, out),
        ...paceStats(a, facts, out), ...weekTotals(dailyRows, todayISO), weeklyHistory: weeklyHistoryOf(dailyRows, todayISO), last7Days: a.last7.slice(-7)
    };
}
function statDay(a, d, ctx) {
    const tag = { label: d.dayShort !== '' ? d.dayShort.slice(0, 2) : d.iso.slice(-2), isToday: d.iso === ctx.todayISO };
    if (d.testHrs > 0 && !d.isDayOff) {
        // Y3: revision on a test day still counts in the heatmap and combined totals
        const dow = a.dowMap.get(d.dayShort.slice(0, 3)), rH = pos(d.revDoneHrs);
        if (dow) {
            dow.rN++;
            dow.rA += rH;
            dow.rT += d.revTargetHrs;
        }
        a.combAct += rH;
        a.combTgt += d.revTargetHrs;
    }
    else if (d.isDayOff || dayTotTgtHrs_(d) <= 0) {
        restStudy(a, d, tag);
    }
    else {
        studyDay(a, d, tag, ctx);
    }
}
/** v12.8.9: study on a rest day counts in the trend and averages, never as a hit or miss. */
function restStudy(a, d, tag) {
    const lH = pos(d.creditedWatchedHrs), rvH = pos(d.revDoneHrs);
    if (lH + rvH <= 0.01)
        return;
    a.allVals.push(lH + rvH);
    a.last7.push({ label: tag.label, hrs: r1(lH), target: 0, revHrs: r1(rvH), revTarget: 0, isToday: tag.isToday, isRest: true });
}
function studyDay(a, d, tag, ctx) {
    const dow = a.dowMap.get(d.dayShort.slice(0, 3));
    const h = Math.max(0, d.creditedWatchedHrs), rH = pos(d.revDoneHrs), tL = d.lecTargetHrs, tR = d.revTargetHrs;
    const hT = dayTotCreditHrs_(d), sT = dayTotScoreHrs_(d), tT = dayTotTgtHrs_(d), fT = dayFairTgtHrs_(d);
    const rawPct = (sT / fT) * 100;
    const isHit = rawPct >= CONFIG.HIT_THRESHOLD_PCT;
    const underHalf = (p) => d.dataTrust === 'unlogged' || (d.dataTrust === 'estimated' && p < CONFIG.HIT_THRESHOLD_PCT) || p < CONFIG.COLLAPSE_THRESHOLD_PCT;
    a.allVals.push(hT);
    a.lecVals.push(h);
    a.evalList.push({ iso: d.iso, h: hT, sH: sT, tL: tT, fT, pct: Math.min(100, (sT / tT) * 100), rawPct, isHit, isUnderHalf: underHalf(rawPct), isUnderHalfPlan: underHalf((sT / tT) * 100), rH, dataTrust: d.dataTrust });
    a.combAct += h + rH;
    a.combTgt += tL + tR;
    if (dow) {
        dow.n++;
        dow.lA += h;
        dow.lT += tL;
        dow.rN++;
        dow.rA += rH;
        dow.rT += tR;
    }
    const t = a.byType[d.dayType];
    t.vals.push(hT);
    t.act += hT;
    t.tgt += tT;
    t.tot.push(h + rH);
    a.totAll.push(h + rH);
    if (d.cumHrs > ctx.liveStartHrs) {
        a.chapHrsSum += h;
        a.chapDaysCnt++;
    }
    countHitOrMiss(a, isHit ? null : lossOf(d, fT, hT));
    if (underHalf(rawPct))
        a.underHalfPcts.push(rawPct);
    // hrs/target stay lectures-only on purpose; revHrs/revTarget feed the stacked chart
    a.last7.push({ label: tag.label, hrs: r1(h), target: r1(numOrDefault(tL, ctx.defWdLec)), revHrs: r1(rH), revTarget: r1(tR), fairTarget: r2(fT), isToday: tag.isToday });
}
/** Streaks and bounce-backs; a miss (its hours lost given) also adds to the hours lost. */
function countHitOrMiss(a, miss) {
    a.evalDays++;
    if (a.prevWasMiss) {
        a.bounceOpps++;
        if (miss === null)
            a.bounceHits++;
    }
    a.prevWasMiss = miss !== null;
    if (miss === null) {
        a.hitDays++;
        a.curStreak++;
        a.maxStreak = Math.max(a.maxStreak, a.curStreak);
        a.curMissStreak = 0;
        return;
    }
    a.curStreak = 0;
    a.curMissStreak++;
    a.maxMissStreak = Math.max(a.maxMissStreak, a.curMissStreak);
    a.lossWknd += miss.wknd;
    a.lossLib += miss.lib;
    a.lossOffHome += miss.offHome;
}
const pctOf = (a, t) => (t > 0 ? Math.round((a / t) * 100) : 0);
function formStats(a, ovStats) {
    const { allVals } = a;
    const k = Math.min(7, Math.floor(allVals.length / 2));
    const trend7d = allVals.length >= 4 ? r1(sum(allVals.slice(-k)) / k - sum(allVals.slice(-2 * k, -k)) / k) : 0;
    return {
        weekday: calcStats_(a.byType.wd.vals), sat: calcStats_(a.byType.sat.vals), sun: calcStats_(a.byType.sun.vals), overall: ovStats,
        hitRatePct: pctOf(a.hitDays, a.evalDays), hitDays: a.hitDays, evalDays: a.evalDays,
        consistencyPct: ovStats.n > 0 ? clamp(Math.round(100 - ovStats.cv), 0, 100) : 0, bestDayHrs: ovStats.max, minDayHrs: ovStats.min,
        streak: a.curStreak, maxStreak: a.maxStreak, maxMissStreak: a.maxMissStreak, trend7d
    };
}
const PERF_TIERS = [[85, 'ELITE FORM'], [70, 'MATCH WINNER'], [55, 'BUILDING']];
/** v13.3.0: hours in one "day behind": the average lecture target of the judged days so far. Schedule and Lagging share it. */
function planDayHrs(facts, todayISO) {
    const judged = facts.dailyRows.filter((d) => d.iso <= todayISO && (d.iso !== todayISO || d.done) && !d.isDayOff && !(d.testHrs > 0) && dayTotTgtHrs_(d) > 0);
    return Math.max(1, judged.length > 0 ? sum(judged.map((d) => d.lecTargetHrs)) / judged.length : 4.6);
}
/** v13.3.0: share of the points kept when this many days behind plan (k = 7): never a cliff, never quite 0. */
const behindShare = (daysBehind) => Math.exp(-Math.max(0, daysBehind) / CONFIG.BEHIND_DECAY_DAYS);
/** Performance Index: recent form (decayed), schedule, revision debt, no-collapse run. */
function perfOf(a, facts, todayISO) {
    var _a, _b;
    const { evalList } = a;
    let wSum = 0, wPctSum = 0;
    evalList.forEach((e, i) => {
        const w = Math.pow(0.85, evalList.length - 1 - i);
        wSum += w;
        wPctSum += w * e.pct;
    });
    const recentFormPct = wSum > 0 ? Math.round(wPctSum / wSum) : 0;
    const ptsLec = Math.round((recentFormPct / 100) * CONFIG.WEIGHTS.lec);
    const daysBehind = Math.round((Math.max(0, -facts.latestAheadHrs) / planDayHrs(facts, todayISO)) * 10) / 10;
    const ptsSched = Math.round(behindShare(daysBehind) * CONFIG.WEIGHTS.sched);
    const ptsRev = Math.round(clamp((10 - facts.revDebtMins / 60) / 9, 0, 1) * CONFIG.WEIGHTS.rev);
    const recent14 = evalList.slice(-14);
    const consecUnderHalf = recent14.filter((e, i) => { var _a; return i > 0 && e.isUnderHalfPlan && ((_a = recent14[i - 1]) === null || _a === void 0 ? void 0 : _a.isUnderHalfPlan) === true; }).length;
    const ptsNmt = evalList.length > 0 ? Math.max(0, CONFIG.WEIGHTS.nmt - consecUnderHalf * 6) : CONFIG.WEIGHTS.nmt;
    const perfScore = Math.min(100, ptsLec + ptsSched + ptsRev + ptsNmt);
    const perfTier = (_b = (_a = PERF_TIERS.find(([floor]) => perfScore >= floor)) === null || _a === void 0 ? void 0 : _a[1]) !== null && _b !== void 0 ? _b : 'RECOVERING';
    return { perfScore, perfTier, ptsBreakdown: { lec: ptsLec, sched: ptsSched, rev: ptsRev, nmt: ptsNmt }, recentFormPct, daysBehind };
}
/** v13.4.1: one weekday's average lectures + revision as a % of its average plan (null when nothing was planned). */
function dowTotPct(m) {
    const avg = (x, n) => (n > 0 ? x / n : 0);
    const plan = avg(m.lT, m.n) + avg(m.rT, m.rN);
    return plan > 0 ? Math.round(((avg(m.lA, m.n) + avg(m.rA, m.rN)) / plan) * 100) : null;
}
function habitStats(a, facts, out) {
    const { ovStats } = out;
    const oldest = oldestUnrevised(facts, out.todayISO);
    const lecOvStats = calcStats_(a.lecVals);
    const { wd, sat, sun } = a.byType;
    const flatSharpe = ovStats.avg > 3 ? 2.0 : 0;
    return {
        badDayDepthPct: a.underHalfPcts.length > 0 ? Math.round(sum(a.underHalfPcts) / a.underHalfPcts.length) : 0,
        bounceBackPct: a.bounceOpps > 0 ? Math.round((a.bounceHits / a.bounceOpps) * 100) : 100, bounceHits: a.bounceHits, bounceOpps: a.bounceOpps,
        oldestUnrevCode: oldest.code, oldestUnrevDays: oldest.days, noRevRunDays: a.evalList.length - 1 - a.evalList.map((e) => e.rH > 0.05).lastIndexOf(true),
        chapPaceHrs: a.chapDaysCnt > 0 ? r1(a.chapHrsSum / a.chapDaysCnt) : lecOvStats.avg, lecAvgHrs: r1(lecOvStats.avg), combinedEffPct: pctOf(a.combAct, a.combTgt),
        hoursLost: { lib: r1(a.lossLib), offHome: r1(a.lossOffHome), wknd: r1(a.lossWknd), total: r1(a.lossLib + a.lossOffHome + a.lossWknd) },
        dowHeatmap: [...a.dowMap].map(([day, m]) => {
            return { day, n: m.n, lecPct: m.lT > 0 ? Math.round((m.lA / m.lT) * 100) : null, revPct: m.rT > 0 ? Math.round((m.rA / m.rT) * 100) : null, lecAvg: m.n > 0 ? r1(m.lA / m.n) : 0, revAvg: m.rN > 0 ? r1(m.rA / m.rN) : 0, totPct: dowTotPct(m) };
        }),
        sharpe: ovStats.sd > 0.05 ? r2((ovStats.avg - 3.0) / ovStats.sd) : flatSharpe,
        eff: { weekday: pctOf(wd.act, wd.tgt), sat: pctOf(sat.act, sat.tgt), sun: pctOf(sun.act, sun.tgt) }
    };
}
function paceStats(a, facts, out) {
    var _a, _b, _c;
    const { allVals, byType } = a;
    const { goal, todayISO } = out;
    const last7Days = a.last7.slice(-7);
    // v12.8.6: pace = lectures + revision
    const recent7Avg = last7Days.length > 0 ? r1(last7Days.reduce((s, x) => s + x.hrs + x.revHrs, 0) / last7Days.length) : out.ovStats.avg;
    const todayWatchedH = ((_a = facts.todayObj) === null || _a === void 0 ? void 0 : _a.iso) === todayISO ? facts.todayObj.watchedHrs : 0;
    const firstStart = (_c = (_b = facts.dailyRows[0]) === null || _b === void 0 ? void 0 : _b.startPos) !== null && _c !== void 0 ? _c : 0;
    const { wd, sat, sun } = byType;
    return {
        recent7Avg, reqPacePerDay: goal.needPerDay, paceGap: r1(recent7Avg - goal.needPerDay),
        goal, tot: { weekday: calcStats_(wd.tot), sat: calcStats_(sat.tot), sun: calcStats_(sun.tot), overall: calcStats_(a.totAll) },
        p25Floor: numOrDefault(out.ovStats.q1, 0), zeroDayRate: allVals.length > 0 ? Math.round((allVals.filter((v) => v < 0.1).length / allVals.length) * 100) : 0,
        weekendSharePct: pctOf(sum(sat.vals) + sum(sun.vals), sum(allVals)),
        // v12.8.6: real lecture hours per calendar week (days off count as 0)
        weeklyAvgHrs: facts.daysElapsed > 0 ? r1((Math.max(0, facts.latestCumHrs - todayWatchedH - firstStart) / facts.daysElapsed) * 7) : 0,
        rainDaysUsed: facts.dailyRows.filter((d) => d.iso <= todayISO && d.isRainExplicit).length
    };
}

// ---- 15_quant.ts ----
// AFM WC 27 · 15_quant.ts · v13.4.7
// Forecasts: Monte Carlo finish dates (replaying real past days), SPI/TCPI, XmR, Markov hit odds, Bayes weekends.
function mulberry32_(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
// v12.8.6: exact small-sample helpers (regularized incomplete beta) for Beta quantiles
function lnGamma_(z) {
    const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = z, tmp = z + 5.5;
    tmp -= (z + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (const c of g)
        ser += c / ++y;
    return -tmp + Math.log((2.5066282746310005 * ser) / z);
}
function betaCf_(a, b, x) {
    const FPMIN = 1e-300;
    const tiny = (v) => (Math.abs(v) < FPMIN ? FPMIN : v);
    const qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 / tiny(1 - (qab * x) / qap), h = d;
    for (let m = 1; m <= 200; m++) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
        d = 1 / tiny(1 + aa * d);
        c = tiny(1 + aa / c);
        h *= d * c;
        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
        d = 1 / tiny(1 + aa * d);
        c = tiny(1 + aa / c);
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 3e-12)
            break;
    }
    return h;
}
function betaInc_(a, b, x) {
    if (x <= 0)
        return 0;
    if (x >= 1)
        return 1;
    const bt = Math.exp(lnGamma_(a + b) - lnGamma_(a) - lnGamma_(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * betaCf_(a, b, x)) / a : 1 - (bt * betaCf_(b, a, 1 - x)) / b;
}
function betaQuantile_(a, b, p) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 80; i++) {
        const mid = (lo + hi) / 2;
        if (betaInc_(a, b, mid) < p)
            lo = mid;
        else
            hi = mid;
    }
    return (lo + hi) / 2;
}
const N_SIM = 2000, MAX_DAYS = 240, SIM_SEED = 20270105;
function simDays(s, fixedDay) {
    return Array.from({ length: MAX_DAYS }, (_, dayOff) => {
        var _a;
        const iso = addDaysISO_(s.todayISO, dayOff), dow = isoDow_(iso);
        return { wknd: dow === 0 || dow === 6, off: s.offSet.has(iso), test: s.testSet.has(iso), fixed: (_a = fixedDay === null || fixedDay === void 0 ? void 0 : fixedDay(iso, dow)) !== null && _a !== void 0 ? _a : null };
    });
}
/** One simulated future: days until lectures are done and until everything is done (Infinity = not in 240 days). */
function simulateOnce(s, days, rng) {
    let lr = s.lecLeft, rr = s.revLeft, lecDone = lr <= 0.01 ? -1 : null;
    // A plain counting loop: this runs a few hundred thousand times per load
    for (let dayOff = s.startDayOff; dayOff < days.length; dayOff++) {
        const d = days[dayOff];
        if (d === undefined || d.off)
            continue;
        const { l, r } = simDayHours(s, d, dayOff, rng);
        // Lectures take the day's lecture hours until the main syllabus is done; after that every hour is revision
        const wasLec = lr > 0.01;
        const use = wasLec ? Math.min(l, lr) : 0;
        lr -= use;
        rr -= r + (l - use);
        if (wasLec && lr <= 0.01)
            lecDone = dayOff;
        if (lr <= 0.01 && rr <= 0.01)
            return simResult(lecDone, dayOff);
    }
    return simResult(lecDone, Infinity);
}
const simResult = (lecDone, all) => ({ lec: lecDone === null ? Infinity : Math.max(0, lecDone), all });
/** A day's hours: fixed (what-if) or drawn from your real past days; a test day loses 3 lecture hours; today is capped. */
function simDayHours(s, d, dayOff, rng) {
    var _a;
    const p = (_a = d.fixed) !== null && _a !== void 0 ? _a : drawDay(s, d, rng);
    if (!d.test && dayOff !== 0)
        return p;
    const l = d.test ? Math.max(0, p.l - 3) : p.l;
    return dayOff === 0 ? { l: Math.min(l, s.todayLecRes), r: Math.min(p.r, s.todayRevRes) } : { l, r: p.r };
}
function drawDay(s, d, rng) {
    var _a;
    const pool = d.wknd ? s.wkndPool : s.wdPool; // an empty pool draws index 0 -> the fallback day
    return (_a = pool[Math.floor(rng() * pool.length)]) !== null && _a !== void 0 ? _a : (d.wknd ? s.fbWknd : s.fbWd);
}
function runSims_(s, fixedDay) {
    const days = simDays(s, fixedDay);
    const lecLast = diffDaysISO_(s.todayISO, s.lecISO), revLast = diffDaysISO_(s.todayISO, s.revISO); // last day offsets in time
    const lecOffs = [], allOffs = [];
    let hitLec = 0, hitGoal = 0;
    for (let i = 0; i < N_SIM; i++) {
        // v12.8.8: one random stream per run, so one run can't reshuffle the next
        const out = simulateOnce(s, days, mulberry32_((SIM_SEED + Math.imul(i + 1, 2654435761)) >>> 0));
        lecOffs.push(out.lec);
        allOffs.push(out.all);
        const okLec = out.lec <= lecLast, okAll = out.all <= revLast; // Infinity (never) is never in time
        if (okLec)
            hitLec++;
        if (okLec && okAll)
            hitGoal++;
    }
    lecOffs.sort((a, b) => a - b);
    allOffs.sort((a, b) => a - b);
    return { lecOffs, allOffs, hitLec, hitGoal };
}
/** The next 2 full weekends (from the first Saturday), skipping days off. */
function nextTwoWeekends(todayISO, offSet) {
    const out = [];
    let started = false;
    for (let off = 1; off < 60 && out.length < 4; off++) {
        const iso = addDaysISO_(todayISO, off);
        if (offSet.has(iso))
            continue;
        const dow = isoDow_(iso);
        if (dow === 6)
            started = true;
        if (started && (dow === 6 || dow === 0))
            out.push(iso);
    }
    return out;
}
function forecastLabel(p50ISO, lateDays, lecISO, revISO) {
    if (p50ISO === null)
        return 'UNFINISHABLE (>240d)';
    if (p50ISO <= lecISO)
        return 'AHEAD · ALL BY ' + formatIsoToShort_(lecISO);
    if (lateDays <= 0)
        return 'ON TRACK · BY ' + formatIsoToShort_(revISO);
    return `${lateDays <= 7 ? 'AT RISK' : 'OFF PACE'} · ${lateDays}d LATE`;
}
/** Counterfactual: your real weekday average, weekends at 85% of plan -> when everything is done. */
function fixedWeekendFinish(s, plan) {
    const wdMean = s.wdPool.length > 0 ? s.wdPool.reduce((acc, v) => acc + v.l + v.r, 0) / s.wdPool.length : s.fbWd.l + s.fbWd.r;
    const fixedSat = (num(plan.satLec) + num(plan.satRev)) * 0.85;
    const fixedSun = (num(plan.sunLec) + num(plan.sunRev)) * 0.85;
    let rem = s.lecLeft + s.revLeft, off = s.startDayOff;
    while (rem > 0.01 && off < MAX_DAYS) {
        const iso = addDaysISO_(s.todayISO, off);
        if (!s.offSet.has(iso)) {
            const dow = isoDow_(iso);
            const wkndH = dow === 6 ? fixedSat : fixedSun;
            let h = isWeekdayDow(dow) ? wdMean : wkndH;
            if (s.testSet.has(iso))
                h = Math.max(0, h - 3);
            if (off === 0)
                h = Math.min(h, s.todayLecRes + s.todayRevRes);
            rem -= h;
        }
        if (rem > 0.01)
            off++;
    }
    return addDaysISO_(s.todayISO, off);
}
/** Markov chain on consecutive judged days: P(hit after hit), P(hit after miss). */
function markovOf(rows, fallbackHitPct) {
    let hh = 0, hm = 0, mh = 0, mm = 0;
    const hits = rows.map(dayFairPct_).filter((p) => p !== null).map((p) => p >= CONFIG.HIT_THRESHOLD_PCT);
    hits.forEach((cH, i) => {
        if (i === 0)
            return;
        const pH = hits[i - 1] === true;
        if (pH && cH)
            hh++;
        else if (pH)
            hm++;
        else if (cH)
            mh++;
        else
            mm++;
    });
    const pStayHit = hh + hm > 0 ? hh / (hh + hm) : 0.7;
    const pBounce = mh + mm > 0 ? mh / (mh + mm) : 0.5;
    const longRunHitPct = pBounce + (1 - pStayHit) > 0 ? Math.round((pBounce / (pBounce + (1 - pStayHit))) * 100) : fallbackHitPct;
    return { pStayHitPct: Math.round(pStayHit * 100), pBouncePct: Math.round(pBounce * 100), longRunHitPct };
}
function xmrOf(rows) {
    var _a, _b;
    const hrs = rows.map(dayTotCreditHrs_);
    const meanH = hrs.length > 0 ? sum(hrs) / hrs.length : 0;
    let mrSum = 0;
    for (let i = 1; i < hrs.length; i++)
        mrSum += Math.abs(((_a = hrs[i]) !== null && _a !== void 0 ? _a : 0) - ((_b = hrs[i - 1]) !== null && _b !== void 0 ? _b : 0));
    const avgMR = hrs.length > 1 ? mrSum / (hrs.length - 1) : 0;
    const lcl = r1(Math.max(0, meanH - 2.66 * avgMR));
    let ddSq = 0;
    for (const d of rows) {
        const sf = Math.max(0, dayFairTgtHrs_(d) - dayTotCreditHrs_(d));
        ddSq += sf * sf;
    }
    return {
        mean: r1(meanH), lcl,
        belowLclCount: hrs.filter((h) => h < lcl).length,
        underHalfCount: rows.filter((d) => dayFairTgtHrs_(d) > 0 && dayTotCreditHrs_(d) < dayFairTgtHrs_(d) * 0.5).length,
        downsideDev: rows.length > 0 ? r2(Math.sqrt(ddSq / rows.length)) : 0
    };
}
const realPastDays = (rows, todayISO) => rows.filter((d) => d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && d.dataTrust === 'real');
function simSetup(facts, todayISO, goal, plan) {
    const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
    const revLeft = Math.max(0, facts.revTotalHrs - facts.revDoneHrs);
    const today = simToday(facts, todayISO);
    const realPast = realPastDays(facts.dailyRows, todayISO);
    const toPair = (d) => ({ l: pos(d.creditedWatchedHrs), r: pos(d.revDoneHrs) });
    return {
        todayISO, lecLeft, revLeft, startDayOff: lecLeft + revLeft > 0.01 && today.closed ? 1 : 0,
        todayLecRes: today.lec, todayRevRes: today.rev,
        offSet: new Set(facts.offDates), testSet: new Set(facts.testDates),
        wdPool: realPast.filter((d) => d.dayType === 'wd').map(toPair), wkndPool: realPast.filter((d) => d.dayType !== 'wd').map(toPair),
        fbWd: { l: num(plan.wdLec), r: num(plan.wdRev) }, fbWknd: { l: num(plan.satLec), r: num(plan.satRev) },
        lecISO: goal.lecDeadlineISO, revISO: goal.revDeadlineISO
    };
}
/** Today's unfinished hours; a day marked done or off is closed (the forecast starts tomorrow). */
function simToday(facts, todayISO) {
    var _a;
    const today = (_a = facts.todayObj) !== null && _a !== void 0 ? _a : facts.dailyRows.find((d) => d.iso === todayISO);
    if (!today)
        return { closed: false, lec: 0, rev: 0 };
    if (today.done || today.isDayOff)
        return { closed: true, lec: 0, rev: 0 };
    return { closed: false, lec: Math.max(0, today.lecTargetHrs - today.watchedHrs), rev: Math.max(0, today.revTargetHrs - today.revDoneHrs) };
}
function computeQuantStats_(facts, stats, todayISO, plan) {
    const rows = facts.dailyRows;
    const goal = stats.goal;
    const { lecDeadlineISO: lecISO, revDeadlineISO: revISO } = goal;
    const s = simSetup(facts, todayISO, goal, plan);
    const evalRows = rows.filter((d) => d.iso <= todayISO && !d.isDayOff && !(d.testHrs > 0) && (d.iso < todayISO || d.done));
    const mc = monteCarloOf(s, rows, plan);
    const fixedWkndISO = fixedWeekendFinish(s, plan);
    return {
        ...scheduleIndex(facts, goal, s.lecLeft + s.revLeft, todayISO),
        deadlineISO: lecISO, revDeadlineISO: revISO, forecastLabel: forecastLabel(mc.p50ISO, mc.lateDays, lecISO, revISO),
        monteCarlo: mc.monteCarlo,
        markov: markovOf(evalRows, stats.hitRatePct),
        xmr: xmrOf(evalRows),
        counterfactuals: {
            fixedWkndISO, fixedWkndLabel: formatIsoToShort_(fixedWkndISO),
            fixedWkndDaysEarlier: mc.p50ISO !== null ? Math.max(0, diffDaysISO_(fixedWkndISO, mc.p50ISO)) : 0, halfDayFloorSavedHrs: r1(halfDayFloorSaved(evalRows))
        },
        bayesianWknd: bayesWkndOf(realPastDays(rows, todayISO)),
        littlesLaw: littlesLawOf(facts, todayISO),
        leftToday: {
            lecHrs: Math.max(0, r1((facts.todayTargetMins - facts.todayWatchedMins) / 60)),
            revHrs: Math.max(0, r1((facts.todayRevTargetMins - facts.todayRevDoneMins) / 60))
        }
    };
}
/** v12.8.6: SPI / TCPI count lectures + revision (only what was done since the plan began). */
function scheduleIndex(facts, goal, left, todayISO) {
    const past = facts.dailyRows.filter((d) => d.iso < todayISO);
    const plannedAsOfYest = past.reduce((acc, d) => acc + d.lecTargetHrs, 0) + past.reduce((acc, d) => acc + d.revTargetHrs, 0);
    const noCapLeft = left > 0.01 ? 999 : 0;
    return {
        spi: plannedAsOfYest > 0 ? r2((facts.latestCumHrs - facts.openHrs + facts.revDoneHrs) / plannedAsOfYest) : 1.0,
        tcpiPct: goal.planCapHrs > 0 ? Math.round((left / goal.planCapHrs) * 100) : noCapLeft
    };
}
/** 2,000 simulated futures from your real days: the dates by which 50 / 80 / 95% of them finish, and the chance of making the goal. */
function monteCarloOf(s, rows, plan) {
    const base = runSims_(s, null);
    const isoAt = (off) => (off !== undefined && isFinite(off) ? addDaysISO_(s.todayISO, off) : null);
    const at = (offs, share) => isoAt(offs[Math.floor(N_SIM * share)]);
    const p50ISO = at(base.allOffs, 0.5), p80ISO = at(base.allOffs, 0.8), p95ISO = at(base.allOffs, 0.95);
    const lecP50ISO = at(base.lecOffs, 0.5), lecP80ISO = at(base.lecOffs, 0.8), lecP95ISO = at(base.lecOffs, 0.95);
    const lecLateDays = lecP50ISO !== null ? diffDaysISO_(s.lecISO, lecP50ISO) : 999;
    const allLateDays = p50ISO !== null ? diffDaysISO_(s.revISO, p50ISO) : 999;
    const pctOfSims = (n) => Math.round((n / N_SIM) * 100);
    const label = (iso) => (iso !== null ? formatIsoToShort_(iso) : 'Unfinishable (>240d)');
    const w = weekendWhatIf(s, rows, plan);
    return {
        p50ISO, lateDays: Math.max(lecLateDays, allLateDays),
        monteCarlo: {
            runs: N_SIM, p50ISO, p80ISO, p95ISO, lecP50ISO, lecP80ISO, lecP95ISO,
            p50Label: label(p50ISO), p80Label: label(p80ISO), p95Label: label(p95ISO),
            lecP50Label: label(lecP50ISO), lecP80Label: label(lecP80ISO), lecP95Label: label(lecP95ISO),
            lecDone: s.lecLeft <= 0.01, allDone: s.lecLeft + s.revLeft <= 0.01,
            probByDeadlinePct: pctOfSims(base.hitGoal), probLecPct: pctOfSims(base.hitLec),
            next2WkndsAtTargetProbPct: pctOfSims(w.hitGoal),
            next2WkndsSatLabel: w.wknds[0] !== undefined ? formatIsoToShort_(w.wknds[0]) : '', next2WkndsSunLabel: w.wknds[1] !== undefined ? formatIsoToShort_(w.wknds[1]) : '',
            poolN: { wd: s.wdPool.length, wknd: s.wkndPool.length }
        }
    };
}
/** What-if: the next 2 full weekends at their planned hours, everything else unchanged. */
function weekendWhatIf(s, rows, plan) {
    const wknds = nextTwoWeekends(s.todayISO, s.offSet);
    const rowByISO = indexBy(rows, (d) => d.iso);
    const planDay = (iso, dow) => {
        const row = rowByISO[iso];
        if (row && row.lecTargetHrs + row.revTargetHrs > 0)
            return { l: row.lecTargetHrs, r: row.revTargetHrs };
        return dow === 6 ? { l: num(plan.satLec), r: num(plan.satRev) } : { l: num(plan.sunLec), r: num(plan.sunRev) };
    };
    return { wknds, hitGoal: runSims_(s, (iso, dow) => (wknds.includes(iso) ? planDay(iso, dow) : null)).hitGoal };
}
/** Hours that would have been saved if every judged day had made at least half its target. */
function halfDayFloorSaved(evalRows) {
    let saved = 0;
    for (const d of evalRows) {
        const floor = dayTotTgtHrs_(d) * 0.5, act = dayTotCreditHrs_(d);
        if (act < floor)
            saved += floor - act;
    }
    return saved;
}
/** Weekend hit rate: Beta(1 + hits, 1 + misses) with exact 5% / 95% quantiles. */
function bayesWkndOf(realPast) {
    const wkndPcts = realPast.filter((d) => d.dayType !== 'wd').map(dayFairPct_).filter((p) => p !== null);
    const wkndHits = wkndPcts.filter((p) => p >= CONFIG.HIT_THRESHOLD_PCT).length;
    const alpha = 1 + wkndHits, beta = 1 + (wkndPcts.length - wkndHits);
    return {
        n: wkndPcts.length, hits: wkndHits, meanPct: Math.round((alpha / (alpha + beta)) * 100),
        low90Pct: Math.round(betaQuantile_(alpha, beta, 0.05) * 100), high90Pct: Math.round(betaQuantile_(alpha, beta, 0.95) * 100)
    };
}
/** Little's Law: revision queue now / revision done per day over the last 7 calendar days (incl. today). */
function littlesLawOf(facts, todayISO) {
    const revDebtHrs = r1(facts.revDebtMins / 60);
    const winFrom = addDaysISO_(todayISO, -6);
    const avgDailyRevRate = facts.dailyRows.filter((d) => d.iso >= winFrom && d.iso <= todayISO).reduce((acc, d) => acc + d.revDoneHrs, 0) / 7;
    const stuckDays = revDebtHrs > 0 ? 99 : 0;
    return { revDebtHrs, avgDailyRevHrs: r2(avgDailyRevRate), waitDays: avgDailyRevRate > 0.05 ? r1(revDebtHrs / avgDailyRevRate) : stuckDays };
}

// ---- 16_trends.ts ----
// AFM WC 27 · 16_trends.ts · v13.4.7
// Trends tab ("v1146"): day-by-day backlog ledger, EWMA load ratio, crash risk, sleep debt, 14-day forecast.
/** Backlog = plan position minus syllabus position, plus unrevised lecture hours / 3. An open, unlogged today holds yesterday's. */
function buildLedger(facts, todayISO) {
    const w = {
        cumLecT: 0, cumLecA: 0, runRevVideoHrs: facts.openHrs, todayISO, lecByCode: facts.lecByCode,
        mainCapH: numOrDefault(facts.mainSyllabusHrs, SUBJECT_.defaultMainHrs)
    };
    const ledger = [];
    for (const r of facts.dailyRows.filter((d) => d.iso <= todayISO))
        ledger.push(ledgerDay(w, r, ledger[ledger.length - 1]));
    return ledger;
}
function ledgerDay(w, r, prev) {
    var _a;
    const isTodayOpen = r.iso === w.todayISO && !r.done;
    const isTodayLive = isTodayOpen && r.watchedHrs <= 0.01 && r.revDoneHrs <= 0.01;
    const amt = dayAmounts(w, r);
    const bk = isTodayLive && prev ? prev : backlogsOf(w, r, isTodayOpen);
    const totalBacklog = r1(bk.lecBacklog + bk.revBacklog);
    return {
        iso: r.iso, label: r.label, dayShort: r.dayShort, isOff: r.isDayOff, isTodayLive, ...amt,
        isTest: r.testHrs > 0, lecBacklog: bk.lecBacklog, revBacklog: bk.revBacklog, totalBacklog,
        netDelta: isTodayLive ? 0 : r1(totalBacklog - ((_a = prev === null || prev === void 0 ? void 0 : prev.totalBacklog) !== null && _a !== void 0 ? _a : 0))
    };
}
/** The day's targets and actuals; adds them to the running totals. */
function dayAmounts(w, r) {
    var _a;
    const lecT = r.isDayOff ? 0 : r.lecTargetHrs, revT = r.isDayOff ? 0 : r.revTargetHrs;
    const lecA = Math.max(0, r.creditedWatchedHrs), revA = r.revDoneHrs;
    w.cumLecT += lecT;
    w.cumLecA += lecA;
    const revEnd = (_a = w.lecByCode[r.revTill]) === null || _a === void 0 ? void 0 : _a.endHrs;
    if (revEnd !== undefined && revEnd > w.runRevVideoHrs)
        w.runRevVideoHrs = revEnd;
    else if (revA > 0.01)
        w.runRevVideoHrs += revA * 3;
    return {
        lecTarget: lecT, revTarget: revT, lecActual: r1(lecA), revActual: r1(revA), totalActual: r1(lecA + revA), totalTarget: r1(lecT + revT),
        fairTarget: r.isDayOff ? 0 : r2(dayFairTgtHrs_(r)) // crash / hit ratios use the Fair Target; backlog stays Plan
    };
}
function backlogsOf(w, r, isTodayOpen) {
    const effCumLec = r.cumHrs > 0 ? r.cumHrs : w.cumLecA;
    const effPlanPos = r.planPos !== null && r.planPos > 0 ? r.planPos : w.cumLecT;
    return {
        lecBacklog: r1((isTodayOpen ? r.startPos : effPlanPos) - effCumLec),
        revBacklog: r1(Math.max(0, Math.min(effCumLec, w.mainCapH) - w.runRevVideoHrs) / 3)
    };
}
const ledgerRatio = (r) => r.totalActual / numOrDefault(r.fairTarget, r.totalTarget);
/** EWMA acute (alpha 0.25) vs chronic (alpha 2/29) daily hours. */
function acwrSeriesOf(ledger) {
    let acute = 0, chronic = 0;
    return ledger.map((row, i) => {
        const v = row.totalActual;
        acute = i === 0 ? v : 0.25 * v + 0.75 * acute;
        chronic = i === 0 ? v : (2 / 29) * v + (27 / 29) * chronic;
        const pct = !row.isOff && !row.isTest && row.totalTarget > 0 ? ledgerRatio(row) * 100 : null;
        return {
            iso: row.iso, label: row.label, dayShort: row.dayShort, acwr: chronic > 0.05 ? r2(acute / chronic) : 1.0,
            acuteHrs: r1(acute), chronicHrs: r1(chronic), isOff: row.isOff, isCrash: pct !== null && pct < 50
        };
    });
}
const median0 = (xs) => { var _a; return (_a = medianOf(xs)) !== null && _a !== void 0 ? _a : 0; };
/** Wake time today, else yesterday's (an older wake never counts as today's). */
function wakeInfo(life, todayISO) {
    var _a;
    const td = life.today;
    let wakeMin = isNum(td === null || td === void 0 ? void 0 : td.wakeMin) ? td.wakeMin : null;
    let wakeLabel = (_a = td === null || td === void 0 ? void 0 : td.wakeLabel) !== null && _a !== void 0 ? _a : '';
    let wakeIsYesterday = false;
    let lastWakeISO = wakeMin !== null ? todayISO : '';
    const last = wakeMin === null ? [...life.recent].reverse().find((it) => isNum(it.wakeMin) && it.date <= todayISO) : undefined;
    if (last && isNum(last.wakeMin)) {
        lastWakeISO = last.date;
        if (last.date >= addDaysISO_(todayISO, -1)) {
            wakeMin = last.wakeMin;
            wakeLabel = firstStr(last.wakeLabel, formatRelMinClock_(wakeMin));
            wakeIsYesterday = last.date < todayISO;
        }
    }
    return { wakeMin, wakeLabel, wakeIsYesterday, lastWakeISO };
}
/**
 * v12.8.9: Crash Risk = your own crash rate (day under 50% of the Fair Target) on past days like today:
 * weekday vs weekend, and (once today's wake is known) woke late vs on time. (crashes + 1) / (days + 2); under 4 days = none.
 */
function crashRiskOf(facts, life, todayISO, wake) {
    var _a, _b;
    const minN = 4;
    const lateAfterMin = sleepPlan_(life).wakeMin + 40;
    const hist = (_a = life.history) !== null && _a !== void 0 ? _a : [];
    const wakeSrc = hist.length > 0 ? hist : life.recent;
    const wakeByIso = new Map(wakeSrc.flatMap((it) => (isNum(it.wakeMin) ? [[it.date, it.wakeMin]] : [])));
    const isWknd = (iso) => [0, 6].includes(isoDow_(iso));
    const days = facts.dailyRows
        .filter((d) => d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && dayFairTgtHrs_(d) > 0)
        .map((d) => { var _a, _b; return ({ wknd: isWknd(d.iso), wake: (_a = wakeByIso.get(d.iso)) !== null && _a !== void 0 ? _a : null, crash: ((_b = dayFairPct_(d)) !== null && _b !== void 0 ? _b : 0) < CONFIG.COLLAPSE_THRESHOLD_PCT }); });
    const todayWknd = isWknd(todayISO);
    const wakeKnown = wake.wakeMin !== null && !wake.wakeIsYesterday;
    const wakeLate = wakeKnown ? ((_b = wake.wakeMin) !== null && _b !== void 0 ? _b : 0) > lateAfterMin : null;
    const pool = days.filter((x) => x.wknd === todayWknd && (!wakeKnown || (x.wake !== null && x.wake > lateAfterMin === wakeLate)));
    const crashes = pool.filter((x) => x.crash).length;
    const enoughBasis = wakeKnown ? 'wake' : 'dayType';
    const late = days.filter((x) => x.wake !== null && x.wake > lateAfterMin);
    const onTime = days.filter((x) => x.wake !== null && x.wake <= lateAfterMin);
    return {
        crashRiskPct: pool.length >= minN ? Math.round(((crashes + 1) / (pool.length + 2)) * 100) : null,
        crashFactors: {
            basis: pool.length >= minN ? enoughBasis : 'few',
            isWeekend: todayWknd, wakeKnown, wakeLate, crashes, n: pool.length, minN,
            lateAfterLabel: formatRelMinClock_(lateAfterMin),
            lateC: late.filter((x) => x.crash).length, lateN: late.length, onC: onTime.filter((x) => x.crash).length, onN: onTime.length
        }
    };
}
/** 14 days ahead: status quo (your median day by type) vs protected Sundays. */
function forecast14(facts, todayISO, startBk, subs) {
    const tot = (xs) => xs.map((r) => r.totalActual);
    const wkdMedH = numOrDefault(median0(tot(subs.wd)), 5.2);
    const sunMedH = subs.sun.length > 0 ? median0(tot(subs.sun)) : 1.5;
    const medByDay = { Sat: numOrDefault(median0(tot(subs.sat)), 6.4), Sun: sunMedH };
    let sq = startBk, pr = startBk;
    return facts.dailyRows.filter((r) => r.iso > todayISO).slice(0, 14).map((fr) => {
        var _a;
        const tgt = fr.isDayOff ? 0 : fr.lecTargetHrs + fr.revTargetHrs;
        const sqH = fr.isDayOff ? 0 : (_a = medByDay[fr.dayShort]) !== null && _a !== void 0 ? _a : wkdMedH;
        const prH = fr.dayShort === 'Sun' && !fr.isDayOff ? Math.max(sunMedH, Math.min(6.0, tgt * 0.75)) : sqH;
        sq = r1(sq + (tgt - sqH));
        pr = r1(pr + (tgt - prH));
        return { iso: fr.iso, label: fr.label, dayShort: fr.dayShort, targetHrs: r1(tgt), sqBacklog: sq, prBacklog: pr };
    });
}
const ratioPcts = (xs) => xs.map((r) => ledgerRatio(r) * 100);
const hitsOf = (xs) => xs.filter((r) => ledgerRatio(r) >= 0.9).length;
function computeV1146Analytics_(facts, quant, life, todayISO) {
    var _a;
    const ledger = buildLedger(facts, todayISO);
    const acwrSeries = acwrSeriesOf(ledger);
    // v12.8.6: today counts only once it is closed
    const todayClosed = ((_a = facts.todayObj) === null || _a === void 0 ? void 0 : _a.iso) === todayISO && facts.todayObj.done;
    const studyDays = ledger.filter((r) => !r.isOff && !r.isTest && r.totalTarget > 0 && (r.iso < todayISO || todayClosed));
    const subs = {
        wd: studyDays.filter((r) => r.dayShort !== 'Sat' && r.dayShort !== 'Sun'),
        sat: studyDays.filter((r) => r.dayShort === 'Sat'),
        sun: studyDays.filter((r) => r.dayShort === 'Sun')
    };
    const rev = revisionStats({ facts, todayISO, ledger, studyDays, todayClosed }, quant);
    const wake = wakeStats(life, todayISO);
    return {
        ...ratioStats(studyDays, acwrSeries[acwrSeries.length - 1]), ...rev.stats, ...dayTypeStats(subs),
        ...crashRiskOf(facts, life, todayISO, wake),
        revTrackedDayCount: rev.trackedDays, // the coach reads it
        ...wake, ...sleepDebtOf(life, todayISO),
        backlogLedger: ledger.slice(-14).reverse(),
        backlogTrend14: ledger.slice(-14),
        acwrSeries14: acwrSeries.slice(-14),
        dowBars: dowBarsOf(studyDays),
        ...forecastStats(facts, todayISO, ledger, subs)
    };
}
/** Sortino on Fair-Target ratios (floor 85%), the latest load ratio, and mean days between crashes (under 50%). */
function ratioStats(studyDays, latest) {
    const mar = 0.85;
    const ratios = studyDays.map(ledgerRatio);
    const meanRatio = ratios.length > 0 ? sum(ratios) / ratios.length : 0;
    const downDev = Math.sqrt(ratios.length > 0 ? ratios.reduce((s, x) => { const d = Math.min(0, x - mar); return s + d * d; }, 0) / ratios.length : 0);
    const crashCount = ratios.filter((x) => x < 0.5).length;
    const a = latest !== null && latest !== void 0 ? latest : { acwr: 1.0, acuteHrs: 0, chronicHrs: 0 };
    const flatSortino = meanRatio >= mar ? 2.0 : 0.0;
    return {
        sortino: downDev > 0.01 ? r2((meanRatio - mar) / downDev) : flatSortino,
        meanRatioPct: Math.round(meanRatio * 100),
        ewmaAcwr: a.acwr, acuteHrs: a.acuteHrs, chronicHrs: a.chronicHrs,
        mtbfDays: crashCount > 0 ? r1(studyDays.length / crashCount) : studyDays.length,
        crashCount, studyDayCount: studyDays.length
    };
}
function revisionStats(t, quant) {
    var _a, _b;
    const { facts, todayISO, studyDays } = t;
    const lastRevIdx = studyDays.map((r) => r.revActual > 0.02).lastIndexOf(true);
    // v12.8.6: days before the first "Revised till" log were never tracked; the first log day carries the opening balance
    const firstRevISO = (_b = (_a = facts.dailyRows.find((r) => r.iso <= todayISO && facts.lecByCode[r.revTill] !== undefined)) === null || _a === void 0 ? void 0 : _a.iso) !== null && _b !== void 0 ? _b : '';
    const revTracked = firstRevISO !== '' ? studyDays.filter((r) => r.iso >= firstRevISO) : [];
    const totOf = (k) => studyDays.reduce((s, r) => s + r[k], 0);
    const revPlanToDate = revPlanToDateOf(t);
    return {
        trackedDays: revTracked.length,
        stats: {
            revWipWaitDays: quant.littlesLaw.waitDays, revDebtHrs: quant.littlesLaw.revDebtHrs, avgDailyRevHrs: quant.littlesLaw.avgDailyRevHrs,
            revDroughtDays: studyDays.length - 1 - lastRevIdx,
            zeroRevDays: revTracked.filter((r) => r.iso > firstRevISO && r.revActual <= 0.02).length,
            lecSpi: totOf('lecTarget') > 0.1 ? r2(totOf('lecActual') / totOf('lecTarget')) : 1.0,
            // v12.8.6: revision SPI = all revision credited (incl. the opening balance) / revision planned so far
            revSpi: revPlanToDate > 0.1 ? r2(numOrDefault(facts.revDoneHrs, totOf('revActual')) / revPlanToDate) : 1.0
        }
    };
}
/** Revision planned so far; today's counts once today is closed or its revision is met. */
function revPlanToDateOf(t) {
    const { ledger, todayISO } = t;
    const last = ledger[ledger.length - 1];
    const past = ledger.filter((r) => r.iso < todayISO).reduce((s, r) => s + r.revTarget, 0);
    if ((last === null || last === void 0 ? void 0 : last.iso) !== todayISO)
        return past;
    return t.todayClosed || last.revActual >= last.revTarget ? past + last.revTarget : past;
}
function dayTypeStats(subs) {
    return {
        wkdayMedPct: Math.round(median0(ratioPcts(subs.wd))), wkdayHits: hitsOf(subs.wd), wkdayN: subs.wd.length,
        sunMedPct: Math.round(median0(ratioPcts(subs.sun))), sunHits: hitsOf(subs.sun), sunN: subs.sun.length
    };
}
function wakeStats(life, todayISO) {
    const wake = wakeInfo(life, todayISO);
    const lateAfter = sleepPlan_(life).wakeMin + 40;
    return { ...wake, wakeLate: wake.wakeMin !== null && wake.wakeMin > lateAfter, wakeLateAfterLabel: formatRelMinClock_(lateAfter) };
}
/** Hours of sleep short of the target over the last 7 nights (needs 2+ nights logged). */
function sleepDebtOf(life, todayISO) {
    const recentSleep = life.recent.filter((x) => isNum(x.sleepMin) && x.date >= addDaysISO_(todayISO, -6)).slice(-7);
    const sleepTarget = sleepPlan_(life).sleepMin;
    return {
        sleepDebt7dHrs: recentSleep.length >= 2 ? r1(recentSleep.reduce((s, x) => { var _a; return s + Math.max(0, sleepTarget - ((_a = x.sleepMin) !== null && _a !== void 0 ? _a : 0)); }, 0) / 60) : null,
        sleepNightsLogged: recentSleep.length
    };
}
function dowBarsOf(studyDays) {
    return DOW_KEYS.map((day) => {
        const sub = studyDays.filter((r) => r.dayShort === day);
        const tgts = sub.map((r) => r.totalTarget);
        return {
            day, n: sub.length, medPct: Math.round(median0(ratioPcts(sub))),
            meanPct: sub.length > 0 ? Math.round(sum(ratioPcts(sub)) / sub.length) : 0,
            medHrs: r1(median0(sub.map((r) => r.totalActual))), avgTarget: tgts.length > 0 ? r1(sum(tgts) / tgts.length) : 0
        };
    });
}
function forecastStats(facts, todayISO, ledger, subs) {
    var _a, _b;
    const startBk = (_b = (_a = ledger[ledger.length - 1]) === null || _a === void 0 ? void 0 : _a.totalBacklog) !== null && _b !== void 0 ? _b : 0;
    const fc14 = forecast14(facts, todayISO, startBk, subs);
    const lastFc = fc14[fc14.length - 1];
    return { forecast14d: fc14, fcEndSqBacklog: lastFc ? lastFc.sqBacklog : startBk, fcEndPrBacklog: lastFc ? lastFc.prBacklog : startBk };
}

// ---- 17_guardrails.ts ----
// AFM WC 27 · 17_guardrails.ts · v13.4.7
// Sleep plan and the guardrail ladder: Recovery > Chain-Breaker > Boom-Bust > Monday Guard > always-on pace cap.
// Tonight's hard cap is the earliest active cutoff, so a higher guardrail never relaxes a stricter one.
/** v12.8.5: pace cap = wake target − sleep target − 15m wind-down (8 PM..11:59 PM); Boom-Bust −15m, Chain-Breaker −30m, Recovery −45m. */
function sleepPlan_(life) {
    const st = life === null || life === void 0 ? void 0 : life.settings;
    const pick = (v, lo, hi, dflt) => (isNum(v) && v >= lo && v <= hi ? v : dflt);
    const wakeMin = pick(st === null || st === void 0 ? void 0 : st.wakeTargetMin, 180, 600, 260);
    const sleepMin = pick(st === null || st === void 0 ? void 0 : st.sleepTargetMin, 240, 600, 360);
    const windDownMin = 15;
    const paceCapMin = clamp(wakeMin + 1440 - sleepMin - windDownMin, 1200, 1439);
    return {
        wakeMin, wakeLabel: formatRelMinClock_(wakeMin), sleepMin, paceCapMin,
        boomBustMin: paceCapMin - 15, chainBreakerMin: paceCapMin - 30, recoveryMin: paceCapMin - 45
    };
}
/** Boom-Bust: logged over 1.4x target (exact integer seconds) on under 4.5h sleep; null when it does not fire. */
function boomBustOf(loggedH, targetH, sleepMin, isDayOff) {
    if (isDayOff || targetH <= 0 || sleepMin === null)
        return null;
    const fires = Math.round(loggedH * 3600) * 5 > Math.round(targetH * 3600) * 7 && sleepMin < 270;
    return fires ? { ratio: r2(loggedH / targetH), sleepMin: Math.round(sleepMin) } : null;
}
/** '17_1' -> 17. Amendments and reserve lectures have no teaching day. */
function teachingDayOf(code) {
    const m = /^(\d+)_/.exec(code.trim());
    return (m === null || m === void 0 ? void 0 : m[1]) !== undefined ? parseInt(m[1], 10) : null;
}
/** Revision-First Lock: watched teaching days run 6+ ahead of revised ones. */
function computeRevisionLock_(facts) {
    var _a;
    const { lectures, mainSyllabusHrs: mainCap, revisedLectureHrs: revHrs, latestCumHrs: cum } = facts;
    const main = lectures.filter((l) => !isReserveLecture_(l, mainCap));
    const unrev = main.filter((l) => l.endHrs > revHrs + 0.02 && l.startHrs < cum - 0.02);
    let watchedMaxDay = 0;
    let revisedMaxDay = (_a = teachingDayOf(facts.latestRevTill)) !== null && _a !== void 0 ? _a : 0;
    for (const l of main) {
        const day = teachingDayOf(l.code);
        if (day === null)
            continue;
        if (l.startHrs < cum - 0.02)
            watchedMaxDay = Math.max(watchedMaxDay, day);
        if (revHrs > 0.02 && l.endHrs <= revHrs + 0.02)
            revisedMaxDay = Math.max(revisedMaxDay, day);
    }
    const dayGap = unrev.length > 0 ? Math.max(0, watchedMaxDay - revisedMaxDay) : 0;
    return { active: dayGap >= 6, unit: 'teaching_days', unrevisedCount: dayGap, revDebtMins: facts.revDebtMins };
}
/** HRV < 20 ms and RHR > 82 bpm on two consecutive dates (today's complete reading decides; else the pair ending yesterday). */
function recoveryOf(byDate, todayISO, cutoffMin) {
    const physio = (iso) => {
        var _a, _b;
        const r = byDate[iso];
        const hrv = (_a = r === null || r === void 0 ? void 0 : r.hrvSdnnMs) !== null && _a !== void 0 ? _a : null, rhr = (_b = r === null || r === void 0 ? void 0 : r.restingHrBpm) !== null && _b !== void 0 ? _b : null;
        return r && hrv !== null && rhr !== null ? { date: r.date, hrv, rhr } : null;
    };
    const isCrash = (p) => p !== null && p.hrv < 20 && p.rhr > 82;
    const [d2, d1, d0] = [-2, -1, 0].map((n) => physio(addDaysISO_(todayISO, n)));
    const pair = d0 ? [d1 !== null && d1 !== void 0 ? d1 : null, d0] : [d2 !== null && d2 !== void 0 ? d2 : null, d1 !== null && d1 !== void 0 ? d1 : null];
    const days = pair.every(isCrash) ? pair.map((p) => ({ date: p.date, hrv: r1(p.hrv), rhr: Math.round(p.rhr) })) : [];
    const active = days.length > 0;
    return { active, days, cutoffMin };
}
/** Night-2 Chain-Breaker: today's sleep onset was past midnight, unless today was a genuine late office exit. */
function chainBreakerOf(byDate, life, todayISO, cutoffMin) {
    var _a, _b, _c;
    const todayLd = byDate[todayISO];
    const yestISO = addDaysISO_(todayISO, -1);
    const lateLine = (_b = (_a = life.settings) === null || _a === void 0 ? void 0 : _a.lateExitMin) !== null && _b !== void 0 ? _b : OFFICE_DLS_.NORMAL_OFF_DEP_MIN;
    const isLateExit = (ld) => {
        if (!ld)
            return false;
        const dep = lifeClockMin_(ld.officeDepartureTime);
        return ld.isLateOfficeExit === true || (dep !== null && dep > lateLine);
    };
    const bed = (_c = todayLd === null || todayLd === void 0 ? void 0 : todayLd.bedtimeRelMin) !== null && _c !== void 0 ? _c : null;
    return {
        active: bed !== null && bed >= 0 && !isLateExit(todayLd),
        lastBedtimeLabel: bed !== null ? firstStr(todayLd === null || todayLd === void 0 ? void 0 : todayLd.bedtimeLabel, formatRelMinClock_(bed)) : '',
        wasGenuineLateOffice: isLateExit(byDate[yestISO]), cutoffMin
    };
}
/** Today's Boom-Bust, else yesterday's (same formula either side of the rollover). */
function boomBustGuard(facts, byDate, todayISO, cutoffMin) {
    var _a, _b, _c;
    const hit = (_a = boomBustToday(facts, byDate[todayISO])) !== null && _a !== void 0 ? _a : boomBustYesterday(facts, byDate, todayISO);
    return { active: hit !== null, ratio: (_b = hit === null || hit === void 0 ? void 0 : hit.ratio) !== null && _b !== void 0 ? _b : 0, sleepMin: (_c = hit === null || hit === void 0 ? void 0 : hit.sleepMin) !== null && _c !== void 0 ? _c : null, cutoffMin };
}
const boomBustOfDay = (d, sleepMin) => boomBustOf(dayCreditLecHrs_(d) + d.revDoneHrs, d.lecTargetHrs + d.revTargetHrs, sleepMin, d.isDayOff);
function boomBustToday(facts, ld) {
    var _a;
    const sleepMin = (_a = ld === null || ld === void 0 ? void 0 : ld.sleepMin) !== null && _a !== void 0 ? _a : null;
    const t = facts.todayObj;
    if (t)
        return boomBustOfDay(t, sleepMin);
    return boomBustOf(facts.todayWatchedMins / 60 + facts.todayRevDoneMins / 60, facts.todayTargetMins / 60 + facts.todayRevTargetMins / 60, sleepMin, false);
}
function boomBustYesterday(facts, byDate, todayISO) {
    var _a, _b;
    const yestISO = addDaysISO_(todayISO, -1);
    const y = facts.dailyRows.find((d) => d.iso === yestISO);
    return y ? boomBustOfDay(y, (_b = (_a = byDate[yestISO]) === null || _a === void 0 ? void 0 : _a.sleepMin) !== null && _b !== void 0 ? _b : null) : null;
}
/** Feed-row and today-signal fields for the same ping. */
const TRAVEL_PINGS = [
    ['libraryArrivalTime', 'todayLibraryArrivalTime'], ['officeArrivalTime', 'todayOfficeArrivalTime'],
    ['officeDepartureTime', 'todayOfficeDepartureTime'], ['homeDepartureTime', 'todayHomeDepartureTime']
];
/** Travel-safe Day Mode metadata from today's pings: any place ping or 2,500+ steps confirms the commute. */
function dayModeOf(todayLd, life, isWeekend) {
    var _a, _b;
    const sig = life.today;
    const steps = (_b = (_a = todayLd === null || todayLd === void 0 ? void 0 : todayLd.steps) !== null && _a !== void 0 ? _a : sig === null || sig === void 0 ? void 0 : sig.todaySteps) !== null && _b !== void 0 ? _b : null;
    const confirmed = TRAVEL_PINGS.some(([feedKey, sigKey]) => firstStr(todayLd === null || todayLd === void 0 ? void 0 : todayLd[feedKey], sig === null || sig === void 0 ? void 0 : sig[sigKey]) !== '') || (steps !== null && steps >= 2500);
    const weekdayState = confirmed ? 'commute_confirmed' : 'uncertain';
    return { isWeekend, travelState: isWeekend ? 'weekend' : weekdayState, confirmedOfficeOrTravel: confirmed };
}
function computeGuardrails_(facts, life, todayISO) {
    var _a, _b, _c, _d, _e;
    const sp = sleepPlan_(life);
    const byDate = indexBy(life.recent.filter((r) => r.date !== '' && r.date <= todayISO), (r) => r.date);
    const dayShort = firstStr((_a = facts.todayObj) === null || _a === void 0 ? void 0 : _a.dayShort.trim(), DAY_NAMES[isoDow_(todayISO)]);
    const isWeekend = ['sat', 'sun'].includes(dayShort.toLowerCase());
    const recovery = recoveryOf(byDate, todayISO, sp.recoveryMin);
    const chainBreaker = chainBreakerOf(byDate, life, todayISO, sp.chainBreakerMin);
    const boomBust = boomBustGuard(facts, byDate, todayISO, sp.boomBustMin);
    const mondayGuard = { active: isWeekend, isWeekend, dayShort, bedCapLabel: formatRelMinClock_(Math.min(1410, sp.paceCapMin)) };
    const ladder = [recovery, chainBreaker, boomBust].filter((g) => g.active);
    const hardCapMin = Math.min(sp.paceCapMin, ...ladder.map((g) => g.cutoffMin));
    const cap = formatRelMinClock_(hardCapMin);
    const banners = [
        [recovery.active, {
                id: 'recovery', pill: 'RECOVERY · ' + cap, tone: 'rose',
                title: `2-day HRV/RHR dip — Minimum Viable Day (1h Rev + ${formatRelMinClock_(sp.recoveryMin)} sleep)`,
                sub: 'HRV <20 ms & RHR >82 bpm on 2 consecutive calendar days. Protect tomorrow.'
            }],
        [chainBreaker.active, {
                id: 'chain_breaker', pill: 'CHAIN-BREAKER · ' + cap, tone: 'amber',
                title: chainBreaker.wasGenuineLateOffice
                    ? `Late Cipla night cleared — cap study at ${cap} tonight`
                    : `Last night hit ${chainBreaker.lastBedtimeLabel} — cap study at ${cap} tonight`,
                sub: 'Night-2 reset breaks the 2.5× late-night drift chain.'
            }],
        [boomBust.active, {
                id: 'boom_bust', pill: 'BOOM-BUST · ' + cap, tone: 'amber',
                title: `Boom-Bust Risk (${boomBust.ratio}× target on ${(((_b = boomBust.sleepMin) !== null && _b !== void 0 ? _b : 0) / 60).toFixed(1)}h sleep)`,
                sub: `Lock normal target + ${cap} sleep to prevent a crash.`
            }],
        [mondayGuard.active, {
                id: 'monday_guard', pill: 'MONDAY GUARD', tone: 'indigo',
                title: `Bed ≤ ${mondayGuard.bedCapLabel} · Sun wake ≤ 6:30 AM`,
                sub: 'Protects Monday from the weekend jetlag drop (4.79h / 21.9 ms).'
            }]
    ];
    const activeBanner = (_d = (_c = banners.find(([on]) => on)) === null || _c === void 0 ? void 0 : _c[1]) !== null && _d !== void 0 ? _d : null;
    return {
        version: '11.1.4', priority: (_e = activeBanner === null || activeBanner === void 0 ? void 0 : activeBanner.id) !== null && _e !== void 0 ? _e : 'pace_cap', hardCapMin, hardCapLabel: cap, sleepPlan: sp,
        activeBanner, recovery, chainBreaker, boomBust, mondayGuard, revisionLock: computeRevisionLock_(facts),
        dayMode: dayModeOf(byDate[todayISO], life, isWeekend),
        bedtimeDrift: life.bedtime7d
    };
}
/** The plain order for what is left today. */
function kobeTodayOrder_(left) {
    const { lecHrs: lec, revHrs: rev } = left;
    if (lec > 0 && rev > 0)
        return `Clear ${lec}h lectures plus ${rev}h revision today.`;
    if (lec > 0)
        return `Clear ${lec}h lectures today.`;
    if (rev > 0)
        return `Clear ${rev}h revision today.`;
    return "Today's target is done. Protect sleep and start early tomorrow.";
}

// ---- 18_coach.ts ----
// AFM WC 27 · 18_coach.ts · v13.4.7
// Coach: up to 4 cards, most urgent first. Sleep guardrails override hero-marathon orders.
const card = (c) => { var _a; return ({ ...c, tapeLine: (_a = c.tapeLine) !== null && _a !== void 0 ? _a : c.copy }); };
function crashRiskLine_(v) {
    const f = v.crashFactors;
    if (v.crashRiskPct === null || f.n === 0)
        return '';
    const wake = f.wakeLate === true ? ' late-wake' : ' on-time';
    const kind = (f.isWeekend ? 'weekend' : 'weekday') + (f.wakeKnown ? wake : '');
    return `Crash Risk ${v.crashRiskPct}% (${f.crashes} of ${f.n} ${kind} days crashed)`;
}
const riskSuffix = (v) => (crashRiskLine_(v) !== '' ? ' · ' + crashRiskLine_(v) : '');
function coachContext(i) {
    var _a;
    const { facts, stats, q, g, v } = i;
    const t = facts.todayObj;
    const sp = sleepPlan_(i.life);
    const todayIso = (_a = t === null || t === void 0 ? void 0 : t.iso) !== null && _a !== void 0 ? _a : '';
    return {
        facts, stats, q, v, g, t, sp, todayIso, ...sleepFlags(g, v), ...dlsOf(t),
        istHour: new Date(Date.now() + 5.5 * 3600000).getUTCHours(),
        dlLabel: formatIsoToDayMon_(firstStr(q.deadlineISO, CONFIG.DEADLINE_ISO)) + ' + ' + formatIsoToDayMon_(firstStr(q.revDeadlineISO, q.deadlineISO, CONFIG.REV_DEADLINE_ISO)),
        nextCode: firstStr(shortLecCode_(stats.oldestUnrevCode), 'oldest chapter'),
        capLbl: g.hardCapLabel, wakeLbl: sp.wakeLabel,
        revHrs: v.revDebtHrs.toFixed(1), revDrought: v.revDroughtDays,
        probPct: q.monteCarlo.probByDeadlinePct, acwrVal: v.ewmaAcwr !== 0 ? v.ewmaAcwr : 1.0, mtbfDays: v.mtbfDays,
        waitStr: q.littlesLaw.waitDays >= 99 ? '>30d' : `${q.littlesLaw.waitDays}d`,
        daySeed: num(todayIso.slice(-2)), lecSpi: v.lecSpi !== 0 ? v.lecSpi : q.spi,
        sunTrap: v.sunN >= 2 && v.sunN - v.sunHits >= 2 && v.sunMedPct < 50
    };
}
/** Sleep guardrails that override hero-marathon orders. */
function sleepFlags(g, v) {
    const isRecovery = g.recovery.active, isChainBreaker = g.chainBreaker.active;
    const isSleepRedline = (v.sleepDebt7dHrs !== null && v.sleepDebt7dHrs >= 5.0) || v.wakeLate;
    return { isRecovery, isChainBreaker, isSleepRedline, sleepOverride: isRecovery || isChainBreaker || isSleepRedline };
}
/** Today's Office DLS numbers: plan, fair and done hours, and whether the morning floor is banked. */
function dlsOf(t) {
    var _a;
    if (!t)
        return { dlsMode: null, dlsPlanH: 0, dlsFairH: 0, dlsDoneH: 0, lateOfficeBanked: false, dlsOpen: false };
    const dlsMode = t.isDayOff ? null : (_a = t.fairMode) !== null && _a !== void 0 ? _a : null;
    const dlsPlanH = dayTotTgtHrs_(t), dlsFairH = dayFairTgtHrs_(t), dlsDoneH = dayTotScoreHrs_(t);
    return {
        dlsMode, dlsPlanH, dlsFairH, dlsDoneH,
        lateOfficeBanked: dlsMode === 'late_office' && dlsDoneH >= Math.min(dlsPlanH, OFFICE_DLS_.MORNING_FLOOR_HRS) - 0.01,
        dlsOpen: !t.done && dlsDoneH < dlsFairH - 0.01
    };
}
/** Recovery split for the hours the office ate: over the rest of this week's study days (through Sunday). */
function officeRecoveryLine(c, lostHrs, who) {
    const lostMin = Math.round(lostHrs * 60);
    if (lostMin <= 0 || c.todayIso === '')
        return '';
    const ate = who + ' ate ' + fmtHm(lostMin);
    const sundayISO = addDaysISO_(c.todayIso, (7 - isoDow_(c.todayIso)) % 7);
    const rest = c.facts.dailyRows.filter((r) => r.iso > c.todayIso && r.iso <= sundayISO && !r.isDayOff && !(r.testHrs > 0) && dayTotTgtHrs_(r) > 0);
    if (rest.length === 0)
        return ate + ": carry it into next week's first study day.";
    const sat = rest.some((r) => r.dayShort === 'Sat') ? ` or +${fmtHm(lostMin)} on Saturday` : '';
    return `${ate}: recover +${fmtHm(Math.ceil(lostMin / rest.length))}/day over the next ${rest.length} day${rest.length === 1 ? '' : 's'}${sat}.`;
}
function lateOfficeCard(c) {
    var _a, _b;
    const { t, capLbl, dlsFairH: fair, dlsPlanH: plan, dlsDoneH: done } = c;
    if (!c.lateOfficeBanked || !t)
        return null;
    const capLost = (_a = t.capLostHrs) !== null && _a !== void 0 ? _a : 0; // v12.8.12: hours tonight's earlier guardrail cap took
    const split = officeRecoveryLine(c, ((_b = t.officeLostHrs) !== null && _b !== void 0 ? _b : 0) + capLost, capLost > 0.005 ? `Cipla + tonight's ${capLbl} cap` : 'Cipla');
    const splitTail = split !== '' ? ' ' + split : '';
    const msg = `Late Cipla exit — 2:15 PM target banked, protect ${capLbl} cap.`;
    return card({
        id: 'late_office_dls', priority: 1.15, severity: 'WATCH', tag: 'Office DLS',
        number: `Fair ${fmtHm(fair * 60)} of plan ${fmtHm(plan * 60)} · ${fmtHm(done * 60)} banked`,
        copy: msg + splitTail, tapeLine: msg,
        rawMath: `Fair target = 3h 45m morning floor + evening runway (home + 45m settle to ${capLbl}), capped at plan. Plan target stays for ahead/behind, worm and deadline maths.`,
        why: firstStr(split, 'Office ate the evening; the morning floor is banked.'),
        action: `Hard Call: Close books at ${capLbl}.` + splitTail
    });
}
function earlyOfficeCard(c) {
    const { t, capLbl, dlsFairH: fair, dlsPlanH: plan, dlsDoneH: done } = c;
    if (c.dlsMode !== 'early_office' || !c.dlsOpen || !t)
        return null;
    const extraMin = Math.round((fair - plan) * 60);
    const homeLbl = t.dlsHomeArrMin !== undefined ? formatRelMinClock_(t.dlsHomeArrMin) : 'early';
    return card({
        id: 'early_office_runway', priority: 1.7, severity: 'HIGH', tag: 'Office DLS',
        number: `Fair ${fmtHm(fair * 60)} (plan ${fmtHm(plan * 60)} + ${fmtHm(extraMin)}) · ${fmtHm(done * 60)} done`,
        copy: `Early Cipla exit — home by ${homeLbl}, so you have ${fmtHm(extraMin)} of extra runway before ${capLbl}. Fair target today ${fmtHm(fair * 60)}, ${fmtHm((fair - done) * 60)} left.`,
        rawMath: 'Early home = extra evening runway (up to +3h, 1h per hour before 8:00 PM). Missing it counts as a miss on Form and lowers Discipline C.',
        why: 'The free runway is time you already have tonight.',
        action: `Hard Call: Use the extra ${fmtHm(extraMin)} before ${capLbl}.`
    });
}
/** P1: Recovery Lock > Chain-Breaker > Sleep Supply Line. */
function sleepCard(c) {
    const { v, g, nextCode, capLbl, wakeLbl } = c;
    if (c.isRecovery) {
        const recoveryLbl = formatRelMinClock_(c.sp.recoveryMin);
        return card({
            id: 'recovery_guard', priority: 1.0, severity: 'CRITICAL', tag: 'Recovery Lock',
            number: '2-day HRV/RHR dip · Recovery lock',
            copy: `Choose the most good and the least evil. HRV dropped two straight days, so do 1h on ${nextCode} only and close books by ${recoveryLbl}.`,
            rawMath: 'HRV <20 ms & RHR >82 bpm for 2 straight days beats your 0.25d bounce-back. Pushing full load triggers a multi-day crash.',
            why: 'HRV <20 ms & RHR >82 bpm for 2 straight days beats your 0.25d bounce-back.',
            action: `Hard Call: Do 1h on ${nextCode} only and close books by ${recoveryLbl}.`
        });
    }
    if (c.isChainBreaker) {
        const lastBed = firstStr(g.chainBreaker.lastBedtimeLabel, '>12 AM');
        const chainLbl = formatRelMinClock_(c.sp.chainBreakerMin);
        return card({
            id: 'chain_breaker', priority: 1.1, severity: 'CRITICAL', tag: 'Chain-Breaker',
            number: `Late night (${lastBed}) · ${chainLbl} cap`,
            copy: `Last bedtime passed ${lastBed}. Close books at ${chainLbl} sharp tonight so tomorrow's ${wakeLbl} wake-up holds.`,
            rawMath: 'Post-midnight weekdays lead to <5h sleep 84.8% of the time and lift next-day late odds 2.5x.',
            why: 'Post-midnight weekdays lead to <5h sleep 84.8% of the time.',
            action: `Hard Call: Stop studying at ${chainLbl} tonight to break Night 2.`
        });
    }
    if (!c.isSleepRedline)
        return null;
    // Sleep Supply-Line Breaker (7d sleep debt >= 5h or wake after wake target + 40m)
    const debtPart = v.sleepDebt7dHrs !== null ? `${v.sleepDebt7dHrs}h sleep debt` : 'sleep debt';
    const wakePart = v.wakeLabel !== '' ? 'woke ' + v.wakeLabel + (v.wakeIsYesterday ? ' yesterday' : '') : 'late wake';
    const f = v.crashFactors;
    const risk = crashRiskLine_(v);
    return card({
        id: 'wake_sunday_cliff', priority: 1.2, severity: 'CRITICAL', tag: 'Sleep Supply Line',
        number: c.sunTrap ? `${v.sunHits}/${v.sunN} Sundays · ${wakePart} · ${debtPart}` : `${wakePart.charAt(0).toUpperCase() + wakePart.slice(1)} · ${debtPart}`,
        copy: `Deal with it at the Accountability Mirror: phone down at ${capLbl} tonight so you're up at ${wakeLbl}.`,
        rawMath: (risk !== '' ? risk + ' · ' : '') + (f.lateN > 0 ? `Woke after ${f.lateAfterLabel}: ${f.lateC} of ${f.lateN} days crashed vs ${f.onC} of ${f.onN} on time. ` : '') + 'Pre-learning sleep loss cuts encoding (-0.62g).',
        why: firstStr(risk, 'Late wakes are your crash days') + '.',
        action: `Hard Call: Phone down at ${capLbl} tonight so you're up at ${wakeLbl}.`
    });
}
/** P2: revision debt and drought (Kobe < Goggins < Hannibal as it ages). */
function revisionCard(c) {
    const { v, nextCode, revHrs, revDrought: drought } = c;
    const debt = Number(revHrs);
    if (!(debt >= 4 || c.stats.oldestUnrevDays >= 3 || drought >= 3))
        return null;
    const tiers = ['I never get bored with the basics.', 'Denial is the ultimate comfort zone.', 'You know how to win victory, you do not know how to use it.'];
    const lead = tiers[revTier(drought, debt)];
    const days = v.revTrackedDayCount;
    const gap = days > 0 ? `${v.zeroRevDays} of ${days} days you watched lectures and skipped revision.` : `Lectures ran while revision stalled for ${drought} days.`;
    const order = revOrder(c);
    const copy = `${lead} ${gap} ${order}`;
    const spis = `Lecture SPI ${c.lecSpi} vs Revision SPI ${v.revSpi}`;
    return card({
        id: 'rev_aging', priority: 2.0, severity: debt >= 8 || drought >= 4 ? 'CRITICAL' : 'HIGH', tag: 'Revision Debt',
        number: `${revHrs}h unrevised · ${drought}d zero`, copy,
        rawMath: `${spis} · Queue wait ${c.waitStr}` + (c.sleepOverride ? ' · Aligned to P1 sleep cutoff.' : ` · Oldest unrevised: ${nextCode}.`),
        why: `${spis} (${v.zeroRevDays}/${days} days had 0h revision).`,
        action: 'Hard Call: ' + order
    });
}
/** 0 = basics, 1 = denial (5+ dry days or 8h+ debt), 2 = a full week dry. */
function revTier(drought, debt) {
    if (drought >= 7)
        return 2;
    return drought >= 5 || debt >= 8 ? 1 : 0;
}
/** What to revise first; under a sleep guardrail, a smaller ask that fits the cutoff. */
function revOrder(c) {
    if (!c.sleepOverride)
        return `Open ${c.nextCode} first, no new lectures.`;
    return c.isRecovery ? `Your single hour today goes to ${c.nextCode}, zero lectures.` : `Bank 45m on ${c.nextCode}, then sleep at ${c.capLbl}.`;
}
/** P3: recurring Sunday collapse (folded into the sleep card when that one already shows it). */
function sundayCard(c) {
    const { v, capLbl, nextCode } = c;
    if (!c.sunTrap || (c.isSleepRedline && !c.isRecovery && !c.isChainBreaker))
        return null;
    const vs = `Sundays median ${v.sunMedPct}% vs weekdays ${v.wkdayMedPct}%`;
    return card({
        id: 'sunday_trap', priority: 2.4, severity: v.sunHits === 0 && v.sunN >= 3 ? 'CRITICAL' : 'HIGH', tag: 'Sunday Trap',
        number: `${v.sunHits}/${v.sunN} Sundays hit (${v.sunMedPct}%)`,
        copy: `You know how to win victory, you do not know how to use it. ${v.sunHits}/${v.sunN} Sundays hit (${v.sunMedPct}% vs ${v.wkdayMedPct}% weekday). Lock ${capLbl} tonight and open ${nextCode} first thing Sunday.`,
        rawMath: vs + riskSuffix(v) + '.', why: vs + '.',
        action: `Hard Call: Lock ${capLbl} tonight and start ${nextCode} first thing Sunday.`
    });
}
/** P4: Surge Cap (lectures + revision >= target + 2h), else Boom-Bust watch. */
function surgeCard(c) {
    var _a;
    const { t, g, capLbl, acwrVal, mtbfDays } = c;
    const done = t ? dayCreditLecHrs_(t) + t.revDoneHrs : 0;
    const tgt = t ? dayTotTgtHrs_(t) : 0;
    if (t && !t.isDayOff && tgt > 0 && done >= tgt + CONFIG.SURGE_CAP_HRS) {
        const over = (done - tgt).toFixed(1);
        return card({
            id: 'surge_cap', priority: 2.2, severity: 'HIGH', tag: 'Surge Cap',
            number: `${done.toFixed(1)}h logged today · ${mtbfDays}d crash cycle`,
            copy: `The moment of greatest peril is the moment of victory. Bank the surplus and shut down at ${capLbl} instead of crashing tomorrow.`,
            rawMath: `+${over}h over target (lectures + revision) · EWMA ACWR ${acwrVal.toFixed(2)} · MTBF ${mtbfDays}d.`,
            why: `Over target by ${over}h (EWMA ACWR ${acwrVal.toFixed(2)}).`,
            action: `Hard Call: Bank the surplus and shut down at ${capLbl}.`
        });
    }
    if (!g.boomBust.active)
        return null;
    const boomLbl = formatRelMinClock_(c.sp.boomBustMin);
    return card({
        id: 'boom_bust', priority: 2.3, severity: 'HIGH', tag: 'Boom-Bust',
        number: `Boom-Bust watch (${g.boomBust.ratio}x on ${(((_a = g.boomBust.sleepMin) !== null && _a !== void 0 ? _a : 0) / 60).toFixed(1)}h sleep)`,
        copy: `The moment of greatest peril is the moment of victory. Hold normal target today and close books by ${boomLbl}.`,
        rawMath: 'Output >1.4x target on <4.5h sleep reliably triggers a 24-48h dip.',
        why: 'Heavy output on under 4.5h sleep triggers a dip within 24-48 hours.',
        action: `Hard Call: Hold normal target today and close books by ${boomLbl}.`
    });
}
/** P5: weekday evening with nothing logged (post-office fatigue, not a sleep redline). */
function new100Card(c) {
    const { t, nextCode, capLbl } = c;
    if (!t || t.dayShort === 'Sat' || t.dayShort === 'Sun' || t.isDayOff || c.sleepOverride || c.lateOfficeBanked || c.istHour < 20 || t.watchedHrs + t.revDoneHrs > 0.1)
        return null;
    return card({
        id: 'new_100', priority: 1.8, severity: 'HIGH', tag: 'New 100%',
        number: '0h logged · late weekday window',
        copy: `We're either getting better or we're getting worse. Full target is gone tonight, so do 45 clean minutes on ${nextCode} and sleep by ${capLbl}.`,
        rawMath: 'Post-office mental fatigue inflates perceived effort, not encoding (Marcora et al., 2009). 45m floor holds the streak.',
        why: 'Full weekday target is compressed; 45m floor preserves momentum without losing sleep.',
        action: `Hard Call: Do 45 clean minutes on ${nextCode} and sleep by ${capLbl}.`
    });
}
/** What today's deadline card orders, most specific first. */
function deadlineOrder(c) {
    const { nextCode, capLbl, dlsFairH: fair, dlsDoneH: done } = c;
    const left = `${fmtHm((fair - done) * 60)} left of today's fair ${fmtHm(fair * 60)}`;
    if (c.sleepOverride)
        return c.isRecovery ? "Recover tonight so tomorrow's full block actually sticks." : `Fix sleep tonight and hit ${nextCode} first thing tomorrow.`;
    if (c.lateOfficeBanked)
        return `Late Cipla exit: today's fair target is banked. Protect ${capLbl} and hit ${nextCode} first thing tomorrow.`;
    if (c.dlsMode === 'late_office')
        return `Late Cipla exit, no free pass: ${left}. Do it before ${capLbl}.`;
    if (c.dlsMode === 'guardrail_cap' && c.dlsOpen)
        return `Tonight's cap is ${capLbl}: ${left}. Stop at the cap.`;
    if (c.dlsMode === 'early_office' && c.dlsOpen)
        return `Early Cipla exit: ${left}. Use the extra runway before ${capLbl}.`;
    return kobeTodayOrder_(c.q.leftToday);
}
/** P6: deadline maths when odds < 85% or TCPI > 100%; else P8 pace lock. */
function paceCard(c) {
    const { v, q, probPct, dlLabel, capLbl, nextCode, wakeLbl } = c;
    const mc = q.monteCarlo;
    const p50 = firstStr(mc.p50Label, dlLabel);
    if (probPct < 85 || q.tcpiPct > 100) {
        const order = deadlineOrder(c);
        const lead = probPct < 60 ? "I don't do fate." : 'Collect your whole force. Dispense with nothing.';
        const lecP50 = firstStr(mc.lecP50Label, p50);
        const signed = (x) => `${x >= 0 ? '+' : ''}${x}h`;
        return card({
            id: 'tcpi_forecast', priority: 3.0, severity: probPct < 60 ? 'HIGH' : 'WATCH', tag: 'Deadline Math',
            number: `${probPct}% odds · ${dlLabel}`, copy: `${lead} ${order}`,
            rawMath: `Lectures P50: ${lecP50} · All done P50: ${p50} · 14d forecast ${signed(v.fcEndSqBacklog)} status quo vs ${signed(v.fcEndPrBacklog)} if weekends hold (SPI ${q.spi}).`,
            why: `Lectures P50: ${lecP50} · All done P50: ${p50} · SPI ${q.spi}.`,
            action: 'Hard Call: ' + order
        });
    }
    const even = c.daySeed % 2 === 0;
    return card({
        id: 'pace_lock', priority: 4.5, severity: 'WATCH', tag: 'Pace Lock',
        number: `${probPct}% odds · ${dlLabel} · on pace`,
        copy: `${even ? "Job's not finished." : "I'm haunted by my future goals, not my past failures."} Hold the ${capLbl} cutoff tonight and open ${nextCode} at ${wakeLbl} tomorrow.`,
        rawMath: `P50: ${p50} · Lecture SPI ${c.lecSpi} · Revision SPI ${v.revSpi}${riskSuffix(v)}.`,
        why: `Pace clears ${dlLabel} without heroics (P50: ${p50}).`,
        action: `Hard Call: Hold ${capLbl} tonight and open ${nextCode} at ${wakeLbl}.`
    });
}
function cadenceOf(c) {
    if (c.acwrVal > 1.5)
        return 'overload';
    return c.v.crashCount > 0 && c.mtbfDays < 7 ? 'crashing' : 'steady';
}
/** P7: workload cadence (EWMA ACWR) and crash cycle, unless a surge card already speaks. */
function cadenceCard(c) {
    const { v, acwrVal, mtbfDays } = c;
    const acwr = `EWMA ACWR ${acwrVal.toFixed(2)}`;
    const mode = cadenceOf(c);
    const isOverload = mode === 'overload';
    const peril = 'The moment of greatest peril is the moment of victory.';
    const number = { overload: `${acwr} · Overload`, crashing: `Crashing every ${mtbfDays} days`, steady: `${acwr} · MTBF ${mtbfDays}d` };
    const copy = {
        overload: `${peril} Pull back inside 0.8-1.3 ACWR tomorrow before a fatigue cliff hits.`,
        crashing: `${peril} Drop the 10h spikes and do 6.5h two days straight.`,
        steady: "I'm a carthorse when it comes to work. Keep stacking clean days inside the 0.8-1.3 band."
    };
    return card({
        id: 'acwr_pulse', priority: isOverload ? 2.1 : 4.0, severity: isOverload ? 'HIGH' : 'WATCH', tag: 'Cadence',
        number: number[mode], copy: copy[mode],
        rawMath: `${acwr} · 7d acute ${v.acuteHrs}h vs 28d chronic ${v.chronicHrs}h · MTBF ${mtbfDays} study days.`,
        why: `7d acute ${v.acuteHrs}h vs 28d chronic ${v.chronicHrs}h · MTBF ${mtbfDays}d.`,
        action: 'Hard Call: ' + (isOverload ? 'Pull back inside 0.8-1.3 ACWR tomorrow.' : 'Stack steady 6.5h days back-to-back.')
    });
}
/** Fallback anchors so the coach always has 3-4 signals. */
function anchorCards(c) {
    const { v, capLbl, wakeLbl, nextCode } = c;
    const sleepMsg = (v.crashRiskPct !== null ? `Crash risk is ${v.crashRiskPct}% today. ` : '') + `Close books at ${capLbl} to keep ${wakeLbl} locked.`;
    return [
        card({
            id: 'sleep_anchor', priority: 5.5, severity: 'WATCH', tag: 'Sleep Cutoff',
            number: 'Sleep cutoff · ' + capLbl, copy: sleepMsg,
            rawMath: `7d sleep debt ${v.sleepDebt7dHrs !== null ? `${v.sleepDebt7dHrs}h` : 'untracked'} · Last wake ${firstStr(v.wakeLabel, 'untracked')}.`,
            why: 'Guarding bedtime protects tomorrow morning.', action: `Hard Call: Close books at ${capLbl}.`
        }),
        card({
            id: 'rev_rhythm', priority: 6.0, severity: 'WATCH', tag: 'Revision Queue',
            number: `Revision queue · ${c.revHrs}h waiting`,
            copy: `I never get bored with the basics. Clear ${nextCode} before adding extra lectures.`,
            rawMath: `Queue wait ${c.waitStr} · 3:1 revision track.`,
            why: 'Daily revision prevents multi-day droughts.', action: `Hard Call: Clear ${nextCode} first.`
        })
    ];
}
function dayOffCard(c) {
    const { capLbl, wakeLbl } = c;
    return card({
        id: 'day_off_rest', priority: 0.5, severity: 'WATCH', tag: 'Planned Off',
        number: `Planned off day · ${c.dlLabel} at ${c.probPct}%`,
        copy: `Recharge cleanly today. Keep tonight's ${capLbl} bedtime so tomorrow opens on time at ${wakeLbl}.`,
        tapeLine: `Planned off day. Hold ${capLbl} bedtime for tomorrow's ${wakeLbl} start.`,
        rawMath: `Day off = Y excluded from streak & crash metrics · Next up: ${c.nextCode}.`,
        why: 'Planned off day.', action: `Hard Call: Protect tonight's ${capLbl} bedtime.`
    });
}
function computeCoach_(i) {
    var _a;
    const c = coachContext(i);
    const cards = [lateOfficeCard(c), earlyOfficeCard(c), sleepCard(c), revisionCard(c), sundayCard(c), surgeCard(c), new100Card(c), paceCard(c)]
        .filter((x) => x !== null);
    if (!cards.some((x) => x.id === 'surge_cap' || x.id === 'boom_bust'))
        cards.push(cadenceCard(c));
    cards.push(...anchorCards(c).slice(0, Math.max(0, 3 - cards.length)));
    if (((_a = c.t) === null || _a === void 0 ? void 0 : _a.isDayOff) === true)
        cards.unshift(dayOffCard(c));
    return cards.sort((a, b) => a.priority - b.priority).slice(0, 4);
}

// ---- 19_discipline.ts ----
// AFM WC 27 · 19_discipline.ts · v13.4.7
// Discipline Index.
/** Hours actually done on a day: shared gap lecture hours + revision (an unlogged gap day counts its share). */
function disciplineActual(d) {
    const lec = dayCreditLecHrs_(d);
    return d.logged || lec > 0 ? lec + Math.max(0, d.revDoneHrs) : 0;
}
/** v12.8.8: revision behind plan per date (revision planned to date − done to date, opening balance on the first log). */
function revBehindByIso(facts, todayISO) {
    const rows = facts.dailyRows.filter((r) => r.iso <= todayISO);
    let perDay = 0;
    for (const r of rows)
        perDay += Math.max(0, r.revDoneHrs);
    const firstRev = Math.max(0, rows.findIndex((r) => r.revTill !== ''));
    const baseline = Math.max(0, facts.revDoneHrs - perDay);
    const out = {};
    let cumT = 0, cumD = 0;
    rows.forEach((r, i) => {
        if (!r.isDayOff)
            cumT += Math.max(0, r.revTargetHrs);
        cumD += Math.max(0, r.revDoneHrs) + (i === firstRev ? baseline : 0);
        out[r.iso] = Math.max(0, cumT - cumD);
    });
    return out;
}
/** Consistency: 1 − Gini of min(1, actual / Fair Target). */
function consistencyOf(u) {
    var _a;
    const total = sum(u);
    if (total <= 1e-9)
        return { C: 0, gini: 0 };
    if (u.length === 1)
        return { C: (_a = u[0]) !== null && _a !== void 0 ? _a : 0, gini: 0 };
    let absDiff = 0;
    for (const a of u)
        for (const b of u)
            absDiff += Math.abs(a - b);
    const gini = absDiff / (2 * u.length * total);
    return { C: clamp(1 - gini, 0, 1), gini };
}
/** v13.3.0 Lagging: each day's own mark for how far behind it ended (lectures + revision, k = 7); the score is their average. */
function lagOf(win, revBehind, dayHrs) {
    const days = win.map((d) => {
        var _a, _b;
        const lecBehind = d.aheadHrs !== null ? Math.max(0, -d.aheadHrs) : Math.max(0, ((_a = d.planPos) !== null && _a !== void 0 ? _a : 0) - d.cumHrs);
        return (lecBehind + ((_b = revBehind[d.iso]) !== null && _b !== void 0 ? _b : 0)) / dayHrs;
    });
    return { L: sum(days.map(behindShare)) / days.length, avgDays: sum(days) / days.length };
}
/** 0-100 over the last 28 study days: Consistency 40 + Discipline 35 (anti-cramming) + Lagging 25. */
function computeDisciplineIndex_(facts, todayISO) {
    const win = facts.dailyRows.filter((d) => d.iso !== '' && d.iso <= todayISO && !(d.iso === todayISO && !d.logged && !d.done) &&
        !d.isDayOff && !(d.testHrs > 0) && d.dataTrust !== 'error' && dayTotTgtHrs_(d) > 0).slice(-28);
    const n = win.length;
    if (n === 0)
        return { score: 0, n: 0, windowMax: 28, C: 0, D: 0, L: 0, ptsC: 0, ptsD: 0, ptsL: 0, gini: 0, surgeShare: 0, avgDaysBehind: 0 };
    const acts = win.map(disciplineActual);
    // v12.8.11: C on the Fair Target; D and L stay on the Plan Target
    const { C, gini } = consistencyOf(win.map((d, i) => { var _a; return clamp(dayFairTgtHrs_(d) > 0 ? ((_a = acts[i]) !== null && _a !== void 0 ? _a : 0) / dayFairTgtHrs_(d) : 0, 0, 1); }));
    // D (anti-cramming): 1 − EWMA0.15(surge over target) / EWMA0.15(actual)
    const alpha = 0.15;
    let ewmaSurge = 0, ewmaAct = 0;
    win.forEach((d, i) => {
        var _a;
        const a = (_a = acts[i]) !== null && _a !== void 0 ? _a : 0, surge = Math.max(0, a - dayTotTgtHrs_(d));
        ewmaSurge = i === 0 ? surge : alpha * surge + (1 - alpha) * ewmaSurge;
        ewmaAct = i === 0 ? a : alpha * a + (1 - alpha) * ewmaAct;
    });
    const surgeShare = ewmaAct > 1e-9 ? ewmaSurge / ewmaAct : 0;
    const D = ewmaAct > 1e-9 ? clamp(1 - surgeShare, 0, 1) : 0;
    const { L, avgDays } = lagOf(win, revBehindByIso(facts, todayISO), planDayHrs(facts, todayISO));
    return {
        score: clamp(Math.round(40 * C + 35 * D + 25 * L), 0, 100), n, windowMax: 28,
        C: r3(C), D: r3(D), L: r3(L), ptsC: r1(40 * C), ptsD: r1(35 * D), ptsL: r1(25 * L),
        gini: r3(gini), surgeShare: r3(surgeShare), avgDaysBehind: r1(avgDays)
    };
}

// ---- 20_life.ts ----
// AFM WC 27 · 20_life.ts · v13.4.7
// v12.8.7 Life tab (owner only): Time Audit, What Moves Your AFM (levers), Last 7 Days, Body & Focus. Plus the worm chart.
/** Commute minutes from one day's pings: Home -> (Library ->) Office -> Home. Only legs with both ends (≤ 4h) count. */
function lifeTravelMin_(h) {
    if (!h)
        return null;
    const [hd, la, ld, oa, od, ha] = [h.homeDep, h.libArr, h.libDep, h.offArr, h.offDep, h.homeArr].map(lifeClockMin_);
    const legs = (la !== null && la !== undefined ? [[hd, la], [ld, oa]] : [[hd, oa]]).concat([[od, ha]])
        .flatMap(([a, b]) => (isNum(a) && isNum(b) && b > a && b - a <= 240 ? [b - a] : []));
    return legs.length > 0 ? sum(legs) : null;
}
const isWeekdayIso = (iso) => isWeekdayDow(isoDow_(iso));
function lifeContext(facts, life, todayISO) {
    var _a, _b, _c, _d, _e, _f;
    const hist = (_a = life.history) !== null && _a !== void 0 ? _a : [];
    return {
        facts, life, todayISO, hist, sp: sleepPlan_(life), settings: (_b = life.settings) !== null && _b !== void 0 ? _b : null,
        byDate: indexBy(hist.filter((h) => h.date !== ''), (h) => h.date),
        rowByIso: indexBy(facts.dailyRows, (d) => d.iso),
        lateExitMin: (_d = (_c = life.settings) === null || _c === void 0 ? void 0 : _c.lateExitMin) !== null && _d !== void 0 ? _d : OFFICE_DLS_.NORMAL_OFF_DEP_MIN,
        planStartMin: lifeClockMin_((_e = life.settings) === null || _e === void 0 ? void 0 : _e.libraryPlanStart), planEndMin: lifeClockMin_((_f = life.settings) === null || _f === void 0 ? void 0 : _f.libraryPlanEnd)
    };
}
const phoneOn = (c, iso) => { var _a, _b; return (_b = (_a = c.byDate[addDaysISO_(iso, 1)]) === null || _a === void 0 ? void 0 : _a.phonePrevMin) !== null && _b !== void 0 ? _b : null; };
/** One day's Time Audit (raw parts; the browser does the live clock maths). */
function timeAuditOf(c, iso) {
    const isToday = iso === c.todayISO;
    const p = pingParts(c, c.byDate[iso]);
    const m = auditMinutes(c, iso);
    return {
        date: iso, wakeMin: p.wakeMin,
        capMin: isToday && c.facts.tonightCapMin !== undefined ? c.facts.tonightCapMin : c.sp.paceCapMin,
        sleepMin: p.sleepMin, pings: p.pings, trainLeave: p.trainLeave,
        studyMin: m.studyMin, isPlannedOff: m.isPlannedOff, travelMin: p.travelMin, libDeltaMin: p.libDeltaMin, lateByMin: p.lateByMin,
        settleMin: OFFICE_DLS_.SETTLE_MIN, planMin: m.planMin, libPlanStartMin: c.planStartMin, libPlanEndMin: p.libPlanEndMin, isWeekday: isWeekdayIso(iso)
    };
}
/** Study and target minutes from the Daily Plan row (shared gap hours, Fair Target), else today's live totals. */
function auditMinutes(c, iso) {
    const row = c.rowByIso[iso], f = c.facts;
    // v12.8.12: shared gap hours (same as Form); v12.8.11: the need uses the Fair Target
    if (row)
        return { studyMin: Math.round((dayCreditLecHrs_(row) + Math.max(0, row.revDoneHrs)) * 60), isPlannedOff: row.isDayOff, planMin: Math.round((row.lecTargetHrs + row.revTargetHrs) * 60) };
    if (iso !== c.todayISO)
        return { studyMin: 0, isPlannedOff: false, planMin: 0 };
    return { studyMin: Math.round(f.todayWatchedMins + f.todayRevDoneMins), isPlannedOff: false, planMin: Math.round(f.todayTargetMins + f.todayRevTargetMins) };
}
const NO_PINGS = { homeDep: '', libArr: '', libDep: '', offArr: '', offDep: '', homeArr: '' };
/** The day's pings and what they say: library arrival vs plan, minutes past the late-exit time. */
function pingParts(c, t) {
    if (!t)
        return { wakeMin: null, sleepMin: null, pings: NO_PINGS, trainLeave: '', travelMin: null, libDeltaMin: null, lateByMin: 0, libPlanEndMin: c.planEndMin };
    const offDep = lifeClockMin_(t.offDep), trainLeave = lifeClockMin_(t.trainLeave), la = lifeClockMin_(t.libArr);
    return {
        wakeMin: t.wakeMin, sleepMin: isNum(t.sleepMin) && t.sleepMin > 0 ? Math.round(t.sleepMin) : null,
        pings: { homeDep: t.homeDep, libArr: t.libArr, libDep: t.libDep, offArr: t.offArr, offDep: t.offDep, homeArr: t.homeArr },
        trainLeave: trainLeave !== null ? t.trainLeave : '', travelMin: lifeTravelMin_(t),
        libDeltaMin: la !== null && c.planStartMin !== null ? la - c.planStartMin : null,
        lateByMin: offDep !== null && offDep > c.lateExitMin ? offDep - c.lateExitMin : 0,
        // v12.8.16: the day's Train Ping leave time replaces the Settings library_plan_end when present
        libPlanEndMin: trainLeave !== null && trainLeave !== void 0 ? trainLeave : c.planEndMin
    };
}
/** Usual weekday ping times (median of the last 10 earlier weekdays with that ping) and the office -> home commute. */
function usualPings(c) {
    const prior = c.hist.filter((h) => h.date !== '' && h.date < c.todayISO && isWeekdayIso(h.date));
    const usualOf = (k) => {
        const vals = prior.map((h) => lifeClockMin_(h[k])).filter(isNum).slice(-10);
        const med = medianOf(vals);
        return med === null ? null : { min: Math.round(med), n: vals.length };
    };
    // v12.8.19: each weekday's own home arrival − office departure, 30-240 min, no library stop between; under 3 days = 2h
    const gaps = prior.flatMap((h) => {
        const od = lifeClockMin_(h.offDep), ha = lifeClockMin_(h.homeArr), la = lifeClockMin_(h.libArr);
        if (od === null || ha === null || (la !== null && la > od && la < ha))
            return [];
        return ha - od >= 30 && ha - od <= 240 ? [ha - od] : [];
    }).slice(-10);
    const med = gaps.length >= 3 ? medianOf(gaps) : null;
    return {
        usual: { libArr: usualOf('libArr'), offArr: usualOf('offArr'), offDep: usualOf('offDep'), homeArr: usualOf('homeArr') },
        commuteHome: { min: med === null ? OFFICE_DLS_.NORMAL_COMMUTE_MIN : Math.round(med), n: gaps.length, fallback: med === null }
    };
}
/** Finished, non-off, non-test plan days joined with Life Data (crash = under 50% of the Fair Target). */
function lifeStudyDays(c) {
    return c.facts.dailyRows
        .filter((d) => d.iso <= c.todayISO && !(d.iso === c.todayISO && !d.done) && !d.isDayOff && !(d.testHrs > 0) && dayFairTgtHrs_(d) > 0)
        .map((d) => {
        var _a, _b, _c, _d;
        const h = c.byDate[d.iso], hrs = dayTotCreditHrs_(d), tgt = dayFairTgtHrs_(d);
        return {
            iso: d.iso, dow: isoDow_(d.iso), hrs, tgt, crash: hrs < tgt * (CONFIG.COLLAPSE_THRESHOLD_PCT / 100),
            wake: (_a = h === null || h === void 0 ? void 0 : h.wakeMin) !== null && _a !== void 0 ? _a : null, steps: (_b = h === null || h === void 0 ? void 0 : h.steps) !== null && _b !== void 0 ? _b : null, office: ((_c = h === null || h === void 0 ? void 0 : h.offArr) !== null && _c !== void 0 ? _c : '') !== '', library: ((_d = h === null || h === void 0 ? void 0 : h.libArr) !== null && _d !== void 0 ? _d : '') !== '', phone: phoneOn(c, d.iso)
        };
    });
}
const LEVER_MIN_N = 5;
function lever(s) {
    var _a;
    const aMed = medianOf(s.a.map((x) => x.hrs)), bMed = medianOf(s.b.map((x) => x.hrs));
    const crashPct = (set) => (set.length > 0 ? Math.round((100 * set.filter((x) => x.crash).length) / set.length) : null);
    const ready = (_a = s.extra.ready) !== null && _a !== void 0 ? _a : (s.a.length >= 1 && s.b.length >= 1);
    return {
        key: s.key, label: s.label, aLabel: s.aLabel, bLabel: s.bLabel, aN: s.a.length, bN: s.b.length, n: s.a.length + s.b.length,
        aMedHrs: aMed !== null ? r1(aMed) : null, bMedHrs: bMed !== null ? r1(bMed) : null,
        deltaHrs: aMed !== null && bMed !== null ? r1(aMed - bMed) : null, aCrashPct: crashPct(s.a), bCrashPct: crashPct(s.b),
        status: ready ? 'active' : 'collecting', collectN: Math.min(s.a.length, s.b.length), collectOf: LEVER_MIN_N,
        prelim: s.a.length + s.b.length < 40, ...s.extra
    };
}
/** Home vs Office weekdays: office pings once there are 5+ pinged office days (from the first ping), else >= 4000 steps. */
function homeLever(c, wk) {
    var _a;
    const pingOfficeDays = wk.filter((x) => x.office).length;
    const usePings = pingOfficeDays >= LEVER_MIN_N;
    const firstPing = wk.filter((x) => x.office).reduce((m, x) => (m === '' || x.iso < m ? x.iso : m), '');
    const byPing = (x) => usePings && firstPing !== '' && x.iso >= firstPing;
    const isOffice = (x) => (byPing(x) ? x.office : x.office || (x.steps !== null && x.steps >= 4000));
    const known = wk.filter((x) => byPing(x) || x.office || x.steps !== null);
    const t = c.byDate[c.todayISO];
    const todayOffice = ((_a = t === null || t === void 0 ? void 0 : t.offArr) !== null && _a !== void 0 ? _a : '') !== '' || (!usePings && t !== undefined && isNum(t.steps) && t.steps >= 4000);
    return lever({
        key: 'home', label: 'Home vs Office weekdays', aLabel: 'Home', bLabel: 'Office', a: known.filter((x) => !isOffice(x)), b: known.filter(isOffice),
        extra: { method: usePings ? 'pings' : 'steps', todaySide: isWeekdayIso(c.todayISO) && todayOffice ? 'b' : null }
    });
}
/** Today's wake on the lever: a = by 4:30 AM, b = after 5:00 AM, null = between or unknown. */
function wakeSide(wake) {
    if (wake === null)
        return null;
    if (wake <= 270)
        return 'a';
    return wake > 300 ? 'b' : null;
}
function leversOf(c, days, todayWake) {
    var _a, _b;
    const wk = days.filter((x) => isWeekdayDow(x.dow));
    const libA = wk.filter((x) => x.library), libB = wk.filter((x) => !x.library);
    const ph = days.filter((x) => x.phone !== null);
    const phMed = medianOf(ph.map((x) => { var _a; return (_a = x.phone) !== null && _a !== void 0 ? _a : 0; }));
    const phLo = phMed === null ? [] : ph.filter((x) => { var _a; return ((_a = x.phone) !== null && _a !== void 0 ? _a : 0) <= phMed; }), phHi = phMed === null ? [] : ph.filter((x) => { var _a; return ((_a = x.phone) !== null && _a !== void 0 ? _a : 0) > phMed; });
    const enough = (a, b) => a.length >= LEVER_MIN_N && b.length >= LEVER_MIN_N;
    return [
        lever({
            key: 'wake', label: 'Wake ≤4:30 AM vs after 5:00 AM', aLabel: '≤4:30', bLabel: '>5:00',
            a: days.filter((x) => x.wake !== null && x.wake <= 270), b: days.filter((x) => x.wake !== null && x.wake > 300),
            extra: { todaySide: wakeSide(todayWake) }
        }),
        homeLever(c, wk),
        lever({
            key: 'weekday', label: 'Weekday vs Weekend', aLabel: 'Weekday', bLabel: 'Weekend', a: wk, b: days.filter((x) => !isWeekdayDow(x.dow)),
            extra: { todaySide: isWeekdayIso(c.todayISO) ? 'a' : 'b' }
        }),
        lever({
            key: 'library', label: 'Library ROI (weekdays)', aLabel: 'Library', bLabel: 'No library', a: libA, b: libB,
            extra: { ready: enough(libA, libB), todaySide: ((_b = (_a = c.byDate[c.todayISO]) === null || _a === void 0 ? void 0 : _a.libArr) !== null && _b !== void 0 ? _b : '') !== '' ? 'a' : null }
        }),
        lever({
            key: 'phone', label: 'Screen-Time Tax', aLabel: 'Lighter phone days', bLabel: 'Heavier phone days', a: phLo, b: phHi,
            extra: { ready: enough(phLo, phHi), todaySide: null }
        })
    ];
}
/** Last 7 calendar days (today included while open). */
function lifeLast7(c) {
    return [6, 5, 4, 3, 2, 1, 0].map((k) => {
        var _a, _b;
        const iso = addDaysISO_(c.todayISO, -k);
        const h = c.byDate[iso];
        const bed = (_a = h === null || h === void 0 ? void 0 : h.bedtimeRelMin) !== null && _a !== void 0 ? _a : null, phone = phoneOn(c, iso);
        return {
            iso, dow: isoDow_(iso), isToday: iso === c.todayISO, wakeMin: (_b = h === null || h === void 0 ? void 0 : h.wakeMin) !== null && _b !== void 0 ? _b : null,
            sleepMin: h && isNum(h.sleepMin) ? Math.round(h.sleepMin) : null,
            // v12.8.20: the night before (sleep onset on this date's row); bedRelMin < 0 = before midnight
            bedRelMin: bed !== null ? Math.round(bed) : null,
            phoneMin: phone !== null ? Math.round(phone) : null, travelMin: lifeTravelMin_(h),
            ...last7Study(c.rowByIso[iso])
        };
    });
}
function last7Study(d) {
    if (!d)
        return { afmHrs: null, tgtHrs: null, fairTgtHrs: null, dls: false, isOff: false };
    return { afmHrs: r1(dayTotCreditHrs_(d)), tgtHrs: r1(d.lecTargetHrs + d.revTargetHrs), fairTgtHrs: r1(dayFairTgtHrs_(d)), dls: Boolean(d.fairMode), isOff: d.isDayOff };
}
/** Body & Focus extras: HRV and RHR vs the 6-month baseline, social jetlag. */
function lifeBody(c) {
    var _a, _b;
    const { hist, todayISO } = c;
    const base = (_a = c.life.baseline) !== null && _a !== void 0 ? _a : null;
    const past = hist.filter((h) => h.date <= todayISO);
    const mids = past.filter((h) => h.date > addDaysISO_(todayISO, -28))
        .flatMap((h) => { const mid = sleepMid(h.bedtimeRelMin, h.wakeMin); return mid !== null ? [{ iso: h.date, mid }] : []; });
    const jet = socialJetlagFromMids_(mids);
    return {
        ...latestVitals(past), ...baselineParts(base),
        jetlagHrs: jet.hrs, jetlagFreeN: jet.freeN, jetlagWorkN: jet.workN, jetlagBaseHrs: (_b = base === null || base === void 0 ? void 0 : base.jetlag.hrs) !== null && _b !== void 0 ? _b : null,
        showJetlag: [5, 6].includes(isoDow_(todayISO)) && jet.hrs !== null && jet.hrs > 1.5
    };
}
function latestVitals(past) {
    var _a, _b;
    const lastHrv = [...past].reverse().find((h) => h.hrvSdnnMs !== null), lastRhr = [...past].reverse().find((h) => h.restingHrBpm !== null);
    return {
        hrv: lastHrv ? { date: lastHrv.date, value: r1((_a = lastHrv.hrvSdnnMs) !== null && _a !== void 0 ? _a : 0) } : null,
        rhr: lastRhr ? { date: lastRhr.date, value: Math.round((_b = lastRhr.restingHrBpm) !== null && _b !== void 0 ? _b : 0) } : null
    };
}
function baselineParts(base) {
    if (!base)
        return { baseRhr: null, baseHrv: null, baseFrom: '', baseTo: '' };
    return { baseRhr: base.rhr, baseHrv: base.hrv, baseFrom: base.fromISO, baseTo: base.toISO };
}
function computeLife_(facts, life, todayISO) {
    if (!life.configured)
        return null;
    const c = lifeContext(facts, life, todayISO);
    // v12.8.20: one builder per day, so the Life tab can step back through the last 5 days
    const timeAudit = { ...timeAuditOf(c, todayISO), normalHomeMin: OFFICE_DLS_.NORMAL_HOME_ARR_MIN, ...usualPings(c) };
    const days = lifeStudyDays(c);
    return {
        timeAudit, timeAuditHistory: [...[4, 3, 2, 1].map((k) => timeAuditOf(c, addDaysISO_(todayISO, -k))), timeAudit],
        levers: leversOf(c, days, timeAudit.wakeMin), last7: lifeLast7(c), body: lifeBody(c), studyDayN: days.length
    };
}
/**
 * Worm chart, first plan day to the revision deadline: plan (the sheet's plan as it stood), actual (logged lectures capped
 * at the main syllabus + revision), required (the goal's even pace from your last logged day to each deadline).
 */
function computeWorm_(facts, goal, todayISO) {
    var _a, _b;
    const mainHrs = facts.mainSyllabusHrs, revTotal = goal.revTotalHrs;
    const endISO = goal.revDeadlineISO, lecISO = goal.lecDeadlineISO;
    const span = facts.dailyRows.filter((d) => d.iso <= endISO);
    const first = span[0];
    if (!first)
        return null;
    const past = span.filter((d) => d.iso <= todayISO);
    // Revision before the first "Revised till" log is an opening balance: it goes on the first logged revision day
    const revBaseline = Math.max(0, facts.revDoneHrs - past.reduce((s, d) => s + Math.max(0, d.revDoneHrs), 0));
    const firstRevIdx = Math.max(0, span.findIndex((d) => d.iso <= todayISO && d.revTill !== ''));
    const plan = [], actual = [];
    let planRev = 0, actRev = 0, lastCum = 0;
    span.forEach((d, i) => {
        var _a;
        if (d.iso <= todayISO) {
            planRev += d.revTargetHrs;
            plan.push(r1(Math.min(mainHrs, (_a = d.planPos) !== null && _a !== void 0 ? _a : 0) + Math.min(revTotal, planRev)));
        }
        if (d.iso < todayISO || (d.iso === todayISO && (d.done || d.creditedWatchedHrs > 0 || d.revDoneHrs > 0))) {
            actRev += Math.max(0, d.revDoneHrs) + (i === firstRevIdx ? revBaseline : 0);
            if (d.cumHrs > 0)
                lastCum = d.cumHrs;
            actual.push(r1(Math.min(mainHrs, lastCum) + Math.min(revTotal, actRev)));
        }
    });
    const lecIdx = span.findIndex((d) => d.iso === lecISO);
    const startIdx = actual.length - 1, endIdx = span.length - 1;
    const required = [];
    if (startIdx >= 0) {
        const lec0 = Math.min(mainHrs, lastCum), rev0 = Math.min(revTotal, actRev);
        const lecSteps = Math.max(1, (lecIdx >= 0 ? lecIdx : endIdx) - startIdx), revSteps = Math.max(1, endIdx - startIdx);
        for (let i = startIdx; i <= endIdx; i++) {
            const k = i - startIdx;
            required.push({ i, v: r1(lec0 + (mainHrs - lec0) * Math.min(1, k / lecSteps) + (rev0 + (revTotal - rev0) * Math.min(1, k / revSteps))) });
        }
    }
    return {
        startISO: first.iso, endISO, lecDeadlineISO: lecISO, days: span.length, todayIdx: span.findIndex((d) => d.iso === todayISO),
        lecDeadlineIdx: lecIdx, target: r1(mainHrs + revTotal), plan, actual, required, requiredEnd: (_b = (_a = required[required.length - 1]) === null || _a === void 0 ? void 0 : _a.v) !== null && _b !== void 0 ? _b : null
    };
}

// ---- 21_modes.ts ----
// AFM WC 27 · 21_modes.ts · v13.4.7
// Saved UI modes (today's day mode + the planner scenario) and the weekend mode switch.
const DAY_MODES = ['commute', 'home', 'recovery'];
const SCENARIOS = ['normal', 'backlog', 'nrr'];
/** The option equal to v (trimmed, lower-cased), else undefined. */
function optionOf(v, opts) {
    const s = str(v).trim().toLowerCase();
    return opts.find((o) => o === s);
}
const isoOrEmpty = (v) => (isValidCalendarIso_(v) ? str(v).trim() : '');
function optNum(v, lo, hi) {
    if (v === null || v === undefined || v === '')
        return null;
    const n = Number(v);
    return isFinite(n) ? r2(clamp(n, lo, hi)) : null;
}
const intOf = (v) => parseInt(String(v), 10);
function normalizeScenario(sc) {
    var _a, _b, _c, _d;
    const buffer = Number(sc.bkBufferPct), nrrDays = intOf(sc.nrrDays);
    return {
        mode: (_b = optionOf((_a = sc.mode) !== null && _a !== void 0 ? _a : 'normal', SCENARIOS)) !== null && _b !== void 0 ? _b : 'normal',
        bkFromIso: isoOrEmpty(sc.bkFromIso), bkToIso: isoOrEmpty(sc.bkToIso),
        bkBufferPct: isFinite(buffer) ? clamp(Math.round(buffer), 0, 150) : 0,
        bkRatioMode: (_c = optionOf(sc.bkRatioMode, ['current', 'equal', 'custom'])) !== null && _c !== void 0 ? _c : 'current',
        bkWdL: optNum(sc.bkWdL, 0, 16), bkSatL: optNum(sc.bkSatL, 0, 16), bkSunL: optNum(sc.bkSunL, 0, 16),
        bkWdR: optNum(sc.bkWdR, 0, 10), bkSatR: optNum(sc.bkSatR, 0, 10), bkSunR: optNum(sc.bkSunR, 0, 10),
        nrrMode: (_d = optionOf(sc.nrrMode, ['both', 'lectures', 'revision'])) !== null && _d !== void 0 ? _d : 'both',
        nrrDays: isFinite(nrrDays) ? clamp(nrrDays, 1, 60) : 10,
        bkWtWd: optNum(sc.bkWtWd, 0, 10), bkWtSat: optNum(sc.bkWtSat, 0, 10), bkWtSun: optNum(sc.bkWtSun, 0, 10),
        nrrDateIso: isoOrEmpty(sc.nrrDateIso), nrrTargetPct: optNum(sc.nrrTargetPct, 0, 100),
        updatedAt: str(sc.updatedAt).slice(0, 40)
    };
}
/** Any stored or posted shape -> a valid UiModes. A day mode only counts for the study day it was set on. */
function normalizeUiModes_(raw, todayISO) {
    const src = isObj(raw) ? raw : {};
    const rev = intOf(src.rev);
    return {
        rev: isFinite(rev) && rev >= 0 ? rev : 0,
        dayMode: storedDayMode(src.dayMode, todayISO),
        scenario: normalizeScenario(isObj(src.scenario) ? src.scenario : {})
    };
}
function storedDayMode(dm, todayISO) {
    if (!isObj(dm))
        return null;
    const mode = optionOf(dm.mode, DAY_MODES);
    const iso = str(dm.iso).trim();
    return mode !== undefined && isValidCalendarIso_(iso) && iso === todayISO ? { mode, iso } : null;
}
function readUiModes_(todayISO) {
    try {
        return normalizeUiModes_(readJsonProp(subjectKey('UI_MODES_JSON')), todayISO);
    }
    catch {
        return normalizeUiModes_(null, todayISO);
    }
}
/** The posted day mode: a selection made for an earlier study day (late, after the 1 AM rollover) is ignored. */
function postedDayMode(p, todayISO) {
    const dm = p.dayMode;
    const reqIso = (isObj(dm) && str(dm.iso) !== '' ? str(dm.iso) : firstStr(str(p.dayModeIso), str(p.studyDayISO))).trim();
    if (ISO_RE.test(reqIso) && reqIso !== todayISO)
        return { stale: true };
    if (dm === null || dm === '' || dm === 'auto')
        return { stale: false, dayMode: null };
    const s = (isObj(dm) ? str(dm.mode) : String(p.dayMode)).trim().toLowerCase();
    const mode = optionOf(s, DAY_MODES);
    if (mode === undefined)
        throw new Error('Invalid dayMode: ' + s);
    return { stale: false, dayMode: { mode, iso: todayISO } };
}
function saveUiModes(payload) {
    if (!isObj(payload))
        throw new Error('Invalid mode payload.');
    useSubject_(payload);
    assertClientAuthorized_(payload);
    invalidateAppStateCache_();
    return withScriptLock('Busy saving modes — please retry in a moment.', () => {
        const todayISO = getCurrentStudyDayISO_();
        let existing;
        try {
            existing = normalizeUiModes_(readJsonProp(subjectKey('UI_MODES_JSON')), todayISO);
        }
        catch (e) {
            recordOnEditError_(e, 'saveUiModes');
            throw new Error('Stored UI_MODES_JSON is corrupted (refusing silent overwrite).');
        }
        const next = { rev: existing.rev + 1, dayMode: existing.dayMode, scenario: { ...existing.scenario } };
        const posted = hasOwn(payload, 'dayMode') ? postedDayMode(payload, todayISO) : null;
        if (posted && !posted.stale)
            next.dayMode = posted.dayMode;
        const scenario = postedScenario(payload, next.scenario, new Date().toISOString());
        if (scenario)
            next.scenario = scenario;
        const stale = (posted === null || posted === void 0 ? void 0 : posted.stale) === true;
        if (stale && !scenario)
            return { ok: true, todayISO, staleDayModeIgnored: true, uiModes: existing };
        const uiModes = normalizeUiModes_(next, todayISO);
        props().setProperty(subjectKey('UI_MODES_JSON'), JSON.stringify(uiModes));
        invalidateAppStateCache_();
        return { ok: true, todayISO, staleDayModeIgnored: stale, uiModes };
    });
}
/** A posted scenario object merges over the stored one; a bare scenarioMode changes only the mode. null = neither posted. */
function postedScenario(payload, current, updatedAt) {
    const sc = payload.scenario;
    if (hasOwn(payload, 'scenario') && isObj(sc))
        return { ...current, ...sc, updatedAt };
    if (!hasOwn(payload, 'scenarioMode'))
        return null;
    const sm = firstStr(str(payload.scenarioMode), 'normal').trim().toLowerCase();
    if (optionOf(sm, SCENARIOS) === undefined)
        throw new Error('Invalid scenarioMode: ' + sm);
    return { ...current, mode: sm, updatedAt };
}
// ----- v13.4.0: Day Mode on any day, AFM and FR (was weekend-only, v12.8.21) -----
// Writes Day off? (S) and the overrides (AF:AG) itself, never through onEdit (FR has no onEdit trigger).
//   normal = S, AF, AG blank · off = S 'Y', AF:AG blank · wfh = AF lecture hrs, AG revision hrs, S blank.
//   WFH needs lecHrs on a weekday (presets 7, 10, 12 or custom); on Sat / Sun no hours = the 1-tap WFH (5h) = 5L / 0R.
const DAY_PLAN_MODES = ['normal', 'wfh', 'off'];
const WEEKEND_WFH = { lec: 5, rev: 0 };
const MAX_OVERRIDE_HRS = { lec: 16, rev: 10 };
/** setDayMode(payload) or the older setDayMode(targetISO, mode, auth). */
function dayModePayload(a1, a2, a3) {
    if (isObj(a1))
        return a1;
    const p = { targetISO: a1, mode: a2 };
    if (typeof a3 === 'string')
        p.apiKey = a3;
    else if (isObj(a3))
        for (const k of ['apiKey', 'key', 'k'])
            if (a3[k] !== undefined)
                p[k] = a3[k];
    return p;
}
/** Posted hours: blank = null; anything else must be a number from 0 to max (2 decimals kept). */
const isBlankPost = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === ''); // a real 0 is not blank
function postedHrs(v, max, what) {
    if (isBlankPost(v))
        return null;
    const plain = typeof v === 'number' || typeof v === 'string';
    const n = plain ? Number(v) : NaN;
    if (isFinite(n) && n >= 0 && n <= max)
        return r2(n);
    throw new Error(`Invalid ${what} hours: ${(plain ? String(v) : typeof v).slice(0, 12)} (0 to ${max})`);
}
function dayModeWrites(p, mode, isWeekend) {
    if (mode === 'off')
        return { ovLec: '', ovRev: '', dayOff: 'Y' };
    if (mode === 'normal')
        return { ovLec: '', ovRev: '', dayOff: '' };
    const lec = postedHrs(p.lecHrs, MAX_OVERRIDE_HRS.lec, 'lecture'), rev = postedHrs(p.revHrs, MAX_OVERRIDE_HRS.rev, 'revision');
    if (lec === null && !isWeekend)
        throw new Error('WFH on a weekday needs lecture hours (lecHrs).');
    const w = lec === null ? WEEKEND_WFH : { lec, rev: rev !== null && rev !== void 0 ? rev : 0 };
    if (w.lec + w.rev <= 0)
        throw new Error('WFH with 0h lectures and 0h revision: use Off (Y) instead.');
    return { ovLec: w.lec, ovRev: w.rev, dayOff: '' };
}
/** AF:AG in one write when they sit side by side (both input cells); S on its own. S, AF, AG when headers are missing. */
function writeDayModeCells(g, sheetRow, w) {
    const colOr = (c, dflt) => (c >= 0 ? c : dflt) + 1;
    const lecCol = colOr(g.col.ovLec, 31), revCol = colOr(g.col.ovRev, 32);
    if (revCol === lecCol + 1) {
        g.sheet.getRange(sheetRow, lecCol, 1, 2).setValues([[w.ovLec, w.ovRev]]);
    }
    else {
        g.sheet.getRange(sheetRow, lecCol).setValue(w.ovLec);
        g.sheet.getRange(sheetRow, revCol).setValue(w.ovRev);
    }
    g.sheet.getRange(sheetRow, colOr(g.col.dayOff, 18)).setValue(w.dayOff);
}
/** Saves the Day Mode and answers with the fresh app state (today's target, pace, scores, forecast), like saveEndOfDay. */
function setDayMode(a1, a2, a3) {
    const p = dayModePayload(a1, a2, a3);
    useSubject_(p);
    assertClientAuthorized_(p);
    const mode = optionOf(p.mode, DAY_PLAN_MODES);
    if (mode === undefined)
        throw new Error('Invalid day mode: ' + str(p.mode).trim().toLowerCase().slice(0, 20));
    const targetISO = firstStr(str(p.targetISO), str(p.iso), getCurrentStudyDayISO_()).trim();
    if (!isValidCalendarIso_(targetISO))
        throw new Error('Invalid date: ' + targetISO);
    invalidateAppStateCache_();
    return withScriptLock(null, () => {
        const ss = getSubjectSpreadsheet_();
        const g = readDaily(ss);
        const hit = datedRows(g).find((x) => x.iso === targetISO);
        if (!hit)
            throw new Error(`No row for ${targetISO} in Daily Plan — add the date row first.`);
        const day = txt(cellAt(hit.row, g.col.day));
        const isWeekend = day !== '' ? dayTypeOf(day) !== 'wd' : !isWeekdayDow(isoDow_(targetISO));
        const w = dayModeWrites(p, mode, isWeekend);
        relockDay_(ss, g, hit, w);
        writeDayModeCells(g, hit.r + 1, w);
        SpreadsheetApp.flush();
        invalidateAppStateCache_();
        const lecHrs = typeof w.ovLec === 'number' ? w.ovLec : null, revHrs = typeof w.ovRev === 'number' ? w.ovRev : null;
        return { ...appStateFor(p, true), dayModeWrite: { ok: true, targetISO, mode, lecHrs, revHrs } };
    });
}

// ---- 22_save.ts ----
// AFM WC 27 · 22_save.ts · v13.4.7
// End-of-day save (also Rain Day and Undo). Guarded by: the PIN, a yesterday..today write window, per-row revision
// numbers (Undo never erases another device's newer save), a 10-ID mutation log (lost-ack retries) and a clock check.
function parseSave(p) {
    var _a;
    return {
        kind: saveKindOf(p), raw: p, targetISO: str(p.targetISO), stopLecRaw: str(p.stopLec), stopLec: str(p.stopLec).trim(),
        stopTime: str(p.stopTime).trim(), revTill: str(p.revisedTill).trim(), notes: str(p.notes),
        isDone: Boolean(p.isDone), isRain: Boolean(p.isRain), clientTs: Number((_a = p.clientTs) !== null && _a !== void 0 ? _a : 0), clientMutId: str(p.clientMutationId).trim()
    };
}
function saveKindOf(p) {
    if (Boolean(p.isUndo))
        return 'undo';
    return Boolean(p.isRain) ? 'rain' : 'log';
}
/** The Daily Plan row by targetISO, else by sheetRow (must be a dated row). */
function resolveSaveRow(g, s) {
    const rows = datedRows(g);
    if (s.targetISO !== '' && g.col.date >= 0) {
        const hit = rows.find((x) => x.iso === s.targetISO);
        if (!hit)
            throw new Error(`No row for ${s.targetISO} in Daily Plan — add the date row first.`);
        return hit;
    }
    const n = Number(s.raw.sheetRow);
    const hit = rows.find((x) => x.r + 1 === n);
    if (!hit)
        throw new Error('Could not locate valid target row in Daily Plan (out of bounds or missing date).');
    return hit;
}
/** v11.1.6: writes only to yesterday..today (historical edits need allowHistoricalEdit). */
function assertSaveWindow(iso, allowHistorical) {
    const today = getCurrentStudyDayISO_(), yest = addDaysISO_(today, -1);
    if (iso > today)
        throw new Error(`Future date write blocked: ${iso} is after study day ${today}.`);
    if (iso < yest && !allowHistorical)
        throw new Error(`Historical date write blocked: ${iso} is older than yesterday (${yest}).`);
}
// v12.6.5 (C6): cap the stored time at the server clock and allow 2 min of skew.
const SAVE_CLOCK_SKEW_MS_ = 2 * 60 * 1000;
function isStaleClientSave_(lastTsRaw, clientTs, serverNow) {
    const lastTs = Math.min(Number(lastTsRaw !== null && lastTsRaw !== void 0 ? lastTsRaw : 0), serverNow);
    if (!(lastTs > 0))
        return false;
    if (!isFinite(clientTs) || clientTs <= 0)
        return true;
    return clientTs < lastTs - SAVE_CLOCK_SKEW_MS_;
}
const stopCum = (l, time) => l.startHrs + Math.min(l.durHrs, toHours_(time));
/** Every row between the header and the target sheet row. */
const rowsBefore = (g, sheetRow) => g.vals.slice(g.hdr + 1, Math.max(g.hdr + 1, sheetRow - 1));
/** A stop earlier than the furthest earlier stop needs confirmBackwards. */
function assertNotBackwards(g, sheetRow, s, lecByCode) {
    const newLec = lecByCode[s.stopLecRaw];
    if (!newLec)
        return;
    let prevMax = 0, prevCode = '';
    for (const x of rowsBefore(g, sheetRow)) {
        const code = txt(cellAt(x, g.col.stopLec));
        const l = code !== '' ? lecByCode[code] : undefined;
        const cum = l ? stopCum(l, cellAt(x, g.col.stopTime)) : 0;
        if (cum > prevMax) {
            prevMax = cum;
            prevCode = code;
        }
    }
    if (prevMax > 0 && stopCum(newLec, s.raw.stopTime) < prevMax - 0.02) {
        throw new Error(`BACKWARDS_STOP: "${s.stopLecRaw}" is earlier than previous position "${prevCode}". Confirm to move backwards.`);
    }
}
/** v11.1.4 (F-09): stopTime H:MM[:SS] in range; stopLec / revisedTill must be known lecture codes. */
function assertSaveFields(s, lectures) {
    assertStopTime(s.stopTime);
    if (lectures.length === 0)
        return;
    const known = new Set(lectures.map((l) => l.code));
    if (s.stopLec !== '' && !known.has(s.stopLec))
        throw new Error('Unknown lecture code: ' + s.stopLec.slice(0, 40));
    if (s.revTill !== '' && !known.has(s.revTill))
        throw new Error('Unknown revision lecture code: ' + s.revTill.slice(0, 40));
}
function assertStopTime(t) {
    var _a;
    if (t === '')
        return;
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t);
    const ok = m !== null && Number(m[1]) <= 23 && Number(m[2]) <= 59 && Number((_a = m[3]) !== null && _a !== void 0 ? _a : 0) <= 59;
    if (!ok)
        throw new Error('Invalid stopTime format (expected H:MM or HH:MM:SS with 00-59 min/sec): ' + t.slice(0, 30));
}
/** The row as it stood before this save (so a post-rollover Undo never blanks a row). */
function priorSnapshotOf(g, ref) {
    const at = (c) => cellAt(ref.row, c);
    const t = at(g.col.stopTime);
    let stopTime = txt(t);
    if (t instanceof Date)
        stopTime = formatTimestampIST_(t).slice(11, 19);
    else if (typeof t === 'number' && isFinite(t) && t > 0) {
        const sec = Math.round(t * 86400);
        stopTime = [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60].map((x) => String(x).padStart(2, '0')).join(':');
    }
    return {
        targetISO: ref.iso, sheetRow: ref.r + 1, isRain: isY(at(g.col.dayOff)), isDone: txt(at(g.col.done)).toLowerCase() === 'yes',
        stopLec: txt(at(g.col.stopLec)), stopTime, revisedTill: txt(at(g.col.revTill)), notes: str(at(g.col.notes)), isUndo: true
    };
}
const SAVE_COLS = ['dayOff', 'stopLec', 'stopTime', 'revTill', 'done', 'notes'];
const rainNote = (n) => {
    if (n === '')
        return 'Rain';
    return /\brain\b/i.test(n) ? n : 'Rain · ' + n;
};
/** What to write, by kind. Missing fields are left as they are. */
function saveWrites(s, prior) {
    switch (s.kind) {
        case 'undo': return undoWrites(s);
        case 'rain': return { dayOff: 'Y', done: '', notes: sanitizeSheetText_(rainNote(s.notes.trim()), 500) };
        case 'log': return logWrites(s, prior);
    }
}
/** Undo puts back the snapshot it was given, every field. */
function undoWrites(s) {
    return {
        dayOff: s.isRain ? 'Y' : '', stopLec: sanitizeSheetText_(s.stopLec, 40),
        stopTime: s.stopLec !== '' ? sanitizeSheetText_(firstStr(s.stopTime, '00:00:00'), 16) : '',
        revTill: sanitizeSheetText_(s.revTill, 40), done: s.isDone ? 'Yes' : '', notes: sanitizeSheetText_(s.notes, 500)
    };
}
function logWrites(s, prior) {
    const w = { dayOff: prior.isRain && s.stopLec === '' ? 'Y' : '', done: s.isDone ? 'Yes' : '', notes: sanitizeSheetText_(s.notes, 500) };
    if (s.stopLec !== '') {
        w.stopLec = sanitizeSheetText_(s.stopLec, 40);
        if (s.stopTime !== '')
            w.stopTime = sanitizeSheetText_(s.stopTime, 16);
        else if (prior.stopLec !== '' && prior.stopLec !== s.stopLec)
            w.stopTime = '00:00:00'; // moved to a new lecture
    }
    if (s.revTill !== '')
        w.revTill = sanitizeSheetText_(s.revTill, 40);
    return w;
}
/** Writes a save's cells, one call per run of side-by-side columns. Only these cells are written. */
function writeSaveCells(g, row, writes) {
    const cells = SAVE_COLS.flatMap((key) => {
        const v = writes[key], col = g.col[key];
        return v !== undefined && col >= 0 ? [{ col, v }] : [];
    });
    for (const run of cellRuns(cells))
        g.sheet.getRange(row, run.col + 1, 1, run.values.length).setValues([run.values]);
}
/** Groups cells into runs of strictly consecutive columns. Any gap starts a new run, so a column that isn't being
 *  written (a formula, say) is never covered by a run. */
function cellRuns(cells) {
    const runs = [];
    for (const c of [...cells].sort((a, b) => a.col - b.col)) {
        const last = runs[runs.length - 1];
        if (last !== undefined && c.col === last.col + last.values.length)
            last.values.push(c.v);
        else
            runs.push({ col: c.col, values: [c.v] });
    }
    return runs;
}
/** Per-row bookkeeping in Script Properties: client time, row revision and the last 10 mutation IDs. */
function saveKeys(iso) {
    const key = (name) => subjectKey(name) + iso;
    return { ts: key('LAST_SAVE_TS_'), rev: key('LAST_SAVE_REV_'), mut: key('LAST_MUT_ID_'), mutList: key('LAST_MUT_IDS_') };
}
function committedMutIds(k) {
    let ids = [];
    try {
        const parsed = readJsonProp(k.mutList);
        if (Array.isArray(parsed))
            ids = parsed.map(String);
    }
    catch {
        ids = [];
    }
    const legacy = prop(k.mut).trim();
    return legacy !== '' && !ids.includes(legacy) ? [...ids, legacy] : ids;
}
function saveEndOfDay(payload) {
    if (!isObj(payload))
        throw new Error('Invalid payload.');
    useSubject_(payload);
    assertClientAuthorized_(payload);
    invalidateAppStateCache_();
    return withScriptLock(null, () => {
        const s = parseSave(payload);
        const ss = getSubjectSpreadsheet_();
        const g = readDaily(ss);
        const ref = resolveSaveRow(g, s);
        assertSaveWindow(ref.iso, Boolean(payload.allowHistoricalEdit));
        const k = saveKeys(ref.iso);
        const c = { s, iso: ref.iso, k, currentRev: prop(k.rev).trim() };
        const mutIds = committedMutIds(k);
        if (s.clientMutId !== '' && mutIds.includes(s.clientMutId))
            return alreadyCommittedReply(c);
        assertNoNewerSave(c);
        assertSaveInput(ss, g, ref, s);
        const prior = priorSnapshotOf(g, ref);
        const writes = saveWrites(s, prior);
        relockDay_(ss, g, ref, { dayOff: writes.dayOff, ovLec: cellAt(ref.row, g.col.ovLec), ovRev: cellAt(ref.row, g.col.ovRev) });
        writeSaveCells(g, ref.r + 1, writes);
        SpreadsheetApp.flush();
        const nextRev = recordSave(c, mutIds);
        invalidateAppStateCache_();
        return { ...appStateFor(payload, true), lastWriteMeta: { targetISO: ref.iso, rowRevision: nextRev, clientMutationId: s.clientMutId, priorSnapshot: prior } };
    });
}
/** Lost-ack retry: report, never re-write. currentRev only when this mutation is still the latest (Undo safety). */
function alreadyCommittedReply(c) {
    const isLatest = prop(c.k.mut).trim() === c.s.clientMutId;
    return {
        ...getAppState(c.s.raw),
        lastWriteMeta: { targetISO: c.iso, rowRevision: c.currentRev, isLatestRevision: isLatest, superseded: !isLatest, clientMutationId: c.s.clientMutId, deduplicated: true, alreadyCommitted: true }
    };
}
/** Undo needs the row revision it saw; other saves lose to a newer save from another device. */
function assertNoNewerSave(c) {
    const { s, iso, currentRev } = c;
    if (s.kind === 'undo' && currentRev !== '' && str(s.raw.expectedRowRevision).trim() !== currentRev) {
        throw new Error(`UNDO_CONFLICT: a newer save exists for ${formatIsoToShort_(iso)} from another device. Refresh first.`);
    }
    if (s.kind !== 'undo' && isStaleClientSave_(props().getProperty(c.k.ts), s.clientTs, Date.now())) {
        throw new Error(`Conflict: a newer save already exists for ${formatIsoToShort_(iso)} from another device. Please refresh first.`);
    }
}
/** Backwards-stop check (unless confirmed) and known lecture codes; the Lectures tab is read only when needed. */
function assertSaveInput(ss, g, ref, s) {
    const checkBackwards = s.kind === 'log' && !Boolean(s.raw.confirmBackwards) && s.stopLecRaw !== '';
    const checkCodes = s.kind !== 'rain' && (s.stopLec !== '' || s.revTill !== '');
    const lectures = checkBackwards || checkCodes ? readLectures_(ss) : [];
    if (checkBackwards)
        assertNotBackwards(g, ref.r + 1, s, indexBy(lectures, (l) => l.code));
    if (s.kind !== 'rain')
        assertSaveFields(s, lectures);
}
/** Bumps the row revision and remembers this mutation ID (the last 10). */
function recordSave(c, mutIds) {
    const { s, k } = c;
    const nextRev = String(Math.max(Date.now(), numOrDefault(c.currentRev, 0) + 1));
    if (s.clientTs > 0)
        props().setProperty(k.ts, String(Math.min(s.clientTs, Date.now())));
    props().setProperty(k.rev, nextRev);
    if (s.clientMutId !== '') {
        props().setProperty(k.mut, s.clientMutId);
        props().setProperty(k.mutList, JSON.stringify([...mutIds, s.clientMutId].slice(-10)));
    }
    return nextRev;
}

// ---- 23_state.ts ----
// AFM WC 27 · 23_state.ts · v13.4.7
// App state: read the workbook once, compute every view, cache for 3 min. Friends (no PIN) get a whitelisted copy.
function readHealthMeta_() {
    let handlers = [];
    try {
        handlers = ScriptApp.getProjectTriggers().map((t) => t.getHandlerFunction());
    }
    catch {
        handlers = []; // no trigger scope in this context
    }
    const raw = prop(subjectKey('LAST_ONEDIT_ERROR')).trim();
    let lastOnEditError = null;
    if (raw !== '') {
        try {
            lastOnEditError = JSON.parse(raw);
        }
        catch {
            lastOnEditError = { ts: '', message: raw };
        }
    }
    return {
        version: CONFIG.VERSION, lastOnEditError,
        autoCloseInstalled: handlers.some((f) => f === 'autoCloseDay' || f === 'autoCloseDay_'),
        weeklyBackupInstalled: handlers.some((f) => f === 'weeklyBackupCsv' || f === 'weeklyBackupCsv_'),
        lastBackupISO: prop(subjectKey('LAST_BACKUP_ISO')), lastAutoCloseTs: prop(subjectKey('LAST_AUTOCLOSE_TS'))
    };
}
/** Cached 6 h. An edit in the AFM sheet clears it (onEdit); FR's sheet can't, so building FR's app state re-reads its list. */
function readLectures_(ss, forAppState = false) {
    try {
        const cached = JSON.parse(firstStr(cache().get(subjectKey(CONFIG.CACHE_KEY_LECS)), 'null'));
        if (cached && cached.length > 0 && !(forAppState && SUBJECT_.id === 'FR'))
            return cached;
    }
    catch {
        // a broken cache entry is re-read below
    }
    const sheet = getSheet_(ss, SHEETS.LECTURES);
    const rows = Math.min(sheet.getLastRow(), CONFIG.MAX_LECTURE_ROWS), cols = Math.min(sheet.getLastColumn(), 14);
    const lectures = parseLectures_(rows > 0 && cols > 0 ? sheet.getRange(1, 1, rows, cols).getValues() : []);
    const json = JSON.stringify(lectures);
    if (json.length < 95000)
        cachePutSafe_(subjectKey(CONFIG.CACHE_KEY_LECS), json, 21600);
    return lectures;
}
function readSheetData_(ss, forceFresh = false) {
    const readAt = Date.now(), todayISO = getCurrentStudyDayISO_();
    let plan = { ...CONFIG.DEFAULT_PLAN };
    try {
        plan = readSummary(ss).plan;
        noteRates_(plan, todayISO);
    }
    catch (e) {
        recordOnEditError_(e, 'readSheetData Summary');
    }
    const lectures = readLectures_(ss, true);
    return {
        readAt, plan, lectures, dailyVals: readDaily(ss).vals, healthMeta: readHealthMeta_(),
        uiModes: readUiModes_(todayISO),
        // v12.8.14: pull-to-refresh also skips the Life Data cache, so a new office / home ping shows at once
        lifeData: readLifeDataFeed_(todayISO, forceFresh)
    };
}
function lastOnEditWarning(err) {
    if (!isObj(err) || !Boolean(err.message))
        return null;
    const src = str(err.source), ts = str(err.ts);
    return { code: 'onedit_error', message: `${src !== '' ? src + ' ' : ''}lock error${ts !== '' ? ` (${ts})` : ''}: ${str(err.message)}` };
}
function computeAppState_(raw, todayISO) {
    const { plan, lectures, lifeData: life } = raw;
    const { facts, guardrails, match, stats, quant, v1146 } = computePipeline(raw, todayISO);
    const lifeTab = safeLifeTab(facts, life, todayISO);
    const worm = safeWorm(facts, stats.goal, todayISO);
    const commuteAnalysis = safeCommute_(facts, life, todayISO);
    const { history: _fullHistory, analysis: _analysis, ...lifeData } = life; // full history + Analysis rows stay on the server
    const warn = lastOnEditWarning(raw.healthMeta.lastOnEditError);
    if (warn)
        facts.warnings.push(warn);
    const tv = todayView(facts, todayISO);
    return {
        ...(SUBJECT_.id === 'AFM' ? {} : { subject: SUBJECT_.id }), // no subject = AFM, so AFM's reply is unchanged
        version: CONFIG.VERSION, todayISO, readAt: raw.readAt, // when the Sheets were read: tells the page which of two replies is newer
        deadlineISO: firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO), revDeadlineISO: firstStr(plan.revDeadlineISO, CONFIG.REV_DEADLINE_ISO), planConfig: plan,
        config: { version: CONFIG.VERSION, revRatio: CONFIG.REV_RATIO, plan, defaultMainSyllabusHrs: SUBJECT_.defaultMainHrs },
        outOfPlanRange: facts.outOfPlanRange, warnings: facts.warnings, health: raw.healthMeta,
        todayLabel: tv.label, todayDayShort: tv.dayShort,
        todaySheetRow: facts.todayRowIdx, todayTargetMins: facts.todayTargetMins, todayWatchedMins: facts.todayWatchedMins,
        todayRevDoneMins: facts.todayRevDoneMins, todayRevTargetMins: facts.todayRevTargetMins,
        todayDone: tv.done, todayIsRain: tv.isRain, todayIsPlannedOff: tv.isPlannedOff,
        todayWeekendMode: tv.weekendMode, todayDayMode: tv.dayPlan.mode, todayOverride: { lecHrs: tv.dayPlan.lecHrs, revHrs: tv.dayPlan.revHrs },
        todayStopLec: tv.stopLec, todayStopTimeHrs: tv.stopTimeHrs,
        todayRevTill: tv.revTill, latestStopLec: facts.latestStopLec, latestStopTimeHrs: facts.latestStopTimeHrs,
        prevRevLectureHrs: r2(facts.prevRevLectureHrs), todayNotes: tv.notes,
        todayStartPos: tv.startPos,
        offDates: facts.offDates, testDates: facts.testDates, basePrevCumHrs: facts.basePrevCumHrs,
        overall: overallOf(facts, match), liveMatch: liveMatchOf(facts, match),
        studyStats: { ...stats, worm, perfTier: quant.forecastLabel }, quantStats: quant,
        coachCards: computeCoach_({ facts, stats, q: quant, life, g: guardrails, v: v1146 }), v1146,
        lifeData, life: lifeTab, commuteAnalysis, disciplineIndex: computeDisciplineIndex_(facts, todayISO), guardrails, uiModes: raw.uiModes,
        fixtures: facts.chapters, lectures
    };
}
/** The maths, in dependency order. */
function computePipeline(raw, todayISO) {
    const { plan, lifeData: life } = raw;
    const facts = buildDailyFacts_(raw.lectures, raw.dailyVals, todayISO, plan);
    applyOfficeFairTargets_(facts, life); // v12.8.11: Fair Target (DLS) stamped once; Plan Target untouched
    // v12.8.12: guardrails first (facts + Life Data only); tonight's cap then re-clamps today's Fair Target for every view
    const guardrails = computeGuardrails_(facts, life, todayISO);
    applyGuardrailCapToFair_(facts, life, guardrails.hardCapMin, todayISO);
    const match = computeMatch_(facts, todayISO);
    const stats = computeStats_(facts, match, todayISO, plan);
    const quant = computeQuantStats_(facts, stats, todayISO, plan);
    return { facts, guardrails, match, stats, quant, v1146: computeV1146Analytics_(facts, quant, life, todayISO) };
}
/** The Life tab never breaks the whole reply. */
function safeLifeTab(facts, life, todayISO) {
    try {
        return computeLife_(facts, life, todayISO);
    }
    catch (e) {
        return { error: errMsg(e) };
    }
}
function safeWorm(facts, goal, todayISO) {
    try {
        return computeWorm_(facts, goal, todayISO);
    }
    catch {
        return null;
    }
}
/** Today's row as the screens read it; with no row, a blank day at the last position. */
function todayView(facts, todayISO) {
    const t = facts.todayObj;
    if (!t) {
        return {
            label: formatIsoToShort_(todayISO), dayShort: '', done: false, isRain: false, isPlannedOff: false,
            weekendMode: null, dayPlan: dayPlanOf(false, null, null), stopLec: '', stopTimeHrs: 0, revTill: '', notes: '', startPos: facts.basePrevCumHrs
        };
    }
    return {
        label: t.label, dayShort: t.dayShort, done: t.done, isRain: t.isRainExplicit, isPlannedOff: t.isPlannedOff,
        weekendMode: t.weekendMode, dayPlan: t.dayPlan, stopLec: t.stopLec, stopTimeHrs: t.stopLec !== '' ? t.stopTimeHrs : 0, revTill: t.revTill, notes: t.notes, startPos: t.startPos
    };
}
function overallOf(facts, match) {
    return {
        mainSyllabusHrs: r2(facts.mainSyllabusHrs), watchedHrs: r2(facts.latestCumHrs), aheadHrs: r2(facts.latestAheadHrs),
        revisedTillCode: facts.latestRevTill, revisedLectureHrs: r2(facts.revisedLectureHrs), revDebtMins: facts.revDebtMins,
        wins: match.wins, played: match.liveChapterIdx,
        ...(facts.openHrs > 0 ? { openHrs: r2(facts.openHrs) } : {}) // watched before the plan began; absent = 0 (AFM)
    };
}
function liveMatchOf(facts, match) {
    const lm = match.liveMatch;
    return {
        id: lm.id, chapter: lm.chapter, opp: lm.opp, code: lm.code, target: lm.target, hrs: lm.hrs,
        runs: Math.max(0, Math.round((facts.latestCumHrs - lm.startHrs) * 6)), wickets: match.matchWickets, oversDec: match.matchOversDec,
        totalOversDec: lm.hrs, innings: match.matchInnings, fow: match.fow, weekBalls: match.weekBalls
    };
}
// ----- Friend view = WHITELIST: a new field stays private until it is added to one of these lists -----
// Never add: lifeData, todayNotes, guardrails, disciplineIndex, coachCards, or any sleep/wake/HR/HRV field.
const PUBLIC_STATE_FIELDS_ = [
    'subject', 'version', 'todayISO', 'deadlineISO', 'revDeadlineISO', 'planConfig', 'config', 'outOfPlanRange',
    'todayLabel', 'todayDayShort', 'todaySheetRow', 'todayTargetMins', 'todayWatchedMins',
    'todayRevDoneMins', 'todayRevTargetMins', 'todayDone', 'todayIsRain', 'todayIsPlannedOff', 'todayWeekendMode',
    'todayStopLec', 'todayStopTimeHrs', 'todayRevTill', 'latestStopLec', 'latestStopTimeHrs',
    'prevRevLectureHrs', 'todayStartPos', 'offDates', 'testDates',
    'basePrevCumHrs', 'overall', 'liveMatch', 'studyStats', 'quantStats', 'uiModes', 'fixtures', 'lectures'
];
const PUBLIC_V1146_FIELDS_ = [
    'sortino', 'meanRatioPct', 'ewmaAcwr', 'acuteHrs', 'chronicHrs', 'mtbfDays', 'crashCount',
    'studyDayCount', 'revWipWaitDays', 'revDebtHrs', 'avgDailyRevHrs', 'revDroughtDays', 'zeroRevDays',
    'lecSpi', 'revSpi', 'wkdayMedPct', 'wkdayHits', 'wkdayN', 'sunMedPct', 'sunHits', 'sunN',
    'backlogLedger', 'backlogTrend14', 'acwrSeries14', 'dowBars', 'forecast14d', 'fcEndSqBacklog', 'fcEndPrBacklog'
];
const PUBLIC_HEALTH_FIELDS_ = ['version', 'autoCloseInstalled', 'weeklyBackupInstalled', 'lastBackupISO', 'lastAutoCloseTs'];
const PUBLIC_WARNING_FIELDS_ = ['code', 'iso', 'message'];
function pickFields_(src, fields) {
    const out = {};
    if (isObj(src))
        for (const k of fields)
            if (hasOwn(src, k))
                out[k] = src[k];
    return out;
}
const records = (v) => (Array.isArray(v) ? v.filter(isObj) : []);
function sanitizePublicAppState_(state) {
    const src = JSON.parse(JSON.stringify(state));
    // Private v1146 fields stay as empty placeholders so friend UI code that reads them never crashes
    const v1146 = {
        ...pickFields_(src.v1146, PUBLIC_V1146_FIELDS_), crashRiskPct: null, wakeMin: null, wakeLabel: '', wakeIsYesterday: null,
        lastWakeISO: '', wakeLate: null, wakeLateAfterLabel: '', sleepDebt7dHrs: null, sleepNightsLogged: null
    };
    for (const x of [...records(v1146.backlogLedger), ...records(v1146.backlogTrend14)])
        delete x.fairTarget;
    const warnings = records(src.warnings).filter((w) => str(w.code) !== 'onedit_error').map((w) => pickFields_(w, PUBLIC_WARNING_FIELDS_));
    return {
        ...pickFields_(src, PUBLIC_STATE_FIELDS_), v1146, warnings,
        health: { ...pickFields_(src.health, PUBLIC_HEALTH_FIELDS_), lastOnEditError: '' },
        lifeData: null, life: null, commuteAnalysis: null, guardrails: null, disciplineIndex: null, todayNotes: '', coachCards: [], readOnly: true
    };
}
function cachedAppState(key, studyISO) {
    try {
        const parsed = JSON.parse(firstStr(cache().get(key), 'null'));
        return (parsed === null || parsed === void 0 ? void 0 : parsed.todayISO) === studyISO ? parsed : null;
    }
    catch {
        return null;
    }
}
/** gen = the stamp from before the Sheets were read. If it changed, something was saved meanwhile and this result may miss it. */
function storeQuickCopy(key, json, gen) {
    if (json.length > 95000 || appStateGen() !== gen)
        return;
    if (!cachePutSafe_(key, json, APP_STATE_CACHE_TTL_SEC_))
        return;
    if (appStateGen() !== gen)
        cache().remove(key); // saved in the moment between the check and the put
}
/** The app state for the caller: full with the PIN (forceFresh skips both caches), else the friend view. */
function getAppState(authArg) {
    return appStateFor(authArg, false);
}
/** afterSave: never answer a save from the quick copy, which a load running at the same time may just have written. */
function appStateFor(authArg, afterSave) {
    useSubject_(authArg);
    const studyISO = getCurrentStudyDayISO_();
    const reqKey = extractApiKey_(authArg);
    const isAuthed = reqKey !== '' && verifyApiKey_(reqKey);
    if (isAuthed)
        REQUEST_AUTHED_ = true;
    const view = (s) => (isAuthed ? s : sanitizePublicAppState_(s));
    const forceFresh = isAuthed && isObj(authArg) && Boolean(authArg.forceFresh);
    const key = appStateCacheKey(studyISO);
    const hit = forceFresh || afterSave ? null : cachedAppState(key, studyISO);
    if (hit)
        return view(hit);
    const gen = appStateGen();
    const state = computeAppState_(readSheetData_(getSubjectSpreadsheet_(), forceFresh), studyISO);
    storeQuickCopy(key, JSON.stringify(state), gen);
    return view(state);
}

// ---- 24_web.ts ----
// AFM WC 27 · 24_web.ts · v13.4.7
// Web entry points (page, widget JSON, RPC) and the installed triggers / editor-only audits.
const ALLOWED_INCLUDES_ = ['Styles', 'AppScript'];
function include(filename) {
    const name = str(filename).trim();
    if (!ALLOWED_INCLUDES_.includes(name))
        throw new Error('Forbidden include target.');
    return HtmlService.createHtmlOutputFromFile(name).getContent();
}
/** ?api=1: the small JSON the iOS widget reads. Health numbers and the coach line only with the PIN. */
function widgetPayload(state, isAuthed) {
    const s = state; // the friend view keeps every field read here; private ones are read only when authed
    const { liveMatch: lm, studyStats: st, v1146: v } = s;
    const trend = v.backlogTrend14;
    return {
        version: CONFIG.VERSION, todayISO: s.todayISO, generatedAt: new Date().toISOString(),
        todayLabel: s.todayLabel, todayDayShort: s.todayDayShort, todayIsRain: s.todayIsRain, todayIsPlannedOff: s.todayIsPlannedOff,
        todayWatchedMins: s.todayWatchedMins, todayRevDoneMins: s.todayRevDoneMins, todayTargetMins: s.todayTargetMins, todayRevTargetMins: s.todayRevTargetMins,
        score: `${lm.runs}-${lm.wickets}`, oppCode: firstStr(lm.code, 'OPP'), targetRuns: lm.target,
        perfScore: st.perfScore, daysBehind: st.daysBehind, cutoffProbPct: s.quantStats.monteCarlo.probByDeadlinePct,
        deadlineLabel: 'GOAL', // v12.8.6: the odds are for the whole goal
        weekLecHrs: st.thisWeekLecHrs, weekLecTarget: numOrDefault(st.thisWeekLecTargetHrs, 32),
        oldestUnrevCode: st.oldestUnrevCode, oldestUnrevDays: st.oldestUnrevDays,
        lecLeftHrs: Math.round(st.goal.lecLeftHrs), revLeftHrs: Math.round(st.goal.revLeftHrs), warningCount: s.warnings.length,
        ...widgetHealth(s, isAuthed),
        weekDays: trend.slice(-7).map((r) => ({
            day: r.dayShort.slice(0, 3), iso: r.iso, actualH: r1(r.totalActual), targetH: r1(r.totalTarget),
            pct: r.totalTarget > 0 ? Math.round((r.totalActual / r.totalTarget) * 100) : 0, isOff: r.isOff, isToday: r.iso === s.todayISO
        })),
        crashRiskPct: isAuthed ? v.crashRiskPct : null, sleepDebt7dHrs: isAuthed ? v.sleepDebt7dHrs : null,
        coachTop: isAuthed ? coachTopOf(s.coachCards[0]) : null, // friends never get coach cards
        revDroughtDays: v.revDroughtDays, wakeLabel: isAuthed ? v.wakeLabel : '',
        ...widgetBacklog(trend[trend.length - 1])
    };
}
/** Last night's sleep, screen time, HRV and resting HR: owner only. */
function widgetHealth(s, isAuthed) {
    var _a, _b, _c, _d;
    if (!isAuthed)
        return { sleepMin: null, screenTimeMin: null, hrvMs: null, rhrBpm: null };
    const today = s.lifeData.today;
    return {
        sleepMin: isNum(today === null || today === void 0 ? void 0 : today.sleepMin) ? Math.round(today.sleepMin) : null,
        screenTimeMin: isNum(today === null || today === void 0 ? void 0 : today.screenTimeMin) ? Math.round(today.screenTimeMin) : null,
        hrvMs: (_b = (_a = s.lifeData.yesterdayHrv) === null || _a === void 0 ? void 0 : _a.value) !== null && _b !== void 0 ? _b : null, rhrBpm: (_d = (_c = s.lifeData.latestHr) === null || _c === void 0 ? void 0 : _c.value) !== null && _d !== void 0 ? _d : null
    };
}
const WIDGET_LEVEL = { CRITICAL: 'alert', HIGH: 'warn', WATCH: 'info' };
function coachTopOf(top) {
    return top ? { level: WIDGET_LEVEL[top.severity], title: firstStr(top.number, top.tag), msg: firstStr(top.copy, top.tapeLine) } : null;
}
/** Today's backlog and the share of it that is revision. */
function widgetBacklog(last) {
    if (!last)
        return { backlogTotalHrs: null, backlogRevSharePct: 0 };
    const bkTot = r1(last.totalBacklog), bkRev = r1(last.revBacklog);
    return { backlogTotalHrs: bkTot, backlogRevSharePct: bkTot > 0 ? clamp(Math.round((bkRev / bkTot) * 100), 0, 100) : 0 };
}
function doGet(e) {
    const q = e === null || e === void 0 ? void 0 : e.parameter;
    if ((q === null || q === void 0 ? void 0 : q.api) === '1') {
        const reqKey = firstStr(q.k, q.key).trim();
        const isAuthed = reqKey !== '' && verifyApiKey_(reqKey);
        const state = getAppState({ apiKey: isAuthed ? reqKey : '', subject: str(q.subject) });
        return ContentService.createTextOutput(JSON.stringify(widgetPayload(state, isAuthed))).setMimeType(ContentService.MimeType.JSON);
    }
    return HtmlService.createTemplateFromFile('Index')
        .evaluate()
        .setTitle('AFM WC 27')
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
const RPC_ = {
    getAppState, saveEndOfDay, saveUiModes, setDayMode
};
/** Errors anyone may read. The page needs the last one to send a friend back to AFM. */
const PUBLIC_ERRORS_ = ['Read-only mode: owner PIN required.', 'Too many failed PIN attempts', 'FR sheet not connected yet'];
/** POST {fn, args}: the allowlisted RPCs. Errors are masked as 'Request failed.' unless the caller holds the PIN. */
function doPost(e) {
    const reply = (body) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
    try {
        REQUEST_AUTHED_ = false;
        const { handler, args } = rpcCall(rpcBody(e));
        return reply({ ok: true, data: handler(...args) });
    }
    catch (err) {
        console.error(err);
        const msg = errMsg(err);
        const shown = REQUEST_AUTHED_ || PUBLIC_ERRORS_.some((start) => msg.startsWith(start));
        return reply({ ok: false, error: shown ? msg : 'Request failed.' });
    }
}
function rpcBody(e) {
    var _a;
    const body = (_a = e === null || e === void 0 ? void 0 : e.postData) === null || _a === void 0 ? void 0 : _a.contents;
    if (typeof body !== 'string' || body.trim() === '')
        throw new Error('Missing POST body.');
    return JSON.parse(body);
}
function rpcCall(parsed) {
    const fn = isObj(parsed) && typeof parsed.fn === 'string' ? parsed.fn.trim() : '';
    const args = isObj(parsed) && Array.isArray(parsed.args) ? parsed.args : [];
    const handler = hasOwn(RPC_, fn) ? RPC_[fn] : undefined;
    if (!handler)
        throw new Error('Forbidden RPC function: ' + firstStr(fn, '(empty)'));
    return { handler, args };
}
// ----- Installed triggers (trailing underscore: not callable from google.script.run) -----
/** Run fn under the script lock if it frees up within 10s; otherwise record why and skip. */
function tryScriptLock(onBusy, fn) {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
        onBusy();
        return;
    }
    try {
        fn();
    }
    finally {
        lock.releaseLock();
    }
}
/** A stale day mode (set on an earlier study day) is pruned at the rollover. */
function pruneStaleDayMode(todayISO) {
    const parsed = readJsonProp(subjectKey('UI_MODES_JSON'));
    if (parsed === null)
        return;
    const clean = normalizeUiModes_(parsed, todayISO);
    if (isObj(parsed) && Boolean(parsed.dayMode) && !clean.dayMode)
        props().setProperty(subjectKey('UI_MODES_JSON'), JSON.stringify({ ...clean, rev: clean.rev + 1 }));
}
/** Yesterday is closed as Done only if a lecture or revision was logged (and it was not an off day). */
function autoMarkYesterdayDone(ss, endedISO) {
    var _a, _b;
    const g = readDaily(ss);
    const { col } = g;
    if (col.date < 0 || col.done < 0)
        return;
    const hit = datedRows(g).find((x) => x.iso === endedISO);
    if (!hit)
        return;
    const lecH = (_a = cellAt(hit.row, col.lecHrs)) !== null && _a !== void 0 ? _a : 0, revH = (_b = cellAt(hit.row, col.revHrs)) !== null && _b !== void 0 ? _b : 0;
    if (isSheetErrorVal_(lecH) || isSheetErrorVal_(revH)) {
        recordOnEditError_(new Error(`Sheet formula error on ${endedISO} blocked autoCloseDay Done check.`), '1 AM run');
        return;
    }
    if (!loggedButOpen(hit.row, col, num(lecH) <= 0 && num(revH) <= 0))
        return;
    g.sheet.getRange(hit.r + 1, col.done + 1).setValue('Yes');
    SpreadsheetApp.flush();
}
/** Not an off day (Y, or no lecture and no revision target), something logged, and not yet marked Done. */
function loggedButOpen(row, col, noTarget) {
    const isOff = isY(cellAt(row, col.dayOff)) || noTarget;
    const hasLog = txt(cellAt(row, col.stopLec)) !== '' || txt(cellAt(row, col.revTill)) !== '';
    return !isOff && hasLog && txt(cellAt(row, col.done)) === '';
}
/** 1:00 AM IST, for each subject: lock past targets, stamp the run, prune a stale day mode, auto-close yesterday. */
function autoCloseDay_() {
    runForSubjects_('1 AM run', closeSubjectDay);
}
function closeSubjectDay() {
    invalidateAppStateCache_();
    const ss = getSubjectSpreadsheet_();
    const todayISO = getCurrentStudyDayISO_();
    try {
        lockPastPlanTargets_(ss, todayISO, { caller: 'autoCloseDay' });
        props().deleteProperty(subjectKey('LAST_ONEDIT_ERROR'));
    }
    catch (err) {
        recordOnEditError_(err, '1 AM run');
    }
    try {
        props().setProperty(subjectKey('LAST_AUTOCLOSE_TS'), new Date().toISOString());
    }
    catch {
        // only a health note: a failed write must not stop the prune and the Done check below
    }
    try {
        tryScriptLock(() => { recordOnEditError_(new Error('autoCloseDay modes lock timeout — stale dayMode prune skipped.'), '1 AM modes prune'); }, () => { pruneStaleDayMode(todayISO); });
    }
    catch (e) {
        recordOnEditError_(e, '1 AM modes prune');
    }
    // v11.1.4: exactly yesterday's study day, even if the trigger fires late
    tryScriptLock(() => { recordOnEditError_(new Error('autoCloseDay Done lock timeout — please verify yesterday Done? status.'), '1 AM run'); }, () => { autoMarkYesterdayDone(ss, addDaysISO_(todayISO, -1)); });
    invalidateAppStateCache_(); // again: a load that ran meanwhile may have cached yesterday as not done
}
const csvCell = (s) => {
    return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Monday 2 AM: each subject's Daily Plan as CSV into Drive. */
function weeklyBackupCsv_() {
    return runForSubjects_('weekly backup', backupSubjectCsv);
}
function backupSubjectCsv() {
    const daily = getSheet_(getSubjectSpreadsheet_(), SHEETS.DAILY);
    const csv = daily.getDataRange().getDisplayValues().map((row) => row.map(csvCell).join(',')).join('\n');
    const todayISO = getCurrentStudyDayISO_();
    const folders = DriveApp.getFoldersByName(CONFIG.BACKUP_FOLDER);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(CONFIG.BACKUP_FOLDER);
    folder.createFile(SUBJECT_.id + '_Daily_Plan_' + todayISO + '.csv', csv, MimeType.CSV);
    props().setProperty(subjectKey('LAST_BACKUP_ISO'), todayISO);
    return { ok: true, backupISO: todayISO };
}
/** Editor only: (re)install the two time triggers. */
function setupTriggers_() {
    const ours = ['autoCloseDay', 'weeklyBackupCsv', 'autoCloseDay_', 'weeklyBackupCsv_'];
    for (const t of ScriptApp.getProjectTriggers())
        if (ours.includes(t.getHandlerFunction()))
            ScriptApp.deleteTrigger(t);
    ScriptApp.newTrigger('autoCloseDay_').timeBased().atHour(1).everyDays(1).inTimezone(CONFIG.TZ).create();
    ScriptApp.newTrigger('weeklyBackupCsv_').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(2).inTimezone(CONFIG.TZ).create();
}
/** Editor only, read-only: every tab and row for sheet errors. */
function auditErrorSweep_() {
    const errRe = /^#(VALUE!|REF!|N\/A|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)/i;
    const hits = [];
    for (const sh of getSubjectSpreadsheet_().getSheets()) {
        sh.getDataRange().getDisplayValues().forEach((row, r) => {
            row.forEach((cell, c) => {
                const s = cell.trim();
                if (errRe.test(s))
                    hits.push(`${sh.getName()}!R${r + 1}C${c + 1}=${s}`);
            });
        });
    }
    Logger.log(`Error sweep hits: ${hits.length}${hits.length > 0 ? ' -> ' + hits.join(', ') : ' (CLEAN)'}`);
    if (hits.length > 0)
        throw new Error('Error sweep FAILED: ' + hits.slice(0, 20).join(', '));
    return { ok: true, hits: 0 };
}
/** Editor only, read-only: Daily Plan invariants (I1 one row per date, no gaps; I3/I4 types; I5 D + E + AC = F). */
function auditInvariants_() {
    const sh = getSheet_(getSubjectSpreadsheet_(), SHEETS.DAILY);
    const n = Math.max(0, sh.getLastRow() - 4);
    const vals = n > 0 ? sh.getRange(5, 1, n, Math.min(sh.getLastColumn(), 33)).getValues() : [];
    const seen = new Set();
    const issues = [];
    let prevIso = '';
    for (const [i, row] of vals.entries()) {
        const d = row[0];
        if (!(d instanceof Date)) {
            issues.push(`I4 row ${i + 5} not Date`);
            continue;
        }
        const iso = formatDateISO_(d);
        if (seen.has(iso))
            issues.push('I1 dup date ' + iso);
        if (prevIso !== '' && diffDaysISO_(prevIso, iso) !== 1)
            issues.push(`I1 gap ${prevIso}->${iso}`);
        seen.add(iso);
        prevIso = iso;
        const sumErr = sumIssue(row, i + 5);
        if (sumErr !== null)
            issues.push(sumErr);
    }
    Logger.log(`Invariant issues: ${issues.length}${issues.length > 0 ? ' -> ' + issues.join('; ') : ' (CLEAN)'}`);
    return { ok: issues.length === 0, issues };
}
/** I3 types and I5 D + E + AC = F for one row. */
function sumIssue(row, rowNo) {
    const [dH, eH, fH, ac] = [row[3], row[4], row[5], row[28]];
    if (isSheetErrorVal_(ac) || typeof dH !== 'number' || typeof eH !== 'number' || typeof fH !== 'number')
        return `I3 err/non-num row ${rowNo}`;
    return Math.abs(dH + eH + num(ac) - fH) > 0.001 ? `I5 sum mismatch row ${rowNo}` : null;
}
function runLiveAudits() {
    assertOwnerOnly_();
    runForSubjects_('audit', () => {
        auditErrorSweep_();
        auditInvariants_();
    });
}

// ---- 25_commute.ts ----
// AFM WC 27 · 25_commute.ts · v13.4.7
// v13.1.1 Commute tab (owner only): study vs commute by day type, every day benchmarked on Mon 7 Dec.
// Study = the app's own logged lectures + revision (the same numbers as Form and Stats). Commute, steps and health come
// from the Life Data 'Analysis' tab; the legs come from the Daily Raw pings. A missing number is null, never 0.
/** Header name first; the column letter from the spec when the header is missing (A, D, E, G, W, AB, AD, AE, AO). */
const ANALYSIS_COLS_ = {
    date: ['date', 0], lib: ['library_min', 3], off: ['office_min', 4], commute: ['commute_min', 6], route: ['route_type', 22],
    steps: ['steps', 27], rhr: ['resting_hr_bpm', 29], hrv: ['hrv_sdnn_ms', 30], circuit: ['circuit_status', 40]
};
function parseAnalysisDays_(values, todayISO) {
    const hdr = headerOf(values);
    const at = (k) => {
        const [name, letterIdx] = ANALYSIS_COLS_[k];
        return hdr.includes(name) ? hdr.indexOf(name) : letterIdx;
    };
    const out = [];
    for (const row of values.slice(1)) {
        const date = normalizeFeedDateIso_(cellOf(row, at('date')));
        if (date === '' || date < COMMUTE_.FROM_ISO || date > todayISO)
            continue;
        const n = (k) => toFiniteNumOrNull_(cellOf(row, at(k)));
        out.push({
            date, libraryMin: n('lib'), officeMin: n('off'), commuteMin: n('commute'), routeType: txt(cellOf(row, at('route'))),
            steps: n('steps'), restingHrBpm: n('rhr'), hrvSdnnMs: n('hrv'), circuitStatus: toCircuitStatus_(cellOf(row, at('circuit')))
        });
    }
    return out;
}
/** The Analysis tab is optional; a read error is kept, never thrown (the Life tab must still load). */
function readAnalysis_(lifeSs, todayISO) {
    try {
        const sh = lifeSs.getSheetByName('Analysis');
        return { days: sh && sh.getLastRow() >= 2 ? parseAnalysisDays_(gridOf(sh, 1500, 41), todayISO) : [], error: '' };
    }
    catch (e) {
        return { days: [], error: errMsg(e) };
    }
}
/** Minutes between two 'HH:mm' pings, only when both exist and the gap is 0..12h (a leg over 3h makes a detour day).
 *  overnight: the evening leg may end after midnight (home before 5 AM), e.g. 18:00 -> 00:30 = 6h 30m. */
function legMin_(from, to, overnight = false) {
    const a = lifeClockMin_(from), b0 = lifeClockMin_(to);
    if (a === null || b0 === null)
        return null;
    const b = overnight && b0 < a && b0 < COMMUTE_.OVERNIGHT_HOME_MAX_MIN ? b0 + 1440 : b0;
    return b - a >= 0 && b - a <= COMMUTE_.LEG_MAX_MIN ? b - a : null;
}
/** Leg 1 = home -> first stop, leg 2 = library -> office, leg 3 = office -> home. */
function legsOf(h, hasLib, hasOff) {
    if (!h)
        return { leg1Min: null, leg2Min: null, leg3Min: null };
    return {
        leg1Min: legMin_(h.homeDep, hasLib ? h.libArr : h.offArr),
        leg2Min: hasLib && hasOff ? legMin_(h.libDep, h.offArr) : null,
        leg3Min: hasOff ? legMin_(h.offDep, h.homeArr, true) : null
    };
}
const positive = (v) => isNum(v) && v > 0;
const oneDecimalOrNull = (v) => (isNum(v) ? r1(v) : null);
/** Left home that day: a home ping, an Analysis commute or route, or commute-level steps. */
function travelled(a, h, steps) {
    var _a;
    const pinged = h !== undefined && (h.homeDep !== '' || h.homeArr !== '');
    return pinged || positive(a === null || a === void 0 ? void 0 : a.commuteMin) || ((_a = a === null || a === void 0 ? void 0 : a.routeType) !== null && _a !== void 0 ? _a : '') !== '' || (steps !== null && steps !== void 0 ? steps : 0) >= COMMUTE_.TRAVEL_STEPS;
}
function commuteTypeOf(p, studyMin) {
    const { hasLib, hasOff, left } = p;
    if (hasOff)
        return hasLib ? 'lib_office' : 'office_only';
    if (hasLib)
        return 'library_only';
    if (left)
        return 'unknown';
    return studyMin === null ? null : 'home'; // no ping, no travel, no study logged: not a study day
}
/** The day's Notes as one plain line, at most 80 characters. */
function noteOf(notes) {
    const one = notes.replace(/\s+/g, ' ').trim();
    return one.length > COMMUTE_.NOTE_MAX ? one.slice(0, COMMUTE_.NOTE_MAX - 1).trimEnd() + '…' : one;
}
/** The day's study minutes as Form counts them; null when the day was never logged. */
function studyMinOf(d) {
    if (!d.logged || d.dataTrust === 'unlogged' || d.dataTrust === 'error')
        return null;
    return Math.round(dayTotCreditHrs_(d) * 60);
}
/** Home = no commute; unknown = commute not known; else the Analysis commute, or the legs when all of them exist. */
function commuteMinOf(type, a, legs) {
    var _a;
    if (type === 'home')
        return 0;
    if (notACommute(type, legs))
        return null;
    if (positive(a === null || a === void 0 ? void 0 : a.commuteMin))
        return Math.round((_a = a === null || a === void 0 ? void 0 : a.commuteMin) !== null && _a !== void 0 ? _a : 0);
    const need = type === 'lib_office' ? [legs.leg1Min, legs.leg2Min, legs.leg3Min] : [legs.leg1Min, legs.leg3Min];
    return need.every(isNum) ? sum(need.filter(isNum)) : null;
}
/** Any one leg over 3h (cricket, a hangout): the raw pings stay as they are, the day just isn't a commute sample. */
const isDetourOf = (legs) => [legs.leg1Min, legs.leg2Min, legs.leg3Min].some((m) => m !== null && m > COMMUTE_.DETOUR_LEG_MIN);
/** The legs a route needs for a full both-way total: morning, (Lib -> Office,) evening with home_arrival_time. */
function routeLegs(type, legs) {
    if (type === 'lib_office')
        return [legs.leg1Min, legs.leg2Min, legs.leg3Min];
    return type === 'office_only' ? [legs.leg1Min, legs.leg3Min] : [];
}
/** A route day with a leg missing (home arrival not in yet, a missed ping): its total is only part of the trip. */
const isPartialOf = (type, legs) => !isDetourOf(legs) && routeLegs(type, legs).some((m) => m === null);
/** Unknown (pings missed), a detour or a partial day: there is no full commute total to count. */
const notACommute = (type, legs) => type === 'unknown' || isDetourOf(legs) || isPartialOf(type, legs);
const ratioOf = (study, commute) => study !== null && commute !== null && commute > 0 ? r2(study / commute) : null;
const yieldOf = (study, commute) => study !== null && commute !== null && study + commute > 0 ? r1((study / (study + commute)) * 100) : null;
/** At the library / office when the Analysis minutes say so or the arrival ping exists. */
function presenceOf(a, h) {
    const at = (mins, ping) => positive(mins) || (ping !== null && ping !== void 0 ? ping : '') !== '';
    return { hasLib: at(a === null || a === void 0 ? void 0 : a.libraryMin, h === null || h === void 0 ? void 0 : h.libArr), hasOff: at(a === null || a === void 0 ? void 0 : a.officeMin, h === null || h === void 0 ? void 0 : h.offArr), left: travelled(a, h, stepsOf(a, h)) };
}
const stepsOf = (a, h) => { var _a, _b; return (_b = (_a = a === null || a === void 0 ? void 0 : a.steps) !== null && _a !== void 0 ? _a : h === null || h === void 0 ? void 0 : h.steps) !== null && _b !== void 0 ? _b : null; };
/** Analysis values first, the Daily Raw / WC27 Feed values when the Analysis cell is blank. */
function healthOf(a, h) {
    var _a, _b, _c;
    return { rhr: roundOrNull((_a = a === null || a === void 0 ? void 0 : a.restingHrBpm) !== null && _a !== void 0 ? _a : h === null || h === void 0 ? void 0 : h.restingHrBpm), hrv: oneDecimalOrNull((_b = a === null || a === void 0 ? void 0 : a.hrvSdnnMs) !== null && _b !== void 0 ? _b : h === null || h === void 0 ? void 0 : h.hrvSdnnMs), circuitStatus: (_c = a === null || a === void 0 ? void 0 : a.circuitStatus) !== null && _c !== void 0 ? _c : '' };
}
/** One day before the benchmark is known (minSavedVsBenchmark is filled in afterwards). */
function commuteDayOf({ d, a, h }) {
    const p = presenceOf(a, h);
    const studyMin = studyMinOf(d);
    const type = commuteTypeOf(p, studyMin);
    if (type === null)
        return null;
    const legs = type === 'unknown' ? legsOf(undefined, false, false) : legsOf(h, p.hasLib, p.hasOff);
    const commuteMin = commuteMinOf(type, a, legs);
    return {
        date: d.iso, dayType: type, studyMin, commuteMin, ratio: ratioOf(studyMin, commuteMin), netYieldPct: yieldOf(studyMin, commuteMin),
        minSavedVsBenchmark: null, hitFloor: studyMin === null ? null : studyMin >= COMMUTE_.FLOOR_MIN, ...healthOf(a, h), ...legs,
        isFastTrain: legs.leg3Min !== null && legs.leg3Min > 0 && legs.leg3Min <= COMMUTE_.FAST_TRAIN_MAX_MIN,
        stretchMin: null, studyVsRouteMin: null, isDetour: isDetourOf(legs), isPartial: isPartialOf(type, legs), note: noteOf(d.notes)
    };
}
const medOrNull = (xs) => {
    const m = medianOf(xs.filter(isNum));
    return m === null ? null : Math.round(m);
};
const avgOrNull = (xs) => {
    const ok = xs.filter(isNum);
    return ok.length > 0 ? r1(sum(ok) / ok.length) : null;
};
/** Fastest commute over complete, non-detour days only: every leg logged (home_arrival_time included) and no leg over
 *  3h, so a day still in progress, a missed ping or a detour never sets the best. */
function bestCommuteOf(days) {
    const done = days.filter((d) => !d.isDetour && !d.isPartial && d.leg1Min !== null && d.leg3Min !== null && positive(d.commuteMin)).map((d) => { var _a; return (_a = d.commuteMin) !== null && _a !== void 0 ? _a : 0; });
    return done.length > 0 ? Math.min(...done) : null;
}
function groupOf(days) {
    const paired = days.filter((d) => d.studyMin !== null && d.commuteMin !== null);
    const pStudy = sum(paired.map((d) => { var _a; return (_a = d.studyMin) !== null && _a !== void 0 ? _a : 0; })), pCommute = sum(paired.map((d) => { var _a; return (_a = d.commuteMin) !== null && _a !== void 0 ? _a : 0; }));
    const studied = days.filter((d) => d.hitFloor !== null);
    return {
        days: days.length, avgStudyMin: avgOrNull(days.map((d) => d.studyMin)), avgCommuteMin: avgOrNull(days.map((d) => d.commuteMin)),
        studyToCommuteRatio: pCommute > 0 ? r2(pStudy / pCommute) : null, netYieldPct: yieldOf(paired.length > 0 ? pStudy : null, pCommute),
        avgMinSavedVsBenchmark: avgOrNull(days.map((d) => d.minSavedVsBenchmark)),
        floorHitPct: studied.length > 0 ? r1((studied.filter((d) => d.hitFloor === true).length / studied.length) * 100) : null,
        fastTrainDays: days.filter((d) => d.isFastTrain).length,
        avgRhr: avgOrNull(days.map((d) => d.rhr)), avgHrv: avgOrNull(days.map((d) => d.hrv)),
        medStudyMin: medOrNull(days.map((d) => d.studyMin)), medCommuteMin: medOrNull(days.map((d) => d.commuteMin)),
        bestCommuteMin: bestCommuteOf(days)
    };
}
/** Closed days from 30 Nov (today only once it is closed), days off left out. */
function commuteDays(facts, life, todayISO) {
    var _a, _b;
    const aBy = indexBy((_a = life.analysis) !== null && _a !== void 0 ? _a : [], (a) => a.date);
    const hBy = indexBy(((_b = life.history) !== null && _b !== void 0 ? _b : []).filter((h) => h.date !== ''), (h) => h.date);
    return facts.dailyRows
        .filter((d) => d.iso >= COMMUTE_.FROM_ISO && !d.isDayOff && (d.iso < todayISO || (d.iso === todayISO && d.done)))
        .flatMap((d) => {
        const day = commuteDayOf({ d, a: aBy[d.iso], h: hBy[d.iso] });
        return day ? [day] : [];
    });
}
function benchmarkOf(b) {
    if (!b)
        return { date: COMMUTE_.BENCHMARK_ISO, studyMin: null, commuteMin: null, ratio: null, netYieldPct: null };
    return { date: b.date, studyMin: b.studyMin, commuteMin: b.commuteMin, ratio: b.ratio, netYieldPct: b.netYieldPct };
}
const minusOrNull = (a, b) => (a !== null && b !== null ? a - b : null);
/** Each Office-Only / Lib + Office day against its own route's median travel and study (other day types stay null). */
function stampRouteDeltas(days, groups) {
    for (const d of days) {
        if (d.isDetour || d.isPartial || (d.dayType !== 'lib_office' && d.dayType !== 'office_only'))
            continue;
        const g = groups[d.dayType];
        d.stretchMin = minusOrNull(d.commuteMin, g.medCommuteMin);
        d.studyVsRouteMin = minusOrNull(d.studyMin, g.medStudyMin);
    }
}
/** Stretched days (travel 15m+ over their own route median) and their median study change vs that route's median. */
function stretchOf(days) {
    const hit = days.filter((d) => d.stretchMin !== null && d.stretchMin >= COMMUTE_.STRETCH_MIN);
    return {
        thresholdMin: COMMUTE_.STRETCH_MIN, minDays: COMMUTE_.STRETCH_SHOW_DAYS, days: hit.length,
        medStudyDeltaMin: medOrNull(hit.map((d) => d.studyVsRouteMin))
    };
}
function computeCommute_(facts, life, todayISO) {
    if (!life.configured)
        return null;
    const days = commuteDays(facts, life, todayISO);
    const benchmark = benchmarkOf(days.find((d) => d.date === COMMUTE_.BENCHMARK_ISO));
    const bc = benchmark.commuteMin;
    for (const d of days)
        d.minSavedVsBenchmark = bc !== null && d.commuteMin !== null ? bc - d.commuteMin : null;
    const ofType = (t) => days.filter((d) => d.dayType === t);
    const counted = (t) => ofType(t).filter((d) => !d.isDetour && !d.isPartial); // out of medians, best, verdict
    const byDayType = { lib_office: groupOf(counted('lib_office')), office_only: groupOf(counted('office_only')), home: groupOf(counted('home')) };
    stampRouteDeltas(days, byDayType);
    return {
        fromISO: COMMUTE_.FROM_ISO, floorMin: COMMUTE_.FLOOR_MIN, benchmark, byDayType,
        unknownDays: ofType('unknown').length, libraryOnlyDays: ofType('library_only').length, stretch: stretchOf(days),
        recentDays: days.filter((d) => d.dayType !== 'home').slice(-COMMUTE_.RECENT_DAYS)
    };
}
/** The Commute tab never breaks the whole reply. */
function safeCommute_(facts, life, todayISO) {
    try {
        return computeCommute_(facts, life, todayISO);
    }
    catch (e) {
        return { error: errMsg(e) };
    }
}

return { doGet, doPost, onEdit, include, getAppState, saveEndOfDay, saveUiModes, setDayMode, runLiveAudits, autoCloseDay_, weeklyBackupCsv_, setupTriggers_, lockPastPlanTargets_, repairLockedTargets_, auditInvariants_, auditErrorSweep_, extractApiKey_ };
})();

// ---- entry points: the only global functions ----
function doGet(...a) { return APP_.doGet(...a); }
function doPost(...a) { return APP_.doPost(...a); }
function onEdit(...a) { return APP_.onEdit(...a); }
function include(...a) { return APP_.include(...a); }
function getAppState(...a) { return APP_.getAppState(...a); }
function saveEndOfDay(...a) { return APP_.saveEndOfDay(...a); }
function saveUiModes(...a) { return APP_.saveUiModes(...a); }
function setDayMode(...a) { return APP_.setDayMode(...a); }
function runLiveAudits(...a) { return APP_.runLiveAudits(...a); }
function autoCloseDay_(...a) { return APP_.autoCloseDay_(...a); }
function weeklyBackupCsv_(...a) { return APP_.weeklyBackupCsv_(...a); }
function setupTriggers_(...a) { return APP_.setupTriggers_(...a); }
function lockPastPlanTargets_(...a) { return APP_.lockPastPlanTargets_(...a); }
function repairLockedTargets_(...a) { return APP_.repairLockedTargets_(...a); }
function auditInvariants_(...a) { return APP_.auditInvariants_(...a); }
function auditErrorSweep_(...a) { return APP_.auditErrorSweep_(...a); }
function extractApiKey_(...a) { return APP_.extractApiKey_(...a); }
