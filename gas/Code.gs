/**
- AFM World Cup Tracker — Google Apps Script Engine (Code.gs · v12.8.22)
- Bound to: AFM Daily Plan (1x) Google Sheet
 */

const SUBJECT_PROFILES = {
  AFM: {
    id: 'AFM',
    name: 'CA Final AFM',
    sheets: {
      SUMMARY: 'Summary',
      DAILY: 'Daily Plan',
      LECTURES: 'Lectures',
      CHAPTER_MAP: 'Chapter Map',
      LOCK_BACKUP: 'Lock backup'
    },
    revRatio: 3,
    mainSyllabusEndLec: 'Amend_IRRM',
    // v12.8.6: the goal lives with the subject (a later subject brings its own). These are only fallbacks:
    // the Summary tab ("Hard deadline", "Revision deadline", weekday/Sat/Sun hours) always wins.
    goal: { deadlineISO: '2026-12-31', revDeadlineISO: '2027-01-05' },
    defaultPlan: { wdLec: 4.0, satLec: 6.25, sunLec: 5.0, wdRev: 1.0, satRev: 2.75, sunRev: 3.0, newHoursFromISO: '2026-11-30' },
    opponents: [
      { id: 1,  chapterKey: 'Portfolio',      chapter: 'Portfolio Mgmt',          opp: 'New Zealand',  code: 'NZL', color: '#111827', lastLec: 'Amend_PM',      specialist: false, tier: 'A' },
      { id: 2,  chapterKey: 'Mutual Funds',   chapter: 'Mutual Funds + VaR',      opp: 'Sri Lanka',    code: 'SL',  color: '#1d4ed8', lastLec: 'Amend_MF',      specialist: false, tier: 'B' },
      { id: 3,  chapterKey: 'Valuation',      chapter: 'Valuation of Securities', opp: 'South Africa', code: 'RSA', color: '#15803d', lastLec: 'Amend_VoS',     specialist: false, tier: 'A' },
      { id: 4,  chapterKey: 'Business',       chapter: 'Business Valuation',      opp: 'Zimbabwe',     code: 'ZIM', color: '#b91c1c', lastLec: 'Amend_BV',      specialist: false, tier: 'B' },
      { id: 5,  chapterKey: 'Mergers',        chapter: 'Mergers & Restructuring', opp: 'Pakistan',     code: 'PAK', color: '#166534', lastLec: 'Amend_Mergers', specialist: false, tier: 'A' },
      { id: 6,  chapterKey: 'Capital',        chapter: 'Adv Capital Budgeting',   opp: 'West Indies',  code: 'WI',  color: '#7f1d1d', lastLec: 'Amend_ACB',     specialist: false, tier: 'B' },
      { id: 7,  chapterKey: 'Forex',          chapter: 'Forex Exposure & Risk',   opp: 'Australia',    code: 'AUS', color: '#ca8a04', lastLec: 'Amend_Forex',   specialist: true,  tier: 'A' },
      { id: 8,  chapterKey: 'IFM',            chapter: 'Intl Financial Mgmt',     opp: 'Bangladesh',   code: 'BAN', color: '#047857', lastLec: 'Amend_IFM',     specialist: false, tier: 'B' },
      { id: 9,  chapterKey: 'Derivatives',    chapter: 'Derivatives Analysis',    opp: 'England',      code: 'ENG', color: '#dc2626', lastLec: 'Amend_Deriv',   specialist: true,  tier: 'A' },
      { id: 10, chapterKey: 'Interest Rate',  chapter: 'Interest Rate Risk Mgmt', opp: 'Afghanistan',  code: 'AFG', color: '#1e40af', lastLec: 'Amend_IRRM',    specialist: false, tier: 'B' },
      { id: 11, chapterKey: 'Theory',         chapter: 'Theory + AI Qs (Bonus)',  opp: 'Ireland',      code: 'IRE', color: '#15803d', lastLec: 'AI Qs Part 3',  specialist: false, tier: 'C' }
    ]
  }
};

const ACTIVE_SUBJECT = SUBJECT_PROFILES.AFM;
const SHEET_NAMES = ACTIVE_SUBJECT.sheets;
const OPPONENTS = ACTIVE_SUBJECT.opponents;

const PHASE_WEIGHTS = {
  R1_LECTURES: { label: 'R1 · Lectures + 3:1 Rev',    lec: 35, sched: 25, rev: 20, nmt: 20, practice: 0  },
  R2_PRACTICE: { label: 'R2 · Full Practice + LDR',   lec: 0,  sched: 20, rev: 35, nmt: 15, practice: 30 },
  R3_MOCKS:    { label: 'R3 · Timed Mocks + Errors',  lec: 0,  sched: 15, rev: 25, nmt: 15, practice: 45 },
  R4_SPRINT:   { label: 'R4 · 1.5-Day Revision Lock', lec: 0,  sched: 10, rev: 50, nmt: 10, practice: 30 }
};

const CONFIG = {
  VERSION: '12.8.22',
  SUBJECT_ID: ACTIVE_SUBJECT.id,
  ACTIVE_PHASE: 'R1_LECTURES',
  DEADLINE_ISO: ACTIVE_SUBJECT.goal.deadlineISO,        // lectures finish line (Summary "Hard deadline")
  REV_DEADLINE_ISO: ACTIVE_SUBJECT.goal.revDeadlineISO, // 3:1 revision finish line (Summary "Revision deadline")
  DEFAULT_TOTAL_VIDEO_HRS: 259.46,
  DEFAULT_MAIN_SYLLABUS_HRS: 246.07,
  TZ: 'Asia/Kolkata',
  ROLLOVER_HOUR_IST: 1,
  REV_RATIO: ACTIVE_SUBJECT.revRatio,
  REV_MINS_PER_3HRS: 60,
  SURGE_CAP_HRS: 2.0,
  HIT_THRESHOLD_PCT: 90,
  COLLAPSE_THRESHOLD_PCT: 50,
  WEIGHTS: { lec: 35, sched: 25, rev: 20, nmt: 20 },
  MAX_DAILY_ROWS: 300,
  CACHE_KEY_LECS: 'afm_lecs_v5',
  BACKUP_FOLDER: 'AFM_WC27_Backups',
  DEFAULT_PLAN: Object.assign({}, ACTIVE_SUBJECT.defaultPlan, {
    deadlineISO: ACTIVE_SUBJECT.goal.deadlineISO,
    revDeadlineISO: ACTIVE_SUBJECT.goal.revDeadlineISO
  })
};
const REV_MINS_PER_3HRS = CONFIG.REV_MINS_PER_3HRS;

const ALLOWED_INCLUDES_ = { Styles: true, AppScript: true };

function include(filename) {
  const name = String(filename || '').trim();
  if (!ALLOWED_INCLUDES_[name]) throw new Error('Forbidden include target.');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/**
- v11.1.4 (F-01): Prevent Google Sheets formula injection on text cells written via setValue(s)
- and cap untrusted string length. Leading =, +, -, @, tab, or CR gets prefixed with a single quote.
 */
function sanitizeSheetText_(val, maxLen) {
  let s = String(val == null ? '' : val);
  if (typeof maxLen === 'number' && maxLen > 0 && s.length > maxLen) {
    s = s.slice(0, maxLen);
  }
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

/**
- v11.1.4 (F-07): Validate real calendar YYYY-MM-DD dates (rejects impossible dates like 2026-02-30).
 */
function isValidCalendarIso_(s) {
  const str = String(s || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const p = str.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.getUTCFullYear() === p[0] && (d.getUTCMonth() + 1) === p[1] && d.getUTCDate() === p[2];
}

/**
- v11.1.5 (F1): Detect Google Sheets formula error tokens so they never silently coerce to 0 / Planned Off.
 */
function isSheetErrorVal_(val) {
  if (typeof val !== 'string') return false;
  return /^#(?:N\/A|VALUE!|REF!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)$/i.test(val.trim());
}

function shortLecCode_(code) {
  return String(code || '').replace(/^Amend_/i, 'A_');
}

function safeTimingEqual_(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa.length || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

/**
- Fix 1: Fail-closed API key verification.
- Returns false if PropertiesService is unavailable, throws, API_KEY is unset/blank,
- or providedKey does not match.
 */
/**
- v11.1.1: Distinguish a clean unset API_KEY (open access per locked decision)
- from a PropertiesService read error (fail closed).
 */
function readApiKeyState_() {
  try {
    if (typeof PropertiesService === 'undefined' || !PropertiesService || !PropertiesService.getScriptProperties) {
      return { ok: false, key: '', error: 'PropertiesService unavailable' };
    }
    const raw = PropertiesService.getScriptProperties().getProperty('API_KEY');
    return { ok: true, key: String(raw || '').trim(), error: '' };
  } catch (e) {
    return { ok: false, key: '', error: String(e && e.message ? e.message : e) };
  }
}

const AUTH_LOCKOUT_KEY_ = 'AUTH_FAILS';
const AUTH_LOCKOUT_MAX_ = 10;
const AUTH_LOCKOUT_TTL_SEC_ = 900;

function isAuthLockedOut_() {
  try {
    if (typeof CacheService === 'undefined' || !CacheService || !CacheService.getScriptCache) return false;
    const raw = CacheService.getScriptCache().get(AUTH_LOCKOUT_KEY_);
    const cnt = parseInt(String(raw || '0'), 10);
    return isFinite(cnt) && cnt >= AUTH_LOCKOUT_MAX_;
  } catch (e) {
    return false;
  }
}

function recordAuthFailure_() {
  try {
    if (typeof CacheService === 'undefined' || !CacheService || !CacheService.getScriptCache) return;
    const cache = CacheService.getScriptCache();
    const cur = parseInt(String(cache.get(AUTH_LOCKOUT_KEY_) || '0'), 10) || 0;
    cache.put(AUTH_LOCKOUT_KEY_, String(cur + 1), AUTH_LOCKOUT_TTL_SEC_);
  } catch (e) {}
}

function clearAuthFailures_() {
  try {
    if (typeof CacheService === 'undefined' || !CacheService || !CacheService.getScriptCache) return;
    CacheService.getScriptCache().remove(AUTH_LOCKOUT_KEY_);
  } catch (e) {}
}

function verifyApiKey_(providedKey) {
  if (isAuthLockedOut_()) return false;
  const st = readApiKeyState_();
  if (!st.ok || !st.key) return false;
  const candidate = String(providedKey || '').trim();
  if (!candidate) return false;
  const ok = safeTimingEqual_(candidate, st.key);
  if (!ok) {
    recordAuthFailure_();
    return false;
  }
  clearAuthFailures_();
  return true;
}

let REQUEST_AUTHED_ = false;

function isApiKeyEnabled_() {
  const st = readApiKeyState_();
  if (!st.ok) return true;
  return !!st.key;
}

/**
- True ONLY when executing in an interactive Apps Script Editor / signed-in owner session
- where ActiveUser and EffectiveUser both resolve to the same non-empty owner email.
 */
function isOwnerSession_() {
  try {
    if (typeof Session === 'undefined' || !Session || !Session.getActiveUser || !Session.getEffectiveUser) {
      return false;
    }
    const activeEmail = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    const effEmail = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
    return Boolean(activeEmail && effEmail && activeEmail === effEmail);
  } catch (e) {
    return false;
  }
}

function extractApiKey_(arg) {
  if (typeof arg === 'string') return arg.trim();
  if (arg && typeof arg === 'object') {
    if (typeof arg.apiKey === 'string') return arg.apiKey.trim();
    if (typeof arg.key === 'string') return arg.key.trim();
    if (typeof arg.k === 'string') return arg.k.trim();
  }
  return '';
}

function assertClientAuthorized_(arg) {
  if (isAuthLockedOut_()) {
    throw new Error('Too many failed PIN attempts. Please wait 15 minutes and try again.');
  }
  const st = readApiKeyState_();
  if (!st.ok || !st.key) {
    throw new Error('Read-only mode: owner PIN required.');
  }
  const key = extractApiKey_(arg);
  if (!key || !verifyApiKey_(key)) {
    throw new Error('Read-only mode: owner PIN required.');
  }
  REQUEST_AUTHED_ = true;
  return true;
}

/**
- Finding A fix: Owner maintenance functions MUST NEVER trust caller-supplied triggerUid
- or accept the ordinary dashboard/widget API_KEY. Only a verified interactive owner session
- (ActiveUser === EffectiveUser, both non-empty) may invoke interactive maintenance entry points.
- Installed triggers invoke private _-suffixed handlers (autoCloseDay_, weeklyBackupCsv_) unreachable by google.script.run.
 */
function assertOwnerOnly_() {
  if (isOwnerSession_()) return true;
  throw new Error('Unauthorized: owner editor session required.');
}

/**
- Finding A / Deployment fix: Explicit AFM workbook selection via Script Property AFM_SPREADSHEET_ID
- (works reliably in web-app execution where getActiveSpreadsheet() can return null),
- falling back to getActiveSpreadsheet() only when AFM_SPREADSHEET_ID is unset.
 */
function getAfmSpreadsheet_() {
  let explicitId = '';
  if (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties) {
    try {
      explicitId = String(PropertiesService.getScriptProperties().getProperty('AFM_SPREADSHEET_ID') || '').trim();
    } catch (propErr) {
      throw new Error('AFM spreadsheet selector error (PropertiesService read failed): ' + String(propErr && propErr.message ? propErr.message : propErr));
    }
  }
  if (explicitId) {
    let opened = null;
    try {
      opened = SpreadsheetApp.openById(explicitId);
    } catch (openErr) {
      throw new Error('Configured AFM_SPREADSHEET_ID "' + explicitId + '" failed to open (refusing active-sheet fallback): ' + String(openErr && openErr.message ? openErr.message : openErr));
    }
    if (!opened) {
      throw new Error('Configured AFM_SPREADSHEET_ID "' + explicitId + '" returned null (refusing active-sheet fallback).');
    }
    return opened;
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('AFM spreadsheet unavailable: set AFM_SPREADSHEET_ID in Script Properties.');
  return active;
}

function getCurrentStudyDayISO_(nowMs, tz) {
  const ms = (typeof nowMs === 'number' ? nowMs : Date.now()) - CONFIG.ROLLOVER_HOUR_IST * 3600 * 1000;
  return formatDateISO_(new Date(ms), tz || CONFIG.TZ);
}

/**
- Trigger: Lectures cache invalidation + Summary!B4:B9 pre-edit past-day lock (C1a–d)
 */
function formatTimestampIST_(d, tz) {
  const dt = d instanceof Date ? d : new Date();
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    return Utilities.formatDate(dt, tz || CONFIG.TZ, 'yyyy-MM-dd HH:mm:ss');
  }
  const shifted = new Date(dt.getTime() + 5.5 * 3600 * 1000);
  return shifted.getUTCFullYear() + '-' +
    String(shifted.getUTCMonth() + 1).padStart(2, '0') + '-' +
    String(shifted.getUTCDate()).padStart(2, '0') + ' ' +
    String(shifted.getUTCHours()).padStart(2, '0') + ':' +
    String(shifted.getUTCMinutes()).padStart(2, '0') + ':' +
    String(shifted.getUTCSeconds()).padStart(2, '0');
}

function recordOnEditError_(err, source) {
  const src = source || 'onEdit';
  const msg = String(err && err.message ? err.message : err);
  try { if (typeof console !== 'undefined' && console && console.error) console.error(src + ' error:', msg); } catch (e) {}
  try { if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log(src + ' error: ' + msg); } catch (e) {}
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties) {
      PropertiesService.getScriptProperties().setProperty('LAST_ONEDIT_ERROR', JSON.stringify({
        ts: formatTimestampIST_(new Date(), CONFIG.TZ),
        source: src,
        message: msg
      }));
    }
  } catch (e) {}
}

function clearOnEditError_() {
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties) {
      PropertiesService.getScriptProperties().deleteProperty('LAST_ONEDIT_ERROR');
    }
  } catch (e) {}
}

/**
- C1 Lock Backup: Appends audit rows to hidden tab "Lock backup" BEFORE any write to W/X or Summary!B10.
- Columns: Timestamp (IST) | Function | Row date | Old W | Old X | Old B10 | New W | New X | New B10
- Throws on failure so callers abort without touching Daily Plan W/X or Summary B10.
 */
function appendLockBackupRows_(ss, rows) {
  if (!rows || !rows.length) return { ok: true, appended: 0 };
  if (!ss || typeof ss.getSheetByName !== 'function') {
    throw new Error('Lock backup failed: spreadsheet handle unavailable');
  }
  const tabName = SHEET_NAMES.LOCK_BACKUP || 'Lock backup';
  const headers = ['Timestamp (IST)', 'Function', 'Row date', 'Old W', 'Old X', 'Old B10', 'New W', 'New X', 'New B10'];
  let sh = ss.getSheetByName(tabName);
  if (!sh) {
    if (typeof ss.insertSheet !== 'function') {
      throw new Error('Lock backup failed: cannot create "' + tabName + '" tab');
    }
    sh = ss.insertSheet(tabName);
    if (!sh) throw new Error('Lock backup failed: insertSheet returned null');
    if (typeof sh.appendRow === 'function') sh.appendRow(headers);
    else if (typeof sh.getRange === 'function') sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    else throw new Error('Lock backup failed: sheet write method unavailable');
    if (typeof sh.hideSheet === 'function') sh.hideSheet();
  } else {
    if (typeof sh.getLastRow === 'function' && sh.getLastRow() === 0) {
      if (typeof sh.appendRow === 'function') sh.appendRow(headers);
      else if (typeof sh.getRange === 'function') sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
    if (typeof sh.isSheetHidden === 'function' && !sh.isSheetHidden() && typeof sh.hideSheet === 'function') {
      sh.hideSheet();
    }
  }

  if (typeof sh.appendRow === 'function') {
    for (let i = 0; i < rows.length; i++) sh.appendRow(rows[i]);
  } else if (typeof sh.getRange === 'function') {
    const startRow = (typeof sh.getLastRow === 'function' ? sh.getLastRow() : 1) + 1;
    sh.getRange(startRow, 1, rows.length, headers.length).setValues(rows);
  } else {
    throw new Error('Lock backup failed: cannot write rows to "' + tabName + '"');
  }
  return { ok: true, appended: rows.length };
}

/**
- Trigger: Lectures cache invalidation + Summary!B4:B9 pre-edit past-day lock (C1a–d)
- Logs any error and surfaces it in the Health pill via LAST_ONEDIT_ERROR.
 */
function onEdit(e) {
  try {
    if (!e || !e.range || !e.range.getSheet) return;
    const sh = e.range.getSheet();
    invalidateAppStateCache_();
    const name = String(sh.getName() || '').toLowerCase();
    if (name.indexOf(SHEET_NAMES.LECTURES.toLowerCase()) !== -1) {
      CacheService.getScriptCache().remove(CONFIG.CACHE_KEY_LECS);
      return;
    }
    if (name.indexOf(SHEET_NAMES.SUMMARY.toLowerCase()) !== -1) {
      const r = e.range.getRow();
      const c = e.range.getColumn();
      const nRows = (typeof e.range.getNumRows === 'function') ? e.range.getNumRows() : 1;
      const nCols = (typeof e.range.getNumColumns === 'function') ? e.range.getNumColumns() : 1;
      const touchesB4B9 = (c <= 2 && (c + nCols - 1) >= 2 && r <= 9 && (r + nRows - 1) >= 4);
      if (touchesB4B9) {
        if ((nRows > 1 || nCols > 1) && (e.oldValue === undefined || e.oldValue === '')) {
          recordOnEditError_(new Error('Multi-cell paste on Summary!B4:B9 skipped past-day lock — edit one cell at a time so prior targets are preserved.'), 'onEdit');
          return;
        }
        const oldValNum = (e.oldValue !== undefined && e.oldValue !== '' && !isNaN(Number(e.oldValue))) ? Number(e.oldValue) : null;
        lockPastPlanTargets_(sh.getParent(), getCurrentStudyDayISO_(Date.now(), CONFIG.TZ), { editedRow: r, oldValue: oldValNum, caller: 'onEdit' });
        clearOnEditError_();
      }
    }
  } catch (err) {
    recordOnEditError_(err);
  }
}

/**
- Locks Daily Plan W (pre-test lecture hrs) and X (revision hrs) for all unlocked days < cutoffISO
- (i.e. existingB10 <= A < cutoffISO), and advances Summary!B10 only if cutoffISO > existingB10.
- Writes a backup audit row to hidden tab "Lock backup" BEFORE any write to W/X or B10; aborts if backup fails.
 */
function lockPastPlanTargets_(ss, cutoffISO, editCtx) {
  invalidateAppStateCache_();
  let __lptLock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      __lptLock = LockService.getScriptLock();
      if (!__lptLock.tryLock(10000)) throw new Error('Busy locking past targets — please retry.');
    }
  const dailySheet = getSheet_(ss, SHEET_NAMES.DAILY);
  const sumSheet = getSheet_(ss, SHEET_NAMES.SUMMARY);
  const lastRow = Math.min(dailySheet.getLastRow(), CONFIG.MAX_DAILY_ROWS);
  const lastCol = Math.min(dailySheet.getLastColumn(), 36);
  if (lastRow < 5 || lastCol < 24) return { lockedRows: 0 };

  const sumVals = sumSheet.getRange(1, 1, Math.min(sumSheet.getLastRow(), 15), 2).getValues();
  const planCfg = parsePlanConfig_(sumVals, CONFIG.TZ);
  const preRates = {
    wdLec: planCfg.wdLec, satLec: planCfg.satLec, sunLec: planCfg.sunLec,
    wdRev: planCfg.wdRev, satRev: planCfg.satRev, sunRev: planCfg.sunRev
  };
  if (editCtx && editCtx.oldValue !== null && typeof editCtx.oldValue === 'number') {
    if (editCtx.editedRow === 4) preRates.wdLec = editCtx.oldValue;
    else if (editCtx.editedRow === 5) preRates.satLec = editCtx.oldValue;
    else if (editCtx.editedRow === 6) preRates.sunLec = editCtx.oldValue;
    else if (editCtx.editedRow === 7) preRates.wdRev = editCtx.oldValue;
    else if (editCtx.editedRow === 8) preRates.satRev = editCtx.oldValue;
    else if (editCtx.editedRow === 9) preRates.sunRev = editCtx.oldValue;
  }

  const existingB10 = planCfg.newHoursFromISO || '';
  const willAdvanceB10 = !existingB10 || cutoffISO > existingB10;
  const newB10 = willAdvanceB10 ? cutoffISO : existingB10;
  const fnName = (editCtx && editCtx.caller) ? editCtx.caller : (editCtx ? 'onEdit' : 'lockPastPlanTargets_');

  const vals = dailySheet.getRange(1, 1, lastRow, lastCol).getValues();
  const hdrIdx = findHeaderRow_(vals, 'Date');
  const cols = buildColMap_(vals[hdrIdx] || []);
  const cDate = findCol_(cols, ['date']);
  const cDay = findCol_(cols, ['day']);
  const cLockLec = findCol_(cols, ['locked lecture']);
  const cLockRev = findCol_(cols, ['locked revision']);
  const cOff = findCol_(cols, ['day off']);
  const cOvLec = findCol_(cols, ['override lecture']);
  const cOvRev = findCol_(cols, ['override revision']);
  if (cDate < 0 || cDay < 0 || cLockLec < 0 || cLockRev < 0) return { lockedRows: 0 };

  const wxUpdates = [];
  const backupRows = [];
  const tsIST = formatTimestampIST_(new Date(), CONFIG.TZ);
  for (let i = hdrIdx + 1; i < vals.length; i++) {
    const rawD = vals[i][cDate];
    if (!(rawD instanceof Date)) continue;
    const iso = formatDateISO_(rawD, CONFIG.TZ);
    if (iso >= cutoffISO) break;
    if (existingB10 && iso < existingB10) continue;
    const dayStr = String(vals[i][cDay] || '').trim().toLowerCase();
    const isOff = cOff >= 0 && String(vals[i][cOff] || '').trim().toUpperCase() === 'Y';
    const ovL = cOvLec >= 0 && typeof vals[i][cOvLec] === 'number' ? vals[i][cOvLec] : null;
    const ovR = cOvRev >= 0 && typeof vals[i][cOvRev] === 'number' ? vals[i][cOvRev] : null;
    let baseL = dayStr.indexOf('sat') === 0 ? preRates.satLec : (dayStr.indexOf('sun') === 0 ? preRates.sunLec : preRates.wdLec);
    let baseR = dayStr.indexOf('sat') === 0 ? preRates.satRev : (dayStr.indexOf('sun') === 0 ? preRates.sunRev : preRates.wdRev);
    if (ovL !== null) baseL = ovL;
    if (ovR !== null) baseR = ovR;
    if (isOff) { baseL = 0; baseR = 0; }
    const oldW = vals[i][cLockLec] === '' || vals[i][cLockLec] === null || vals[i][cLockLec] === undefined ? '' : vals[i][cLockLec];
    const oldX = vals[i][cLockRev] === '' || vals[i][cLockRev] === null || vals[i][cLockRev] === undefined ? '' : vals[i][cLockRev];
    if (oldW !== baseL || oldX !== baseR) {
      wxUpdates.push({ row: i + 1, w: baseL, x: baseR });
      backupRows.push([tsIST, fnName, iso, oldW, oldX, existingB10, baseL, baseR, newB10]);
    }
  }

  if (backupRows.length === 0 && willAdvanceB10) {
    backupRows.push([tsIST, fnName, cutoffISO, '', '', existingB10, '', '', newB10]);
  }

  // Must back up BEFORE writing W/X or Summary!B10 — throws and aborts on failure
  if (backupRows.length > 0) {
    appendLockBackupRows_(ss, backupRows);
  }

  if (wxUpdates.length > 0) {
    for (let u = 0; u < wxUpdates.length; u++) {
      const item = wxUpdates[u];
      if (cLockRev === cLockLec + 1) {
        dailySheet.getRange(item.row, cLockLec + 1, 1, 2).setValues([[item.w, item.x]]);
      } else {
        dailySheet.getRange(item.row, cLockLec + 1).setValue(item.w);
        dailySheet.getRange(item.row, cLockRev + 1).setValue(item.x);
      }
    }
  }
  // C1c: Never move a hand-set future Summary!B10 backwards
  if (willAdvanceB10) {
    const p = cutoffISO.split('-').map(Number);
    sumSheet.getRange(10, 2).setValue(new Date(p[0], p[1] - 1, p[2]));
  }
  SpreadsheetApp.flush();
  return { lockedRows: wxUpdates.length, cutoffISO: cutoffISO };
  } finally {
    if (__lptLock) { try { __lptLock.releaseLock(); } catch (eRel) {} }
  }
}

/**
- C1f: Inspects locked rows (A < Summary!B10) for double-deducted test days where W was set to after-test hours.
- @param {boolean} dryRun - If true (default), writes nothing to Daily Plan or Lock backup and only returns issues.
 */
function repairLockedTargets_(dryRun) {
  invalidateAppStateCache_();
  const isDry = (dryRun === false) ? false : ((dryRun && typeof dryRun === 'object' && dryRun.dryRun === false) ? false : true);
  let __repLock = null;
  try {
    if (!isDry && typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      __repLock = LockService.getScriptLock();
      if (!__repLock.tryLock(10000)) throw new Error('Busy repairing locked targets — please retry.');
    }
  const ss = getAfmSpreadsheet_();
  const sumSheet = getSheet_(ss, SHEET_NAMES.SUMMARY);
  const dailySheet = getSheet_(ss, SHEET_NAMES.DAILY);
  const sumVals = sumSheet.getRange(1, 1, Math.min(sumSheet.getLastRow(), 15), 2).getValues();
  const planCfg = parsePlanConfig_(sumVals, CONFIG.TZ);
  const b10ISO = planCfg.newHoursFromISO || '';

  const lastRow = Math.min(dailySheet.getLastRow(), CONFIG.MAX_DAILY_ROWS);
  const lastCol = Math.min(dailySheet.getLastColumn(), 36);
  const vals = dailySheet.getRange(1, 1, lastRow, lastCol).getValues();
  const hdrIdx = findHeaderRow_(vals, 'Date');
  const cols = buildColMap_(vals[hdrIdx] || []);
  const cDate = findCol_(cols, ['date']);
  const cDay = findCol_(cols, ['day']);
  const cTest = findCol_(cols, ['test hrs']);
  const cLockLec = findCol_(cols, ['locked lecture']);
  const cLockRev = findCol_(cols, ['locked revision']);
  const cOff = findCol_(cols, ['day off']);
  const cOvLec = findCol_(cols, ['override lecture']);

  const issues = [];
  for (let i = hdrIdx + 1; i < vals.length; i++) {
    const rawD = vals[i][cDate];
    if (!(rawD instanceof Date)) continue;
    const iso = formatDateISO_(rawD, CONFIG.TZ);
    if (b10ISO && iso >= b10ISO) break;
    const testH = cTest >= 0 ? (Number(vals[i][cTest]) || 0) : 0;
    const isOff = cOff >= 0 && String(vals[i][cOff] || '').trim().toUpperCase() === 'Y';
    const hasOv = cOvLec >= 0 && typeof vals[i][cOvLec] === 'number';
    if (testH <= 0 || isOff || hasOv) continue;
    const curW = cLockLec >= 0 ? (Number(vals[i][cLockLec]) || 0) : 0;
    const curX = cLockRev >= 0 ? (vals[i][cLockRev] === '' || vals[i][cLockRev] === null || vals[i][cLockRev] === undefined ? '' : vals[i][cLockRev]) : '';
    const dayStr = String(vals[i][cDay] || '').trim().toLowerCase();
    const expectedBase = dayStr.indexOf('sat') === 0 ? planCfg.satLec : (dayStr.indexOf('sun') === 0 ? planCfg.sunLec : planCfg.wdLec);
    if (Math.abs(curW - Math.max(0, expectedBase - testH)) < 0.05 && curW < expectedBase - 0.1) {
      issues.push({ iso: iso, row: i + 1, field: 'W', current: curW, curX: curX, expected: expectedBase });
    }
  }

  if (!isDry && issues.length > 0 && cLockLec >= 0) {
    const tsIST = formatTimestampIST_(new Date(), CONFIG.TZ);
    const backupRows = issues.map(function(iss) {
      return [tsIST, 'repairLockedTargets', iss.iso, iss.current, iss.curX, b10ISO, iss.expected, iss.curX, b10ISO];
    });
    // Abort without writing Daily Plan if backup write fails
    appendLockBackupRows_(ss, backupRows);
    for (let k = 0; k < issues.length; k++) {
      dailySheet.getRange(issues[k].row, cLockLec + 1).setValue(issues[k].expected);
    }
    SpreadsheetApp.flush();
  }
  const result = {
    dryRun: isDry,
    issues: issues.map(function(iss) { return { iso: iss.iso, row: iss.row, field: iss.field, current: iss.current, expected: iss.expected }; })
  };
  try { if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log(JSON.stringify(result)); } catch (e) {}
  return result;
  } finally {
    if (__repLock) { try { __repLock.releaseLock(); } catch (eRel) {} }
  }
}

function doGet(e) {
  if (e && e.parameter && e.parameter.api === '1') {
    const reqKey = String(e.parameter.k || e.parameter.key || '').trim();
    const isAuthed = Boolean(reqKey && verifyApiKey_(reqKey));
    const state = getAppState({ apiKey: isAuthed ? reqKey : '' });
    const ov = state.overall || {};
    const lm = state.liveMatch || {};
    const st = state.studyStats || {};
    const v1146 = state.v1146 || {};
    const trend14 = Array.isArray(v1146.backlogTrend14) ? v1146.backlogTrend14 : [];
    const lastLedger = trend14.length ? trend14[trend14.length - 1] : null;
    const weekDays = trend14.slice(-7).map(function(r) {
      const actH = Number(r.totalActual) || 0;
      const tgtH = Number(r.totalTarget) || 0;
      return {
        day: String(r.dayShort || '').slice(0, 3),
        iso: String(r.iso || ''),
        actualH: Math.round(actH * 10) / 10,
        targetH: Math.round(tgtH * 10) / 10,
        pct: tgtH > 0 ? Math.round((actH / tgtH) * 100) : 0,
        isOff: !!r.isOff,
        isToday: String(r.iso || '') === String(state.todayISO || '')
      };
    });
    const bkTot = lastLedger && typeof lastLedger.totalBacklog === 'number' ? Math.round(lastLedger.totalBacklog * 10) / 10 : null;
    const bkRev = lastLedger && typeof lastLedger.revBacklog === 'number' ? Math.round(lastLedger.revBacklog * 10) / 10 : null;
    const bkRevSharePct = (bkTot !== null && bkTot > 0 && bkRev !== null) ? Math.max(0, Math.min(100, Math.round((bkRev / bkTot) * 100))) : 0;
    const totalLecH = Math.ceil(ov.totalVideoHrs || CONFIG.DEFAULT_TOTAL_VIDEO_HRS);
    const totalRevH = Math.round((ov.mainSyllabusHrs || CONFIG.DEFAULT_MAIN_SYLLABUS_HRS) / CONFIG.REV_RATIO);
    const topCoach = (Array.isArray(state.coachCards) && state.coachCards.length > 0) ? state.coachCards[0] : null;
    const topSev = topCoach ? String(topCoach.severity || '').toUpperCase() : '';
    const topLevel = topSev === 'CRITICAL' ? 'alert' : (topSev === 'HIGH' ? 'warn' : 'info');
    const allowCoachTop = Boolean(topCoach && (isAuthed || !isHealthCoachCard_(topCoach)));
    const payload = {
      version: CONFIG.VERSION,
      todayISO: state.todayISO || '',
      generatedAt: new Date().toISOString(),
      todayLabel: state.todayLabel || '',
      todayDayShort: state.todayDayShort || '',
      todayIsRain: !!state.todayIsRain,
      todayIsPlannedOff: !!state.todayIsPlannedOff,
      todayWatchedMins: state.todayWatchedMins || 0,
      todayRevDoneMins: state.todayRevDoneMins || 0,
      todayTargetMins: state.todayTargetMins || 0,
      todayRevTargetMins: state.todayRevTargetMins || 0,
      score: (lm.runs || 0) + '-' + (lm.wickets || 0),
      oppCode: lm.code || 'OPP',
      targetRuns: lm.target || 0,
      perfScore: st.perfScore || 0,
      daysBehind: st.daysBehind || 0,
      cutoffProbPct: (state.quantStats && state.quantStats.monteCarlo && state.quantStats.monteCarlo.probByDeadlinePct) || 0,
      // v12.8.6: the odds are for the whole goal (lectures by Hard deadline + revision by Revision deadline)
      deadlineLabel: 'GOAL',
      weekLecHrs: st.thisWeekLecHrs || 0,
      weekLecTarget: st.thisWeekLecTargetHrs || 32,
      oldestUnrevCode: st.oldestUnrevCode || '',
      oldestUnrevDays: st.oldestUnrevDays || 0,
      // v12.8.6: one finish line everywhere: main syllabus (no Theory + AI Qs) and its 3:1 revision
      lecLeftHrs: (st.goal && st.goal.lecLeftHrs != null) ? Math.round(st.goal.lecLeftHrs) : Math.max(0, Math.round((ov.mainSyllabusHrs || CONFIG.DEFAULT_MAIN_SYLLABUS_HRS) - (ov.watchedHrs || 0))),
      revLeftHrs: (st.goal && st.goal.revLeftHrs != null) ? Math.round(st.goal.revLeftHrs) : Math.max(0, totalRevH - Math.round((ov.revisedLectureHrs || 0) / CONFIG.REV_RATIO)),
      warningCount: (state.warnings || []).length,
      sleepMin: (isAuthed && state.lifeData && state.lifeData.today && typeof state.lifeData.today.sleepMin === 'number') ? Math.round(state.lifeData.today.sleepMin) : null,
      screenTimeMin: (isAuthed && state.lifeData && state.lifeData.today && typeof state.lifeData.today.screenTimeMin === 'number') ? Math.round(state.lifeData.today.screenTimeMin) : null,
      hrvMs: (isAuthed && state.lifeData && state.lifeData.yesterdayHrv && typeof state.lifeData.yesterdayHrv.value === 'number') ? state.lifeData.yesterdayHrv.value : null,
      rhrBpm: (isAuthed && state.lifeData && state.lifeData.latestHr && typeof state.lifeData.latestHr.value === 'number') ? state.lifeData.latestHr.value : null,
      weekDays: weekDays,
      crashRiskPct: (isAuthed && typeof v1146.crashRiskPct === 'number') ? v1146.crashRiskPct : null,
      sleepDebt7dHrs: (isAuthed && typeof v1146.sleepDebt7dHrs === 'number') ? v1146.sleepDebt7dHrs : null,
      coachTop: allowCoachTop
        ? { level: topLevel, title: String(topCoach.number || topCoach.tag || ''), msg: String(topCoach.copy || topCoach.tapeLine || '') }
        : null,
      revDroughtDays: typeof v1146.revDroughtDays === 'number' ? v1146.revDroughtDays : 0,
      wakeLabel: (isAuthed && v1146.wakeLabel) ? String(v1146.wakeLabel) : '',
      backlogTotalHrs: bkTot,
      backlogRevSharePct: bkRevSharePct
    };
    return ContentService.createTextOutput(JSON.stringify(payload))
      .setMimeType(ContentService.MimeType.JSON);
  }
  const tmpl = HtmlService.createTemplateFromFile('Index');
  tmpl.bootstrapStateJson = getWarmBootstrapStateJson_();
  return tmpl
    .evaluate()
    .setTitle('AFM WC 27')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function doPost(e) {
  try {
    REQUEST_AUTHED_ = false;
    const raw = (e && e.postData && typeof e.postData.contents === 'string') ? e.postData.contents : '';
    if (!raw.trim()) throw new Error('Missing POST body.');
    const parsed = JSON.parse(raw);
    const fn = parsed && typeof parsed.fn === 'string' ? parsed.fn.trim() : '';
    const fnArgs = parsed && Array.isArray(parsed.args) ? parsed.args : [];
    const rpcAllowlist = {
      getAppState: getAppState,
      saveEndOfDay: saveEndOfDay,
      saveUiModes: saveUiModes,
      saveExperiment: saveExperiment,
      clearExperiment: clearExperiment,
      setDayMode: setDayMode
    };
    if (!Object.prototype.hasOwnProperty.call(rpcAllowlist, fn)) {
      throw new Error('Forbidden RPC function: ' + (fn || '(empty)'));
    }
    const res = rpcAllowlist[fn].apply(null, fnArgs);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, data: res }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    try { console.error(err); } catch (logErr) {}
    const rawMsg = (err && err.message) ? String(err.message) : String(err);
    const isAuthOrLockout =
      rawMsg.indexOf('Read-only mode: owner PIN required.') === 0 ||
      rawMsg.indexOf('Too many failed PIN attempts') === 0;
    const callerAuthed = REQUEST_AUTHED_;
    const outMsg = (isAuthOrLockout || callerAuthed) ? rawMsg : 'Request failed.';
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: outMsg }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getSheet_(ss, targetName) {
  let sh = ss.getSheetByName(targetName);
  if (sh) return sh;
  const low = targetName.toLowerCase();
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().toLowerCase().indexOf(low) !== -1) return sheets[i];
  }
  throw new Error('Sheet tab not found: ' + targetName);
}

