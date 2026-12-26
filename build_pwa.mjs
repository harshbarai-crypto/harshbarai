import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GAS_RPC_URL =
  'https://script.google.com/macros/s/AKfycbzr7GMhg3r1L0BXaCjCSb84WyldkdA3keQ2g5UWjInkUNuMacJnY_vZrsazIlBZwzS7/exec';

const indexPath = path.join(__dirname, 'gas', 'Index.html');
const stylesPath = path.join(__dirname, 'gas', 'Styles.html');
const appScriptPath = path.join(__dirname, 'gas', 'AppScript.html');
const outIndexPath = path.join(__dirname, 'index.html');
const manifestPath = path.join(__dirname, 'manifest.json');
const iconPath = path.join(__dirname, 'apple-touch-icon.png');
const swPath = path.join(__dirname, 'sw.js');

const indexSrc = fs.readFileSync(indexPath, 'utf8');
const stylesSrc = fs.readFileSync(stylesPath, 'utf8');
const appScriptSrc = fs.readFileSync(appScriptPath, 'utf8');

const BOOTSTRAP_EXPR_RE =
  /window\.__BOOTSTRAP_STATE__\s*=\s*<\?!=\s*\(typeof bootstrapStateJson !== 'undefined' && bootstrapStateJson\) \? bootstrapStateJson : 'null'\s*\?>;/;
