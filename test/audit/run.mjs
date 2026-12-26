// Every January 2027 audit and draft test, in parallel. node test/audit/run.mjs  (needs npm ci first)
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const files = [
  'test/audit/locks.test.mjs', 'test/audit/timetable.test.mjs', 'test/audit/logger.test.mjs', 'test/audit/inputs-auth.test.mjs', 'test/audit/client.test.mjs',
  'drafts/jan2027/append-log/append-log.test.mjs', 'drafts/jan2027/direct-commute/direct-commute.test.mjs',
  'drafts/jan2027/forensic-snapshot/forensic-snapshot.test.mjs', 'drafts/jan2027/fixes/fixes.test.mjs'
];
const results = await Promise.all(files.map((f) => new Promise((done) => {
  const p = spawn(process.execPath, [path.join(root, f)], { cwd: root });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => { done({ f, code, out }); });
})));
let pass = 0, total = 0, bad = false;
for (const { f, code, out } of results) {
  const m = /RESULT .*: (\d+)\/(\d+) pass/.exec(out);
  if (code !== 0 || !m) { bad = true; console.log(`\n--- ${f}\n${out}`); }
  if (m) { pass += Number(m[1]); total += Number(m[2]); }
  console.log(`${code === 0 && m ? 'ok  ' : 'FAIL'} ${f} ${m ? `${m[1]}/${m[2]}` : '(no result)'}`);
}
console.log(`\n${pass} of ${total} audit and draft tests pass`);
process.exit(bad ? 1 : 0);
