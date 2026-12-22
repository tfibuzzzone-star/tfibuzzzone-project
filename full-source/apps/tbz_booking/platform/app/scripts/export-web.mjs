#!/usr/bin/env node
// Web export with the boot shell (G-03 B-013/B-014). Use this instead of a bare `expo export --platform web`.
//
//   cd platform/app && node scripts/export-web.mjs --output-dir dist [other expo export flags, e.g. --clear]
//
// 1. Runs `expo export --platform web` with the given flags.
// 2. Post-processes <output-dir>/index.html:
//    - inlines src/web/seatmap-dom.js + src/web/boot.js, which draw the home, film and show pages from the first
//      API answer before the app bundle has loaded;
//    - fills in the API address (EXPO_PUBLIC_API_URL, as the bundle uses it; WordPress overrides it at runtime with
//      window.TBZ_CONFIG.apiUrl) and the base path (TBZ_WEB_BASE_URL, e.g. /tbz-app);
//    - turns the bundle <script src defer> tags into <script data-src>, loaded by window.__tbzLoad once the page's
//      data has arrived (boot.js), so the bundle does not compete with it for bandwidth on a slow phone;
//    - adds <link rel="preconnect"> to an API on another origin.
// The step is idempotent and fails loudly if the export does not look as expected.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('../', import.meta.url));

/** Builds the inline boot script for an export. */
export function bootScript({ api, base }) {
  const strip = (src) => src.split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.trim()).filter(Boolean).join('\n');
  const seatMap = readFileSync(join(appDir, 'src/web/seatmap-dom.js'), 'utf8').replace(/^export /gm, '');
  let boot = readFileSync(join(appDir, 'src/web/boot.js'), 'utf8');
  const marker = /^var BUILD = \{[^\n]*\};$/m;
  if (!marker.test(boot)) throw new Error('src/web/boot.js has no "var BUILD = {…};" line');
  boot = boot.replace(marker, `var BUILD = ${JSON.stringify({ api, base })};`);
  const js = `(function(){\n${strip(seatMap)}\n${strip(boot)}\n})();`;
  if (/<\/script/i.test(js)) throw new Error('boot script contains </script');
  return js;
}

// Bundle loader. Downloads the bundles at once (preload), then runs them in order. When the boot shell is on screen
// it may ask to wait (window.__tbzWhenIdle): running the 1.3 MB bundle blocks the main thread for a few hundred ms on
// a slow phone, so it starts in a pause between the customer's taps rather than in the middle of them (B-015).
const LOADER = '(function(){var l=false;window.__tbzLoad=function(){if(l)return;l=true;if(window.__tbzRecovery)window.__tbzRecovery.begin();var d=document,s=d.querySelectorAll("script[data-src]"),u=[],n=0,i;' +
  'for(i=0;i<s.length;i++)u.push(s[i].getAttribute("data-src"));' +
  'var run=function(){for(var j=0;j<u.length;j++){var e=d.createElement("script");e.src=u[j];e.async=false;d.body.appendChild(e);}};' +
  'var ready=function(){if(++n<u.length)return;if(window.__tbzWhenIdle)window.__tbzWhenIdle(run);else run();};' +
  'for(i=0;i<u.length;i++){var p=d.createElement("link");p.rel="preload";p.as="script";p.href=u[i];p.onload=p.onerror=ready;d.head.appendChild(p);}' +
  'if(!u.length)run();};})();';

/** Adds the boot shell to an exported index.html (in place). */
export function addBootShell(outDir, env = process.env) {
  const file = join(outDir, 'index.html');
  let html = readFileSync(file, 'utf8');
  if (html.includes('id="tbz-boot-script"')) return { scripts: 0, bytes: html.length }; // already done
  const api = (env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787').replace(/\/$/, '');
  const base = (env.TBZ_WEB_BASE_URL ?? '').replace(/\/$/, '');
  const tags = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)];
  if (!tags.length) throw new Error(`${file}: no <script src defer> tags to defer`);
  html = html.replace(/<script src="([^"]+)" defer><\/script>/g, '<script data-src="$1"></script>');
  const recovery = readFileSync(join(appDir, 'src/web/recovery.js'), 'utf8');
  if (/<\/script/i.test(recovery)) throw new Error('recovery script contains </script');
  let head = `<script id="tbz-recovery-script">${recovery}</script>`;
  try {
    const origin = new URL(api).origin;
    head += `<link rel="preconnect" href="${origin}" crossorigin>`;
  } catch {} // relative API address: same origin, nothing to preconnect
  html = html.replace('<head>', () => `<head>${head}`);
  html = html.replace('</body>', `<script>${LOADER}</script><script id="tbz-boot-script">${bootScript({ api, base })}</script></body>`);
  writeFileSync(file, html);
  return { scripts: tags.length, bytes: html.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--output-dir');
  const outDir = resolve(appDir, i >= 0 ? args[i + 1] : 'dist');
  const r = spawnSync('npx', ['expo', 'export', '--platform', 'web', ...args], { cwd: appDir, stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
  const info = addBootShell(outDir);
  console.log(`Boot shell added to ${join(outDir, 'index.html')} (${info.scripts} deferred bundles, ${info.bytes} bytes)`);
}
