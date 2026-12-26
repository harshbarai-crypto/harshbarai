// Draft Forensic Snapshot 7d web app against a small fake Drive.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { at, PIN, read, suite } from '../../../test/audit/helpers.mjs';

const CODE = read('drafts/jan2027/forensic-snapshot/Code.gs');

function world({ now = '2027-01-10T08:00', key = PIN } = {}) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js'), ctx);
  ctx.__NOW = at(now);
  vm.runInContext(`
    if (${JSON.stringify(key)}) __props.API_KEY = ${JSON.stringify(key)};
    var drive = {}, made = 0, driveDown = false;
    var MimeType = { PLAIN_TEXT: 'text/plain' };
    var DriveApp = {
      createFile(name, content) { const id = 'f' + (++made); const f = { id, name, content, trashed: false, getId: () => id, isTrashed: () => f.trashed, setContent(c) { f.content = c; } }; drive[id] = f; return f; },
      getFileById(id) { if (driveDown || !drive[id]) throw new Error('No item with the given ID'); return drive[id]; }
    };`, ctx);
  vm.runInContext(CODE, ctx);
  const run = (c) => JSON.parse(vm.runInContext(`JSON.stringify((${c}) ?? null)`, ctx));
  const postRaw = (t) => JSON.parse(run(`doPost({ postData: { contents: ${JSON.stringify(t)} } })`).text);
  return { run, postRaw, post: (b) => postRaw(JSON.stringify({ key: PIN, ...b })), files: () => run('Object.values(drive).map((f) => [f.name, f.content])'), setNow: (s) => { ctx.__NOW = at(s); } };
}

await suite('forensic snapshot draft', {
  'the first post makes latest_forensic_7d.txt, later posts overwrite that same file': () => {
    const w = world();
    assert.deepEqual(w.post({ content: 'week one' }), { ok: true, file: 'latest_forensic_7d.txt', chars: 8, updated_at: '2027-01-10T02:30:00.000Z' });
    w.setNow('2027-01-11T08:00');
    w.post({ content: 'week two' });
    assert.deepEqual(w.files(), [['latest_forensic_7d.txt', 'week two']]);
  },
  'it never opens a spreadsheet': () => {
    assert.doesNotMatch(CODE, /SpreadsheetApp|openById\(/);
    assert.doesNotMatch(read('drafts/jan2027/forensic-snapshot/manifest.example.json'), /spreadsheets/);
  },
  'needs `key`; `api_key`, a wrong or non-text key is refused and changes nothing': () => {
    const w = world();
    w.post({ content: 'good' });
    for (const creds of [{}, { api_key: PIN }, { key: 'nope' }, { key: '' }, { key: 1234 }]) assert.equal(w.postRaw(JSON.stringify({ ...creds, content: 'bad' })).error, 'unauthorized');
    assert.equal(w.post({ api_key: PIN, content: 'bad' }).error, 'unknown_field');
    assert.deepEqual(w.files(), [['latest_forensic_7d.txt', 'good']]);
  },
  'no key set on the server: nobody gets in': () => {
    assert.equal(world({ key: '' }).post({ content: 'x' }).error, 'server_not_configured');
  },
  'an empty, broken or huge post never wipes the last good file': () => {
    const w = world();
    w.post({ content: 'good' });
    for (const [body, error] of [['', 'empty_body'], ['{oops', 'invalid_json'], ['[]', 'invalid_payload_type']]) assert.equal(w.postRaw(body).error, error);
    for (const [content, error] of [['', 'empty_content'], [' \n', 'empty_content'], [undefined, 'empty_content'], [{}, 'empty_content'], ['x'.repeat(2000001), 'content_too_long']]) assert.equal(w.post({ content }).error, error);
    assert.equal(w.files()[0][1], 'good');
  },
  'an older export arriving late is refused; the same one again is fine': () => {
    const w = world();
    w.post({ content: 'new', captured_at: '2027-01-10T07:30:00+05:30' });
    assert.equal(w.post({ content: 'old', captured_at: '2027-01-09T07:30:00+05:30' }).error, 'stale_snapshot');
    assert.equal(w.post({ content: 'new', captured_at: '2027-01-10T02:00:00Z' }).ok, true);
    assert.equal(w.files()[0][1], 'new');
    for (const captured_at of ['2027-01-10 07:30', 'soon', 5, '2027-01-11T07:30:00+05:30']) assert.equal(w.post({ content: 'x', captured_at }).error, 'invalid_captured_at');
  },
  'file in the bin: a new one is made. Drive not answering: an error, no second file': () => {
    const w = world();
    w.post({ content: 'one' });
    w.run('(driveDown = true, 1)');
    assert.equal(w.post({ content: 'two' }).error, 'snapshot_file_unavailable');
    w.run('(driveDown = false, drive.f1.trashed = true, 1)');
    assert.equal(w.post({ content: 'three' }).ok, true);
    assert.deepEqual(w.files().map((f) => f[1]), ['one', 'three']);
    w.run('(delete drive.f2, forgetSnapshotFile(), 1)');
    assert.equal(w.post({ content: 'four' }).ok, true);
  },
  'a busy lock or an inner error: a short code, no details': () => {
    const w = world();
    w.run('(__lockOk = false, 1)');
    assert.equal(w.post({ content: 'x' }).error, 'lock_timeout');
    w.run(`(__lockOk = true, DriveApp.createFile = () => { throw new Error('private path'); }, 1)`);
    assert.deepEqual(w.post({ content: 'secret text' }), { ok: false, error: 'internal_error' });
    assert.doesNotMatch(JSON.stringify(w.run('__log')), /secret text|private path/);
  }
});
