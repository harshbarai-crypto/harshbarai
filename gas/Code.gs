// GENERATED from src/server/*.ts by `npm run build`. Do not edit here: edit the .ts files.
// ---- 00_config.ts ----
"use strict";
// AFM World Cup Tracker: the Apps Script server. Settings and the shapes every other file shares.
const OPPONENTS = [
    { id: 1, chapterKey: 'Portfolio', chapter: 'Portfolio Mgmt', opp: 'New Zealand', code: 'NZL', color: '#111827', lastLec: 'Amend_PM', specialist: false, tier: 'A' },
    { id: 2, chapterKey: 'Mutual Funds', chapter: 'Mutual Funds + VaR', opp: 'Sri Lanka', code: 'SL', color: '#1d4ed8', lastLec: 'Amend_MF', specialist: false, tier: 'B' },
    { id: 3, chapterKey: 'Valuation', chapter: 'Valuation of Securities', opp: 'South Africa', code: 'RSA', color: '#15803d', lastLec: 'Amend_VoS', specialist: false, tier: 'A' },
    { id: 4, chapterKey: 'Business', chapter: 'Business Valuation', opp: 'Zimbabwe', code: 'ZIM', color: '#b91c1c', lastLec: 'Amend_BV', specialist: false, tier: 'B' },
    { id: 5, chapterKey: 'Mergers', chapter: 'Mergers & Restructuring', opp: 'Pakistan', code: 'PAK', color: '#166534', lastLec: 'Amend_Mergers', specialist: false, tier: 'A' },
    { id: 6, chapterKey: 'Capital', chapter: 'Adv Capital Budgeting', opp: 'West Indies', code: 'WI', color: '#7f1d1d', lastLec: 'Amend_ACB', specialist: false, tier: 'B' },
    { id: 7, chapterKey: 'Forex', chapter: 'Forex Exposure & Risk', opp: 'Australia', code: 'AUS', color: '#ca8a04', lastLec: 'Amend_Forex', specialist: true, tier: 'A' },
    { id: 8, chapterKey: 'IFM', chapter: 'Intl Financial Mgmt', opp: 'Bangladesh', code: 'BAN', color: '#047857', lastLec: 'Amend_IFM', specialist: false, tier: 'B' },
    { id: 9, chapterKey: 'Derivatives', chapter: 'Derivatives Analysis', opp: 'England', code: 'ENG', color: '#dc2626', lastLec: 'Amend_Deriv', specialist: true, tier: 'A' },
    { id: 10, chapterKey: 'Interest Rate', chapter: 'Interest Rate Risk Mgmt', opp: 'Afghanistan', code: 'AFG', color: '#1e40af', lastLec: 'Amend_IRRM', specialist: false, tier: 'B' },
    { id: 11, chapterKey: 'Theory', chapter: 'Theory + AI Qs (Bonus)', opp: 'Ireland', code: 'IRE', color: '#15803d', lastLec: 'AI Qs Part 3', specialist: false, tier: 'C' }
];
const PHASE_WEIGHTS = {
    R1_LECTURES: { label: 'R1 · Lectures + 3:1 Rev', lec: 35, sched: 25, rev: 20, nmt: 20, practice: 0 },
    R2_PRACTICE: { label: 'R2 · Full Practice + LDR', lec: 0, sched: 20, rev: 35, nmt: 15, practice: 30 },
    R3_MOCKS: { label: 'R3 · Timed Mocks + Errors', lec: 0, sched: 15, rev: 25, nmt: 15, practice: 45 },
    R4_SPRINT: { label: 'R4 · 1.5-Day Revision Lock', lec: 0, sched: 10, rev: 50, nmt: 10, practice: 30 }
};
const SHEETS = { SUMMARY: 'Summary', DAILY: 'Daily Plan', LECTURES: 'Lectures', LOCK_BACKUP: 'Lock backup' };
const MAIN_SYLLABUS_END_LEC = 'Amend_IRRM';
const CONFIG = {
    VERSION: '12.8.22',
    SUBJECT_ID: 'AFM',
    ACTIVE_PHASE: 'R1_LECTURES',
    DEADLINE_ISO: '2026-12-31', // lectures finish line (Summary "Hard deadline" wins)
    REV_DEADLINE_ISO: '2027-01-05', // 3:1 revision finish line (Summary "Revision deadline" wins)
    DEFAULT_TOTAL_VIDEO_HRS: 259.46,
    DEFAULT_MAIN_SYLLABUS_HRS: 246.07,
    TZ: 'Asia/Kolkata',
    ROLLOVER_HOUR_IST: 1,
    REV_RATIO: 3,
    REV_MINS_PER_3HRS: 60,
    SURGE_CAP_HRS: 2.0,
    HIT_THRESHOLD_PCT: 90,
    COLLAPSE_THRESHOLD_PCT: 50,
    WEIGHTS: { lec: 35, sched: 25, rev: 20, nmt: 20 },
    MAX_DAILY_ROWS: 300,
    CACHE_KEY_LECS: 'afm_lecs_v5',
    BACKUP_FOLDER: 'AFM_WC27_Backups',
    DEFAULT_PLAN: {
        wdLec: 4.0, satLec: 6.25, sunLec: 5.0, wdRev: 1.0, satRev: 2.75, sunRev: 3.0,
        newHoursFromISO: '2026-11-30', deadlineISO: '2026-12-31', revDeadlineISO: '2027-01-05'
    }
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

// ---- 01_util.ts ----
"use strict";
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
function numOr(v, fallback) {
    return isNum(v) ? v : fallback;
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
    const p = iso.split('-').map(Number);
    return [p[0] ?? NaN, p[1] ?? NaN, p[2] ?? NaN];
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
    if (!ISO_RE.test(iso))
        return iso;
    const d = isoUtc(iso);
    return `${DAY_NAMES[d.getUTCDay()] ?? ''} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''}`;
}
/** '7 Dec' */
function formatIsoToDayMon_(iso) {
    if (!ISO_RE.test(iso))
        return iso;
    const [, m, d] = isoParts(iso);
    return `${d} ${MONTHS[m - 1] ?? ''}`;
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
    if (val instanceof Date) {
        const [y, m, d] = isoParts(Utilities.formatDate(val, CONFIG.TZ, 'yyyy-MM-dd'));
        const [hh, mm, ss] = Utilities.formatDate(val, CONFIG.TZ, 'HH:mm:ss').split(':').map(Number);
        const dCnt = y >= 1899 && y <= 1900 ? Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000) : 0;
        const extraDays = dCnt > 0 && dCnt <= 31 ? dCnt : 0;
        return extraDays * 24 + (hh ?? 0) + (mm ?? 0) / 60 + (ss ?? 0) / 3600;
    }
    if (typeof val === 'number')
        return isFinite(val) && val >= 0 ? val : 0;
    const str = txt(val);
    if (/^\d{1,3}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(str)) {
        const [h = 0, mi = 0, s] = str.split(':').map(Number);
        if (mi <= 59 && (s === undefined || s < 60))
            return h + mi / 60 + (s ?? 0) / 3600;
    }
    return /^\d+(?:\.\d+)?$/.test(str) ? Number(str) : 0;
}
function medianOf(nums) {
    const a = nums.filter(isNum).sort((x, y) => x - y);
    if (a.length === 0)
        return null;
    const mid = Math.floor(a.length / 2);
    return a.length % 2 === 1 ? (a[mid] ?? 0) : ((a[mid - 1] ?? 0) + (a[mid] ?? 0)) / 2;
}
function meanOf(nums) {
    const a = nums.filter(isNum);
    return a.length > 0 ? sum(a) / a.length : null;
}
function indexBy(items, key) {
    const out = {};
    for (const it of items)
        out[key(it)] = it;
    return out;
}
/** First non-empty string (the old `a || b || ''`). */
const firstStr = (...xs) => xs.find((x) => typeof x === 'string' && x !== '') ?? '';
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
"use strict";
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
    props().setProperty('LAST_ONEDIT_ERROR', JSON.stringify({ ts: formatTimestampIST_(), source, message }));
}
// ---- App state cache (3 min, so new phone pings show quickly) ----
const APP_STATE_CACHE_TTL_SEC_ = 180;
const appStateCacheKey = (studyISO) => 'AFM_APPSTATE_' + CONFIG.VERSION + '_' + studyISO;
function invalidateAppStateCache_() {
    const now = Date.now();
    cache().remove(appStateCacheKey(getCurrentStudyDayISO_(now)));
    cache().remove(appStateCacheKey(getCurrentStudyDayISO_(now - 86400000)));
}
// ---- PIN (API_KEY). Unset = open mode (read-only for everyone). 10 wrong PINs lock out for 15 min. ----
const AUTH_FAILS_KEY = 'AUTH_FAILS';
let REQUEST_AUTHED_ = false;
const apiKey = () => prop('API_KEY').trim();
const isApiKeyEnabled_ = () => apiKey() !== '';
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
/** The AFM workbook: Script Property AFM_SPREADSHEET_ID (no silent fallback when set), else the bound sheet. */
function getAfmSpreadsheet_() {
    const id = prop('AFM_SPREADSHEET_ID').trim();
    if (id !== '') {
        try {
            return SpreadsheetApp.openById(id);
        }
        catch (e) {
            throw new Error(`Configured AFM_SPREADSHEET_ID "${id}" failed to open (refusing active-sheet fallback): ${errMsg(e)}`);
        }
    }
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (!active)
        throw new Error('AFM spreadsheet unavailable: set AFM_SPREADSHEET_ID in Script Properties.');
    return active;
}
/** Exact tab name first, then the first tab whose name contains it. */
function getSheet_(ss, name) {
    const low = name.toLowerCase();
    const sh = ss.getSheetByName(name) ?? ss.getSheets().find((s) => s.getName().toLowerCase().includes(low));
    if (!sh)
        throw new Error('Sheet tab not found: ' + name);
    return sh;
}

// ---- 03_sheets.ts ----
"use strict";
// Reading the workbook: header lookup, the Daily Plan grid, the Summary plan and the Lectures list.
/** First row (of the top 15) holding a cell equal to header, else row 0. */
function findHeaderRow_(values, header) {
    const target = header.toLowerCase();
    const r = values.slice(0, 15).findIndex((row) => row.some((c) => txt(c).toLowerCase() === target));
    return Math.max(0, r);
}
function buildColMap_(headerRow) {
    const map = {};
    (headerRow ?? []).forEach((h, idx) => {
        const key = txt(h).toLowerCase();
        if (key !== '')
            map[key] = idx;
    });
    return map;
}
/** Per candidate: exact header, else the first header containing it. */
function findCol_(cols, candidates) {
    for (const cand of candidates) {
        const exact = cols[cand];
        if (exact !== undefined)
            return exact;
        const key = Object.keys(cols).find((k) => k.includes(cand));
        if (key !== undefined)
            return cols[key] ?? -1;
    }
    return -1;
}
const DAILY_COLS = {
    date: ['date'], day: ['day'], lecHrs: ['lecture hrs'], revHrs: ['revision hrs'], done: ['done?'], notes: ['notes'],
    stopLec: ['stopped at: lecture'], stopTime: ['stopped at: time'], ahead: ['ahead'], planPos: ['plan position'],
    watch: ['what to watch'], startPos: ['start pos'], dayOff: ['day off'], revTill: ['revised till'], testHrs: ['test hrs'],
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
    const out = [];
    for (let r = g.hdr + 1; r < g.vals.length; r++) {
        const row = g.vals[r] ?? [];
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
            const iso = val instanceof Date ? formatDateISO_(val) : typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim()) ? val.trim().slice(0, 10) : null;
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
        const cumStart = numCell(cellAt(row, c.cum)) ?? runningHrs;
        const concepts = txt(cellAt(row, c.concepts));
        const label = shortLabel(firstStr(concepts, txt(row[c.topic])));
        const item = { code, topic: concepts !== '' ? '' : label, concepts: concepts !== '' ? label : '', startHrs: r3(cumStart), durHrs: r3(durHrs), endHrs: r3(cumStart + durHrs) };
        lectures.push(item);
        runningHrs = item.endHrs;
    }
    return lectures;
}

// ---- 04_locks.ts ----
"use strict";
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
 * Locks Daily Plan W (lecture hrs) and X (revision hrs) for every unlocked day before cutoffISO
 * (B10 <= day < cutoff) at the rates in force before the edit, then moves Summary!B10 forward (never back).
 */
function lockPastPlanTargets_(ss, cutoffISO, editCtx) {
    invalidateAppStateCache_();
    return withScriptLock('Busy locking past targets — please retry.', () => {
        const g = readDaily(ss);
        const sum = readSummary(ss);
        const { lockLec, lockRev } = g.col;
        if (g.vals.length < 5 || g.width < 24 || g.col.date < 0 || g.col.day < 0 || lockLec < 0 || lockRev < 0)
            return { lockedRows: 0 };
        const preRates = { ...sum.plan };
        const key = RATE_KEYS[(editCtx?.editedRow ?? 0) - 4];
        if (key !== undefined && typeof editCtx?.oldValue === 'number')
            preRates[key] = editCtx.oldValue;
        const oldB10 = sum.plan.newHoursFromISO;
        const advance = oldB10 === '' || cutoffISO > oldB10;
        const newB10 = advance ? cutoffISO : oldB10;
        const fnName = editCtx === undefined ? 'lockPastPlanTargets_' : firstStr(str(editCtx.caller), 'onEdit');
        const ts = formatTimestampIST_();
        const updates = [];
        const backup = [];
        for (const { r, iso, row } of datedRows(g)) {
            if (iso >= cutoffISO)
                break;
            if (oldB10 !== '' && iso < oldB10)
                continue;
            const base = rateFor(preRates, dayTypeOf(txt(row[g.col.day])));
            const off = isY(cellAt(row, g.col.dayOff));
            const w = off ? 0 : numCell(cellAt(row, g.col.ovLec)) ?? base.lec;
            const x = off ? 0 : numCell(cellAt(row, g.col.ovRev)) ?? base.rev;
            const oldW = blankAsEmpty(row[lockLec]);
            const oldX = blankAsEmpty(row[lockRev]);
            if (oldW === w && oldX === x)
                continue;
            updates.push({ row: r + 1, w, x });
            backup.push([ts, fnName, iso, oldW, oldX, oldB10, w, x, newB10]);
        }
        if (backup.length === 0 && advance)
            backup.push([ts, fnName, cutoffISO, '', '', oldB10, '', '', newB10]);
        appendLockBackupRows_(ss, backup);
        for (const u of updates) {
            if (lockRev === lockLec + 1) {
                g.sheet.getRange(u.row, lockLec + 1, 1, 2).setValues([[u.w, u.x]]);
            }
            else {
                g.sheet.getRange(u.row, lockLec + 1).setValue(u.w);
                g.sheet.getRange(u.row, lockRev + 1).setValue(u.x);
            }
        }
        if (advance) {
            const [y, m, d] = isoParts(cutoffISO);
            sum.sheet.getRange(10, 2).setValue(new Date(y, m - 1, d));
        }
        SpreadsheetApp.flush();
        return { lockedRows: updates.length, cutoffISO };
    });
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
        const ss = getAfmSpreadsheet_();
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
        }
        const result = { dryRun: isDry, issues: issues.map(({ iso, row, field, current, expected }) => ({ iso, row, field, current, expected })) };
        Logger.log(JSON.stringify(result));
        return result;
    };
    return isDry ? scan() : withScriptLock('Busy repairing locked targets — please retry.', scan);
}
/** Simple trigger: drop caches; a Summary!B4:B9 rate edit first locks past days at the old rate. */
function onEdit(e) {
    try {
        if (!e?.range)
            return;
        const sh = e.range.getSheet();
        invalidateAppStateCache_();
        const name = sh.getName().toLowerCase();
        if (name.includes(SHEETS.LECTURES.toLowerCase())) {
            cache().remove(CONFIG.CACHE_KEY_LECS);
            return;
        }
        if (!name.includes(SHEETS.SUMMARY.toLowerCase()))
            return;
        const r = e.range.getRow(), c = e.range.getColumn(), nRows = e.range.getNumRows(), nCols = e.range.getNumColumns();
        if (!(c <= 2 && c + nCols - 1 >= 2 && r <= 9 && r + nRows - 1 >= 4))
            return;
        const old = e.oldValue;
        if ((nRows > 1 || nCols > 1) && (old === undefined || old === '')) {
            recordOnEditError_(new Error('Multi-cell paste on Summary!B4:B9 skipped past-day lock — edit one cell at a time so prior targets are preserved.'));
            return;
        }
        const oldValue = old !== undefined && old !== '' && !isNaN(Number(old)) ? Number(old) : null;
        lockPastPlanTargets_(sh.getParent(), getCurrentStudyDayISO_(), { editedRow: r, oldValue, caller: 'onEdit' });
        props().deleteProperty('LAST_ONEDIT_ERROR');
    }
    catch (err) {
        recordOnEditError_(err);
    }
}

