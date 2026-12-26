/**
 * Life Data Standalone Logger (Google Apps Script) — v13.1.4 (was v1.7.x; now numbered with the AFM WC 27 app)
 * Spec: Life_Data_AFM_Spec_v1.md
 *
 * Deployment:
 *   - Execute as: Me (owner)
 *   - Who has access: Anyone (logger POST endpoint only)
 *   - Required Script Properties:
 *       API_KEY                   = <REPLACE_WITH_STRONG_RANDOM_SECRET>
 *       LIFE_DATA_SPREADSHEET_ID  = <the Life Data sheet's ID; already set, leave it>
 *
 * Agreed JSON Request Body:
 *   { "key": "<API_KEY>", "date": "2026-11-23", "<permitted_field>": <value>, ... }
 *
 * Security & Integrity Guarantees:
 *   - Fails closed if Script Properties (API_KEY or LIFE_DATA_SPREADSHEET_ID) are missing or empty.
 *   - Authenticates `key` in JSON body using constant-time comparison before any sheet read/write.
 *   - Never echoes request payloads, headers, or secrets in responses or logs.
 *   - Rejects unknown fields (including legacy `api_key`), coordinate fields, malformed dates/times,
 *     and out-of-range units with zero mutation.
 *   - Validates exact Row-1 headers in Daily Raw before writing.
 *   - Locks the entire read -> find -> insert/update transaction with LockService.getScriptLock().
 *   - Matches existing rows by normalized ISO date text (never row position), preserves untouched
 *     columns and measured numeric zero (0), and never overwrites existing values with null/blank.
 *     Only exception (v13.1.2): the three bounce guards in resolveBounce_ may blank the times of a break that turned out not to be the real leave.
 *   - Enforces first/last minute-comparison semantics for location events regardless of retry order.
 *   - Owner maintenance functions live outside doPost (and no doGet is exposed).
 */

const LIFE_DATA_CONFIG = Object.freeze({
  VERSION: '13.1.4',
  TIMEZONE: 'Asia/Kolkata',
  DAILY_RAW_TAB: 'Daily Raw',
  LOCK_TIMEOUT_MS: 30000,
  MIN_ALLOWED_DATE: '2026-11-01',
  MAX_FUTURE_DAYS: 1,
  MAX_SLEEP_SPAN_MIN: 960,
  SLEEP_SESSION_MAX_GAP_MIN: 120,
  SLEEP_WINDOW_END_HOUR: 18,
  PROP_API_KEY: 'API_KEY',
  PROP_SPREADSHEET_ID: 'LIFE_DATA_SPREADSHEET_ID',
  PROP_AFM_SOURCE_ID: 'AFM_SOURCE_SPREADSHEET_ID',
  EXPECTED_STARTER_HEADERS: Object.freeze([
    'date',
    'sleep_overnight_min',
    'sleep_onset_at',
    'wake_at',
    'iphone_app_min_prev_day',
    'home_departure_time',
    'library_arrival_time',
    'library_departure_time',
    'office_arrival_time',
    'office_departure_time',
    'home_arrival_time',
    'steps',
    'exercise_min',
    'resting_hr_bpm',
    'hrv_sdnn_ms'
  ]),
  OPTIONAL_HEADERS: Object.freeze([
    'train_ping_leave_time',
    'in_bed_at',
    'felt_off_sick'
  ]),
  // Location fields with first/last merge semantics (compared in minutes-of-day HH:mm)
  LOCATION_MERGE_RULES: Object.freeze({
    home_departure_time: 'earliest',
    library_arrival_time: 'earliest',
    library_departure_time: 'latest',
    office_arrival_time: 'earliest',
    office_departure_time: 'latest',
    home_arrival_time: 'latest',
    train_ping_leave_time: 'latest',
    in_bed_at: 'first_write'
  }),
  // v13.1.2 bounce limits (minutes). When unsure the guards do nothing: a later exit replaces a break's exit anyway.
  HOME_BOUNCE_BEFORE_MIN: 720,    // the real leave is before noon...
  HOME_BOUNCE_MAX_AWAY_MIN: 45,   // ...and the first try lasted 45 min at most; longer trips are real outings
  BREAK_MIN_AWAY_MIN: 15,         // back sooner than this = GPS drift at the gate, not a break
  BREAK_MAX_AWAY_MIN: 120,
  OFFICE_RETURN_BEFORE_MIN: 960,  // a lunch return is before 4 PM
  // v13.1.4: home between 00:00 and 03:59 is the end of the day before, but the time cells hold no date. Stored on
  // either day it reads as that day's early morning and spoils its commute, so it is not stored (the reply says so).
  HOME_AFTER_MIDNIGHT_BEFORE_MIN: 240,
  // Explicitly blocked keys (coordinates / raw location PII)
  FORBIDDEN_KEYS: Object.freeze([
    'lat', 'lng', 'lon', 'latitude', 'longitude', 'coords', 'coordinates', 'gps', 'location_coords', 'altitude'
  ]),
  // Agreed meta keys in the top-level JSON body (not written as Daily Raw columns)
  META_KEYS: Object.freeze([
    'key', 'date', 'sleep_intervals', 'collector', 'event_id', 'captured_at'
  ]),
  // Allowed numeric Daily Raw fields with strict unit/range bounds
  NUMERIC_FIELD_BOUNDS: Object.freeze({
    sleep_overnight_min:     { min: 0, max: 960, allowZero: true },
    iphone_app_min_prev_day: { min: 0, max: 1440, allowZero: true },
    steps:                   { min: 0, max: 200000, allowZero: true },
    exercise_min:            { min: 0, max: 1440, allowZero: true },
    resting_hr_bpm:          { min: 25, max: 220, allowZero: false },
    hrv_sdnn_ms:             { min: 1, max: 500, allowZero: false },
    felt_off_sick:           { min: 0, max: 1, allowZero: true }
  }),
  // Cumulative / fuller-read numeric fields using monotonic-max merge (out-of-order smaller retry never overwrites larger value)
  MONOTONIC_MAX_FIELDS: Object.freeze([
    'steps',
    'exercise_min',
    'sleep_overnight_min',
    'iphone_app_min_prev_day',
    'felt_off_sick'
  ]),
  // First-write-preserved snapshot fields unless explicit overwrite (prevents out-of-order stale retry overwrite)
  FIRST_WRITE_PRESERVED_FIELDS: Object.freeze([
    'resting_hr_bpm',
    'hrv_sdnn_ms'
  ]),
  // Allowed full local date-time fields (IST: yyyy-MM-dd HH:mm or yyyy-MM-ddTHH:mm[:ss])
  DATETIME_FIELDS: Object.freeze([
    'sleep_onset_at',
    'wake_at'
  ]),
  // Allowed sleep stage values when collector posts raw sleep_intervals for server-side merge
  ASLEEP_STAGES: Object.freeze([
    'core', 'deep', 'rem', 'asleep', 'asleepcore', 'asleepdeep', 'asleeprem', 'asleepunspecified', 'unstaged'
  ]),
  EXCLUDED_SLEEP_STAGES: Object.freeze([
    'awake', 'inbed', 'nap'
  ])
});

