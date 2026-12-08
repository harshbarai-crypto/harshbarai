// Joins the compiled src/server/*.ts (global scripts, no modules) into gas/Code.gs, the one file Apps Script runs.
// Everything runs inside one closure. Only ENTRY names become top-level functions: Apps Script lets any web visitor
// call a top-level function whose name doesn't end in "_" (google.script.run), so helpers must not be global.
import fs from 'node:fs';
import path from 'node:path';

// Page/web-app calls (no "_"), then triggers and the golden test's direct calls ("_", so not callable from the page).
const ENTRY = [
  'doGet', 'doPost', 'onEdit', 'include', 'getAppState', 'saveEndOfDay', 'saveUiModes', 'setDayMode', 'runLiveAudits',
  'autoCloseDay_', 'weeklyBackupCsv_', 'setupTriggers_', 'lockPastPlanTargets_', 'repairLockedTargets_',
  'auditInvariants_', 'auditErrorSweep_', 'extractApiKey_',
];

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(root, 'build/server');
const isLive = (f) => f.endsWith('.js') && fs.existsSync(path.join(root, 'src/server', f.replace(/\.js$/, '.ts'))); // skip stale output
const files = fs.readdirSync(outDir).filter(isLive).sort();
const compiled = (f) => fs.readFileSync(path.join(outDir, f), 'utf8').replace(/^"use strict";\n/, '').trim();
const body = files.map((f) => `// ---- ${f.replace(/\.js$/, '.ts')} ----\n${compiled(f)}\n`).join('\n');

const missing = ENTRY.filter((n) => !new RegExp(`^function ${n}\\(`, 'm').test(body));
if (missing.length) throw new Error(`entry points not declared at top level: ${missing.join(', ')}`);

const VERSION = /VERSION: '([^']+)'/.exec(fs.readFileSync(path.join(root, 'src/server/00_config.ts'), 'utf8'))?.[1];
if (!VERSION) throw new Error('CONFIG.VERSION not found in src/server/00_config.ts');
const out = [
  '"use strict";',
  `// AFM WC 27 · Code.gs · v${VERSION}`,
  '// GENERATED from src/server/*.ts by `npm run build`. Do not edit here: edit the .ts files.',
  'const APP_ = (function () {',
  body,
  `return { ${ENTRY.join(', ')} };`,
  '})();',
  '',
  '// ---- entry points: the only global functions ----',
  ...ENTRY.map((n) => `function ${n}(...a) { return APP_.${n}(...a); }`),
  '',
].join('\n');
fs.writeFileSync(path.join(root, 'gas/Code.gs'), out);
fs.rmSync(path.join(root, 'gas/LifeDataFeed.gs'), { force: true });
console.log(`gas/Code.gs <- ${files.length} files, ${ENTRY.length} entry points`);
