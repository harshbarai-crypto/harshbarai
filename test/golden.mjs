// Golden test: runs every scenario against the server code and compares canonical outputs.
//   node test/golden.mjs                 -> compare gas/*.gs with test/golden.json hashes
//   node test/golden.mjs --ref <git-ref> -> compare gas/*.gs with that commit's server code, print first diffs
//   node test/golden.mjs --write [--ref <git-ref>] -> rewrite test/golden.json from gas/*.gs (or from that commit)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { SCENARIOS } from './scenarios.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SERVER_FILES = ['gas/Code.gs', 'gas/LifeDataFeed.gs'];

// Apps Script lets any web visitor call a global function whose name doesn't end in "_" (google.script.run).
const PAGE_CALLABLE = 'doGet doPost getAppState include onEdit runLiveAudits saveEndOfDay saveUiModes setDayMode';
function pageCallable(sources) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js'), ctx);
  const before = new Set(Object.getOwnPropertyNames(ctx));
  sources.forEach((src) => { if (src) vm.runInContext(src, ctx); });
  const added = Object.getOwnPropertyNames(ctx).filter((n) => !before.has(n) && typeof ctx[n] === 'function' && !n.endsWith('_'));
  return added.sort().join(' ');
}

function serverSource(ref) {
  if (!ref) return SERVER_FILES.filter((f) => fs.existsSync(path.join(root, f))).map(read);
  return SERVER_FILES.map((f) => {
    try { return execFileSync('git', ['show', `${ref}:${f}`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }); } catch { return ''; }
  });
}

const HARNESS = `
function __snap(v) {
  if (v instanceof Date) return { $date: isNaN(v.getTime()) ? 'Invalid' : v.toISOString() };
  if (Array.isArray(v)) return v.map(__snap);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) { if (v[k] !== undefined && typeof v[k] !== 'function') o[k] = __snap(v[k]); } return o; }
  if (typeof v === 'number' && !isFinite(v)) return null;
  return v;
}
function __world() {
  const books = {};
  for (const id of Object.keys(__books)) books[id] = __books[id].sheets.map((s) => ({ name: s.name, hidden: s.hidden, values: __snap(s.values) }));
  const cache = {};
  for (const k of Object.keys(__cache)) { if (k.endsWith('AFM_APPSTATE_GEN')) continue; /* a random stamp */ try { cache[k] = JSON.parse(__cache[k]); } catch (e) { cache[k] = __cache[k]; } }
  const props = {};
  for (const k of Object.keys(__props)) { try { props[k] = JSON.parse(__props[k]); } catch (e) { props[k] = __props[k]; } }
  return { books, props, cache, triggers: __triggers.slice(), files: __files.slice() };
}
`;

function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) o[k] = canon(v[k]); return o; }
  return v;
}

function istMs(s) { return Date.parse(s + ':00+05:30'); }

export function runScenario(sc, sources) {
  const ctx = vm.createContext({});
  vm.runInContext(read('test/fake-gas.js') + '\n' + read('test/fixtures.js') + '\n' + HARNESS, ctx, { filename: 'harness.js' });
  ctx.__NOW = istMs(sc.now);
  vm.runInContext(`__buildWorld(${JSON.stringify(sc.world)})`, ctx);
  vm.runInContext(`Object.assign(__props, ${JSON.stringify(sc.props || {})}); __triggers = ${JSON.stringify(sc.triggers || [])}; __activeEmail = ${JSON.stringify(sc.activeEmail || '')};`, ctx);
  sources.forEach((src, i) => { if (src) vm.runInContext(src, ctx, { filename: process.env.GOLDEN_ABS ? path.join(root, SERVER_FILES[i]) : SERVER_FILES[i] }); });
  const out = [];
  for (const step of sc.steps) {
    const [when, code] = Array.isArray(step) ? step : [null, step];
    if (when) ctx.__NOW = istMs(when);
    const res = vm.runInContext(`(function(){ try { __prev = (${code}); return JSON.stringify({ ok: __snap(__prev) }); } catch (e) { return JSON.stringify({ error: String(e && e.message || e) }); } })()`, ctx);
    out.push({ step: code, res: JSON.parse(res) });
  }
  out.push({ step: 'world', res: JSON.parse(vm.runInContext('JSON.stringify(__world())', ctx)) });
  return canon(out);
}

const hash = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

function firstDiff(a, b, p = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    for (const k of keys) { const d = firstDiff(a[k], b[k], p + '.' + k); if (d) return d; }
  }
  return `${p}: expected ${JSON.stringify(a)?.slice(0, 300)} got ${JSON.stringify(b)?.slice(0, 300)}`;
}

const args = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
  const list = SCENARIOS.filter((s) => !only || s.name.includes(only));
  const cur = serverSource(null);
  const goldenPath = path.join(root, 'test/golden.json');
  const refSrc = args.includes('--ref') ? serverSource(args[args.indexOf('--ref') + 1]) : null;
  if (args.includes('--write')) {
    const g = {};
    for (const sc of list) g[sc.name] = hash(runScenario(sc, refSrc ?? cur));
    fs.writeFileSync(goldenPath, JSON.stringify(g, null, 2) + '\n');
    console.log(`wrote ${Object.keys(g).length} hashes`);
  } else if (refSrc) {
    let bad = 0;
    for (const sc of list) {
      const a = runScenario(sc, refSrc), b = runScenario(sc, cur);
      const d = firstDiff(a, b);
      if (d) { bad++; console.log(`✗ ${sc.name}\n   ${d}`); } else console.log(`✓ ${sc.name}`);
    }
    process.exit(bad ? 1 : 0);
  } else {
    const g = JSON.parse(fs.readFileSync(goldenPath, 'utf8'));
    let bad = 0;
    for (const sc of list) { const h = hash(runScenario(sc, cur)); if (h !== g[sc.name]) { bad++; console.log(`✗ ${sc.name}`); } }
    console.log(bad ? `${bad} of ${list.length} scenarios changed` : `all ${list.length} scenarios match`);
    const callable = pageCallable(cur), leak = callable !== PAGE_CALLABLE;
    console.log(leak ? `✗ page-callable functions changed:\n   ${callable}` : `page-callable functions: the expected ${PAGE_CALLABLE.split(' ').length}`);
    process.exit(bad || leak ? 1 : 0);
  }
}