/**
 * Public standalone webhook entry point.
 * Accepts JSON body with `key`, `date` (YYYY-MM-DD in IST), and one or more permitted fields.
 */
function doPost(e, optNowIso) {
  try {
    const props = PropertiesService.getScriptProperties();
    const expectedKey = (props.getProperty(LIFE_DATA_CONFIG.PROP_API_KEY) || '').trim();
    const spreadsheetId = (props.getProperty(LIFE_DATA_CONFIG.PROP_SPREADSHEET_ID) || '').trim();

    // Fail closed on missing Script Properties configuration
    if (!expectedKey || !spreadsheetId) {
      return jsonResponse_({ ok: false, error: 'server_not_configured' });
    }

    if (!e || !e.postData || typeof e.postData.contents !== 'string' || !e.postData.contents.trim()) {
      return jsonResponse_({ ok: false, error: 'empty_body' });
    }

    let payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (_err) {
      return jsonResponse_({ ok: false, error: 'invalid_json' });
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return jsonResponse_({ ok: false, error: 'invalid_payload_type' });
    }

    // Authenticate agreed JSON field `key` BEFORE any spreadsheet access
    const providedKey = typeof payload.key === 'string' ? payload.key.trim() : '';
    if (!constantTimeEquals_(providedKey, expectedKey)) {
      return jsonResponse_({ ok: false, error: 'unauthorized' });
    }

    // Daily Log route (AppendLog.gs). While the flag is off this falls through and answers exactly as before.
    if (payload.action === 'append_log' && isAppendLogEnabled_(props)) {
      return jsonResponse_(handleAppendLog_(payload, spreadsheetId));
    }

    // Validate IST date key and enforce [MIN_ALLOWED_DATE .. today + MAX_FUTURE_DAYS IST]
    const dateKey = validateIsoDate_(payload.date);
    if (!dateKey) {
      return jsonResponse_({ ok: false, error: 'invalid_date' });
    }
    if (!isDateWithinAllowedRange_(dateKey, optNowIso)) {
      return jsonResponse_({ ok: false, error: 'date_out_of_range' });
    }

    // Validate all supplied fields strictly (reject unknown keys, coordinates, bad units/formats)
    const parsed = parseAndValidatePayload_(payload, dateKey);
    if (!parsed.ok) {
      return jsonResponse_({ ok: false, error: parsed.error });
    }

    const fieldNames = Object.keys(parsed.updates);
    if (fieldNames.length === 0 && parsed.homeTooLate) {
      return jsonResponse_({ ok: true, date: dateKey, action: 'ignored', updated_fields: [], warning: 'home_after_midnight_not_saved' });
    }
    if (fieldNames.length === 0) {
      return jsonResponse_({ ok: false, error: 'no_valid_fields' });
    }

    // Optional event_id idempotency dedupe (prevents duplicate replay writes when CacheService is available)
    const eventId = (typeof payload.event_id === 'string' && payload.event_id.trim()) ? payload.event_id.trim().slice(0, 120) : '';
    const cache = (eventId && typeof CacheService !== 'undefined' && CacheService.getScriptCache) ? CacheService.getScriptCache() : null;
    const cacheKey = eventId ? ('ld_evt_' + dateKey + '_' + eventId) : '';
    // Sleep was sent but gave no night (watch not synced yet, or only naps): say so, and let the same event_id try again
    const sleepMissing = Array.isArray(payload.sleep_intervals) && !parsed.updates.sleep_overnight_min;
    if (cache && !sleepMissing && cache.get(cacheKey)) {
      return jsonResponse_({
        ok: true,
        date: dateKey,
        action: 'duplicate_event',
        updated_fields: []
      });
    }

    // Lock the entire read -> find -> insert/update transaction
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(LIFE_DATA_CONFIG.LOCK_TIMEOUT_MS)) {
      return jsonResponse_({ ok: false, error: 'lock_timeout' });
    }

    try {
      const ss = SpreadsheetApp.openById(spreadsheetId);
      const sheet = ss.getSheetByName(LIFE_DATA_CONFIG.DAILY_RAW_TAB);
      if (!sheet) {
        return jsonResponse_({ ok: false, error: 'missing_target_sheet' });
      }

      const headerCheck = readAndValidateDailyRawHeaders_(sheet, fieldNames);
      if (!headerCheck.ok) {
        return jsonResponse_({ ok: false, error: headerCheck.error });
      }

      const result = upsertDailyRawRow_(sheet, headerCheck.headerMap, headerCheck.colCount, dateKey, parsed.updates);
      if (result && result.ok === false) {
        return jsonResponse_({ ok: false, error: result.error || 'invalid_sleep_window' });
      }
      if (cache && cacheKey && !sleepMissing) {
        try { cache.put(cacheKey, '1', 21600); } catch (_ce) {}
      }
      const reply = { ok: true, date: dateKey, action: result.action, updated_fields: result.updatedFields };
      if (result.clearedFields && result.clearedFields.length > 0) reply.cleared_fields = result.clearedFields;
      const warnings = [];
      if (sleepMissing) warnings.push('no_overnight_sleep');
      if (parsed.homeTooLate) warnings.push('home_after_midnight_not_saved');
      if (warnings.length > 0) reply.warning = warnings.join(', ');
      return jsonResponse_(reply);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    // Log sanitized error internally; never leak traces, payloads, or secrets to callers
    Logger.log('doPost internal_error: ' + (err && err.message ? err.message : 'unknown'));
    return jsonResponse_({ ok: false, error: 'internal_error' });
  }
}

