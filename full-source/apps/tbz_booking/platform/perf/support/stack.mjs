// Starts the stack measured by the speed and real-time suites: a freshly seeded API on its own database and port,
// plus a production-style web export (gzip, cache headers) built against that API.
// Ports and database are separate from the E2E suite (8797/8798, tbz_e2e) so both can run at once.
//   PERF_API_PORT (8810) · PERF_WEB_PORT (8811) · PERF_DATABASE (tbz_perf)
//   PERF_SKIP_BUILD=1 reuses app/dist-perf when it exists. PERF_WEB_DIR (dist-perf) names the build folder, so a
//   suite on other ports (the Real Hall harness: 8830/8831, tbz_realhall) does not overwrite the speed suite's build.
// CLI: node perf/support/stack.mjs [api|web]  (used as Playwright webServer commands)
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { waitForHttp } from '../../e2e/support/db.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const perfConfig = {
  apiPort: Number(process.env.PERF_API_PORT ?? 8810),
  webPort: Number(process.env.PERF_WEB_PORT ?? 8811),
  database: process.env.PERF_DATABASE ?? 'tbz_perf',
};

const run = (cmd, args, opts) => new Promise((resolve, reject) => {
  const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited with ${code}`))));
});

/** Builds app/dist-perf pointed at the perf API (skipped with PERF_SKIP_BUILD=1 when a build exists). */
export async function buildWeb(apiPort = perfConfig.apiPort) {
  const name = process.env.PERF_WEB_DIR ?? 'dist-perf';
  const out = `${root}app/${name}`;
  if (process.env.PERF_SKIP_BUILD === '1' && existsSync(`${out}/index.html`)) return out;
  // scripts/export-web.mjs = expo export + the boot shell in index.html (G-03), as every web build ships.
  await run(process.execPath, ['scripts/export-web.mjs', '--output-dir', name], {
    cwd: `${root}app`, env: { ...process.env, EXPO_PUBLIC_API_URL: `http://127.0.0.1:${apiPort}`, EXPO_OFFLINE: '1', CI: '1' },
  });
  return out;
}

const spawnApi = ({ apiPort, database }) =>
  spawn(process.execPath, [`${root}e2e/support/start-api.mjs`, String(apiPort), database], { stdio: ['ignore', 'ignore', 'inherit'], env: process.env });
const spawnWeb = (dir, { webPort }) =>
  spawn(process.execPath, [`${root}perf/support/serve-static.mjs`, dir, String(webPort)], { stdio: ['ignore', 'inherit', 'inherit'] });

/** Starts API + web server; returns { api, web, stop }. */
export async function startStack(cfg = perfConfig, { web = true } = {}) {
  const children = [spawnApi(cfg)];
  const api = `http://127.0.0.1:${cfg.apiPort}`;
  let webUrl;
  if (web) {
    children.push(spawnWeb(await buildWeb(cfg.apiPort), cfg));
    webUrl = `http://127.0.0.1:${cfg.webPort}`;
    await waitForHttp(`${webUrl}/`, 60_000);
  }
  await waitForHttp(`${api}/health`, 180_000);
  return { api, web: webUrl, stop: () => children.forEach((c) => c.kill('SIGTERM')) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const what = process.argv[2];
  const child = what === 'web' ? spawnWeb(await buildWeb(perfConfig.apiPort), perfConfig) : spawnApi(perfConfig);
  child.on('exit', (code) => process.exit(code ?? 0));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill('SIGTERM'));
}
