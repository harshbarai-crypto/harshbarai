// Bad, empty and repeated requests, and the two ways in: the app's PIN (apiKey) and the Logger's key.
import assert from 'node:assert/strict';
import { appWorld, at, loggerWorld, PIN, read, suite } from './helpers.mjs';

const LOGGER = read('test/audit/fixtures/Logger.v13.1.2.gs');
const logger = (o) => loggerWorld([LOGGER], o);
const D = '2027-01-05';
const good = { date: D, steps: 100 };
const appPost = (w, body) => JSON.parse(w.run(`doPost(${JSON.stringify(body === undefined ? null : { postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } })})`).text);
const sheets = (w) => JSON.stringify(w.run('__books.AFM_BOOK.sheets.map((s) => s.values)'));
const save = (iso, extra) => ({ apiKey: PIN, targetISO: iso, stopLec: '2_1', stopTime: '0:30:00', revisedTill: '', notes: '', isDone: true, clientTs: at(iso + 'T09:59'), clientMutationId: 'm1', confirmBackwards: true, ...extra });

await suite('inputs and auth', {
  'Logger: `key` works; the old `api_key` name does not, alone or next to a valid key': () => {
    const w = logger();
    assert.deepEqual(w.postRaw(JSON.stringify({ api_key: PIN, ...good })), { ok: false, error: 'unauthorized' });
    assert.deepEqual(w.post({ api_key: PIN, ...good }), { ok: false, error: 'unknown_field' });
    assert.equal(w.writes(), 0);
    assert.equal(w.post(good).ok, true);
  },
  'Logger: wrong, empty, missing or non-text keys are refused before any sheet is opened': () => {
    for (const key of ['12345', '123', '', null, 1234, [PIN], { a: 1 }, true]) {
      const w = logger();
      w.run(`(SpreadsheetApp.openById = () => { throw new Error('opened'); }, 1)`);
      assert.deepEqual(w.postRaw(JSON.stringify({ ...good, key })), { ok: false, error: 'unauthorized' }, JSON.stringify(key));
    }
  },
  'Logger: no key set on the server means nobody gets in': () => {
    const w = logger({ props: { API_KEY: '' } });
    assert.equal(w.postRaw(JSON.stringify({ key: '', ...good })).error, 'server_not_configured');
  },
  'Logger: empty and broken bodies': () => {
    const w = logger();
    for (const [body, error] of [['', 'empty_body'], ['  ', 'empty_body'], ['{oops', 'invalid_json'], ['[]', 'invalid_payload_type'], ['null', 'invalid_payload_type'], ['"x"', 'invalid_payload_type']]) {
      assert.equal(w.postRaw(body).error, error, body);
    }
    assert.equal(w.post({ date: D }).error, 'no_valid_fields');
    assert.equal(w.post({ date: D, steps: '', exercise_min: null }).error, 'no_valid_fields');
  },
  'Logger: impossible dates, dates before 1 Nov and dates past tomorrow': () => {
    const w = logger();
    for (const date of ['2027-02-30', '05-01-2027', '', null, 20270105]) assert.equal(w.post({ steps: 1, date }).error, 'invalid_date', String(date));
    for (const date of ['2026-10-31', '2027-01-12']) assert.equal(w.post({ steps: 1, date }).error, 'date_out_of_range', date);
    assert.equal(w.post({ steps: 1, date: '2027-01-11' }).ok, true, 'tomorrow is allowed');
  },
  'Logger: locations are refused': () => {
    const w = logger();
    for (const k of ['lat', 'Longitude', 'GPS']) assert.equal(w.post({ ...good, [k]: 1 }).error, 'forbidden_field');
  },
  'Logger: blank rows in Daily Raw are skipped, the day is found by its date': () => {
    const w = logger();
    w.post(good);
    w.run(`(__books.LIFE.getSheetByName('Daily Raw').values.splice(1, 0, [], ['', '']), 1)`);
    assert.equal(w.post({ date: D, steps: 200 }).action, 'updated');
    assert.equal(w.rows('Daily Raw').filter((r) => r[0] === D).length, 1);
  },
  'Logger: a real 0 is kept; a blank never erases a value': () => {
    const w = logger();
    w.post({ date: D, exercise_min: 0, steps: 50 });
    w.post({ date: D, steps: '', exercise_min: null, resting_hr_bpm: 60 });
    assert.deepEqual([w.cell(D, 'exercise_min'), w.cell(D, 'steps')], ['0', '50']);
  },
  'Logger: a busy lock says so and writes nothing': () => {
    const w = logger();
    w.run('(__lockOk = false, 1)');
    assert.equal(w.post(good).error, 'lock_timeout');
    assert.equal(w.writes(), 0);
  },
  'Logger: internal errors never leak their text': () => {
    const w = logger();
    w.run(`(SpreadsheetApp.openById = () => { throw new Error('secret id 1abc'); }, 1)`);
    assert.deepEqual(w.post(good), { ok: false, error: 'internal_error' });
  },
  'App: a save with no PIN, a wrong PIN or the PIN under `api_key` is refused and changes no sheet': () => {
    const now = '2026-12-06T10:00';
    for (const creds of [{ apiKey: undefined }, { apiKey: '9999' }, { apiKey: undefined, api_key: PIN }]) {
      const w = appWorld(now), before = sheets(w), r = appPost(w, { fn: 'saveEndOfDay', args: [save('2026-12-06', creds)] });
      assert.equal(r.ok, false);
      assert.match(r.error, /Read-only mode/);
      assert.equal(sheets(w), before);
    }
  },
  'App: without the PIN the state is the friend view, with no private fields': () => {
    const s = appPost(appWorld('2026-12-06T10:00'), { fn: 'getAppState', args: [{}] }).data;
    assert.equal(s.readOnly, true);
    assert.deepEqual([s.lifeData, s.life, s.commuteAnalysis, s.todayNotes], [null, null, null, '']);
  },
  'App: empty bodies, bad JSON and functions off the list are refused': () => {
    const w = appWorld('2026-12-06T10:00');
    for (const body of [undefined, '', '{oops', 'null', { fn: 'lockPastPlanTargets_', args: [] }, { fn: 'autoCloseDay_' }, { fn: 'constructor' }, {}]) {
      assert.deepEqual(appPost(w, body), { ok: false, error: 'Request failed.' }, JSON.stringify(body));
    }
  },
  'App: the same save sent twice (lost reply) is written once': () => {
    const w = appWorld('2026-12-06T10:00');
    assert.equal(appPost(w, { fn: 'saveEndOfDay', args: [save('2026-12-06')] }).ok, true);
    const after = sheets(w), again = appPost(w, { fn: 'saveEndOfDay', args: [save('2026-12-06')] });
    assert.equal(again.data.lastWriteMeta.deduplicated, true);
    assert.equal(sheets(w), after);
  },
  'App: tomorrow and the day before yesterday are refused; yesterday is allowed': () => {
    for (const [iso, ok] of [['2026-12-07', false], ['2026-12-06', true], ['2026-12-05', true], ['2026-12-04', false]]) {
      const w = appWorld('2026-12-06T10:00'), r = appPost(w, { fn: 'saveEndOfDay', args: [save(iso, { clientTs: at('2026-12-06T10:00') })] });
      assert.equal(r.ok, ok, iso + ' ' + (r.error ?? ''));
    }
  },
  'App: the save window rolls over at 1:00 AM, not at midnight': () => {
    const tryAt = (now) => appPost(appWorld(now), { fn: 'saveEndOfDay', args: [save('2026-12-07', { clientTs: at(now) })] }).ok;
    assert.equal(tryAt('2026-12-07T00:59'), false, 'still 6 Dec');
    assert.equal(tryAt('2026-12-07T01:00'), true);
  }
});
