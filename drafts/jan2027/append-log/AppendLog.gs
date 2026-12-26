/**
 * DRAFT (Jan 2027, not deployed): the Logger's `append_log` route for the append-only "Daily Log" tab.
 * Add this file to the Life Data Logger project next to Logger.gs, then apply Logger.append_log.patch.
 * Rebased onto Logger v13.1.4 (26 Dec 2026). The patch adds one block to doPost, after the `key` check and before the
 * date check, and changes nothing else: the v13.1.2 bounce guards, the v13.1.4 home-after-midnight and missing-sleep
 * rules and every Daily Raw route answer exactly as before, with the flag on or off.
 *
 * OFF by default. It runs only while the Script Property FEATURE_APPEND_LOG is exactly "on"; otherwise the Logger
 * answers as it does today ("unknown_field"), and nothing is read or written.
 *
 * Request:  { key, action: "append_log", date: "2027-01-05", category, summary, entry, event_id? }
 * Row:      timestamp (server clock, IST) | date | category | summary | entry
 *
 * It only ever adds one row at the bottom. There is no code path that edits, clears or deletes a row.
 * The caller (doPost) has already checked `key` against the API_KEY Script Property; `api_key` is refused, and no key is
 * written in this file. Uses validateIsoDate_, isDateWithinAllowedRange_, formatIstDate_, normalizeSheetDateKey_ and
 * LIFE_DATA_CONFIG from Logger.gs.
 */
const APPEND_LOG_CONFIG = Object.freeze({
  FEATURE_PROP: 'FEATURE_APPEND_LOG',
  TAB: 'Daily Log',
  HEADERS: Object.freeze(['timestamp', 'date', 'category', 'summary', 'entry']),
  REQUEST_KEYS: Object.freeze(['key', 'action', 'date', 'category', 'summary', 'entry', 'event_id']),
  MAX_LEN: Object.freeze({ category: 40, summary: 500, entry: 20000 }), // one Sheets cell holds at most 50,000 characters
  DUPLICATE_LOOKBACK_ROWS: 50,
  EVENT_TTL_SEC: 21600
});

function isAppendLogEnabled_(props) {
  return (props.getProperty(APPEND_LOG_CONFIG.FEATURE_PROP) || '').trim().toLowerCase() === 'on';
}

/** Returns the reply object. Errors are short codes: the text of an entry is never echoed or logged. */
function handleAppendLog_(payload, spreadsheetId, optNow) {
  const parsed = parseAppendLog_(payload, optNow);
  if (!parsed.ok) return parsed;
  const row = parsed.row;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(LIFE_DATA_CONFIG.LOCK_TIMEOUT_MS)) return { ok: false, error: 'lock_timeout' };
  try {
    // Checked inside the lock, so two copies of one request arriving together can't both add a row
    const cache = row.eventId ? CacheService.getScriptCache() : null;
    const cacheKey = 'ld_log_' + row.eventId;
    if (cache && cache.get(cacheKey)) return { ok: true, date: row.date, action: 'duplicate_event' };

    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(APPEND_LOG_CONFIG.TAB);
    if (!sheet) return { ok: false, error: 'missing_target_sheet' };
    const width = sheet.getLastColumn();
    const headers = width > 0 ? sheet.getRange(1, 1, 1, width).getValues()[0].map(function(h) { return String(h).trim(); }) : [];
    const colOf = {};
    for (let i = 0; i < APPEND_LOG_CONFIG.HEADERS.length; i++) {
      const name = APPEND_LOG_CONFIG.HEADERS[i];
      if (headers.indexOf(name) === -1 || headers.indexOf(name) !== headers.lastIndexOf(name)) return { ok: false, error: 'unexpected_headers' };
      colOf[name] = headers.indexOf(name);
    }

    // A retry after the 6h cache is gone, or one without an event_id, is still caught by its content
    if (isRecentDuplicate_(sheet, width, colOf, row)) return { ok: true, date: row.date, action: 'duplicate_entry' };

    const cells = new Array(width).fill('');
    cells[colOf.timestamp] = row.timestamp;
    cells[colOf.date] = new Date(row.date + 'T00:00:00+05:30');
    cells[colOf.category] = asPlainText_(row.category);
    cells[colOf.summary] = asPlainText_(row.summary);
    cells[colOf.entry] = asPlainText_(row.entry);
    sheet.appendRow(cells);
    if (cache) { try { cache.put(cacheKey, '1', APPEND_LOG_CONFIG.EVENT_TTL_SEC); } catch (_e) { /* the content check still covers a retry */ } }
    const added = sheet.getLastRow();
    sheet.getRange(added, colOf.timestamp + 1).setNumberFormat('yyyy-mm-dd h:mm');
    sheet.getRange(added, colOf.date + 1).setNumberFormat('yyyy-mm-dd');
    return { ok: true, date: row.date, action: 'appended' };
  } finally {
    lock.releaseLock();
  }
}

function parseAppendLog_(payload, optNow) {
  const fail = function(error) { return { ok: false, error: error }; };
  const keys = Object.keys(payload);
  for (let i = 0; i < keys.length; i++) {
    if (APPEND_LOG_CONFIG.REQUEST_KEYS.indexOf(keys[i]) === -1) return fail('unknown_field');
  }
  const now = optNow instanceof Date ? optNow : new Date();
  const date = validateIsoDate_(payload.date);
  if (!date) return fail('invalid_date');
  if (!isDateWithinAllowedRange_(date, formatIstDate_(now))) return fail('date_out_of_range');

  const text = {};
  const fields = ['category', 'summary', 'entry'];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (typeof payload[f] !== 'string') return fail('invalid_' + f);
    text[f] = payload[f].replace(/\r\n?/g, '\n').trim();
    if (!text[f]) return fail('empty_' + f);
    if (text[f].length > APPEND_LOG_CONFIG.MAX_LEN[f]) return fail(f + '_too_long');
  }
  const eventId = payload.event_id === undefined || payload.event_id === null ? '' : payload.event_id;
  if (typeof eventId !== 'string' || eventId.trim().length > 120) return fail('invalid_event_id');
  return { ok: true, row: { timestamp: now, date: date, category: text.category.toLowerCase(), summary: text.summary, entry: text.entry, eventId: eventId.trim() } };
}

function isRecentDuplicate_(sheet, width, colOf, row) {
  const last = sheet.getLastRow();
  if (last < 2) return false;
  const first = Math.max(2, last - APPEND_LOG_CONFIG.DUPLICATE_LOOKBACK_ROWS + 1);
  return sheet.getRange(first, 1, last - first + 1, width).getValues().some(function(v) {
    return normalizeSheetDateKey_(v[colOf.date]) === row.date && String(v[colOf.category]) === row.category &&
      String(v[colOf.summary]) === row.summary && String(v[colOf.entry]) === row.entry;
  });
}

/** A leading apostrophe makes Sheets store the rest as text, so "=IMPORTXML(...)", "+5" or "2026-12-15" stays exactly as sent. */
function asPlainText_(s) {
  return "'" + s;
}
