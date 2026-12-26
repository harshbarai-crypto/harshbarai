// Draft append_log route: live Logger v13.1.4 + Logger.append_log.patch + AppendLog.gs, driven through doPost.
import assert from 'node:assert/strict';
import { applyPatches, LOG_HEADERS, loggerWorld, PIN, read, suite } from '../../../test/audit/helpers.mjs';

const before = read('test/audit/fixtures/Logger.v13.1.4.gs');
assert.match(before, /VERSION: '13\.1\.4'/, 'the base must be Logger v13.1.4');
const { 'Logger.gs': patched } = applyPatches({ 'Logger.gs': before }, ['drafts/jan2027/append-log/Logger.append_log.patch']);
// flag null = the Script Property is not set at all
const world = (flag = 'on', o = {}) => loggerWorld([patched, read('drafts/jan2027/append-log/AppendLog.gs')], { ...o, props: { ...(flag === null ? {} : { FEATURE_APPEND_LOG: flag }), ...o.props } });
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
    for (const flag of [null, '', 'off', 'true', '1', 'yes']) {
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
  },
  // ----- added with the v13.1.4 rebase -----
  'flag off by default: a project without the Script Property never runs the route, even with a perfect request': () => {
    const w = loggerWorld([patched, read('drafts/jan2027/append-log/AppendLog.gs')]);
    w.run(`(SpreadsheetApp.openById = () => { throw new Error('opened'); }, 1)`);
    assert.deepEqual(w.post(entry({ event_id: 'x' })), { ok: false, error: 'unknown_field' });
    assert.equal(w.run(`__props.FEATURE_APPEND_LOG === undefined`), true);
  },
  'the key comes from the API_KEY Script Property, never from code': () => {
    const w = world('on', { props: { API_KEY: 'rotated-key' } });
    assert.equal(w.post(entry()).error, 'unauthorized', 'the old key stops working once the property changes');
    assert.equal(w.postRaw(JSON.stringify({ key: 'rotated-key', ...entry() })).action, 'appended');
    assert.equal(w.postRaw(JSON.stringify({ key: ' rotated-key ', ...entry({ summary: 'b' }) })).action, 'appended', 'spaces round the key are trimmed, as today');
    const noKey = world('on', { props: { API_KEY: '' } });
    assert.deepEqual(noKey.post(entry()), { ok: false, error: 'server_not_configured' });
    assert.doesNotMatch(read('drafts/jan2027/append-log/AppendLog.gs'), /getProperty\(\s*['"]API_KEY|['"]1234['"]/);
    assert.doesNotMatch(read('drafts/jan2027/append-log/Logger.append_log.patch'), /API_KEY/);
  },
  '`api_key` is refused in every form: alone, beside a good key, or as the only good credential': () => {
    const w = world();
    assert.equal(w.postRaw(JSON.stringify({ api_key: PIN, ...entry() })).error, 'unauthorized');
    assert.equal(w.postRaw(JSON.stringify({ api_key: PIN, key: 'nope', ...entry() })).error, 'unauthorized');
    assert.equal(w.post(entry({ api_key: PIN })).error, 'unknown_field');
    assert.equal(w.post(entry({ api_key: 'anything' })).error, 'unknown_field');
    assert.equal(rows(w).length, 0);
    assert.equal(w.writes(), 0);
  },
  'bad bodies answer exactly like v13.1.4, flag on or off': () => {
    for (const text of ['', '   ', 'not json', '[]', 'null', '7', JSON.stringify({ action: 'append_log' }), JSON.stringify({ key: PIN, action: 'append_log', date: D })]) {
      const want = loggerWorld([before]).postRaw(text);
      assert.deepEqual(world('on').postRaw(text), text.includes(PIN) ? { ok: false, error: 'invalid_category' } : want, text);
      assert.deepEqual(world('').postRaw(text), want, text);
    }
  },
  'zero regressions: every v13.1.4 Daily Raw route answers and writes the same, flag on or off': () => {
    const n = (start, end, stage = 'core') => ({ start, end, stage });
    const R = '2027-01-05';
    const cases = {
      lunch: [{ office_arrival_time: '11:05' }, { office_departure_time: '13:30' }, { office_arrival_time: '14:10' }, { office_departure_time: '18:20' }],
      lunchEdges: [{ office_arrival_time: '11:00' }, { office_departure_time: '15:00' }, { office_arrival_time: '16:00' }],
      library: [{ library_arrival_time: '06:25' }, { library_departure_time: '08:00' }, { library_arrival_time: '08:30' }, { office_arrival_time: '11:05' }],
      homeTurnBack: [{ home_departure_time: '05:15' }, { home_arrival_time: '05:35' }, { home_departure_time: '05:50' }],
      homeGuardOff: [{ home_departure_time: '05:15' }, { office_arrival_time: '05:25' }, { home_arrival_time: '05:40' }, { home_departure_time: '06:00' }],
      repeats: [{ home_departure_time: '05:15' }, { home_departure_time: '05:15' }, { office_arrival_time: '11:05', event_id: 'e1' }, { office_arrival_time: '11:05', event_id: 'e1' }],
      homeAfterMidnightOnly: [{ home_departure_time: '09:20' }, { home_arrival_time: '00:30' }],
      homeAfterMidnightWithOther: [{ home_arrival_time: '03:59', steps: 9000 }, { home_arrival_time: '04:00' }],
      sleepMissingThenRetry: [{ steps: 500, sleep_intervals: [], event_id: 'morning' }, { steps: 500, sleep_intervals: [n(`${R} 00:30`, `${R} 08:00`)], event_id: 'morning' }],
      sleepGood: [{ sleep_intervals: [n('2027-01-04 23:40', `${R} 03:00`), n(`${R} 03:10`, `${R} 08:10`, 'rem')] }],
      refusals: [{ mood: 5 }, { steps: '1,234' }, { api_key: PIN, steps: 3 }, { action: 'other', steps: 3 }, { date: '2027-02-30', steps: 1 }, { date: '2026-10-31', steps: 1 }, {}]
    };
    for (const [name, list] of Object.entries(cases)) {
      const ws = [loggerWorld([before]), world('on'), world(''), world('off')];
      for (const body of list) {
        const [want, ...got] = ws.map((w) => w.post({ date: R, ...body }));
        for (const g of got) assert.deepEqual(g, want, `${name}: ${JSON.stringify(body)}`);
      }
      const raw = ws[0].rows('Daily Raw');
      for (const w of ws.slice(1)) {
        assert.deepEqual(w.rows('Daily Raw'), raw, name);
        assert.deepEqual(w.rows('Daily Log'), [], `${name}: Daily Log untouched`);
      }
    }
  },
  'the v13.1.4 rules are still live in the patched build': () => {
    const w = world('on');
    assert.deepEqual(w.post({ date: D, home_arrival_time: '00:30' }), { ok: true, date: D, action: 'ignored', updated_fields: [], warning: 'home_after_midnight_not_saved' });
    assert.equal(w.post({ date: D, steps: 500, sleep_intervals: [] }).warning, 'no_overnight_sleep');
    const r = [{ office_arrival_time: '11:05' }, { office_departure_time: '13:30' }, { office_arrival_time: '14:10' }].map((b) => w.post({ date: D, ...b })).at(-1);
    assert.deepEqual(r.cleared_fields, ['office_departure_time'], 'lunch bounce guard');
    assert.equal(w.post(entry()).action, 'appended', 'and the new route works beside them');
  },
  'a Daily Log entry and a Daily Raw post on the same day never touch each other\'s tab': () => {
    const w = world('on');
    w.post({ date: D, steps: 10 });
    const raw = w.rows('Daily Raw');
    w.post(entry());
    assert.deepEqual(w.rows('Daily Raw'), raw);
    w.post({ date: D, steps: 20 });
    assert.equal(rows(w).length, 1);
    assert.deepEqual(rows(w)[0].slice(2), ['recovery', 'Easy day', 'Short walk, early night.']);
  },
  'leading = + - @ are sent to Sheets with an apostrophe in front, so they are stored as plain text, never run': () => {
    const w = world();
    w.run(`(() => { const own = __Sheet.prototype.appendRow; globalThis.__raw = [];
      __Sheet.prototype.appendRow = function (row) { __raw.push(row.map((v) => (typeof v === 'string' ? v : typeof v))); return own.call(this, row); }; return 1; })()`);
    const risky = ['=SUM(A1:A9)', '=HYPERLINK("http://x","y")', '+5', '+1 day', '-3', '-cmd', '@home', '@SUM(1)'];
    for (const text of risky) {
      assert.equal(w.post(entry({ category: text, summary: text, entry: text })).action, 'appended', text);
      const sent = w.run('__raw.at(-1)');
      assert.deepEqual(sent.slice(0, 2), ['object', 'object'], 'timestamp and date go in as dates');
      assert.deepEqual(sent.slice(2), ["'" + text.toLowerCase(), "'" + text, "'" + text], `${text}: every text cell starts with '`);
      const stored = rows(w).at(-1);
      assert.deepEqual(stored.slice(2), [text.toLowerCase(), text, text], `${text}: stored exactly as sent`);
      assert.ok(stored.every((v) => !(v && typeof v === 'object' && 'formula' in v)), `${text}: no cell became a formula`);
    }
    assert.equal(w.run(`asPlainText_('=1+1')`), "'=1+1");
    assert.equal(w.run(`asPlainText_('plain')`), "'plain", 'ordinary text gets the apostrophe too, which Sheets hides');
  },
  'Logger.gs in this folder is exactly v13.1.4 with the patch, so the file to paste is the file that was tested': () => {
    assert.equal(read('drafts/jan2027/append-log/Logger.gs'), patched);
  }
});