/**
 * Constant-time string comparison to avoid timing side-channels on key checks.
 */
function constantTimeEquals_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length === 0 || b.length === 0) return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0;
}

/**
 * Returns a strict JSON ContentService response without echoing secrets or payloads.
 */
function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Validates strict YYYY-MM-DD calendar date string (rejects rollover like 2026-02-30).
 */
function validateIsoDate_(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || (check.getUTCMonth() + 1) !== m || check.getUTCDate() !== d) {
    return null;
  }
  return trimmed;
}

/**
 * Enforces server-side date sanity: [MIN_ALLOWED_DATE .. today + MAX_FUTURE_DAYS IST].
 */
function isDateWithinAllowedRange_(dateKey, optNowIso) {
  if (!dateKey) return false;
  if (dateKey < LIFE_DATA_CONFIG.MIN_ALLOWED_DATE) return false;
  const todayIso = (typeof optNowIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(optNowIso))
    ? optNowIso
    : formatIstDate_(new Date());
  const maxAllowedMs = new Date(todayIso + 'T12:00:00+05:30').getTime() + (LIFE_DATA_CONFIG.MAX_FUTURE_DAYS * 86400000);
  const maxAllowedIso = formatIstDate_(new Date(maxAllowedMs));
  return dateKey <= maxAllowedIso;
}

/**
 * Parses and validates all fields in the JSON payload.
 * Rejects unknown keys and coordinate keys immediately so no partial writes occur.
 */
function parseAndValidatePayload_(payload, dateKey) {
  const allowedColumns = new Set(
    LIFE_DATA_CONFIG.EXPECTED_STARTER_HEADERS.concat(LIFE_DATA_CONFIG.OPTIONAL_HEADERS)
  );
  const metaKeys = new Set(LIFE_DATA_CONFIG.META_KEYS);
  const forbiddenKeys = new Set(LIFE_DATA_CONFIG.FORBIDDEN_KEYS);
  const updates = {};
  let homeTooLate = false;

  const keys = Object.keys(payload);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const lower = k.toLowerCase();
    if (forbiddenKeys.has(lower)) {
      return { ok: false, error: 'forbidden_field' };
    }
    if (metaKeys.has(k)) {
      continue;
    }
    if (!allowedColumns.has(k) || k === 'date') {
      return { ok: false, error: 'unknown_field' };
    }

    const rawVal = payload[k];
    if (rawVal === null || rawVal === undefined || rawVal === '') {
      continue;
    }

    // 1. Numeric fields
    if (Object.prototype.hasOwnProperty.call(LIFE_DATA_CONFIG.NUMERIC_FIELD_BOUNDS, k)) {
      const bounds = LIFE_DATA_CONFIG.NUMERIC_FIELD_BOUNDS[k];
      const num = parseStrictNumber_(rawVal);
      if (num === null) {
        return { ok: false, error: 'invalid_numeric_value' };
      }
      if (!bounds.allowZero && num === 0) {
        return { ok: false, error: 'out_of_range' };
      }
      if (num < bounds.min || num > bounds.max) {
        return { ok: false, error: 'out_of_range' };
      }
      updates[k] = { type: 'number', value: num };
      continue;
    }

    // 2. Location time fields (HH:mm in IST)
    if (Object.prototype.hasOwnProperty.call(LIFE_DATA_CONFIG.LOCATION_MERGE_RULES, k)) {
      const parsedTime = parseHhMm_(rawVal);
      if (!parsedTime) {
        return { ok: false, error: 'invalid_time_format' };
      }
      if (k === 'home_arrival_time' && parsedTime.totalMinutes < LIFE_DATA_CONFIG.HOME_AFTER_MIDNIGHT_BEFORE_MIN) {
        homeTooLate = true;
        continue;
      }
      updates[k] = {
        type: 'location_time',
        rule: LIFE_DATA_CONFIG.LOCATION_MERGE_RULES[k],
        minutes: parsedTime.totalMinutes,
        hours: parsedTime.hours,
        mins: parsedTime.mins,
        formatted: parsedTime.formatted
      };
      continue;
    }

    // 3. Full local date-time fields (sleep_onset_at, wake_at)
    if (LIFE_DATA_CONFIG.DATETIME_FIELDS.indexOf(k) !== -1) {
      const parsedDt = parseLocalIstDateTime_(rawVal);
      if (!parsedDt) {
        return { ok: false, error: 'invalid_datetime_format' };
      }
      updates[k] = { type: 'datetime', value: parsedDt };
      continue;
    }
  }

  // Optional: raw sleep_intervals array merged server-side (Core/Deep/REM/unstaged; excludes awake/in-bed/nap)
  if (payload.sleep_intervals !== undefined && payload.sleep_intervals !== null) {
    const merged = mergeSleepIntervals_(payload.sleep_intervals, dateKey);
    if (!merged.ok) {
      return { ok: false, error: merged.error };
    }
    if (merged.hasValidSleep) {
      updates.sleep_overnight_min = { type: 'number', value: merged.totalMinutes };
      updates.sleep_onset_at = { type: 'datetime', value: merged.onsetDate };
      updates.wake_at = { type: 'datetime', value: merged.wakeDate };
    }
  }

  // v1.7.4: Reject sleep_overnight_min === 0 paired with either sleep_onset_at or wake_at
  if (updates.sleep_overnight_min && updates.sleep_overnight_min.value === 0 && (updates.sleep_onset_at || updates.wake_at)) {
    return { ok: false, error: 'invalid_sleep_window' };
  }

  if (updates.sleep_onset_at && updates.wake_at) {
    const diffMin = (updates.wake_at.value.getTime() - updates.sleep_onset_at.value.getTime()) / 60000;
    if (diffMin <= 0 || diffMin > LIFE_DATA_CONFIG.MAX_SLEEP_SPAN_MIN) {
      return { ok: false, error: 'invalid_sleep_window' };
    }
    if (updates.sleep_overnight_min) {
      const dur = updates.sleep_overnight_min.value;
      if (dur === 0 || dur > diffMin + 0.001) {
        return { ok: false, error: 'invalid_sleep_window' };
      }
    }
  }

  return { ok: true, updates: updates, homeTooLate: homeTooLate };
}