function toHours_(val) {
  if (val === '' || val === null || val === undefined) return 0;
  if (val instanceof Date) {
    // Fix 1899-12-30 Asia/Kolkata LMT (+05:53:28) 23m28s offset shift AND preserve >=24h sheet durations
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
      const isoPart = Utilities.formatDate(val, CONFIG.TZ, 'yyyy-MM-dd');
      const hhmmss = Utilities.formatDate(val, CONFIG.TZ, 'HH:mm:ss');
      const tp = hhmmss.split(':').map(Number);
      if (tp.length === 3 && !tp.some(isNaN)) {
        let extraDays = 0;
        const dp = isoPart.split('-').map(Number);
        if (dp.length === 3 && !dp.some(isNaN) && dp[0] >= 1899 && dp[0] <= 1900) {
          const dayMs = Date.UTC(dp[0], dp[1] - 1, dp[2]) - Date.UTC(1899, 11, 30);
          const dCnt = Math.round(dayMs / 86400000);
          if (dCnt > 0 && dCnt <= 31) extraDays = dCnt;
        }
        return extraDays * 24 + tp[0] + tp[1] / 60 + tp[2] / 3600;
      }
    }
    const epoch = new Date(1899, 11, 30, 0, 0, 0);
    const diffMs = val.getTime() - epoch.getTime();
    if (diffMs >= 0 && diffMs < 48 * 3600 * 1000) return diffMs / 3600000;
    return val.getHours() + val.getMinutes() / 60 + val.getSeconds() / 3600;
  }
  if (typeof val === 'number') return (isFinite(val) && val >= 0) ? val : 0;
  const str = String(val).trim();
  if (!str) return 0;
  if (/^\d{1,3}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(str)) {
    const parts = str.split(':').map(Number);
    if (!parts.some(function(n) { return !isFinite(n) || n < 0; }) && parts[1] <= 59 && (parts[2] === undefined || parts[2] < 60)) {
      return (parts[0] || 0) + (parts[1] || 0) / 60 + ((parts[2] || 0) / 3600);
    }
  }
  if (/^\d+(?:\.\d+)?$/.test(str)) {
    const num = Number(str);
    return (isFinite(num) && num >= 0) ? num : 0;
  }
  return 0;
}

function formatDateISO_(d, tz) {
  if (!(d instanceof Date)) return String(d || '');
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    return Utilities.formatDate(d, tz || CONFIG.TZ, 'yyyy-MM-dd');
  }
  const shifted = new Date(d.getTime() + 5.5 * 3600 * 1000);
  return shifted.getUTCFullYear() + '-' + String(shifted.getUTCMonth() + 1).padStart(2, '0') + '-' + String(shifted.getUTCDate()).padStart(2, '0');
}

function formatShortDate_(d, tz) {
  if (!(d instanceof Date)) return String(d || '');
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    return Utilities.formatDate(d, tz || CONFIG.TZ, 'EEE d MMM');
  }
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mos = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const shifted = new Date(d.getTime() + 5.5 * 3600 * 1000);
  return days[shifted.getUTCDay()] + ' ' + shifted.getUTCDate() + ' ' + mos[shifted.getUTCMonth()];
}

function formatIsoToShort_(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return String(iso || '');
  const p = iso.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mos = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return days[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + mos[d.getUTCMonth()];
}

function formatIsoToDayMon_(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return String(iso || '');
  const p = iso.split('-').map(Number);
  const mos = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return p[2] + ' ' + mos[p[1] - 1];
}

function findHeaderRow_(values, requiredHeader) {
  const target = requiredHeader.toLowerCase();
  for (let r = 0; r < Math.min(15, values.length); r++) {
    for (let c = 0; c < values[r].length; c++) {
      if (String(values[r][c] || '').trim().toLowerCase() === target) return r;
    }
  }
  return 0;
}

function buildColMap_(headerRow) {
  const map = {};
  (headerRow || []).forEach(function(h, idx) {
    const key = String(h || '').trim().toLowerCase();
    if (key) map[key] = idx;
  });
  return map;
}

function findCol_(colMap, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i].toLowerCase();
    if (colMap[cand] !== undefined) return colMap[cand];
    const keys = Object.keys(colMap);
    for (let k = 0; k < keys.length; k++) {
      if (keys[k].indexOf(cand) !== -1) return colMap[keys[k]];
    }
  }
  return -1;
}

function parsePlanConfig_(summaryRows, tz) {
  const cfg = Object.assign({}, CONFIG.DEFAULT_PLAN);
  if (!Array.isArray(summaryRows)) return cfg;
  for (let i = 0; i < summaryRows.length; i++) {
    const row = summaryRows[i];
    if (!row || row.length < 2) continue;
    const lbl = String(row[0] || '').trim().toLowerCase();
    const val = row[1];
    if (lbl.indexOf('weekday lecture') !== -1 && typeof val === 'number' && !isNaN(val)) cfg.wdLec = val;
    else if (lbl.indexOf('saturday lecture') !== -1 && typeof val === 'number' && !isNaN(val)) cfg.satLec = val;
    else if (lbl.indexOf('sunday lecture') !== -1 && typeof val === 'number' && !isNaN(val)) cfg.sunLec = val;
    else if (lbl.indexOf('weekday revision') !== -1 && typeof val === 'number' && !isNaN(val)) cfg.wdRev = val;
    else if (lbl.indexOf('saturday revision') !== -1 && typeof val === 'number' && !isNaN(val)) cfg.satRev = val;
    else if (lbl.indexOf('sunday revision') !== -1 && typeof val === 'number' && !isNaN(val)) cfg.sunRev = val;
    else if (lbl.indexOf('new hours apply') !== -1) {
      if (val instanceof Date) cfg.newHoursFromISO = formatDateISO_(val, tz);
      else if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) cfg.newHoursFromISO = val.trim().slice(0, 10);
    } else if (lbl.indexOf('hard deadline') !== -1) {
      if (val instanceof Date) cfg.deadlineISO = formatDateISO_(val, tz);
      else if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) cfg.deadlineISO = val.trim().slice(0, 10);
    } else if (lbl.indexOf('revision deadline') !== -1) {
      // v12.8.6: second finish line (3:1 revision), e.g. 5 Jan
      if (val instanceof Date) cfg.revDeadlineISO = formatDateISO_(val, tz);
      else if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) cfg.revDeadlineISO = val.trim().slice(0, 10);
    }
  }
  if (!cfg.revDeadlineISO || cfg.revDeadlineISO < cfg.deadlineISO) cfg.revDeadlineISO = cfg.deadlineISO;
  return cfg;
}

// v12.8.6: the goal = two finish lines. Lectures (main syllabus, no Theory/AI Qs) by deadlineISO,
// 3:1 revision of the main syllabus by revDeadlineISO. Every pace / odds / finish card reads this one object.
function goalDeadlines_(planConfig) {
  const lecISO = (planConfig && planConfig.deadlineISO) || CONFIG.DEADLINE_ISO;
  let revISO = (planConfig && planConfig.revDeadlineISO) || CONFIG.REV_DEADLINE_ISO || lecISO;
  if (revISO < lecISO) revISO = lecISO;
  return { lecISO: lecISO, revISO: revISO };
}

function isoDow_(iso) {
  const p = String(iso).split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}

function computeGoal_(facts, todayISO, planConfig) {
  const dl = goalDeadlines_(planConfig);
  const pc = Object.assign({}, CONFIG.DEFAULT_PLAN, planConfig || {});
  const rows = (facts && facts.dailyRows) || [];
  const today = rows.find(function(d) { return d.iso === todayISO; }) || null;
  const offSet = {};
  (facts.offDates || []).forEach(function(iso) { offSet[iso] = true; });
  // Closed = logged as done or a real day off ("Y"); a plan row with 0 hours (buffer) still counts as a day
  const todayClosed = !!(today && (today.done || offSet[todayISO]));
  const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
  const revTotal = facts.mainSyllabusHrs / CONFIG.REV_RATIO;
  const revLeft = Math.max(0, revTotal - facts.revDoneHrs);
  const todayLecLeft = (!today || todayClosed) ? 0 : Math.max(0, (today.lecTargetHrs || 0) - (today.watchedHrs || 0));
  const todayRevLeft = (!today || todayClosed) ? 0 : Math.max(0, (today.revTargetHrs || 0) - (today.revDoneHrs || 0));
  const wdLec = Number(pc.wdLec) || 0, wdRev = Number(pc.wdRev) || 0;
  const tot = { wd: wdLec + wdRev, sat: (Number(pc.satLec) || 0) + (Number(pc.satRev) || 0), sun: (Number(pc.sunLec) || 0) + (Number(pc.sunRev) || 0) };
  // Study days (Daily Plan "Day off? = Y" skipped). Today counts while it is still open.
  let lecDays = 0, revDays = 0, nWdLec = 0, nWeLec = 0, nWdRev = 0, nWeRev = 0, planCap = 0, planLecCap = 0;
  for (let off = 0; off < 400; off++) {
    const iso = addDaysISO_(todayISO, off);
    if (iso > dl.revISO) break;
    if (offSet[iso]) continue;
    if (off === 0 && todayClosed) continue;
    const dow = isoDow_(iso), isWe = dow === 0 || dow === 6;
    revDays++;
    if (iso <= dl.lecISO) lecDays++;
    if (off === 0) { planCap += todayLecLeft + todayRevLeft; if (iso <= dl.lecISO) planLecCap += todayLecLeft; continue; }
    planCap += isWe ? (dow === 6 ? tot.sat : tot.sun) : tot.wd;
    if (iso <= dl.lecISO) planLecCap += isWe ? (dow === 6 ? (Number(pc.satLec) || 0) : (Number(pc.sunLec) || 0)) : wdLec;
    if (isWe) { nWeRev++; if (iso <= dl.lecISO) nWeLec++; } else { nWdRev++; if (iso <= dl.lecISO) nWdLec++; }
  }
  const r1 = function(x) { return Math.round(x * 10) / 10; };
  // Past a finish line with work left: no per-day number (null); the cards say "Past deadline" instead
  const lecPerDay = lecDays > 0 ? lecLeft / lecDays : (lecLeft > 0.01 ? null : 0);
  const revPerDay = revDays > 0 ? revLeft / revDays : (revLeft > 0.01 ? null : 0);
  // "Weekdays at plan hours (e.g. 5h) -> what every Saturday and Sunday has to carry"
  const weTotal = nWeRev > 0 ? Math.max(0, (lecLeft + revLeft - todayLecLeft - todayRevLeft - nWdRev * tot.wd) / nWeRev) : null;
  const weLec = nWeLec > 0 ? Math.max(0, (lecLeft - todayLecLeft - nWdLec * wdLec) / nWeLec) : null;
  return {
    lecDeadlineISO: dl.lecISO, revDeadlineISO: dl.revISO,
    lecLeftHrs: r1(lecLeft), revLeftHrs: r1(revLeft), revTotalHrs: r1(revTotal), revDoneHrs: r1(facts.revDoneHrs),
    totalLeftHrs: r1(lecLeft + revLeft), lecDays: lecDays, revDays: revDays,
    lecPerDay: lecPerDay === null ? null : r1(lecPerDay), revPerDay: revPerDay === null ? null : r1(revPerDay),
    needPerDay: r1((lecPerDay === null ? lecLeft : lecPerDay) + (revPerDay === null ? revLeft : revPerDay)),
    wdTargetHrs: r1(tot.wd), wdLecTargetHrs: wdLec, wdRevTargetHrs: wdRev,
    weekendNeedHrs: weTotal === null ? null : r1(Math.max(weTotal, weLec || 0)), weekendNeedLecHrs: weLec === null ? null : r1(weLec),
    planWeekendAvgHrs: r1((tot.sat + tot.sun) / 2),
    planCapHrs: r1(planCap), planLecCapHrs: r1(planLecCap), spareHrs: r1(planCap - (lecLeft + revLeft)),
    todayLeftHrs: r1(todayLecLeft + todayRevLeft), todayOpen: !todayClosed
  };
}

function parseLectures_(lecVals) {
  const lectures = [];
  if (!Array.isArray(lecVals) || !lecVals.length) return lectures;
  const lecHdrIdx = findHeaderRow_(lecVals, 'Lecture');
  const lecCols = buildColMap_(lecVals[lecHdrIdx]);
  const cLecCode = findCol_(lecCols, ['lecture']);
  const cLecTopic = findCol_(lecCols, ['topic']);
  const cLecConcepts = findCol_(lecCols, ['concepts']);
  const cLecDur = findCol_(lecCols, ['time @ speed', 'duration']);
  const cLecCum = findCol_(lecCols, ['cum. start']);

  let runningHrs = 0;
  for (let r = lecHdrIdx + 1; r < lecVals.length; r++) {
    const code = String(lecVals[r][cLecCode] || '').trim();
    if (!code || code.toUpperCase() === 'TOTAL') continue;
    const durHrs = toHours_(lecVals[r][cLecDur]);
    const cumStart = cLecCum >= 0 && typeof lecVals[r][cLecCum] === 'number' ? lecVals[r][cLecCum] : runningHrs;
    const rawConcepts = cLecConcepts >= 0 ? String(lecVals[r][cLecConcepts] || '').trim() : '';
    const rawTopic = String(lecVals[r][cLecTopic] || '').trim();
    // v12.8.1: cut long names at a whole word with "…" (no "past que" cut mid-word).
    const fullLabel = rawConcepts || rawTopic;
    let label = fullLabel;
    if (fullLabel.length > 72) {
      const cut = fullLabel.slice(0, 71);
      const sp = cut.lastIndexOf(' ');
      label = (sp > 40 ? cut.slice(0, sp) : cut).replace(/[\s,;:·–-]+$/, '') + '…';
    }
    const item = {
      code: code,
      topic: rawConcepts ? '' : label,
      concepts: rawConcepts ? label : '',
      startHrs: Math.round(cumStart * 1000) / 1000,
      durHrs: Math.round(durHrs * 1000) / 1000,
      endHrs: Math.round((cumStart + durHrs) * 1000) / 1000
    };
    lectures.push(item);
    runningHrs = item.endHrs;
  }
  return lectures;
}

function readHealthMeta_() {
  let autoCloseInstalled = false, weeklyBackupInstalled = false, lastBackupISO = '', lastOnEditError = null, lastAutoCloseTs = '';
  try {
    if (typeof ScriptApp !== 'undefined' && ScriptApp && ScriptApp.getProjectTriggers) {
      const trigs = ScriptApp.getProjectTriggers();
      for (let i = 0; i < trigs.length; i++) {
        const fn = trigs[i].getHandlerFunction();
        if ((fn === 'autoCloseDay' || fn === 'autoCloseDay_')) autoCloseInstalled = true;
        if ((fn === 'weeklyBackupCsv' || fn === 'weeklyBackupCsv_')) weeklyBackupInstalled = true;
      }
    }
  } catch (e) {}
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties) {
      const props = PropertiesService.getScriptProperties();
      lastBackupISO = String(props.getProperty('LAST_BACKUP_ISO') || '');
      lastAutoCloseTs = String(props.getProperty('LAST_AUTOCLOSE_TS') || '');
      const rawErr = String(props.getProperty('LAST_ONEDIT_ERROR') || '').trim();
      if (rawErr) {
        try { lastOnEditError = JSON.parse(rawErr); } catch (e2) { lastOnEditError = { ts: '', message: rawErr }; }
      }
    }
  } catch (e) {}
  return { version: CONFIG.VERSION, autoCloseInstalled: autoCloseInstalled, weeklyBackupInstalled: weeklyBackupInstalled, apiKeyEnabled: isApiKeyEnabled_(), lastBackupISO: lastBackupISO, lastOnEditError: lastOnEditError, lastAutoCloseTs: lastAutoCloseTs };
}

function readSheetData_(ss, tz, forceFresh) {
  let planConfig = Object.assign({}, CONFIG.DEFAULT_PLAN);
  try {
    const sumSheet = getSheet_(ss, SHEET_NAMES.SUMMARY);
    const sumVals = sumSheet.getRange(1, 1, Math.min(sumSheet.getLastRow(), 15), 2).getValues();
    planConfig = parsePlanConfig_(sumVals, tz);
  } catch (e) {
    recordOnEditError_(e, 'readSheetData Summary');
  }

  const scriptCache = CacheService.getScriptCache();
  let lectures = null;
  try {
    const cachedLecs = scriptCache.get(CONFIG.CACHE_KEY_LECS);
    if (cachedLecs) lectures = JSON.parse(cachedLecs);
  } catch (e) { lectures = null; }

  if (!lectures || !lectures.length) {
    const lecSheet = getSheet_(ss, SHEET_NAMES.LECTURES);
    const lRows = Math.min(lecSheet.getLastRow(), 220);
    const lCols = Math.min(lecSheet.getLastColumn(), 14);
    const lecVals = lRows > 0 && lCols > 0 ? lecSheet.getRange(1, 1, lRows, lCols).getValues() : [];
    lectures = parseLectures_(lecVals);
    try {
      const serialized = JSON.stringify(lectures);
      if (serialized.length < 95000) scriptCache.put(CONFIG.CACHE_KEY_LECS, serialized, 21600);
    } catch (e) {}
  }

  const dailySheet = getSheet_(ss, SHEET_NAMES.DAILY);
  const dailyVals = dailySheet.getRange(1, 1, Math.min(dailySheet.getLastRow(), CONFIG.MAX_DAILY_ROWS), Math.min(dailySheet.getLastColumn(), 36)).getValues();
  const todayISO = getCurrentStudyDayISO_(Date.now(), tz || CONFIG.TZ);
  // v12.8.14: pull-to-refresh (forceFresh) also skips the Life Data feed cache, so a new office / home ping shows at once
  const lifeData = (typeof readLifeDataFeed_ === 'function') ? readLifeDataFeed_(todayISO, tz || CONFIG.TZ, !!forceFresh) : null;
  return {
    planConfig: planConfig,
    lectures: lectures,
    dailyVals: dailyVals,
    healthMeta: readHealthMeta_(),
    activeExperiment: readActiveExperiment_(),
    uiModes: readUiModes_(todayISO),
    lifeData: lifeData
  };
}

function readActiveExperiment_() {
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties) {
      const raw = String(PropertiesService.getScriptProperties().getProperty('ACTIVE_EXPERIMENT_JSON') || '').trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.startISO) return parsed;
      }
    }
  } catch (e) {}
  return null;
}

function saveExperiment(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid experiment payload.');
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();
  const name = String(payload.name || '').trim().slice(0, 80);
  const startISO = String(payload.startISO || '').trim();
  if (!name) throw new Error('Experiment name is required.');
  if (!isValidCalendarIso_(startISO)) throw new Error('Valid start date (YYYY-MM-DD) is required.');
  const windowDays = Math.max(3, Math.min(30, Number(payload.windowDays) || 14));
  const rawFilter = String(payload.dayFilter || 'all').toLowerCase();
  const dayFilter = (rawFilter === 'wd' || rawFilter === 'wknd') ? rawFilter : 'all';
  const exp = {
    id: String(payload.id || ('exp_' + Date.now())),
    name: name,
    startISO: startISO,
    windowDays: windowDays,
    dayFilter: dayFilter
  };
  let lock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(10000)) throw new Error('Busy saving experiment — please retry.');
    }
    PropertiesService.getScriptProperties().setProperty('ACTIVE_EXPERIMENT_JSON', JSON.stringify(exp));
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (e) {} }
  }
  return getAppState(payload);
}

function clearExperiment(payload) {
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();
  let lock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(10000)) throw new Error('Busy clearing experiment — please retry.');
    }
    PropertiesService.getScriptProperties().deleteProperty('ACTIVE_EXPERIMENT_JSON');
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (e) {} }
  }
  return getAppState(payload);
}
function normalizeUiModes_(raw, todayISO) {
  const validDayModes = { commute: true, home: true, recovery: true };
  const validScenarios = { normal: true, backlog: true, nrr: true };
  const validBkRatios = { current: true, equal: true, custom: true };
  const validNrrModes = { both: true, lectures: true, revision: true };
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  const src = (raw && typeof raw === 'object') ? raw : {};

  let dayMode = null;
  if (src.dayMode && typeof src.dayMode === 'object') {
    const dm = String(src.dayMode.mode || '').trim().toLowerCase();
    const dIso = String(src.dayMode.iso || '').trim();
    if (validDayModes[dm] && isValidCalendarIso_(dIso) && (!todayISO || dIso === todayISO)) {
      dayMode = { mode: dm, iso: dIso };
    }
  }

  const scIn = (src.scenario && typeof src.scenario === 'object') ? src.scenario : {};
  const scMode = String(scIn.mode || 'normal').trim().toLowerCase();
  const bkFromIso = isValidCalendarIso_(scIn.bkFromIso) ? String(scIn.bkFromIso).trim() : '';
  const bkToIso = isValidCalendarIso_(scIn.bkToIso) ? String(scIn.bkToIso).trim() : '';
  const bkBufferRaw = Number(scIn.bkBufferPct);
  const bkBufferPct = isFinite(bkBufferRaw) ? Math.max(0, Math.min(150, Math.round(bkBufferRaw))) : 0;
  const bkRatioRaw = String(scIn.bkRatioMode || 'current').trim().toLowerCase();
  const bkRatioMode = validBkRatios[bkRatioRaw] ? bkRatioRaw : 'current';
  const nrrModeRaw = String(scIn.nrrMode || 'both').trim().toLowerCase();
  const nrrMode = validNrrModes[nrrModeRaw] ? nrrModeRaw : 'both';
  const nrrDaysRaw = parseInt(scIn.nrrDays, 10);
  const nrrDays = isFinite(nrrDaysRaw) ? Math.max(1, Math.min(60, nrrDaysRaw)) : 10;

  function optNum(v, minV, maxV) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    if (!isFinite(n)) return null;
    return Math.round(Math.max(minV, Math.min(maxV, n)) * 100) / 100;
  }

  const scenario = {
    mode: validScenarios[scMode] ? scMode : 'normal',
    bkFromIso: bkFromIso,
    bkToIso: bkToIso,
    bkBufferPct: bkBufferPct,
    bkRatioMode: bkRatioMode,
    bkWdL: optNum(scIn.bkWdL, 0, 16),
    bkSatL: optNum(scIn.bkSatL, 0, 16),
    bkSunL: optNum(scIn.bkSunL, 0, 16),
    bkWdR: optNum(scIn.bkWdR, 0, 10),
    bkSatR: optNum(scIn.bkSatR, 0, 10),
    bkSunR: optNum(scIn.bkSunR, 0, 10),
    nrrMode: nrrMode,
    nrrDays: nrrDays,
    bkWtWd: optNum(scIn.bkWtWd, 0, 10),
    bkWtSat: optNum(scIn.bkWtSat, 0, 10),
    bkWtSun: optNum(scIn.bkWtSun, 0, 10),
    nrrDateIso: isValidCalendarIso_(scIn.nrrDateIso) ? String(scIn.nrrDateIso).trim() : '',
    nrrTargetPct: optNum(scIn.nrrTargetPct, 0, 100),
    updatedAt: String(scIn.updatedAt || '').slice(0, 40)
  };

  const revRaw = parseInt(src.rev, 10);
  const rev = (isFinite(revRaw) && revRaw >= 0) ? revRaw : 0;
  return { rev: rev, dayMode: dayMode, scenario: scenario };
}

function readUiModes_(todayISO) {
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties) {
      const raw = String(PropertiesService.getScriptProperties().getProperty('UI_MODES_JSON') || '').trim();
      if (raw) {
        return normalizeUiModes_(JSON.parse(raw), todayISO);
      }
    }
  } catch (e) {}
  return normalizeUiModes_(null, todayISO);
}

