// Joins the compiled src/server/*.ts (global scripts, no modules) into gas/Code.gs, the one file Apps Script runs.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(root, 'build/server');
const isLive = (f) => f.endsWith('.js') && fs.existsSync(path.join(root, 'src/server', f.replace(/\.js$/, '.ts'))); // skip stale output
const files = fs.readdirSync(outDir).filter(isLive).sort();
const header = '// GENERATED from src/server/*.ts by `npm run build`. Do not edit here: edit the .ts files.\n';
const body = files.map((f) => `// ---- ${f.replace(/\.js$/, '.ts')} ----\n` + fs.readFileSync(path.join(outDir, f), 'utf8').trim() + '\n').join('\n');
fs.writeFileSync(path.join(root, 'gas/Code.gs'), header + body);
fs.rmSync(path.join(root, 'gas/LifeDataFeed.gs'), { force: true });
console.log(`gas/Code.gs <- ${files.length} files`);