function parseStrictNumber_(val) {
  if (typeof val === 'boolean') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const s = val.trim();
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseHhMm_(val) {
  if (typeof val !== 'string') return null;
  const s = val.trim();
  const m = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,6})?)?$/.exec(s);
  if (m) {
    const hours = Number(m[1]);
    const mins = Number(m[2]);
    return {
      hours: hours,
      mins: mins,
      totalMinutes: hours * 60 + mins,
      formatted: String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0')
    };
  }
  const m12 = /^(1[0-2]|0?[1-9]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,6})?)?\s*(AM|PM)$/i.exec(s);
  if (m12) {
    let hours = Number(m12[1]) % 12;
    if (m12[4].toUpperCase() === 'PM') hours += 12;
    const mins = Number(m12[2]);
    return {
      hours: hours,
      mins: mins,
      totalMinutes: hours * 60 + mins,
      formatted: String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0')
    };
  }
  return null;
}

function parseLocalIstDateTime_(val) {
  if (typeof val !== 'string') return null;
  const s = val.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T]([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (!m) return null;
  const isoDate = validateIsoDate_(m[1] + '-' + m[2] + '-' + m[3]);
  if (!isoDate) return null;

  const hh = String(Number(m[4])).padStart(2, '0');
  const mm = m[5];
  const ss = m[6] || '00';
  let tz = m[7] || '+05:30';
  if (tz !== 'Z' && tz.indexOf(':') === -1) {
    tz = tz.slice(0, 3) + ':' + tz.slice(3);
  }
  const dt = new Date(isoDate + 'T' + hh + ':' + mm + ':' + ss + tz);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function mergeSleepIntervals_(intervals, expectedWakeDateKey) {
  if (!Array.isArray(intervals)) {
    return { ok: false, error: 'invalid_sleep_intervals' };
  }
  const asleepRanges = [];
  const asleepSet = new Set(LIFE_DATA_CONFIG.ASLEEP_STAGES);
  const excludedSet = new Set(LIFE_DATA_CONFIG.EXCLUDED_SLEEP_STAGES);

  // Main overnight sleep block window (v1.7.2):
  // - Eligible intervals overlap [D-1 18:00 IST .. D 18:00 IST], clipped to those bounds.
  // - Intervals are merged for overlaps, then clustered into sleep blocks using a 120-min max gap rule
  //   (keeps Core/Deep/REM stage changes and brief Awake interruptions <= 120m inside one block,
  //   including stage changes at 12:00 or brief awakenings across 12:00 for post-noon weekend wakes).
  // - Only blocks whose block onset is strictly before D 12:00 IST are eligible overnight blocks
  //   (excludes separate afternoon naps starting at/after 12:00 IST).
  // - Among eligible blocks waking on expectedWakeDateKey (D), pick the main block (max asleep minutes,
  //   tie-break latest wake time) and enforce <= 960m duration & <= 960m block span.
  const wakeDateNoonMs = new Date(expectedWakeDateKey + 'T12:00:00+05:30').getTime();
  const prevEveningCutoffMs = wakeDateNoonMs - 18 * 3600 * 1000; // D-1 18:00:00 IST
  const wakeDateEveningCutoffMs = wakeDateNoonMs + (LIFE_DATA_CONFIG.SLEEP_WINDOW_END_HOUR - 12) * 3600 * 1000; // D 18:00:00 IST
  const maxGapMs = LIFE_DATA_CONFIG.SLEEP_SESSION_MAX_GAP_MIN * 60000;

  for (let i = 0; i < intervals.length; i++) {
    const item = intervals[i];
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'invalid_sleep_interval_item' };
    }
    // v1.7.2: Preserve omitted/null stage as 'asleep' for compatibility; skip explicitly blank stage strings
    let stageRaw;
    if (item.stage === undefined || item.stage === null) {
      stageRaw = 'asleep';
    } else if (typeof item.stage === 'string') {
      stageRaw = item.stage.trim().toLowerCase();
      if (!stageRaw) {
        continue;
      }
    } else {
      return { ok: false, error: 'unknown_sleep_stage' };
    }
    const stageNorm = stageRaw.replace(/[\s()_-]+/g, '');
    if (item.is_nap === true || excludedSet.has(stageNorm)) {
      continue;
    }
    if (!asleepSet.has(stageNorm)) {
      return { ok: false, error: 'unknown_sleep_stage' };
    }
    const startDt = parseLocalIstDateTime_(item.start);
    const endDt = parseLocalIstDateTime_(item.end);
    if (!startDt || !endDt || endDt.getTime() <= startDt.getTime()) {
      return { ok: false, error: 'invalid_sleep_interval_bounds' };
    }
    if (endDt.getTime() <= prevEveningCutoffMs) {
      continue;
    }
    // Reject raw single intervals > MAX_SLEEP_SPAN_MIN (16h) before clipping
    if ((endDt.getTime() - startDt.getTime()) / 60000 > LIFE_DATA_CONFIG.MAX_SLEEP_SPAN_MIN) {
      return { ok: false, error: 'sleep_duration_out_of_range' };
    }
    // Reject any interval whose end date spills past expectedWakeDateKey (e.g. D 11:30 -> D+1 02:00)
    if (formatIstDate_(endDt) > expectedWakeDateKey) {
      return { ok: false, error: 'wake_date_mismatch' };
    }
    const clippedStart = Math.max(startDt.getTime(), prevEveningCutoffMs);
    const clippedEnd = Math.min(endDt.getTime(), wakeDateEveningCutoffMs);
    if (clippedEnd <= clippedStart) {
      continue;
    }
    asleepRanges.push([clippedStart, clippedEnd]);
  }

  if (asleepRanges.length === 0) {
    return { ok: true, hasValidSleep: false };
  }

  // Merge overlapping or contiguous asleep intervals (prevents double-counting)
  asleepRanges.sort(function(a, b) { return a[0] - b[0]; });
  const merged = [asleepRanges[0].slice()];
  for (let i = 1; i < asleepRanges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = asleepRanges[i];
    if (curr[0] <= prev[1]) {
      if (curr[1] > prev[1]) prev[1] = curr[1];
    } else {
      merged.push(curr.slice());
    }
  }

  // Cluster merged asleep intervals into sleep blocks using <= SLEEP_SESSION_MAX_GAP_MIN (120m) gap rule
  const blocks = [];
  let curBlock = [merged[0]];
  for (let i = 1; i < merged.length; i++) {
    const prevInterval = curBlock[curBlock.length - 1];
    const currInterval = merged[i];
    if (currInterval[0] - prevInterval[1] <= maxGapMs) {
      curBlock.push(currInterval);
    } else {
      blocks.push(curBlock);
      curBlock = [currInterval];
    }
  }
  blocks.push(curBlock);

  // Filter to blocks that began before D 12:00 IST (drops separate afternoon naps starting >= noon)
  const overnightCandidates = [];
  for (let b = 0; b < blocks.length; b++) {
    const segs = blocks[b];
    const bOnsetMs = segs[0][0];
    const bWakeMs = segs[segs.length - 1][1];
    if (bOnsetMs >= wakeDateNoonMs) {
      continue;
    }
    let totalMs = 0;
    for (let s = 0; s < segs.length; s++) {
      totalMs += (segs[s][1] - segs[s][0]);
    }
    overnightCandidates.push({
      onsetMs: bOnsetMs,
      wakeMs: bWakeMs,
      wakeDateKey: formatIstDate_(new Date(bWakeMs)),
      totalMinutes: Math.round((totalMs / 60000) * 1000) / 1000,
      spanMin: (bWakeMs - bOnsetMs) / 60000
    });
  }

  if (overnightCandidates.length === 0) {
    return { ok: true, hasValidSleep: false };
  }

  // Select main overnight block waking on expectedWakeDateKey (largest asleep minutes; tie-break latest wake)
  const matchingWake = overnightCandidates.filter(function(c) { return c.wakeDateKey === expectedWakeDateKey; });
  if (matchingWake.length === 0) {
    return { ok: false, error: 'wake_date_mismatch' };
  }
  matchingWake.sort(function(a, b) {
    if (b.totalMinutes !== a.totalMinutes) return b.totalMinutes - a.totalMinutes;
    return b.wakeMs - a.wakeMs;
  });
  const mainBlock = matchingWake[0];

  if (mainBlock.totalMinutes <= 0 ||
      mainBlock.totalMinutes > LIFE_DATA_CONFIG.MAX_SLEEP_SPAN_MIN ||
      mainBlock.spanMin > LIFE_DATA_CONFIG.MAX_SLEEP_SPAN_MIN) {
    return { ok: false, error: 'sleep_duration_out_of_range' };
  }

  return {
    ok: true,
    hasValidSleep: true,
    totalMinutes: mainBlock.totalMinutes,
    onsetDate: new Date(mainBlock.onsetMs),
    wakeDate: new Date(mainBlock.wakeMs)
  };
}