function saveUiModes(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid mode payload.');
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();

  let lock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(10000)) throw new Error('Busy saving modes — please retry in a moment.');
    }
    const todayISO = getCurrentStudyDayISO_(Date.now(), CONFIG.TZ);
    const props = PropertiesService.getScriptProperties();
    let existing = normalizeUiModes_(null, todayISO);
    let raw = '';
    try {
      raw = String(props.getProperty('UI_MODES_JSON') || '').trim();
    } catch (propReadErr) {
      throw new Error('Unable to read UI_MODES_JSON before saving (refusing overwrite): ' + String(propReadErr && propReadErr.message ? propReadErr.message : propReadErr));
    }
    if (raw) {
      try {
        existing = normalizeUiModes_(JSON.parse(raw), todayISO);
      } catch (parseErr) {
        recordOnEditError_(parseErr, 'saveUiModes');
        throw new Error('Stored UI_MODES_JSON is corrupted (refusing silent overwrite).');
      }
    }

    const next = {
      rev: (existing.rev || 0) + 1,
      dayMode: existing.dayMode,
      scenario: Object.assign({}, existing.scenario)
    };

    let staleDayModeIgnored = false;
    if (Object.prototype.hasOwnProperty.call(payload, 'dayMode')) {
      const dmIn = payload.dayMode;
      const reqIsoRaw = (dmIn && typeof dmIn === 'object' && dmIn.iso)
        ? String(dmIn.iso).trim()
        : String(payload.dayModeIso || payload.studyDayISO || '').trim();
      const hasValidReqIso = /^\d{4}-\d{2}-\d{2}$/.test(reqIsoRaw);
      if (hasValidReqIso && reqIsoRaw !== todayISO) {
        // v11.1.1: Late-arriving previous-day selection after 01:00 IST rollover MUST NOT carry forward to todayISO
        staleDayModeIgnored = true;
      } else if (dmIn === null || dmIn === '' || dmIn === 'auto') {
        next.dayMode = null;
      } else {
        const dmStr = (typeof dmIn === 'object' ? String(dmIn.mode || '') : String(dmIn)).trim().toLowerCase();
        if (dmStr !== 'commute' && dmStr !== 'home' && dmStr !== 'recovery') {
          throw new Error('Invalid dayMode: ' + dmStr);
        }
        next.dayMode = { mode: dmStr, iso: todayISO };
      }
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'scenario') && payload.scenario && typeof payload.scenario === 'object') {
      const scPatch = payload.scenario;
      next.scenario = Object.assign({}, next.scenario, scPatch, {
        updatedAt: new Date().toISOString()
      });
    } else if (Object.prototype.hasOwnProperty.call(payload, 'scenarioMode')) {
      const sm = String(payload.scenarioMode || 'normal').trim().toLowerCase();
      if (sm !== 'normal' && sm !== 'backlog' && sm !== 'nrr') {
        throw new Error('Invalid scenarioMode: ' + sm);
      }
      next.scenario = Object.assign({}, next.scenario, {
        mode: sm,
        updatedAt: new Date().toISOString()
      });
    }

    const hasScenarioUpdate = (Object.prototype.hasOwnProperty.call(payload, 'scenario') && payload.scenario && typeof payload.scenario === 'object') ||
      Object.prototype.hasOwnProperty.call(payload, 'scenarioMode');
    if (staleDayModeIgnored && !hasScenarioUpdate) {
      return { ok: true, todayISO: todayISO, staleDayModeIgnored: true, uiModes: existing };
    }
    const normalized = normalizeUiModes_(next, todayISO);
    props.setProperty('UI_MODES_JSON', JSON.stringify(normalized));
    return { ok: true, todayISO: todayISO, staleDayModeIgnored: staleDayModeIgnored, uiModes: normalized };
  } finally {
    if (lock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

/**
 * v12.8.21: 1-Tap Weekend Mode Switch (Sat/Sun rows only in AFM Daily Plan -> Daily Plan).
 * Gated by API_KEY via assertClientAuthorized_.
 * - wfh: AF = 5, AG = 0, S = ""
 * - normal: AF = "", AG = "", S = ""
 * - off: AF = "", AG = "", S = "Y"
 */
function setDayMode(arg1, arg2, arg3) {
  let payload = {};
  if (arg1 && typeof arg1 === 'object') {
    payload = arg1;
  } else {
    payload = { targetISO: arg1, mode: arg2 };
    if (arg3 && typeof arg3 === 'object') {
      if (arg3.apiKey !== undefined) payload.apiKey = arg3.apiKey;
      if (arg3.key !== undefined) payload.key = arg3.key;
      if (arg3.k !== undefined) payload.k = arg3.k;
    } else if (typeof arg3 === 'string') {
      payload.apiKey = arg3;
    }
  }
  assertClientAuthorized_(payload);

  const mode = String(payload.mode || '').trim().toLowerCase();
  if (mode !== 'normal' && mode !== 'wfh' && mode !== 'off') {
    throw new Error('Invalid weekend mode: ' + mode);
  }
  const tz = CONFIG.TZ;
  const targetISO = String(payload.targetISO || payload.iso || getCurrentStudyDayISO_(Date.now(), tz)).trim();
  if (!isValidCalendarIso_(targetISO)) {
    throw new Error('Invalid date: ' + targetISO);
  }
  const dowCheck = new Date(targetISO + 'T12:00:00Z').getUTCDay();
  if (dowCheck !== 0 && dowCheck !== 6) {
    throw new Error('Weekend mode switch only applies to Saturday or Sunday rows.');
  }

  invalidateAppStateCache_();
  let lock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      lock = LockService.getScriptLock();
      lock.waitLock(5000);
    }
    const ss = getAfmSpreadsheet_();
    const dailySheet = getSheet_(ss, SHEET_NAMES.DAILY);
    const maxCols = Math.min(Math.max(dailySheet.getLastColumn(), 33), 36);
    const dailyVals = dailySheet.getRange(1, 1, Math.min(dailySheet.getLastRow(), CONFIG.MAX_DAILY_ROWS), maxCols).getValues();
    const dHdrIdx = findHeaderRow_(dailyVals, 'Date');
    const dCols = buildColMap_(dailyVals[dHdrIdx] || []);
    const cDate = findCol_(dCols, ['date']);
    const cDay = findCol_(dCols, ['day']);
    const cDayOffIdx = findCol_(dCols, ['day off']);
    const cOvLecIdx = findCol_(dCols, ['override lecture']);
    const cOvRevIdx = findCol_(dCols, ['override revision']);
    const colS = (cDayOffIdx >= 0 ? cDayOffIdx : 18) + 1;   // col S (19)
    const colAF = (cOvLecIdx >= 0 ? cOvLecIdx : 31) + 1;  // col AF (32)
    const colAG = (cOvRevIdx >= 0 ? cOvRevIdx : 32) + 1;  // col AG (33)

    let row = -1;
    if (cDate >= 0) {
      for (let r = dHdrIdx + 1; r < dailyVals.length; r++) {
        const rawD = dailyVals[r][cDate];
        if (rawD instanceof Date && formatDateISO_(rawD, tz) === targetISO) { row = r + 1; break; }
      }
    }
    if (row <= dHdrIdx + 1) {
      throw new Error('No row for ' + targetISO + ' in Daily Plan — add the date row first.');
    }
    if (cDay >= 0) {
      const dayStr = String(dailyVals[row - 1][cDay] || '').trim().toLowerCase();
      if (dayStr && dayStr.indexOf('sat') !== 0 && dayStr.indexOf('sun') !== 0) {
        throw new Error('Weekend mode switch only applies to Saturday or Sunday rows.');
      }
    }

    if (mode === 'wfh') {
      dailySheet.getRange(row, colAF).setValue(5);
      dailySheet.getRange(row, colAG).setValue(0);
      dailySheet.getRange(row, colS).setValue('');
    } else if (mode === 'off') {
      dailySheet.getRange(row, colAF).setValue('');
      dailySheet.getRange(row, colAG).setValue('');
      dailySheet.getRange(row, colS).setValue('Y');
    } else {
      dailySheet.getRange(row, colAF).setValue('');
      dailySheet.getRange(row, colAG).setValue('');
      dailySheet.getRange(row, colS).setValue('');
    }
    SpreadsheetApp.flush();
    invalidateAppStateCache_();
    return { ok: true, targetISO: targetISO, mode: mode };
  } finally {
    if (lock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}


function buildDailyFacts_(lectures, dailyVals, todayISO, planConfig, tz) {
  const deadlineISO = (planConfig && planConfig.deadlineISO) ? planConfig.deadlineISO : CONFIG.DEADLINE_ISO;
  const warnings = [];
  const lecByCode = {};
  let runningHrs = 0;
  for (let i = 0; i < lectures.length; i++) {
    lecByCode[lectures[i].code] = lectures[i];
    if (lectures[i].endHrs > runningHrs) runningHrs = lectures[i].endHrs;
  }
  const totalVideoHrs = runningHrs || CONFIG.DEFAULT_TOTAL_VIDEO_HRS;
  const irrmEndLec = lecByCode[ACTIVE_SUBJECT.mainSyllabusEndLec];
  const mainSyllabusHrs = irrmEndLec ? irrmEndLec.endHrs : CONFIG.DEFAULT_MAIN_SYLLABUS_HRS;

  let prevEnd = 0;
  const chapters = OPPONENTS.map(function(o) {
    const endLec = lecByCode[o.lastLec];
    const endHrs = endLec ? endLec.endHrs : prevEnd + 15;
    const hrs = Math.max(0.5, endHrs - prevEnd);
    const ch = Object.assign({}, o, { startHrs: prevEnd, endHrs: endHrs, hrs: Math.round(hrs * 10) / 10, target: Math.round(hrs * 6) });
    prevEnd = endHrs;
    return ch;
  });

  const dHdrIdx = findHeaderRow_(dailyVals, 'Date');
  const dCols = buildColMap_(dailyVals[dHdrIdx] || []);
  const cDate = findCol_(dCols, ['date']), cDay = findCol_(dCols, ['day']), cLecHrs = findCol_(dCols, ['lecture hrs']);
  const cRevHrs = findCol_(dCols, ['revision hrs']), cDone = findCol_(dCols, ['done?']), cNotes = findCol_(dCols, ['notes']);
  const cStopLec = findCol_(dCols, ['stopped at: lecture']), cStopTime = findCol_(dCols, ['stopped at: time']);
  const cAhead = findCol_(dCols, ['ahead']), cPlanPos = findCol_(dCols, ['plan position']), cWatch = findCol_(dCols, ['what to watch']);
  const cStartPos = findCol_(dCols, ['start pos']), cDayOff = findCol_(dCols, ['day off']), cRevTill = findCol_(dCols, ['revised till']);
  const cTestHrs = findCol_(dCols, ['test hrs']);
  const cOvLec = findCol_(dCols, ['override lecture']), cOvRev = findCol_(dCols, ['override revision']);

  let todayRowIdx = -1, prevCumHrs = 0, latestCumHrs = 0, latestPlanPosAsOfYest = 0;
  let latestRevTill = '', prevRevTill = '', prevRevLecHrsRunning = 0, hasSeenRevTill = false;
  let latestStopLec = '', latestStopTimeHrs = 0, daysElapsed = 0, daysOffRemaining = 0, plannedRevHrs = 0;
  const offDates = [], testDates = [];
  const pendingGapRowIndices = [];

  const dailyRows = [];
  for (let r = dHdrIdx + 1; r < dailyVals.length; r++) {
    const rawDate = dailyVals[r][cDate];
    if (!(rawDate instanceof Date)) continue;
    const iso = formatDateISO_(rawDate, tz);
    const dayShort = String(dailyVals[r][cDay] || '').trim();
    const dsLow = dayShort.toLowerCase();
    const dayType = dsLow.indexOf('sat') === 0 ? 'sat' : (dsLow.indexOf('sun') === 0 ? 'sun' : 'wd');
    const rawLecCell = dailyVals[r][cLecHrs];
    const rawRevCell = dailyVals[r][cRevHrs];
    const rawPlanPosCell = dailyVals[r][cPlanPos];
    const rawStartPosCell = cStartPos >= 0 ? dailyVals[r][cStartPos] : 0;
    const rawTestHrsCell = cTestHrs >= 0 ? dailyVals[r][cTestHrs] : 0;
    const rawStopLecCell = dailyVals[r][cStopLec];
    const rawStopTimeCell = dailyVals[r][cStopTime];
    const rawRevTillCell = dailyVals[r][cRevTill];
    const rawAheadCell = dailyVals[r][cAhead];
    const hasLecErr = isSheetErrorVal_(rawLecCell);
    const hasRevErr = isSheetErrorVal_(rawRevCell);
    const hasPlanPosErr = isSheetErrorVal_(rawPlanPosCell);
    const hasStartPosErr = isSheetErrorVal_(rawStartPosCell);
    const hasTestHrsErr = isSheetErrorVal_(rawTestHrsCell);
    const hasStopLecErr = isSheetErrorVal_(rawStopLecCell);
    const hasStopTimeErr = isSheetErrorVal_(rawStopTimeCell);
    const hasRevTillErr = isSheetErrorVal_(rawRevTillCell);
    const hasAheadErr = isSheetErrorVal_(rawAheadCell);
    const hasRowErr = hasLecErr || hasRevErr || hasPlanPosErr || hasStartPosErr || hasTestHrsErr || hasStopLecErr || hasStopTimeErr || hasRevTillErr || hasAheadErr;
    if (hasLecErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'lecTargetHrs', value: String(rawLecCell), message: 'Sheet formula error in Lecture hrs on ' + formatIsoToShort_(iso) + ': ' + String(rawLecCell) });
    if (hasRevErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'revTargetHrs', value: String(rawRevCell), message: 'Sheet formula error in Revision hrs on ' + formatIsoToShort_(iso) + ': ' + String(rawRevCell) });
    if (hasPlanPosErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'planPos', value: String(rawPlanPosCell), message: 'Sheet formula error in Plan position on ' + formatIsoToShort_(iso) + ': ' + String(rawPlanPosCell) });
    if (hasStartPosErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'startPos', value: String(rawStartPosCell), message: 'Sheet formula error in Start pos on ' + formatIsoToShort_(iso) + ': ' + String(rawStartPosCell) });
    if (hasTestHrsErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'testHrs', value: String(rawTestHrsCell), message: 'Sheet formula error in Test hrs on ' + formatIsoToShort_(iso) + ': ' + String(rawTestHrsCell) });
    if (hasStopLecErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'stopLec', value: String(rawStopLecCell), message: 'Sheet formula error in Stopped at lecture on ' + formatIsoToShort_(iso) + ': ' + String(rawStopLecCell) });
    if (hasStopTimeErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'stopTime', value: String(rawStopTimeCell), message: 'Sheet formula error in Stopped at time on ' + formatIsoToShort_(iso) + ': ' + String(rawStopTimeCell) });
    if (hasRevTillErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'revTill', value: String(rawRevTillCell), message: 'Sheet formula error in Revised till on ' + formatIsoToShort_(iso) + ': ' + String(rawRevTillCell) });
    if (hasAheadErr) warnings.push({ code: 'sheet_error', iso: iso, field: 'aheadHrs', value: String(rawAheadCell), message: 'Sheet formula error in Ahead/behind on ' + formatIsoToShort_(iso) + ': ' + String(rawAheadCell) });
    const lecTargetHrs = hasLecErr ? 0 : (Number(rawLecCell) || 0);
    const revTargetHrs = hasRevErr ? 0 : (Number(rawRevCell) || 0);
    const rawDayOffY = String(dailyVals[r][cDayOff] || '').trim().toUpperCase() === 'Y';
    const isDayOff = rawDayOffY || (!hasLecErr && !hasRevErr && lecTargetHrs <= 0 && revTargetHrs <= 0);
    const rawOvLec = cOvLec >= 0 ? dailyVals[r][cOvLec] : '';
    const rawOvRev = cOvRev >= 0 ? dailyVals[r][cOvRev] : '';
    const ovLecNum = (typeof rawOvLec === 'number' && isFinite(rawOvLec)) ? rawOvLec : (String(rawOvLec || '').trim() !== '' && !isNaN(Number(rawOvLec)) ? Number(rawOvLec) : null);
    const ovRevNum = (typeof rawOvRev === 'number' && isFinite(rawOvRev)) ? rawOvRev : (String(rawOvRev || '').trim() !== '' && !isNaN(Number(rawOvRev)) ? Number(rawOvRev) : null);
    const weekendMode = (dayType === 'sat' || dayType === 'sun')
      ? (rawDayOffY ? 'off' : ((ovLecNum === 5 && ovRevNum === 0) ? 'wfh' : 'normal'))
      : null;
    const doneFlag = String(dailyVals[r][cDone] || '').trim().toLowerCase() === 'yes';
    const stopLec = hasStopLecErr ? '' : String(rawStopLecCell || '').trim();
    const stopTimeHrs = hasStopTimeErr ? 0 : toHours_(rawStopTimeCell);
    const revTill = hasRevTillErr ? '' : String(rawRevTillCell || '').trim();
    const notes = String(dailyVals[r][cNotes] || '').trim();
    const isSick = /\b(sick|fever|ill|unwell)\b/i.test(notes);
    // O10: Only explicit "rain" note counts as a Rain Day; other Y/0h days (e.g. trip days) are Planned Off
    const isRainExplicit = isDayOff && /\brain\b/i.test(notes);
    const isPlannedOff = isDayOff && !isRainExplicit;
    const planPos = hasPlanPosErr ? null : (Number(rawPlanPosCell) || 0);
    const whatToWatch = cWatch >= 0 ? String(dailyVals[r][cWatch] || '').trim() : '';
    const startPos = (cStartPos >= 0 && !hasStartPosErr) ? (Number(rawStartPosCell) || 0) : 0;
    const aheadVal = hasAheadErr ? null : rawAheadCell;
    const testHrs = (cTestHrs >= 0 && !hasTestHrsErr) ? (Number(rawTestHrsCell) || 0) : 0;

    if (dailyRows.length === 0 && startPos > 0) {
      prevCumHrs = startPos;
      latestCumHrs = Math.max(latestCumHrs, startPos);
    }
    if (!hasRevErr) plannedRevHrs += revTargetHrs;

    const hasValidStop = !!(stopLec && lecByCode[stopLec]);
    if (stopLec && !lecByCode[stopLec] && iso <= todayISO) {
      warnings.push({ code: 'unknown_code', iso: iso, field: 'stopLec', value: stopLec, message: 'Unknown lecture code "' + stopLec + '" on ' + formatIsoToShort_(iso) });
    }
    if (revTill && !lecByCode[revTill] && iso <= todayISO) {
      warnings.push({ code: 'unknown_code', iso: iso, field: 'revTill', value: revTill, message: 'Unknown revision code "' + revTill + '" on ' + formatIsoToShort_(iso) });
    }

    let cumAtDay = prevCumHrs;
    if (hasValidStop && iso <= todayISO) {
      cumAtDay = lecByCode[stopLec].startHrs + Math.min(lecByCode[stopLec].durHrs, stopTimeHrs);
      if (cumAtDay >= latestCumHrs) {
        latestCumHrs = cumAtDay;
        latestStopLec = stopLec;
        latestStopTimeHrs = Math.min(lecByCode[stopLec].durHrs, stopTimeHrs);
      }
    }
    if (revTill && lecByCode[revTill] && iso <= todayISO) latestRevTill = revTill;
    if (!hasPlanPosErr && planPos !== null && (iso < todayISO || (iso === todayISO && doneFlag))) latestPlanPosAsOfYest = planPos;

    const rawWatchedHrs = (hasValidStop && iso <= todayISO) ? Math.max(0, cumAtDay - prevCumHrs) : 0;
    const isPastStudyDay = iso < todayISO && !isDayOff && testHrs <= 0 && lecTargetHrs > 0;
    const logged = hasValidStop || isDayOff || testHrs > 0;

    let creditedWatchedHrs = rawWatchedHrs;
    let scoreWatchedHrs = rawWatchedHrs;
    let dataTrust = 'real';

    // Finding F fix: Consistent opening revision balance convention (first-ever revTill is opening baseline 0h on both log day & after rollover)
    const revLecEndDay = (revTill && lecByCode[revTill]) ? Math.min(mainSyllabusHrs, lecByCode[revTill].endHrs) : prevRevLecHrsRunning;
    let revDoneHrsThisDay = 0;
    if (revTill && lecByCode[revTill] && iso <= todayISO) {
      if (!hasSeenRevTill) {
        prevRevLecHrsRunning = revLecEndDay;
        hasSeenRevTill = true;
        revDoneHrsThisDay = 0;
      } else {
        revDoneHrsThisDay = Math.max(0, (revLecEndDay - prevRevLecHrsRunning) / CONFIG.REV_RATIO);
        hasSeenRevTill = true;
      }
    }
    const hasRevOnlyLog = !hasValidStop && revDoneHrsThisDay > 0.01;

    // Finding F fix: Confirmed revision-only days (like 15 Nov) stay stable (0 video, real data, no unlogged warning)
    // and never receive retroactively smeared video hours from later stops.
    if (isPastStudyDay && !hasValidStop && !hasRevOnlyLog) {
      dataTrust = 'unlogged';
      warnings.push({ code: 'unlogged_day', iso: iso, message: 'Unlogged past study day on ' + formatIsoToShort_(iso) });
      pendingGapRowIndices.push(dailyRows.length);
    } else if (hasValidStop && iso <= todayISO) {
      if (pendingGapRowIndices.length > 0) {
        const span = pendingGapRowIndices.length + 1;
        const share = rawWatchedHrs / span;
        pendingGapRowIndices.forEach(function(idx) {
          dailyRows[idx].creditedWatchedHrs = share;
          dailyRows[idx].scoreWatchedHrs = Math.min(share, dailyRows[idx].lecTargetHrs * 0.45);
          dailyRows[idx].pct = dailyRows[idx].lecTargetHrs > 0 ? Math.round((dailyRows[idx].scoreWatchedHrs / dailyRows[idx].lecTargetHrs) * 100) : 100;
        });
        creditedWatchedHrs = share;
        scoreWatchedHrs = Math.min(share, lecTargetHrs > 0 ? lecTargetHrs : share);
        dataTrust = 'estimated';
        pendingGapRowIndices.length = 0;
      }
    }

    if (iso < todayISO) {
      daysElapsed++;
      if (hasValidStop) prevCumHrs = Math.max(prevCumHrs, cumAtDay);
      if (revTill && lecByCode[revTill]) { prevRevTill = revTill; prevRevLecHrsRunning = Math.max(prevRevLecHrsRunning, revLecEndDay); }
    } else if (iso === todayISO) {
      todayRowIdx = r + 1;
    } else if (iso <= deadlineISO && rawDayOffY) {
      daysOffRemaining++;
    }
    if (rawDayOffY) offDates.push(iso);
    if (testHrs > 0) testDates.push(iso);

    if (hasRowErr) dataTrust = 'error';
    const pct = hasLecErr ? null : (lecTargetHrs > 0 ? Math.round((scoreWatchedHrs / lecTargetHrs) * 100) : 100);

    dailyRows.push({
      sheetRow: r + 1, iso: iso, label: formatShortDate_(rawDate, tz), dayShort: dayShort, dayType: dayType,
      lecTargetHrs: lecTargetHrs, revTargetHrs: revTargetHrs, isDayOff: isDayOff, isRainExplicit: isRainExplicit,
      isPlannedOff: isPlannedOff, isSick: isSick, logged: logged || (revDoneHrsThisDay > 0.01 && (iso < todayISO || doneFlag)), dataTrust: dataTrust, done: doneFlag,
      stopLec: stopLec, stopTimeHrs: stopTimeHrs, watchedHrs: rawWatchedHrs,
      creditedWatchedHrs: creditedWatchedHrs, scoreWatchedHrs: scoreWatchedHrs,
      revDoneHrs: revDoneHrsThisDay, hasRevProgress: revDoneHrsThisDay > 0.01, isRevOnlyWin: rawWatchedHrs <= 0.01 && revDoneHrsThisDay > 0.01,
      pct: pct, cumHrs: cumAtDay, planPos: planPos,
      whatToWatch: whatToWatch, startPos: startPos,
      aheadHrs: (typeof aheadVal === 'number' && !isNaN(aheadVal)) ? aheadVal : null,
      testHrs: testHrs, revTill: revTill, notes: notes, weekendMode: weekendMode
    });
  }

  // Canonical aheadHrs (never goes stale/optimistic when the latest past day is left unlogged)
  const latestAheadHrs = latestPlanPosAsOfYest > 0 ? (latestCumHrs - latestPlanPosAsOfYest) : 0;

  const exactToday = dailyRows.find(function(d) { return d.iso === todayISO; });
  const outOfPlanRange = !exactToday && dailyRows.length > 0;
  if (outOfPlanRange) {
    warnings.push({ code: 'out_of_plan_range', iso: todayISO, message: 'Today (' + formatIsoToShort_(todayISO) + ') is outside Daily Plan rows' });
  }
  const todayObj = exactToday || (dailyRows.length ? dailyRows[Math.min(dailyRows.length - 1, Math.max(0, daysElapsed))] : null);
  const basePrevCumHrs = prevCumHrs;
  const defWdLec = (planConfig && planConfig.wdLec) || CONFIG.DEFAULT_PLAN.wdLec;
  const defWdRev = (planConfig && planConfig.wdRev) || CONFIG.DEFAULT_PLAN.wdRev;
  const todayWatchedMins = todayObj ? Math.round(todayObj.watchedHrs * 60) : 0;
  const todayTargetMins = todayObj ? Math.round((todayObj.lecTargetHrs != null ? todayObj.lecTargetHrs : defWdLec) * 60) : Math.round(defWdLec * 60);
  const todayRevTargetMins = todayObj ? Math.round((todayObj.revTargetHrs != null ? todayObj.revTargetHrs : defWdRev) * 60) : Math.round(defWdRev * 60);

  const revLecObj = latestRevTill ? lecByCode[latestRevTill] : null;
  const revisedLectureHrs = Math.min(mainSyllabusHrs, revLecObj ? revLecObj.endHrs : 0);
  const prevRevLecObj = prevRevTill ? lecByCode[prevRevTill] : null;
  const prevRevLectureHrs = Math.min(mainSyllabusHrs, prevRevLecObj ? prevRevLecObj.endHrs : 0);
  const todayRevObj = (todayObj && todayObj.revTill) ? lecByCode[todayObj.revTill] : null;
  const todayRevLecHrs = todayRevObj ? Math.min(mainSyllabusHrs, todayRevObj.endHrs) : prevRevLectureHrs;
  const todayRevDoneMins = todayObj ? Math.round((todayObj.revDoneHrs || 0) * 60) : Math.max(0, Math.round((todayRevLecHrs - prevRevLectureHrs) * (60 / CONFIG.REV_RATIO)));
  const unrevisedLecHrs = Math.max(0, Math.min(mainSyllabusHrs, latestCumHrs) - revisedLectureHrs);
  const revDebtMins = Math.round((unrevisedLecHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS);
  const revDoneHrs = ((revisedLectureHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS) / 60;

  return {
    lectures: lectures, lecByCode: lecByCode, totalVideoHrs: totalVideoHrs, mainSyllabusHrs: mainSyllabusHrs,
    chapters: chapters, dailyRows: dailyRows, warnings: warnings, outOfPlanRange: outOfPlanRange,
    todayObj: todayObj, todayRowIdx: exactToday ? todayRowIdx : -1, basePrevCumHrs: basePrevCumHrs,
    latestCumHrs: latestCumHrs, latestAheadHrs: latestAheadHrs, latestRevTill: latestRevTill,
    prevRevLectureHrs: prevRevLectureHrs, latestStopLec: latestStopLec, latestStopTimeHrs: latestStopTimeHrs,
    daysElapsed: daysElapsed, daysOffRemaining: daysOffRemaining, offDates: offDates, testDates: testDates,
    plannedRevHrs: plannedRevHrs, todayWatchedMins: todayWatchedMins, todayTargetMins: todayTargetMins,
    todayRevTargetMins: todayRevTargetMins, todayRevDoneMins: todayRevDoneMins,
    revisedLectureHrs: revisedLectureHrs, revDebtMins: revDebtMins, revDoneHrs: revDoneHrs
  };
}

function computeMatch_(facts, todayISO) {
  const chapters = facts.chapters, dailyRows = facts.dailyRows, latestCumHrs = facts.latestCumHrs;
  let liveChapterIdx = chapters.findIndex(function(ch) { return latestCumHrs < ch.endHrs - 0.05; });
  if (liveChapterIdx === -1) liveChapterIdx = chapters.length - 1;
  const liveMatch = chapters[liveChapterIdx];

  let wins = 0;
  chapters.forEach(function(ch, idx) {
    if (idx < liveChapterIdx) { ch.status = 'WON'; ch.result = 'Chased ' + ch.target; wins++; }
    else if (idx === liveChapterIdx) {
      ch.status = 'LIVE';
      const scored = Math.max(0, Math.round((latestCumHrs - ch.startHrs) * 6));
      const need = Math.max(0, ch.target - scored);
      ch.result = 'Need ' + need + ' (' + (need / 6).toFixed(1) + 'h)';
    } else { ch.status = 'UPCOMING'; ch.result = 'Target ' + ch.target; }
  });

  const matchInnings = [], fow = [];
  let matchWickets = 0, matchOversDec = 0;
  const prevChapter = liveChapterIdx > 0 ? chapters[liveChapterIdx - 1] : null;
  let runningPrevCum = 0;
  dailyRows.forEach(function(d) {
    const cumStart = runningPrevCum;
    const cumEnd = d.cumHrs;
    runningPrevCum = cumEnd;
    if (d.iso > todayISO || d.isDayOff) return;
    // v12.8.19: a day belongs to the live match by where its batting STARTED. A day that started before this
    // chapter and ended at (or before) its start only finished the previous chapter, so it is not an innings here
    // (being behind plan used to leave such days in as 0-run rows with planned balls and wickets). A day that
    // started on this chapter stays, even with 0 runs (an unlogged or collapsed day is still a wicket here).
    // 0.05h matches the 3-minute "chapter finished" tolerance in liveChapterIdx above. Today follows the same rule.
    if (cumStart < liveMatch.startHrs - 0.05 && cumEnd <= liveMatch.startHrs + 0.05) return;
    const chapterPlannedHrs = d.planPos > liveMatch.startHrs ? Math.min(d.lecTargetHrs, Math.max(0, d.planPos - liveMatch.startHrs)) : d.lecTargetHrs;
    const effStart = Math.max(cumStart, liveMatch.startHrs);
    const effEnd = Math.max(cumEnd, liveMatch.startHrs);
    const runs = Math.max(0, Math.round((effEnd - liveMatch.startHrs) * 6) - Math.round((effStart - liveMatch.startHrs) * 6));
    const fullDayRuns = Math.round(d.creditedWatchedHrs * 6);
    const priorChapterRuns = (prevChapter && cumStart < liveMatch.startHrs && cumEnd > liveMatch.startHrs) ? Math.max(0, fullDayRuns - runs) : 0;
    const balls = Math.round(chapterPlannedHrs * 6);
    let wicketsDay = 0, badge = '4s 1', dismissal = 'not out', isShort = false;
    if (d.iso === todayISO && !d.done) {
      badge = 'batting'; dismissal = 'batting (in progress)';
      matchOversDec += Math.min(chapterPlannedHrs, d.creditedWatchedHrs);
    } else {
      matchOversDec += chapterPlannedHrs;
      if (d.testHrs > 0) {
        badge = 'test day';
        dismissal = 'not out (Mock Test ' + d.testHrs + 'h)';
      } else if (d.dataTrust === 'unlogged') {
        wicketsDay = 2;
        const wkBeforeU = matchWickets;
        matchWickets = Math.min(10, matchWickets + wicketsDay);
        badge = 'b unlogged';
        dismissal = 'b Unlogged (2W)';
        isShort = true;
        // v12.8.6: no new fall of wicket once all 10 are down
        if (matchWickets > wkBeforeU) fow.push(matchWickets + '-' + Math.max(0, Math.round((d.cumHrs - liveMatch.startHrs) * 6)) + ' (' + d.dayShort + ', unlogged)');
      } else {
        const totT = dayFairTgtHrs_(d); // v12.8.11: Fair Target (DLS) judges the day; Plan Target stays for syllabus maths
        const pctDay = totT > 0 ? Math.round((dayTotCreditHrs_(d) / totT) * 100) : 100;
        if (totT <= 0) { badge = 'rest'; dismissal = 'rest (no target)'; }
        else if (pctDay >= 115) { badge = '6s 1'; dismissal = 'not out (' + pctDay + '%)'; }
        else if (pctDay >= CONFIG.HIT_THRESHOLD_PCT) { badge = pctDay >= 100 ? '4s 1' : 'safe'; dismissal = 'not out (' + pctDay + '%)'; }
        else {
          wicketsDay = pctDay >= 65 ? 1 : 2;
          const wkBefore = matchWickets;
          matchWickets = Math.min(10, matchWickets + wicketsDay);
          badge = pctDay < CONFIG.COLLAPSE_THRESHOLD_PCT ? 'b collapse' : 'b short';
          dismissal = 'b ' + (pctDay < CONFIG.COLLAPSE_THRESHOLD_PCT ? 'Collapse' : 'Short') + ' (' + pctDay + '% · ' + wicketsDay + 'W)';
          isShort = true;
          if (matchWickets > wkBefore) fow.push(matchWickets + '-' + Math.max(0, Math.round((d.cumHrs - liveMatch.startHrs) * 6)) + ' (' + d.dayShort + ', ' + pctDay + '%)');
        }
      }
    }
    if (priorChapterRuns > 0 && prevChapter) dismissal += ' · ' + priorChapterRuns + ' runs in M' + prevChapter.id;
    const dls = !!d.fairMode && !(d.iso === todayISO && !d.done); // v12.8.11: day judged on the office-adjusted target (shown as a small DLS tag)
    matchInnings.push({ day: d.label, badge: badge, dismissal: dismissal, runs: runs, balls: balls, isShort: isShort, dls: dls });
  });

  const rawTodayIdx = dailyRows.findIndex(function(d) { return d.iso === todayISO; });
  const todayListIdx = rawTodayIdx >= 0 ? rawTodayIdx : Math.max(0, dailyRows.length - 1);
  const weekSlice = dailyRows.slice(Math.max(0, todayListIdx - 6), Math.min(dailyRows.length, todayListIdx + 2));
  const weekBalls = weekSlice.map(function(d) {
    if (d.iso > todayISO || (d.iso === todayISO && !d.done) || d.isDayOff) return { label: d.dayShort, status: 'pending' };
    if (d.testHrs > 0) return { label: d.dayShort, status: 'hit' };
    const pctD = dayFairPct_(d);
    if (pctD === null) return { label: d.dayShort, status: 'pending' }; // no target = rest day, never a free hit
    return { label: d.dayShort, status: pctD < CONFIG.HIT_THRESHOLD_PCT ? 'short' : 'hit', dls: !!d.fairMode };
  });

  return { liveChapterIdx: liveChapterIdx, liveMatch: liveMatch, wins: wins, matchInnings: matchInnings, fow: fow, matchWickets: matchWickets, matchOversDec: matchOversDec, weekBalls: weekBalls };
}

// v12.8.8: one rule for judging a day = lectures + revision done vs lectures + revision target
function dayTotTgtHrs_(d) { return Math.max(0, Number(d.lecTargetHrs) || 0) + Math.max(0, Number(d.revTargetHrs) || 0); }
function dayTotCreditHrs_(d) { return Math.max(0, Number(d.creditedWatchedHrs) || 0) + Math.max(0, Number(d.revDoneHrs) || 0); }
function dayTotScoreHrs_(d) { return Math.max(0, Number(d.scoreWatchedHrs) || 0) + Math.max(0, Number(d.revDoneHrs) || 0); }
function dayTotPct_(d) { const t = dayTotTgtHrs_(d); return t > 0 ? (dayTotScoreHrs_(d) / t) * 100 : null; }

// v12.8.11 Office DLS ("Fair Target"). The Plan Target (dayTotTgtHrs_) stays the syllabus truth: ahead/behind,
// worm, Performance Index, Discipline D + L, goal maths and Monte Carlo never change. The Fair Target only judges
// how a weekday was executed when the office day ran long (or short): hits, streaks, crashes, Form dots, Discipline C.
const OFFICE_DLS_ = {
  NORMAL_OFF_DEP_MIN: 1080,   // 6:00 PM normal office exit
  NORMAL_COMMUTE_MIN: 120,    // 2h office -> home
  NORMAL_HOME_ARR_MIN: 1200,  // 8:00 PM normal home arrival
  SETTLE_MIN: 45,             // bath + dinner after reaching home (8:45 PM ready on a normal day)
  MORNING_FLOOR_HRS: 3.75,    // 3h morning + 45m lunch (1:15-2:00 PM) = lectures + revision banked by 2:15 PM
  MAX_EARLY_EXTRA_HRS: 3.0    // an early day adds at most 3h to the target
};
function dayFairTgtHrs_(d) {
  return (d && typeof d.fairTargetHrs === 'number' && isFinite(d.fairTargetHrs)) ? Math.max(0, d.fairTargetHrs) : dayTotTgtHrs_(d);
}
// v12.8.12: when Recovery / Chain-Breaker / Boom-Bust pulls tonight's cap earlier than the pace cap, today's Fair
// Target uses that earlier cap for its evening runway, so obeying a guardrail never turns today red. Today only,
// office days only (the runway needs a home arrival). Never raises a target, never below the 3h 45m morning floor.
function applyGuardrailCapToFair_(facts, lifeData, guardrails, todayISO) {
  const sp = sleepPlan_(lifeData);
  const hard = (guardrails && typeof guardrails.hardCapMin === 'number' && isFinite(guardrails.hardCapMin)) ? guardrails.hardCapMin : sp.paceCapMin;
  if (facts) facts.tonightCapMin = hard;
  const d = (facts && facts.todayObj && facts.todayObj.iso === todayISO) ? facts.todayObj : null;
  if (!d || !(hard < sp.paceCapMin) || typeof d.dlsHomeArrMin !== 'number') return facts;
  const planT = dayTotTgtHrs_(d);
  if (planT <= 0) return facts;
  const K = OFFICE_DLS_;
  const floor = Math.min(planT, K.MORNING_FLOOR_HRS);
  const preCap = dayFairTgtHrs_(d);
  const runway = Math.max(0, (hard - (d.dlsHomeArrMin + K.SETTLE_MIN)) / 60);
  const capped = Math.round(Math.max(floor, Math.min(preCap, floor + runway)) * 100) / 100;
  if (capped >= preCap - 0.005) return facts;
  d.fairTargetHrs = capped;
  d.fairCapMin = hard;
  d.capLostHrs = Math.round((preCap - capped) * 100) / 100;
  if (capped > planT + 0.05) d.fairMode = 'early_office';
  else if (capped < planT - 0.05) d.fairMode = (d.fairMode === 'late_office') ? 'late_office' : 'guardrail_cap';
  else { d.fairMode = null; d.fairTargetHrs = planT; }
  return facts;
}

// v12.8.12: lecture hours with an unlogged gap shared across its days (same hours Form / Stats / v1146 use)
function dayCreditLecHrs_(d) {
  if (!d) return 0;
  return (d.creditedWatchedHrs != null && isFinite(Number(d.creditedWatchedHrs))) ? Math.max(0, Number(d.creditedWatchedHrs)) : Math.max(0, Number(d.watchedHrs) || 0);
}
function dayFairPct_(d) { const t = dayFairTgtHrs_(d); return t > 0 ? (dayTotScoreHrs_(d) / t) * 100 : null; }

// Stamps d.fairTargetHrs / d.fairMode / d.officeLostHrs on every Daily Plan row, once, right after buildDailyFacts_.
// DLS applies only to a weekday study day (not off, not a test day, plan target > 0) that has an office ping
// in Life Data, so a WFH evening outing never earns a fake late-office pass.
function applyOfficeFairTargets_(facts, lifeData) {
  const rows = (facts && Array.isArray(facts.dailyRows)) ? facts.dailyRows : [];
  const src = (lifeData && Array.isArray(lifeData.history) && lifeData.history.length) ? lifeData.history
    : ((lifeData && Array.isArray(lifeData.recent)) ? lifeData.recent : []);
  const byDate = {};
  src.forEach(function(h) { if (h && h.date) byDate[h.date] = h; });
  const pick = function(h, a, b) { return String((h && (h[a] || h[b])) || '').trim(); };
  const capMin = sleepPlan_(lifeData).paceCapMin;
  const K = OFFICE_DLS_;
  rows.forEach(function(d) {
    const planT = dayTotTgtHrs_(d);
    d.fairTargetHrs = planT;
    d.fairMode = null;
    d.officeLostHrs = 0;
    if (!d || d.dayType !== 'wd' || d.isDayOff || (d.testHrs || 0) > 0 || planT <= 0) return;
    const h = byDate[d.iso];
    if (!h) return;
    const offArr = pick(h, 'offArr', 'officeArrivalTime'), offDep = pick(h, 'offDep', 'officeDepartureTime');
    if (!offArr && !offDep) return; // no office ping = no DLS (WFH / personal outing)
    const libArr = pick(h, 'libArr', 'libraryArrivalTime'), homeArr = pick(h, 'homeArr', 'homeArrivalTime');
    const offDepMin = lifeClockMin_(offDep), homeArrMin = lifeClockMin_(homeArr);
    const offArrMin = lifeClockMin_(offArr), libArrMin = lifeClockMin_(libArr);
    // v12.8.12: only a library visit AFTER office counts (your usual 6:30 AM library ping must not hide a late home)
    const officeRefMin = offDepMin !== null ? offDepMin : offArrMin;
    const postOfficeLib = libArrMin !== null && officeRefMin !== null && libArrMin > officeRefMin;
    let effHomeArr = null;
    if (postOfficeLib) effHomeArr = offDepMin !== null ? offDepMin + K.NORMAL_COMMUTE_MIN : null; // post-office library is study, not office
    else if (homeArrMin !== null) effHomeArr = homeArrMin;
    else if (offDepMin !== null) effHomeArr = offDepMin + K.NORMAL_COMMUTE_MIN;
    if (effHomeArr === null || !isFinite(effHomeArr)) return;
    d.dlsHomeArrMin = effHomeArr; // server-only (dailyRows never go to the browser)
    const morningFloor = Math.min(planT, K.MORNING_FLOOR_HRS);
    const evRunwayHrs = Math.max(0, (capMin - (effHomeArr + K.SETTLE_MIN)) / 60);
    if (effHomeArr > K.NORMAL_HOME_ARR_MIN) {
      d.fairTargetHrs = Math.round(Math.max(morningFloor, Math.min(planT, morningFloor + evRunwayHrs)) * 100) / 100;
      if (d.fairTargetHrs < planT - 0.05) {
        d.fairMode = 'late_office';
        d.officeLostHrs = Math.round((planT - d.fairTargetHrs) * 100) / 100;
      } else {
        d.fairTargetHrs = planT;
      }
    } else if (effHomeArr < K.NORMAL_HOME_ARR_MIN) {
      const extraHrs = Math.min(K.MAX_EARLY_EXTRA_HRS, (K.NORMAL_HOME_ARR_MIN - effHomeArr) / 60);
      d.fairTargetHrs = Math.round((planT + extraHrs) * 100) / 100;
      if (d.fairTargetHrs > planT + 0.05) d.fairMode = 'early_office';
      else d.fairTargetHrs = planT;
    }
  });
  return facts;
}

function calcStats_(arr) {
  if (!arr.length) return { n: 0, avg: 0, median: 0, mode: 0, sd: 0, variance: 0, cv: 0, q1: 0, iqr: 0, min: 0, max: 0 };
  const sorted = arr.slice().sort(function(a, b) { return a - b; });
  const n = sorted.length;
  const mean = sorted.reduce(function(s, v) { return s + v; }, 0) / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const variance = sorted.reduce(function(s, v) { return s + Math.pow(v - mean, 2); }, 0) / n;
  const sd = Math.sqrt(variance);
  const q1 = sorted[Math.floor((n - 1) * 0.25)], q3 = sorted[Math.floor((n - 1) * 0.75)];
  const freq = {}; let bestKey = sorted[0], bestCount = 0;
  sorted.forEach(function(v) { const b = Math.round(v * 2) / 2; freq[b] = (freq[b] || 0) + 1; if (freq[b] > bestCount || (freq[b] === bestCount && b > bestKey)) { bestCount = freq[b]; bestKey = b; } });
  return { n: n, avg: Math.round(mean * 10) / 10, median: Math.round(median * 10) / 10, mode: bestKey, sd: Math.round(sd * 100) / 100, variance: Math.round(variance * 100) / 100, cv: Math.round(mean > 0 ? (sd / mean) * 100 : 0), q1: Math.round(q1 * 10) / 10, iqr: Math.round((q3 - q1) * 10) / 10, min: Math.round(sorted[0] * 10) / 10, max: Math.round(sorted[n - 1] * 10) / 10 };
}

function computeStats_(facts, matchResult, todayISO, planConfig) {
  const dailyRows = facts.dailyRows, lectures = facts.lectures, liveMatch = matchResult.liveMatch;
  const deadlineISO = (planConfig && planConfig.deadlineISO) ? planConfig.deadlineISO : CONFIG.DEADLINE_ISO;
  const defWdLec = (planConfig && planConfig.wdLec) || CONFIG.DEFAULT_PLAN.wdLec;

  const wdVals = [], satVals = [], sunVals = [], allVals = [], targetVals = [], evalList = [];
  const totWd = [], totSat = [], totSun = [], totAll = [];
  let hitDays = 0, evalDays = 0, curStreak = 0, maxStreak = 0, curMissStreak = 0, maxMissStreak = 0;
  let bounceOpps = 0, bounceHits = 0, prevWasMiss = false;
  let underHalfPcts = [], lossLib = 0, lossOffHome = 0, lossWknd = 0, combAct = 0, combTgt = 0;
  let wdAct = 0, wdTgt = 0, satAct = 0, satTgt = 0, sunAct = 0, sunTgt = 0;
  const dowMap = {
    Mon: { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 }, Tue: { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 },
    Wed: { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 }, Thu: { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 },
    Fri: { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 }, Sat: { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 },
    Sun: { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 }
  };
  const last7 = [];
  const lecVals = [];
  let chapHrsSum = 0, chapDaysCnt = 0;

  for (let i = 0; i < dailyRows.length; i++) {
    const d = dailyRows[i];
    if (d.iso > todayISO) break;
    const isEvalDay = d.iso < todayISO ? true : d.done;
    if (!isEvalDay) continue;
    // v12.8.9: study on a rest day (day off or 0 target) counts in the trend and averages, never as a hit or miss
    const restStudy_ = function() {
      const lH = Math.max(0, d.creditedWatchedHrs || 0), rvH = Math.max(0, d.revDoneHrs || 0);
      if (lH + rvH <= 0.01) return;
      allVals.push(lH + rvH);
      last7.push({ label: d.dayShort ? d.dayShort.slice(0, 2) : d.iso.slice(-2), hrs: Math.round(lH * 10) / 10, target: 0, revHrs: Math.round(rvH * 10) / 10, revTarget: 0, isToday: d.iso === todayISO, dataTrust: d.dataTrust, isRest: true });
    };
    if (d.isDayOff) { restStudy_(); continue; }

    const dKey = d.dayShort.slice(0, 3);
    const tR = d.revTargetHrs || 0;
    const rH = Math.max(0, d.revDoneHrs || 0);

    // Y3 Fix: Revision done on a Test Sunday STILL counts in dowHeatmap and combined revision totals
    if (d.testHrs > 0) {
      if (dowMap[dKey]) { dowMap[dKey].rA += rH; dowMap[dKey].rT += tR; }
      combAct += rH; combTgt += tR;
      continue;
    }

    const h = Math.max(0, d.creditedWatchedHrs);          // lectures (syllabus position, chapter pace)
    const tL = d.lecTargetHrs || 0;
    const hT = dayTotCreditHrs_(d);                        // v12.8.8: lectures + revision
    const sT = dayTotScoreHrs_(d);
    const tT = dayTotTgtHrs_(d);   // Plan Target (syllabus)
    const fT = dayFairTgtHrs_(d);  // v12.8.11 Fair Target (office DLS): judges hit / miss / bad-day depth
    if (tT <= 0) { if (!(d.testHrs > 0)) restStudy_(); continue; } // rest day: not a hit, not a miss (v12.8.9: hours still count)
    const pct = Math.min(100, (sT / tT) * 100);           // Plan: Recent Form -> Performance Index
    const planRawPct = (sT / tT) * 100;
    const rawPct = (sT / fT) * 100;                        // Fair
    const isHit = rawPct >= CONFIG.HIT_THRESHOLD_PCT;
    const isUnderHalf = d.dataTrust === 'unlogged' || (d.dataTrust === 'estimated' && rawPct < CONFIG.HIT_THRESHOLD_PCT) || rawPct < CONFIG.COLLAPSE_THRESHOLD_PCT;
    const isUnderHalfPlan = d.dataTrust === 'unlogged' || (d.dataTrust === 'estimated' && planRawPct < CONFIG.HIT_THRESHOLD_PCT) || planRawPct < CONFIG.COLLAPSE_THRESHOLD_PCT;

    allVals.push(hT); targetVals.push(tL); lecVals.push(h);
    evalList.push({ iso: d.iso, h: hT, sH: sT, tL: tT, fT: fT, pct: pct, rawPct: rawPct, isHit: isHit, isUnderHalf: isUnderHalf, isUnderHalfPlan: isUnderHalfPlan, rH: rH, dataTrust: d.dataTrust });
    combAct += h + rH; combTgt += tL + tR;

    if (dowMap[dKey]) { dowMap[dKey].n++; dowMap[dKey].lA += h; dowMap[dKey].lT += tL; dowMap[dKey].rA += rH; dowMap[dKey].rT += tR; }
    if (d.dayType === 'sat') { satVals.push(hT); satAct += hT; satTgt += tT; totSat.push(h + rH); }
    else if (d.dayType === 'sun') { sunVals.push(hT); sunAct += hT; sunTgt += tT; totSun.push(h + rH); }
    else { wdVals.push(hT); wdAct += hT; wdTgt += tT; totWd.push(h + rH); }
    totAll.push(h + rH);

    if (d.cumHrs > liveMatch.startHrs) { chapHrsSum += h; chapDaysCnt++; }

    {
      evalDays++;
      if (prevWasMiss) { bounceOpps++; if (isHit) bounceHits++; }
      if (isHit) {
        hitDays++; curStreak++; if (curStreak > maxStreak) maxStreak = curStreak;
        curMissStreak = 0; prevWasMiss = false;
      } else {
        curStreak = 0; curMissStreak++; if (curMissStreak > maxMissStreak) maxMissStreak = curMissStreak;
        prevWasMiss = true;
        const shortH = Math.max(0, fT - hT); // v12.8.11: hours lost vs the Fair Target (office time is not blamed on you)
        if (d.dayType === 'sat' || d.dayType === 'sun') lossWknd += shortH;
        else { const libMiss = Math.max(0, Math.min(3.0, fT) - hT); lossLib += libMiss; lossOffHome += Math.max(0, shortH - libMiss); }
      }
      if (isUnderHalf) underHalfPcts.push(rawPct);
    }
    // v12.8.5: revHrs/revTarget added for the stacked chart. hrs/target stay lectures-only on purpose:
    // recent7Avg, Pace Gap and Scenario Finish compare against lecture pace (the finish date = lectures done).
    last7.push({ label: d.dayShort ? d.dayShort.slice(0, 2) : d.iso.slice(-2), hrs: Math.round(h * 10) / 10, target: Math.round((tL || defWdLec) * 10) / 10, revHrs: Math.round(rH * 10) / 10, revTarget: Math.round(tR * 10) / 10, fairTarget: Math.round(fT * 100) / 100, fairMode: d.fairMode || null, isToday: d.iso === todayISO, dataTrust: d.dataTrust });
  }

  const ovStats = calcStats_(allVals), wdStats = calcStats_(wdVals), satStats = calcStats_(satVals), sunStats = calcStats_(sunVals);
  const hitRatePct = evalDays > 0 ? Math.round((hitDays / evalDays) * 100) : 0;
  const consistencyPct = ovStats.n > 0 ? Math.max(0, Math.min(100, Math.round(100 - ovStats.cv))) : 0;

  let trend7d = 0;
  if (allVals.length >= 4) {
    const k = Math.min(7, Math.floor(allVals.length / 2));
    const rAvg = allVals.slice(-k).reduce(function(s, v) { return s + v; }, 0) / k;
    const pAvg = allVals.slice(-2 * k, -k).reduce(function(s, v) { return s + v; }, 0) / k;
    trend7d = Math.round((rAvg - pAvg) * 10) / 10;
  }

  let wSum = 0, wPctSum = 0;
  for (let i = 0; i < evalList.length; i++) {
    const w = Math.pow(0.85, evalList.length - 1 - i);
    wSum += w; wPctSum += w * evalList[i].pct;
  }
  const recentFormPct = wSum > 0 ? Math.round(wPctSum / wSum) : 0;
  const ptsLec = Math.round((recentFormPct / 100) * CONFIG.WEIGHTS.lec);
  const avgTarget = targetVals.length ? (targetVals.reduce(function(s, v) { return s + v; }, 0) / targetVals.length) : 4.6;
  const daysBehind = Math.round(Math.max(0, -(facts.latestAheadHrs || 0)) / Math.max(1, avgTarget) * 10) / 10;
  const ptsSched = Math.round(Math.max(0, Math.min(1, (5 - daysBehind) / 5)) * CONFIG.WEIGHTS.sched);
  const revDebtHrs = facts.revDebtMins / 60;
  const ptsRev = Math.round(Math.max(0, Math.min(1, (10 - revDebtHrs) / 9)) * CONFIG.WEIGHTS.rev);
  const recent14 = evalList.slice(-14);
  let consecUnderHalf = 0;
  for (let i = 1; i < recent14.length; i++) { if (recent14[i].isUnderHalfPlan && recent14[i - 1].isUnderHalfPlan) consecUnderHalf++; } // Plan: Performance Index
  const ptsNmt = evalList.length ? Math.max(0, CONFIG.WEIGHTS.nmt - consecUnderHalf * 6) : CONFIG.WEIGHTS.nmt;

  const perfScore = Math.min(100, ptsLec + ptsSched + ptsRev + ptsNmt);
  const perfTier = perfScore >= 85 ? 'ELITE FORM' : (perfScore >= 70 ? 'MATCH WINNER' : (perfScore >= 55 ? 'BUILDING' : 'RECOVERING'));
  const studySharpe = ovStats.sd > 0.05 ? Math.round(((ovStats.avg - 3.0) / ovStats.sd) * 100) / 100 : (ovStats.avg > 3 ? 2.0 : 0);
  const last7Days = last7.slice(-7);
  // v12.8.6: pace = lectures + revision (the goal has both finish lines)
  const recent7Avg = last7Days.length ? Math.round((last7Days.reduce(function(s, x) { return s + x.hrs + (x.revHrs || 0); }, 0) / last7Days.length) * 10) / 10 : ovStats.avg;
  const recent7LecAvg = last7Days.length ? Math.round((last7Days.reduce(function(s, x) { return s + x.hrs; }, 0) / last7Days.length) * 10) / 10 : ovStats.avg;

  let oldestUnrevCode = '', oldestUnrevDays = 0;
  const firstUnrev = lectures.find(function(l) {
    const c = String(l.code || '').toLowerCase();
    const isNoRev = c.indexOf('theory') === 0 || c.indexOf('ai_') === 0 || c.indexOf('ai ') === 0 || l.startHrs >= facts.mainSyllabusHrs - 0.02;
    return !isNoRev && l.endHrs > facts.revisedLectureHrs + 0.02 && l.startHrs < facts.latestCumHrs - 0.02;
  });
  if (firstUnrev) {
    oldestUnrevCode = firstUnrev.code;
    const watchRow = dailyRows.find(function(d) { return d.iso <= todayISO && d.cumHrs >= firstUnrev.endHrs - 0.05; });
    if (watchRow) oldestUnrevDays = Math.max(0, diffDaysISO_(watchRow.iso, todayISO));
  }
  let noRevRunDays = 0;
  for (let i = evalList.length - 1; i >= 0; i--) { if (evalList[i].rH > 0.05) break; noRevRunDays++; }
  const bounceBackPct = bounceOpps > 0 ? Math.round((bounceHits / bounceOpps) * 100) : 100;
  const badDayDepthPct = underHalfPcts.length ? Math.round(underHalfPcts.reduce(function(s, v) { return s + v; }, 0) / underHalfPcts.length) : 0;
  const lecOvStats = calcStats_(lecVals);
  const chapPaceHrs = chapDaysCnt > 0 ? Math.round((chapHrsSum / chapDaysCnt) * 10) / 10 : lecOvStats.avg;
  const combinedEffPct = combTgt > 0 ? Math.round((combAct / combTgt) * 100) : 0;

  // v12.8.6: one goal for every card: main lectures by deadlineISO + 3:1 revision by revDeadlineISO, today included
  const goal = computeGoal_(facts, todayISO, planConfig);
  const reqPacePerDay = goal.needPerDay;
  const zeroDayRate = allVals.length ? Math.round((allVals.filter(function(v) { return v < 0.1; }).length / allVals.length) * 100) : 0;
  const totalLoggedHrs = allVals.reduce(function(s, v) { return s + v; }, 0);
  const wkndLoggedHrs = satVals.reduce(function(s, v) { return s + v; }, 0) + sunVals.reduce(function(s, v) { return s + v; }, 0);
  const weekendSharePct = totalLoggedHrs > 0 ? Math.round((wkndLoggedHrs / totalLoggedHrs) * 100) : 0;
  // v12.8.6: real lecture hours per calendar week (days off count as 0), not study-day average x 7
  const todayWatchedH = (facts.todayObj && facts.todayObj.iso === todayISO) ? (facts.todayObj.watchedHrs || 0) : 0;
  const weeklyAvgHrs = facts.daysElapsed > 0 ? Math.round(((Math.max(0, facts.latestCumHrs - todayWatchedH - (dailyRows.length ? (dailyRows[0].startPos || 0) : 0)) / facts.daysElapsed) * 7) * 10) / 10 : 0;

  const tp = todayISO.split('-').map(Number);
  const tdUtc = new Date(Date.UTC(tp[0], tp[1] - 1, tp[2]));
  const monOff = tdUtc.getUTCDay() === 0 ? 6 : tdUtc.getUTCDay() - 1;
  const monUtc = new Date(tdUtc.getTime() - monOff * 86400000);
  const sunUtc = new Date(monUtc.getTime() + 6 * 86400000);
  const monIso = monUtc.getUTCFullYear() + '-' + String(monUtc.getUTCMonth() + 1).padStart(2, '0') + '-' + String(monUtc.getUTCDate()).padStart(2, '0');
  const sunIso = sunUtc.getUTCFullYear() + '-' + String(sunUtc.getUTCMonth() + 1).padStart(2, '0') + '-' + String(sunUtc.getUTCDate()).padStart(2, '0');
  let wkLecDone = 0, wkLecTgt = 0, wkRevDone = 0, wkRevTgt = 0;
  for (let i = 0; i < dailyRows.length; i++) {
    const dr = dailyRows[i];
    if (dr.iso >= monIso && dr.iso <= todayISO) { wkLecDone += (dr.creditedWatchedHrs || 0); wkRevDone += (dr.revDoneHrs || 0); }
    if (dr.iso >= monIso && dr.iso <= sunIso && !dr.isDayOff) { wkLecTgt += (dr.lecTargetHrs || 0); wkRevTgt += (dr.revTargetHrs || 0); }
  }

  const dowHeatmap = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function(k) {
    const m = dowMap[k];
    return { day: k, n: m.n, lecPct: m.lT > 0 ? Math.round((m.lA / m.lT) * 100) : null, revPct: m.rT > 0 ? Math.round((m.rA / m.rT) * 100) : null, lecAvg: m.n > 0 ? Math.round((m.lA / m.n) * 10) / 10 : 0 };
  });

  return {
    weekday: wdStats, sat: satStats, sun: sunStats, overall: ovStats,
    hitRatePct: hitRatePct, hitDays: hitDays, evalDays: evalDays, consistencyPct: consistencyPct, bestDayHrs: ovStats.max, minDayHrs: ovStats.min,
    streak: curStreak, maxStreak: maxStreak, maxMissStreak: maxMissStreak, trend7d: trend7d,
    perfScore: perfScore, perfTier: perfTier, ptsBreakdown: { lec: ptsLec, sched: ptsSched, rev: ptsRev, nmt: ptsNmt },
    recentFormPct: recentFormPct, daysBehind: daysBehind, badDayDepthPct: badDayDepthPct,
    bounceBackPct: bounceBackPct, bounceHits: bounceHits, bounceOpps: bounceOpps,
    oldestUnrevCode: oldestUnrevCode, oldestUnrevDays: oldestUnrevDays, noRevRunDays: noRevRunDays,
    chapPaceHrs: chapPaceHrs, lecAvgHrs: Math.round(lecOvStats.avg * 10) / 10, combinedEffPct: combinedEffPct,
    hoursLost: { lib: Math.round(lossLib * 10) / 10, offHome: Math.round(lossOffHome * 10) / 10, wknd: Math.round(lossWknd * 10) / 10, total: Math.round((lossLib + lossOffHome + lossWknd) * 10) / 10 },
    dowHeatmap: dowHeatmap, sharpe: studySharpe,
    eff: { weekday: wdTgt > 0 ? Math.round((wdAct / wdTgt) * 100) : 0, sat: satTgt > 0 ? Math.round((satAct / satTgt) * 100) : 0, sun: sunTgt > 0 ? Math.round((sunAct / sunTgt) * 100) : 0 },
    recent7Avg: recent7Avg, recent7LecAvg: recent7LecAvg, reqPacePerDay: reqPacePerDay, paceGap: Math.round((recent7Avg - reqPacePerDay) * 10) / 10,
    goal: goal, tot: { weekday: calcStats_(totWd), sat: calcStats_(totSat), sun: calcStats_(totSun), overall: calcStats_(totAll) },
    p25Floor: ovStats.q1 || 0, zeroDayRate: zeroDayRate, weekendSharePct: weekendSharePct, weeklyAvgHrs: weeklyAvgHrs,
    rainDaysUsed: dailyRows.filter(function(d) { return d.iso <= todayISO && d.isRainExplicit; }).length,
    thisWeekLecHrs: Math.round(wkLecDone * 10) / 10, thisWeekLecTargetHrs: Math.round((wkLecTgt || 32) * 10) / 10,
    thisWeekRevHrs: Math.round(wkRevDone * 10) / 10, thisWeekRevTargetHrs: Math.round((wkRevTgt || 10.75) * 10) / 10,
    last7Days: last7Days
  };
}