// ---- 10_facts.ts ----
"use strict";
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
    const err = new Set();
    for (const [k, field, label] of SHEET_ERROR_FIELDS) {
        const raw = at(k);
        if (!isSheetErrorVal_(raw))
            continue;
        err.add(k);
        warnings.push({ code: 'sheet_error', iso, field, value: String(raw), message: `Sheet formula error in ${label} on ${formatIsoToShort_(iso)}: ${String(raw)}` });
    }
    const ok = (k) => !err.has(k);
    const dayShort = txt(at('day'));
    const dayType = dayTypeOf(dayShort);
    const lecTargetHrs = ok('lecHrs') ? num(at('lecHrs')) : 0;
    const revTargetHrs = ok('revHrs') ? num(at('revHrs')) : 0;
    const dayOffY = isY(at('dayOff'));
    const isDayOff = dayOffY || (ok('lecHrs') && ok('revHrs') && lecTargetHrs <= 0 && revTargetHrs <= 0);
    const wfh = optNumCell(at('ovLec')) === 5 && optNumCell(at('ovRev')) === 0;
    const notes = txt(at('notes'));
    const isRainExplicit = isDayOff && /\brain\b/i.test(notes);
    const ahead = ok('ahead') ? at('ahead') : null;
    return {
        dayShort, dayType, lecTargetHrs, revTargetHrs, dayOffY, isDayOff, notes, isRainExplicit,
        hasRowErr: err.size > 0, lecErr: !ok('lecHrs'),
        weekendMode: dayType === 'wd' ? null : dayOffY ? 'off' : wfh ? 'wfh' : 'normal',
        done: txt(at('done')).toLowerCase() === 'yes',
        stopLec: ok('stopLec') ? txt(at('stopLec')) : '',
        stopTimeHrs: ok('stopTime') ? toHours_(at('stopTime')) : 0,
        revTill: ok('revTill') ? txt(at('revTill')) : '',
        isSick: /\b(sick|fever|ill|unwell)\b/i.test(notes),
        planPos: ok('planPos') ? num(at('planPos')) : null,
        whatToWatch: txt(at('watch')),
        startPos: ok('startPos') ? num(at('startPos')) : 0,
        aheadHrs: typeof ahead === 'number' && !isNaN(ahead) ? ahead : null,
        testHrs: ok('testHrs') ? num(at('testHrs')) : 0
    };
}
function buildChapters(lecByCode) {
    let prevEnd = 0;
    return OPPONENTS.map((o) => {
        const endHrs = lecByCode[o.lastLec]?.endHrs ?? prevEnd + 15;
        const hrs = Math.max(0.5, endHrs - prevEnd);
        const ch = { ...o, startHrs: prevEnd, endHrs, hrs: r1(hrs), target: Math.round(hrs * 6) };
        prevEnd = endHrs;
        return ch;
    });
}
function buildDailyFacts_(lectures, dailyVals, todayISO, plan) {
    const deadlineISO = firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO);
    const warnings = [];
    const lecByCode = indexBy(lectures, (l) => l.code);
    const totalVideoHrs = numOrDefault(Math.max(0, ...lectures.map((l) => l.endHrs)), CONFIG.DEFAULT_TOTAL_VIDEO_HRS);
    const mainSyllabusHrs = lecByCode[MAIN_SYLLABUS_END_LEC]?.endHrs ?? CONFIG.DEFAULT_MAIN_SYLLABUS_HRS;
    const layout = dailyLayout(dailyVals);
    let todayRowIdx = -1, prevCumHrs = 0, latestCumHrs = 0, latestPlanPosAsOfYest = 0;
    let latestRevTill = '', prevRevTill = '', prevRevLecHrsRunning = 0, hasSeenRevTill = false;
    let latestStopLec = '', latestStopTimeHrs = 0, daysElapsed = 0, daysOffRemaining = 0, plannedRevHrs = 0;
    const offDates = [], testDates = [], pendingGap = [], dailyRows = [];
    for (const { r, iso, row } of datedRows(layout)) {
        const c = parseDayCells(row, layout.col, iso, warnings);
        const isPastOrToday = iso <= todayISO;
        if (dailyRows.length === 0 && c.startPos > 0) {
            prevCumHrs = c.startPos;
            latestCumHrs = Math.max(latestCumHrs, c.startPos);
        }
        plannedRevHrs += c.revTargetHrs;
        const stopL = lecByCode[c.stopLec];
        const revL = lecByCode[c.revTill];
        if (c.stopLec !== '' && !stopL && isPastOrToday) {
            warnings.push({ code: 'unknown_code', iso, field: 'stopLec', value: c.stopLec, message: `Unknown lecture code "${c.stopLec}" on ${formatIsoToShort_(iso)}` });
        }
        if (c.revTill !== '' && !revL && isPastOrToday) {
            warnings.push({ code: 'unknown_code', iso, field: 'revTill', value: c.revTill, message: `Unknown revision code "${c.revTill}" on ${formatIsoToShort_(iso)}` });
        }
        const validStop = stopL !== undefined && isPastOrToday;
        let cumAtDay = prevCumHrs;
        if (validStop) {
            const stopAt = Math.min(stopL.durHrs, c.stopTimeHrs);
            cumAtDay = stopL.startHrs + stopAt;
            if (cumAtDay >= latestCumHrs) {
                latestCumHrs = cumAtDay;
                latestStopLec = c.stopLec;
                latestStopTimeHrs = stopAt;
            }
        }
        if (revL && isPastOrToday)
            latestRevTill = c.revTill;
        if (c.planPos !== null && (iso < todayISO || (iso === todayISO && c.done)))
            latestPlanPosAsOfYest = c.planPos;
        const watchedHrs = validStop ? Math.max(0, cumAtDay - prevCumHrs) : 0;
        // First-ever "Revised till" is the opening baseline (0h that day); later ones add (lecture hrs / 3).
        const revLecEndDay = revL ? Math.min(mainSyllabusHrs, revL.endHrs) : prevRevLecHrsRunning;
        let revDoneHrs = 0;
        if (revL && isPastOrToday) {
            if (hasSeenRevTill)
                revDoneHrs = Math.max(0, (revLecEndDay - prevRevLecHrsRunning) / CONFIG.REV_RATIO);
            else
                prevRevLecHrsRunning = revLecEndDay;
            hasSeenRevTill = true;
        }
        let creditedWatchedHrs = watchedHrs, scoreWatchedHrs = watchedHrs;
        let dataTrust = 'real';
        const isPastStudyDay = iso < todayISO && !c.isDayOff && c.testHrs <= 0 && c.lecTargetHrs > 0;
        const isGap = isPastStudyDay && stopL === undefined && revDoneHrs <= 0.01;
        if (isGap) {
            // Unlogged: the next logged stop's hours get shared across the gap
            dataTrust = 'unlogged';
            warnings.push({ code: 'unlogged_day', iso, message: 'Unlogged past study day on ' + formatIsoToShort_(iso) });
        }
        else if (validStop && pendingGap.length > 0) {
            const share = watchedHrs / (pendingGap.length + 1);
            for (const g of pendingGap) {
                g.creditedWatchedHrs = share;
                g.scoreWatchedHrs = Math.min(share, g.lecTargetHrs * 0.45);
                g.pct = g.lecTargetHrs > 0 ? Math.round((g.scoreWatchedHrs / g.lecTargetHrs) * 100) : 100;
            }
            creditedWatchedHrs = share;
            scoreWatchedHrs = Math.min(share, c.lecTargetHrs > 0 ? c.lecTargetHrs : share);
            dataTrust = 'estimated';
            pendingGap.length = 0;
        }
        if (iso < todayISO) {
            daysElapsed++;
            if (stopL)
                prevCumHrs = Math.max(prevCumHrs, cumAtDay);
            if (revL) {
                prevRevTill = c.revTill;
                prevRevLecHrsRunning = Math.max(prevRevLecHrsRunning, revLecEndDay);
            }
        }
        else if (iso === todayISO) {
            todayRowIdx = r + 1;
        }
        else if (iso <= deadlineISO && c.dayOffY) {
            daysOffRemaining++;
        }
        if (c.dayOffY)
            offDates.push(iso);
        if (c.testHrs > 0)
            testDates.push(iso);
        if (c.hasRowErr)
            dataTrust = 'error';
        const day = {
            sheetRow: r + 1, iso, label: formatShortDate_(row[layout.col.date]), dayShort: c.dayShort, dayType: c.dayType,
            lecTargetHrs: c.lecTargetHrs, revTargetHrs: c.revTargetHrs, isDayOff: c.isDayOff, isRainExplicit: c.isRainExplicit,
            isPlannedOff: c.isDayOff && !c.isRainExplicit, isSick: c.isSick,
            logged: stopL !== undefined || c.isDayOff || c.testHrs > 0 || (revDoneHrs > 0.01 && (iso < todayISO || c.done)),
            dataTrust, done: c.done, stopLec: c.stopLec, stopTimeHrs: c.stopTimeHrs, watchedHrs, creditedWatchedHrs, scoreWatchedHrs,
            revDoneHrs, hasRevProgress: revDoneHrs > 0.01, isRevOnlyWin: watchedHrs <= 0.01 && revDoneHrs > 0.01,
            pct: c.lecErr ? null : c.lecTargetHrs > 0 ? Math.round((scoreWatchedHrs / c.lecTargetHrs) * 100) : 100,
            cumHrs: cumAtDay, planPos: c.planPos, whatToWatch: c.whatToWatch, startPos: c.startPos, aheadHrs: c.aheadHrs,
            testHrs: c.testHrs, revTill: c.revTill, notes: c.notes, weekendMode: c.weekendMode
        };
        if (isGap)
            pendingGap.push(day);
        dailyRows.push(day);
    }
    const exactToday = dailyRows.find((d) => d.iso === todayISO);
    const outOfPlanRange = !exactToday && dailyRows.length > 0;
    if (outOfPlanRange) {
        warnings.push({ code: 'out_of_plan_range', iso: todayISO, message: `Today (${formatIsoToShort_(todayISO)}) is outside Daily Plan rows` });
    }
    const todayObj = exactToday ?? dailyRows[Math.min(dailyRows.length - 1, Math.max(0, daysElapsed))] ?? null;
    const defWdLec = numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec);
    const defWdRev = numOrDefault(plan.wdRev, CONFIG.DEFAULT_PLAN.wdRev);
    const syllabusHrsOf = (code) => Math.min(mainSyllabusHrs, lecByCode[code]?.endHrs ?? 0);
    const revisedLectureHrs = syllabusHrsOf(latestRevTill);
    const prevRevLectureHrs = syllabusHrsOf(prevRevTill);
    const todayRevLecHrs = todayObj && lecByCode[todayObj.revTill] ? syllabusHrsOf(todayObj.revTill) : prevRevLectureHrs;
    const unrevisedLecHrs = Math.max(0, Math.min(mainSyllabusHrs, latestCumHrs) - revisedLectureHrs);
    return {
        lectures, lecByCode, totalVideoHrs, mainSyllabusHrs, chapters: buildChapters(lecByCode), dailyRows, warnings, outOfPlanRange,
        todayObj, todayRowIdx: exactToday ? todayRowIdx : -1, basePrevCumHrs: prevCumHrs, latestCumHrs,
        latestAheadHrs: latestPlanPosAsOfYest > 0 ? latestCumHrs - latestPlanPosAsOfYest : 0,
        latestRevTill, prevRevLectureHrs, latestStopLec, latestStopTimeHrs, daysElapsed, daysOffRemaining, offDates, testDates,
        plannedRevHrs,
        todayWatchedMins: todayObj ? Math.round(todayObj.watchedHrs * 60) : 0,
        todayTargetMins: Math.round((todayObj ? todayObj.lecTargetHrs : defWdLec) * 60),
        todayRevTargetMins: Math.round((todayObj ? todayObj.revTargetHrs : defWdRev) * 60),
        todayRevDoneMins: todayObj ? Math.round(todayObj.revDoneHrs * 60) : Math.max(0, Math.round((todayRevLecHrs - prevRevLectureHrs) * (60 / CONFIG.REV_RATIO))),
        revisedLectureHrs,
        revDebtMins: Math.round((unrevisedLecHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS),
        revDoneHrs: ((revisedLectureHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS) / 60
    };
}

// ---- 11_fair.ts ----
"use strict";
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
function dayTotPct_(d) {
    const t = dayTotTgtHrs_(d);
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
    const officeRef = offDep ?? offArr;
    const viaOffice = offDep !== null ? offDep + OFFICE_DLS_.NORMAL_COMMUTE_MIN : null;
    if (libArr !== null && officeRef !== null && libArr > officeRef)
        return viaOffice;
    return homeArr ?? viaOffice;
}
/** Stamps fairTargetHrs / fairMode / officeLostHrs on every row. Only weekday study days with an office ping. */
function applyOfficeFairTargets_(facts, life) {
    const byDate = indexBy(life?.history ?? [], (h) => h.date);
    const capMin = sleepPlan_(life).paceCapMin;
    const K = OFFICE_DLS_;
    for (const d of facts.dailyRows) {
        const planT = dayTotTgtHrs_(d);
        d.fairTargetHrs = planT;
        d.fairMode = null;
        d.officeLostHrs = 0;
        const h = byDate[d.iso];
        if (d.dayType !== 'wd' || d.isDayOff || d.testHrs > 0 || planT <= 0 || !h)
            continue;
        const homeArr = officeHomeArrMin(h);
        if (homeArr === null)
            continue;
        d.dlsHomeArrMin = homeArr;
        const floor = Math.min(planT, K.MORNING_FLOOR_HRS);
        const runway = Math.max(0, (capMin - (homeArr + K.SETTLE_MIN)) / 60);
        if (homeArr > K.NORMAL_HOME_ARR_MIN) {
            const fair = r2(Math.max(floor, Math.min(planT, floor + runway)));
            if (fair < planT - 0.05) {
                d.fairTargetHrs = fair;
                d.fairMode = 'late_office';
                d.officeLostHrs = r2(planT - fair);
            }
        }
        else if (homeArr < K.NORMAL_HOME_ARR_MIN) {
            const fair = r2(planT + Math.min(K.MAX_EARLY_EXTRA_HRS, (K.NORMAL_HOME_ARR_MIN - homeArr) / 60));
            if (fair > planT + 0.05) {
                d.fairTargetHrs = fair;
                d.fairMode = 'early_office';
            }
        }
    }
}
/**
 * v12.8.12: when a guardrail pulls tonight's cap before the pace cap, today's Fair Target uses that cap for its
 * evening runway, so obeying it never turns today red. Today, office days only; never raises, never below the floor.
 */
function applyGuardrailCapToFair_(facts, life, hardCapMin, todayISO) {
    const sp = sleepPlan_(life);
    const hard = hardCapMin ?? sp.paceCapMin;
    facts.tonightCapMin = hard;
    const d = facts.todayObj?.iso === todayISO ? facts.todayObj : null;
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
    if (capped > planT + 0.05)
        d.fairMode = 'early_office';
    else if (capped < planT - 0.05)
        d.fairMode = d.fairMode === 'late_office' ? 'late_office' : 'guardrail_cap';
    else {
        d.fairMode = null;
        d.fairTargetHrs = planT;
    }
}

// ---- 12_lifefeed.ts ----
"use strict";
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
    return m?.[1] !== undefined && isValidCalendarIso_(m[1]) ? m[1] : '';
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
    if (val instanceof Date && !isNaN(val.getTime()))
        return Utilities.formatDate(val, CONFIG.TZ, 'HH:mm');
    if (val === null || val === undefined)
        return '';
    const s = String(val).trim();
    if (s === '' || isSheetErrorToken_(s))
        return '';
    const z = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.exec(s);
    if (z) {
        const ok = normalizeFeedDateIso_(z[1]) !== '' && Number(z[2]) <= 23 && Number(z[3]) <= 59 && Number(z[4] ?? 0) <= 59;
        const dt = new Date(s.replace(' ', 'T'));
        return ok && !isNaN(dt.getTime()) ? Utilities.formatDate(dt, CONFIG.TZ, 'HH:mm') : '';
    }
    const m = /^(?:(\d{4}-\d{2}-\d{2})[T\s])?(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)?$/i.exec(s);
    if (!m || (m[1] !== undefined && normalizeFeedDateIso_(m[1]) === '') || Number(m[4] ?? 0) > 59)
        return '';
    let h = parseInt(m[2] ?? '', 10);
    const mm = parseInt(m[3] ?? '', 10);
    const ap = (m[5] ?? '').toUpperCase();
    if (ap !== '') {
        if (h < 1 || h > 12)
            return '';
        if (ap === 'PM' && h < 12)
            h += 12;
        if (ap === 'AM' && h === 12)
            h = 0;
    }
    if (h > 23 || mm > 59)
        return '';
    return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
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
    const windowDays = 7, minObs = 3;
    const startISO = addDaysISO_(todayISO, -(windowDays - 1));
    const vals = rows
        .flatMap((r) => (isNum(r.bedtimeRelMin) && r.date >= startISO && r.date <= todayISO ? [r.bedtimeRelMin] : []))
        .sort((a, b) => a - b);
    const n = vals.length;
    const base = { windowStartISO: startISO, windowEndISO: todayISO, windowDays, minObs, n, missingNights: Math.max(0, windowDays - n) };
    if (n === 0)
        return { ...base, medianRelMin: null, medianLabel: '', swingMin: null, lateCount: 0, latePct: 0, isDrifting: false };
    const mid = Math.floor(n / 2);
    const medianRelMin = n % 2 === 1 ? (vals[mid] ?? 0) : Math.round(((vals[mid - 1] ?? 0) + (vals[mid] ?? 0)) / 2);
    const mean = sum(vals) / n;
    const variance = n > 1 ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n : 0;
    const swingMin = Math.round(Math.sqrt(variance));
    const lateCount = vals.filter((v) => v >= 0).length;
    const latePct = Math.round((lateCount / n) * 100);
    return {
        ...base, medianRelMin, medianLabel: formatRelMinClock_(medianRelMin), swingMin, lateCount, latePct,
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
const headerOf = (values) => (values[0] ?? []).map((h) => txt(h).toLowerCase());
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
/** WC27 Feed values win; Daily Raw fills the gaps. feed = null for a Daily-Raw-only day. */
function feedRow(iso, raw, feed) {
    const f = feed ?? {};
    const n = (k) => toFiniteNumOrNull_(f[k]);
    const screenPrev = n('screenPrev');
    return {
        date: iso,
        sleepMin: n('sleep') ?? raw?.rawSleepMin ?? null,
        sleep7dAvgMin: n('sleep7d'),
        screenTimeMin: screenPrev ?? n('appOnDate'),
        ...(feed ? { screenTimeDate: screenPrev !== null ? addDaysISO_(iso, -1) : iso } : {}),
        libraryArrivalTime: firstStr(normalizeFeedTimeStr_(f.libArr), raw?.libraryArrivalTime),
        libraryArrivalDeltaMin: n('libDelta'),
        steps: n('steps') ?? raw?.steps ?? null,
        exerciseMin: n('exMin'),
        restingHrBpm: n('rhr') ?? raw?.restingHrBpm ?? null,
        hrvSdnnMs: n('hrv') ?? raw?.hrvSdnnMs ?? null,
        homeDepartureTime: raw?.homeDepartureTime ?? '',
        officeArrivalTime: raw?.officeArrivalTime ?? '',
        officeDepartureTime: firstStr(normalizeFeedTimeStr_(f.offDep), raw?.officeDepartureTime),
        isLateOfficeExit: toBoolOrNull_(f.lateExit),
        bedtimeRelMin: raw?.bedtimeRelMin ?? null, bedtimeLabel: raw?.bedtimeLabel ?? '',
        wakeMin: raw?.wakeMin ?? null, wakeLabel: raw?.wakeLabel ?? '',
        libraryDepartureTime: raw?.libraryDepartureTime ?? '', homeArrivalTime: raw?.homeArrivalTime ?? '',
        trainLeaveTime: raw?.trainLeaveTime ?? '', phonePrevMin: raw?.phonePrevMin ?? null,
        circuitStatus: toCircuitStatus_(f.circuit), rhrDelta28d: n('rhrDelta28'), hrvLnZ28d: n('hrvLnZ28')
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
    libArr: ['library_arrival_time'], libDelta: ['library_arrival_delta_min'], appOnDate: ['app_minutes_on_date'], steps: ['steps'],
    exMin: ['exercise_min'], rhr: ['resting_hr_bpm'], hrv: ['hrv_sdnn_ms'], offDep: ['office_departure_time'],
    lateExit: ['is_late_office_exit'], circuit: ['circuit_status'], rhrDelta28: ['rhr_delta_28d'], hrvLnZ28: ['hrv_ln_z_28d']
};
function parseFeedDays(values, todayISO, rawByDate) {
    const out = {};
    const hdr = headerOf(values);
    const cDate = hdr.indexOf('date');
    if (values.length < 2 || cDate < 0)
        return out;
    const cols = Object.entries(FEED_COLS).map(([k, names]) => [k, names.map((nm) => hdr.indexOf(nm)).find((i) => i >= 0) ?? -1]);
    for (const row of values.slice(1)) {
        const iso = normalizeFeedDateIso_(row[cDate]);
        if (iso === '' || iso > todayISO)
            continue;
        const cells = Object.fromEntries(cols.map(([k, i]) => [k, cellOf(row, i)]));
        const r = feedRow(iso, rawByDate[iso] ?? null, cells);
        if (feedRowHasAny(r))
            out[iso] = r;
    }
    return out;
}
function emptyLifeData(todayISO, configured) {
    return {
        configured, rowsRead: 0, latestDate: '', ageDays: null, isStale: configured, today: null, yesterdayHrv: null,
        latestMovement: null, latestHr: null, bedtime7d: computeBedtime7d_([], todayISO), circuit: latestCircuit_([], todayISO), recent: []
    };
}
function toLifeDay(r) {
    return {
        date: r.date, sleepMin: r.sleepMin, wakeMin: r.wakeMin, bedtimeRelMin: r.bedtimeRelMin, phonePrevMin: r.phonePrevMin ?? null,
        steps: r.steps, restingHrBpm: r.restingHrBpm, hrvSdnnMs: r.hrvSdnnMs, homeDep: r.homeDepartureTime, libArr: r.libraryArrivalTime,
        libDep: r.libraryDepartureTime ?? '', offArr: r.officeArrivalTime, offDep: r.officeDepartureTime, homeArr: r.homeArrivalTime ?? '',
        trainLeave: r.trainLeaveTime ?? ''
    };
}
function todaySignals(todayRow, recent, todayISO, sleep7dRow, circuit) {
    const latest = [...recent].reverse();
    const screen = latest.find((r) => r.screenTimeMin !== null && feedAge(todayISO, r.date) <= 2);
    const lib = latest.find((r) => r.libraryArrivalTime !== '' && feedAge(todayISO, r.date) <= 2);
    const roundOrNull = (v) => (isNum(v) ? Math.round(v) : null);
    return {
        date: todayISO, sleepMin: roundOrNull(todayRow?.sleepMin), sleepDate: isNum(todayRow?.sleepMin) ? todayISO : '',
        sleep7dAvgMin: roundOrNull(sleep7dRow?.sleep7dAvgMin),
        screenTimeMin: roundOrNull(screen?.screenTimeMin), screenTimeDate: screen ? screen.screenTimeDate ?? screen.date : '',
        libraryArrivalTime: lib?.libraryArrivalTime ?? '', libraryArrivalDeltaMin: roundOrNull(lib?.libraryArrivalDeltaMin),
        libraryArrivalDate: lib?.date ?? '',
        todayLibraryArrivalTime: todayRow?.libraryArrivalTime ?? '', todayHomeDepartureTime: todayRow?.homeDepartureTime ?? '',
        todayOfficeArrivalTime: todayRow?.officeArrivalTime ?? '', todayOfficeDepartureTime: todayRow?.officeDepartureTime ?? '',
        todaySteps: roundOrNull(todayRow?.steps),
        hasAnyRecentLocation: recent.some((r) => [r.libraryArrivalTime, r.homeDepartureTime, r.officeArrivalTime, r.officeDepartureTime].some((t) => t !== '')),
        bedtimeLabel: todayRow?.bedtimeLabel ?? '', wakeMin: todayRow?.wakeMin ?? null, wakeLabel: todayRow?.wakeLabel ?? '', circuit
    };
}
function yesterdayHrvOf(byDate, recent, todayISO) {
    const yestISO = addDaysISO_(todayISO, -1);
    const y = byDate[yestISO];
    if (y && y.hrvSdnnMs !== null)
        return { date: yestISO, value: r1(y.hrvSdnnMs), isExactYesterday: true, isFallbackDate: false };
    const prior = [...recent].reverse().find((r) => r.hrvSdnnMs !== null && r.date < todayISO);
    return prior && prior.hrvSdnnMs !== null && feedAge(todayISO, prior.date) <= 3
        ? { date: prior.date, value: r1(prior.hrvSdnnMs), isExactYesterday: false, isFallbackDate: true }
        : null;
}
function parseLifeDataFeedRows_(values, todayISO, rawValues) {
    const rawByDate = parseRawDays(rawValues, todayISO);
    const byDate = parseFeedDays(values, todayISO, rawByDate);
    for (const [iso, raw] of Object.entries(rawByDate))
        if (raw && !byDate[iso])
            byDate[iso] = feedRow(iso, raw, null);
    const parsed = Object.values(byDate).filter((r) => r !== undefined).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (parsed.length === 0)
        return emptyLifeData(todayISO, true);
    const recent = parsed.slice(-14).map(({ libraryDepartureTime: _a, homeArrivalTime: _b, phonePrevMin: _c, trainLeaveTime: _d, ...rest }) => rest);
    const latestDate = recent[recent.length - 1]?.date ?? '';
    const ageDays = feedAge(todayISO, latestDate);
    const health = [...parsed].reverse().find((r) => [r.sleepMin, r.wakeMin, r.steps, r.restingHrBpm, r.hrvSdnnMs].some((v) => v !== null));
    const latestHealthDate = health?.date ?? '';
    const healthAgeDays = health ? feedAge(todayISO, health.date) : null;
    const todayRow = byDate[todayISO] ?? null;
    const yestRow = byDate[addDaysISO_(todayISO, -1)] ?? null;
    const sleep7dRow = [todayRow, yestRow].find((r) => r !== null && r.sleep7dAvgMin !== null) ?? null;
    const latest = [...recent].reverse();
    const move = latest.find((r) => r.steps !== null);
    const moveSteps = move?.steps ?? null;
    const hr = latest.find((r) => r.restingHrBpm !== null);
    const hrBpm = hr?.restingHrBpm ?? null;
    const circuit = latestCircuit_(parsed, todayISO);
    return {
        configured: true, rowsRead: recent.length, latestDate, ageDays, isStale: ageDays > 2,
        latestHealthDate, healthAgeDays, healthMissing: healthAgeDays === null ? true : healthAgeDays >= 2,
        today: todaySignals(todayRow, recent, todayISO, sleep7dRow, circuit),
        yesterdayHrv: yesterdayHrvOf(byDate, recent, todayISO),
        latestMovement: move && moveSteps !== null ? { date: move.date, steps: Math.round(moveSteps), exerciseMin: move.exerciseMin !== null ? Math.round(move.exerciseMin) : null } : null,
        latestHr: hr && hrBpm !== null ? { date: hr.date, value: Math.round(hrBpm) } : null,
        bedtime7d: computeBedtime7d_(parsed, todayISO), circuit, recent, history: parsed.map(toLifeDay)
    };
}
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
    if (values.length < 3)
        return null;
    const hdr = headerOf(values);
    const [cD, cOn, cWk, cR, cH] = ['date', 'sleep_onset_at', 'wake_at', 'resting_hr_bpm', 'hrv_sdnn_ms'].map((h) => hdr.indexOf(h));
    if (cD < 0)
        return null;
    const rows = values.slice(1).map((row) => ({ iso: normalizeFeedDateIso_(row[cD]), row })).filter((r) => r.iso !== '');
    if (rows.length === 0)
        return null;
    rows.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));
    const toIso = rows[rows.length - 1]?.iso ?? '';
    const fromIso = addDaysISO_(toIso, -182);
    const rhr = [], hrv = [], mids = [];
    for (const { iso, row } of rows.filter((x) => x.iso >= fromIso)) {
        const r = toFiniteNumOrNull_(cellOf(row, cR)), h = toFiniteNumOrNull_(cellOf(row, cH));
        if (r !== null && r > 30 && r < 140)
            rhr.push(r);
        if (h !== null && h > 0 && h < 250)
            hrv.push(h);
        const mid = sleepMid(parseBedtimeRelMin_(cellOf(row, cOn)), parseClockMin_(cellOf(row, cWk)));
        if (mid !== null)
            mids.push({ iso, mid });
    }
    const avg = (xs) => (xs.length > 0 ? r1(sum(xs) / xs.length) : null);
    return { fromISO: fromIso, toISO: toIso, rhr: avg(rhr), rhrN: rhr.length, hrv: avg(hrv), hrvN: hrv.length, jetlag: socialJetlagFromMids_(mids) };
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
const gridOf = (sh, maxRows, maxCols) => sh.getRange(1, 1, Math.min(sh.getLastRow(), maxRows), Math.min(sh.getLastColumn(), maxCols)).getValues();
function readLifeWorkbook(lifeSs, todayISO) {
    const feedSheet = lifeSs.getSheetByName('WC27 Feed');
    if (!feedSheet)
        return { ...emptyLifeData(todayISO, true), error: 'WC27 Feed tab not found' };
    const feedValues = feedSheet.getLastRow() >= 2 && feedSheet.getLastColumn() >= 1 ? gridOf(feedSheet, 1500, 20) : [];
    let rawValues = null, rawError = '';
    try {
        const raw = lifeSs.getSheetByName('Daily Raw');
        if (raw && raw.getLastRow() >= 2 && raw.getLastColumn() >= 4)
            rawValues = gridOf(raw, 1500, 16);
    }
    catch (e) {
        rawError = errMsg(e);
        console.error('Daily Raw read error:', rawError);
    }
    const result = parseLifeDataFeedRows_(feedValues, todayISO, rawValues);
    if (rawError !== '')
        result.rawError = rawError;
    const settings = lifeSs.getSheetByName('Settings');
    if (settings && settings.getLastRow() >= 2)
        result.settings = parseLifeSettings_(gridOf(settings, 60, 20), todayISO);
    const base = lifeSs.getSheets().find((sh) => /^health baseline/i.test(sh.getName()));
    if (base && base.getLastRow() >= 3)
        result.baseline = parseHealthBaseline_(gridOf(base, 800, 10));
    return result;
}
/** Cached 3 min per study day; pull-to-refresh (forceFresh) skips the cache so a new ping shows at once. */
function readLifeDataFeed_(todayISO, forceFresh) {
    const sheetId = prop('LIFE_DATA_SPREADSHEET_ID').trim();
    if (sheetId === '')
        return emptyLifeData(todayISO, false);
    const cacheKey = 'wc27_life_data_feed_v9_' + todayISO;
    try {
        const cached = forceFresh ? '' : str(cache().get(cacheKey));
        if (cached !== '')
            return JSON.parse(cached);
        const result = readLifeWorkbook(SpreadsheetApp.openById(sheetId), todayISO);
        if ((result.error ?? '') === '')
            cache().put(cacheKey, JSON.stringify(result), 180);
        return result;
    }
    catch (err) {
        return { ...emptyLifeData(todayISO, true), error: errMsg(err) };
    }
}

// ---- 13_match.ts ----
"use strict";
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
function computeMatch_(facts, todayISO) {
    const { chapters, dailyRows, latestCumHrs } = facts;
    let liveIdx = chapters.findIndex((ch) => latestCumHrs < ch.endHrs - 0.05);
    if (liveIdx === -1)
        liveIdx = chapters.length - 1;
    const live = chapters[liveIdx];
    if (!live)
        throw new Error('No chapters.');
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
    const runsAt = (hrs) => Math.round((hrs - live.startHrs) * 6);
    const prevChapter = liveIdx > 0 ? chapters[liveIdx - 1] : undefined;
    const matchInnings = [], fow = [];
    let matchWickets = 0, matchOversDec = 0, cumStart = 0;
    for (const d of dailyRows) {
        const cumEnd = d.cumHrs;
        const dayStart = cumStart;
        cumStart = cumEnd;
        if (d.iso > todayISO || d.isDayOff)
            continue;
        // v12.8.19: a day belongs to this match by where its batting STARTED (0.05h = the 3-minute chapter tolerance)
        if (dayStart < live.startHrs - 0.05 && cumEnd <= live.startHrs + 0.05)
            continue;
        const plannedHrs = d.planPos !== null && d.planPos > live.startHrs ? Math.min(d.lecTargetHrs, Math.max(0, d.planPos - live.startHrs)) : d.lecTargetHrs;
        const runs = Math.max(0, runsAt(Math.max(cumEnd, live.startHrs)) - runsAt(Math.max(dayStart, live.startHrs)));
        const priorRuns = prevChapter && dayStart < live.startHrs && cumEnd > live.startHrs ? Math.max(0, Math.round(d.creditedWatchedHrs * 6) - runs) : 0;
        const batting = d.iso === todayISO && !d.done;
        let j = { badge: 'batting', dismissal: 'batting (in progress)', wickets: 0, pct: null };
        if (batting)
            matchOversDec += Math.min(plannedHrs, d.creditedWatchedHrs);
        else {
            matchOversDec += plannedHrs;
            j = judgeDay(d);
        }
        if (j.wickets > 0) {
            const before = matchWickets;
            matchWickets = Math.min(10, matchWickets + j.wickets);
            // v12.8.6: no new fall of wicket once all 10 are down
            if (matchWickets > before)
                fow.push(`${matchWickets}-${Math.max(0, runsAt(d.cumHrs))} (${d.dayShort}, ${j.pct === null ? 'unlogged' : `${j.pct}%`})`);
        }
        const dismissal = priorRuns > 0 && prevChapter ? `${j.dismissal} · ${priorRuns} runs in M${prevChapter.id}` : j.dismissal;
        matchInnings.push({ day: d.label, badge: j.badge, dismissal, runs, balls: Math.round(plannedHrs * 6), isShort: j.wickets > 0, dls: Boolean(d.fairMode) && !batting });
    }
    const rawTodayIdx = dailyRows.findIndex((d) => d.iso === todayISO);
    const todayListIdx = rawTodayIdx >= 0 ? rawTodayIdx : Math.max(0, dailyRows.length - 1);
    const weekBalls = dailyRows.slice(Math.max(0, todayListIdx - 6), Math.min(dailyRows.length, todayListIdx + 2)).map((d) => {
        const pending = { label: d.dayShort, status: 'pending' };
        if (d.iso > todayISO || (d.iso === todayISO && !d.done) || d.isDayOff)
            return pending;
        if (d.testHrs > 0)
            return { label: d.dayShort, status: 'hit' };
        const pct = dayFairPct_(d);
        if (pct === null)
            return pending; // no target = rest day, never a free hit
        return { label: d.dayShort, status: (pct < CONFIG.HIT_THRESHOLD_PCT ? 'short' : 'hit'), dls: Boolean(d.fairMode) };
    });
    return { liveChapterIdx: liveIdx, liveMatch: live, wins: liveIdx, matchInnings, fow, matchWickets, matchOversDec, weekBalls };
}

// ---- 14_stats.ts ----
"use strict";
// Study stats: the goal (two finish lines), recent form, Performance Index, streaks, hours lost.
function calcStats_(arr) {
    if (arr.length === 0)
        return { n: 0, avg: 0, median: 0, mode: 0, sd: 0, variance: 0, cv: 0, q1: 0, iqr: 0, min: 0, max: 0 };
    const s = [...arr].sort((a, b) => a - b);
    const at = (i) => s[i] ?? 0;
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
        const f = (freq.get(b) ?? 0) + 1;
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
    const today = facts.dailyRows.find((d) => d.iso === todayISO) ?? null;
    const offSet = new Set(facts.offDates);
    // Closed = logged as done or a real day off ("Y"); a 0-hour buffer row still counts as a day
    const todayClosed = Boolean(today && (today.done || offSet.has(todayISO)));
    const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
    const revTotal = facts.mainSyllabusHrs / CONFIG.REV_RATIO;
    const revLeft = Math.max(0, revTotal - facts.revDoneHrs);
    const todayLecLeft = !today || todayClosed ? 0 : Math.max(0, today.lecTargetHrs - today.watchedHrs);
    const todayRevLeft = !today || todayClosed ? 0 : Math.max(0, today.revTargetHrs - today.revDoneHrs);
    const tot = { wd: rate('wdLec') + rate('wdRev'), sat: rate('satLec') + rate('satRev'), sun: rate('sunLec') + rate('sunRev') };
    let lecDays = 0, revDays = 0, nWdLec = 0, nWeLec = 0, nWdRev = 0, nWeRev = 0, planCap = 0, planLecCap = 0;
    for (let off = 0; off < 400; off++) {
        const iso = addDaysISO_(todayISO, off);
        if (iso > dl.revISO)
            break;
        if (offSet.has(iso) || (off === 0 && todayClosed))
            continue;
        const dow = isoDow_(iso), isWe = dow === 0 || dow === 6, inLec = iso <= dl.lecISO;
        revDays++;
        if (inLec)
            lecDays++;
        if (off === 0) {
            planCap += todayLecLeft + todayRevLeft;
            if (inLec)
                planLecCap += todayLecLeft;
            continue;
        }
        planCap += isWe ? (dow === 6 ? tot.sat : tot.sun) : tot.wd;
        if (inLec)
            planLecCap += isWe ? (dow === 6 ? rate('satLec') : rate('sunLec')) : rate('wdLec');
        if (isWe) {
            nWeRev++;
            if (inLec)
                nWeLec++;
        }
        else {
            nWdRev++;
            if (inLec)
                nWdLec++;
        }
    }
    // Past a finish line with work left: no per-day number (null); the cards say "Past deadline"
    const lecPerDay = lecDays > 0 ? lecLeft / lecDays : lecLeft > 0.01 ? null : 0;
    const revPerDay = revDays > 0 ? revLeft / revDays : revLeft > 0.01 ? null : 0;
    // Weekdays at plan hours -> what every Saturday and Sunday has to carry
    const weTotal = nWeRev > 0 ? Math.max(0, (lecLeft + revLeft - todayLecLeft - todayRevLeft - nWdRev * tot.wd) / nWeRev) : null;
    const weLec = nWeLec > 0 ? Math.max(0, (lecLeft - todayLecLeft - nWdLec * rate('wdLec')) / nWeLec) : null;
    return {
        lecDeadlineISO: dl.lecISO, revDeadlineISO: dl.revISO,
        lecLeftHrs: r1(lecLeft), revLeftHrs: r1(revLeft), revTotalHrs: r1(revTotal), revDoneHrs: r1(facts.revDoneHrs),
        totalLeftHrs: r1(lecLeft + revLeft), lecDays, revDays,
        lecPerDay: lecPerDay === null ? null : r1(lecPerDay), revPerDay: revPerDay === null ? null : r1(revPerDay),
        needPerDay: r1((lecPerDay ?? lecLeft) + (revPerDay ?? revLeft)),
        wdTargetHrs: r1(tot.wd), wdLecTargetHrs: rate('wdLec'), wdRevTargetHrs: rate('wdRev'),
        weekendNeedHrs: weTotal === null ? null : r1(Math.max(weTotal, weLec ?? 0)), weekendNeedLecHrs: weLec === null ? null : r1(weLec),
        planWeekendAvgHrs: r1((tot.sat + tot.sun) / 2),
        planCapHrs: r1(planCap), planLecCapHrs: r1(planLecCap), spareHrs: r1(planCap - (lecLeft + revLeft)),
        todayLeftHrs: r1(todayLecLeft + todayRevLeft), todayOpen: !todayClosed
    };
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
function computeStats_(facts, match, todayISO, plan) {
    const { dailyRows } = facts;
    const defWdLec = numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec);
    const wdVals = [], satVals = [], sunVals = [], allVals = [], targetVals = [];
    const totWd = [], totSat = [], totSun = [], totAll = [], lecVals = [];
    const evalList = [], last7 = [], underHalfPcts = [];
    let hitDays = 0, evalDays = 0, curStreak = 0, maxStreak = 0, curMissStreak = 0, maxMissStreak = 0;
    let bounceOpps = 0, bounceHits = 0, prevWasMiss = false, lossLib = 0, lossOffHome = 0, lossWknd = 0, combAct = 0, combTgt = 0;
    let wdAct = 0, wdTgt = 0, satAct = 0, satTgt = 0, sunAct = 0, sunTgt = 0, chapHrsSum = 0, chapDaysCnt = 0;
    const dowMap = new Map(DOW_KEYS.map((k) => [k, { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 }]));
    for (const d of dailyRows) {
        if (d.iso > todayISO)
            break;
        if (d.iso === todayISO && !d.done)
            continue;
        const label = d.dayShort !== '' ? d.dayShort.slice(0, 2) : d.iso.slice(-2);
        const isToday = d.iso === todayISO;
        // v12.8.9: study on a rest day counts in the trend and averages, never as a hit or miss
        const restStudy = () => {
            const lH = pos(d.creditedWatchedHrs), rvH = pos(d.revDoneHrs);
            if (lH + rvH <= 0.01)
                return;
            allVals.push(lH + rvH);
            last7.push({ label, hrs: r1(lH), target: 0, revHrs: r1(rvH), revTarget: 0, isToday, dataTrust: d.dataTrust, isRest: true });
        };
        if (d.isDayOff) {
            restStudy();
            continue;
        }
        const dow = dowMap.get(d.dayShort.slice(0, 3));
        const tR = d.revTargetHrs;
        const rH = pos(d.revDoneHrs);
        if (d.testHrs > 0) {
            // Y3: revision on a test day still counts in the heatmap and combined totals
            if (dow) {
                dow.rA += rH;
                dow.rT += tR;
            }
            combAct += rH;
            combTgt += tR;
            continue;
        }
        const h = Math.max(0, d.creditedWatchedHrs);
        const tL = d.lecTargetHrs;
        const hT = dayTotCreditHrs_(d), sT = dayTotScoreHrs_(d), tT = dayTotTgtHrs_(d), fT = dayFairTgtHrs_(d);
        if (tT <= 0) {
            restStudy();
            continue;
        }
        const planRawPct = (sT / tT) * 100;
        const rawPct = (sT / fT) * 100;
        const isHit = rawPct >= CONFIG.HIT_THRESHOLD_PCT;
        const underHalf = (p) => d.dataTrust === 'unlogged' || (d.dataTrust === 'estimated' && p < CONFIG.HIT_THRESHOLD_PCT) || p < CONFIG.COLLAPSE_THRESHOLD_PCT;
        allVals.push(hT);
        targetVals.push(tL);
        lecVals.push(h);
        evalList.push({ iso: d.iso, h: hT, sH: sT, tL: tT, fT, pct: Math.min(100, (sT / tT) * 100), rawPct, isHit, isUnderHalf: underHalf(rawPct), isUnderHalfPlan: underHalf(planRawPct), rH, dataTrust: d.dataTrust });
        combAct += h + rH;
        combTgt += tL + tR;
        if (dow) {
            dow.n++;
            dow.lA += h;
            dow.lT += tL;
            dow.rA += rH;
            dow.rT += tR;
        }
        if (d.dayType === 'sat') {
            satVals.push(hT);
            satAct += hT;
            satTgt += tT;
            totSat.push(h + rH);
        }
        else if (d.dayType === 'sun') {
            sunVals.push(hT);
            sunAct += hT;
            sunTgt += tT;
            totSun.push(h + rH);
        }
        else {
            wdVals.push(hT);
            wdAct += hT;
            wdTgt += tT;
            totWd.push(h + rH);
        }
        totAll.push(h + rH);
        if (d.cumHrs > match.liveMatch.startHrs) {
            chapHrsSum += h;
            chapDaysCnt++;
        }
        evalDays++;
        if (prevWasMiss) {
            bounceOpps++;
            if (isHit)
                bounceHits++;
        }
        if (isHit) {
            hitDays++;
            curStreak++;
            maxStreak = Math.max(maxStreak, curStreak);
            curMissStreak = 0;
            prevWasMiss = false;
        }
        else {
            curStreak = 0;
            curMissStreak++;
            maxMissStreak = Math.max(maxMissStreak, curMissStreak);
            prevWasMiss = true;
            const loss = lossOf(d, fT, hT);
            lossWknd += loss.wknd;
            lossLib += loss.lib;
            lossOffHome += loss.offHome;
        }
        if (underHalf(rawPct))
            underHalfPcts.push(rawPct);
        // hrs/target stay lectures-only on purpose (recent7LecAvg, Pace Gap); revHrs/revTarget feed the stacked chart
        last7.push({ label, hrs: r1(h), target: r1(numOrDefault(tL, defWdLec)), revHrs: r1(rH), revTarget: r1(tR), fairTarget: r2(fT), fairMode: d.fairMode ?? null, isToday, dataTrust: d.dataTrust });
    }
    const ovStats = calcStats_(allVals);
    let trend7d = 0;
    if (allVals.length >= 4) {
        const k = Math.min(7, Math.floor(allVals.length / 2));
        trend7d = r1(sum(allVals.slice(-k)) / k - sum(allVals.slice(-2 * k, -k)) / k);
    }
    let wSum = 0, wPctSum = 0;
    evalList.forEach((e, i) => {
        const w = Math.pow(0.85, evalList.length - 1 - i);
        wSum += w;
        wPctSum += w * e.pct;
    });
    const recentFormPct = wSum > 0 ? Math.round(wPctSum / wSum) : 0;
    const ptsLec = Math.round((recentFormPct / 100) * CONFIG.WEIGHTS.lec);
    const avgTarget = targetVals.length > 0 ? sum(targetVals) / targetVals.length : 4.6;
    const daysBehind = Math.round((Math.max(0, -facts.latestAheadHrs) / Math.max(1, avgTarget)) * 10) / 10;
    const ptsSched = Math.round(clamp((5 - daysBehind) / 5, 0, 1) * CONFIG.WEIGHTS.sched);
    const ptsRev = Math.round(clamp((10 - facts.revDebtMins / 60) / 9, 0, 1) * CONFIG.WEIGHTS.rev);
    const recent14 = evalList.slice(-14);
    const consecUnderHalf = recent14.filter((e, i) => i > 0 && e.isUnderHalfPlan && recent14[i - 1]?.isUnderHalfPlan === true).length;
    const ptsNmt = evalList.length > 0 ? Math.max(0, CONFIG.WEIGHTS.nmt - consecUnderHalf * 6) : CONFIG.WEIGHTS.nmt;
    const perfScore = Math.min(100, ptsLec + ptsSched + ptsRev + ptsNmt);
    const perfTier = perfScore >= 85 ? 'ELITE FORM' : perfScore >= 70 ? 'MATCH WINNER' : perfScore >= 55 ? 'BUILDING' : 'RECOVERING';
    const last7Days = last7.slice(-7);
    // v12.8.6: pace = lectures + revision
    const recent7Avg = last7Days.length > 0 ? r1(last7Days.reduce((s, x) => s + x.hrs + x.revHrs, 0) / last7Days.length) : ovStats.avg;
    const recent7LecAvg = last7Days.length > 0 ? r1(last7Days.reduce((s, x) => s + x.hrs, 0) / last7Days.length) : ovStats.avg;
    const oldest = oldestUnrevised(facts, todayISO);
    const lastRevIdx = evalList.map((e) => e.rH > 0.05).lastIndexOf(true);
    const lecOvStats = calcStats_(lecVals);
    const goal = computeGoal_(facts, todayISO, plan);
    const totalLoggedHrs = sum(allVals);
    const wkndLoggedHrs = sum(satVals) + sum(sunVals);
    const todayWatchedH = facts.todayObj?.iso === todayISO ? facts.todayObj.watchedHrs : 0;
    const firstStart = dailyRows[0]?.startPos ?? 0;
    const pctOf = (a, t) => (t > 0 ? Math.round((a / t) * 100) : 0);
    return {
        weekday: calcStats_(wdVals), sat: calcStats_(satVals), sun: calcStats_(sunVals), overall: ovStats,
        hitRatePct: pctOf(hitDays, evalDays), hitDays, evalDays,
        consistencyPct: ovStats.n > 0 ? clamp(Math.round(100 - ovStats.cv), 0, 100) : 0, bestDayHrs: ovStats.max, minDayHrs: ovStats.min,
        streak: curStreak, maxStreak, maxMissStreak, trend7d,
        perfScore, perfTier, ptsBreakdown: { lec: ptsLec, sched: ptsSched, rev: ptsRev, nmt: ptsNmt },
        recentFormPct, daysBehind, badDayDepthPct: underHalfPcts.length > 0 ? Math.round(sum(underHalfPcts) / underHalfPcts.length) : 0,
        bounceBackPct: bounceOpps > 0 ? Math.round((bounceHits / bounceOpps) * 100) : 100, bounceHits, bounceOpps,
        oldestUnrevCode: oldest.code, oldestUnrevDays: oldest.days, noRevRunDays: evalList.length - 1 - lastRevIdx,
        chapPaceHrs: chapDaysCnt > 0 ? r1(chapHrsSum / chapDaysCnt) : lecOvStats.avg, lecAvgHrs: r1(lecOvStats.avg), combinedEffPct: pctOf(combAct, combTgt),
        hoursLost: { lib: r1(lossLib), offHome: r1(lossOffHome), wknd: r1(lossWknd), total: r1(lossLib + lossOffHome + lossWknd) },
        dowHeatmap: [...dowMap].map(([day, m]) => {
            return { day, n: m.n, lecPct: m.lT > 0 ? Math.round((m.lA / m.lT) * 100) : null, revPct: m.rT > 0 ? Math.round((m.rA / m.rT) * 100) : null, lecAvg: m.n > 0 ? r1(m.lA / m.n) : 0 };
        }),
        sharpe: ovStats.sd > 0.05 ? r2((ovStats.avg - 3.0) / ovStats.sd) : ovStats.avg > 3 ? 2.0 : 0,
        eff: { weekday: pctOf(wdAct, wdTgt), sat: pctOf(satAct, satTgt), sun: pctOf(sunAct, sunTgt) },
        recent7Avg, recent7LecAvg, reqPacePerDay: goal.needPerDay, paceGap: r1(recent7Avg - goal.needPerDay),
        goal, tot: { weekday: calcStats_(totWd), sat: calcStats_(totSat), sun: calcStats_(totSun), overall: calcStats_(totAll) },
        p25Floor: numOrDefault(ovStats.q1, 0), zeroDayRate: allVals.length > 0 ? Math.round((allVals.filter((v) => v < 0.1).length / allVals.length) * 100) : 0,
        weekendSharePct: pctOf(wkndLoggedHrs, totalLoggedHrs),
        // v12.8.6: real lecture hours per calendar week (days off count as 0)
        weeklyAvgHrs: facts.daysElapsed > 0 ? r1((Math.max(0, facts.latestCumHrs - todayWatchedH - firstStart) / facts.daysElapsed) * 7) : 0,
        rainDaysUsed: dailyRows.filter((d) => d.iso <= todayISO && d.isRainExplicit).length,
        ...weekTotals(dailyRows, todayISO),
        last7Days
    };
}

// ---- 15_quant.ts ----
"use strict";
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
const N_SIM = 500, MAX_DAYS = 240, SIM_SEED = 20270105;
/** One simulated future: days until lectures are done and until everything is done (Infinity = not in 240 days). */
function simulateOnce(s, rng, fixedDay) {
    let lr = s.lecLeft, rr = s.revLeft, lecDone = lr <= 0.01 ? -1 : null;
    for (let dayOff = s.startDayOff; dayOff < MAX_DAYS; dayOff++) {
        const iso = addDaysISO_(s.todayISO, dayOff);
        if (s.offSet.has(iso))
            continue;
        const dow = isoDow_(iso);
        const wknd = dow === 0 || dow === 6;
        const pool = wknd ? s.wkndPool : s.wdPool; // an empty pool draws index 0 -> the fallback day
        const p = fixedDay?.(iso, dow) ?? pool[Math.floor(rng() * pool.length)] ?? (wknd ? s.fbWknd : s.fbWd);
        let l = s.testSet.has(iso) ? Math.max(0, p.l - 3) : p.l, r = p.r;
        if (dayOff === 0) {
            l = Math.min(l, s.todayLecRes);
            r = Math.min(r, s.todayRevRes);
        }
        if (lr > 0.01) {
            // Lectures take the day's lecture hours until the main syllabus is done; after that every hour is revision
            const use = Math.min(l, lr);
            lr -= use;
            rr -= r + (l - use);
            if (lr <= 0.01)
                lecDone = dayOff;
        }
        else {
            rr -= l + r;
        }
        if (lr <= 0.01 && rr <= 0.01)
            return { lec: lecDone === null ? Infinity : Math.max(0, lecDone), all: dayOff };
    }
    return { lec: lecDone === null ? Infinity : Math.max(0, lecDone), all: Infinity };
}
function runSims_(s, fixedDay) {
    const lecOffs = [], allOffs = [];
    let hitLec = 0, hitAll = 0, hitGoal = 0;
    for (let i = 0; i < N_SIM; i++) {
        // v12.8.8: one random stream per run, so one run can't reshuffle the next
        const out = simulateOnce(s, mulberry32_((SIM_SEED + Math.imul(i + 1, 2654435761)) >>> 0), fixedDay);
        lecOffs.push(out.lec);
        allOffs.push(out.all);
        const okLec = isFinite(out.lec) && addDaysISO_(s.todayISO, out.lec) <= s.lecISO;
        const okAll = isFinite(out.all) && addDaysISO_(s.todayISO, out.all) <= s.revISO;
        if (okLec)
            hitLec++;
        if (okAll)
            hitAll++;
        if (okLec && okAll)
            hitGoal++;
    }
    lecOffs.sort((a, b) => a - b);
    allOffs.sort((a, b) => a - b);
    return { lecOffs, allOffs, hitLec, hitAll, hitGoal };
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
            let h = dow === 6 ? fixedSat : dow === 0 ? fixedSun : wdMean;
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
    const hrs = rows.map(dayTotCreditHrs_);
    const meanH = hrs.length > 0 ? sum(hrs) / hrs.length : 0;
    let mrSum = 0;
    for (let i = 1; i < hrs.length; i++)
        mrSum += Math.abs((hrs[i] ?? 0) - (hrs[i - 1] ?? 0));
    const avgMR = hrs.length > 1 ? mrSum / (hrs.length - 1) : 0;
    const lcl = r1(Math.max(0, meanH - 2.66 * avgMR));
    let ddSq = 0;
    for (const d of rows) {
        const sf = Math.max(0, dayFairTgtHrs_(d) - dayTotCreditHrs_(d));
        ddSq += sf * sf;
    }
    return {
        mean: r1(meanH), ucl: r1(meanH + 2.66 * avgMR), lcl,
        belowLclCount: hrs.filter((h) => h < lcl).length,
        underHalfCount: rows.filter((d) => dayFairTgtHrs_(d) > 0 && dayTotCreditHrs_(d) < dayFairTgtHrs_(d) * 0.5).length,
        downsideDev: rows.length > 0 ? r2(Math.sqrt(ddSq / rows.length)) : 0
    };
}
function simSetup(facts, todayISO, goal, plan) {
    const rows = facts.dailyRows;
    const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
    const revLeft = Math.max(0, facts.mainSyllabusHrs / CONFIG.REV_RATIO - facts.revDoneHrs);
    const today = facts.todayObj ?? rows.find((d) => d.iso === todayISO) ?? null;
    const todayClosed = Boolean(today && (today.done || today.isDayOff));
    const realPast = rows.filter((d) => d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && d.dataTrust === 'real');
    const toPair = (d) => ({ l: pos(d.creditedWatchedHrs), r: pos(d.revDoneHrs) });
    return {
        todayISO, lecLeft, revLeft, startDayOff: lecLeft + revLeft > 0.01 && todayClosed ? 1 : 0,
        todayLecRes: !today || todayClosed ? 0 : Math.max(0, today.lecTargetHrs - today.watchedHrs),
        todayRevRes: !today || todayClosed ? 0 : Math.max(0, today.revTargetHrs - today.revDoneHrs),
        offSet: new Set(facts.offDates), testSet: new Set(facts.testDates),
        wdPool: realPast.filter((d) => d.dayType === 'wd').map(toPair), wkndPool: realPast.filter((d) => d.dayType !== 'wd').map(toPair),
        fbWd: { l: num(plan.wdLec), r: num(plan.wdRev) }, fbWknd: { l: num(plan.satLec), r: num(plan.satRev) },
        lecISO: goal.lecDeadlineISO, revISO: goal.revDeadlineISO
    };
}
function computeQuantStats_(facts, stats, todayISO, plan) {
    const rows = facts.dailyRows;
    const goal = stats.goal;
    const { lecDeadlineISO: lecISO, revDeadlineISO: revISO } = goal;
    const s = simSetup(facts, todayISO, goal, plan);
    const evalRows = rows.filter((d) => d.iso <= todayISO && !d.isDayOff && !(d.testHrs > 0) && (d.iso < todayISO || d.done));
    const realPast = rows.filter((d) => d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && d.dataTrust === 'real');
    // v12.8.6: SPI / TCPI count lectures + revision
    const past = rows.filter((d) => d.iso < todayISO);
    const plannedAsOfYest = past.reduce((acc, d) => acc + d.lecTargetHrs, 0) + past.reduce((acc, d) => acc + d.revTargetHrs, 0);
    const left = s.lecLeft + s.revLeft;
    const base = runSims_(s, null);
    const isoAt = (off) => (off !== undefined && isFinite(off) ? addDaysISO_(todayISO, off) : null);
    const p50ISO = isoAt(base.allOffs[Math.floor(N_SIM * 0.5)]), p80ISO = isoAt(base.allOffs[Math.floor(N_SIM * 0.8)]);
    const lecP50ISO = isoAt(base.lecOffs[Math.floor(N_SIM * 0.5)]), lecP80ISO = isoAt(base.lecOffs[Math.floor(N_SIM * 0.8)]);
    const lecLateDays = lecP50ISO !== null ? diffDaysISO_(lecISO, lecP50ISO) : 999;
    const allLateDays = p50ISO !== null ? diffDaysISO_(revISO, p50ISO) : 999;
    const p50DaysVsDeadline = Math.max(lecLateDays, allLateDays);
    const pctOfSims = (n) => Math.round((n / N_SIM) * 100);
    const label = (iso) => (iso !== null ? formatIsoToShort_(iso) : 'Unfinishable (>240d)');
    // What-if: the next 2 full weekends at their planned hours, everything else unchanged
    const wknds = nextTwoWeekends(todayISO, s.offSet);
    const rowByISO = indexBy(rows, (d) => d.iso);
    const planDay = (iso, dow) => {
        const row = rowByISO[iso];
        if (row && row.lecTargetHrs + row.revTargetHrs > 0)
            return { l: row.lecTargetHrs, r: row.revTargetHrs };
        return dow === 6 ? { l: num(plan.satLec), r: num(plan.satRev) } : { l: num(plan.sunLec), r: num(plan.sunRev) };
    };
    const whatIf = runSims_(s, (iso, dow) => (wknds.includes(iso) ? planDay(iso, dow) : null));
    const hl = stats.hoursLost;
    const paretoLost = [
        { key: 'wknd', label: 'Weekends', hrs: hl.wknd },
        { key: 'lib', label: 'Library (<3h weekdays)', hrs: hl.lib },
        { key: 'offHome', label: 'Office / Home (3h–target)', hrs: hl.offHome }
    ].sort((a, b) => b.hrs - a.hrs).map((it) => ({ ...it, sharePct: hl.total > 0 ? Math.round((it.hrs / Math.max(0.1, hl.total)) * 100) : 0 }));
    let halfDayFloorSavedHrs = 0;
    for (const d of evalRows) {
        const floor = dayTotTgtHrs_(d) * 0.5, act = dayTotCreditHrs_(d);
        if (act < floor)
            halfDayFloorSavedHrs += floor - act;
    }
    const fixedWkndISO = fixedWeekendFinish(s, plan);
    // Weekend hit rate: Beta(1 + hits, 1 + misses) with exact 5% / 95% quantiles
    const wkndPcts = realPast.filter((d) => d.dayType !== 'wd').map(dayFairPct_).filter((p) => p !== null);
    const wkndHits = wkndPcts.filter((p) => p >= CONFIG.HIT_THRESHOLD_PCT).length;
    const alpha = 1 + wkndHits, beta = 1 + (wkndPcts.length - wkndHits);
    // Little's Law: revision queue now / revision done per day over the last 7 calendar days (incl. today)
    const revDebtHrs = r1(facts.revDebtMins / 60);
    const winFrom = addDaysISO_(todayISO, -6);
    const avgDailyRevRate = rows.filter((d) => d.iso >= winFrom && d.iso <= todayISO).reduce((acc, d) => acc + d.revDoneHrs, 0) / 7;
    return {
        spi: plannedAsOfYest > 0 ? r2((facts.latestCumHrs + facts.revDoneHrs) / plannedAsOfYest) : 1.0,
        tcpiPct: goal.planCapHrs > 0 ? Math.round((left / goal.planCapHrs) * 100) : left > 0.01 ? 999 : 0,
        deadlineISO: lecISO, revDeadlineISO: revISO, forecastLabel: forecastLabel(p50ISO, p50DaysVsDeadline, lecISO, revISO),
        monteCarlo: {
            runs: N_SIM, p50ISO, p80ISO, p50Label: label(p50ISO), p80Label: label(p80ISO),
            unfinishedPct: pctOfSims(base.allOffs.filter((x) => !isFinite(x)).length),
            lecP50ISO, lecP80ISO, lecP50Label: label(lecP50ISO), lecP80Label: label(lecP80ISO),
            probByDeadlinePct: pctOfSims(base.hitGoal), probLecPct: pctOfSims(base.hitLec), probAllPct: pctOfSims(base.hitAll),
            lecLateDays, allLateDays,
            next2WkndsAtTargetProbPct: pctOfSims(whatIf.hitGoal),
            next2WkndsSatLabel: wknds[0] !== undefined ? formatIsoToShort_(wknds[0]) : '', next2WkndsSunLabel: wknds[1] !== undefined ? formatIsoToShort_(wknds[1]) : '',
            p50DaysVsDeadline, poolN: { wd: s.wdPool.length, wknd: s.wkndPool.length }, lowConfidence: Math.min(s.wdPool.length, s.wkndPool.length) < 8
        },
        markov: markovOf(evalRows, stats.hitRatePct),
        xmr: xmrOf(evalRows),
        paretoLost,
        counterfactuals: {
            fixedWkndISO, fixedWkndLabel: formatIsoToShort_(fixedWkndISO),
            fixedWkndDaysEarlier: p50ISO !== null ? Math.max(0, diffDaysISO_(fixedWkndISO, p50ISO)) : 0, halfDayFloorSavedHrs: r1(halfDayFloorSavedHrs)
        },
        bayesianWknd: {
            n: wkndPcts.length, hits: wkndHits, meanPct: Math.round((alpha / (alpha + beta)) * 100),
            low90Pct: Math.round(betaQuantile_(alpha, beta, 0.05) * 100), high90Pct: Math.round(betaQuantile_(alpha, beta, 0.95) * 100)
        },
        littlesLaw: {
            revDebtHrs, avgDailyRevHrs: r2(avgDailyRevRate),
            waitDays: avgDailyRevRate > 0.05 ? r1(revDebtHrs / avgDailyRevRate) : revDebtHrs > 0 ? 99 : 0
        },
        leftToday: {
            lecHrs: Math.max(0, r1((facts.todayTargetMins - facts.todayWatchedMins) / 60)),
            revHrs: Math.max(0, r1((facts.todayRevTargetMins - facts.todayRevDoneMins) / 60))
        }
    };
}

// ---- 16_trends.ts ----
"use strict";
// Trends tab ("v1146"): day-by-day backlog ledger, EWMA load ratio, crash risk, sleep debt, 14-day forecast.
/** Backlog = plan position minus syllabus position, plus unrevised lecture hours / 3. An open, unlogged today holds yesterday's. */
function buildLedger(facts, todayISO) {
    const mainCapH = numOrDefault(facts.mainSyllabusHrs, CONFIG.DEFAULT_MAIN_SYLLABUS_HRS);
    let cumLecT = 0, cumLecA = 0, runRevVideoHrs = 0;
    const ledger = [];
    for (const r of facts.dailyRows.filter((d) => d.iso <= todayISO)) {
        const isOff = r.isDayOff;
        const isTodayOpen = r.iso === todayISO && !r.done;
        const isTodayUnlogged = isTodayOpen && r.watchedHrs <= 0.01 && r.revDoneHrs <= 0.01;
        const lecT = isOff ? 0 : r.lecTargetHrs;
        const revT = isOff ? 0 : r.revTargetHrs;
        const lecA = Math.max(0, r.creditedWatchedHrs);
        const revA = r.revDoneHrs;
        cumLecT += lecT;
        cumLecA += lecA;
        const revEnd = facts.lecByCode[r.revTill]?.endHrs;
        if (revEnd !== undefined && revEnd > runRevVideoHrs)
            runRevVideoHrs = revEnd;
        else if (revA > 0.01)
            runRevVideoHrs += revA * 3;
        const effCumLec = r.cumHrs > 0 ? r.cumHrs : cumLecA;
        const effPlanPos = r.planPos !== null && r.planPos > 0 ? r.planPos : cumLecT;
        const prev = ledger[ledger.length - 1];
        const hold = isTodayUnlogged && prev !== undefined;
        const lecBacklog = hold ? prev.lecBacklog : r1((isTodayOpen ? r.startPos : effPlanPos) - effCumLec);
        const revBacklog = hold ? prev.revBacklog : r1(Math.max(0, Math.min(effCumLec, mainCapH) - runRevVideoHrs) / 3);
        const totalBacklog = r1(lecBacklog + revBacklog);
        ledger.push({
            iso: r.iso, label: r.label, dayShort: r.dayShort, isOff, isTodayLive: isTodayUnlogged, lecTarget: lecT, revTarget: revT,
            lecActual: r1(lecA), revActual: r1(revA), totalActual: r1(lecA + revA), totalTarget: r1(lecT + revT),
            fairTarget: isOff ? 0 : r2(dayFairTgtHrs_(r)), // crash / hit ratios use the Fair Target; backlog stays Plan
            isTest: r.testHrs > 0, lecBacklog, revBacklog, totalBacklog,
            netDelta: isTodayUnlogged ? 0 : r1(totalBacklog - (prev?.totalBacklog ?? 0))
        });
    }
    return ledger;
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
const median0 = (xs) => medianOf(xs) ?? 0;
/** Wake time today, else yesterday's (an older wake never counts as today's). */
function wakeInfo(life, todayISO) {
    const td = life.today;
    let wakeMin = isNum(td?.wakeMin) ? td.wakeMin : null;
    let wakeLabel = td?.wakeLabel ?? '';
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
    const minN = 4;
    const lateAfterMin = sleepPlan_(life).wakeMin + 40;
    const hist = life.history ?? [];
    const wakeSrc = hist.length > 0 ? hist : life.recent;
    const wakeByIso = new Map(wakeSrc.flatMap((it) => (isNum(it.wakeMin) ? [[it.date, it.wakeMin]] : [])));
    const isWknd = (iso) => [0, 6].includes(isoDow_(iso));
    const days = facts.dailyRows
        .filter((d) => d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && dayFairTgtHrs_(d) > 0)
        .map((d) => ({ wknd: isWknd(d.iso), wake: wakeByIso.get(d.iso) ?? null, crash: (dayFairPct_(d) ?? 0) < CONFIG.COLLAPSE_THRESHOLD_PCT }));
    const todayWknd = isWknd(todayISO);
    const wakeKnown = wake.wakeMin !== null && !wake.wakeIsYesterday;
    const wakeLate = wakeKnown ? (wake.wakeMin ?? 0) > lateAfterMin : null;
    const pool = days.filter((x) => x.wknd === todayWknd && (!wakeKnown || (x.wake !== null && x.wake > lateAfterMin === wakeLate)));
    const crashes = pool.filter((x) => x.crash).length;
    const late = days.filter((x) => x.wake !== null && x.wake > lateAfterMin);
    const onTime = days.filter((x) => x.wake !== null && x.wake <= lateAfterMin);
    return {
        crashRiskPct: pool.length >= minN ? Math.round(((crashes + 1) / (pool.length + 2)) * 100) : null,
        crashFactors: {
            basis: pool.length >= minN ? (wakeKnown ? 'wake' : 'dayType') : 'few',
            isWeekend: todayWknd, wakeKnown, wakeLate, crashes, n: pool.length, minN,
            lateAfterMin, lateAfterLabel: formatRelMinClock_(lateAfterMin),
            lateC: late.filter((x) => x.crash).length, lateN: late.length, onC: onTime.filter((x) => x.crash).length, onN: onTime.length
        }
    };
}
/** 14 days ahead: status quo (your median day by type) vs protected Sundays. */
function forecast14(facts, todayISO, startBk, subs) {
    const tot = (xs) => xs.map((r) => r.totalActual);
    const wkdMedH = numOrDefault(median0(tot(subs.wd)), 5.2);
    const satMedH = numOrDefault(median0(tot(subs.sat)), 6.4);
    const sunMedH = subs.sun.length > 0 ? median0(tot(subs.sun)) : 1.5;
    let sq = startBk, pr = startBk;
    return facts.dailyRows.filter((r) => r.iso > todayISO).slice(0, 14).map((fr) => {
        const tgt = fr.isDayOff ? 0 : fr.lecTargetHrs + fr.revTargetHrs;
        const sqH = fr.isDayOff ? 0 : fr.dayShort === 'Sun' ? sunMedH : fr.dayShort === 'Sat' ? satMedH : wkdMedH;
        const prH = fr.isDayOff ? 0 : fr.dayShort === 'Sun' ? Math.max(sunMedH, Math.min(6.0, tgt * 0.75)) : sqH;
        sq = r1(sq + (tgt - sqH));
        pr = r1(pr + (tgt - prH));
        return { iso: fr.iso, label: fr.label, dayShort: fr.dayShort, targetHrs: r1(tgt), sqBacklog: sq, prBacklog: pr };
    });
}
function computeV1146Analytics_(facts, quant, life, todayISO) {
    const ledger = buildLedger(facts, todayISO);
    const acwrSeries = acwrSeriesOf(ledger);
    const latestAcwr = acwrSeries[acwrSeries.length - 1] ?? { acwr: 1.0, acuteHrs: 0, chronicHrs: 0 };
    // v12.8.6: today counts only once it is closed
    const todayClosed = facts.todayObj?.iso === todayISO && facts.todayObj.done;
    const studyDays = ledger.filter((r) => !r.isOff && !r.isTest && r.totalTarget > 0 && (r.iso < todayISO || todayClosed));
    const ratios = studyDays.map(ledgerRatio);
    const mar = 0.85;
    const meanRatio = ratios.length > 0 ? sum(ratios) / ratios.length : 0;
    const downDev = Math.sqrt(ratios.length > 0 ? ratios.reduce((s, x) => { const d = Math.min(0, x - mar); return s + d * d; }, 0) / ratios.length : 0);
    const crashCount = ratios.filter((x) => x < 0.5).length;
    const lastRevIdx = studyDays.map((r) => r.revActual > 0.02).lastIndexOf(true);
    // v12.8.6: days before the first "Revised till" log were never tracked; the first log day carries the opening balance
    const firstRevISO = facts.dailyRows.find((r) => r.iso <= todayISO && facts.lecByCode[r.revTill] !== undefined)?.iso ?? '';
    const revTracked = firstRevISO !== '' ? studyDays.filter((r) => r.iso >= firstRevISO) : [];
    const totOf = (k) => studyDays.reduce((s, r) => s + r[k], 0);
    const todayRow = ledger[ledger.length - 1]?.iso === todayISO ? ledger[ledger.length - 1] : undefined;
    let revPlanToDate = ledger.filter((r) => r.iso < todayISO).reduce((s, r) => s + r.revTarget, 0);
    if (todayRow && (todayClosed || todayRow.revActual >= todayRow.revTarget))
        revPlanToDate += todayRow.revTarget;
    const pcts = (xs) => xs.map((r) => ledgerRatio(r) * 100);
    const subs = {
        wd: studyDays.filter((r) => r.dayShort !== 'Sat' && r.dayShort !== 'Sun'),
        sat: studyDays.filter((r) => r.dayShort === 'Sat'),
        sun: studyDays.filter((r) => r.dayShort === 'Sun')
    };
    const hits = (xs) => xs.filter((r) => ledgerRatio(r) >= 0.9).length;
    const recentSleep = life.recent.filter((x) => isNum(x.sleepMin) && x.date >= addDaysISO_(todayISO, -6)).slice(-7);
    const sleepTarget = sleepPlan_(life).sleepMin;
    const wake = wakeInfo(life, todayISO);
    const wakeLateAfterMin = sleepPlan_(life).wakeMin + 40;
    const startBk = ledger[ledger.length - 1]?.totalBacklog ?? 0;
    const fc14 = forecast14(facts, todayISO, startBk, subs);
    const lastFc = fc14[fc14.length - 1];
    return {
        sortino: downDev > 0.01 ? r2((meanRatio - mar) / downDev) : meanRatio >= mar ? 2.0 : 0.0,
        meanRatioPct: Math.round(meanRatio * 100),
        ewmaAcwr: latestAcwr.acwr, acuteHrs: latestAcwr.acuteHrs, chronicHrs: latestAcwr.chronicHrs,
        mtbfDays: crashCount > 0 ? r1(studyDays.length / crashCount) : studyDays.length,
        crashCount, studyDayCount: studyDays.length,
        revWipWaitDays: quant.littlesLaw.waitDays, revDebtHrs: quant.littlesLaw.revDebtHrs, avgDailyRevHrs: quant.littlesLaw.avgDailyRevHrs,
        revDroughtDays: studyDays.length - 1 - lastRevIdx,
        zeroRevDays: revTracked.filter((r) => r.iso > firstRevISO && r.revActual <= 0.02).length,
        lecSpi: totOf('lecTarget') > 0.1 ? r2(totOf('lecActual') / totOf('lecTarget')) : 1.0,
        // v12.8.6: revision SPI = all revision credited (incl. the opening balance) / revision planned so far
        revSpi: revPlanToDate > 0.1 ? r2(numOrDefault(facts.revDoneHrs, totOf('revActual')) / revPlanToDate) : 1.0,
        wkdayMedPct: Math.round(median0(pcts(subs.wd))), wkdayHits: hits(subs.wd), wkdayN: subs.wd.length,
        sunMedPct: Math.round(median0(pcts(subs.sun))), sunHits: hits(subs.sun), sunN: subs.sun.length,
        ...crashRiskOf(facts, life, todayISO, wake),
        revTrackedDayCount: revTracked.length, firstRevISO,
        isTodaySunday: facts.todayObj?.dayShort === 'Sun',
        ...wake,
        wakeLate: wake.wakeMin !== null && wake.wakeMin > wakeLateAfterMin,
        wakeLateAfterLabel: formatRelMinClock_(wakeLateAfterMin),
        sleepDebt7dHrs: recentSleep.length >= 2 ? r1(recentSleep.reduce((s, x) => s + Math.max(0, sleepTarget - (x.sleepMin ?? 0)), 0) / 60) : null,
        sleepNightsLogged: recentSleep.length,
        backlogLedger: ledger.slice(-14).reverse(),
        backlogTrend14: ledger.slice(-14),
        acwrSeries14: acwrSeries.slice(-14),
        dowBars: DOW_KEYS.map((day) => {
            const sub = studyDays.filter((r) => r.dayShort === day);
            const tgts = sub.map((r) => r.totalTarget);
            return {
                day, n: sub.length, medPct: Math.round(median0(pcts(sub))),
                meanPct: sub.length > 0 ? Math.round(sum(pcts(sub)) / sub.length) : 0,
                medHrs: r1(median0(sub.map((r) => r.totalActual))), avgTarget: tgts.length > 0 ? r1(sum(tgts) / tgts.length) : 0
            };
        }),
        forecast14d: fc14,
        fcEndSqBacklog: lastFc ? lastFc.sqBacklog : startBk,
        fcEndPrBacklog: lastFc ? lastFc.prBacklog : startBk
    };
}

// ---- 17_guardrails.ts ----
"use strict";
// Sleep plan and the guardrail ladder: Recovery > Chain-Breaker > Boom-Bust > Monday Guard > always-on pace cap.
// Tonight's hard cap is the earliest active cutoff, so a higher guardrail never relaxes a stricter one.
/** v12.8.5: pace cap = wake target − sleep target − 15m wind-down (8 PM..11:59 PM); Boom-Bust −15m, Chain-Breaker −30m, Recovery −45m. */
function sleepPlan_(life) {
    const st = life?.settings;
    const pick = (v, lo, hi, dflt) => (isNum(v) && v >= lo && v <= hi ? v : dflt);
    const wakeMin = pick(st?.wakeTargetMin, 180, 600, 260);
    const sleepMin = pick(st?.sleepTargetMin, 240, 600, 360);
    const windDownMin = 15;
    const paceCapMin = clamp(wakeMin + 1440 - sleepMin - windDownMin, 1200, 1439);
    return {
        wakeMin, wakeLabel: formatRelMinClock_(wakeMin), sleepMin, windDownMin, paceCapMin,
        boomBustMin: paceCapMin - 15, chainBreakerMin: paceCapMin - 30, recoveryMin: paceCapMin - 45,
        fromSettings: typeof st?.wakeTargetMin === 'number'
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
    return m?.[1] !== undefined ? parseInt(m[1], 10) : null;
}
/** Revision-First Lock: watched teaching days run 6+ ahead of revised ones. */
function computeRevisionLock_(facts) {
    const { lectures, mainSyllabusHrs: mainCap, revisedLectureHrs: revHrs, latestCumHrs: cum } = facts;
    const main = lectures.filter((l) => !isReserveLecture_(l, mainCap));
    const unrev = main.filter((l) => l.endHrs > revHrs + 0.02 && l.startHrs < cum - 0.02);
    let watchedMaxDay = 0;
    let revisedMaxDay = teachingDayOf(facts.latestRevTill) ?? 0;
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
    const next = unrev[0];
    return {
        active: dayGap >= 6, unit: 'teaching_days', unrevisedCount: dayGap, unrevisedPartsCount: unrev.length,
        watchedMaxDay, revisedMaxDay, threshold: 6,
        nextCode: next?.code ?? '', nextLabel: next ? shortLecCode_(next.code) : '', nextTopic: firstStr(next?.topic, next?.concepts).trim(),
        revDebtMins: facts.revDebtMins
    };
}
/** HRV < 20 ms and RHR > 82 bpm on two consecutive dates (today's complete reading decides; else the pair ending yesterday). */
function recoveryOf(byDate, todayISO, cutoffMin) {
    const physio = (iso) => {
        const r = byDate[iso];
        const hrv = r?.hrvSdnnMs ?? null, rhr = r?.restingHrBpm ?? null;
        return r && hrv !== null && rhr !== null ? { date: r.date, hrv, rhr } : null;
    };
    const isCrash = (p) => p !== null && p.hrv < 20 && p.rhr > 82;
    const [d2, d1, d0] = [-2, -1, 0].map((n) => physio(addDaysISO_(todayISO, n)));
    const pair = d0 ? [d1 ?? null, d0] : [d2 ?? null, d1 ?? null];
    const days = pair.every(isCrash) ? pair.map((p) => ({ date: p.date, hrv: r1(p.hrv), rhr: Math.round(p.rhr) })) : [];
    const active = days.length > 0;
    return { active, consecutiveDays: active ? 2 : 0, days, cutoffMin, mvdRevMins: 60 };
}
/** Night-2 Chain-Breaker: today's sleep onset was past midnight, unless today was a genuine late office exit. */
function chainBreakerOf(byDate, life, todayISO, cutoffMin) {
    const todayLd = byDate[todayISO];
    const yestISO = addDaysISO_(todayISO, -1);
    const lateLine = life.settings?.lateExitMin ?? OFFICE_DLS_.NORMAL_OFF_DEP_MIN;
    const isLateExit = (ld) => {
        if (!ld)
            return false;
        const dep = lifeClockMin_(ld.officeDepartureTime);
        return ld.isLateOfficeExit === true || (dep !== null && dep > lateLine);
    };
    let shortNightStreak = 0;
    for (let iso = todayLd && todayLd.sleepMin !== null ? todayISO : yestISO;; iso = addDaysISO_(iso, -1)) {
        const s = byDate[iso]?.sleepMin;
        if (s === undefined || s === null || s >= 300)
            break;
        shortNightStreak++;
    }
    const bed = todayLd?.bedtimeRelMin ?? null;
    const todayGenuineLateOffice = isLateExit(todayLd);
    return {
        active: bed !== null && bed >= 0 && !todayGenuineLateOffice,
        lastBedtimeRelMin: bed,
        lastBedtimeLabel: bed !== null ? firstStr(todayLd?.bedtimeLabel, formatRelMinClock_(bed)) : '',
        lastBedtimeDate: bed !== null ? todayISO : '',
        wasGenuineLateOffice: isLateExit(byDate[yestISO]), todayGenuineLateOffice, shortNightStreak, cutoffMin
    };
}
/** Today's Boom-Bust, else yesterday's (same formula either side of the rollover). */
function boomBustGuard(facts, byDate, todayISO, cutoffMin) {
    const t = facts.todayObj;
    const today = t
        ? boomBustOf(dayCreditLecHrs_(t) + t.revDoneHrs, t.lecTargetHrs + t.revTargetHrs, byDate[todayISO]?.sleepMin ?? null, t.isDayOff)
        : boomBustOf(facts.todayWatchedMins / 60 + facts.todayRevDoneMins / 60, facts.todayTargetMins / 60 + facts.todayRevTargetMins / 60, byDate[todayISO]?.sleepMin ?? null, false);
    const yestISO = addDaysISO_(todayISO, -1);
    const y = facts.dailyRows.find((d) => d.iso === yestISO);
    const yest = !today && y ? boomBustOf(dayCreditLecHrs_(y) + y.revDoneHrs, y.lecTargetHrs + y.revTargetHrs, byDate[yestISO]?.sleepMin ?? null, y.isDayOff) : null;
    const hit = today ?? yest;
    return { active: hit !== null, triggerDate: today ? todayISO : yest ? yestISO : '', ratio: hit?.ratio ?? 0, sleepMin: hit?.sleepMin ?? null, cutoffMin };
}
/** Travel-safe Day Mode metadata from today's pings. */
function dayModeOf(todayLd, life, isWeekend, recoveryActive) {
    const sig = life.today;
    const libArr = firstStr(todayLd?.libraryArrivalTime, sig?.todayLibraryArrivalTime);
    const homeDep = firstStr(todayLd?.homeDepartureTime, sig?.todayHomeDepartureTime);
    const offArr = firstStr(todayLd?.officeArrivalTime, sig?.todayOfficeArrivalTime);
    const offDep = firstStr(todayLd?.officeDepartureTime, sig?.todayOfficeDepartureTime);
    const steps = todayLd?.steps ?? sig?.todaySteps ?? null;
    const confirmed = [libArr, offArr, offDep, homeDep].some((x) => x !== '') || (steps !== null && steps >= 2500);
    return {
        defaultMode: recoveryActive ? 'recovery' : 'commute', isWeekend,
        travelState: isWeekend ? 'weekend' : confirmed ? 'commute_confirmed' : 'uncertain',
        confirmedOfficeOrTravel: confirmed, hasLibraryArrivalToday: libArr !== '', todayLibraryArrivalTime: libArr,
        todayOfficeArrivalTime: offArr, hasAnyRecentLocation: sig?.hasAnyRecentLocation ?? false
    };
}
function computeGuardrails_(facts, life, todayISO) {
    const sp = sleepPlan_(life);
    const byDate = indexBy(life.recent.filter((r) => r.date !== '' && r.date <= todayISO), (r) => r.date);
    const dayShort = firstStr(facts.todayObj?.dayShort.trim(), DAY_NAMES[isoDow_(todayISO)]);
    const isWeekend = ['sat', 'sun'].includes(dayShort.toLowerCase());
    const recovery = recoveryOf(byDate, todayISO, sp.recoveryMin);
    const chainBreaker = chainBreakerOf(byDate, life, todayISO, sp.chainBreakerMin);
    const boomBust = boomBustGuard(facts, byDate, todayISO, sp.boomBustMin);
    const mondayGuard = {
        active: isWeekend, isWeekend, dayShort, bedCapLabel: formatRelMinClock_(Math.min(1410, sp.paceCapMin)), sunWakeCapLabel: '6:30 AM'
    };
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
                title: `Boom-Bust Risk (${boomBust.ratio}× target on ${((boomBust.sleepMin ?? 0) / 60).toFixed(1)}h sleep)`,
                sub: `Lock normal target + ${cap} sleep to prevent a crash.`
            }],
        [mondayGuard.active, {
                id: 'monday_guard', pill: 'MONDAY GUARD', tone: 'indigo',
                title: `Bed ≤ ${mondayGuard.bedCapLabel} · Sun wake ≤ 6:30 AM`,
                sub: 'Protects Monday from the weekend jetlag drop (4.79h / 21.9 ms).'
            }]
    ];
    const activeBanner = banners.find(([on]) => on)?.[1] ?? null;
    return {
        version: '11.1.4', priority: activeBanner?.id ?? 'pace_cap', hardCapMin, hardCapLabel: cap, sleepPlan: sp,
        activeBanner, recovery, chainBreaker, boomBust, mondayGuard, revisionLock: computeRevisionLock_(facts),
        dayMode: dayModeOf(byDate[todayISO], life, isWeekend, recovery.active),
        bedtimeDrift: { ...life.bedtime7d, weekNum: 0 }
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
"use strict";
// Coach: up to 4 cards, most urgent first. Sleep guardrails override hero-marathon orders.
const card = (c) => ({ ...c, tapeLine: c.tapeLine ?? c.copy });
function crashRiskLine_(v) {
    const f = v.crashFactors;
    if (v.crashRiskPct === null || f.n === 0)
        return '';
    const kind = (f.isWeekend ? 'weekend' : 'weekday') + (f.wakeKnown ? (f.wakeLate === true ? ' late-wake' : ' on-time') : '');
    return `Crash Risk ${v.crashRiskPct}% (${f.crashes} of ${f.n} ${kind} days crashed)`;
}
const riskSuffix = (v) => (crashRiskLine_(v) !== '' ? ' · ' + crashRiskLine_(v) : '');
function coachContext(facts, stats, q, life, g, v) {
    const t = facts.todayObj;
    const sp = sleepPlan_(life);
    const istHour = new Date(Date.now() + 5.5 * 3600000).getUTCHours();
    const isRecovery = g.recovery.active, isChainBreaker = g.chainBreaker.active;
    const isSleepRedline = (v.sleepDebt7dHrs !== null && v.sleepDebt7dHrs >= 5.0) || v.wakeLate;
    const dlsMode = t && !t.isDayOff ? t.fairMode ?? null : null;
    const dlsPlanH = t ? dayTotTgtHrs_(t) : 0, dlsFairH = t ? dayFairTgtHrs_(t) : 0, dlsDoneH = t ? dayTotScoreHrs_(t) : 0;
    const todayIso = t?.iso ?? '';
    return {
        facts, stats, q, v, g, t, sp, istHour, isRecovery, isChainBreaker, isSleepRedline, todayIso,
        sleepOverride: isRecovery || isChainBreaker || isSleepRedline,
        dlLabel: formatIsoToDayMon_(firstStr(q.deadlineISO, CONFIG.DEADLINE_ISO)) + ' + ' + formatIsoToDayMon_(firstStr(q.revDeadlineISO, q.deadlineISO, CONFIG.REV_DEADLINE_ISO)),
        nextCode: firstStr(shortLecCode_(stats.oldestUnrevCode), 'oldest chapter'),
        capLbl: g.hardCapLabel, wakeLbl: sp.wakeLabel,
        revHrs: v.revDebtHrs.toFixed(1), revDrought: v.revDroughtDays,
        probPct: q.monteCarlo.probByDeadlinePct, acwrVal: v.ewmaAcwr !== 0 ? v.ewmaAcwr : 1.0, mtbfDays: v.mtbfDays,
        waitStr: q.littlesLaw.waitDays >= 99 ? '>30d' : `${q.littlesLaw.waitDays}d`,
        daySeed: num(todayIso.slice(-2)), lecSpi: v.lecSpi !== 0 ? v.lecSpi : q.spi,
        sunTrap: v.sunN >= 2 && v.sunN - v.sunHits >= 2 && v.sunMedPct < 50,
        dlsMode, dlsPlanH, dlsFairH, dlsDoneH,
        lateOfficeBanked: dlsMode === 'late_office' && dlsDoneH >= Math.min(dlsPlanH, OFFICE_DLS_.MORNING_FLOOR_HRS) - 0.01,
        dlsOpen: t !== null && !t.done && dlsDoneH < dlsFairH - 0.01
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
function officeCards(c) {
    const { t, capLbl, dlsFairH: fair, dlsPlanH: plan, dlsDoneH: done } = c;
    const out = [];
    if (c.lateOfficeBanked && t) {
        const capLost = t.capLostHrs ?? 0; // v12.8.12: hours tonight's earlier guardrail cap took
        const split = officeRecoveryLine(c, (t.officeLostHrs ?? 0) + capLost, capLost > 0.005 ? `Cipla + tonight's ${capLbl} cap` : 'Cipla');
        const msg = `Late Cipla exit — 2:15 PM target banked, protect ${capLbl} cap.`;
        out.push(card({
            id: 'late_office_dls', trigger: 'late office (home after 8:00 PM) + 3h 45m banked', priority: 1.15,
            severity: 'WATCH', tag: 'Office DLS', commander: 'Napoleon', sleepOverride: false,
            number: `Fair ${fmtHm(fair * 60)} of plan ${fmtHm(plan * 60)} · ${fmtHm(done * 60)} banked`,
            copy: msg + (split !== '' ? ' ' + split : ''), tapeLine: msg,
            rawMath: `Fair target = 3h 45m morning floor + evening runway (home + 45m settle to ${capLbl}), capped at plan. Plan target stays for ahead/behind, worm and deadline maths.`,
            why: firstStr(split, 'Office ate the evening; the morning floor is banked.'),
            action: `Hard Call: Close books at ${capLbl}.` + (split !== '' ? ' ' + split : '')
        }));
    }
    if (c.dlsMode === 'early_office' && c.dlsOpen && t) {
        const extraMin = Math.round((fair - plan) * 60);
        const homeLbl = t.dlsHomeArrMin !== undefined ? formatRelMinClock_(t.dlsHomeArrMin) : 'early';
        out.push(card({
            id: 'early_office_runway', trigger: 'early office (home before 8:00 PM) + fair target not reached', priority: 1.7,
            severity: 'HIGH', tag: 'Office DLS', commander: 'Kobe', sleepOverride: false,
            number: `Fair ${fmtHm(fair * 60)} (plan ${fmtHm(plan * 60)} + ${fmtHm(extraMin)}) · ${fmtHm(done * 60)} done`,
            copy: `Early Cipla exit — home by ${homeLbl}, so you have ${fmtHm(extraMin)} of extra runway before ${capLbl}. Fair target today ${fmtHm(fair * 60)}, ${fmtHm((fair - done) * 60)} left.`,
            rawMath: 'Early home = extra evening runway (up to +3h, 1h per hour before 8:00 PM). Missing it counts as a miss on Form and lowers Discipline C.',
            why: 'The free runway is time you already have tonight.',
            action: `Hard Call: Use the extra ${fmtHm(extraMin)} before ${capLbl}.`
        }));
    }
    return out;
}
/** P1: Recovery Lock > Chain-Breaker > Sleep Supply Line. */
function sleepCard(c) {
    const { v, g, nextCode, capLbl, wakeLbl } = c;
    if (c.isRecovery) {
        const recoveryLbl = formatRelMinClock_(c.sp.recoveryMin);
        return card({
            id: 'recovery_guard', trigger: 'recovery.active', priority: 1.0,
            severity: 'CRITICAL', tag: 'Recovery Lock', commander: 'Hannibal', sleepOverride: true,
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
            id: 'chain_breaker', trigger: 'chainBreaker.active', priority: 1.1,
            severity: 'CRITICAL', tag: 'Chain-Breaker', commander: 'Napoleon', sleepOverride: true,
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
        id: 'wake_sunday_cliff', trigger: 'sleepDebt >= 5 || wakeLate (after wake target + 40m)', priority: 1.2,
        severity: 'CRITICAL', tag: 'Sleep Supply Line', commander: 'Goggins', sleepOverride: true,
        number: c.sunTrap ? `${v.sunHits}/${v.sunN} Sundays · ${wakePart} · ${debtPart}` : `${wakePart.charAt(0).toUpperCase() + wakePart.slice(1)} · ${debtPart}`,
        copy: `Deal with it at the Accountability Mirror: phone down at ${capLbl} tonight so you're up at ${wakeLbl}.`,
        rawMath: (risk !== '' ? risk + ' · ' : '') + (f.lateN > 0 ? `Woke after ${f.lateAfterLabel}: ${f.lateC} of ${f.lateN} days crashed vs ${f.onC} of ${f.onN} on time. ` : '') + 'Pre-learning sleep loss cuts encoding (-0.62g).',
        why: firstStr(risk, 'Late wakes are your crash days') + '.',
        action: `Hard Call: Phone down at ${capLbl} tonight so you're up at ${wakeLbl}.`
    });
}
/** P2: revision debt and drought (Kobe < Goggins < Hannibal as it ages). */
function revisionCard(c) {
    const { v, nextCode, capLbl, revHrs, revDrought: drought } = c;
    const debt = Number(revHrs);
    if (!(debt >= 4 || c.stats.oldestUnrevDays >= 3 || drought >= 3))
        return null;
    const tiers = [
        ['I never get bored with the basics.', 'Kobe'],
        ['Denial is the ultimate comfort zone.', 'Goggins'],
        ['You know how to win victory, you do not know how to use it.', 'Hannibal']
    ];
    const [lead, commander] = tiers[drought >= 7 ? 2 : drought >= 5 || debt >= 8 ? 1 : 0];
    const days = v.revTrackedDayCount;
    const gap = days > 0 ? `${v.zeroRevDays} of ${days} days you watched lectures and skipped revision.` : `Lectures ran while revision stalled for ${drought} days.`;
    const order = !c.sleepOverride ? `Open ${nextCode} first, no new lectures.`
        : c.isRecovery ? `Your single hour today goes to ${nextCode}, zero lectures.` : `Bank 45m on ${nextCode}, then sleep at ${capLbl}.`;
    const copy = `${lead} ${gap} ${order}`;
    const spis = `Lecture SPI ${c.lecSpi} vs Revision SPI ${v.revSpi}`;
    return card({
        id: 'rev_aging', trigger: 'oldestUnrevDays >= 3 || revDebtHrs >= 4', priority: 2.0,
        severity: debt >= 8 || drought >= 4 ? 'CRITICAL' : 'HIGH', tag: 'Revision Debt', commander, sleepOverride: c.sleepOverride,
        number: `${revHrs}h unrevised · ${drought}d zero`, copy,
        rawMath: `${spis} · Queue wait ${c.waitStr}` + (c.sleepOverride ? ' · Aligned to P1 sleep cutoff.' : ` · Oldest unrevised: ${nextCode}.`),
        why: `${spis} (${v.zeroRevDays}/${days} days had 0h revision).`,
        action: 'Hard Call: ' + order
    });
}
/** P3: recurring Sunday collapse (folded into the sleep card when that one already shows it). */
function sundayCard(c) {
    const { v, capLbl, nextCode } = c;
    if (!c.sunTrap || (c.isSleepRedline && !c.isRecovery && !c.isChainBreaker))
        return null;
    const vs = `Sundays median ${v.sunMedPct}% vs weekdays ${v.wkdayMedPct}%`;
    return card({
        id: 'sunday_trap', trigger: 'sunMisses >= 2 && sunMedPct < 50', priority: 2.4,
        severity: v.sunHits === 0 && v.sunN >= 3 ? 'CRITICAL' : 'HIGH', tag: 'Sunday Trap', commander: 'Hannibal', sleepOverride: c.sleepOverride,
        number: `${v.sunHits}/${v.sunN} Sundays hit (${v.sunMedPct}%)`,
        copy: `You know how to win victory, you do not know how to use it. ${v.sunHits}/${v.sunN} Sundays hit (${v.sunMedPct}% vs ${v.wkdayMedPct}% weekday). Lock ${capLbl} tonight and open ${nextCode} first thing Sunday.`,
        rawMath: vs + riskSuffix(v) + '.', why: vs + '.',
        action: `Hard Call: Lock ${capLbl} tonight and start ${nextCode} first thing Sunday.`
    });
}
/** P4: Surge Cap (lectures + revision >= target + 2h), else Boom-Bust watch. */
function surgeCard(c) {
    const { t, g, capLbl, acwrVal, mtbfDays } = c;
    const done = t ? dayCreditLecHrs_(t) + t.revDoneHrs : 0;
    const tgt = t ? dayTotTgtHrs_(t) : 0;
    if (t && !t.isDayOff && tgt > 0 && done >= tgt + CONFIG.SURGE_CAP_HRS) {
        const over = (done - tgt).toFixed(1);
        return card({
            id: 'surge_cap', trigger: 'today lectures + revision >= target + 2h', priority: 2.2,
            severity: 'HIGH', tag: 'Surge Cap', commander: 'Napoleon', sleepOverride: c.sleepOverride,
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
        id: 'boom_bust', trigger: 'boomBust.active', priority: 2.3,
        severity: 'HIGH', tag: 'Boom-Bust', commander: 'Napoleon', sleepOverride: c.sleepOverride,
        number: `Boom-Bust watch (${g.boomBust.ratio}x on ${((g.boomBust.sleepMin ?? 0) / 60).toFixed(1)}h sleep)`,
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
        id: 'new_100', trigger: 'weekday_evening_zero_logged', priority: 1.8,
        severity: 'HIGH', tag: 'New 100%', commander: 'Goggins', sleepOverride: false,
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
            id: 'tcpi_forecast', trigger: 'probByDeadline < 85% || tcpi > 100%', priority: 3.0,
            severity: probPct < 60 ? 'HIGH' : 'WATCH', tag: 'Deadline Math', commander: probPct < 60 ? 'Kobe' : 'Napoleon', sleepOverride: c.sleepOverride,
            number: `${probPct}% odds · ${dlLabel}`, copy: `${lead} ${order}`,
            rawMath: `Lectures P50: ${lecP50} · All done P50: ${p50} · 14d forecast ${signed(v.fcEndSqBacklog)} status quo vs ${signed(v.fcEndPrBacklog)} if weekends hold (SPI ${q.spi}).`,
            why: `Lectures P50: ${lecP50} · All done P50: ${p50} · SPI ${q.spi}.`,
            action: 'Hard Call: ' + order
        });
    }
    const even = c.daySeed % 2 === 0;
    return card({
        id: 'pace_lock', trigger: 'on_track', priority: 4.5,
        severity: 'WATCH', tag: 'Pace Lock', commander: even ? 'Kobe' : 'Goggins', sleepOverride: c.sleepOverride,
        number: `${probPct}% odds · ${dlLabel} · on pace`,
        copy: `${even ? "Job's not finished." : "I'm haunted by my future goals, not my past failures."} Hold the ${capLbl} cutoff tonight and open ${nextCode} at ${wakeLbl} tomorrow.`,
        rawMath: `P50: ${p50} · Lecture SPI ${c.lecSpi} · Revision SPI ${v.revSpi}${riskSuffix(v)}.`,
        why: `Pace clears ${dlLabel} without heroics (P50: ${p50}).`,
        action: `Hard Call: Hold ${capLbl} tonight and open ${nextCode} at ${wakeLbl}.`
    });
}
/** P7: workload cadence (EWMA ACWR) and crash cycle, unless a surge card already speaks. */
function cadenceCard(c) {
    const { v, acwrVal, mtbfDays } = c;
    const acwr = `EWMA ACWR ${acwrVal.toFixed(2)}`;
    const isOverload = acwrVal > 1.5;
    const isLowMtbf = v.crashCount > 0 && mtbfDays < 7;
    const peril = 'The moment of greatest peril is the moment of victory.';
    return card({
        id: 'acwr_pulse', trigger: 'ewma_acwr_check', priority: isOverload ? 2.1 : 4.0,
        severity: isOverload ? 'HIGH' : 'WATCH', tag: 'Cadence', commander: 'Napoleon', sleepOverride: c.sleepOverride,
        number: isOverload ? `${acwr} · Overload` : isLowMtbf ? `Crashing every ${mtbfDays} days` : `${acwr} · MTBF ${mtbfDays}d`,
        copy: isOverload ? `${peril} Pull back inside 0.8-1.3 ACWR tomorrow before a fatigue cliff hits.`
            : isLowMtbf ? `${peril} Drop the 10h spikes and do 6.5h two days straight.`
                : "I'm a carthorse when it comes to work. Keep stacking clean days inside the 0.8-1.3 band.",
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
            id: 'sleep_anchor', trigger: 'sleep_anchor', priority: 5.5,
            severity: 'WATCH', tag: 'Sleep Cutoff', commander: 'Napoleon', sleepOverride: c.sleepOverride,
            number: 'Sleep cutoff · ' + capLbl, copy: sleepMsg,
            rawMath: `7d sleep debt ${v.sleepDebt7dHrs !== null ? `${v.sleepDebt7dHrs}h` : 'untracked'} · Last wake ${firstStr(v.wakeLabel, 'untracked')}.`,
            why: 'Guarding bedtime protects tomorrow morning.', action: `Hard Call: Close books at ${capLbl}.`
        }),
        card({
            id: 'rev_rhythm', trigger: 'rev_rhythm', priority: 6.0,
            severity: 'WATCH', tag: 'Revision Queue', commander: 'Kobe', sleepOverride: c.sleepOverride,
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
        id: 'day_off_rest', trigger: 'today.isDayOff', priority: 0.5,
        severity: 'WATCH', tag: 'Planned Off', commander: 'Napoleon', sleepOverride: false,
        number: `Planned off day · ${c.dlLabel} at ${c.probPct}%`,
        copy: `Recharge cleanly today. Keep tonight's ${capLbl} bedtime so tomorrow opens on time at ${wakeLbl}.`,
        tapeLine: `Planned off day. Hold ${capLbl} bedtime for tomorrow's ${wakeLbl} start.`,
        rawMath: `Day off = Y excluded from streak & crash metrics · Next up: ${c.nextCode}.`,
        why: 'Planned off day.', action: `Hard Call: Protect tonight's ${capLbl} bedtime.`
    });
}
function computeCoach_(facts, stats, quant, life, g, v) {
    const c = coachContext(facts, stats, quant, life, g, v);
    const cards = [...officeCards(c), sleepCard(c), revisionCard(c), sundayCard(c), surgeCard(c), new100Card(c), paceCard(c)]
        .filter((x) => x !== null);
    if (!cards.some((x) => x.id === 'surge_cap' || x.id === 'boom_bust'))
        cards.push(cadenceCard(c));
    cards.push(...anchorCards(c).slice(0, Math.max(0, 3 - cards.length)));
    if (c.t?.isDayOff === true)
        cards.unshift(dayOffCard(c));
    return cards.sort((a, b) => a.priority - b.priority).slice(0, 4);
}

// ---- 19_discipline.ts ----
"use strict";
// Discipline Index and the personal before/after experiment.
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
    const total = sum(u);
    if (total <= 1e-9)
        return { C: 0, gini: 0 };
    if (u.length === 1)
        return { C: u[0] ?? 0, gini: 0 };
    let absDiff = 0;
    for (const a of u)
        for (const b of u)
            absDiff += Math.abs(a - b);
    const gini = absDiff / (2 * u.length * total);
    return { C: clamp(1 - gini, 0, 1), gini };
}
/** Lagging: days with backlog > 0.5h (lectures behind + revision behind) and the longest such run. */
function backlogRuns(win, revBehind) {
    let days = 0, run = 0, maxRun = 0;
    for (const d of win) {
        const lecBehind = d.aheadHrs !== null ? Math.max(0, -d.aheadHrs) : Math.max(0, (d.planPos ?? 0) - d.cumHrs);
        if (lecBehind + (revBehind[d.iso] ?? 0) > 0.5) {
            days++;
            maxRun = Math.max(maxRun, ++run);
        }
        else
            run = 0;
    }
    return { days, maxRun };
}
/** 0-100 over the last 28 study days: Consistency 40 + Discipline 35 (anti-cramming) + Lagging 25. */
function computeDisciplineIndex_(facts, todayISO) {
    const win = facts.dailyRows.filter((d) => d.iso !== '' && d.iso <= todayISO && !(d.iso === todayISO && !d.logged && !d.done) &&
        !d.isDayOff && !(d.testHrs > 0) && d.dataTrust !== 'error' && dayTotTgtHrs_(d) > 0).slice(-28);
    const n = win.length;
    if (n === 0)
        return { score: 0, n: 0, windowMax: 28, C: 0, D: 0, L: 0, ptsC: 0, ptsD: 0, ptsL: 0, gini: 0, surgeShare: 0, daysInBacklog: 0, maxBacklogRun: 0 };
    const acts = win.map(disciplineActual);
    // v12.8.11: C on the Fair Target; D and L stay on the Plan Target
    const { C, gini } = consistencyOf(win.map((d, i) => clamp(dayFairTgtHrs_(d) > 0 ? (acts[i] ?? 0) / dayFairTgtHrs_(d) : 0, 0, 1)));
    // D (anti-cramming): 1 − EWMA0.15(surge over target) / EWMA0.15(actual)
    const alpha = 0.15;
    let ewmaSurge = 0, ewmaAct = 0;
    win.forEach((d, i) => {
        const a = acts[i] ?? 0, surge = Math.max(0, a - dayTotTgtHrs_(d));
        ewmaSurge = i === 0 ? surge : alpha * surge + (1 - alpha) * ewmaSurge;
        ewmaAct = i === 0 ? a : alpha * a + (1 - alpha) * ewmaAct;
    });
    const surgeShare = ewmaAct > 1e-9 ? ewmaSurge / ewmaAct : 0;
    const D = ewmaAct > 1e-9 ? clamp(1 - surgeShare, 0, 1) : 0;
    const bk = backlogRuns(win, revBehindByIso(facts, todayISO));
    const L = clamp(1 - 0.5 * (bk.days / n) - 0.5 * (bk.maxRun / n), 0, 1);
    return {
        score: clamp(Math.round(40 * C + 35 * D + 25 * L), 0, 100), n, windowMax: 28,
        C: r3(C), D: r3(D), L: r3(L), ptsC: r1(40 * C), ptsD: r1(35 * D), ptsL: r1(25 * L),
        gini: r3(gini), surgeShare: r3(surgeShare), daysInBacklog: bk.days, maxBacklogRun: bk.maxRun
    };
}
const toDayFilter = (v) => {
    const s = str(v).toLowerCase();
    return s === 'wd' || s === 'wknd' ? s : 'all';
};
function tCdf_(t, df) {
    const tail = 0.5 * betaInc_(df / 2, 0.5, df / (df + t * t));
    return t >= 0 ? 1 - tail : tail;
}
function tQuantile_(p, df) {
    let lo = 0, hi = 200;
    for (let i = 0; i < 100; i++) {
        const mid = (lo + hi) / 2;
        if (tCdf_(mid, df) < p)
            lo = mid;
        else
            hi = mid;
    }
    return (lo + hi) / 2;
}
function experimentWindow(rows, filter, asOfISO) {
    const excl = { offDays: 0, testDays: 0, unloggedDays: 0, futureDays: 0, revOnlyDays: 0 };
    const eligible = [];
    for (const d of rows) {
        if ((filter === 'wknd' && d.dayType === 'wd') || (filter === 'wd' && d.dayType !== 'wd'))
            continue;
        if (d.iso > asOfISO)
            excl.futureDays++;
        else if (d.isDayOff)
            excl.offDays++;
        else if (d.testHrs > 0)
            excl.testDays++;
        else if (!d.logged)
            excl.unloggedDays++;
        else {
            if (d.isRevOnlyWin)
                excl.revOnlyDays++;
            eligible.push(d);
        }
    }
    return { eligible, excl };
}
function experimentSummary(rows) {
    const n = rows.length;
    if (n === 0)
        return { n: 0, meanHrs: 0, sd: 0, hitPct: 0, revDays: 0, meanRevHrs: 0 };
    const vals = rows.map(dayTotCreditHrs_);
    const mean = sum(vals) / n;
    const variance = n > 1 ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (n - 1) : 0;
    const hits = rows.filter((d) => (dayFairPct_(d) ?? 0) >= CONFIG.HIT_THRESHOLD_PCT).length; // v12.8.11 Fair
    return {
        n, meanHrs: r2(mean), sd: r2(Math.sqrt(variance)), hitPct: Math.round((hits / n) * 100),
        revDays: rows.filter((d) => d.revDoneHrs > 0.01).length, meanRevHrs: r2(rows.reduce((s, d) => s + d.revDoneHrs, 0) / n)
    };
}
/** v12.8.6: Welch t (not z = 1.645) for the 90% range on small samples. */
function welchCi90(pre, post, delta) {
    if (!(pre.n > 1 && post.n > 1))
        return null;
    const va = (pre.sd * pre.sd) / pre.n, vb = (post.sd * post.sd) / post.n;
    const se = Math.sqrt(va + vb);
    let tCrit = 1.645;
    if (se > 0) {
        const df = Math.pow(va + vb, 2) / ((va * va) / (pre.n - 1) + (vb * vb) / (post.n - 1));
        if (isFinite(df) && df > 0)
            tCrit = tQuantile_(0.95, df);
    }
    return [r2(delta - tCrit * se), r2(delta + tCrit * se)];
}
function computeExperiment_(facts, exp, todayISO) {
    const win = Math.max(3, exp.windowDays);
    const preStart = addDaysISO_(exp.startISO, -win), postEnd = addDaysISO_(exp.startISO, win - 1);
    const preCls = experimentWindow(facts.dailyRows.filter((d) => d.iso >= preStart && d.iso < exp.startISO), exp.dayFilter, todayISO);
    const postCls = experimentWindow(facts.dailyRows.filter((d) => d.iso >= exp.startISO && d.iso <= postEnd), exp.dayFilter, todayISO);
    const pre = experimentSummary(preCls.eligible), post = experimentSummary(postCls.eligible);
    const deltaHrs = r2(post.meanHrs - pre.meanHrs);
    const ci90 = welchCi90(pre, post, deltaHrs);
    const verdict = pre.n < 3 || post.n < 3 ? 'TOO EARLY (n < 3)'
        : ci90 && ci90[0] > 0 ? `HIGHER LECTURE HRS (+${deltaHrs}h/d)`
            : ci90 && ci90[1] < 0 ? `LOWER LECTURE HRS (${deltaHrs}h/d)` : 'INCONCLUSIVE (CI crosses 0)';
    return {
        id: exp.id, name: exp.name, startISO: exp.startISO, windowDays: win, dayFilter: exp.dayFilter,
        outcomeMeasured: 'Credited lecture hrs & >=90% lecture-target hit rate (observational, not causal)',
        exclusions: { pre: preCls.excl, post: postCls.excl }, pre, post, deltaHrs, deltaHitPct: post.hitPct - pre.hitPct,
        ci90, lowSampleWarning: pre.n < 7 || post.n < 7, verdict
    };
}

// ---- 20_life.ts ----
"use strict";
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
const spanMin = (a, b) => (a !== null && b !== null && b > a ? b - a : null);
const isWeekdayIso = (iso) => isWeekdayDow(isoDow_(iso));
function lifeContext(facts, life, todayISO) {
    const hist = life.history ?? [];
    return {
        facts, life, todayISO, hist, sp: sleepPlan_(life), settings: life.settings ?? null,
        byDate: indexBy(hist.filter((h) => h.date !== ''), (h) => h.date),
        rowByIso: indexBy(facts.dailyRows, (d) => d.iso),
        lateExitMin: life.settings?.lateExitMin ?? OFFICE_DLS_.NORMAL_OFF_DEP_MIN
    };
}
const phoneOn = (c, iso) => c.byDate[addDaysISO_(iso, 1)]?.phonePrevMin ?? null;
/** One day's Time Audit (raw parts; the browser does the live clock maths). */
function timeAuditOf(c, iso) {
    const { facts, settings } = c;
    const isToday = iso === c.todayISO;
    const t = c.byDate[iso], row = c.rowByIso[iso];
    // v12.8.12: shared gap hours (same as Form); v12.8.11: the need uses the Fair Target
    const studyMin = row ? Math.round((dayCreditLecHrs_(row) + Math.max(0, row.revDoneHrs)) * 60) : isToday ? Math.round(facts.todayWatchedMins + facts.todayRevDoneMins) : 0;
    const targetMin = row ? Math.round(dayFairTgtHrs_(row) * 60) : isToday ? Math.round(facts.todayTargetMins + facts.todayRevTargetMins) : 0;
    const offDep = lifeClockMin_(t?.offDep), trainLeave = lifeClockMin_(t?.trainLeave);
    // v12.8.16: the day's Train Ping leave time replaces the Settings library_plan_end when present
    const planStart = lifeClockMin_(settings?.libraryPlanStart), planEnd = trainLeave ?? lifeClockMin_(settings?.libraryPlanEnd);
    const la = lifeClockMin_(t?.libArr);
    return {
        date: iso, wakeMin: t?.wakeMin ?? null,
        capMin: isToday && facts.tonightCapMin !== undefined ? facts.tonightCapMin : c.sp.paceCapMin,
        sleepMin: t && isNum(t.sleepMin) && t.sleepMin > 0 ? Math.round(t.sleepMin) : null,
        pings: { homeDep: t?.homeDep ?? '', libArr: t?.libArr ?? '', libDep: t?.libDep ?? '', offArr: t?.offArr ?? '', offDep: t?.offDep ?? '', homeArr: t?.homeArr ?? '' },
        trainLeave: trainLeave !== null ? t?.trainLeave ?? '' : '',
        studyMin, targetMin, leftMin: Math.max(0, targetMin - studyMin), isPlannedOff: row?.isDayOff ?? false,
        travelMin: lifeTravelMin_(t), officeMin: spanMin(lifeClockMin_(t?.offArr), offDep), libMin: spanMin(la, lifeClockMin_(t?.libDep)),
        libPlanMin: spanMin(planStart, planEnd), libDeltaMin: la !== null && planStart !== null ? la - planStart : null,
        lateExitMin: c.lateExitMin, lateByMin: offDep !== null && offDep > c.lateExitMin ? offDep - c.lateExitMin : 0,
        settleMin: OFFICE_DLS_.SETTLE_MIN, planMin: row ? Math.round((row.lecTargetHrs + row.revTargetHrs) * 60) : targetMin,
        fairMode: row?.fairMode ?? null, libPlanStartMin: planStart, libPlanEndMin: planEnd, isWeekday: isWeekdayIso(iso)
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
        const h = c.byDate[d.iso], hrs = dayTotCreditHrs_(d), tgt = dayFairTgtHrs_(d);
        return {
            iso: d.iso, dow: isoDow_(d.iso), hrs, tgt, crash: hrs < tgt * (CONFIG.COLLAPSE_THRESHOLD_PCT / 100),
            wake: h?.wakeMin ?? null, steps: h?.steps ?? null, office: (h?.offArr ?? '') !== '', library: (h?.libArr ?? '') !== '', phone: phoneOn(c, d.iso)
        };
    });
}
const LEVER_MIN_N = 5;
function lever(s) {
    const aMed = medianOf(s.a.map((x) => x.hrs)), bMed = medianOf(s.b.map((x) => x.hrs));
    const crashPct = (set) => (set.length > 0 ? Math.round((100 * set.filter((x) => x.crash).length) / set.length) : null);
    const ready = s.extra.ready ?? (s.a.length >= 1 && s.b.length >= 1);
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
    const pingOfficeDays = wk.filter((x) => x.office).length;
    const usePings = pingOfficeDays >= LEVER_MIN_N;
    const firstPing = wk.filter((x) => x.office).reduce((m, x) => (m === '' || x.iso < m ? x.iso : m), '');
    const byPing = (x) => usePings && firstPing !== '' && x.iso >= firstPing;
    const isOffice = (x) => (byPing(x) ? x.office : x.office || (x.steps !== null && x.steps >= 4000));
    const known = wk.filter((x) => byPing(x) || x.office || x.steps !== null);
    const t = c.byDate[c.todayISO];
    const todayOffice = (t?.offArr ?? '') !== '' || (!usePings && t !== undefined && isNum(t.steps) && t.steps >= 4000);
    return lever({
        key: 'home', label: 'Home vs Office weekdays', aLabel: 'Home', bLabel: 'Office', a: known.filter((x) => !isOffice(x)), b: known.filter(isOffice),
        extra: { method: usePings ? 'pings' : 'steps', officePingDays: pingOfficeDays, todaySide: isWeekdayIso(c.todayISO) && todayOffice ? 'b' : null }
    });
}
function leversOf(c, days, todayWake) {
    const wk = days.filter((x) => isWeekdayDow(x.dow));
    const libA = wk.filter((x) => x.library), libB = wk.filter((x) => !x.library);
    const ph = days.filter((x) => x.phone !== null);
    const phMed = medianOf(ph.map((x) => x.phone ?? 0));
    const phLo = phMed === null ? [] : ph.filter((x) => (x.phone ?? 0) <= phMed), phHi = phMed === null ? [] : ph.filter((x) => (x.phone ?? 0) > phMed);
    const enough = (a, b) => a.length >= LEVER_MIN_N && b.length >= LEVER_MIN_N;
    return [
        lever({
            key: 'wake', label: 'Wake ≤4:30 AM vs after 5:00 AM', aLabel: '≤4:30', bLabel: '>5:00',
            a: days.filter((x) => x.wake !== null && x.wake <= 270), b: days.filter((x) => x.wake !== null && x.wake > 300),
            extra: { todaySide: todayWake === null ? null : todayWake <= 270 ? 'a' : todayWake > 300 ? 'b' : null }
        }),
        homeLever(c, wk),
        lever({
            key: 'weekday', label: 'Weekday vs Weekend', aLabel: 'Weekday', bLabel: 'Weekend', a: wk, b: days.filter((x) => !isWeekdayDow(x.dow)),
            extra: { todaySide: isWeekdayIso(c.todayISO) ? 'a' : 'b' }
        }),
        lever({
            key: 'library', label: 'Library ROI (weekdays)', aLabel: 'Library', bLabel: 'No library', a: libA, b: libB,
            extra: { ready: enough(libA, libB), todaySide: (c.byDate[c.todayISO]?.libArr ?? '') !== '' ? 'a' : null }
        }),
        lever({
            key: 'phone', label: 'Screen-Time Tax', aLabel: 'Lighter phone days', bLabel: 'Heavier phone days', a: phLo, b: phHi,
            extra: { ready: enough(phLo, phHi), splitMin: phMed !== null ? Math.round(phMed) : null, todaySide: null }
        })
    ];
}
/** Last 7 calendar days (today included while open). */
function lifeLast7(c) {
    return [6, 5, 4, 3, 2, 1, 0].map((k) => {
        const iso = addDaysISO_(c.todayISO, -k);
        const d = c.rowByIso[iso], h = c.byDate[iso];
        const bed = h?.bedtimeRelMin ?? null, phone = phoneOn(c, iso);
        return {
            iso, dow: isoDow_(iso), isToday: iso === c.todayISO, wakeMin: h?.wakeMin ?? null,
            sleepMin: h && isNum(h.sleepMin) ? Math.round(h.sleepMin) : null,
            // v12.8.20: the night before (sleep onset on this date's row); bedRelMin < 0 = before midnight
            bedRelMin: bed !== null ? Math.round(bed) : null, bedtimeLabel: bed !== null ? formatRelMinClock_(bed) : '',
            phoneMin: phone !== null ? Math.round(phone) : null, travelMin: lifeTravelMin_(h),
            afmHrs: d ? r1(dayTotCreditHrs_(d)) : null, tgtHrs: d ? r1(d.lecTargetHrs + d.revTargetHrs) : null,
            fairTgtHrs: d ? r1(dayFairTgtHrs_(d)) : null, dls: Boolean(d?.fairMode), isOff: d?.isDayOff ?? false
        };
    });
}
/** Body & Focus extras: HRV and RHR vs the 6-month baseline, social jetlag. */
function lifeBody(c) {
    const { hist, todayISO } = c;
    const base = c.life.baseline ?? null;
    const baseRhr = base?.rhr ?? null, baseHrv = base?.hrv ?? null;
    const past = hist.filter((h) => h.date <= todayISO);
    const recentH = past.filter((h) => h.date > addDaysISO_(todayISO, -7));
    const rhr7 = meanOf(recentH.map((h) => h.restingHrBpm)), hrv7 = meanOf(recentH.map((h) => h.hrvSdnnMs));
    const lastHrv = [...past].reverse().find((h) => h.hrvSdnnMs !== null), lastRhr = [...past].reverse().find((h) => h.restingHrBpm !== null);
    const mids = past.filter((h) => h.date > addDaysISO_(todayISO, -28))
        .flatMap((h) => { const mid = sleepMid(h.bedtimeRelMin, h.wakeMin); return mid !== null ? [{ iso: h.date, mid }] : []; });
    const jet = socialJetlagFromMids_(mids);
    return {
        hrv: lastHrv ? { date: lastHrv.date, value: r1(lastHrv.hrvSdnnMs ?? 0) } : null,
        rhr: lastRhr ? { date: lastRhr.date, value: Math.round(lastRhr.restingHrBpm ?? 0) } : null,
        hrv7: hrv7 !== null ? r1(hrv7) : null, rhr7: rhr7 !== null ? r1(rhr7) : null, n7: recentH.length,
        baseRhr, baseHrv, baseFrom: base?.fromISO ?? '', baseTo: base?.toISO ?? '',
        rhrDelta: baseRhr !== null && rhr7 !== null ? Math.round(rhr7 - baseRhr) : null,
        hrvPct: baseHrv !== null && baseHrv !== 0 && hrv7 !== null ? Math.round(((hrv7 - baseHrv) / baseHrv) * 100) : null,
        jetlagHrs: jet.hrs, jetlagFreeN: jet.freeN, jetlagWorkN: jet.workN, jetlagBaseHrs: base?.jetlag.hrs ?? null,
        showJetlag: [5, 6].includes(isoDow_(todayISO)) && jet.hrs !== null && jet.hrs > 1.5
    };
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
        if (d.iso <= todayISO) {
            planRev += d.revTargetHrs;
            plan.push(r1(Math.min(mainHrs, d.planPos ?? 0) + Math.min(revTotal, planRev)));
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
        lecDeadlineIdx: lecIdx, target: r1(mainHrs + revTotal), plan, actual, required, requiredEnd: required[required.length - 1]?.v ?? null
    };
}

// ---- 21_modes.ts ----
"use strict";
// Saved UI modes (today's day mode + the planner scenario), the personal experiment, and the weekend mode switch.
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
    const buffer = Number(sc.bkBufferPct), nrrDays = intOf(sc.nrrDays);
    return {
        mode: optionOf(sc.mode ?? 'normal', SCENARIOS) ?? 'normal',
        bkFromIso: isoOrEmpty(sc.bkFromIso), bkToIso: isoOrEmpty(sc.bkToIso),
        bkBufferPct: isFinite(buffer) ? clamp(Math.round(buffer), 0, 150) : 0,
        bkRatioMode: optionOf(sc.bkRatioMode, ['current', 'equal', 'custom']) ?? 'current',
        bkWdL: optNum(sc.bkWdL, 0, 16), bkSatL: optNum(sc.bkSatL, 0, 16), bkSunL: optNum(sc.bkSunL, 0, 16),
        bkWdR: optNum(sc.bkWdR, 0, 10), bkSatR: optNum(sc.bkSatR, 0, 10), bkSunR: optNum(sc.bkSunR, 0, 10),
        nrrMode: optionOf(sc.nrrMode, ['both', 'lectures', 'revision']) ?? 'both',
        nrrDays: isFinite(nrrDays) ? clamp(nrrDays, 1, 60) : 10,
        bkWtWd: optNum(sc.bkWtWd, 0, 10), bkWtSat: optNum(sc.bkWtSat, 0, 10), bkWtSun: optNum(sc.bkWtSun, 0, 10),
        nrrDateIso: isoOrEmpty(sc.nrrDateIso), nrrTargetPct: optNum(sc.nrrTargetPct, 0, 100),
        updatedAt: str(sc.updatedAt).slice(0, 40)
    };
}
/** Any stored or posted shape -> a valid UiModes. A day mode only counts for the study day it was set on. */
function normalizeUiModes_(raw, todayISO) {
    const src = isObj(raw) ? raw : {};
    const dm = isObj(src.dayMode) ? src.dayMode : null;
    const mode = dm ? optionOf(dm.mode, DAY_MODES) : undefined;
    const iso = dm ? str(dm.iso).trim() : '';
    const rev = intOf(src.rev);
    return {
        rev: isFinite(rev) && rev >= 0 ? rev : 0,
        dayMode: mode !== undefined && isValidCalendarIso_(iso) && iso === todayISO ? { mode, iso } : null,
        scenario: normalizeScenario(isObj(src.scenario) ? src.scenario : {})
    };
}
function readUiModes_(todayISO) {
    try {
        return normalizeUiModes_(readJsonProp('UI_MODES_JSON'), todayISO);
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
    assertClientAuthorized_(payload);
    invalidateAppStateCache_();
    return withScriptLock('Busy saving modes — please retry in a moment.', () => {
        const todayISO = getCurrentStudyDayISO_();
        let existing;
        try {
            existing = normalizeUiModes_(readJsonProp('UI_MODES_JSON'), todayISO);
        }
        catch (e) {
            recordOnEditError_(e, 'saveUiModes');
            throw new Error('Stored UI_MODES_JSON is corrupted (refusing silent overwrite).');
        }
        const next = { rev: existing.rev + 1, dayMode: existing.dayMode, scenario: { ...existing.scenario } };
        const posted = hasOwn(payload, 'dayMode') ? postedDayMode(payload, todayISO) : null;
        if (posted && !posted.stale)
            next.dayMode = posted.dayMode;
        const updatedAt = new Date().toISOString();
        const sc = payload.scenario;
        const hasScenarioObj = hasOwn(payload, 'scenario') && isObj(sc);
        if (hasScenarioObj)
            next.scenario = { ...next.scenario, ...sc, updatedAt };
        else if (hasOwn(payload, 'scenarioMode')) {
            const sm = firstStr(str(payload.scenarioMode), 'normal').trim().toLowerCase();
            if (optionOf(sm, SCENARIOS) === undefined)
                throw new Error('Invalid scenarioMode: ' + sm);
            next.scenario = { ...next.scenario, mode: sm, updatedAt };
        }
        const stale = posted?.stale === true;
        if (stale && !hasScenarioObj && !hasOwn(payload, 'scenarioMode'))
            return { ok: true, todayISO, staleDayModeIgnored: true, uiModes: existing };
        const uiModes = normalizeUiModes_(next, todayISO);
        props().setProperty('UI_MODES_JSON', JSON.stringify(uiModes));
        return { ok: true, todayISO, staleDayModeIgnored: stale, uiModes };
    });
}
// ----- Personal experiment (one at a time, Script Property ACTIVE_EXPERIMENT_JSON) -----
function readActiveExperiment_() {
    try {
        const p = readJsonProp('ACTIVE_EXPERIMENT_JSON');
        if (!isObj(p) || str(p.startISO) === '')
            return null;
        return {
            id: firstStr(str(p.id), 'exp_1'), name: firstStr(str(p.name), 'Personal Experiment'), startISO: str(p.startISO),
            windowDays: numOrDefault(p.windowDays, 14), dayFilter: toDayFilter(p.dayFilter)
        };
    }
    catch {
        return null;
    }
}
function saveExperiment(payload) {
    if (!isObj(payload))
        throw new Error('Invalid experiment payload.');
    assertClientAuthorized_(payload);
    invalidateAppStateCache_();
    const name = str(payload.name).trim().slice(0, 80);
    const startISO = str(payload.startISO).trim();
    if (name === '')
        throw new Error('Experiment name is required.');
    if (!isValidCalendarIso_(startISO))
        throw new Error('Valid start date (YYYY-MM-DD) is required.');
    const exp = {
        id: firstStr(str(payload.id), 'exp_' + String(Date.now())), name, startISO,
        windowDays: clamp(numOrDefault(payload.windowDays, 14), 3, 30), dayFilter: toDayFilter(payload.dayFilter)
    };
    withScriptLock('Busy saving experiment — please retry.', () => props().setProperty('ACTIVE_EXPERIMENT_JSON', JSON.stringify(exp)));
    return getAppState(payload);
}
function clearExperiment(payload) {
    assertClientAuthorized_(payload);
    invalidateAppStateCache_();
    withScriptLock('Busy clearing experiment — please retry.', () => props().deleteProperty('ACTIVE_EXPERIMENT_JSON'));
    return getAppState(payload);
}
// ----- v12.8.21: 1-tap weekend mode (Sat/Sun rows): wfh = override 5h lectures / 0h revision; off = Day off Y -----
const WEEKEND_WRITES = {
    wfh: { ovLec: 5, ovRev: 0, dayOff: '' }, off: { ovLec: '', ovRev: '', dayOff: 'Y' }, normal: { ovLec: '', ovRev: '', dayOff: '' }
};
/** setDayMode(payload) or the older setDayMode(targetISO, mode, auth). */
function weekendPayload(a1, a2, a3) {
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
function setDayMode(a1, a2, a3) {
    const p = weekendPayload(a1, a2, a3);
    assertClientAuthorized_(p);
    const mode = optionOf(p.mode, ['normal', 'wfh', 'off']);
    if (mode === undefined)
        throw new Error('Invalid weekend mode: ' + str(p.mode).trim().toLowerCase());
    const targetISO = firstStr(str(p.targetISO), str(p.iso), getCurrentStudyDayISO_()).trim();
    if (!isValidCalendarIso_(targetISO))
        throw new Error('Invalid date: ' + targetISO);
    const notWeekend = 'Weekend mode switch only applies to Saturday or Sunday rows.';
    if (isWeekdayDow(isoDow_(targetISO)))
        throw new Error(notWeekend);
    invalidateAppStateCache_();
    return withScriptLock(null, () => {
        const g = readDaily(getAfmSpreadsheet_());
        const hit = datedRows(g).find((x) => x.iso === targetISO);
        if (!hit)
            throw new Error(`No row for ${targetISO} in Daily Plan — add the date row first.`);
        const day = txt(cellAt(hit.row, g.col.day)).toLowerCase();
        if (day !== '' && !day.startsWith('sat') && !day.startsWith('sun'))
            throw new Error(notWeekend);
        const w = WEEKEND_WRITES[mode];
        const colOr = (c, dflt) => (c >= 0 ? c : dflt) + 1; // S, AF, AG when headers are missing
        g.sheet.getRange(hit.r + 1, colOr(g.col.ovLec, 31)).setValue(w.ovLec);
        g.sheet.getRange(hit.r + 1, colOr(g.col.ovRev, 32)).setValue(w.ovRev);
        g.sheet.getRange(hit.r + 1, colOr(g.col.dayOff, 18)).setValue(w.dayOff);
        SpreadsheetApp.flush();
        invalidateAppStateCache_();
        return { ok: true, targetISO, mode };
    });
}

// ---- 22_save.ts ----
"use strict";
// End-of-day save (also Rain Day and Undo). Guarded by: the PIN, a yesterday..today write window, per-row revision
// numbers (Undo never erases another device's newer save), a 10-ID mutation log (lost-ack retries) and a clock check.
function parseSave(p) {
    const kind = Boolean(p.isUndo) ? 'undo' : Boolean(p.isRain) ? 'rain' : 'log';
    return {
        kind, raw: p, targetISO: str(p.targetISO), stopLecRaw: str(p.stopLec), stopLec: str(p.stopLec).trim(),
        stopTime: str(p.stopTime).trim(), revTill: str(p.revisedTill).trim(), notes: str(p.notes),
        isDone: Boolean(p.isDone), isRain: Boolean(p.isRain), clientTs: Number(p.clientTs ?? 0), clientMutId: str(p.clientMutationId).trim()
    };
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
    const lastTs = Math.min(Number(lastTsRaw ?? 0), serverNow);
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
    if (s.stopTime !== '') {
        const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.stopTime);
        const [h, mi, se] = m ? [Number(m[1]), Number(m[2]), m[3] !== undefined ? Number(m[3]) : 0] : [-1, -1, -1];
        if (!m || h > 23 || mi > 59 || se > 59 || h < 0)
            throw new Error('Invalid stopTime format (expected H:MM or HH:MM:SS with 00-59 min/sec): ' + s.stopTime.slice(0, 30));
    }
    if (lectures.length === 0)
        return;
    const known = new Set(lectures.map((l) => l.code));
    if (s.stopLec !== '' && !known.has(s.stopLec))
        throw new Error('Unknown lecture code: ' + s.stopLec.slice(0, 40));
    if (s.revTill !== '' && !known.has(s.revTill))
        throw new Error('Unknown revision lecture code: ' + s.revTill.slice(0, 40));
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
    const done = s.isDone ? 'Yes' : '';
    switch (s.kind) {
        case 'undo':
            return {
                dayOff: s.isRain ? 'Y' : '', stopLec: sanitizeSheetText_(s.stopLec, 40),
                stopTime: s.stopLec !== '' ? sanitizeSheetText_(firstStr(s.stopTime, '00:00:00'), 16) : '',
                revTill: sanitizeSheetText_(s.revTill, 40), done, notes: sanitizeSheetText_(s.notes, 500)
            };
        case 'rain':
            return { dayOff: 'Y', done: '', notes: sanitizeSheetText_(rainNote(s.notes.trim()), 500) };
        case 'log': {
            const w = { dayOff: prior.isRain && s.stopLec === '' ? 'Y' : '', done, notes: sanitizeSheetText_(s.notes, 500) };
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
    }
}
/** Per-row bookkeeping in Script Properties: client time, row revision and the last 10 mutation IDs. */
function saveKeys(iso) {
    return { ts: 'LAST_SAVE_TS_' + iso, rev: 'LAST_SAVE_REV_' + iso, mut: 'LAST_MUT_ID_' + iso, mutList: 'LAST_MUT_IDS_' + iso };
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
    assertClientAuthorized_(payload);
    invalidateAppStateCache_();
    return withScriptLock(null, () => {
        const s = parseSave(payload);
        const ss = getAfmSpreadsheet_();
        const g = readDaily(ss);
        const ref = resolveSaveRow(g, s);
        assertSaveWindow(ref.iso, Boolean(payload.allowHistoricalEdit));
        const k = saveKeys(ref.iso);
        const currentRev = prop(k.rev).trim();
        const mutIds = committedMutIds(k);
        if (s.clientMutId !== '' && mutIds.includes(s.clientMutId)) {
            // Lost-ack retry: report, never re-write. currentRev only when this mutation is still the latest (Undo safety).
            const isLatest = prop(k.mut).trim() === s.clientMutId;
            return { ...getAppState(payload), lastWriteMeta: { targetISO: ref.iso, rowRevision: currentRev, isLatestRevision: isLatest, superseded: !isLatest, clientMutationId: s.clientMutId, deduplicated: true, alreadyCommitted: true } };
        }
        if (s.kind === 'undo' && currentRev !== '' && str(payload.expectedRowRevision).trim() !== currentRev) {
            throw new Error(`UNDO_CONFLICT: a newer save exists for ${formatIsoToShort_(ref.iso)} from another device. Refresh first.`);
        }
        if (s.kind !== 'undo' && isStaleClientSave_(props().getProperty(k.ts), s.clientTs, Date.now())) {
            throw new Error(`Conflict: a newer save already exists for ${formatIsoToShort_(ref.iso)} from another device. Please refresh first.`);
        }
        const checkBackwards = s.kind === 'log' && !Boolean(payload.confirmBackwards) && s.stopLecRaw !== '';
        const checkCodes = s.kind !== 'rain' && (s.stopLec !== '' || s.revTill !== '');
        const lectures = checkBackwards || checkCodes ? readLectures_(ss) : [];
        if (checkBackwards)
            assertNotBackwards(g, ref.r + 1, s, indexBy(lectures, (l) => l.code));
        const prior = priorSnapshotOf(g, ref);
        if (s.kind !== 'rain')
            assertSaveFields(s, lectures);
        const writes = saveWrites(s, prior);
        for (const key of SAVE_COLS) {
            const v = writes[key], c = g.col[key];
            if (v !== undefined && c >= 0)
                g.sheet.getRange(ref.r + 1, c + 1).setValue(v);
        }
        SpreadsheetApp.flush();
        const nextRev = String(Math.max(Date.now(), numOrDefault(currentRev, 0) + 1));
        if (s.clientTs > 0)
            props().setProperty(k.ts, String(Math.min(s.clientTs, Date.now())));
        props().setProperty(k.rev, nextRev);
        if (s.clientMutId !== '') {
            props().setProperty(k.mut, s.clientMutId);
            props().setProperty(k.mutList, JSON.stringify([...mutIds, s.clientMutId].slice(-10)));
        }
        return { ...getAppState(payload), lastWriteMeta: { targetISO: ref.iso, rowRevision: nextRev, clientMutationId: s.clientMutId, priorSnapshot: prior } };
    });
}

// ---- 23_state.ts ----
"use strict";
// App state: read the workbook once, compute every view, cache for 3 min. Friends (no PIN) get a whitelisted copy.
function readHealthMeta_() {
    let handlers = [];
    try {
        handlers = ScriptApp.getProjectTriggers().map((t) => t.getHandlerFunction());
    }
    catch {
        handlers = []; // no trigger scope in this context
    }
    const raw = prop('LAST_ONEDIT_ERROR').trim();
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
        version: CONFIG.VERSION, apiKeyEnabled: isApiKeyEnabled_(), lastOnEditError,
        autoCloseInstalled: handlers.some((f) => f === 'autoCloseDay' || f === 'autoCloseDay_'),
        weeklyBackupInstalled: handlers.some((f) => f === 'weeklyBackupCsv' || f === 'weeklyBackupCsv_'),
        lastBackupISO: prop('LAST_BACKUP_ISO'), lastAutoCloseTs: prop('LAST_AUTOCLOSE_TS')
    };
}
/** Lectures from the 6h cache, else the Lectures tab. */
function readLectures_(ss) {
    try {
        const cached = JSON.parse(firstStr(cache().get(CONFIG.CACHE_KEY_LECS), 'null'));
        if (cached && cached.length > 0)
            return cached;
    }
    catch {
        // a broken cache entry is re-read below
    }
    const sheet = getSheet_(ss, SHEETS.LECTURES);
    const rows = Math.min(sheet.getLastRow(), 220), cols = Math.min(sheet.getLastColumn(), 14);
    const lectures = parseLectures_(rows > 0 && cols > 0 ? sheet.getRange(1, 1, rows, cols).getValues() : []);
    const json = JSON.stringify(lectures);
    if (json.length < 95000)
        cache().put(CONFIG.CACHE_KEY_LECS, json, 21600);
    return lectures;
}
function readSheetData_(ss, forceFresh = false) {
    let plan = { ...CONFIG.DEFAULT_PLAN };
    try {
        plan = readSummary(ss).plan;
    }
    catch (e) {
        recordOnEditError_(e, 'readSheetData Summary');
    }
    const lectures = readLectures_(ss);
    const todayISO = getCurrentStudyDayISO_();
    return {
        plan, lectures, dailyVals: readDaily(ss).vals, healthMeta: readHealthMeta_(), activeExperiment: readActiveExperiment_(),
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
    const facts = buildDailyFacts_(lectures, raw.dailyVals, todayISO, plan);
    applyOfficeFairTargets_(facts, life); // v12.8.11: Fair Target (DLS) stamped once; Plan Target untouched
    // v12.8.12: guardrails first (facts + Life Data only); tonight's cap then re-clamps today's Fair Target for every view
    const guardrails = computeGuardrails_(facts, life, todayISO);
    applyGuardrailCapToFair_(facts, life, guardrails.hardCapMin, todayISO);
    const match = computeMatch_(facts, todayISO);
    const stats = computeStats_(facts, match, todayISO, plan);
    const quant = computeQuantStats_(facts, stats, todayISO, plan);
    const v1146 = computeV1146Analytics_(facts, quant, life, todayISO);
    let lifeTab;
    try {
        lifeTab = computeLife_(facts, life, todayISO);
    }
    catch (e) {
        lifeTab = { error: errMsg(e) };
    }
    let worm = null;
    try {
        worm = computeWorm_(facts, stats.goal, todayISO);
    }
    catch {
        worm = null;
    }
    const { history: _fullHistory, ...lifeData } = life; // full history stays on the server
    const warn = lastOnEditWarning(raw.healthMeta.lastOnEditError);
    if (warn)
        facts.warnings.push(warn);
    const t = facts.todayObj;
    const lm = match.liveMatch;
    return {
        version: CONFIG.VERSION, subjectId: CONFIG.SUBJECT_ID, todayISO,
        deadlineISO: firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO), revDeadlineISO: firstStr(plan.revDeadlineISO, CONFIG.REV_DEADLINE_ISO), planConfig: plan,
        config: {
            version: CONFIG.VERSION, subjectId: CONFIG.SUBJECT_ID, activePhase: CONFIG.ACTIVE_PHASE, rolloverHourIST: CONFIG.ROLLOVER_HOUR_IST,
            revRatio: CONFIG.REV_RATIO, surgeCapHrs: CONFIG.SURGE_CAP_HRS, weights: CONFIG.WEIGHTS, phaseWeights: PHASE_WEIGHTS, plan,
            defaultMainSyllabusHrs: CONFIG.DEFAULT_MAIN_SYLLABUS_HRS
        },
        outOfPlanRange: facts.outOfPlanRange, warnings: facts.warnings, health: { ...raw.healthMeta, warningCount: facts.warnings.length },
        todayLabel: t ? t.label : formatIsoToShort_(todayISO), todayDayShort: t?.dayShort ?? '',
        todaySheetRow: facts.todayRowIdx, todayTargetMins: facts.todayTargetMins, todayWatchedMins: facts.todayWatchedMins,
        todayRevDoneMins: facts.todayRevDoneMins, todayRevTargetMins: facts.todayRevTargetMins,
        todayDone: t?.done ?? false, todayIsRain: t?.isRainExplicit ?? false, todayIsPlannedOff: t?.isPlannedOff ?? false,
        todayWeekendMode: t?.weekendMode ?? null, todayStopLec: t?.stopLec ?? '', todayStopTimeHrs: t && t.stopLec !== '' ? t.stopTimeHrs : 0,
        todayRevTill: t?.revTill ?? '', latestStopLec: facts.latestStopLec, latestStopTimeHrs: facts.latestStopTimeHrs,
        prevRevLectureHrs: r2(facts.prevRevLectureHrs), todayNotes: t?.notes ?? '', todayWhatToWatch: t?.whatToWatch ?? '',
        todayPlanPos: t ? t.planPos : facts.latestCumHrs, todayStartPos: t ? t.startPos : facts.basePrevCumHrs,
        offDates: facts.offDates, testDates: facts.testDates, basePrevCumHrs: facts.basePrevCumHrs,
        overall: {
            totalVideoHrs: r2(facts.totalVideoHrs), mainSyllabusHrs: r2(facts.mainSyllabusHrs), plannedRevHrs: r1(numOrDefault(facts.plannedRevHrs, 72)),
            watchedHrs: r2(facts.latestCumHrs), aheadHrs: r2(facts.latestAheadHrs), revisedTillCode: facts.latestRevTill,
            revisedLectureHrs: r2(facts.revisedLectureHrs), revDoneHrs: r2(facts.revDoneHrs), revDebtMins: facts.revDebtMins,
            daysElapsed: Math.max(1, facts.daysElapsed), daysOffRemaining: facts.daysOffRemaining, wins: match.wins, played: match.liveChapterIdx
        },
        liveMatch: {
            id: lm.id, chapter: lm.chapter, opp: lm.opp, code: lm.code, target: lm.target, hrs: lm.hrs,
            runs: Math.max(0, Math.round((facts.latestCumHrs - lm.startHrs) * 6)), wickets: match.matchWickets, oversDec: match.matchOversDec,
            totalOversDec: lm.hrs, innings: match.matchInnings, fow: match.fow, weekBalls: match.weekBalls
        },
        studyStats: { ...stats, worm, perfTier: quant.forecastLabel, quant }, quantStats: quant,
        coachCards: computeCoach_(facts, stats, quant, life, guardrails, v1146), v1146,
        experiment: raw.activeExperiment ? computeExperiment_(facts, raw.activeExperiment, todayISO) : null,
        lifeData, life: lifeTab, disciplineIndex: computeDisciplineIndex_(facts, todayISO), guardrails, uiModes: raw.uiModes,
        fixtures: facts.chapters, lectures
    };
}
// ----- Friend view = WHITELIST: a new field stays private until it is added to one of these lists -----
// Never add: lifeData, todayNotes, guardrails, disciplineIndex, coachCards, or any sleep/wake/HR/HRV field.
const PUBLIC_STATE_FIELDS_ = [
    'version', 'subjectId', 'todayISO', 'deadlineISO', 'revDeadlineISO', 'planConfig', 'config', 'outOfPlanRange',
    'todayLabel', 'todayDayShort', 'todaySheetRow', 'todayTargetMins', 'todayWatchedMins',
    'todayRevDoneMins', 'todayRevTargetMins', 'todayDone', 'todayIsRain', 'todayIsPlannedOff', 'todayWeekendMode',
    'todayStopLec', 'todayStopTimeHrs', 'todayRevTill', 'latestStopLec', 'latestStopTimeHrs',
    'prevRevLectureHrs', 'todayWhatToWatch', 'todayPlanPos', 'todayStartPos', 'offDates', 'testDates',
    'basePrevCumHrs', 'overall', 'liveMatch', 'studyStats', 'quantStats', 'experiment', 'uiModes', 'fixtures', 'lectures'
];
const PUBLIC_V1146_FIELDS_ = [
    'sortino', 'meanRatioPct', 'ewmaAcwr', 'acuteHrs', 'chronicHrs', 'mtbfDays', 'crashCount',
    'studyDayCount', 'revWipWaitDays', 'revDebtHrs', 'avgDailyRevHrs', 'revDroughtDays', 'zeroRevDays',
    'lecSpi', 'revSpi', 'wkdayMedPct', 'wkdayHits', 'wkdayN', 'sunMedPct', 'sunHits', 'sunN',
    'isTodaySunday', 'backlogLedger', 'backlogTrend14', 'acwrSeries14', 'dowBars', 'forecast14d', 'fcEndSqBacklog', 'fcEndPrBacklog'
];
const PUBLIC_HEALTH_FIELDS_ = ['version', 'autoCloseInstalled', 'weeklyBackupInstalled', 'apiKeyEnabled', 'lastBackupISO', 'lastAutoCloseTs'];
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
    // v12.8.12: friends see only that a day was adjusted, never why (office vs a health guardrail)
    for (const x of records(isObj(src.studyStats) ? src.studyStats.last7Days : null))
        if (Boolean(x.fairMode))
            x.fairMode = 'dls';
    for (const x of [...records(v1146.backlogLedger), ...records(v1146.backlogTrend14)])
        delete x.fairTarget;
    const warnings = records(src.warnings).filter((w) => str(w.code) !== 'onedit_error').map((w) => pickFields_(w, PUBLIC_WARNING_FIELDS_));
    return {
        ...pickFields_(src, PUBLIC_STATE_FIELDS_), v1146, warnings,
        health: { ...pickFields_(src.health, PUBLIC_HEALTH_FIELDS_), lastOnEditError: '', warningCount: warnings.length },
        lifeData: null, life: null, guardrails: null, disciplineIndex: null, todayNotes: '', coachCards: [], readOnly: true
    };
}
function cachedAppState(key, studyISO) {
    try {
        const parsed = JSON.parse(firstStr(cache().get(key), 'null'));
        return parsed?.todayISO === studyISO ? parsed : null;
    }
    catch {
        return null;
    }
}
/** The app state for the caller: full with the PIN (forceFresh skips both caches), else the friend view. */
function getAppState(authArg) {
    const studyISO = getCurrentStudyDayISO_();
    const reqKey = extractApiKey_(authArg);
    const isAuthed = reqKey !== '' && verifyApiKey_(reqKey);
    if (isAuthed)
        REQUEST_AUTHED_ = true;
    const view = (s) => (isAuthed ? s : sanitizePublicAppState_(s));
    const forceFresh = isAuthed && isObj(authArg) && Boolean(authArg.forceFresh);
    const key = appStateCacheKey(studyISO);
    const hit = forceFresh ? null : cachedAppState(key, studyISO);
    if (hit)
        return view(hit);
    const state = computeAppState_(readSheetData_(getAfmSpreadsheet_(), forceFresh), studyISO);
    const json = JSON.stringify(state);
    if (json.length <= 95000)
        cache().put(key, json, APP_STATE_CACHE_TTL_SEC_);
    return view(state);
}

// ---- 24_web.ts ----
"use strict";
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
    const last = trend[trend.length - 1];
    const bkTot = last ? r1(last.totalBacklog) : null, bkRev = last ? r1(last.revBacklog) : null;
    const top = isAuthed ? s.coachCards[0] : undefined; // friends never get coach cards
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
        sleepMin: isAuthed && isNum(s.lifeData.today?.sleepMin) ? Math.round(s.lifeData.today.sleepMin) : null,
        screenTimeMin: isAuthed && isNum(s.lifeData.today?.screenTimeMin) ? Math.round(s.lifeData.today.screenTimeMin) : null,
        hrvMs: isAuthed ? s.lifeData.yesterdayHrv?.value ?? null : null, rhrBpm: isAuthed ? s.lifeData.latestHr?.value ?? null : null,
        weekDays: trend.slice(-7).map((r) => ({
            day: r.dayShort.slice(0, 3), iso: r.iso, actualH: r1(r.totalActual), targetH: r1(r.totalTarget),
            pct: r.totalTarget > 0 ? Math.round((r.totalActual / r.totalTarget) * 100) : 0, isOff: r.isOff, isToday: r.iso === s.todayISO
        })),
        crashRiskPct: isAuthed ? v.crashRiskPct : null, sleepDebt7dHrs: isAuthed ? v.sleepDebt7dHrs : null,
        coachTop: top
            ? { level: top.severity === 'CRITICAL' ? 'alert' : top.severity === 'HIGH' ? 'warn' : 'info', title: firstStr(top.number, top.tag), msg: firstStr(top.copy, top.tapeLine) }
            : null,
        revDroughtDays: v.revDroughtDays, wakeLabel: isAuthed ? v.wakeLabel : '', backlogTotalHrs: bkTot,
        backlogRevSharePct: bkTot !== null && bkTot > 0 && bkRev !== null ? clamp(Math.round((bkRev / bkTot) * 100), 0, 100) : 0
    };
}
function doGet(e) {
    const q = e?.parameter;
    if (q?.api === '1') {
        const reqKey = firstStr(q.k, q.key).trim();
        const isAuthed = reqKey !== '' && verifyApiKey_(reqKey);
        const state = getAppState({ apiKey: isAuthed ? reqKey : '' });
        return ContentService.createTextOutput(JSON.stringify(widgetPayload(state, isAuthed))).setMimeType(ContentService.MimeType.JSON);
    }
    return HtmlService.createTemplateFromFile('Index')
        .evaluate()
        .setTitle('AFM WC 27')
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
const RPC_ = {
    getAppState, saveEndOfDay, saveUiModes, saveExperiment, clearExperiment, setDayMode
};
/** POST {fn, args}: the allowlisted RPCs. Errors are masked as 'Request failed.' unless the caller holds the PIN. */
function doPost(e) {
    const reply = (body) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
    try {
        REQUEST_AUTHED_ = false;
        const body = e?.postData?.contents;
        const raw = typeof body === 'string' ? body : '';
        if (raw.trim() === '')
            throw new Error('Missing POST body.');
        const parsed = JSON.parse(raw);
        const fn = isObj(parsed) && typeof parsed.fn === 'string' ? parsed.fn.trim() : '';
        const args = isObj(parsed) && Array.isArray(parsed.args) ? parsed.args : [];
        const handler = hasOwn(RPC_, fn) ? RPC_[fn] : undefined;
        if (!handler)
            throw new Error('Forbidden RPC function: ' + firstStr(fn, '(empty)'));
        return reply({ ok: true, data: handler(...args) });
    }
    catch (err) {
        console.error(err);
        const msg = errMsg(err);
        const shown = msg.startsWith('Read-only mode: owner PIN required.') || msg.startsWith('Too many failed PIN attempts') || REQUEST_AUTHED_;
        return reply({ ok: false, error: shown ? msg : 'Request failed.' });
    }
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
    const parsed = readJsonProp('UI_MODES_JSON');
    if (parsed === null)
        return;
    const clean = normalizeUiModes_(parsed, todayISO);
    if (isObj(parsed) && Boolean(parsed.dayMode) && !clean.dayMode)
        props().setProperty('UI_MODES_JSON', JSON.stringify({ ...clean, rev: clean.rev + 1 }));
}
/** Yesterday is closed as Done only if a lecture or revision was logged (and it was not an off day). */
function autoMarkYesterdayDone(ss, endedISO) {
    const g = readDaily(ss);
    const { col } = g;
    if (col.date < 0 || col.done < 0)
        return;
    const hit = datedRows(g).find((x) => x.iso === endedISO);
    if (!hit)
        return;
    const lecH = cellAt(hit.row, col.lecHrs) ?? 0, revH = cellAt(hit.row, col.revHrs) ?? 0;
    if (isSheetErrorVal_(lecH) || isSheetErrorVal_(revH)) {
        recordOnEditError_(new Error(`Sheet formula error on ${endedISO} blocked autoCloseDay Done check.`), '1 AM run');
        return;
    }
    const isOff = isY(cellAt(hit.row, col.dayOff)) || (num(lecH) <= 0 && num(revH) <= 0);
    const hasLog = txt(cellAt(hit.row, col.stopLec)) !== '' || txt(cellAt(hit.row, col.revTill)) !== '';
    if (!isOff && hasLog && txt(cellAt(hit.row, col.done)) === '') {
        g.sheet.getRange(hit.r + 1, col.done + 1).setValue('Yes');
        SpreadsheetApp.flush();
    }
}
/** 1:00 AM IST: lock past targets, stamp the run, prune a stale day mode, auto-close yesterday. */
function autoCloseDay_() {
    invalidateAppStateCache_();
    const ss = getAfmSpreadsheet_();
    const todayISO = getCurrentStudyDayISO_();
    try {
        lockPastPlanTargets_(ss, todayISO, { caller: 'autoCloseDay' });
        props().deleteProperty('LAST_ONEDIT_ERROR');
    }
    catch (err) {
        recordOnEditError_(err, '1 AM run');
    }
    props().setProperty('LAST_AUTOCLOSE_TS', new Date().toISOString());
    try {
        tryScriptLock(() => { recordOnEditError_(new Error('autoCloseDay modes lock timeout — stale dayMode prune skipped.'), '1 AM modes prune'); }, () => { pruneStaleDayMode(todayISO); });
    }
    catch (e) {
        recordOnEditError_(e, '1 AM modes prune');
    }
    // v11.1.4: exactly yesterday's study day, even if the trigger fires late
    tryScriptLock(() => { recordOnEditError_(new Error('autoCloseDay Done lock timeout — please verify yesterday Done? status.'), '1 AM run'); }, () => { autoMarkYesterdayDone(ss, addDaysISO_(todayISO, -1)); });
}
const csvCell = (s) => {
    return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Monday 2 AM: the Daily Plan as CSV into Drive. */
function weeklyBackupCsv_() {
    const daily = getSheet_(getAfmSpreadsheet_(), SHEETS.DAILY);
    const csv = daily.getDataRange().getDisplayValues().map((row) => row.map(csvCell).join(',')).join('\n');
    const todayISO = getCurrentStudyDayISO_();
    const folders = DriveApp.getFoldersByName(CONFIG.BACKUP_FOLDER);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(CONFIG.BACKUP_FOLDER);
    folder.createFile('AFM_Daily_Plan_' + todayISO + '.csv', csv, MimeType.CSV);
    props().setProperty('LAST_BACKUP_ISO', todayISO);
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
    for (const sh of getAfmSpreadsheet_().getSheets()) {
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
    const sh = getSheet_(getAfmSpreadsheet_(), SHEETS.DAILY);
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
        const [dH, eH, fH, ac] = [row[3], row[4], row[5], row[28]];
        if (isSheetErrorVal_(ac) || typeof dH !== 'number' || typeof eH !== 'number' || typeof fH !== 'number')
            issues.push(`I3 err/non-num row ${i + 5}`);
        else if (Math.abs(dH + eH + num(ac) - fH) > 0.001)
            issues.push(`I5 sum mismatch row ${i + 5}`);
    }
    Logger.log(`Invariant issues: ${issues.length}${issues.length > 0 ? ' -> ' + issues.join('; ') : ' (CLEAN)'}`);
    return { ok: issues.length === 0, issues };
}
function runLiveAudits() {
    assertOwnerOnly_();
    auditErrorSweep_();
    auditInvariants_();
}