function formatIstDate_(dateObj) {
  return Utilities.formatDate(dateObj, LIFE_DATA_CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function readAndValidateDailyRawHeaders_(sheet, requiredFields) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < LIFE_DATA_CONFIG.EXPECTED_STARTER_HEADERS.length) {
    return { ok: false, error: 'unexpected_headers' };
  }
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const headerMap = {};

  for (let c = 0; c < headerRow.length; c++) {
    const name = String(headerRow[c] || '').trim();
    if (!name) continue;
    if (Object.prototype.hasOwnProperty.call(headerMap, name)) {
      return { ok: false, error: 'duplicate_header' };
    }
    headerMap[name] = c + 1;
  }

  for (let i = 0; i < LIFE_DATA_CONFIG.EXPECTED_STARTER_HEADERS.length; i++) {
    if (!headerMap[LIFE_DATA_CONFIG.EXPECTED_STARTER_HEADERS[i]]) {
      return { ok: false, error: 'unexpected_headers' };
    }
  }

  for (let i = 0; i < requiredFields.length; i++) {
    if (!headerMap[requiredFields[i]]) {
      return { ok: false, error: 'missing_target_column' };
    }
  }

  return { ok: true, headerMap: headerMap, colCount: lastCol };
}

function normalizeSheetDateKey_(cellVal) {
  if (cellVal instanceof Date && !Number.isNaN(cellVal.getTime())) {
    return formatIstDate_(cellVal);
  }
  if (typeof cellVal === 'string') {
    const trimmed = cellVal.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  return '';
}

function extractTimeOfDayMinutes_(cellVal) {
  if (cellVal === '' || cellVal === null || cellVal === undefined) return null;
  if (cellVal instanceof Date && !Number.isNaN(cellVal.getTime())) {
    const hh = Number(Utilities.formatDate(cellVal, LIFE_DATA_CONFIG.TIMEZONE, 'HH'));
    const mm = Number(Utilities.formatDate(cellVal, LIFE_DATA_CONFIG.TIMEZONE, 'mm'));
    return hh * 60 + mm;
  }
  if (typeof cellVal === 'number' && Number.isFinite(cellVal) && cellVal >= 0 && cellVal < 1) {
    return Math.round(cellVal * 1440) % 1440;
  }
  if (typeof cellVal === 'string') {
    const parsed = parseHhMm_(cellVal);
    if (parsed) return parsed.totalMinutes;
    const m12 = /^(1[0-2]|0?[1-9]):([0-5]\d)(?::([0-5]\d))?\s*(AM|PM)$/i.exec(cellVal.trim());
    if (m12) {
      let hh12 = Number(m12[1]) % 12;
      if (m12[4].toUpperCase() === 'PM') hh12 += 12;
      return hh12 * 60 + Number(m12[2]);
    }
    return null;
  }
  return null;
}

function toSheetsTimeFraction_(hours, mins) {
  return (hours * 60 + mins) / 1440;
}

/**
 * v13.1.2 bounce guards. First-in / last-out already comes from LOCATION_MERGE_RULES; these only undo a leave that
 * turned out to be a break. minutesOf(field) = the time already in the row, in minutes, or null.
 * Returns the fields to blank before the new time is written ([] = nothing).
 */
function resolveBounce_(updates, minutesOf) {
  const cfg = LIFE_DATA_CONFIG;
  const inMin = function(field) { return updates[field] && updates[field].type === 'location_time' ? updates[field].minutes : null; };
  const nothingAt = function(fields) { return fields.every(function(f) { return minutesOf(f) === null && inMin(f) === null; }); };
  // Back from a break: first arrival and exit both on the row, and this arrival is 15 to 120 min after that exit.
  // A late repeat of the morning arrival is before the exit, so it never counts.
  const cameBack = function(arrival, departure) {
    const back = inMin(arrival), left = minutesOf(departure);
    if (back === null || left === null || minutesOf(arrival) === null) return false;
    return back - left >= cfg.BREAK_MIN_AWAY_MIN && back - left <= cfg.BREAK_MAX_AWAY_MIN;
  };

  // 1. Back in Cipla after lunch: the lunch exit wasn't the day's exit
  if (cameBack('office_arrival_time', 'office_departure_time') && inMin('office_arrival_time') < cfg.OFFICE_RETURN_BEFORE_MIN &&
      nothingAt(['home_arrival_time'])) {
    return ['office_departure_time'];
  }
  // 2. Back in the library after a break
  if (cameBack('library_arrival_time', 'library_departure_time') &&
      nothingAt(['office_arrival_time', 'office_departure_time', 'home_arrival_time'])) {
    return ['library_departure_time'];
  }
  // 3. Left home, turned back, and now leaving again: this is the real leave. Nothing is removed until this second
  //    leave, so an errand, a GPS blip at the gate or late pings lose nothing. Any library or office ping, even only
  //    an exit whose arrival was missed, means the first trip was real.
  const leaving = inMin('home_departure_time'), firstOut = minutesOf('home_departure_time'), backHome = minutesOf('home_arrival_time');
  if (leaving !== null && firstOut !== null && backHome !== null && leaving >= backHome && leaving < cfg.HOME_BOUNCE_BEFORE_MIN &&
      backHome >= firstOut && backHome - firstOut <= cfg.HOME_BOUNCE_MAX_AWAY_MIN && inMin('home_arrival_time') === null &&
      nothingAt(['library_arrival_time', 'library_departure_time', 'office_arrival_time', 'office_departure_time'])) {
    return ['home_departure_time', 'home_arrival_time'];
  }
  return [];
}

function upsertDailyRawRow_(sheet, headerMap, colCount, dateKey, updates) {
  const dateCol = headerMap.date;
  const lastRow = sheet.getLastRow();
  let targetRow = -1;

  if (lastRow >= 2) {
    const dateVals = sheet.getRange(2, dateCol, lastRow - 1, 1).getValues();
    for (let i = 0; i < dateVals.length; i++) {
      if (normalizeSheetDateKey_(dateVals[i][0]) === dateKey) {
        targetRow = i + 2;
        break;
      }
    }
  }

  let action = 'updated';
  let rowValues;
  let existingDisplayValues = null;
  let existingFormats = null;
  if (targetRow === -1) {
    action = 'inserted';
    targetRow = Math.max(2, lastRow + 1);
    rowValues = new Array(colCount).fill('');
    rowValues[dateCol - 1] = dateKey;
  } else {
    const existingRange = sheet.getRange(targetRow, 1, 1, colCount);
    rowValues = existingRange.getValues()[0];
    existingDisplayValues = existingRange.getDisplayValues ? existingRange.getDisplayValues()[0] : null;
    existingFormats = existingRange.getNumberFormats ? existingRange.getNumberFormats()[0] : null;
  }

  // Display string first: avoids the 1899 Asia/Kolkata LMT Date offset; raw serial if the display can't be read
  const existingMinutes = function(field) {
    if (!headerMap[field]) return null;
    const idx = headerMap[field] - 1;
    const disp = existingDisplayValues ? existingDisplayValues[idx] : '';
    const dispMin = disp ? extractTimeOfDayMinutes_(disp) : null;
    return dispMin !== null ? dispMin : extractTimeOfDayMinutes_(rowValues[idx]);
  };

  const updatedFields = [];
  const cellWrites = [];
  const formatQueue = [];
  const clearedFields = resolveBounce_(updates, existingMinutes);
  const fieldNames = Object.keys(updates);
  clearedFields.forEach(function(field) { // blanked first, so the new time in this request still lands
    const idx = headerMap[field] - 1;
    rowValues[idx] = '';
    if (existingDisplayValues) existingDisplayValues[idx] = '';
    cellWrites.push({ col: idx + 1, value: '' });
  });

  // v1.7.3: Only reject bundled sleep onset/wake when incoming sleep is strictly smaller,
  // OR when equal AND both onset & wake are already populated (allows interrupted/partial retries to restore missing timestamps)
  let rejectSleepDatetimes = false;
  if (action !== 'inserted' && updates.sleep_overnight_min && headerMap.sleep_overnight_min) {
    const exSleep = rowValues[headerMap.sleep_overnight_min - 1];
    if (typeof exSleep === 'number' && Number.isFinite(exSleep)) {
      if (updates.sleep_overnight_min.value < exSleep) {
        rejectSleepDatetimes = true;
      } else if (updates.sleep_overnight_min.value === exSleep) {
        const exOnset = headerMap.sleep_onset_at ? rowValues[headerMap.sleep_onset_at - 1] : '';
        const exWake = headerMap.wake_at ? rowValues[headerMap.wake_at - 1] : '';
        const hasExOnset = (exOnset instanceof Date && !Number.isNaN(exOnset.getTime())) || (typeof exOnset === 'string' && exOnset.trim() !== '');
        const hasExWake = (exWake instanceof Date && !Number.isNaN(exWake.getTime())) || (typeof exWake === 'string' && exWake.trim() !== '');
        if (hasExOnset && hasExWake) {
          rejectSleepDatetimes = true;
        }
      }
    }
  }

  for (let i = 0; i < fieldNames.length; i++) {
    const field = fieldNames[i];
    const colIdx = headerMap[field] - 1;
    const spec = updates[field];

    if (spec.type === 'number') {
      const existingVal = rowValues[colIdx];
      const existingNum = (typeof existingVal === 'number' && Number.isFinite(existingVal)) ? existingVal : null;
      let shouldWrite = true;
      if (action !== 'inserted' && existingNum !== null) {
        if (existingNum === spec.value) {
          shouldWrite = false;
        } else if (LIFE_DATA_CONFIG.MONOTONIC_MAX_FIELDS.indexOf(field) !== -1 && spec.value <= existingNum) {
          shouldWrite = false;
        } else if (LIFE_DATA_CONFIG.FIRST_WRITE_PRESERVED_FIELDS.indexOf(field) !== -1) {
          shouldWrite = false;
        }
      }
      if (shouldWrite) {
        rowValues[colIdx] = spec.value;
        cellWrites.push({ col: colIdx + 1, value: spec.value });
        updatedFields.push(field);
      }
    } else if (spec.type === 'datetime') {
      const existingVal = rowValues[colIdx];
      const sameDt = (action !== 'inserted' && existingVal instanceof Date && !Number.isNaN(existingVal.getTime()) && existingVal.getTime() === spec.value.getTime());
      if (rejectSleepDatetimes && (field === 'sleep_onset_at' || field === 'wake_at')) {
        // Still heal missing number format if an identical timestamp was written before a crash
        if (sameDt && existingFormats && existingFormats[colIdx] !== 'yyyy-MM-dd HH:mm') {
          formatQueue.push({ col: colIdx + 1, fmt: 'yyyy-MM-dd HH:mm' });
        }
        continue;
      }
      if (!sameDt) {
        rowValues[colIdx] = spec.value;
        cellWrites.push({ col: colIdx + 1, value: spec.value });
        formatQueue.push({ col: colIdx + 1, fmt: 'yyyy-MM-dd HH:mm' });
        updatedFields.push(field);
      } else if (existingFormats && existingFormats[colIdx] !== 'yyyy-MM-dd HH:mm') {
        formatQueue.push({ col: colIdx + 1, fmt: 'yyyy-MM-dd HH:mm' });
      }
    } else if (spec.type === 'location_time') {
      const existingMin = existingMinutes(field);
      let shouldWrite = true;
      if (existingMin !== null) {
        if (spec.rule === 'first_write') {
          shouldWrite = false;
        } else if (spec.rule === 'earliest' && spec.minutes >= existingMin) {
          shouldWrite = false;
        } else if (spec.rule === 'latest' && spec.minutes <= existingMin) {
          shouldWrite = false;
        }
      }
      if (shouldWrite) {
        const frac = toSheetsTimeFraction_(spec.hours, spec.mins);
        rowValues[colIdx] = frac;
        cellWrites.push({ col: colIdx + 1, value: frac });
        formatQueue.push({ col: colIdx + 1, fmt: 'HH:mm' });
        updatedFields.push(field);
      } else if (existingMin === spec.minutes && existingFormats && existingFormats[colIdx] !== 'HH:mm') {
        formatQueue.push({ col: colIdx + 1, fmt: 'HH:mm' });
      }
    }
  }

  // v1.7.2: Validate final merged sleep row (duration, onset, wake) BEFORE any sheet mutation
  const touchedSleep = updatedFields.indexOf('sleep_overnight_min') !== -1 ||
    updatedFields.indexOf('sleep_onset_at') !== -1 ||
    updatedFields.indexOf('wake_at') !== -1;
  if (touchedSleep && headerMap.sleep_onset_at && headerMap.wake_at) {
    const rawOnset = rowValues[headerMap.sleep_onset_at - 1];
    const rawWake = rowValues[headerMap.wake_at - 1];
    const finalOnsetDt = (rawOnset instanceof Date && !Number.isNaN(rawOnset.getTime()))
      ? rawOnset
      : (typeof rawOnset === 'string' && rawOnset.trim() ? parseLocalIstDateTime_(rawOnset) : null);
    const finalWakeDt = (rawWake instanceof Date && !Number.isNaN(rawWake.getTime()))
      ? rawWake
      : (typeof rawWake === 'string' && rawWake.trim() ? parseLocalIstDateTime_(rawWake) : null);
    const rawDur = headerMap.sleep_overnight_min ? rowValues[headerMap.sleep_overnight_min - 1] : '';
    const finalDur = (typeof rawDur === 'number' && Number.isFinite(rawDur)) ? rawDur : null;

    if (finalDur === 0 && (finalOnsetDt || finalWakeDt)) {
      return { ok: false, error: 'invalid_sleep_window' };
    }
    if (finalOnsetDt && finalWakeDt) {
      const finalSpanMin = (finalWakeDt.getTime() - finalOnsetDt.getTime()) / 60000;
      if (finalSpanMin <= 0 || finalSpanMin > LIFE_DATA_CONFIG.MAX_SLEEP_SPAN_MIN) {
        return { ok: false, error: 'invalid_sleep_window' };
      }
      if (finalDur !== null) {
        if (finalDur === 0 || finalDur > finalSpanMin + 0.001) {
          return { ok: false, error: 'invalid_sleep_window' };
        }
      }
    }
  }

  if (action === 'inserted') {
    sheet.getRange(targetRow, dateCol).setNumberFormat('@');
    sheet.getRange(targetRow, 1, 1, colCount).setValues([rowValues]);
  } else {
    // Zero writes when rejected out-of-order retry produces no changes and no format repairs
    if (cellWrites.length === 0 && formatQueue.length === 0) {
      return { action: 'unchanged', updatedFields: [], clearedFields: [] };
    }
    for (let i = 0; i < cellWrites.length; i++) {
      sheet.getRange(targetRow, cellWrites[i].col).setValue(cellWrites[i].value);
    }
  }

  for (let i = 0; i < formatQueue.length; i++) {
    sheet.getRange(targetRow, formatQueue[i].col).setNumberFormat(formatQueue[i].fmt);
  }

  return { action: action, updatedFields: updatedFields, clearedFields: clearedFields };
}

/**
 * Owner-only utility (never exposed to doPost).
 */
function checkLoggerConfiguration() {
  const props = PropertiesService.getScriptProperties();
  const hasKey = !!(props.getProperty(LIFE_DATA_CONFIG.PROP_API_KEY) || '').trim();
  const hasDest = !!(props.getProperty(LIFE_DATA_CONFIG.PROP_SPREADSHEET_ID) || '').trim();
  const hasAfm = !!(props.getProperty(LIFE_DATA_CONFIG.PROP_AFM_SOURCE_ID) || '').trim();
  Logger.log(JSON.stringify({
    version: LIFE_DATA_CONFIG.VERSION,
    has_api_key: hasKey,
    has_life_data_spreadsheet_id: hasDest,
    has_afm_source_spreadsheet_id: hasAfm
  }));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LIFE_DATA_CONFIG,
    doPost,
    constantTimeEquals_,
    validateIsoDate_,
    isDateWithinAllowedRange_,
    parseAndValidatePayload_,
    mergeSleepIntervals_,
    readAndValidateDailyRawHeaders_,
    upsertDailyRawRow_,
    resolveBounce_,
    extractTimeOfDayMinutes_,
    toSheetsTimeFraction_
  };
}