function mulberry32_(seed) {
  let a = seed >>> 0;
  return function() { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function addDaysISO_(iso, days) {
  const p = iso.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}
function diffDaysISO_(isoA, isoB) {
  const a = isoA.split('-').map(Number), b = isoB.split('-').map(Number);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}

// v12.8.6: exact small-sample helpers (regularized incomplete beta) for Beta and Student-t quantiles
function lnGamma_(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z, y = z, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += g[j] / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function betaCf_(a, b, x) {
  const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-300;
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d; let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function betaInc_(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lnGamma_(a + b) - lnGamma_(a) - lnGamma_(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betaCf_(a, b, x) / a : 1 - bt * betaCf_(b, a, 1 - x) / b;
}
function betaQuantile_(a, b, p) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (betaInc_(a, b, mid) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
function tCdf_(t, df) {
  const x = df / (df + t * t);
  const tail = 0.5 * betaInc_(df / 2, 0.5, x);
  return t >= 0 ? 1 - tail : tail;
}
function tQuantile_(p, df) {
  let lo = 0, hi = 200;
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (tCdf_(mid, df) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

function computeQuantStats_(facts, studyStats, todayISO, planConfig) {
  const dailyRows = facts.dailyRows || [];
  const goal = (studyStats && studyStats.goal) ? studyStats.goal : computeGoal_(facts, todayISO, planConfig);
  const lecISO = goal.lecDeadlineISO, revISO = goal.revDeadlineISO;
  const deadlineISO = lecISO;
  const pc = Object.assign({}, CONFIG.DEFAULT_PLAN, planConfig || {});

  const evalRows = dailyRows.filter(function(d) {
    if (d.iso > todayISO || d.isDayOff || d.testHrs > 0) return false;
    return d.iso < todayISO ? true : d.done;
  });

  // O9a: Real logged days strictly before today for Monte Carlo pools
  const realPastRows = dailyRows.filter(function(d) {
    return d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && d.dataTrust === 'real';
  });

  // v12.8.6: SPI / TCPI count lectures + revision (both finish lines)
  const pastRows = dailyRows.filter(function(d) { return d.iso < todayISO; });
  const plannedLecAsOfYest = pastRows.reduce(function(s, d) { return s + (d.lecTargetHrs || 0); }, 0);
  const plannedRevAsOfYest = pastRows.reduce(function(s, d) { return s + (d.revTargetHrs || 0); }, 0);
  const plannedAsOfYest = plannedLecAsOfYest + plannedRevAsOfYest;
  const spi = plannedAsOfYest > 0 ? Math.round(((facts.latestCumHrs + facts.revDoneHrs) / plannedAsOfYest) * 100) / 100 : 1.0;

  const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
  const revLeft = Math.max(0, facts.mainSyllabusHrs / CONFIG.REV_RATIO - facts.revDoneHrs);
  const remMainHrs = lecLeft;
  const todayRowQ = facts.todayObj || dailyRows.find(function(d) { return d.iso === todayISO; }) || null;
  const todayClosed = Boolean(todayRowQ && (todayRowQ.done || todayRowQ.isDayOff));
  const todayLecRes = (!todayRowQ || todayClosed) ? 0 : Math.max(0, (todayRowQ.lecTargetHrs || 0) - (todayRowQ.watchedHrs || 0));
  const todayRevRes = (!todayRowQ || todayClosed) ? 0 : Math.max(0, (todayRowQ.revTargetHrs || 0) - (todayRowQ.revDoneHrs || 0));
  const tcpiPct = goal.planCapHrs > 0 ? Math.round(((lecLeft + revLeft) / goal.planCapHrs) * 100) : ((lecLeft + revLeft) > 0.01 ? 999 : 0);

  const hrsArr = evalRows.map(function(d) { return dayTotCreditHrs_(d); });
  const meanH = hrsArr.length ? hrsArr.reduce(function(s, v) { return s + v; }, 0) / hrsArr.length : 0;
  let mrSum = 0; for (let i = 1; i < hrsArr.length; i++) mrSum += Math.abs(hrsArr[i] - hrsArr[i - 1]);
  const avgMR = hrsArr.length > 1 ? mrSum / (hrsArr.length - 1) : 0;
  const xmrUcl = Math.round((meanH + 2.66 * avgMR) * 10) / 10;
  const xmrLcl = Math.round(Math.max(0, meanH - 2.66 * avgMR) * 10) / 10;
  const belowLclCount = evalRows.filter(function(d) { return dayTotCreditHrs_(d) < xmrLcl; }).length;
  const underHalfCount = evalRows.filter(function(d) { return dayFairTgtHrs_(d) > 0 && dayTotCreditHrs_(d) < dayFairTgtHrs_(d) * 0.5; }).length; // v12.8.11 Fair

  let ddSq = 0;
  evalRows.forEach(function(d) { const sf = Math.max(0, dayFairTgtHrs_(d) - dayTotCreditHrs_(d)); ddSq += sf * sf; }); // v12.8.11 Fair
  const downsideDev = evalRows.length ? Math.round(Math.sqrt(ddSq / evalRows.length) * 100) / 100 : 0;

  let hh = 0, hm = 0, mh = 0, mm = 0;
  const mkRows = evalRows.filter(function(d) { return dayFairPct_(d) !== null; }); // v12.8.11 Fair (same hit rule as Form)
  for (let i = 1; i < mkRows.length; i++) {
    const pH = dayFairPct_(mkRows[i - 1]) >= CONFIG.HIT_THRESHOLD_PCT, cH = dayFairPct_(mkRows[i]) >= CONFIG.HIT_THRESHOLD_PCT;
    if (pH && cH) hh++; else if (pH && !cH) hm++; else if (!pH && cH) mh++; else mm++;
  }
  const pStayHit = (hh + hm) > 0 ? hh / (hh + hm) : 0.7;
  const pBounce = (mh + mm) > 0 ? mh / (mh + mm) : 0.5;
  const longRunHitPct = (pBounce + (1 - pStayHit)) > 0 ? Math.round((pBounce / (pBounce + (1 - pStayHit))) * 100) : studyStats.hitRatePct;

  // v12.8.6 Monte Carlo: each simulated day replays a real past day (its lecture AND revision hours together).
  // Lectures get that day's lecture hours until the main syllabus is done; after that every hour is revision.
  const toPair = function(d) { return { l: Math.max(0, d.creditedWatchedHrs || 0), r: Math.max(0, d.revDoneHrs || 0) }; };
  const wdPool = realPastRows.filter(function(d) { return d.dayType === 'wd'; }).map(toPair);
  const wkndPool = realPastRows.filter(function(d) { return d.dayType !== 'wd'; }).map(toPair);
  const fbWd = { l: Number(pc.wdLec) || 0, r: Number(pc.wdRev) || 0 };
  const fbWknd = { l: Number(pc.satLec) || 0, r: Number(pc.satRev) || 0 };
  const N_SIM = 500, MAX_DAYS = 240;
  const offSet = {}, testSet = {};
  (facts.offDates || []).forEach(function(iso) { offSet[iso] = true; });
  (facts.testDates || []).forEach(function(iso) { testSet[iso] = true; });
  const startDayOff = ((lecLeft + revLeft) > 0.01 && todayClosed) ? 1 : 0;

  // fixedDay(iso) -> {l, r} or null: lets the what-if pin chosen days to their planned hours
  function runSims_(seed, fixedDay) {
    // v12.8.8: one random stream per run, so a change in one run can't reshuffle every run after it (odds no longer wobble)
    let rng = null;
    const lecOffs = [], allOffs = [];
    let hitLec = 0, hitAll = 0, hitGoal = 0;
    for (let s = 0; s < N_SIM; s++) {
      rng = mulberry32_((seed + Math.imul(s + 1, 2654435761)) >>> 0);
      let lr = lecLeft, rr = revLeft, dayOff = startDayOff, lecDone = lr <= 0.01 ? -1 : null, allDone = null;
      while (dayOff < MAX_DAYS) {
        const iso = addDaysISO_(todayISO, dayOff);
        if (!offSet[iso]) {
          const dow = isoDow_(iso);
          let p = fixedDay ? fixedDay(iso, dow) : null;
          if (!p) {
            const pool = (dow === 0 || dow === 6) ? (wkndPool.length ? wkndPool : [fbWknd]) : (wdPool.length ? wdPool : [fbWd]);
            p = pool[Math.floor(rng() * pool.length)];
          }
          let l = p.l, r = p.r;
          if (testSet[iso]) l = Math.max(0, l - 3);
          if (dayOff === 0) { l = Math.min(l, todayLecRes); r = Math.min(r, todayRevRes); }
          if (lr > 0.01) {
            const use = Math.min(l, lr);
            lr -= use; rr -= (r + (l - use));
            if (lr <= 0.01) lecDone = dayOff;
          } else {
            rr -= (l + r);
          }
          if (lr <= 0.01 && rr <= 0.01) { allDone = dayOff; break; }
        }
        dayOff++;
      }
      const lecOff = lecDone === null ? Infinity : Math.max(0, lecDone);
      const allOff = allDone === null ? Infinity : allDone;
      lecOffs.push(lecOff); allOffs.push(allOff);
      const okLec = isFinite(lecOff) && addDaysISO_(todayISO, lecOff) <= lecISO;
      const okAll = isFinite(allOff) && addDaysISO_(todayISO, allOff) <= revISO;
      if (okLec) hitLec++;
      if (okAll) hitAll++;
      if (okLec && okAll) hitGoal++;
    }
    lecOffs.sort(function(a, b) { return a - b; });
    allOffs.sort(function(a, b) { return a - b; });
    return { lecOffs: lecOffs, allOffs: allOffs, hitLec: hitLec, hitAll: hitAll, hitGoal: hitGoal };
  }
  const isoAt = function(off) { return isFinite(off) ? addDaysISO_(todayISO, off) : null; };
  const base = runSims_(20270105, null);
  const p50ISO = isoAt(base.allOffs[Math.floor(N_SIM * 0.50)]);
  const p80ISO = isoAt(base.allOffs[Math.floor(N_SIM * 0.80)]);
  const lecP50ISO = isoAt(base.lecOffs[Math.floor(N_SIM * 0.50)]);
  const lecP80ISO = isoAt(base.lecOffs[Math.floor(N_SIM * 0.80)]);
  const probByDeadlinePct = Math.round((base.hitGoal / N_SIM) * 100);
  const probLecPct = Math.round((base.hitLec / N_SIM) * 100);
  const probAllPct = Math.round((base.hitAll / N_SIM) * 100);
  const lecLateDays = lecP50ISO ? diffDaysISO_(lecISO, lecP50ISO) : 999;
  const allLateDays = p50ISO ? diffDaysISO_(revISO, p50ISO) : 999;
  const p50DaysVsDeadline = Math.max(lecLateDays, allLateDays);
  const unfinishedPct = Math.round((base.allOffs.filter(function(x) { return !isFinite(x); }).length / N_SIM) * 100);

  // What-if: the next 2 full weekends at their planned hours (lectures + revision), everything else unchanged.
  const rowByISO = {};
  dailyRows.forEach(function(d) { rowByISO[d.iso] = d; });
  const fixedWkndISOs = [];
  let scanSatStarted = false;
  for (let off = 1; off < 60 && fixedWkndISOs.length < 4; off++) {
    const iso = addDaysISO_(todayISO, off);
    if (offSet[iso]) continue;
    const dow = isoDow_(iso);
    if (!scanSatStarted && dow === 6) scanSatStarted = true;
    if (scanSatStarted && (dow === 6 || dow === 0)) fixedWkndISOs.push(iso);
  }
  const fixedWkndSet = {};
  fixedWkndISOs.forEach(function(iso) { fixedWkndSet[iso] = true; });
  const next2WkndsSatLabel = fixedWkndISOs[0] ? formatIsoToShort_(fixedWkndISOs[0]) : '';
  const next2WkndsSunLabel = fixedWkndISOs[1] ? formatIsoToShort_(fixedWkndISOs[1]) : '';
  const planDay = function(iso, dow) {
    const row = rowByISO[iso];
    const l = dow === 6 ? (Number(pc.satLec) || 0) : (Number(pc.sunLec) || 0);
    const r = dow === 6 ? (Number(pc.satRev) || 0) : (Number(pc.sunRev) || 0);
    if (row && ((row.lecTargetHrs || 0) + (row.revTargetHrs || 0)) > 0) return { l: row.lecTargetHrs || 0, r: row.revTargetHrs || 0 };
    return { l: l, r: r };
  };
  const wi = runSims_(20270105, function(iso, dow) { return fixedWkndSet[iso] ? planDay(iso, dow) : null; });
  const next2WkndsAtTargetProbPct = Math.round((wi.hitGoal / N_SIM) * 100);

  const lecHuman = formatIsoToShort_(lecISO);
  const revHuman = formatIsoToShort_(revISO);
  let forecastLabel = 'ON TRACK · BY ' + revHuman;
  if (!p50ISO) forecastLabel = 'UNFINISHABLE (>240d)';
  else if (p50ISO <= lecISO) forecastLabel = 'AHEAD · ALL BY ' + lecHuman;
  else if (p50DaysVsDeadline <= 0) forecastLabel = 'ON TRACK · BY ' + revHuman;
  else if (p50DaysVsDeadline <= 7) forecastLabel = 'AT RISK · ' + p50DaysVsDeadline + 'd LATE';
  else forecastLabel = 'OFF PACE · ' + p50DaysVsDeadline + 'd LATE';

  const hl = studyStats.hoursLost || { lib: 0, offHome: 0, wknd: 0, total: 0 };
  const hlTot = Math.max(0.1, hl.total || 0);
  const paretoLost = [
    { key: 'wknd', label: 'Weekends', hrs: hl.wknd || 0 },
    { key: 'lib', label: 'Library (<3h weekdays)', hrs: hl.lib || 0 },
    { key: 'offHome', label: 'Office / Home (3h–target)', hrs: hl.offHome || 0 }
  ].sort(function(a, b) { return b.hrs - a.hrs; }).map(function(item) {
    return { key: item.key, label: item.label, hrs: item.hrs, sharePct: hl.total > 0 ? Math.round((item.hrs / hlTot) * 100) : 0 };
  });

  let halfDayFloorSavedHrs = 0;
  evalRows.forEach(function(d) { const floor = dayTotTgtHrs_(d) * 0.5; const act = dayTotCreditHrs_(d); if (act < floor) halfDayFloorSavedHrs += (floor - act); });
  // Counterfactual: your real weekday average (lectures + revision), weekends at 85% of plan; finish of everything
  const wdMean = wdPool.length ? (wdPool.reduce(function(s, v) { return s + v.l + v.r; }, 0) / wdPool.length) : (fbWd.l + fbWd.r);
  const fixedSat = ((Number(pc.satLec) || 0) + (Number(pc.satRev) || 0)) * 0.85;
  const fixedSun = ((Number(pc.sunLec) || 0) + (Number(pc.sunRev) || 0)) * 0.85;
  let remFix = lecLeft + revLeft, fixOff = startDayOff;
  while (remFix > 0.01 && fixOff < MAX_DAYS) {
    const iso = addDaysISO_(todayISO, fixOff);
    if (!offSet[iso]) {
      const dow = isoDow_(iso);
      let h = dow === 6 ? fixedSat : (dow === 0 ? fixedSun : wdMean);
      if (testSet[iso]) h = Math.max(0, h - 3);
      if (fixOff === 0) h = Math.min(h, todayLecRes + todayRevRes);
      remFix -= h;
    }
    if (remFix > 0.01) fixOff++;
  }
  const fixedWkndISO = addDaysISO_(todayISO, fixOff);
  const fixedWkndDaysEarlier = p50ISO ? Math.max(0, diffDaysISO_(fixedWkndISO, p50ISO)) : 0;

  // Weekend hit rate: Beta(1+hits, 1+misses) with exact 5% / 95% quantiles (not mean ± 1.645 sd)
  const wkndEval = realPastRows.filter(function(d) { return d.dayType !== 'wd' && dayFairPct_(d) !== null; }); // weekends never get DLS (= Plan)
  const wkndHits = wkndEval.filter(function(d) { return dayFairPct_(d) >= CONFIG.HIT_THRESHOLD_PCT; }).length;
  const wkndN = wkndEval.length;
  const alpha = 1 + wkndHits, beta = 1 + (wkndN - wkndHits);
  const bayesMean = alpha / (alpha + beta);

  // Little's Law, one window: revision queue now ÷ revision done per day over the same last 7 calendar days (incl. today)
  const revDebtHrs = Math.round((facts.revDebtMins / 60) * 10) / 10;
  const winFrom = addDaysISO_(todayISO, -6);
  const winRev = dailyRows.filter(function(d) { return d.iso >= winFrom && d.iso <= todayISO; }).reduce(function(s, d) { return s + (d.revDoneHrs || 0); }, 0);
  const avgDailyRevRate = winRev / 7;
  const littlesWaitDays = avgDailyRevRate > 0.05 ? Math.round((revDebtHrs / avgDailyRevRate) * 10) / 10 : (revDebtHrs > 0 ? 99 : 0);

  return {
    spi: spi, tcpiPct: tcpiPct, deadlineISO: deadlineISO, revDeadlineISO: revISO, forecastLabel: forecastLabel,
    monteCarlo: {
      runs: N_SIM, p50ISO: p50ISO, p80ISO: p80ISO,
      p50Label: p50ISO ? formatIsoToShort_(p50ISO) : 'Unfinishable (>240d)', p80Label: p80ISO ? formatIsoToShort_(p80ISO) : 'Unfinishable (>240d)', unfinishedPct: unfinishedPct,
      lecP50ISO: lecP50ISO, lecP80ISO: lecP80ISO,
      lecP50Label: lecP50ISO ? formatIsoToShort_(lecP50ISO) : 'Unfinishable (>240d)', lecP80Label: lecP80ISO ? formatIsoToShort_(lecP80ISO) : 'Unfinishable (>240d)',
      probByDeadlinePct: probByDeadlinePct, probLecPct: probLecPct, probAllPct: probAllPct,
      lecLateDays: lecLateDays, allLateDays: allLateDays,
      next2WkndsAtTargetProbPct: next2WkndsAtTargetProbPct, next2WkndsSatLabel: next2WkndsSatLabel, next2WkndsSunLabel: next2WkndsSunLabel, p50DaysVsDeadline: p50DaysVsDeadline,
      poolN: { wd: wdPool.length, wknd: wkndPool.length },
      lowConfidence: Math.min(wdPool.length, wkndPool.length) < 8
    },
    markov: { pStayHitPct: Math.round(pStayHit * 100), pBouncePct: Math.round(pBounce * 100), longRunHitPct: longRunHitPct },
    xmr: { mean: Math.round(meanH * 10) / 10, ucl: xmrUcl, lcl: xmrLcl, belowLclCount: belowLclCount, underHalfCount: underHalfCount, downsideDev: downsideDev },
    paretoLost: paretoLost,
    counterfactuals: { fixedWkndISO: fixedWkndISO, fixedWkndLabel: formatIsoToShort_(fixedWkndISO), fixedWkndDaysEarlier: fixedWkndDaysEarlier, halfDayFloorSavedHrs: Math.round(halfDayFloorSavedHrs * 10) / 10 },
    bayesianWknd: { n: wkndN, hits: wkndHits, meanPct: Math.round(bayesMean * 100), low90Pct: Math.round(betaQuantile_(alpha, beta, 0.05) * 100), high90Pct: Math.round(betaQuantile_(alpha, beta, 0.95) * 100) },
    littlesLaw: { revDebtHrs: revDebtHrs, avgDailyRevHrs: Math.round(avgDailyRevRate * 100) / 100, waitDays: littlesWaitDays },
    leftToday: { lecHrs: Math.max(0, Math.round(((facts.todayTargetMins - facts.todayWatchedMins) / 60) * 10) / 10), revHrs: Math.max(0, Math.round(((facts.todayRevTargetMins - facts.todayRevDoneMins) / 60) * 10) / 10) }
  };
}


/**
- v12.2: Verified Master Sheet Early-Warning Analytics, Day-by-Day Backlog Ledger,
- Mon-Sun Regime Bars, EWMA ACWR Pulse, Crash Risk % (counted from your days), and 14-Day Regime Forecast.
 */
function computeV1146Analytics_(facts, studyStats, quant, lifeData, todayISO) {
  const allRows = (facts && facts.dailyRows) ? facts.dailyRows : [];
  const pastRows = allRows.filter(function(r) { return r.iso && r.iso <= todayISO; });
  const futRows = allRows.filter(function(r) { return r.iso && r.iso > todayISO; }).slice(0, 14);

  // 1. Day-by-Day Backlog Ledger (v12.2: exact reconciliation with planPos/cumHrs & revTill endHrs)
  const lecEndMap = {};
  const lecArr = (facts && Array.isArray(facts.lectures)) ? facts.lectures : [];
  for (let li = 0; li < lecArr.length; li++) {
    if (lecArr[li] && lecArr[li].code) lecEndMap[String(lecArr[li].code).trim()] = Number(lecArr[li].endHrs) || 0;
  }
  const mainCapH = (facts && facts.mainSyllabusHrs) ? Number(facts.mainSyllabusHrs) : CONFIG.DEFAULT_MAIN_SYLLABUS_HRS;
  let cumLecT = 0, cumLecA = 0, runRevVideoHrs = 0;
  const ledger = [];
  for (let i = 0; i < pastRows.length; i++) {
    const r = pastRows[i];
    const isOff = !!(r.isDayOff || r.isPlannedOff || r.isRainExplicit);
    const isTodayUnlogged = (r.iso === todayISO) && !r.done && ((Number(r.watchedHrs) || 0) <= 0.01) && ((Number(r.revDoneHrs) || 0) <= 0.01);
    const lecT = isOff ? 0 : (Number(r.lecTargetHrs) || 0);
    const revT = isOff ? 0 : (Number(r.revTargetHrs) || 0);
    // v12.8.9: same lecture hours as Form (an unlogged gap is shared across its days, not dumped on the log day)
    const lecA = (r.creditedWatchedHrs != null && isFinite(Number(r.creditedWatchedHrs))) ? Math.max(0, Number(r.creditedWatchedHrs)) : (Number(r.watchedHrs) || 0);
    const revA = Number(r.revDoneHrs) || 0;
    cumLecT += lecT;
    cumLecA += lecA;
    const rtCode = r.revTill ? String(r.revTill).trim() : '';
    if (rtCode && lecEndMap[rtCode] != null && lecEndMap[rtCode] > runRevVideoHrs) {
      runRevVideoHrs = lecEndMap[rtCode];
    } else if (revA > 0.01) {
      runRevVideoHrs += revA * 3;
    }
    const effCumLec = (r.cumHrs != null && isFinite(Number(r.cumHrs)) && Number(r.cumHrs) > 0) ? Number(r.cumHrs) : cumLecA;
    const effPlanPos = (r.planPos != null && isFinite(Number(r.planPos)) && Number(r.planPos) > 0) ? Number(r.planPos) : cumLecT;
    // On an unlogged today (mid-day before logging), hold yesterday's backlog so mid-day doesn't show a fake +6h penalty
    const prevEntry = ledger.length ? ledger[ledger.length - 1] : null;
    const isTodayOpen = (r.iso === todayISO) && !r.done;
    const basePlanPos = isTodayOpen && (r.startPos != null && isFinite(Number(r.startPos))) ? Number(r.startPos) : effPlanPos;
    const lecBk = isTodayUnlogged && prevEntry
      ? prevEntry.lecBacklog
      : Math.round((basePlanPos - effCumLec) * 10) / 10;
    const unrevBk = isTodayUnlogged && prevEntry
      ? prevEntry.revBacklog
      : Math.round((Math.max(0, Math.min(effCumLec, mainCapH) - runRevVideoHrs) / 3) * 10) / 10;
    const totBk = Math.round((lecBk + unrevBk) * 10) / 10;
    const prevTot = prevEntry ? prevEntry.totalBacklog : 0;
    const netDelta = isTodayUnlogged ? 0 : Math.round((totBk - prevTot) * 10) / 10;
    ledger.push({
      iso: r.iso,
      label: r.label || formatIsoToShort_(r.iso),
      dayShort: r.dayShort || '',
      isOff: isOff,
      isTodayLive: isTodayUnlogged,
      lecTarget: lecT,
      revTarget: revT,
      lecActual: Math.round(lecA * 10) / 10,
      revActual: Math.round(revA * 10) / 10,
      totalActual: Math.round((lecA + revA) * 10) / 10,
      totalTarget: Math.round((lecT + revT) * 10) / 10,
      fairTarget: isOff ? 0 : Math.round(dayFairTgtHrs_(r) * 100) / 100, // v12.8.11: crash / hit ratios use the Fair Target; backlog stays Plan
      isTest: (Number(r.testHrs) || 0) > 0, // v12.8.12: a mock-test day is never a study-day hit or crash (same as Form / Crash Risk)
      lecBacklog: lecBk,
      revBacklog: unrevBk,
      totalBacklog: totBk,
      netDelta: netDelta
    });
  }

  // 2. EWMA ACWR (7d alpha=0.25 vs 28d alpha=2/29) over calendar days
  let aEwma = 0, cEwma = 0;
  const acwrSeries = [];
  for (let i = 0; i < ledger.length; i++) {
    const row = ledger[i];
    const v = row.totalActual;
    if (i === 0) { aEwma = v; cEwma = v; }
    else {
      aEwma = 0.25 * v + 0.75 * aEwma;
      cEwma = (2 / 29) * v + (27 / 29) * cEwma;
    }
    const ratio = cEwma > 0.05 ? Math.round((aEwma / cEwma) * 100) / 100 : 1.0;
    const pct = (!row.isOff && !row.isTest && row.totalTarget > 0) ? (row.totalActual / (row.fairTarget || row.totalTarget)) * 100 : null;
    acwrSeries.push({
      iso: row.iso,
      label: row.label,
      dayShort: row.dayShort,
      acwr: ratio,
      acuteHrs: Math.round(aEwma * 10) / 10,
      chronicHrs: Math.round(cEwma * 10) / 10,
      isOff: row.isOff,
      isCrash: pct !== null && pct < 50
    });
  }
  const latestAcwr = acwrSeries.length ? acwrSeries[acwrSeries.length - 1] : { acwr: 1.0, acuteHrs: 0, chronicHrs: 0 };

  // 3. Study-day distribution: Sortino (MAR 85%), MTBF (<50% crash), Rev Drought, Split SPI, Mon-Sun Bars
  // v12.8.6: today counts only once it is closed (a morning revision log is not a finished 0h lecture day)
  const todayClosedV = !!(facts && facts.todayObj && facts.todayObj.iso === todayISO && facts.todayObj.done);
  const studyDays = ledger.filter(function(r) { return !r.isOff && !r.isTest && r.totalTarget > 0 && (r.iso < todayISO || todayClosedV); });
  const ratios = studyDays.map(function(r) { return r.totalActual / (r.fairTarget || r.totalTarget); });
  const mar = 0.85;
  const meanRatio = ratios.length ? ratios.reduce(function(s, x) { return s + x; }, 0) / ratios.length : 0;
  const downSq = ratios.length ? ratios.reduce(function(s, x) { const d = Math.min(0, x - mar); return s + d * d; }, 0) / ratios.length : 0;
  const downDev = Math.sqrt(downSq);
  const sortino = downDev > 0.01 ? Math.round(((meanRatio - mar) / downDev) * 100) / 100 : (meanRatio >= mar ? 2.0 : 0.0);

  const crashCount = ratios.filter(function(x) { return x < 0.5; }).length;
  const mtbfDays = crashCount > 0 ? Math.round((studyDays.length / crashCount) * 10) / 10 : studyDays.length;

  let revDroughtDays = 0;
  for (let i = studyDays.length - 1; i >= 0; i--) {
    if (studyDays[i].revActual <= 0.02) revDroughtDays++;
    else break;
  }
  // v12.8.6: days before the first "Revised till" log were never tracked, so they are not "skipped revision".
  // The first log day itself carries the opening revision balance, so it counts as a revision day.
  const firstRevRow = allRows.find(function(r) { return r.iso <= todayISO && r.revTill && lecEndMap[String(r.revTill).trim()] != null; });
  const firstRevISO = firstRevRow ? firstRevRow.iso : '';
  const revTrackedDays = firstRevISO ? studyDays.filter(function(r) { return r.iso >= firstRevISO; }) : [];
  const zeroRevDays = revTrackedDays.filter(function(r) { return r.iso > firstRevISO && r.revActual <= 0.02; }).length;

  const totLecT = studyDays.reduce(function(s, r) { return s + r.lecTarget; }, 0);
  const totRevT = studyDays.reduce(function(s, r) { return s + r.revTarget; }, 0);
  const totLecA = studyDays.reduce(function(s, r) { return s + r.lecActual; }, 0);
  const totRevA = studyDays.reduce(function(s, r) { return s + r.revActual; }, 0);
  const lecSpi = totLecT > 0.1 ? Math.round((totLecA / totLecT) * 100) / 100 : 1.0;
  // v12.8.6: revision SPI = all revision credited (incl. the opening balance) ÷ revision planned so far
  const todayRowV = ledger.length && ledger[ledger.length - 1].iso === todayISO ? ledger[ledger.length - 1] : null;
  let revPlanToDate = ledger.filter(function(r) { return r.iso < todayISO; }).reduce(function(s, r) { return s + r.revTarget; }, 0);
  if (todayRowV && (todayClosedV || todayRowV.revActual >= todayRowV.revTarget)) revPlanToDate += todayRowV.revTarget;
  const revDoneAll = (facts && facts.revDoneHrs) ? Number(facts.revDoneHrs) : totRevA;
  const revSpi = revPlanToDate > 0.1 ? Math.round((revDoneAll / revPlanToDate) * 100) / 100 : 1.0;

  function medianOf_(arr) {
    if (!arr.length) return 0;
    const s = arr.slice().sort(function(a, b) { return a - b; });
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  const dowOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dowBars = dowOrder.map(function(d) {
    const sub = studyDays.filter(function(r) { return r.dayShort === d; });
    const pcts = sub.map(function(r) { return (r.totalActual / (r.fairTarget || r.totalTarget)) * 100; });
    const hrs = sub.map(function(r) { return r.totalActual; });
    const tgts = sub.map(function(r) { return r.totalTarget; });
    const meanPct = pcts.length ? Math.round(pcts.reduce(function(a, b) { return a + b; }, 0) / pcts.length) : 0;
    const medPct = Math.round(medianOf_(pcts));
    const medHrs = Math.round(medianOf_(hrs) * 10) / 10;
    const avgTgt = tgts.length ? Math.round((tgts.reduce(function(a, b) { return a + b; }, 0) / tgts.length) * 10) / 10 : 0;
    return { day: d, n: sub.length, medPct: medPct, meanPct: meanPct, medHrs: medHrs, avgTarget: avgTgt };
  });

  const wkdaySubs = studyDays.filter(function(r) { return r.dayShort !== 'Sat' && r.dayShort !== 'Sun'; });
  const sunSubs = studyDays.filter(function(r) { return r.dayShort === 'Sun'; });
  const satSubs = studyDays.filter(function(r) { return r.dayShort === 'Sat'; });
  const wkdayMedPct = Math.round(medianOf_(wkdaySubs.map(function(r) { return (r.totalActual / (r.fairTarget || r.totalTarget)) * 100; })));
  const sunMedPct = Math.round(medianOf_(sunSubs.map(function(r) { return (r.totalActual / (r.fairTarget || r.totalTarget)) * 100; })));
  const sunHits = sunSubs.filter(function(r) { return (r.totalActual / (r.fairTarget || r.totalTarget)) >= 0.9; }).length;
  const wkdayHits = wkdaySubs.filter(function(r) { return (r.totalActual / (r.fairTarget || r.totalTarget)) >= 0.9; }).length;

  // 4. Crash Risk % (counted) + 7-Day Sleep Debt + Wake-Up Time
  const tdLife = (lifeData && lifeData.today) ? lifeData.today : null;
  const dailyLife = (lifeData && Array.isArray(lifeData.recent)) ? lifeData.recent : ((lifeData && Array.isArray(lifeData.daily)) ? lifeData.daily : []);
  let sleepDebt7dHrs = null;
  // v12.8.4: only nights from the last 7 calendar days count (old nights no longer pad the debt)
  const sleepFromISO = todayISO ? addDaysISO_(todayISO, -6) : '';
  const sleepNights = dailyLife.filter(function(x) { return x && x.sleepMin != null && isFinite(Number(x.sleepMin)) && (!sleepFromISO || !x.date || x.date >= sleepFromISO); }).slice(-7);
  if (sleepNights.length >= 2) {
    const sleepTargetMin = sleepPlan_(lifeData).sleepMin;
    const debtMin = sleepNights.reduce(function(s, x) { return s + Math.max(0, sleepTargetMin - Number(x.sleepMin)); }, 0);
    sleepDebt7dHrs = Math.round((debtMin / 60) * 10) / 10;
  }
  let wakeMin = (tdLife && tdLife.wakeMin != null && isFinite(Number(tdLife.wakeMin))) ? Number(tdLife.wakeMin) : null;
  let wakeLabel = (tdLife && tdLife.wakeLabel) ? String(tdLife.wakeLabel) : '';
  let wakeIsYesterday = false;
  let lastWakeISO = wakeMin !== null ? todayISO : '';
  // v12.8.4: fall back to yesterday's wake only. An older wake (e.g. 3 days ago) is never shown as today's
  // and never feeds Crash Risk or Coach; the app shows "No wake log since <date>" instead.
  const wakeYestISO = todayISO ? addDaysISO_(todayISO, -1) : '';
  if (wakeMin === null && dailyLife.length) {
    for (let i = dailyLife.length - 1; i >= 0; i--) {
      const it = dailyLife[i];
      if (!it || it.wakeMin == null || !isFinite(Number(it.wakeMin))) continue;
      if (todayISO && it.date && it.date > todayISO) continue;
      lastWakeISO = it.date || '';
      if (!wakeYestISO || !it.date || it.date >= wakeYestISO) {
        wakeMin = Number(it.wakeMin);
        wakeLabel = it.wakeLabel || formatGuardrailClock_(wakeMin);
        wakeIsYesterday = !!(it.date && todayISO && it.date < todayISO);
      }
      break;
    }
  }
  const todayObj = facts && facts.todayObj;
  const isTodaySunday = todayObj ? (todayObj.dayShort === 'Sun') : false;
  // v12.8.11: one late-wake line for the whole app = wake target + 40 min (5:00 AM), same as Crash Risk
  const wakeLateAfterMin = sleepPlan_(lifeData).wakeMin + 40;
  const wakeLate = (wakeMin !== null && wakeMin > wakeLateAfterMin) ? 1 : 0;
  // v12.8.9 (B1): Crash Risk = your own crash rate (day under 50% of lectures + revision target) for today's
  // situation, counted from past study days: weekday vs weekend, and woke by (wake target + 40 min) or later.
  // Before today's wake is logged it uses the day type alone. Smoothed as (crashes + 1) / (days + 2).
  // Fewer than CRASH_MIN_N matching days = "too few days" (no number). No sleep / HRV add-ons: on your data
  // short nights were your early-wake days (0 crashes in 10), so they pointed the wrong way.
  const CRASH_MIN_N = 4;
  const lateAfterMin = wakeLateAfterMin;
  const isWkndIso = function(iso) { const dw = new Date(iso + 'T12:00:00Z').getUTCDay(); return dw === 0 || dw === 6; };
  const wakeByIso = {};
  const wakeSrc = (lifeData && Array.isArray(lifeData.history) && lifeData.history.length) ? lifeData.history : dailyLife; // full history (server only)
  wakeSrc.forEach(function(it) { if (it && it.date && it.wakeMin != null && isFinite(Number(it.wakeMin))) wakeByIso[it.date] = Number(it.wakeMin); });
  const crashDays = allRows.filter(function(d) {
    return d.iso < todayISO && !d.isDayOff && !((d.testHrs || 0) > 0) && dayFairTgtHrs_(d) > 0;
  }).map(function(d) {
    return { wknd: isWkndIso(d.iso), wake: wakeByIso[d.iso] != null ? wakeByIso[d.iso] : null, crash: (dayFairPct_(d) || 0) < CONFIG.COLLAPSE_THRESHOLD_PCT }; // v12.8.11 Fair
  });
  const todayWknd = todayISO ? isWkndIso(todayISO) : false;
  const todayWakeKnown = wakeMin !== null && !wakeIsYesterday;
  const todayWakeLate = todayWakeKnown ? wakeMin > lateAfterMin : null;
  const crashPool = crashDays.filter(function(x) {
    if (x.wknd !== todayWknd) return false;
    if (!todayWakeKnown) return true;
    return x.wake !== null && (x.wake > lateAfterMin) === todayWakeLate;
  });
  const crashN = crashPool.length;
  const crashC = crashPool.filter(function(x) { return x.crash; }).length;
  const crashRiskPct = crashN >= CRASH_MIN_N ? Math.round(((crashC + 1) / (crashN + 2)) * 100) : null;

  // 5. 14-Day Regime-Stratified Backlog Forecast (Status Quo vs Protected Weekends)
  const wkdMedH = medianOf_(wkdaySubs.map(function(r) { return r.totalActual; })) || 5.2;
  const satMedH = medianOf_(satSubs.map(function(r) { return r.totalActual; })) || 6.4;
  const sunMedH = sunSubs.length ? medianOf_(sunSubs.map(function(r) { return r.totalActual; })) : 1.5;
  const startBk = ledger.length ? ledger[ledger.length - 1].totalBacklog : 0;
  let sqBk = startBk, prBk = startBk;
  const fc14 = [];
  for (let i = 0; i < futRows.length; i++) {
    const fr = futRows[i];
    const isOff = !!(fr.isDayOff || fr.isPlannedOff || fr.isRainExplicit);
    const tgt = isOff ? 0 : ((Number(fr.lecTargetHrs) || 0) + (Number(fr.revTargetHrs) || 0));
    const sqH = isOff ? 0 : (fr.dayShort === 'Sun' ? sunMedH : (fr.dayShort === 'Sat' ? satMedH : wkdMedH));
    const prH = isOff ? 0 : (fr.dayShort === 'Sun' ? Math.max(sunMedH, Math.min(6.0, tgt * 0.75)) : sqH);
    sqBk = Math.round((sqBk + (tgt - sqH)) * 10) / 10;
    prBk = Math.round((prBk + (tgt - prH)) * 10) / 10;
    fc14.push({
      iso: fr.iso,
      label: fr.label || formatIsoToShort_(fr.iso),
      dayShort: fr.dayShort || '',
      targetHrs: Math.round(tgt * 10) / 10,
      sqBacklog: sqBk,
      prBacklog: prBk
    });
  }

  return {
    sortino: sortino,
    meanRatioPct: Math.round(meanRatio * 100),
    ewmaAcwr: latestAcwr.acwr,
    acuteHrs: latestAcwr.acuteHrs,
    chronicHrs: latestAcwr.chronicHrs,
    mtbfDays: mtbfDays,
    crashCount: crashCount,
    studyDayCount: studyDays.length,
    revWipWaitDays: (quant && quant.littlesLaw) ? quant.littlesLaw.waitDays : 0,
    revDebtHrs: (quant && quant.littlesLaw) ? quant.littlesLaw.revDebtHrs : 0,
    avgDailyRevHrs: (quant && quant.littlesLaw) ? quant.littlesLaw.avgDailyRevHrs : 0,
    revDroughtDays: revDroughtDays,
    zeroRevDays: zeroRevDays,
    lecSpi: lecSpi,
    revSpi: revSpi,
    wkdayMedPct: wkdayMedPct,
    wkdayHits: wkdayHits,
    wkdayN: wkdaySubs.length,
    sunMedPct: sunMedPct,
    sunHits: sunHits,
    sunN: sunSubs.length,
    crashRiskPct: crashRiskPct,
    crashFactors: {
      basis: crashN >= CRASH_MIN_N ? (todayWakeKnown ? 'wake' : 'dayType') : 'few',
      isWeekend: todayWknd, wakeKnown: todayWakeKnown, wakeLate: todayWakeLate,
      crashes: crashC, n: crashN, minN: CRASH_MIN_N,
      lateAfterMin: lateAfterMin, lateAfterLabel: formatGuardrailClock_(lateAfterMin),
      lateC: crashDays.filter(function(x) { return x.wake !== null && x.wake > lateAfterMin && x.crash; }).length,
      lateN: crashDays.filter(function(x) { return x.wake !== null && x.wake > lateAfterMin; }).length,
      onC: crashDays.filter(function(x) { return x.wake !== null && x.wake <= lateAfterMin && x.crash; }).length,
      onN: crashDays.filter(function(x) { return x.wake !== null && x.wake <= lateAfterMin; }).length
    },
    revTrackedDayCount: revTrackedDays.length,
    firstRevISO: firstRevISO,
    isTodaySunday: isTodaySunday,
    wakeMin: wakeMin,
    wakeLabel: wakeLabel,
    wakeIsYesterday: wakeIsYesterday,
    lastWakeISO: lastWakeISO,
    wakeLate: wakeLate === 1,
    wakeLateAfterLabel: formatGuardrailClock_(wakeLateAfterMin),
    sleepDebt7dHrs: sleepDebt7dHrs,
    sleepNightsLogged: sleepNights.length,
    backlogLedger: ledger.slice(-14).reverse(),
    backlogTrend14: ledger.slice(-14),
    acwrSeries14: acwrSeries.slice(-14),
    dowBars: dowBars,
    forecast14d: fc14,
    fcEndSqBacklog: fc14.length ? fc14[fc14.length - 1].sqBacklog : startBk,
    fcEndPrBacklog: fc14.length ? fc14[fc14.length - 1].prBacklog : startBk
  };
}

// v12.8.9: one honest Crash Risk phrase for Coach text ('' when there are too few matching days)
function crashRiskLine_(v) {
  const f = (v && v.crashFactors) || {};
  if (!v || typeof v.crashRiskPct !== 'number' || !f.n) return '';
  const kind = (f.isWeekend ? 'weekend' : 'weekday') + (f.wakeKnown ? (f.wakeLate ? ' late-wake' : ' on-time') : '');
  return 'Crash Risk ' + v.crashRiskPct + '% (' + f.crashes + ' of ' + f.n + ' ' + kind + ' days crashed)';
}

function computeCoach_(facts, studyStats, quant, lifeData, guardrails, v1146) {
  const cards = [];
  const todayObj = (facts && facts.todayObj) ? facts.todayObj : null;
  const g = guardrails || {};
  const v = v1146 || {};
  const q = quant || {};
  const mc = q.monteCarlo || {};
  const ll = q.littlesLaw || {};
  const leftToday = q.leftToday || { lecHrs: 0, revHrs: 0 };
  // v12.8.6: odds are for the whole goal: lectures by deadlineISO + revision by revDeadlineISO
  const dlLabel = formatIsoToDayMon_(q.deadlineISO || CONFIG.DEADLINE_ISO) + ' + ' + formatIsoToDayMon_(q.revDeadlineISO || q.deadlineISO || CONFIG.REV_DEADLINE_ISO);
  const nextCode = shortLecCode_((studyStats && studyStats.oldestUnrevCode) || '') || 'oldest chapter';
  const sp = sleepPlan_(lifeData);
  const capLbl = (g && g.hardCapLabel) ? String(g.hardCapLabel) : formatGuardrailClock_(sp.paceCapMin);
  const wakeLbl = sp.wakeLabel;
  const chainLbl = formatGuardrailClock_(sp.chainBreakerMin);
  const recoveryLbl = formatGuardrailClock_(sp.recoveryMin);
  const boomLbl = formatGuardrailClock_(sp.boomBustMin);
  const revHrs = Number((v.revDebtHrs != null ? v.revDebtHrs : ll.revDebtHrs) || 0).toFixed(1);
  const revDrought = Number(v.revDroughtDays || 0);
  const zeroRevDays = Number(v.zeroRevDays || 0);
  const studyDayCount = Number((v.revTrackedDayCount != null ? v.revTrackedDayCount : v.studyDayCount) || 0);
  const sunN = Number(v.sunN || 0);
  const sunHits = Number(v.sunHits || 0);
  const sunMisses = Math.max(0, sunN - sunHits);
  const sunMedPct = Number(v.sunMedPct || 0);
  const wkdayMedPct = Number(v.wkdayMedPct || 0);
  const probPct = Number(mc.probByDeadlinePct || 0);
  const p50Label = mc.p50Label || dlLabel;
  const acwrVal = Number(v.ewmaAcwr || 1.0);
  const mtbfDays = Number(v.mtbfDays || 0);
  const waitStr = (ll.waitDays >= 99) ? '>30d' : ((ll.waitDays || 0) + 'd');
  const todayIsoStr = (todayObj && todayObj.iso) ? String(todayObj.iso) : '';
  const daySeed = todayIsoStr ? Number(todayIsoStr.slice(-2)) || 0 : 0;

  // Determine IST hour for late-weekday New 100% check
  let istHour = 12;
  try {
    const istNow = new Date(Date.now() + 5.5 * 3600000);
    istHour = istNow.getUTCHours();
  } catch (e) {}
  if (typeof v._testIstHour === 'number') istHour = v._testIstHour;

  // Circuit breaker flag: P1 Sleep / Recovery / Chain-Breaker overrides hero-marathon orders
  const isRecovery = !!(g.recovery && g.recovery.active);
  const isChainBreaker = !!(g.chainBreaker && g.chainBreaker.active);
  const isSleepRedline = (v.sleepDebt7dHrs != null && v.sleepDebt7dHrs >= 5.0) || !!v.wakeLate;
  const sleepOverride = isRecovery || isChainBreaker || isSleepRedline;
  let sundaysIncludedInP1 = false;

  // v12.8.11 Office DLS: today's Fair Target vs Plan Target (weekday with an office ping only)
  const fmtHm_ = function(mins) {
    const m = Math.max(0, Math.round(mins));
    const hh = Math.floor(m / 60), mm = m % 60;
    return hh ? (hh + 'h' + (mm ? ' ' + mm + 'm' : '')) : (mm + 'm');
  };
  const dlsMode = (todayObj && !todayObj.isDayOff) ? (todayObj.fairMode || null) : null;
  const dlsPlanH = todayObj ? dayTotTgtHrs_(todayObj) : 0;
  const dlsFairH = todayObj ? dayFairTgtHrs_(todayObj) : 0;
  const dlsDoneH = todayObj ? dayTotScoreHrs_(todayObj) : 0;
  const dlsFloorH = Math.min(dlsPlanH, OFFICE_DLS_.MORNING_FLOOR_HRS);
  const lateOfficeBanked = dlsMode === 'late_office' && dlsDoneH >= dlsFloorH - 0.01;
  // Recovery split for the hours the office ate: the rest of this week's study days (through Sunday)
  const officeRecoveryLine_ = function(lostHrs, who) {
    const lostMin = Math.round(lostHrs * 60);
    const ate = (who || 'Cipla') + ' ate ';
    if (lostMin <= 0 || !todayIsoStr) return '';
    const dow = new Date(todayIsoStr + 'T12:00:00Z').getUTCDay();
    const sundayISO = addDaysISO_(todayIsoStr, (7 - dow) % 7);
    const rest = ((facts && facts.dailyRows) || []).filter(function(r) {
      return r.iso > todayIsoStr && r.iso <= sundayISO && !r.isDayOff && !((r.testHrs || 0) > 0) && dayTotTgtHrs_(r) > 0;
    });
    if (!rest.length) return ate + fmtHm_(lostMin) + ': carry it into next week\'s first study day.';
    const perDay = Math.ceil(lostMin / rest.length);
    const hasSat = rest.some(function(r) { return r.dayShort === 'Sat'; });
    return ate + fmtHm_(lostMin) + ': recover +' + fmtHm_(perDay) + '/day over the next ' + rest.length + ' day' + (rest.length === 1 ? '' : 's') + (hasSat ? ' or +' + fmtHm_(lostMin) + ' on Saturday' : '') + '.';
  };

  if (lateOfficeBanked) {
    const capLost = Number(todayObj.capLostHrs || 0); // v12.8.12: hours tonight's earlier guardrail cap took
    const split = officeRecoveryLine_((todayObj.officeLostHrs || 0) + capLost, capLost > 0.005 ? 'Cipla + tonight\'s ' + capLbl + ' cap' : 'Cipla');
    const msg = 'Late Cipla exit — 2:15 PM target banked, protect ' + capLbl + ' cap.';
    cards.push({
      id: 'late_office_dls', trigger: 'late office (home after 8:00 PM) + 3h 45m banked', priority: 1.15,
      severity: 'WATCH', tag: 'Office DLS', commander: 'Napoleon', sleepOverride: false,
      number: 'Fair ' + fmtHm_(dlsFairH * 60) + ' of plan ' + fmtHm_(dlsPlanH * 60) + ' · ' + fmtHm_(dlsDoneH * 60) + ' banked',
      copy: msg + (split ? ' ' + split : ''), tapeLine: msg,
      rawMath: 'Fair target = 3h 45m morning floor + evening runway (home + 45m settle to ' + capLbl + '), capped at plan. Plan target stays for ahead/behind, worm and deadline maths.',
      why: split || 'Office ate the evening; the morning floor is banked.',
      action: 'Hard Call: Close books at ' + capLbl + '.' + (split ? ' ' + split : '')
    });
  }
  if (dlsMode === 'early_office' && !(todayObj && todayObj.done) && dlsDoneH < dlsFairH - 0.01) {
    const extraMin = Math.round((dlsFairH - dlsPlanH) * 60);
    const homeLbl = (typeof todayObj.dlsHomeArrMin === 'number') ? formatGuardrailClock_(todayObj.dlsHomeArrMin) : 'early';
    const msg = 'Early Cipla exit — home by ' + homeLbl + ', so you have ' + fmtHm_(extraMin) + ' of extra runway before ' + capLbl + '. Fair target today ' + fmtHm_(dlsFairH * 60) + ', ' + fmtHm_((dlsFairH - dlsDoneH) * 60) + ' left.';
    cards.push({
      id: 'early_office_runway', trigger: 'early office (home before 8:00 PM) + fair target not reached', priority: 1.7,
      severity: 'HIGH', tag: 'Office DLS', commander: 'Kobe', sleepOverride: false,
      number: 'Fair ' + fmtHm_(dlsFairH * 60) + ' (plan ' + fmtHm_(dlsPlanH * 60) + ' + ' + fmtHm_(extraMin) + ') · ' + fmtHm_(dlsDoneH * 60) + ' done',
      copy: msg, tapeLine: msg,
      rawMath: 'Early home = extra evening runway (up to +3h, 1h per hour before 8:00 PM). Missing it counts as a miss on Form and lowers Discipline C.',
      why: 'The free runway is time you already have tonight.',
      action: 'Hard Call: Use the extra ' + fmtHm_(extraMin) + ' before ' + capLbl + '.'
    });
  }

  // P1a. Recovery Lock (2-day HRV/RHR dip) — Hannibal
  if (isRecovery) {
    const msg = 'Choose the most good and the least evil. HRV dropped two straight days, so do 1h on ' + nextCode + ' only and close books by ' + recoveryLbl + '.';
    cards.push({
      id: 'recovery_guard', trigger: 'recovery.active', priority: 1.0,
      severity: 'CRITICAL', tag: 'Recovery Lock', commander: 'Hannibal', sleepOverride: true,
      number: '2-day HRV/RHR dip · Recovery lock',
      copy: msg, tapeLine: msg,
      rawMath: 'HRV <20 ms & RHR >82 bpm for 2 straight days beats your 0.25d bounce-back. Pushing full load triggers a multi-day crash.',
      why: 'HRV <20 ms & RHR >82 bpm for 2 straight days beats your 0.25d bounce-back.',
      action: 'Hard Call: Do 1h on ' + nextCode + ' only and close books by ' + recoveryLbl + '.'
    });
  } else if (isChainBreaker) {
    // P1b. Chain-Breaker (Post-midnight weekday) — Napoleon
    const lastBed = (g.chainBreaker && g.chainBreaker.lastBedtimeLabel) ? g.chainBreaker.lastBedtimeLabel : '>12 AM';
    const msg = 'Last bedtime passed ' + lastBed + '. Close books at ' + chainLbl + ' sharp tonight so tomorrow\'s ' + wakeLbl + ' wake-up holds.';
    cards.push({
      id: 'chain_breaker', trigger: 'chainBreaker.active', priority: 1.1,
      severity: 'CRITICAL', tag: 'Chain-Breaker', commander: 'Napoleon', sleepOverride: true,
      number: 'Late night (' + lastBed + ') · ' + chainLbl + ' cap',
      copy: msg, tapeLine: msg,
      rawMath: 'Post-midnight weekdays lead to <5h sleep 84.8% of the time and lift next-day late odds 2.5x.',
      why: 'Post-midnight weekdays lead to <5h sleep 84.8% of the time.',
      action: 'Hard Call: Stop studying at ' + chainLbl + ' tonight to break Night 2.'
    });
  } else if (isSleepRedline) {
    // P1c. Sleep Supply-Line Breaker (7d sleep debt >= 5h or wake after wake target + 40m) — Goggins / Napoleon
    const hasSunTrap = sunN >= 2 && sunMisses >= 2 && sunMedPct < 50;
    const debtPart = v.sleepDebt7dHrs != null ? (v.sleepDebt7dHrs + 'h sleep debt') : 'sleep debt';
    const wakePart = v.wakeLabel ? ('woke ' + v.wakeLabel + (v.wakeIsYesterday ? ' yesterday' : '')) : 'late wake';
    const numLine = hasSunTrap
      ? (sunHits + '/' + sunN + ' Sundays · ' + wakePart + ' · ' + debtPart)
      : (wakePart.charAt(0).toUpperCase() + wakePart.slice(1) + ' · ' + debtPart);
    if (hasSunTrap) sundaysIncludedInP1 = true;
    const msg = 'Deal with it at the Accountability Mirror: phone down at ' + capLbl + ' tonight so you\'re up at ' + wakeLbl + '.';
    cards.push({
      id: 'wake_sunday_cliff', trigger: 'sleepDebt >= 5 || wakeLate (after wake target + 40m)', priority: 1.2,
      severity: 'CRITICAL', tag: 'Sleep Supply Line', commander: 'Goggins', sleepOverride: true,
      number: numLine,
      copy: msg, tapeLine: msg,
      rawMath: (crashRiskLine_(v) ? crashRiskLine_(v) + ' · ' : '') + ((v.crashFactors && v.crashFactors.lateN) ? 'Woke after ' + v.crashFactors.lateAfterLabel + ': ' + v.crashFactors.lateC + ' of ' + v.crashFactors.lateN + ' days crashed vs ' + v.crashFactors.onC + ' of ' + v.crashFactors.onN + ' on time. ' : '') + 'Pre-learning sleep loss cuts encoding (-0.62g).',
      why: (crashRiskLine_(v) || 'Late wakes are your crash days') + '.',
      action: 'Hard Call: Phone down at ' + capLbl + ' tonight so you\'re up at ' + wakeLbl + '.'
    });
  }

  // P2. Revision Debt & Drought — Goggins / Kobe / Maharbal (verified 3-tier rotation)
  if ((Number(revHrs) >= 4) || (studyStats && studyStats.oldestUnrevDays >= 3) || (revDrought >= 3)) {
    const leadQuote = revDrought >= 7
      ? 'You know how to win victory, you do not know how to use it.'
      : ((revDrought >= 5 || Number(revHrs) >= 8)
        ? 'Denial is the ultimate comfort zone.'
        : 'I never get bored with the basics.');
    const commander = revDrought >= 7 ? 'Hannibal' : ((revDrought >= 5 || Number(revHrs) >= 8) ? 'Goggins' : 'Kobe');
    const gapSentence = studyDayCount > 0
      ? (zeroRevDays + ' of ' + studyDayCount + ' days you watched lectures and skipped revision.')
      : ('Lectures ran while revision stalled for ' + revDrought + ' days.');
    const orderSentence = sleepOverride
      ? (isRecovery ? ('Your single hour today goes to ' + nextCode + ', zero lectures.') : ('Bank 45m on ' + nextCode + ', then sleep at ' + capLbl + '.'))
      : ('Open ' + nextCode + ' first, no new lectures.');
    const fullCopy = leadQuote + ' ' + gapSentence + ' ' + orderSentence;
    cards.push({
      id: 'rev_aging', trigger: 'oldestUnrevDays >= 3 || revDebtHrs >= 4', priority: 2.0,
      severity: (Number(revHrs) >= 8 || revDrought >= 4) ? 'CRITICAL' : 'HIGH',
      tag: 'Revision Debt', commander: commander, sleepOverride: sleepOverride,
      number: revHrs + 'h unrevised · ' + revDrought + 'd zero',
      copy: fullCopy, tapeLine: fullCopy,
      rawMath: 'Lecture SPI ' + (v.lecSpi || q.spi || 0) + ' vs Revision SPI ' + (v.revSpi || 0) + ' · Queue wait ' + waitStr + (sleepOverride ? ' · Aligned to P1 sleep cutoff.' : ' · Oldest unrevised: ' + nextCode + '.'),
      why: 'Lecture SPI ' + (v.lecSpi || q.spi || 0) + ' vs Revision SPI ' + (v.revSpi || 0) + ' (' + zeroRevDays + '/' + studyDayCount + ' days had 0h revision).',
      action: 'Hard Call: ' + orderSentence
    });
  }

  // P3. Recurring Sunday Collapse Trap (fixed sunMisses polarity) — Hannibal
  if (!sundaysIncludedInP1 && sunN >= 2 && sunMisses >= 2 && sunMedPct < 50) {
    const msg = 'You know how to win victory, you do not know how to use it. ' + sunHits + '/' + sunN + ' Sundays hit (' + sunMedPct + '% vs ' + wkdayMedPct + '% weekday). Lock ' + capLbl + ' tonight and open ' + nextCode + ' first thing Sunday.';
    cards.push({
      id: 'sunday_trap', trigger: 'sunMisses >= 2 && sunMedPct < 50', priority: 2.4,
      severity: (sunHits === 0 && sunN >= 3) ? 'CRITICAL' : 'HIGH',
      tag: 'Sunday Trap', commander: 'Hannibal', sleepOverride: sleepOverride,
      number: sunHits + '/' + sunN + ' Sundays hit (' + sunMedPct + '%)',
      copy: msg, tapeLine: msg,
      rawMath: 'Sundays median ' + sunMedPct + '% vs weekdays ' + wkdayMedPct + '%' + (crashRiskLine_(v) ? ' · ' + crashRiskLine_(v) : '') + '.',
      why: 'Sundays median ' + sunMedPct + '% vs weekdays ' + wkdayMedPct + '%.',
      action: 'Hard Call: Lock ' + capLbl + ' tonight and start ' + nextCode + ' first thing Sunday.'
    });
  }

  // P4. Surge Cap / Boom-Bust — Napoleon / Hannibal
  // v12.8.8: surge = lectures + revision over the day's lectures + revision target
  const surgeDoneH = todayObj ? (dayCreditLecHrs_(todayObj) + Number(todayObj.revDoneHrs || 0)) : 0; // v12.8.12: shared gap hours
  const surgeTgtH = todayObj ? dayTotTgtHrs_(todayObj) : 0;
  if (todayObj && !todayObj.isDayOff && surgeTgtH > 0 && surgeDoneH >= surgeTgtH + CONFIG.SURGE_CAP_HRS) {
    const msg = 'The moment of greatest peril is the moment of victory. Bank the surplus and shut down at ' + capLbl + ' instead of crashing tomorrow.';
    cards.push({
      id: 'surge_cap', trigger: 'today lectures + revision >= target + 2h', priority: 2.2,
      severity: 'HIGH', tag: 'Surge Cap', commander: 'Napoleon', sleepOverride: sleepOverride,
      number: surgeDoneH.toFixed(1) + 'h logged today · ' + mtbfDays + 'd crash cycle',
      copy: msg, tapeLine: msg,
      rawMath: '+' + (surgeDoneH - surgeTgtH).toFixed(1) + 'h over target (lectures + revision) · EWMA ACWR ' + acwrVal.toFixed(2) + ' · MTBF ' + mtbfDays + 'd.',
      why: 'Over target by ' + (surgeDoneH - surgeTgtH).toFixed(1) + 'h (EWMA ACWR ' + acwrVal.toFixed(2) + ').',
      action: 'Hard Call: Bank the surplus and shut down at ' + capLbl + '.'
    });
  } else if (g.boomBust && g.boomBust.active) {
    const msg = 'The moment of greatest peril is the moment of victory. Hold normal target today and close books by ' + boomLbl + '.';
    cards.push({
      id: 'boom_bust', trigger: 'boomBust.active', priority: 2.3,
      severity: 'HIGH', tag: 'Boom-Bust', commander: 'Napoleon', sleepOverride: sleepOverride,
      number: 'Boom-Bust watch (' + g.boomBust.ratio + 'x on ' + (g.boomBust.sleepMin / 60).toFixed(1) + 'h sleep)',
      copy: msg, tapeLine: msg,
      rawMath: 'Output >1.4x target on <4.5h sleep reliably triggers a 24-48h dip.',
      why: 'Heavy output on under 4.5h sleep triggers a dip within 24-48 hours.',
      action: 'Hard Call: Hold normal target today and close books by ' + boomLbl + '.'
    });
  }

  // P5. Late Weekday New 100% (post-Cipla mental fatigue, NOT sleep redline) — Goggins
  const isWeekday = todayObj ? (todayObj.dayShort !== 'Sat' && todayObj.dayShort !== 'Sun') : false;
  const todayLoggedHrs = todayObj ? (Number(todayObj.watchedHrs || 0) + Number(todayObj.revDoneHrs || 0)) : 0;
  if (isWeekday && todayObj && !todayObj.isDayOff && !sleepOverride && !lateOfficeBanked && istHour >= 20 && todayLoggedHrs <= 0.1) {
    const msg = 'We\'re either getting better or we\'re getting worse. Full target is gone tonight, so do 45 clean minutes on ' + nextCode + ' and sleep by ' + capLbl + '.';
    cards.push({
      id: 'new_100', trigger: 'weekday_evening_zero_logged', priority: 1.8,
      severity: 'HIGH', tag: 'New 100%', commander: 'Goggins', sleepOverride: false,
      number: '0h logged · late weekday window',
      copy: msg, tapeLine: msg,
      rawMath: 'Post-office mental fatigue inflates perceived effort, not encoding (Marcora et al., 2009). 45m floor holds the streak.',
      why: 'Full weekday target is compressed; 45m floor preserves momentum without losing sleep.',
      action: 'Hard Call: Do 45 clean minutes on ' + nextCode + ' and sleep by ' + capLbl + '.'
    });
  }

  // P6. Deadline Math & 14d Forecast — Kobe (<60%) / Napoleon (60-84%)
  if (probPct < 85 || (q.tcpiPct && q.tcpiPct > 100)) {
    const lead = probPct < 60 ? 'I don\'t do fate.' : 'Collect your whole force. Dispense with nothing.';
    const commander = probPct < 60 ? 'Kobe' : 'Napoleon';
    const orderTxt = sleepOverride
      ? (isRecovery ? 'Recover tonight so tomorrow\'s full block actually sticks.' : ('Fix sleep tonight and hit ' + nextCode + ' first thing tomorrow.'))
      : (lateOfficeBanked
        ? ('Late Cipla exit: today\'s fair target is banked. Protect ' + capLbl + ' and hit ' + nextCode + ' first thing tomorrow.')
        : (dlsMode === 'late_office'
          ? ('Late Cipla exit, no free pass: ' + fmtHm_((dlsFairH - dlsDoneH) * 60) + ' left of today\'s fair ' + fmtHm_(dlsFairH * 60) + '. Do it before ' + capLbl + '.')
          : ((dlsMode === 'guardrail_cap' && !(todayObj && todayObj.done) && dlsDoneH < dlsFairH - 0.01)
            ? ('Tonight\'s cap is ' + capLbl + ': ' + fmtHm_((dlsFairH - dlsDoneH) * 60) + ' left of today\'s fair ' + fmtHm_(dlsFairH * 60) + '. Stop at the cap.')
          : ((dlsMode === 'early_office' && !(todayObj && todayObj.done) && dlsDoneH < dlsFairH - 0.01)
            ? ('Early Cipla exit: ' + fmtHm_((dlsFairH - dlsDoneH) * 60) + ' left of today\'s fair ' + fmtHm_(dlsFairH * 60) + '. Use the extra runway before ' + capLbl + '.')
            : kobeTodayOrder_(leftToday)))));
    const msg = lead + ' ' + orderTxt;
    cards.push({
      id: 'tcpi_forecast', trigger: 'probByDeadline < 85% || tcpi > 100%', priority: 3.0,
      severity: probPct < 60 ? 'HIGH' : 'WATCH',
      tag: 'Deadline Math', commander: commander, sleepOverride: sleepOverride,
      number: probPct + '% odds · ' + dlLabel,
      copy: msg, tapeLine: msg,
      rawMath: 'Lectures P50: ' + (mc.lecP50Label || p50Label) + ' · All done P50: ' + p50Label + ' · 14d forecast ' + (v.fcEndSqBacklog >= 0 ? '+' : '') + (v.fcEndSqBacklog || 0) + 'h status quo vs ' + (v.fcEndPrBacklog >= 0 ? '+' : '') + (v.fcEndPrBacklog || 0) + 'h if weekends hold (SPI ' + (q.spi || 0) + ').',
      why: 'Lectures P50: ' + (mc.lecP50Label || p50Label) + ' · All done P50: ' + p50Label + ' · SPI ' + (q.spi || 0) + '.',
      action: 'Hard Call: ' + orderTxt
    });
  } else {
    // P8. Hot Streak / Pace Lock — Kobe / Goggins rotation
    const streakQuote = (daySeed % 2 === 0) ? 'Job\'s not finished.' : 'I\'m haunted by my future goals, not my past failures.';
    const msg = streakQuote + ' Hold the ' + capLbl + ' cutoff tonight and open ' + nextCode + ' at ' + wakeLbl + ' tomorrow.';
    cards.push({
      id: 'pace_lock', trigger: 'on_track', priority: 4.5,
      severity: 'WATCH', tag: 'Pace Lock', commander: (daySeed % 2 === 0) ? 'Kobe' : 'Goggins', sleepOverride: sleepOverride,
      number: probPct + '% odds · ' + dlLabel + ' · on pace',
      copy: msg, tapeLine: msg,
      rawMath: 'P50: ' + p50Label + ' · Lecture SPI ' + (v.lecSpi || q.spi || 0) + ' · Revision SPI ' + (v.revSpi || 0) + (crashRiskLine_(v) ? ' · ' + crashRiskLine_(v) : '') + '.',
      why: 'Pace clears ' + dlLabel + ' without heroics (P50: ' + p50Label + ').',
      action: 'Hard Call: Hold ' + capLbl + ' tonight and open ' + nextCode + ' at ' + wakeLbl + '.'
    });
  }

  // P7. Workload Cadence & MTBF — Napoleon / Kobe
  if (!cards.some(function(c) { return c.id === 'surge_cap' || c.id === 'boom_bust'; })) {
    const isOverload = acwrVal > 1.5;
    const isLowMtbf = (v.crashCount || 0) > 0 && mtbfDays < 7;
    const numTxt = isOverload
      ? ('EWMA ACWR ' + acwrVal.toFixed(2) + ' · Overload')
      : (isLowMtbf ? ('Crashing every ' + mtbfDays + ' days') : ('EWMA ACWR ' + acwrVal.toFixed(2) + ' · MTBF ' + mtbfDays + 'd'));
    const msg = isOverload
      ? 'The moment of greatest peril is the moment of victory. Pull back inside 0.8-1.3 ACWR tomorrow before a fatigue cliff hits.'
      : (isLowMtbf
        ? 'The moment of greatest peril is the moment of victory. Drop the 10h spikes and do 6.5h two days straight.'
        : 'I\'m a carthorse when it comes to work. Keep stacking clean days inside the 0.8-1.3 band.');
    cards.push({
      id: 'acwr_pulse', trigger: 'ewma_acwr_check', priority: isOverload ? 2.1 : 4.0,
      severity: isOverload ? 'HIGH' : 'WATCH',
      tag: 'Cadence', commander: 'Napoleon', sleepOverride: sleepOverride,
      number: numTxt,
      copy: msg, tapeLine: msg,
      rawMath: 'EWMA ACWR ' + acwrVal.toFixed(2) + ' · 7d acute ' + (v.acuteHrs || 0) + 'h vs 28d chronic ' + (v.chronicHrs || 0) + 'h · MTBF ' + mtbfDays + ' study days.',
      why: '7d acute ' + (v.acuteHrs || 0) + 'h vs 28d chronic ' + (v.chronicHrs || 0) + 'h · MTBF ' + mtbfDays + 'd.',
      action: 'Hard Call: ' + (isOverload ? 'Pull back inside 0.8-1.3 ACWR tomorrow.' : 'Stack steady 6.5h days back-to-back.')
    });
  }

  // Fallback anchors so card always has 3-4 clean signals
  if (cards.length < 3) {
    const msg = (typeof v.crashRiskPct === 'number' ? 'Crash risk is ' + v.crashRiskPct + '% today. ' : '') + 'Close books at ' + capLbl + ' to keep ' + wakeLbl + ' locked.';
    cards.push({
      id: 'sleep_anchor', trigger: 'sleep_anchor', priority: 5.5,
      severity: 'WATCH', tag: 'Sleep Cutoff', commander: 'Napoleon', sleepOverride: sleepOverride,
      number: 'Sleep cutoff · ' + capLbl,
      copy: msg, tapeLine: msg,
      rawMath: '7d sleep debt ' + (v.sleepDebt7dHrs != null ? v.sleepDebt7dHrs + 'h' : 'untracked') + ' · Last wake ' + (v.wakeLabel || 'untracked') + '.',
      why: 'Guarding bedtime protects tomorrow morning.',
      action: 'Hard Call: Close books at ' + capLbl + '.'
    });
  }
  if (cards.length < 3) {
    const msg = 'I never get bored with the basics. Clear ' + nextCode + ' before adding extra lectures.';
    cards.push({
      id: 'rev_rhythm', trigger: 'rev_rhythm', priority: 6.0,
      severity: 'WATCH', tag: 'Revision Queue', commander: 'Kobe', sleepOverride: sleepOverride,
      number: 'Revision queue · ' + revHrs + 'h waiting',
      copy: msg, tapeLine: msg,
      rawMath: 'Queue wait ' + waitStr + ' · 3:1 revision track.',
      why: 'Daily revision prevents multi-day droughts.',
      action: 'Hard Call: Clear ' + nextCode + ' first.'
    });
  }

  // Day-off override: keep calm planned-rest card at top without false panic
  if (todayObj && todayObj.isDayOff) {
    cards.unshift({
      id: 'day_off_rest', trigger: 'today.isDayOff', priority: 0.5,
      severity: 'WATCH', tag: 'Planned Off', commander: 'Napoleon', sleepOverride: false,
      number: 'Planned off day · ' + dlLabel + ' at ' + probPct + '%',
      copy: 'Recharge cleanly today. Keep tonight\'s ' + capLbl + ' bedtime so tomorrow opens on time at ' + wakeLbl + '.',
      tapeLine: 'Planned off day. Hold ' + capLbl + ' bedtime for tomorrow\'s ' + wakeLbl + ' start.',
      rawMath: 'Day off = Y excluded from streak & crash metrics · Next up: ' + nextCode + '.',
      why: 'Planned off day.',
      action: 'Hard Call: Protect tonight\'s ' + capLbl + ' bedtime.'
    });
  }

  cards.sort(function(a, b) { return a.priority - b.priority; });
  return cards.slice(0, 4);
}

function computeDisciplineIndex_(facts, todayISO) {
  const allRows = (facts && facts.dailyRows) ? facts.dailyRows : [];
  const eligible = allRows.filter(function(d) {
    if (!d || !d.iso) return false;
    if (d.iso > todayISO) return false;
    if (d.iso === todayISO && !d.logged && !d.done) return false;
    if (d.isDayOff || d.testHrs > 0 || d.dataTrust === 'error') return false;
    if (dayTotTgtHrs_(d) <= 0) return false;
    return true;
  });
  const win = eligible.slice(-28);
  const n = win.length;
  if (n === 0) {
    return {
      score: 0, n: 0, windowMax: 28,
      C: 0, D: 0, L: 0,
      ptsC: 0, ptsD: 0, ptsL: 0,
      gini: 0, surgeShare: 0, daysInBacklog: 0, maxBacklogRun: 0
    };
  }

  // Consistency (C, wt 40): 1 - Gini(min(1, r_t)), r_t = actual / target
  const u = [];
  let sumU = 0;
  for (let i = 0; i < n; i++) {
    const d = win[i];
    const lecH_ = dayCreditLecHrs_(d); // v12.8.12: shared gap hours; an unlogged gap day counts its share (else the hours vanish)
    const actual = (d.logged || lecH_ > 0) ? lecH_ + Math.max(0, Number(d.revDoneHrs) || 0) : 0;
    const rt = dayFairTgtHrs_(d) > 0 ? (actual / dayFairTgtHrs_(d)) : 0; // v12.8.11: C on the Fair Target (capped at 1 below); D + L stay on Plan
    const ut = Math.min(1, Math.max(0, rt));
    u.push(ut);
    sumU += ut;
  }
  let gini = 0;
  let C = 0;
  if (sumU > 1e-9) {
    if (n === 1) {
      C = u[0];
    } else {
      let absDiffSum = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          absDiffSum += Math.abs(u[i] - u[j]);
        }
      }
      gini = absDiffSum / (2 * n * sumU);
      C = Math.max(0, Math.min(1, 1 - gini));
    }
  }

  // Discipline (D, wt 35, anti-cramming): 1 - EWMA_0.15(max(0, actual - target)) / EWMA_0.15(actual)
  const alpha = 0.15;
  let ewmaSurge = 0;
  let ewmaAct = 0;
  for (let i = 0; i < n; i++) {
    const d = win[i];
    const lecH_ = dayCreditLecHrs_(d); // v12.8.12: shared gap hours; an unlogged gap day counts its share (else the hours vanish)
    const actual = (d.logged || lecH_ > 0) ? lecH_ + Math.max(0, Number(d.revDoneHrs) || 0) : 0;
    const surge = Math.max(0, actual - dayTotTgtHrs_(d));
    if (i === 0) {
      ewmaSurge = surge;
      ewmaAct = actual;
    } else {
      ewmaSurge = alpha * surge + (1 - alpha) * ewmaSurge;
      ewmaAct = alpha * actual + (1 - alpha) * ewmaAct;
    }
  }
  const surgeShare = ewmaAct > 1e-9 ? (ewmaSurge / ewmaAct) : 0;
  const D = ewmaAct > 1e-9 ? Math.max(0, Math.min(1, 1 - surgeShare)) : 0;

  // Lagging (L, wt 25, duration underwater): 1 - 0.5*(days_in_backlog / N) - 0.5*(R_max / N), backlog > 0.5h
  // v12.8.8: backlog = lectures behind plan + revision behind plan (revision planned to date minus revision done to date)
  const revBehindByIso = {};
  (function() {
    const rows = (facts.dailyRows || []).filter(function(r) { return r.iso <= todayISO; });
    let perDay = 0, firstRev = -1;
    rows.forEach(function(r, i) { perDay += Math.max(0, r.revDoneHrs || 0); if (firstRev < 0 && r.revTill) firstRev = i; });
    const baseline = Math.max(0, (facts.revDoneHrs || 0) - perDay); // revision before the first "Revised till" log
    let cumT = 0, cumD = 0;
    rows.forEach(function(r, i) {
      if (!r.isDayOff) cumT += Math.max(0, r.revTargetHrs || 0);
      cumD += Math.max(0, r.revDoneHrs || 0) + (i === Math.max(0, firstRev) ? baseline : 0);
      revBehindByIso[r.iso] = Math.max(0, cumT - cumD);
    });
  })();
  let daysInBacklog = 0;
  let curRun = 0;
  let maxRun = 0;
  for (let i = 0; i < n; i++) {
    const d = win[i];
    const lecBehind = (d.aheadHrs !== null && d.aheadHrs !== undefined)
      ? Math.max(0, -d.aheadHrs)
      : Math.max(0, (d.planPos || 0) - (d.cumHrs || 0));
    const backlogHrs = lecBehind + (revBehindByIso[d.iso] || 0);
    if (backlogHrs > 0.5) {
      daysInBacklog++;
      curRun++;
      if (curRun > maxRun) maxRun = curRun;
    } else {
      curRun = 0;
    }
  }
  const L = Math.max(0, Math.min(1, 1 - 0.5 * (daysInBacklog / n) - 0.5 * (maxRun / n)));

  const ptsC = Math.round(40 * C * 10) / 10;
  const ptsD = Math.round(35 * D * 10) / 10;
  const ptsL = Math.round(25 * L * 10) / 10;
  const score = Math.max(0, Math.min(100, Math.round(40 * C + 35 * D + 25 * L)));

  return {
    score: score,
    n: n,
    windowMax: 28,
    C: Math.round(C * 1000) / 1000,
    D: Math.round(D * 1000) / 1000,
    L: Math.round(L * 1000) / 1000,
    ptsC: ptsC,
    ptsD: ptsD,
    ptsL: ptsL,
    gini: Math.round(gini * 1000) / 1000,
    surgeShare: Math.round(surgeShare * 1000) / 1000,
    daysInBacklog: daysInBacklog,
    maxBacklogRun: maxRun
  };
}

function computeExperiment_(facts, exp, todayISO) {
  if (!exp || !exp.startISO) return null;
  const asOfISO = todayISO || (facts && facts.todayObj && facts.todayObj.iso) || '';
  const win = Math.max(3, Number(exp.windowDays) || 14);
  const filter = exp.dayFilter || 'all';
  const preStart = addDaysISO_(exp.startISO, -win), postEnd = addDaysISO_(exp.startISO, win - 1);
  const inFilter = function(d) {
    if (filter === 'wknd' && d.dayType === 'wd') return false;
    if (filter === 'wd' && d.dayType !== 'wd') return false;
    return true;
  };
  const classifyWindow = function(rows) {
    const eligible = [];
    const excl = { offDays: 0, testDays: 0, unloggedDays: 0, futureDays: 0, revOnlyDays: 0 };
    rows.forEach(function(d) {
      if (!inFilter(d)) return;
      if (asOfISO && d.iso > asOfISO) { excl.futureDays++; return; }
      if (d.isDayOff) { excl.offDays++; return; }
      if (d.testHrs > 0) { excl.testDays++; return; }
      if (!d.logged) { excl.unloggedDays++; return; }
      if (d.isRevOnlyWin) excl.revOnlyDays++;
      eligible.push(d);
    });
    return { eligible: eligible, excl: excl };
  };
  const preAll = (facts.dailyRows || []).filter(function(d) { return d.iso >= preStart && d.iso < exp.startISO; });
  const postAll = (facts.dailyRows || []).filter(function(d) { return d.iso >= exp.startISO && d.iso <= postEnd; });
  const preCls = classifyWindow(preAll);
  const postCls = classifyWindow(postAll);

  const summarize = function(rows) {
    const n = rows.length;
    if (!n) return { n: 0, meanHrs: 0, sd: 0, hitPct: 0, revDays: 0, meanRevHrs: 0 };
    const vals = rows.map(function(d) { return dayTotCreditHrs_(d); });
    const mean = vals.reduce(function(s, v) { return s + v; }, 0) / n;
    const varSum = n > 1 ? vals.reduce(function(s, v) { return s + Math.pow(v - mean, 2); }, 0) / (n - 1) : 0;
    const hits = rows.filter(function(d) { return (dayFairPct_(d) || 0) >= CONFIG.HIT_THRESHOLD_PCT; }).length; // v12.8.11 Fair
    const revDays = rows.filter(function(d) { return (d.revDoneHrs || 0) > 0.01; }).length;
    const meanRevHrs = rows.reduce(function(s, d) { return s + (d.revDoneHrs || 0); }, 0) / n;
    return {
      n: n,
      meanHrs: Math.round(mean * 100) / 100,
      sd: Math.round(Math.sqrt(varSum) * 100) / 100,
      hitPct: Math.round((hits / n) * 100),
      revDays: revDays,
      meanRevHrs: Math.round(meanRevHrs * 100) / 100
    };
  };
  const pre = summarize(preCls.eligible), post = summarize(postCls.eligible);
  const deltaHrs = Math.round((post.meanHrs - pre.meanHrs) * 100) / 100;
  const se = (pre.n > 1 && post.n > 1) ? Math.sqrt((pre.sd * pre.sd) / pre.n + (post.sd * post.sd) / post.n) : null;
  // v12.8.6: small samples -> Welch t (not z = 1.645) for the 90% range
  let tCrit = 1.645;
  if (se !== null && se > 0) {
    const va = (pre.sd * pre.sd) / pre.n, vb = (post.sd * post.sd) / post.n;
    const df = Math.pow(va + vb, 2) / ((va * va) / (pre.n - 1) + (vb * vb) / (post.n - 1));
    if (isFinite(df) && df > 0) tCrit = tQuantile_(0.95, df);
  }
  const ciLow = se !== null ? Math.round((deltaHrs - tCrit * se) * 100) / 100 : null;
  const ciHigh = se !== null ? Math.round((deltaHrs + tCrit * se) * 100) / 100 : null;
  let verdict = 'INCONCLUSIVE (CI crosses 0)';
  if (pre.n < 3 || post.n < 3) verdict = 'TOO EARLY (n < 3)';
  else if (ciLow !== null && ciLow > 0) verdict = 'HIGHER LECTURE HRS (+' + deltaHrs + 'h/d)';
  else if (ciHigh !== null && ciHigh < 0) verdict = 'LOWER LECTURE HRS (' + deltaHrs + 'h/d)';
  return {
    id: exp.id || 'exp_1',
    name: exp.name || 'Personal Experiment',
    startISO: exp.startISO,
    windowDays: win,
    dayFilter: filter,
    outcomeMeasured: 'Credited lecture hrs & >=90% lecture-target hit rate (observational, not causal)',
    exclusions: { pre: preCls.excl, post: postCls.excl },
    pre: pre,
    post: post,
    deltaHrs: deltaHrs,
    deltaHitPct: post.hitPct - pre.hitPct,
    ci90: se !== null ? [ciLow, ciHigh] : null,
    lowSampleWarning: pre.n < 7 || post.n < 7,
    verdict: verdict
  };
}

function formatGuardrailClock_(minsSinceMidnight) {
  const mNorm = ((Math.round(minsSinceMidnight) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mNorm / 60);
  const mm = mNorm % 60;
  const h12 = h24 % 12 || 12;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  return h12 + ':' + (mm < 10 ? '0' : '') + mm + ' ' + ap;
}

/**
- Fix 3: Single shared Boom-Bust evaluator for both today and yesterday.
- Formula: (loggedLecHrs + creditedRevHrs) / (lecTargetHrs + revTargetHrs).
- Triggers ONLY on strict unrounded ratio > 1.4 AND strict sleepMin < 270.
 */
function evalBoomBustDay_(loggedLecHrs, creditedRevHrs, lecTargetHrs, revTargetHrs, sleepMin, isDayOff) {
  if (isDayOff) return { active: false, reason: 'off_day', ratio: 0, sleepMin: null };
  const totalTarget = (Number(lecTargetHrs) || 0) + (Number(revTargetHrs) || 0);
  if (totalTarget <= 0) return { active: false, reason: 'zero_target', ratio: 0, sleepMin: null };
  if (sleepMin === null || sleepMin === undefined || !isFinite(Number(sleepMin))) {
    return { active: false, reason: 'missing_sleep', ratio: 0, sleepMin: null };
  }
  const slp = Number(sleepMin);
  const totalLogged = (Number(loggedLecHrs) || 0) + (Number(creditedRevHrs) || 0);
  const loggedSec = Math.round(totalLogged * 3600);
  const targetSec = Math.round(totalTarget * 3600);
  const ratio = totalLogged / totalTarget;
  // Exact integer-second 1.4x (7/5) comparison eliminates IEEE-754 float jitter at 7:00:00 vs 7:00:01
  const active = (loggedSec * 5 > targetSec * 7) && slp < 270;
  return {
    active: active,
    reason: active ? 'triggered' : 'below_threshold',
    ratio: Math.round(ratio * 100) / 100,
    rawRatio: ratio,
    sleepMin: Math.round(slp)
  };
}

/**
- Fix 6: Extract numbered teaching-day integer from lecture code (e.g. '17_1' -> 17, '27_2' -> 27).
- Standalone amendments ('Amend_MF') and reserve ('Theory*', 'AI*') return null so they never inflate the day count.
 */
function parseTeachingDayNum_(code) {
  const s = String(code || '').trim();
  const m = s.match(/^(\d+)_/);
  return m ? parseInt(m[1], 10) : null;
}

function isReserveLecture_(lec, mainCap) {
  if (!lec) return true;
  const c = String(lec.code || '').trim().toLowerCase();
  return c.indexOf('theory') === 0 || c.indexOf('ai_') === 0 || c.indexOf('ai ') === 0 || lec.startHrs >= mainCap - 0.02;
}

/**
- Fix 6: Compute Revision-First Lock using numbered teaching days (not raw file/video-part count).
- Partial-day convention:
-   - watchedMaxDay = highest numbered teaching day with any watched progress (startHrs < latestCumHrs - 0.02)
-   - revisedMaxDay = day number of latestRevTill (or highest numbered day with endHrs <= revisedLectureHrs + 0.02; 0 if none)
-   - dayGap = max(0, watchedMaxDay - revisedMaxDay)
-   - Reference: revised through 17_1 (day 17), watched through 27_1 (day 27) -> dayGap = 10, nextCode = '17_2'.
-   - Amendments never inflate dayGap, but remain eligible in sequence as nextCode.
 */
function computeRevisionLock_(facts) {
  const lectures = (facts && facts.lectures) ? facts.lectures : [];
  const mainCap = (facts && facts.mainSyllabusHrs) ? facts.mainSyllabusHrs : CONFIG.DEFAULT_MAIN_SYLLABUS_HRS;
  const revHrs = (facts && facts.revisedLectureHrs) ? facts.revisedLectureHrs : 0;
  const latestCum = (facts && facts.latestCumHrs) ? facts.latestCumHrs : 0;
  const latestRevTill = (facts && facts.latestRevTill) ? String(facts.latestRevTill).trim() : '';

  const eligibleUnrev = lectures.filter(function(l) {
    if (isReserveLecture_(l, mainCap)) return false;
    return l.endHrs > revHrs + 0.02 && l.startHrs < latestCum - 0.02;
  });

  let watchedMaxDay = 0;
  let revisedMaxDay = 0;
  const revTillDay = parseTeachingDayNum_(latestRevTill);
  if (revTillDay !== null) revisedMaxDay = revTillDay;

  for (let i = 0; i < lectures.length; i++) {
    const l = lectures[i];
    if (isReserveLecture_(l, mainCap)) continue;
    const dNum = parseTeachingDayNum_(l.code);
    if (dNum === null) continue;
    if (l.startHrs < latestCum - 0.02 && dNum > watchedMaxDay) {
      watchedMaxDay = dNum;
    }
    if (revHrs > 0.02 && l.endHrs <= revHrs + 0.02 && dNum > revisedMaxDay) {
      revisedMaxDay = dNum;
    }
  }

  const dayGap = eligibleUnrev.length === 0 ? 0 : Math.max(0, watchedMaxDay - revisedMaxDay);
  const nextLec = eligibleUnrev.length ? eligibleUnrev[0] : null;
  const nextCode = nextLec ? nextLec.code : '';
  const nextTopic = nextLec ? String(nextLec.topic || nextLec.concepts || '').trim() : '';

  return {
    active: dayGap >= 6,
    unit: 'teaching_days',
    unrevisedCount: dayGap,
    unrevisedPartsCount: eligibleUnrev.length,
    watchedMaxDay: watchedMaxDay,
    revisedMaxDay: revisedMaxDay,
    threshold: 6,
    nextCode: nextCode,
    nextLabel: nextCode ? shortLecCode_(nextCode) : '',
    nextTopic: nextTopic,
    revDebtMins: (facts && facts.revDebtMins) ? facts.revDebtMins : 0
  };
}

/**
- Pure v11.0.1 Guardrails Engine (testable offline in Node.js without SpreadsheetApp).
- Enforces:
-   - Strict calendar-date freshness (Fix 4)
-   - Rollover-identical Boom-Bust arithmetic (Fix 3)
-   - Numbered teaching-day Revision-First Lock (Fix 6)
-   - Travel-safe Day Mode metadata (Fix 7)
-   - Unified Priority Cascade with monotonic hardCapMin (higher priority NEVER relaxes a stricter active cutoff)
 */
// v12.8.5: one sleep plan from Life Data -> Settings (wake_target_time, sleep_target_min).
// Pace cap = wake target - sleep target - 15m wind-down; the stricter caps keep their old spacing
// (Boom-Bust -15m, Chain-Breaker -30m, Recovery -45m), so the guardrail ladder works the same as before.
// ===== v12.8.7: Life tab (Time Audit, Body & Focus extras, What Moves Your AFM, Last 7 Days) + worm chart =====
function lifeClockMin_(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const h = parseInt(m[1], 10), mm = parseInt(m[2], 10);
  return (h >= 0 && h <= 23 && mm >= 0 && mm <= 59) ? h * 60 + mm : null;
}
function lifeMedian_(arr) {
  const a = (arr || []).filter(function(x) { return typeof x === 'number' && isFinite(x); }).slice().sort(function(x, y) { return x - y; });
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}
function lifeMean_(arr) {
  const a = (arr || []).filter(function(x) { return typeof x === 'number' && isFinite(x); });
  return a.length ? a.reduce(function(s, x) { return s + x; }, 0) / a.length : null;
}
function lifeAddDaysIso_(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// Commute minutes from one day's pings: Home -> (Library ->) Office -> Home. Only legs with both ends count.
function lifeTravelMin_(h) {
  if (!h) return null;
  const hd = lifeClockMin_(h.homeDep), la = lifeClockMin_(h.libArr), ld = lifeClockMin_(h.libDep);
  const oa = lifeClockMin_(h.offArr), od = lifeClockMin_(h.offDep), ha = lifeClockMin_(h.homeArr);
  let total = 0, legs = 0;
  const leg = function(a, b) { if (a !== null && b !== null && b > a && b - a <= 240) { total += b - a; legs++; } };
  if (la !== null) { leg(hd, la); leg(ld, oa); } else { leg(hd, oa); }
  leg(od, ha);
  return legs ? total : null;
}

function computeLife_(facts, studyStats, lifeData, todayISO) {
  if (!lifeData || !lifeData.configured) return null;
  const hist = Array.isArray(lifeData.history) ? lifeData.history : [];
  const byDate = {};
  hist.forEach(function(h) { if (h && h.date) byDate[h.date] = h; });
  const sp = sleepPlan_(lifeData);
  const settings = lifeData.settings || {};
  const dailyRows = (facts && facts.dailyRows) ? facts.dailyRows : [];
  const rowByIso = {};
  dailyRows.forEach(function(d) { rowByIso[d.iso] = d; });
  const dowOf = function(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay(); };
  const phoneOn = function(iso) { const nx = byDate[lifeAddDaysIso_(iso, 1)]; return (nx && typeof nx.phonePrevMin === 'number') ? nx.phonePrevMin : null; };
  const afmHrsOf = function(d) { return Math.max(0, d.creditedWatchedHrs || 0) + Math.max(0, d.revDoneHrs || 0); };
  const tgtHrsOf = function(d) { return (d.lecTargetHrs || 0) + (d.revTargetHrs || 0); };
  const fairHrsOf = function(d) { return dayFairTgtHrs_(d); }; // v12.8.11 Fair Target (office DLS)

  // ---- 1. Today's Time Audit (raw parts; the browser does the live clock maths) ----
  // v12.8.20: one builder per day, so the Life tab can step back through the last 5 days (timeAuditHistory)
  const lateExitMin = (typeof settings.lateExitMin === 'number') ? settings.lateExitMin : OFFICE_DLS_.NORMAL_OFF_DEP_MIN; // Settings late_exit_time (v12.8.11: 18:00 fallback)
  const t = byDate[todayISO] || {}; // today's Life Data row (the levers below read it too)
  const buildTimeAudit = function(iso) {
    const isTodayIso = iso === todayISO;
    const t = byDate[iso] || {};
    const row = rowByIso[iso] || null;
    // v12.8.12: shared gap hours (same as Form), so a catch-up log today never shows the Time Audit as done
    const studyMin = row ? Math.round((dayCreditLecHrs_(row) + Math.max(0, row.revDoneHrs || 0)) * 60)
      : (isTodayIso ? Math.round((facts.todayWatchedMins || 0) + (facts.todayRevDoneMins || 0)) : 0);
    // v12.8.11: the day's need uses the Fair Target (late office lowers it, early office raises it)
    const targetMin = row ? Math.round(fairHrsOf(row) * 60)
      : (isTodayIso ? Math.round((facts.todayTargetMins || 0) + (facts.todayRevTargetMins || 0)) : 0);
    const offDepMin = lifeClockMin_(t.offDep);
    // v12.8.16: the day's Train Ping Leave time (Daily Raw col P) replaces the Settings library_plan_end when present
    const trainLeaveMin = lifeClockMin_(t.trainLeave || '');
    const libPlanStart = lifeClockMin_(settings.libraryPlanStart || ''), libPlanEnd = trainLeaveMin !== null ? trainLeaveMin : lifeClockMin_(settings.libraryPlanEnd || '');
    const la = lifeClockMin_(t.libArr), ld = lifeClockMin_(t.libDep), oa = lifeClockMin_(t.offArr);
    const dw = dowOf(iso);
    return {
      date: iso,
      wakeMin: (typeof t.wakeMin === 'number') ? t.wakeMin : null,
      // v12.8.12: tonight's active cap today; earlier days use the plain pace cap
      capMin: (isTodayIso && facts && typeof facts.tonightCapMin === 'number') ? facts.tonightCapMin : sp.paceCapMin,
      sleepMin: (typeof t.sleepMin === 'number' && isFinite(t.sleepMin) && t.sleepMin > 0) ? Math.round(t.sleepMin) : null, // v12.8.15: last night, for the 24h bar
      pings: { homeDep: t.homeDep || '', libArr: t.libArr || '', libDep: t.libDep || '', offArr: t.offArr || '', offDep: t.offDep || '', homeArr: t.homeArr || '' },
      trainLeave: trainLeaveMin !== null ? (t.trainLeave || '') : '', // v12.8.16: display only
      studyMin: studyMin,
      targetMin: targetMin,
      leftMin: Math.max(0, targetMin - studyMin),
      isPlannedOff: !!(row && row.isDayOff),
      travelMin: lifeTravelMin_(t),
      officeMin: (oa !== null && offDepMin !== null && offDepMin > oa) ? offDepMin - oa : null,
      libMin: (la !== null && ld !== null && ld > la) ? ld - la : null,
      libPlanMin: (libPlanStart !== null && libPlanEnd !== null && libPlanEnd > libPlanStart) ? libPlanEnd - libPlanStart : null,
      libDeltaMin: (la !== null && libPlanStart !== null) ? la - libPlanStart : null,
      lateExitMin: lateExitMin,
      lateByMin: (offDepMin !== null && lateExitMin !== null && offDepMin > lateExitMin) ? offDepMin - lateExitMin : 0,
      settleMin: OFFICE_DLS_.SETTLE_MIN,
      planMin: row ? Math.round(tgtHrsOf(row) * 60) : targetMin,
      fairMode: row ? (row.fairMode || null) : null,
      // v12.8.16: Life tab overhaul inputs (display only). Library plan end (Train Ping leave when sent), weekday flag
      libPlanStartMin: libPlanStart,
      libPlanEndMin: libPlanEnd,
      isWeekday: dw >= 1 && dw <= 5
    };
  };
  const timeAudit = buildTimeAudit(todayISO);
  // Usual weekday ping times = median of the last 10 earlier weekdays that have that ping (pings began 30 Nov 2026,
  // so n is small at first; the browser shows an upcoming stop only when n >= 2).
  timeAudit.normalHomeMin = OFFICE_DLS_.NORMAL_HOME_ARR_MIN;
  timeAudit.usual = (function() {
    const prior = hist.filter(function(h) { const dw = dowOf(h.date); return h && h.date && h.date < todayISO && dw >= 1 && dw <= 5; });
    const out = {};
    ['libArr', 'offArr', 'offDep', 'homeArr'].forEach(function(k) {
      const vals = prior.map(function(h) { return lifeClockMin_(h[k] || ''); }).filter(function(v) { return v !== null; }).slice(-10);
      const med = lifeMedian_(vals);
      out[k] = med === null ? null : { min: Math.round(med), n: vals.length };
    });
    return out;
  })();
  // v12.8.19: Cipla -> Home commute = median of each earlier weekday's own (home_arrival - office_departure), last 10
  // such days, 30-240 min, no library stop after office. Fewer than 3 days: the 2h office -> home constant.
  timeAudit.commuteHome = (function() {
    const vals = hist.filter(function(h) { const dw = dowOf(h.date); return h && h.date && h.date < todayISO && dw >= 1 && dw <= 5; })
      .map(function(h) {
        const od = lifeClockMin_(h.offDep || ''), ha = lifeClockMin_(h.homeArr || ''), la = lifeClockMin_(h.libArr || '');
        if (od === null || ha === null) return null;
        if (la !== null && la > od && la < ha) return null;
        const g = ha - od;
        return (g >= 30 && g <= 240) ? g : null;
      })
      .filter(function(v) { return v !== null; }).slice(-10);
    const med = vals.length >= 3 ? lifeMedian_(vals) : null;
    return { min: med === null ? OFFICE_DLS_.NORMAL_COMMUTE_MIN : Math.round(med), n: vals.length, fallback: med === null };
  })();

  // v12.8.20: the last 5 days ending today, same shape (today = the timeAudit object above), for the Life tab date stepper
  const timeAuditHistory = [];
  for (let k = 4; k >= 1; k--) timeAuditHistory.push(buildTimeAudit(lifeAddDaysIso_(todayISO, -k)));
  timeAuditHistory.push(timeAudit);

  // ---- 2. Study days joined with Life Data (one row per finished, non-off, non-test plan day) ----
  const days = [];
  dailyRows.forEach(function(d) {
    if (d.iso > todayISO) return;
    if (d.iso === todayISO && !d.done) return;
    if (d.isDayOff || (d.testHrs || 0) > 0) return;
    const tgt = fairHrsOf(d); // v12.8.11: crash = under 50% of the Fair Target
    if (tgt <= 0) return;
    const h = byDate[d.iso] || {};
    const hrs = afmHrsOf(d);
    days.push({
      iso: d.iso, dow: dowOf(d.iso), hrs: hrs, tgt: tgt, crash: hrs < tgt * (CONFIG.COLLAPSE_THRESHOLD_PCT / 100),
      wake: (typeof h.wakeMin === 'number') ? h.wakeMin : null, steps: (typeof h.steps === 'number') ? h.steps : null,
      office: !!h.offArr, library: !!h.libArr, phone: phoneOn(d.iso)
    });
  });
  const isWkday = function(x) { return x.dow >= 1 && x.dow <= 5; };
  const MIN_N = 5, PRELIM_N = 40;
  const lever = function(key, label, aLbl, bLbl, aSet, bSet, extra) {
    const aH = aSet.map(function(x) { return x.hrs; }), bH = bSet.map(function(x) { return x.hrs; });
    const aMed = lifeMedian_(aH), bMed = lifeMedian_(bH);
    const minN = Math.min(aSet.length, bSet.length);
    const ready = extra && typeof extra.ready === 'boolean' ? extra.ready : (aSet.length >= 1 && bSet.length >= 1);
    const crashPct = function(set) { return set.length ? Math.round(100 * set.filter(function(x) { return x.crash; }).length / set.length) : null; };
    return Object.assign({
      key: key, label: label, aLabel: aLbl, bLabel: bLbl,
      aN: aSet.length, bN: bSet.length, n: aSet.length + bSet.length,
      aMedHrs: aMed !== null ? Math.round(aMed * 10) / 10 : null, bMedHrs: bMed !== null ? Math.round(bMed * 10) / 10 : null,
      deltaHrs: (aMed !== null && bMed !== null) ? Math.round((aMed - bMed) * 10) / 10 : null,
      aCrashPct: crashPct(aSet), bCrashPct: crashPct(bSet),
      status: ready ? 'active' : 'collecting', collectN: minN, collectOf: MIN_N,
      prelim: (aSet.length + bSet.length) < PRELIM_N
    }, extra || {});
  };
  const todayWake = timeAudit.wakeMin;
  const todayDow = dowOf(todayISO);
  const levers = [];
  levers.push(lever('wake', 'Wake ≤4:30 AM vs after 5:00 AM', '≤4:30', '>5:00',
    days.filter(function(x) { return x.wake !== null && x.wake <= 270; }),
    days.filter(function(x) { return x.wake !== null && x.wake > 300; }),
    { todaySide: todayWake === null ? null : (todayWake <= 270 ? 'a' : (todayWake > 300 ? 'b' : null)) }));
  const wk = days.filter(isWkday);
  const pingOfficeDays = wk.filter(function(x) { return x.office; }).length;
  const usePings = pingOfficeDays >= MIN_N;
  // v12.8.12: office pings only exist from the first pinged day (location shortcut went live 30 Nov 2026).
  // Days before it keep the steps rule (>= 4000 steps = office), so old Cipla days never flip to "Home".
  const firstOfficePingISO = wk.reduce(function(m, x) { return (x.office && (!m || x.iso < m)) ? x.iso : m; }, '');
  const usePingsFor = function(x) { return usePings && !!firstOfficePingISO && x.iso >= firstOfficePingISO; };
  const isOfficeDay = function(x) { return usePingsFor(x) ? x.office : (x.office || (x.steps !== null && x.steps >= 4000)); };
  const wkKnown = wk.filter(function(x) { return usePingsFor(x) || x.office || x.steps !== null; });
  const todayOffice = !!t.offArr || (!usePings && typeof t.steps === 'number' && t.steps >= 4000);
  levers.push(lever('home', 'Home vs Office weekdays', 'Home', 'Office',
    wkKnown.filter(function(x) { return !isOfficeDay(x); }), wkKnown.filter(isOfficeDay),
    { method: usePings ? 'pings' : 'steps', officePingDays: pingOfficeDays,
      todaySide: (todayDow >= 1 && todayDow <= 5 && todayOffice) ? 'b' : null }));
  levers.push(lever('weekday', 'Weekday vs Weekend', 'Weekday', 'Weekend',
    days.filter(isWkday), days.filter(function(x) { return !isWkday(x); }),
    { todaySide: (todayDow >= 1 && todayDow <= 5) ? 'a' : 'b' }));
  const libA = wk.filter(function(x) { return x.library; }), libB = wk.filter(function(x) { return !x.library; });
  levers.push(lever('library', 'Library ROI (weekdays)', 'Library', 'No library', libA, libB,
    { ready: libA.length >= MIN_N && libB.length >= MIN_N, todaySide: t.libArr ? 'a' : null }));
  const ph = days.filter(function(x) { return x.phone !== null; });
  const phMed = lifeMedian_(ph.map(function(x) { return x.phone; }));
  const phLo = phMed === null ? [] : ph.filter(function(x) { return x.phone <= phMed; });
  const phHi = phMed === null ? [] : ph.filter(function(x) { return x.phone > phMed; });
  levers.push(lever('phone', 'Screen-Time Tax', 'Lighter phone days', 'Heavier phone days', phLo, phHi,
    { ready: phLo.length >= MIN_N && phHi.length >= MIN_N, splitMin: phMed !== null ? Math.round(phMed) : null, todaySide: null }));
  // a lever with fewer than MIN_N days on either side always shows as collecting (except the 3 that are live from day 1)
  levers.forEach(function(L) { if (L.key !== 'library' && L.key !== 'phone' && (L.aN < 1 || L.bN < 1)) L.status = 'collecting'; });

  // ---- 3. Last 7 calendar days (today included while open) ----
  const last7 = [];
  for (let k = 6; k >= 0; k--) {
    const iso = lifeAddDaysIso_(todayISO, -k);
    const d = rowByIso[iso] || null;
    const h = byDate[iso] || {};
    const isToday = iso === todayISO;
    last7.push({
      iso: iso, dow: dowOf(iso), isToday: isToday,
      wakeMin: (typeof h.wakeMin === 'number') ? h.wakeMin : null,
      sleepMin: (typeof h.sleepMin === 'number') ? Math.round(h.sleepMin) : null,
      // v12.8.20: the night before (sleep onset on this date's row), e.g. "11:05 PM"; bedRelMin < 0 = before midnight
      bedRelMin: (typeof h.bedtimeRelMin === 'number' && isFinite(h.bedtimeRelMin)) ? Math.round(h.bedtimeRelMin) : null,
      bedtimeLabel: (typeof h.bedtimeRelMin === 'number' && isFinite(h.bedtimeRelMin)) ? formatRelMinClock_(h.bedtimeRelMin) : '',
      phoneMin: phoneOn(iso) !== null ? Math.round(phoneOn(iso)) : null,
      travelMin: lifeTravelMin_(h),
      afmHrs: d ? Math.round(afmHrsOf(d) * 10) / 10 : null,
      tgtHrs: d ? Math.round(tgtHrsOf(d) * 10) / 10 : null,
      fairTgtHrs: d ? Math.round(fairHrsOf(d) * 10) / 10 : null, // v12.8.11: AFM cell tint matches Form
      dls: !!(d && d.fairMode),
      isOff: !!(d && d.isDayOff)
    });
  }

  // ---- 4. Body & Focus extras: HRV & RHR vs 6-month baseline, social jetlag ----
  const base = lifeData.baseline || null;
  const recentH = hist.filter(function(h) { return h.date <= todayISO && h.date > lifeAddDaysIso_(todayISO, -7); });
  const rhr7 = lifeMean_(recentH.map(function(h) { return h.restingHrBpm; }));
  const hrv7 = lifeMean_(recentH.map(function(h) { return h.hrvSdnnMs; }));
  let latestHrv = null, latestRhr = null;
  for (let i = hist.length - 1; i >= 0; i--) {
    const h = hist[i];
    if (h.date > todayISO) continue;
    if (!latestHrv && typeof h.hrvSdnnMs === 'number') latestHrv = { date: h.date, value: Math.round(h.hrvSdnnMs * 10) / 10 };
    if (!latestRhr && typeof h.restingHrBpm === 'number') latestRhr = { date: h.date, value: Math.round(h.restingHrBpm) };
    if (latestHrv && latestRhr) break;
  }
  const mids = [];
  hist.forEach(function(h) {
    if (h.date > todayISO || h.date <= lifeAddDaysIso_(todayISO, -28)) return;
    if (typeof h.bedtimeRelMin === 'number' && typeof h.wakeMin === 'number' && h.wakeMin > h.bedtimeRelMin && h.wakeMin - h.bedtimeRelMin <= 960) {
      mids.push({ iso: h.date, mid: (h.bedtimeRelMin + h.wakeMin) / 2 });
    }
  });
  const jet = socialJetlagFromMids_(mids);
  const body = {
    hrv: latestHrv, rhr: latestRhr,
    hrv7: hrv7 !== null ? Math.round(hrv7 * 10) / 10 : null, rhr7: rhr7 !== null ? Math.round(rhr7 * 10) / 10 : null, n7: recentH.length,
    baseRhr: base ? base.rhr : null, baseHrv: base ? base.hrv : null, baseFrom: base ? base.fromISO : '', baseTo: base ? base.toISO : '',
    rhrDelta: (base && base.rhr !== null && rhr7 !== null) ? Math.round(rhr7 - base.rhr) : null,
    hrvPct: (base && base.hrv && hrv7 !== null) ? Math.round(((hrv7 - base.hrv) / base.hrv) * 100) : null,
    jetlagHrs: jet.hrs, jetlagFreeN: jet.freeN, jetlagWorkN: jet.workN,
    jetlagBaseHrs: (base && base.jetlag) ? base.jetlag.hrs : null,
    showJetlag: (todayDow === 5 || todayDow === 6) && jet.hrs !== null && jet.hrs > 1.5
  };

  return { timeAudit: timeAudit, timeAuditHistory: timeAuditHistory, levers: levers, last7: last7, body: body, studyDayN: days.length };
}

// Worm chart: cumulative lectures (capped at the main syllabus) + revision, from the first plan day to the revision deadline.
// plan = the sheet's plan as it stood each day (up to today); actual = what you logged; required = the goal's pace from
// your last logged day, ending exactly on the goal (main lectures by the lecture deadline + 3:1 revision by the revision deadline).
function computeWorm_(facts, studyStats, todayISO) {
  const rows = (facts && facts.dailyRows) ? facts.dailyRows : [];
  if (!rows.length) return null;
  const goal = (studyStats && studyStats.goal) || {};
  const mainHrs = facts.mainSyllabusHrs || 0;
  const revTotal = goal.revTotalHrs || 0;
  const endISO = goal.revDeadlineISO || CONFIG.REV_DEADLINE_ISO;
  const lecISO = goal.lecDeadlineISO || CONFIG.DEADLINE_ISO;
  const r1 = function(x) { return Math.round(x * 10) / 10; };
  const span = rows.filter(function(d) { return d.iso <= endISO; });
  // Revision done before the first "Revised till" log is a starting baseline (not a day's work), so per-day revision
  // adds up to less than the app's real total (facts.revDoneHrs). Put that baseline on the first logged revision day.
  let perDayRev = 0, firstRevIdx = -1;
  span.forEach(function(d, i) {
    if (d.iso > todayISO) return;
    perDayRev += Math.max(0, d.revDoneHrs || 0);
    if (firstRevIdx < 0 && d.revTill) firstRevIdx = i;
  });
  const revBaseline = Math.max(0, (facts.revDoneHrs || 0) - perDayRev);
  const plan = [], actual = [], required = [];
  let planRev = 0, actRev = 0, lastCum = 0, todayIdx = -1;
  span.forEach(function(d, i) {
    if (d.iso <= todayISO) {
      planRev += d.revTargetHrs || 0;
      plan.push(r1(Math.min(mainHrs, d.planPos || 0) + Math.min(revTotal, planRev)));
    }
    if (d.iso < todayISO || (d.iso === todayISO && (d.done || (d.creditedWatchedHrs || 0) > 0 || (d.revDoneHrs || 0) > 0))) {
      actRev += Math.max(0, d.revDoneHrs || 0) + (i === Math.max(0, firstRevIdx) ? revBaseline : 0);
      if (typeof d.cumHrs === 'number' && d.cumHrs > 0) lastCum = d.cumHrs;
      actual.push(r1(Math.min(mainHrs, lastCum) + Math.min(revTotal, actRev)));
    }
    if (d.iso === todayISO) todayIdx = i;
  });
  // required = the goal's pace from your last logged day: lectures left spread evenly to the lecture deadline,
  // revision left spread evenly to the revision deadline (targets come from the goal, never from current pace)
  const startIdx = actual.length - 1;
  const lecIdx = span.findIndex(function(d) { return d.iso === lecISO; });
  const endIdx = span.length - 1;
  if (startIdx >= 0) {
    const lec0 = Math.min(mainHrs, lastCum), rev0 = Math.min(revTotal, actRev);
    const lecSteps = Math.max(1, (lecIdx >= 0 ? lecIdx : endIdx) - startIdx);
    const revSteps = Math.max(1, endIdx - startIdx);
    for (let i = startIdx; i <= endIdx; i++) {
      const k = i - startIdx;
      const lec = lec0 + (mainHrs - lec0) * Math.min(1, k / lecSteps);
      const rev = rev0 + (revTotal - rev0) * Math.min(1, k / revSteps);
      required.push({ i: i, v: r1(lec + rev) });
    }
  }
  const reqEnd = required.length ? required[required.length - 1].v : null;
  return {
    startISO: span[0].iso, endISO: endISO, lecDeadlineISO: lecISO, days: span.length, todayIdx: todayIdx,
    lecDeadlineIdx: span.findIndex(function(d) { return d.iso === lecISO; }),
    target: r1(mainHrs + revTotal), plan: plan, actual: actual, required: required,
    requiredEnd: reqEnd
  };
}

// v12.8.7: Kobe/Napoleon order never says "plus 0h revision" or "Clear 0h lectures"; it names only what is left.
function kobeTodayOrder_(leftToday) {
  const lec = Number((leftToday && leftToday.lecHrs) || 0);
  const rev = Number((leftToday && leftToday.revHrs) || 0);
  if (lec > 0 && rev > 0) return 'Clear ' + lec + 'h lectures plus ' + rev + 'h revision today.';
  if (lec > 0) return 'Clear ' + lec + 'h lectures today.';
  if (rev > 0) return 'Clear ' + rev + 'h revision today.';
  return 'Today\'s target is done. Protect sleep and start early tomorrow.';
}

function sleepPlan_(lifeData) {
  const st = (lifeData && lifeData.settings) || {};
  const wakeMin = (typeof st.wakeTargetMin === 'number' && st.wakeTargetMin >= 180 && st.wakeTargetMin <= 600) ? st.wakeTargetMin : 260; // 4:20 AM (fallback = Settings value)
  const sleepMin = (typeof st.sleepTargetMin === 'number' && st.sleepTargetMin >= 240 && st.sleepTargetMin <= 600) ? st.sleepTargetMin : 360;
  const windDownMin = 15;
  const paceCapMin = Math.max(1200, Math.min(1439, wakeMin + 1440 - sleepMin - windDownMin)); // 8:00 PM .. 11:59 PM
  return {
    wakeMin: wakeMin, wakeLabel: formatGuardrailClock_(wakeMin), sleepMin: sleepMin, windDownMin: windDownMin,
    paceCapMin: paceCapMin, boomBustMin: paceCapMin - 15, chainBreakerMin: paceCapMin - 30, recoveryMin: paceCapMin - 45,
    fromSettings: typeof st.wakeTargetMin === 'number'
  };
}

function computeGuardrails_(facts, lifeData, todayISO, planConfig) {
  const sleepPlan = sleepPlan_(lifeData);
  const todayObj = (facts && facts.todayObj) ? facts.todayObj : null;
  const dailyRows = (facts && facts.dailyRows) ? facts.dailyRows : [];
  const rawRecent = (lifeData && Array.isArray(lifeData.recent)) ? lifeData.recent : [];

  // Deduplicate & sort recent Life Data rows by ISO date (latest wins for duplicate dates)
  const ldByDate = {};
  rawRecent.forEach(function(r) {
    if (!r || !r.date) return;
    if (todayISO && r.date > todayISO) return;
    ldByDate[r.date] = r;
  });

  // Determine weekday/weekend reliably from todayObj or todayISO
  let dayShort = (todayObj && todayObj.dayShort) ? String(todayObj.dayShort).trim() : '';
  if (!dayShort && todayISO) {
    const dt = new Date(todayISO + 'T00:00:00Z');
    if (!isNaN(dt.getTime())) {
      dayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getUTCDay()];
    }
  }
  const dsLow = dayShort.toLowerCase();
  const isWeekend = dsLow === 'sat' || dsLow === 'sun';

  const yestISO = todayISO ? addDaysISO_(todayISO, -1) : '';
  const dayBeforeISO = todayISO ? addDaysISO_(todayISO, -2) : '';
  const todayLd = todayISO ? (ldByDate[todayISO] || null) : null;
  const yestLd = yestISO ? (ldByDate[yestISO] || null) : null;
  const dayBeforeLd = dayBeforeISO ? (ldByDate[dayBeforeISO] || null) : null;

  // 1. Revision-First Lock (Fix 6: numbered teaching days)
  const revisionLock = computeRevisionLock_(facts);

  // 2. 2-Day Recovery Trigger (Fix 4: strict consecutive calendar dates, complete HRV+RHR on each date, normal today clears)
  const hasCompletePhysio = function(r) {
    return Boolean(
      r &&
      r.hrvSdnnMs !== null && r.hrvSdnnMs !== undefined && isFinite(r.hrvSdnnMs) &&
      r.restingHrBpm !== null && r.restingHrBpm !== undefined && isFinite(r.restingHrBpm)
    );
  };
  const isCrashDay = function(r) {
    return hasCompletePhysio(r) && r.hrvSdnnMs < 20 && r.restingHrBpm > 82;
  };
  let recoveryActive = false;
  let recoveryDays = [];
  if (hasCompletePhysio(todayLd)) {
    // Today has complete reading: fires ONLY if today AND yesterday both crashed; normal today clears trigger
    if (isCrashDay(todayLd) && isCrashDay(yestLd)) {
      recoveryActive = true;
      recoveryDays = [
        { date: yestLd.date, hrv: Math.round(yestLd.hrvSdnnMs * 10) / 10, rhr: Math.round(yestLd.restingHrBpm) },
        { date: todayLd.date, hrv: Math.round(todayLd.hrvSdnnMs * 10) / 10, rhr: Math.round(todayLd.restingHrBpm) }
      ];
    }
  } else {
    // Today's complete reading is pending: accept consecutive pair ending yesterday (dayBeforeISO & yestISO)
    if (isCrashDay(yestLd) && isCrashDay(dayBeforeLd)) {
      recoveryActive = true;
      recoveryDays = [
        { date: dayBeforeLd.date, hrv: Math.round(dayBeforeLd.hrvSdnnMs * 10) / 10, rhr: Math.round(dayBeforeLd.restingHrBpm) },
        { date: yestLd.date, hrv: Math.round(yestLd.hrvSdnnMs * 10) / 10, rhr: Math.round(yestLd.restingHrBpm) }
      ];
    }
  }
  const recovery = {
    active: recoveryActive,
    consecutiveDays: recoveryActive ? 2 : 0,
    days: recoveryDays,
    cutoffMin: sleepPlan.recoveryMin, // was 10:30 PM; now pace cap - 45m
    mvdRevMins: 60
  };

  // 3. Night-2 Chain-Breaker + Genuine Late Exit Filter (Fix 4: strict todayISO sleep_onset_at only, no stale fallback)
  const lastSleepRow = (todayLd && todayLd.bedtimeRelMin !== null && todayLd.bedtimeRelMin !== undefined) ? todayLd : null;
  // v12.8.11: a late office exit = the sheet's flag OR office leave after the late-exit line
  // (Life Data Settings late_exit_time when set, else 6:00 PM)
  const lateExitLineMin = (lifeData && lifeData.settings && typeof lifeData.settings.lateExitMin === 'number')
    ? lifeData.settings.lateExitMin : OFFICE_DLS_.NORMAL_OFF_DEP_MIN;
  const isLateExitRow_ = function(ld) {
    if (!ld) return false;
    if (ld.isLateOfficeExit === true) return true;
    const dep = lifeClockMin_(ld.officeDepartureTime);
    return dep !== null && dep > lateExitLineMin;
  };
  const todayGenuineLateOffice = isLateExitRow_(todayLd);
  const wasGenuineLateOffice = isLateExitRow_(yestLd);

  // Strict consecutive calendar-day short-night streak (<300m); starts at todayISO if present else yestISO
  let shortNightStreak = 0;
  let cursorISO = (todayLd && todayLd.sleepMin !== null && todayLd.sleepMin !== undefined) ? todayISO : yestISO;
  while (cursorISO) {
    const cRow = ldByDate[cursorISO];
    if (!cRow || cRow.sleepMin === null || cRow.sleepMin === undefined || cRow.sleepMin >= 300) break;
    shortNightStreak++;
    cursorISO = addDaysISO_(cursorISO, -1);
  }

  const lastWasPastMidnight = Boolean(lastSleepRow && lastSleepRow.bedtimeRelMin >= 0);
  const chainBreakerActive = lastWasPastMidnight && !todayGenuineLateOffice;
  const chainBreaker = {
    active: chainBreakerActive,
    lastBedtimeRelMin: lastSleepRow ? lastSleepRow.bedtimeRelMin : null,
    lastBedtimeLabel: lastSleepRow ? (lastSleepRow.bedtimeLabel || formatGuardrailClock_(lastSleepRow.bedtimeRelMin)) : '',
    lastBedtimeDate: lastSleepRow ? lastSleepRow.date : '',
    wasGenuineLateOffice: wasGenuineLateOffice,
    todayGenuineLateOffice: todayGenuineLateOffice,
    shortNightStreak: shortNightStreak,
    cutoffMin: sleepPlan.chainBreakerMin // was 10:45 PM; now pace cap - 30m
  };

  // 4. Forward Boom-Bust Surge Governor (Fix 3: identical formula across rollover)
  let boomBustEval = { active: false, ratio: 0, sleepMin: null };
  let boomBustTriggerDate = '';

  // Finding E1 fix: Use exact fractional row-level hours on BOTH today and yesterday (zero whole-minute rounding drift across rollover)
  const todayLecTgtH = (todayObj && todayObj.lecTargetHrs !== undefined && todayObj.lecTargetHrs !== null)
    ? Number(todayObj.lecTargetHrs) : ((facts && facts.todayTargetMins ? facts.todayTargetMins : 0) / 60);
  const todayRevTgtH = (todayObj && todayObj.revTargetHrs !== undefined && todayObj.revTargetHrs !== null)
    ? Number(todayObj.revTargetHrs) : ((facts && facts.todayRevTargetMins ? facts.todayRevTargetMins : 0) / 60);
  // v12.8.12: today too uses shared gap hours (a catch-up log today never fakes a Boom-Bust)
  const todayLecLogH = (todayObj && todayObj.watchedHrs !== undefined && todayObj.watchedHrs !== null)
    ? dayCreditLecHrs_(todayObj) : ((facts && facts.todayWatchedMins ? facts.todayWatchedMins : 0) / 60);
  const todayRevLogH = (todayObj && todayObj.revDoneHrs !== undefined && todayObj.revDoneHrs !== null)
    ? Number(todayObj.revDoneHrs) : ((facts && facts.todayRevDoneMins ? facts.todayRevDoneMins : 0) / 60);
  const todayIsOff = Boolean(todayObj && todayObj.isDayOff);
  const todaySleepMin = todayLd ? todayLd.sleepMin : null;

  const bbToday = evalBoomBustDay_(todayLecLogH, todayRevLogH, todayLecTgtH, todayRevTgtH, todaySleepMin, todayIsOff);
  if (bbToday.active) {
    boomBustEval = bbToday;
    boomBustTriggerDate = todayISO;
  } else if (yestISO) {
    const yRow = dailyRows.find(function(d) { return d.iso === yestISO; });
    if (yRow) {
      const ySleepMin = yestLd ? yestLd.sleepMin : null;
      const bbYest = evalBoomBustDay_(
        dayCreditLecHrs_(yRow), // v12.8.12: shared gap hours, so a catch-up log never fakes a Boom-Bust
        yRow.revDoneHrs || 0,
        yRow.lecTargetHrs || 0,
        yRow.revTargetHrs || 0,
        ySleepMin,
        Boolean(yRow.isDayOff)
      );
      if (bbYest.active) {
        boomBustEval = bbYest;
        boomBustTriggerDate = yestISO;
      }
    }
  }
  const boomBust = {
    active: boomBustEval.active,
    triggerDate: boomBustTriggerDate,
    ratio: boomBustEval.ratio,
    sleepMin: boomBustEval.sleepMin,
    cutoffMin: sleepPlan.boomBustMin // was 11:00 PM; now pace cap - 15m
  };

  // 5. Sat/Sun Monday Guard
  const mondayGuard = {
    active: isWeekend,
    isWeekend: isWeekend,
    dayShort: dayShort,
    bedCapLabel: formatGuardrailClock_(Math.min(1410, sleepPlan.paceCapMin)), // never looser than the always-on cap
    sunWakeCapLabel: '6:30 AM'
  };

  // 6. Travel-Safe Day Mode metadata (Fix 7)
  const tdSig = (lifeData && lifeData.today) ? lifeData.today : null;
  const todayLibArr = (todayLd && todayLd.libraryArrivalTime) || (tdSig && tdSig.todayLibraryArrivalTime) || '';
  const todayHomeDep = (todayLd && todayLd.homeDepartureTime) || (tdSig && tdSig.todayHomeDepartureTime) || '';
  const todayOfficeArr = (todayLd && todayLd.officeArrivalTime) || (tdSig && tdSig.todayOfficeArrivalTime) || '';
  const todayOfficeDep = (todayLd && todayLd.officeDepartureTime) || (tdSig && tdSig.todayOfficeDepartureTime) || '';
  const todaySteps = (todayLd && todayLd.steps !== null && todayLd.steps !== undefined)
    ? todayLd.steps
    : (tdSig && tdSig.todaySteps !== null && tdSig.todaySteps !== undefined ? tdSig.todaySteps : null);

  const confirmedOfficeOrTravel = Boolean(
    todayLibArr || todayOfficeArr || todayOfficeDep || todayHomeDep || (todaySteps !== null && todaySteps >= 2500)
  );
  const travelState = isWeekend
    ? 'weekend'
    : (confirmedOfficeOrTravel ? 'commute_confirmed' : 'uncertain');

  const dayMode = {
    defaultMode: recoveryActive ? 'recovery' : 'commute',
    isWeekend: isWeekend,
    travelState: travelState,
    confirmedOfficeOrTravel: confirmedOfficeOrTravel,
    hasLibraryArrivalToday: Boolean(todayLibArr),
    todayLibraryArrivalTime: todayLibArr,
    todayOfficeArrivalTime: todayOfficeArr,
    hasAnyRecentLocation: Boolean(tdSig && tdSig.hasAnyRecentLocation)
  };

  // 7. Bedtime Drift Watch (Fix 5: true D-6..D 7-calendar-day window)
  const b7 = (lifeData && lifeData.bedtime7d) ? lifeData.bedtime7d : {
    windowStartISO: todayISO ? addDaysISO_(todayISO, -6) : '',
    windowEndISO: todayISO || '',
    windowDays: 7,
    minObs: 3,
    n: 0,
    missingNights: 7,
    medianRelMin: null,
    medianLabel: '',
    swingMin: null,
    lateCount: 0,
    latePct: 0,
    isDrifting: false
  };
  const bedtimeDrift = Object.assign({}, b7, {
    weekNum: todayObj ? (todayObj.week || 0) : 0
  });

  // Unified Priority Cascade: Recovery > Chain-Breaker > Boom-Bust > Monday Guard > always-on Pace Cap (sleepPlan_)
  // Cutoff Monotonicity: hardCapMin = min of all active cutoffs so higher priority NEVER relaxes a stricter cutoff.
  const activeCutoffs = [sleepPlan.paceCapMin]; // always-on pace cap (wake target - sleep target - 15m wind-down)
  if (recovery.active) activeCutoffs.push(recovery.cutoffMin);
  if (chainBreaker.active) activeCutoffs.push(chainBreaker.cutoffMin);
  if (boomBust.active) activeCutoffs.push(boomBust.cutoffMin);
  const hardCapMin = Math.min.apply(null, activeCutoffs);

  let priority = 'pace_cap';
  let activeBanner = null;

  if (recovery.active) {
    priority = 'recovery';
    activeBanner = {
      id: 'recovery',
      pill: 'RECOVERY · ' + formatGuardrailClock_(hardCapMin),
      tone: 'rose',
      title: '2-day HRV/RHR dip — Minimum Viable Day (1h Rev + ' + formatGuardrailClock_(sleepPlan.recoveryMin) + ' sleep)',
      sub: 'HRV <20 ms & RHR >82 bpm on 2 consecutive calendar days. Protect tomorrow.'
    };
  } else if (chainBreaker.active) {
    priority = 'chain_breaker';
    activeBanner = {
      id: 'chain_breaker',
      pill: 'CHAIN-BREAKER · ' + formatGuardrailClock_(hardCapMin),
      tone: 'amber',
      title: chainBreaker.wasGenuineLateOffice
        ? 'Late Cipla night cleared — cap study at ' + formatGuardrailClock_(hardCapMin) + ' tonight'
        : ('Last night hit ' + chainBreaker.lastBedtimeLabel + ' — cap study at ' + formatGuardrailClock_(hardCapMin) + ' tonight'),
      sub: 'Night-2 reset breaks the 2.5× late-night drift chain.'
    };
  } else if (boomBust.active) {
    priority = 'boom_bust';
    activeBanner = {
      id: 'boom_bust',
      pill: 'BOOM-BUST · ' + formatGuardrailClock_(hardCapMin),
      tone: 'amber',
      title: 'Boom-Bust Risk (' + boomBust.ratio + '× target on ' + (boomBust.sleepMin / 60).toFixed(1) + 'h sleep)',
      sub: 'Lock normal target + ' + formatGuardrailClock_(hardCapMin) + ' sleep to prevent a crash.'
    };
  } else if (mondayGuard.active) {
    priority = 'monday_guard';
    activeBanner = {
      id: 'monday_guard',
      pill: 'MONDAY GUARD',
      tone: 'indigo',
      title: 'Bed ≤ ' + mondayGuard.bedCapLabel + ' · Sun wake ≤ 6:30 AM',
      sub: 'Protects Monday from the weekend jetlag drop (4.79h / 21.9 ms).'
    };
  }

  return {
    version: '11.1.4',
    priority: priority,
    hardCapMin: hardCapMin,
    hardCapLabel: formatGuardrailClock_(hardCapMin),
    sleepPlan: sleepPlan,
    activeBanner: activeBanner,
    recovery: recovery,
    chainBreaker: chainBreaker,
    boomBust: boomBust,
    mondayGuard: mondayGuard,
    revisionLock: revisionLock,
    dayMode: dayMode,
    bedtimeDrift: bedtimeDrift
  };
}

function computeAppState_(rawData, todayISO, tz) {
  const planConfig = (rawData && rawData.planConfig) ? rawData.planConfig : Object.assign({}, CONFIG.DEFAULT_PLAN);
  const lectures = (rawData && rawData.lectures) ? rawData.lectures : [];
  const dailyVals = (rawData && rawData.dailyVals) ? rawData.dailyVals : [];
  const healthMeta = (rawData && rawData.healthMeta) ? rawData.healthMeta : { version: CONFIG.VERSION, autoCloseInstalled: false, weeklyBackupInstalled: false, apiKeyEnabled: false, lastBackupISO: '' };

  const facts = buildDailyFacts_(lectures, dailyVals, todayISO, planConfig, tz || CONFIG.TZ);
  const lifeData = (rawData && rawData.lifeData) ? rawData.lifeData : null;
  applyOfficeFairTargets_(facts, lifeData); // v12.8.11: Fair Target (DLS) stamped once; Plan Target untouched
  // v12.8.12: guardrails first (they read only facts + Life Data), then tonight's active cap re-clamps today's
  // Fair Target, so Form, Stats, Discipline, Coach and Time Audit all see the same number for today.
  const guardrails = computeGuardrails_(facts, lifeData, todayISO, planConfig);
  applyGuardrailCapToFair_(facts, lifeData, guardrails, todayISO);
  const match = computeMatch_(facts, todayISO);
  const studyStats = computeStats_(facts, match, todayISO, planConfig);
  const quantStats = computeQuantStats_(facts, studyStats, todayISO, planConfig);
  const disciplineIndex = computeDisciplineIndex_(facts, todayISO);
  const activeExp = (rawData && rawData.activeExperiment) ? rawData.activeExperiment : null;
  const experiment = activeExp ? computeExperiment_(facts, activeExp, todayISO) : null;
  const v1146 = computeV1146Analytics_(facts, studyStats, quantStats, lifeData, todayISO);
  const coachCards = computeCoach_(facts, studyStats, quantStats, lifeData, guardrails, v1146);
  // v12.8.7: Life tab analytics (owner only) + worm chart (study progress, public like the rest of studyStats)
  let life = null;
  try { life = computeLife_(facts, studyStats, lifeData, todayISO); } catch (eLife) { life = { error: String(eLife && eLife.message ? eLife.message : eLife) }; }
  try { studyStats.worm = computeWorm_(facts, studyStats, todayISO); } catch (eWorm) { studyStats.worm = null; }
  if (lifeData && lifeData.history) delete lifeData.history; // full history stays on the server
  const uiModes = normalizeUiModes_(rawData && rawData.uiModes, todayISO);
  studyStats.perfTier = quantStats.forecastLabel;
  studyStats.quant = quantStats;
  if (healthMeta && healthMeta.lastOnEditError && healthMeta.lastOnEditError.message) {
    const errSrc = healthMeta.lastOnEditError.source ? healthMeta.lastOnEditError.source + ' ' : '';
    facts.warnings.push({
      code: 'onedit_error',
      message: errSrc + 'lock error' + (healthMeta.lastOnEditError.ts ? ' (' + healthMeta.lastOnEditError.ts + ')' : '') + ': ' + healthMeta.lastOnEditError.message
    });
  }
  const todayObj = facts.todayObj;
  const liveMatch = match.liveMatch;

  return {
    version: CONFIG.VERSION, subjectId: CONFIG.SUBJECT_ID, todayISO: todayISO,
    deadlineISO: planConfig.deadlineISO || CONFIG.DEADLINE_ISO, revDeadlineISO: planConfig.revDeadlineISO || CONFIG.REV_DEADLINE_ISO, planConfig: planConfig,
    config: { version: CONFIG.VERSION, subjectId: CONFIG.SUBJECT_ID, activePhase: CONFIG.ACTIVE_PHASE, rolloverHourIST: CONFIG.ROLLOVER_HOUR_IST, revRatio: CONFIG.REV_RATIO, surgeCapHrs: CONFIG.SURGE_CAP_HRS, weights: CONFIG.WEIGHTS, phaseWeights: PHASE_WEIGHTS, plan: planConfig, defaultMainSyllabusHrs: CONFIG.DEFAULT_MAIN_SYLLABUS_HRS },
    outOfPlanRange: facts.outOfPlanRange, warnings: facts.warnings,
    health: Object.assign({}, healthMeta, { warningCount: facts.warnings.length }),
    todayLabel: todayObj ? todayObj.label : formatIsoToShort_(todayISO), todayDayShort: todayObj ? todayObj.dayShort : '',
    todaySheetRow: facts.todayRowIdx, todayTargetMins: facts.todayTargetMins, todayWatchedMins: facts.todayWatchedMins,
    todayRevDoneMins: facts.todayRevDoneMins, todayRevTargetMins: facts.todayRevTargetMins,
    todayDone: todayObj ? todayObj.done : false,
    todayIsRain: todayObj ? !!todayObj.isRainExplicit : false,
    todayIsPlannedOff: todayObj ? !!todayObj.isPlannedOff : false,
    todayWeekendMode: todayObj ? (todayObj.weekendMode || null) : null,
    todayStopLec: (todayObj && todayObj.stopLec) ? todayObj.stopLec : '',
    todayStopTimeHrs: (todayObj && todayObj.stopLec) ? todayObj.stopTimeHrs : 0,
    todayRevTill: (todayObj && todayObj.revTill) ? todayObj.revTill : '',
    latestStopLec: facts.latestStopLec, latestStopTimeHrs: facts.latestStopTimeHrs,
    prevRevLectureHrs: Math.round(facts.prevRevLectureHrs * 100) / 100,
    todayNotes: todayObj ? todayObj.notes : '', todayWhatToWatch: todayObj ? todayObj.whatToWatch : '',
    todayPlanPos: todayObj ? todayObj.planPos : facts.latestCumHrs, todayStartPos: todayObj ? todayObj.startPos : facts.basePrevCumHrs,
    offDates: facts.offDates, testDates: facts.testDates, basePrevCumHrs: facts.basePrevCumHrs,
    overall: {
      totalVideoHrs: Math.round(facts.totalVideoHrs * 100) / 100, mainSyllabusHrs: Math.round(facts.mainSyllabusHrs * 100) / 100,
      plannedRevHrs: Math.round((facts.plannedRevHrs || 72) * 10) / 10, watchedHrs: Math.round(facts.latestCumHrs * 100) / 100,
      aheadHrs: Math.round(facts.latestAheadHrs * 100) / 100, revisedTillCode: facts.latestRevTill,
      revisedLectureHrs: Math.round(facts.revisedLectureHrs * 100) / 100, revDoneHrs: Math.round(facts.revDoneHrs * 100) / 100,
      revDebtMins: facts.revDebtMins, daysElapsed: Math.max(1, facts.daysElapsed), daysOffRemaining: facts.daysOffRemaining,
      wins: match.wins, played: match.liveChapterIdx
    },
    liveMatch: {
      id: liveMatch.id, chapter: liveMatch.chapter, opp: liveMatch.opp, code: liveMatch.code, target: liveMatch.target,
      hrs: liveMatch.hrs, runs: Math.max(0, Math.round((facts.latestCumHrs - liveMatch.startHrs) * 6)),
      wickets: match.matchWickets, oversDec: match.matchOversDec, totalOversDec: liveMatch.hrs,
      innings: match.matchInnings, fow: match.fow, weekBalls: match.weekBalls
    },
    studyStats: studyStats, quantStats: quantStats, coachCards: coachCards, v1146: v1146,
    experiment: experiment, lifeData: lifeData, life: life, disciplineIndex: disciplineIndex, guardrails: guardrails, uiModes: uiModes,
    fixtures: facts.chapters, lectures: lectures
  };
}


// v12.8.14: 3 min (was 10), so new iOS Shortcut office / home pings show within ~3 min without a pull-to-refresh
const APP_STATE_CACHE_TTL_SEC_ = 180;

function getAppStateCacheKey_(studyISO) {
  return 'AFM_APPSTATE_' + CONFIG.VERSION + '_' + String(studyISO || 'today');
}

function invalidateAppStateCache_() {
  try {
    const cache = CacheService.getScriptCache();
    const tz = CONFIG.TZ;
    const now = Date.now();
    const todayISO = getCurrentStudyDayISO_(now, tz);
    const yestISO = getCurrentStudyDayISO_(now - 86400000, tz);
    cache.remove(getAppStateCacheKey_(todayISO));
    cache.remove(getAppStateCacheKey_(yestISO));
  } catch (e) {}
}

function getWarmBootstrapStateJson_() {
  try {
    // Only bootstrap inline state when API_KEY is unset (open mode)
    if (!verifyApiKey_('')) return 'null';
    const tz = CONFIG.TZ;
    const studyISO = getCurrentStudyDayISO_(Date.now(), tz);
    const cached = CacheService.getScriptCache().get(getAppStateCacheKey_(studyISO));
    if (!cached || cached.length > 95000) return 'null';
    // Safe inline script JSON escaping
    return cached
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  } catch (e) {
    return 'null';
  }
}

function isHealthCoachCard_(c) {
  if (!c) return false;
  const id = String(c.id || '').toLowerCase();
  if (
    id === 'recovery_guard' ||
    id === 'chain_breaker' ||
    id === 'wake_sunday_cliff' ||
    id === 'boom_bust' ||
    id === 'sleep_anchor'
  ) {
    return true;
  }
  if (c.sleepOverride) return true;
  const txt = [c.id, c.tag, c.number, c.copy, c.tapeLine, c.action]
    .map(function(x) { return String(x || ''); })
    .join(' ');
  return /\b(sleep|wake|hrv|rhr|bedtime|recovery|health|boom-bust|chain-breaker)\b/i.test(txt);
}

/**
 * Friend view = WHITELIST. Only the fields named below are ever sent to visitors without the PIN.
 * A NEW field added to app state stays private until you deliberately add it to one of these lists.
 * Never add: lifeData, todayNotes, guardrails, disciplineIndex, coachCards, or any sleep/wake/HR/HRV field.
 */
const PUBLIC_STATE_FIELDS_ = [
  'version', 'subjectId', 'todayISO', 'deadlineISO', 'revDeadlineISO', 'planConfig', 'config', 'outOfPlanRange',
  'todayLabel', 'todayDayShort', 'todaySheetRow', 'todayTargetMins', 'todayWatchedMins',
  'todayRevDoneMins', 'todayRevTargetMins', 'todayDone', 'todayIsRain', 'todayIsPlannedOff', 'todayWeekendMode',
  'todayStopLec', 'todayStopTimeHrs', 'todayRevTill', 'latestStopLec', 'latestStopTimeHrs',
  'prevRevLectureHrs', 'todayWhatToWatch', 'todayPlanPos', 'todayStartPos', 'offDates', 'testDates',
  'basePrevCumHrs', 'overall', 'liveMatch', 'studyStats', 'quantStats', 'experiment', 'uiModes',
  'fixtures', 'lectures'
];
const PUBLIC_V1146_FIELDS_ = [
  'sortino', 'meanRatioPct', 'ewmaAcwr', 'acuteHrs', 'chronicHrs', 'mtbfDays', 'crashCount',
  'studyDayCount', 'revWipWaitDays', 'revDebtHrs', 'avgDailyRevHrs', 'revDroughtDays', 'zeroRevDays',
  'lecSpi', 'revSpi', 'wkdayMedPct', 'wkdayHits', 'wkdayN', 'sunMedPct', 'sunHits', 'sunN',
  'isTodaySunday', 'backlogLedger', 'backlogTrend14', 'acwrSeries14', 'dowBars', 'forecast14d',
  'fcEndSqBacklog', 'fcEndPrBacklog'
];
const PUBLIC_HEALTH_FIELDS_ = ['version', 'autoCloseInstalled', 'weeklyBackupInstalled', 'apiKeyEnabled', 'lastBackupISO', 'lastAutoCloseTs'];
const PUBLIC_WARNING_FIELDS_ = ['code', 'iso', 'message'];

function pickFields_(src, fields) {
  const out = {};
  if (!src || typeof src !== 'object') return out;
  for (let i = 0; i < fields.length; i++) {
    const k = fields[i];
    if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
  }
  return out;
}

function sanitizePublicAppState_(state) {
  if (!state || typeof state !== 'object') return state;
  const src = JSON.parse(JSON.stringify(state));
  const out = pickFields_(src, PUBLIC_STATE_FIELDS_);
  out.v1146 = pickFields_(src.v1146, PUBLIC_V1146_FIELDS_);
  // Private v1146 fields: always-empty placeholders so friend UI code that reads them never crashes
  out.v1146.crashRiskPct = null;
  out.v1146.wakeMin = null;
  out.v1146.wakeLabel = '';
  out.v1146.wakeIsYesterday = null;
  out.v1146.lastWakeISO = '';
  out.v1146.wakeLate = null;
  out.v1146.wakeLateAfterLabel = '';
  out.v1146.sleepDebt7dHrs = null;
  out.v1146.sleepNightsLogged = null;
  // v12.8.12: friends see only that a day was adjusted, never why (office vs a health guardrail)
  if (out.studyStats && Array.isArray(out.studyStats.last7Days)) {
    out.studyStats.last7Days.forEach(function(x) { if (x && x.fairMode) x.fairMode = 'dls'; });
  }
  if (out.v1146 && Array.isArray(out.v1146.backlogLedger)) out.v1146.backlogLedger.forEach(function(x) { if (x) delete x.fairTarget; });
  if (out.v1146 && Array.isArray(out.v1146.backlogTrend14)) out.v1146.backlogTrend14.forEach(function(x) { if (x) delete x.fairTarget; });
  out.warnings = (Array.isArray(src.warnings) ? src.warnings : [])
    .filter(function(w) { return w && String(w.code || '') !== 'onedit_error'; })
    .map(function(w) { return pickFields_(w, PUBLIC_WARNING_FIELDS_); });
  out.health = pickFields_(src.health, PUBLIC_HEALTH_FIELDS_);
  out.health.lastOnEditError = '';
  out.health.warningCount = out.warnings.length;
  // Placeholders so the friend UI keeps rendering exactly as before (always empty for friends)
  out.lifeData = null;
  out.life = null; // v12.8.7: Life tab is owner-only (location, sleep, phone, heart data)
  out.guardrails = null;
  out.disciplineIndex = null;
  out.todayNotes = '';
  out.coachCards = [];
  out.readOnly = true;
  return out;
}

function getAppState(authArg) {
  const tz = CONFIG.TZ;
  const studyISO = getCurrentStudyDayISO_(Date.now(), tz);
  const reqKey = extractApiKey_(authArg);
  const isAuthed = Boolean(reqKey && verifyApiKey_(reqKey));
  if (isAuthed) REQUEST_AUTHED_ = true;
  const forceFresh = isAuthed && !!(authArg && typeof authArg === 'object' && authArg.forceFresh);
  const cacheKey = getAppStateCacheKey_(studyISO);
  if (!forceFresh) {
    try {
      const cached = CacheService.getScriptCache().get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.todayISO === studyISO) {
          return isAuthed ? parsed : sanitizePublicAppState_(parsed);
        }
      }
    } catch (e) {}
  }
  const ss = getAfmSpreadsheet_();
  const state = computeAppState_(readSheetData_(ss, tz, forceFresh), studyISO, tz);
  try {
    const serialized = JSON.stringify(state);
    if (serialized && serialized.length <= 95000) {
      CacheService.getScriptCache().put(cacheKey, serialized, APP_STATE_CACHE_TTL_SEC_);
    }
  } catch (e) {}
  return isAuthed ? state : sanitizePublicAppState_(state);
}

function writeDayRowBatch_(dailySheet, row, cols, vals) {
  if (cols.cDone > 0 && cols.cNotes === cols.cDone + 1 && vals.done !== undefined && vals.notes !== undefined) {
    dailySheet.getRange(row, cols.cDone, 1, 2).setValues([[vals.done, vals.notes]]);
  } else {
    if (cols.cDone > 0 && vals.done !== undefined) dailySheet.getRange(row, cols.cDone).setValue(vals.done);
    if (cols.cNotes > 0 && vals.notes !== undefined) dailySheet.getRange(row, cols.cNotes).setValue(vals.notes);
  }
  if (cols.cStopLec > 0 && cols.cStopTime === cols.cStopLec + 1 && vals.stopLec !== undefined && vals.stopTime !== undefined) {
    dailySheet.getRange(row, cols.cStopLec, 1, 2).setValues([[vals.stopLec, vals.stopTime]]);
  } else {
    if (cols.cStopLec > 0 && vals.stopLec !== undefined) dailySheet.getRange(row, cols.cStopLec).setValue(vals.stopLec);
    if (cols.cStopTime > 0 && vals.stopTime !== undefined) dailySheet.getRange(row, cols.cStopTime).setValue(vals.stopTime);
  }
  if (cols.cDayOff > 0 && vals.dayOff !== undefined) dailySheet.getRange(row, cols.cDayOff).setValue(vals.dayOff);
  if (cols.cRevTill > 0 && vals.revTill !== undefined) dailySheet.getRange(row, cols.cRevTill).setValue(vals.revTill);
}

// v12.6.5 (C6): Device clocks can be wrong. Cap the stored time at the server clock and allow 2 min of skew,
// so a phone a little behind isn't wrongly blocked and a phone far ahead can't lock other devices out.
const SAVE_CLOCK_SKEW_MS_ = 2 * 60 * 1000;
function isStaleClientSave_(lastTsRaw, clientTs, serverNow) {
  const lastTs = Math.min(Number(lastTsRaw || 0), serverNow);
  if (!(lastTs > 0)) return false;
  if (!isFinite(clientTs) || clientTs <= 0) return true;
  return clientTs < lastTs - SAVE_CLOCK_SKEW_MS_;
}

function saveEndOfDay(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid payload.');
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();

  let lock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      lock = LockService.getScriptLock();
      lock.waitLock(5000);
    }
    const ss = getAfmSpreadsheet_();
    const dailySheet = getSheet_(ss, SHEET_NAMES.DAILY);
    const dailyVals = dailySheet.getRange(1, 1, Math.min(dailySheet.getLastRow(), CONFIG.MAX_DAILY_ROWS), Math.min(dailySheet.getLastColumn(), 36)).getValues();
    const dHdrIdx = findHeaderRow_(dailyVals, 'Date');
    const dCols = buildColMap_(dailyVals[dHdrIdx]);

    let row = -1, resolvedISO = payload.targetISO || '';
    const cDate = findCol_(dCols, ['date']);
    if (payload.targetISO && cDate >= 0) {
      for (let r = dHdrIdx + 1; r < dailyVals.length; r++) {
        const rawD = dailyVals[r][cDate];
        if (rawD instanceof Date && formatDateISO_(rawD, CONFIG.TZ) === payload.targetISO) { row = r + 1; break; }
      }
      if (row <= dHdrIdx + 1) throw new Error('No row for ' + payload.targetISO + ' in Daily Plan — add the date row first.');
    } else {
      row = Number(payload.sheetRow);
      if (!Number.isInteger(row) || row <= dHdrIdx + 1 || row > dailyVals.length || cDate < 0 || !dailyVals[row - 1] || !(dailyVals[row - 1][cDate] instanceof Date)) {
        throw new Error('Could not locate valid target row in Daily Plan (out of bounds or missing date).');
      }
      resolvedISO = formatDateISO_(dailyVals[row - 1][cDate], CONFIG.TZ);
    }
    if (!Number.isInteger(row) || row <= dHdrIdx + 1 || row > dailyVals.length || !isValidCalendarIso_(resolvedISO)) {
      throw new Error('Could not locate target row in Daily Plan.');
    }
    // v11.1.6 (F4): Lock writes to [yesterdayIST, todayIST] (blocks future dates & unapproved historical overwrites)
    const liveTodayISO = getCurrentStudyDayISO_(Date.now(), CONFIG.TZ);
    const liveYestISO = addDaysISO_(liveTodayISO, -1);
    if (resolvedISO > liveTodayISO) {
      throw new Error('Future date write blocked: ' + resolvedISO + ' is after study day ' + liveTodayISO + '.');
    }
    if (resolvedISO < liveYestISO && !payload.allowHistoricalEdit) {
      throw new Error('Historical date write blocked: ' + resolvedISO + ' is older than yesterday (' + liveYestISO + ').');
    }

    const props = (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties)
      ? PropertiesService.getScriptProperties() : null;
    const tsKey = 'LAST_SAVE_TS_' + (resolvedISO || row);
    const revKey = 'LAST_SAVE_REV_' + (resolvedISO || row);
    const mutKey = 'LAST_MUT_ID_' + (resolvedISO || row);
    const clientTs = Number(payload.clientTs || 0);
    const clientMutId = String(payload.clientMutationId || '').trim();
    const currentRev = props ? String(props.getProperty(revKey) || '').trim() : '';

    // Finding B fix: Rolling 10-ID mutation log handles lost-acknowledgement retries even after another device saves B
    const mutListKey = 'LAST_MUT_IDS_' + (resolvedISO || row);
    let committedMutIds = [];
    if (props) {
      try {
        const rawList = props.getProperty(mutListKey);
        if (rawList) committedMutIds = JSON.parse(rawList);
      } catch (eM) { committedMutIds = []; }
      const legacyMut = String(props.getProperty(mutKey) || '').trim();
      if (legacyMut && committedMutIds.indexOf(legacyMut) === -1) committedMutIds.push(legacyMut);
    }
    if (clientMutId && committedMutIds.indexOf(clientMutId) !== -1) {
      const latestWinningMut = props ? String(props.getProperty(mutKey) || '').trim() : '';
      const isLatestRevision = Boolean(latestWinningMut && latestWinningMut === clientMutId);
      const dupState = getAppState(payload);
      dupState.lastWriteMeta = {
        targetISO: resolvedISO,
        // v11.1.2 release gate: ONLY expose currentRev when this mutation is still the latest winning revision.
        // If another device (e.g. iPad B) wrote afterwards, mark superseded=true and omit currentRev so Phone A Undo cannot erase iPad B.
        rowRevision: currentRev,
        isLatestRevision: isLatestRevision,
        superseded: !isLatestRevision,
        clientMutationId: clientMutId,
        deduplicated: true,
        alreadyCommitted: true
      };
      return dupState;
    }

    // Finding B + v11.1.5 (F2) fix: Cross-device stale undo conflict protection (no client forceUndo bypass)
    if (payload.isUndo && currentRev) {
      const expectedRev = String(payload.expectedRowRevision || '').trim();
      if (!expectedRev || expectedRev !== currentRev) {
        throw new Error('UNDO_CONFLICT: a newer save exists for ' + formatIsoToShort_(resolvedISO) + ' from another device. Refresh first.');
      }
    }

    if (!payload.isUndo && props) {
      if (isStaleClientSave_(props.getProperty(tsKey), clientTs, Date.now())) {
        throw new Error('Conflict: a newer save already exists for ' + formatIsoToShort_(resolvedISO) + ' from another device. Please refresh first.');
      }
    }

    if (!payload.isUndo && !payload.isRain && !payload.confirmBackwards && payload.stopLec) {
      const rawData = readSheetData_(ss, CONFIG.TZ);
      const lecByCode = {};
      rawData.lectures.forEach(function(l) { lecByCode[l.code] = l; });
      const newLec = lecByCode[payload.stopLec];
      if (newLec) {
        const newCum = newLec.startHrs + Math.min(newLec.durHrs, toHours_(payload.stopTime));
        const cStopLIdx = findCol_(dCols, ['stopped at: lecture']);
        const cStopTIdx = findCol_(dCols, ['stopped at: time']);
        let prevMaxCum = 0, prevMaxCode = '';
        for (let r = dHdrIdx + 1; r < row - 1; r++) {
          const code = cStopLIdx >= 0 ? String(dailyVals[r][cStopLIdx] || '').trim() : '';
          if (code && lecByCode[code]) {
            const cH = lecByCode[code].startHrs + Math.min(lecByCode[code].durHrs, toHours_(dailyVals[r][cStopTIdx]));
            if (cH > prevMaxCum) { prevMaxCum = cH; prevMaxCode = code; }
          }
        }
        if (prevMaxCum > 0 && newCum < prevMaxCum - 0.02) {
          throw new Error('BACKWARDS_STOP: "' + payload.stopLec + '" is earlier than previous position "' + prevMaxCode + '". Confirm to move backwards.');
        }
      }
    }

    const cols = {
      cDone: findCol_(dCols, ['done?']) + 1, cNotes: findCol_(dCols, ['notes']) + 1,
      cStopLec: findCol_(dCols, ['stopped at: lecture']) + 1, cStopTime: findCol_(dCols, ['stopped at: time']) + 1,
      cDayOff: findCol_(dCols, ['day off']) + 1, cRevTill: findCol_(dCols, ['revised till']) + 1
    };
    // Finding B fix: Server-capture actual destination row BEFORE write (protects post-rollover undo from blanking existing rows)
    const destRowArr = dailyVals[row - 1] || [];
    const rawDestStopTime = cols.cStopTime > 0 ? destRowArr[cols.cStopTime - 1] : '';
    let fmtDestStopTime = '';
    if (rawDestStopTime instanceof Date) {
      fmtDestStopTime = formatTimestampIST_(rawDestStopTime, CONFIG.TZ).slice(11, 19);
    } else if (typeof rawDestStopTime === 'number' && isFinite(rawDestStopTime) && rawDestStopTime > 0) {
      const totSec = Math.round(rawDestStopTime * 86400);
      fmtDestStopTime = String(Math.floor(totSec / 3600)).padStart(2, '0') + ':' + String(Math.floor((totSec % 3600) / 60)).padStart(2, '0') + ':' + String(totSec % 60).padStart(2, '0');
    } else {
      fmtDestStopTime = String(rawDestStopTime || '').trim();
    }
    const priorSnapshot = {
      targetISO: resolvedISO,
      sheetRow: row,
      isRain: cols.cDayOff > 0 && String(destRowArr[cols.cDayOff - 1] || '').trim().toUpperCase() === 'Y',
      isDone: cols.cDone > 0 && String(destRowArr[cols.cDone - 1] || '').trim().toLowerCase() === 'yes',
      stopLec: cols.cStopLec > 0 ? String(destRowArr[cols.cStopLec - 1] || '').trim() : '',
      stopTime: fmtDestStopTime,
      revisedTill: cols.cRevTill > 0 ? String(destRowArr[cols.cRevTill - 1] || '').trim() : '',
      notes: cols.cNotes > 0 ? String(destRowArr[cols.cNotes - 1] || '') : '',
      isUndo: true
    };

    // v11.1.4 (F-09) + v11.1.5 (F2): Validate stopLec, revisedTill, and stopTime (incl. 0..59 min/sec and non-empty isUndo fields)
    const cleanStopLec = String(payload.stopLec || '').trim();
    const cleanRevTill = String(payload.revisedTill || '').trim();
    const cleanStopTime = String(payload.stopTime || '').trim();
    if (!payload.isRain || payload.isUndo) {
      if (cleanStopTime) {
        const tm = cleanStopTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
        const th = tm ? parseInt(tm[1], 10) : -1;
        const tmin = tm ? parseInt(tm[2], 10) : -1;
        const tsec = (tm && tm[3] !== undefined) ? parseInt(tm[3], 10) : 0;
        if (!tm || th < 0 || th > 23 || tmin < 0 || tmin > 59 || tsec < 0 || tsec > 59) {
          throw new Error('Invalid stopTime format (expected H:MM or HH:MM:SS with 00-59 min/sec): ' + cleanStopTime.slice(0, 30));
        }
      }
      if (cleanStopLec || cleanRevTill) {
        const validLecs = readSheetData_(ss, CONFIG.TZ).lectures || [];
        if (validLecs.length) {
          const lecSet = {};
          for (let li = 0; li < validLecs.length; li++) lecSet[validLecs[li].code] = true;
          if (cleanStopLec && !lecSet[cleanStopLec]) {
            throw new Error('Unknown lecture code: ' + cleanStopLec.slice(0, 40));
          }
          if (cleanRevTill && !lecSet[cleanRevTill]) {
            throw new Error('Unknown revision lecture code: ' + cleanRevTill.slice(0, 40));
          }
        }
      }
    }

    const existingOffY = priorSnapshot.isRain;
    const writeVals = {};
    if (payload.isUndo) {
      writeVals.dayOff = payload.isRain ? 'Y' : '';
      writeVals.stopLec = sanitizeSheetText_(cleanStopLec, 40);
      writeVals.stopTime = cleanStopLec ? sanitizeSheetText_(cleanStopTime || '00:00:00', 16) : '';
      writeVals.revTill = sanitizeSheetText_(cleanRevTill, 40);
      writeVals.done = payload.isDone ? 'Yes' : '';
      writeVals.notes = sanitizeSheetText_(payload.notes || '', 500);
    } else if (payload.isRain) {
      writeVals.dayOff = 'Y'; writeVals.done = '';
      const rawN = String(payload.notes || '').trim();
      const rainN = rawN ? (/\brain\b/i.test(rawN) ? rawN : 'Rain · ' + rawN) : 'Rain';
      writeVals.notes = sanitizeSheetText_(rainN, 500);
    } else {
      writeVals.dayOff = (existingOffY && !cleanStopLec) ? 'Y' : '';
      if (cleanStopLec) {
        writeVals.stopLec = sanitizeSheetText_(cleanStopLec, 40);
        if (cleanStopTime) writeVals.stopTime = sanitizeSheetText_(cleanStopTime, 16);
        else if (priorSnapshot.stopLec && priorSnapshot.stopLec !== cleanStopLec) writeVals.stopTime = '00:00:00';
      }
      if (cleanRevTill) writeVals.revTill = sanitizeSheetText_(cleanRevTill, 40);
      writeVals.done = payload.isDone ? 'Yes' : '';
      writeVals.notes = sanitizeSheetText_(payload.notes || '', 500);
    }

    writeDayRowBatch_(dailySheet, row, cols, writeVals);
    SpreadsheetApp.flush();
    const nextRev = String(Math.max(Date.now(), (Number(currentRev) || 0) + 1));
    if (props) {
      // v12.6.5 (C6): never store a time later than the server's own clock (a fast device clock can't block other devices)
      if (clientTs > 0) props.setProperty(tsKey, String(Math.min(clientTs, Date.now())));
      props.setProperty(revKey, nextRev);
      if (clientMutId) {
        props.setProperty(mutKey, clientMutId);
        committedMutIds.push(clientMutId);
        if (committedMutIds.length > 10) committedMutIds = committedMutIds.slice(-10);
        props.setProperty(mutListKey, JSON.stringify(committedMutIds));
      }
    }
    const freshState = getAppState(payload);
    freshState.lastWriteMeta = {
      targetISO: resolvedISO,
      rowRevision: nextRev,
      clientMutationId: clientMutId,
      priorSnapshot: priorSnapshot
    };
    return freshState;
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (e) {} }
  }
}

/**
- Trigger (1:00 AM IST):
-  1. Proactively locks W/X for all past unlocked days < todayISO and advances B10 (C1a/C1d)
-  2. Auto-closes yesterday ONLY if a lecture or revision was actually logged (Y1)
 */
/**
- Private installed-trigger handler (trailing underscore blocks google.script.run client invocation).
 */
function autoCloseDay_() {
  invalidateAppStateCache_();
  const ss = getAfmSpreadsheet_();
  const tz = CONFIG.TZ;
  const todayISO = getCurrentStudyDayISO_(Date.now(), tz);
  try {
    lockPastPlanTargets_(ss, todayISO, { caller: 'autoCloseDay' });
    clearOnEditError_();
  } catch (err) {
    recordOnEditError_(err, '1 AM run');
  }

  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && PropertiesService.getScriptProperties) {
      PropertiesService.getScriptProperties().setProperty('LAST_AUTOCLOSE_TS', new Date().toISOString());
    }
  } catch (eTs) {}

  let __modesLock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      __modesLock = LockService.getScriptLock();
      if (!__modesLock.tryLock(10000)) {
        __modesLock = null;
        recordOnEditError_(new Error('autoCloseDay modes lock timeout — stale dayMode prune skipped.'), '1 AM modes prune');
      }
    }
    if (__modesLock || typeof LockService === 'undefined' || !LockService || !LockService.getScriptLock) {
      const __sp = PropertiesService.getScriptProperties();
      const __rawModes = String(__sp.getProperty('UI_MODES_JSON') || '').trim();
      if (__rawModes) {
        const __parsedModes = JSON.parse(__rawModes);
        const __cleanModes = normalizeUiModes_(__parsedModes, todayISO);
        // Only write back when a stale dayMode actually needs pruning, preserving rev & scenario atomically under lock
        const __hadStaleDayMode = Boolean(__parsedModes && __parsedModes.dayMode && !__cleanModes.dayMode);
        if (__hadStaleDayMode) {
          __cleanModes.rev = (__cleanModes.rev || 0) + 1;
          __sp.setProperty('UI_MODES_JSON', JSON.stringify(__cleanModes));
        }
      }
    }
  } catch (eModes) {
    recordOnEditError_(eModes, '1 AM modes prune');
  } finally {
    if (__modesLock) {
      try { __modesLock.releaseLock(); } catch (eRel) {}
    }
  }

  // v11.1.4 (F-08 + F-02): Exact yesterday study day even if trigger fires late, wrapped in LockService
  const endedISO = addDaysISO_(todayISO, -1);
  let __doneLock = null;
  try {
    if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
      __doneLock = LockService.getScriptLock();
      if (!__doneLock.tryLock(10000)) {
        __doneLock = null;
        recordOnEditError_(new Error('autoCloseDay Done lock timeout — please verify yesterday Done? status.'), '1 AM run');
        return;
      }
    }
    const dSheet = getSheet_(ss, SHEET_NAMES.DAILY);
    const dVals = dSheet.getRange(1, 1, Math.min(dSheet.getLastRow(), CONFIG.MAX_DAILY_ROWS), Math.min(dSheet.getLastColumn(), 36)).getValues();
    const dHdrIdx = findHeaderRow_(dVals, 'Date');
    const dCols = buildColMap_(dVals[dHdrIdx]);
    const cDate = findCol_(dCols, ['date']), cDone = findCol_(dCols, ['done?']), cOff = findCol_(dCols, ['day off']);
    const cLecHrs = findCol_(dCols, ['lecture hrs']), cRevHrs = findCol_(dCols, ['revision hrs']);
    const cStopLec = findCol_(dCols, ['stopped at: lecture']), cRevTill = findCol_(dCols, ['revised till']);
    if (cDate < 0 || cDone < 0) return;

    for (let r = dHdrIdx + 1; r < dVals.length; r++) {
      const rawDate = dVals[r][cDate];
      if (!(rawDate instanceof Date)) continue;
      if (formatDateISO_(rawDate, tz) === endedISO) {
        const rawLecH = cLecHrs >= 0 ? dVals[r][cLecHrs] : 0;
        const rawRevH = cRevHrs >= 0 ? dVals[r][cRevHrs] : 0;
        if (isSheetErrorVal_(rawLecH) || isSheetErrorVal_(rawRevH)) {
          recordOnEditError_(new Error('Sheet formula error on ' + endedISO + ' blocked autoCloseDay Done check.'), '1 AM run');
          break;
        }
        const lecH = Number(rawLecH) || 0;
        const revH = Number(rawRevH) || 0;
        const isOff = (cOff >= 0 && String(dVals[r][cOff] || '').trim().toUpperCase() === 'Y') || (lecH <= 0 && revH <= 0);
        const hasLog = (cStopLec >= 0 && !!String(dVals[r][cStopLec] || '').trim()) || (cRevTill >= 0 && !!String(dVals[r][cRevTill] || '').trim());
        if (!isOff && hasLog && !String(dVals[r][cDone] || '').trim()) {
          dSheet.getRange(r + 1, cDone + 1).setValue('Yes');
          SpreadsheetApp.flush();
        }
        break;
      }
    }
  } finally {
    if (__doneLock) { try { __doneLock.releaseLock(); } catch (eRel) {} }
  }
}

