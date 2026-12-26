// Draft append_log route: Logger v13.1.2 + Logger.append_log.patch + AppendLog.gs, driven through doPost.
import assert from 'node:assert/strict';
import { applyPatches, LOG_HEADERS, loggerWorld, PIN, read, suite } from '../../../test/audit/helpers.mjs';

const before = read('test/audit/fixtures/Logger.v13.1.2.gs');
const { 'Logger.gs': patched } = applyPatches({ 'Logger.gs': before }, ['drafts/jan2027/append-log/Logger.append_log.patch']);
const world = (flag = 'on', o = {}) => loggerWorld([patched, read('drafts/jan2027/append-log/AppendLog.gs')], { ...o, props: { FEATURE_APPEND_LOG: flag, ...o.props } });
const D = '2027-01-10';
const entry = (over) => ({ action: 'append_log', date: D, category: 'recovery', summary: 'Easy day', entry: 'Short walk, early night.', ...over });
const rows = (w) => w.rows('Daily Log');

await suite('append_log draft', {
  'adds one row in the sheet\'s column order: server time, date, category, summary, entry': () => {
    const w = world();
    assert.deepEqual(w.post(entry()), { ok: true, date: D, action: 'appended' });
    assert.deepEqual(rows(w), [['2027-01-10T15:30:00.000Z', '2027-01-09T18:30:00.000Z', 'recovery', 'Easy day', 'Short walk, early night.']]);
    assert.deepEqual(w.run(`__books.LIFE.getSheetByName('Daily Log').formats`), { '2:1': 'yyyy-mm-dd h:mm', '2:2': 'yyyy-mm-dd' });
    assert.equal(rows(w).length, 1);
    assert.deepEqual(w.rows('Daily Raw'), [], 'Daily Raw is not touched');
  },
  'flag off (missing, "off", "true"): same answer as today\'s Logger, nothing opened or written': () => {
    for (const flag of ['', 'off', 'true']) {
      const w = world(flag), old = loggerWorld([before]);
      assert.deepEqual(w.post(entry()), old.post(entry()));
      assert.deepEqual(w.post(entry()), { ok: false, error: 'unknown_field' });
      assert.equal(w.writes(), 0);
    }
  },
  'normal Logger posts are the same with the flag on or off': () => {
    const body = { date: D, office_arrival_time: '11:05', steps: 10, event_id: 'e' };
    const a = world('on'), b = world(''), c = loggerWorld([before]);
    assert.deepEqual(a.post(body), c.post(body));
    assert.deepEqual(b.post(body), { ok: true, date: D, action: 'inserted', updated_fields: ['steps', 'office_arrival_time'].sort((x, y) => (x === 'office_arrival_time' ? -1 : 1)) });
    assert.deepEqual(a.rows('Daily Raw'), c.rows('Daily Raw'));
  },
  'needs `key`; `api_key` or a wrong key is refused before any sheet is opened': () => {
    const w = world();
    w.run(`(SpreadsheetApp.openById = () => { throw new Error('opened'); }, 1)`);
    for (const creds of [{}, { api_key: PIN }, { key: 'nope' }, { key: 1234 }]) assert.equal(w.postRaw(JSON.stringify({ ...creds, ...entry() })).error, 'unauthorized');
    assert.equal(w.post(entry({ api_key: PIN })).error, 'unknown_field');
  },
  'append only: earlier rows are never changed, however many are added': () => {
    const w = world();
    w.post(entry({ summary: 'one' }));
    const first = rows(w)[0];
    for (const s of ['two', 'three', 'four']) w.post(entry({ summary: s }));
    assert.deepEqual(rows(w)[0], first);
    assert.deepEqual(rows(w).map((r) => r[3]), ['one', 'two', 'three', 'four']);
    assert.equal(w.run(`__log.some((l) => l[0] === 'setValue' || l[0] === 'setValues')`), false);
  },
  'a repeat is added once: by event_id, and by content when the cache is gone or no id was sent': () => {
    const w = world();
    w.post(entry({ event_id: 'a' }));
    assert.equal(w.post(entry({ event_id: 'a' })).action, 'duplicate_event');
    w.run('(__cache = {}, 1)');
    assert.equal(w.post(entry({ event_id: 'a' })).action, 'duplicate_entry');
    assert.equal(w.post(entry()).action, 'duplicate_entry');
    assert.equal(rows(w).length, 1);
    assert.equal(w.post(entry({ date: '2027-01-09' })).action, 'appended', 'the same text on another day is a new entry');
  },
  'text that looks like a formula, number or date is stored exactly as sent': () => {
    const w = world();
    for (const text of ['=IMPORTXML("http://x","//a")', '+5', '-3', '@home', '2026-12-15', "'quoted"]) {
      assert.equal(w.post(entry({ entry: text, summary: text })).ok, true, text);
      assert.deepEqual(rows(w).at(-1).slice(3), [text, text]);
    }
  },
  'line breaks and other scripts survive; category becomes lower case; ends are trimmed': () => {
    const w = world();
    w.post(entry({ category: ' Dream ', entry: 'line 1\r\nline 2 · नमस्ते ' }));
    assert.deepEqual(rows(w)[0].slice(2), ['dream', 'Easy day', 'line 1\nline 2 · नमस्ते']);
  },
  'empty, missing, non-text and too long fields are refused': () => {
    const w = world();
    for (const f of ['category', 'summary', 'entry']) {
      assert.equal(w.post(entry({ [f]: '   ' })).error, 'empty_' + f);
      assert.equal(w.post(entry({ [f]: undefined })).error, 'invalid_' + f);
      assert.equal(w.post(entry({ [f]: 5 })).error, 'invalid_' + f);
      assert.equal(w.post(entry({ [f]: 'x'.repeat(20001) })).error, f + '_too_long');
    }
    assert.equal(w.post(entry({ entry: 'x'.repeat(20000) })).ok, true);
    assert.equal(w.post(entry({ event_id: 7 })).error, 'invalid_event_id');
    assert.equal(w.post(entry({ steps: 5 })).error, 'unknown_field');
  },
  'dates: impossible, too old and past tomorrow are refused': () => {
    const w = world();
    for (const [date, error] of [['2027-02-30', 'invalid_date'], [undefined, 'invalid_date'], ['2026-10-31', 'date_out_of_range'], ['2027-01-12', 'date_out_of_range']]) assert.equal(w.post(entry({ date })).error, error);
  },
  'midnight: the row keeps the date that was sent, and the real time': () => {
    const w = world('on', { now: '2027-01-11T00:20' });
    w.post(entry());
    assert.deepEqual(rows(w)[0].slice(0, 2), ['2027-01-10T18:50:00.000Z', '2027-01-09T18:30:00.000Z']);
  },
  'moved and extra columns are found by name; missing or doubled headers stop the write': () => {
    const w = world(), head = (h) => w.run(`(__books.LIFE.getSheetByName('Daily Log').values = [${JSON.stringify(h)}], 1)`);
    head(['entry', 'mood', 'date', 'category', 'summary', 'timestamp']);
    w.post(entry());
    assert.deepEqual(rows(w)[0].slice(0, 2), ['Short walk, early night.', '']);
    for (const bad of [LOG_HEADERS.slice(1), [...LOG_HEADERS, 'entry'], []]) {
      head(bad);
      assert.equal(w.post(entry()).error, 'unexpected_headers');
    }
  },
  'no tab, or a busy lock: a clear error and no row': () => {
    const w = world();
    w.run('(__lockOk = false, 1)');
    assert.equal(w.post(entry()).error, 'lock_timeout');
    w.run(`(__lockOk = true, __books.LIFE.sheets.pop(), 1)`);
    assert.equal(w.post(entry()).error, 'missing_target_sheet');
  }
});
