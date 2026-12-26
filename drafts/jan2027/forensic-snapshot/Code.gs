/**
 * DRAFT (Jan 2027, not deployed): Forensic Snapshot 7d. A standalone Apps Script Web App with one job:
 * each POST replaces the text of one Drive file, latest_forensic_7d.txt.
 *
 * It has its own project, its own API_KEY and no Sheets access, so it neither reads nor waits for "Daily Raw"
 * (whose newest full day is yesterday, T-1). The sender decides what the 7 days contain.
 *
 * Request: { key, content, captured_at? }   captured_at = when the data was exported, with a timezone (2027-01-05T07:30:00+05:30)
 * Reply:   { ok: true, file, chars, updated_at } or { ok: false, error }
 *
 * Script Properties: API_KEY (set by hand). SNAPSHOT_FILE_ID and LAST_CAPTURED_AT are kept by this script.
 */
const SNAPSHOT_CONFIG = Object.freeze({
  FILE_NAME: 'latest_forensic_7d.txt',
  MAX_CHARS: 2000000,
  LOCK_TIMEOUT_MS: 20000,
  REQUEST_KEYS: Object.freeze(['key', 'content', 'captured_at'])
});

function doPost(e) {
  try {
    return reply_(saveSnapshot_(e, new Date()));
  } catch (err) {
    Logger.log('doPost internal_error: ' + (err && err.name ? err.name : 'unknown')); // never the content or the key
    return reply_({ ok: false, error: 'internal_error' });
  }
}

function saveSnapshot_(e, now) {
  const fail = function(error) { return { ok: false, error: error }; };
  const props = PropertiesService.getScriptProperties();
  const expectedKey = (props.getProperty('API_KEY') || '').trim();
  if (!expectedKey) return fail('server_not_configured');

  const body = e && e.postData && typeof e.postData.contents === 'string' ? e.postData.contents : '';
  if (!body.trim()) return fail('empty_body');
  let p;
  try { p = JSON.parse(body); } catch (_e) { return fail('invalid_json'); }
  if (!p || typeof p !== 'object' || Array.isArray(p)) return fail('invalid_payload_type');
  if (!sameKey_(typeof p.key === 'string' ? p.key.trim() : '', expectedKey)) return fail('unauthorized');

  if (Object.keys(p).some(function(k) { return SNAPSHOT_CONFIG.REQUEST_KEYS.indexOf(k) === -1; })) return fail('unknown_field');
  if (typeof p.content !== 'string' || !p.content.trim()) return fail('empty_content'); // a failed export must not wipe the last good one
  if (p.content.length > SNAPSHOT_CONFIG.MAX_CHARS) return fail('content_too_long');
  const capturedMs = p.captured_at === undefined ? now.getTime() : parseCapturedAt_(p.captured_at);
  if (capturedMs === null || capturedMs > now.getTime() + 5 * 60000) return fail('invalid_captured_at');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(SNAPSHOT_CONFIG.LOCK_TIMEOUT_MS)) return fail('lock_timeout');
  try {
    // A slow retry of an old export never replaces a newer one
    if (capturedMs < Number(props.getProperty('LAST_CAPTURED_AT') || 0)) return fail('stale_snapshot');
    const id = props.getProperty('SNAPSHOT_FILE_ID');
    const file = id ? openSnapshot_(id) : null;
    if (id && !file) return fail('snapshot_file_unavailable');
    if (file && !file.isTrashed()) {
      file.setContent(p.content);
    } else {
      props.setProperty('SNAPSHOT_FILE_ID', DriveApp.createFile(SNAPSHOT_CONFIG.FILE_NAME, p.content, MimeType.PLAIN_TEXT).getId());
    }
    props.setProperty('LAST_CAPTURED_AT', String(capturedMs));
    return { ok: true, file: SNAPSHOT_CONFIG.FILE_NAME, chars: p.content.length, updated_at: now.toISOString() };
  } finally {
    lock.releaseLock();
  }
}

/** null when Drive can't open it. The caller then stops: guessing "deleted" on a short Drive outage would leave two files. */
function openSnapshot_(id) {
  try { return DriveApp.getFileById(id); } catch (_e) { return null; }
}

/** Run by hand in the editor if the file was deleted for good: the next POST makes a new one. */
function forgetSnapshotFile() {
  PropertiesService.getScriptProperties().deleteProperty('SNAPSHOT_FILE_ID');
}

function parseCapturedAt_(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v.trim())) return null;
  const ms = Date.parse(v.trim());
  return isNaN(ms) ? null : ms;
}

function sameKey_(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return a.length > 0 && diff === 0;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
