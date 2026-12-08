// AFM WC 27 · check-stamps.mjs · v13.0.0
// Every app script and page carries "AFM WC 27 · <file name> · v<CONFIG.VERSION>" in its first 3 lines.
// Fails when a stamp is missing or still shows an older version (widgets and build_pwa.mjs are left out on purpose).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const version = /VERSION: '([^']+)'/.exec(read('src/server/00_config.ts'))?.[1];
if (!version) throw new Error('CONFIG.VERSION not found in src/server/00_config.ts');

const files = [
  ...fs.readdirSync(path.join(root, 'src/server')).filter((f) => f.endsWith('.ts')).sort().map((f) => `src/server/${f}`),
  'gas/Code.gs', 'gas/Index.html', 'gas/Styles.html', 'gas/AppScript.html', 'sw.js', 'deploy.ps1', 'scripts/check-stamps.mjs'
];
const bad = files.filter((f) => !read(f).split('\n').slice(0, 3).some((l) => l.includes(`AFM WC 27 · ${path.basename(f)} · v${version}`)));
if (bad.length) {
  console.log(`✗ missing or old "v${version}" stamp in:\n   ${bad.join('\n   ')}`);
  process.exit(1);
}
console.log(`stamps: all ${files.length} files say v${version}`);