const STYLES_INCLUDE_RE = /<\?!=\s*include\(['"]Styles['"]\);\s*\?>/;
const APPSCRIPT_INCLUDE_RE = /<\?!=\s*include\(['"]AppScript['"]\);\s*\?>/;
const VIEWPORT_META_RE = /<meta\s+name="viewport"\s+content="([^"]*)"\s*\/?>/i;
const HEAD_CLOSE_RE = /<\/head>/i;
const BODY_OPEN_RE = /<body>/i;

if (!BOOTSTRAP_EXPR_RE.test(indexSrc)) {
  throw new Error('Could not find window.__BOOTSTRAP_STATE__ template marker in gas/Index.html');
}
if (!STYLES_INCLUDE_RE.test(indexSrc)) {
  throw new Error('Could not find Styles include marker in gas/Index.html');
}
if (!APPSCRIPT_INCLUDE_RE.test(indexSrc)) {
  throw new Error('Could not find AppScript include marker in gas/Index.html');
}
if (!VIEWPORT_META_RE.test(indexSrc)) {
  throw new Error('Could not find viewport meta tag in gas/Index.html');
}
if (!HEAD_CLOSE_RE.test(indexSrc) || !BODY_OPEN_RE.test(indexSrc)) {
  throw new Error('Could not find </head> or <body> in gas/Index.html');
}

const pwaHeadTags = [
  '  <meta name="robots" content="noindex, nofollow" />',
  '  <meta name="apple-mobile-web-app-capable" content="yes" />',
  '  <meta name="apple-mobile-web-app-title" content="AFM WC 27" />',
  '  <meta name="apple-mobile-web-app-status-bar-style" content="default" />',
  '  <link rel="manifest" href="manifest.json" />',
  '  <link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png" />',
  '  <link rel="preconnect" href="https://script.google.com" crossorigin />',
  '  <link rel="preconnect" href="https://script.googleusercontent.com" crossorigin />'
].join('\n');

const pwaStatusBarCss = [
  '  <style>',
  '    /* v12.6.6: one solid top bar. The header itself covers the status-bar area, so there is no gap or grey stripe. */',
  '    body {',
  '      padding-top: 0 !important;',
  '    }',
  '    body .ios-header,',
  '    body .ios-header.hdr-scrolled,',
  '    body .ios-header.hdr-backlog,',
  '    body .ios-header.hdr-nrr {',
  '      position: relative !important;',
  '      top: 0 !important;',
  '      padding-top: max(12px, env(safe-area-inset-top, 0px));',
  '      background: #eaf0f8 !important;',
  '      border-bottom: 0 !important;',
  '      box-shadow: none !important;',
  '      -webkit-backdrop-filter: none !important;',
  '      backdrop-filter: none !important;',
  '    }',
  '    body .ios-header::after {',
  "      content: '';",
  '      position: absolute;',
  '      left: 0;',
  '      right: 0;',
  '      top: 100%;',
  '      height: 14px;',
  '      background: linear-gradient(180deg, #eaf0f8 0%, rgba(234, 240, 248, 0) 100%);',
  '      pointer-events: none;',
  '    }',
  '    body.dark-mode .ios-header,',
  '    body.dark-mode .ios-header.hdr-scrolled,',
  '    body.dark-mode .ios-header.hdr-backlog,',
  '    body.dark-mode .ios-header.hdr-nrr {',
  '      background: #05070b !important;',
  '    }',
  '    body.dark-mode .ios-header::after {',
  '      background: linear-gradient(180deg, #05070b 0%, rgba(5, 7, 11, 0) 100%);',
  '    }',
  '    .ios-header .h-12 {',
  '      height: 2.5rem !important;',
  '    }',
  '    /* iOS 26/27 PWA top-blur kill switch: fixed solid opaque bar at top:0 (w>=80%, h>=12px), same colour as the header */',
  '    .ios-status-bar {',
  '      position: fixed;',
  '      top: 0;',
  '      left: 0;',
  '      width: 100%;',
  '      height: max(12px, env(safe-area-inset-top, 0px));',
  '      background-color: #eaf0f8;',
  '      z-index: 9999;',
  '      pointer-events: none;',
  '    }',
  '    html.dark-mode .ios-status-bar,',
  '    body.dark-mode .ios-status-bar {',
  '      background-color: #05070b;',
  '    }',
  '  </style>'
].join('\n');

const gasRpcShim = `<script>
    window.__WC27_PWA__ = true; // the installed app: a page reload is safe here
    (function () {
      var API_KEY_STORAGE = 'afm_wc27_api_key_v1';
      try {
        var params = new URLSearchParams(window.location.search || '');
        if (params.has('k')) {
          var kVal = String(params.get('k') || '').trim();
          if (kVal) {
            try { localStorage.setItem(API_KEY_STORAGE, kVal); } catch (e) {}
          }
          params.delete('k');
          var rest = params.toString();
          var cleanUrl = window.location.pathname + (rest ? '?' + rest : '') + (window.location.hash || '');
          if (window.history && typeof window.history.replaceState === 'function') {
            window.history.replaceState(null, '', cleanUrl);
          }
        }
      } catch (e) {}

      var GAS_RPC_URL = ${JSON.stringify(GAS_RPC_URL)};
      var ALLOWED_RPC = {
        getAppState: true,
        saveEndOfDay: true,
        saveUiModes: true,
        saveExperiment: true,
        clearExperiment: true,
        setDayMode: true
      };
      var WRITE_RPC = {
        saveEndOfDay: true,
        saveUiModes: true,
        saveExperiment: true,
        clearExperiment: true,
        setDayMode: true
      };
      var pinPrompted = false;

      function createRunner(state) {
        return new Proxy({}, {
          get: function (_target, prop) {
            if (prop === 'then' || typeof prop === 'symbol') return undefined;
            if (prop === 'withSuccessHandler') {
              return function (cb) {
                return createRunner({
                  onSuccess: typeof cb === 'function' ? cb : null,
                  onFailure: state.onFailure,
                  userObject: state.userObject
                });
              };
            }
            if (prop === 'withFailureHandler') {
              return function (cb) {
                return createRunner({
                  onSuccess: state.onSuccess,
                  onFailure: typeof cb === 'function' ? cb : null,
                  userObject: state.userObject
                });
              };
            }
            if (prop === 'withUserObject') {
              return function (u) {
                return createRunner({
                  onSuccess: state.onSuccess,
                  onFailure: state.onFailure,
                  userObject: u
                });
              };
            }
            return function () {
              var args = Array.prototype.slice.call(arguments);
              if (!Object.prototype.hasOwnProperty.call(ALLOWED_RPC, prop)) {
                var badErr = new Error('Forbidden RPC method: ' + String(prop));
                if (state.onFailure) state.onFailure(badErr, state.userObject);
                return;
              }
              var controller = typeof AbortController === 'function' ? new AbortController() : null;
              var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 25000) : null;
              fetch(GAS_RPC_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ fn: prop, args: args }),
                redirect: 'follow',
                signal: controller ? controller.signal : undefined
              })
                .then(function (res) {
                  if (!res.ok) throw new Error('HTTP ' + res.status);
                  return res.text();
                })
                .then(function (txt) {
                  var parsed;
                  try {
                    parsed = JSON.parse(txt);
                  } catch (e) {
                    throw new Error('Invalid JSON response from GAS');
                  }
                  if (!parsed || parsed.ok !== true) {
                    throw new Error((parsed && parsed.error) ? String(parsed.error) : 'RPC error');
                  }
                  if (state.onSuccess) {
                    var okCb = state.onSuccess;
                    var okData = parsed.data;
                    var okUser = state.userObject;
                    setTimeout(function () { okCb(okData, okUser); }, 0);
                  }
                })
                .catch(function (err) {
                  var outErr = err instanceof Error ? err : new Error(String(err));
                  // Google answers a timeout, quota or outage with a 5xx / 429 or an HTML page: not a refusal, so the save stays queued
                  if (err instanceof TypeError || (err && err.name === 'AbortError') || /^HTTP (5\\d\\d|429)$|^Invalid JSON response/.test(outErr.message)) {
                    outErr.isNetwork = true;
                  }
                  if (state.onFailure) state.onFailure(outErr, state.userObject);
                  if (
                    Object.prototype.hasOwnProperty.call(WRITE_RPC, prop) &&
                    /Read-only mode:\s*owner PIN required/i.test(outErr.message) &&
                    !pinPrompted
                  ) {
                    pinPrompted = true;
                    setTimeout(function () {
                      try {
                        var entered = window.prompt('Read-only mode. Enter owner PIN to enable saving:');
                        if (entered && String(entered).trim()) {
                          try {
                            localStorage.setItem(API_KEY_STORAGE, String(entered).trim());
                          } catch (e) {}
                          if (typeof updateHealthUI === 'function') updateHealthUI();
                          if (typeof showToast === 'function') showToast('Owner PIN saved — tap Save again');
                        }
                      } finally {
                        pinPrompted = false;
                      }
                    }, 0);
                  }
                })
                .finally(function () {
                  if (timeoutId) clearTimeout(timeoutId);
                });
            };
          }
        });
      }
      window.google = window.google || {};
      window.google.script = window.google.script || {};
      window.google.script.run = createRunner({ onSuccess: null, onFailure: null, userObject: undefined });
    })();
  </script>`;

const swRegScript = `<script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  </script>`;

let html = indexSrc;

// Ensure viewport-fit=cover is enabled for iOS standalone safe-area handling
html = html.replace(VIEWPORT_META_RE, (_m, content) => {
  const next = /viewport-fit\s*=/i.test(content) ? content : `${content}, viewport-fit=cover`;
  return `<meta name="viewport" content="${next}" />`;
});

// Insert PWA meta/link tags before Styles include
html = html.replace(
  STYLES_INCLUDE_RE,
  () => `${pwaHeadTags}\n${stylesSrc.trimEnd()}\n${pwaStatusBarCss}`
);

// Replace GAS template bootstrap state with null
html = html.replace(BOOTSTRAP_EXPR_RE, () => 'window.__BOOTSTRAP_STATE__ = null;');

// Inject fixed 12px solid iOS status-bar anti-blur overlay at top of <body>
html = html.replace(BODY_OPEN_RE, () => '<body>\n  <div class="ios-status-bar" aria-hidden="true"></div>');

// Inject google.script.run Proxy shim BEFORE AppScript and register sw.js after AppScript
html = html.replace(
  APPSCRIPT_INCLUDE_RE,
  () => `${gasRpcShim}\n  ${appScriptSrc.trimEnd()}\n  ${swRegScript}`
);

if (/<\?/.test(html)) {
  throw new Error('Unresolved GAS template tags remain in compiled index.html');
}

fs.writeFileSync(outIndexPath, html, 'utf8');

// Auto-bump sw.js CACHE_NAME based on compiled PWA asset contents
const hash = crypto.createHash('sha256');
hash.update(html);
if (fs.existsSync(manifestPath)) hash.update(fs.readFileSync(manifestPath));
if (fs.existsSync(iconPath)) hash.update(fs.readFileSync(iconPath));
const cacheVersion = `afm-wc27-v12.6-${hash.digest('hex').slice(0, 10)}`;

const swSrc = fs.readFileSync(swPath, 'utf8');
// v12.8.12 guard: page loads must stay network-first (an old index.html must never run against a new backend)
if (!/req\.mode === 'navigate'\)\s*\{[\s\S]*?fetch\(req, \{ cache: 'no-store' \}\)/.test(swSrc)) {
  throw new Error('sw.js: navigate requests must be network-first (fetch(req, { cache: \'no-store\' }) inside the navigate branch)');
}
const CACHE_NAME_RE = /const CACHE_NAME\s*=\s*['"][^'"]+['"]\s*;/;
if (!CACHE_NAME_RE.test(swSrc)) {
  throw new Error('Could not find CACHE_NAME in sw.js');
}
const nextSwSrc = swSrc.replace(CACHE_NAME_RE, () => `const CACHE_NAME = '${cacheVersion}';`);
if (nextSwSrc !== swSrc) {
  fs.writeFileSync(swPath, nextSwSrc, 'utf8');
}

console.log(`Built index.html (${html.length} bytes) and updated sw.js CACHE_NAME=${cacheVersion}`);