/**
- Private installed-trigger handler (trailing underscore blocks google.script.run client invocation).
 */
function weeklyBackupCsv_() {
  const ss = getAfmSpreadsheet_();
  const dailySheet = getSheet_(ss, SHEET_NAMES.DAILY);
  const vals = dailySheet.getDataRange().getDisplayValues();
  const csv = vals.map(function(row) {
    return row.map(function(cell) {
      const s = String(cell == null ? '' : cell);
      return (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',');
  }).join('\n');
  const todayISO = getCurrentStudyDayISO_(Date.now(), CONFIG.TZ);
  const folders = DriveApp.getFoldersByName(CONFIG.BACKUP_FOLDER);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(CONFIG.BACKUP_FOLDER);
  folder.createFile('AFM_Daily_Plan_' + todayISO + '.csv', csv, MimeType.CSV);
  PropertiesService.getScriptProperties().setProperty('LAST_BACKUP_ISO', todayISO);
  return { ok: true, backupISO: todayISO };
}

// Private editor-only trigger setup (trailing underscore blocks google.script.run; runnable directly in Apps Script editor)
function setupTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    const fn = t.getHandlerFunction();
    if (fn === 'autoCloseDay' || fn === 'weeklyBackupCsv' || fn === 'autoCloseDay_' || fn === 'weeklyBackupCsv_') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('autoCloseDay_').timeBased().atHour(1).everyDays(1).inTimezone(CONFIG.TZ).create();
  ScriptApp.newTrigger('weeklyBackupCsv_').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(2).inTimezone(CONFIG.TZ).create();
}

/**
- v11.1.5 Editor-Only Read-Only Error Sweep: scans ALL tabs & rows (incl. future rows) for sheet errors.
 */
function auditErrorSweep_() {
  const ss = getAfmSpreadsheet_();
  const errRe = /^#(VALUE!|REF!|N\/A|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)/i;
  const hits = [];
  ss.getSheets().forEach(function(sh) {
    const vals = sh.getDataRange().getDisplayValues();
    for (let r = 0; r < vals.length; r++) {
      for (let c = 0; c < vals[r].length; c++) {
        const s = String(vals[r][c] || '').trim();
        if (errRe.test(s)) hits.push(sh.getName() + '!R' + (r + 1) + 'C' + (c + 1) + '=' + s);
      }
    }
  });
  try { if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('Error sweep hits: ' + hits.length + (hits.length ? ' -> ' + hits.join(', ') : ' (CLEAN)')); } catch (e) {}
  if (hits.length) throw new Error('Error sweep FAILED: ' + hits.slice(0, 20).join(', '));
  return { ok: true, hits: 0 };
}

/**
- v11.1.5 Editor-Only Read-Only Invariant Checker (I1, I3, I4, I5 on Daily Plan).
 */
function auditInvariants_() {
  const ss = getAfmSpreadsheet_();
  const sh = getSheet_(ss, SHEET_NAMES.DAILY);
  const nRows = Math.max(0, sh.getLastRow() - 4);
  const vals = nRows > 0 ? sh.getRange(5, 1, nRows, Math.min(sh.getLastColumn(), 33)).getValues() : [];
  const seen = {};
  const issues = [];
  let prevIso = '';
  for (let i = 0; i < vals.length; i++) {
    const d = vals[i][0];
    if (!(d instanceof Date)) { issues.push('I4 row ' + (i + 5) + ' not Date'); continue; }
    const iso = formatDateISO_(d, CONFIG.TZ);
    if (seen[iso]) issues.push('I1 dup date ' + iso);
    if (prevIso && diffDaysISO_(prevIso, iso) !== 1) issues.push('I1 gap ' + prevIso + '->' + iso);
    seen[iso] = true;
    prevIso = iso;
    const dH = vals[i][3], eH = vals[i][4], fH = vals[i][5], rawAc = vals[i][28];
    const acErr = isSheetErrorVal_(rawAc);
    const ac = acErr ? 0 : (Number(rawAc) || 0);
    if (acErr || typeof dH !== 'number' || typeof eH !== 'number' || typeof fH !== 'number') issues.push('I3 err/non-num row ' + (i + 5));
    else if (Math.abs((dH + eH + ac) - fH) > 0.001) issues.push('I5 sum mismatch row ' + (i + 5));
  }
  try { if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('Invariant issues: ' + issues.length + (issues.length ? ' -> ' + issues.join('; ') : ' (CLEAN)')); } catch (e) {}
  return { ok: issues.length === 0, issues: issues };
}

function runLiveAudits() {
  assertOwnerOnly_();
  auditErrorSweep_();
  auditInvariants_();
}
