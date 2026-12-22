// Builds the web export pointed at the test API, then serves it.
// Usage: node e2e/support/start-web.mjs [webPort] [apiPort]. Set E2E_SKIP_BUILD=1 to serve the last build.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const webPort = Number(process.argv[2] ?? process.env.E2E_WEB_PORT ?? 8798);
const apiPort = Number(process.argv[3] ?? process.env.E2E_API_PORT ?? 8797);
const appDir = fileURLToPath(new URL('../../app/', import.meta.url));
const out = 'dist-e2e';

const run = (cmd, args, env) => new Promise((resolve, reject) => {
  const child = spawn(cmd, args, { cwd: appDir, env: { ...process.env, ...env }, stdio: 'inherit' });
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited with ${code}`))));
});

if (process.env.E2E_SKIP_BUILD !== '1' || !existsSync(`${appDir}/${out}/index.html`)) {
  // scripts/export-web.mjs = expo export + the boot shell in index.html (G-03).
  await run(process.execPath, ['scripts/export-web.mjs', '--output-dir', out], {
    EXPO_PUBLIC_API_URL: `http://127.0.0.1:${apiPort}`,
    EXPO_OFFLINE: '1',
    CI: '1',
  });
}
const server = spawn(process.execPath, ['scripts/serve.mjs', out, String(webPort)], { cwd: appDir, stdio: 'inherit' });
server.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill('SIGTERM'));
