// Starts a freshly seeded API for a test suite. Usage: node e2e/support/start-api.mjs [port] [database]
// Defaults: port E2E_API_PORT or 8797, database tbz_e2e. Stops cleanly on SIGINT/SIGTERM.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureDatabase } from './db.mjs';

const port = Number(process.argv[2] ?? process.env.E2E_API_PORT ?? 8797);
const database = process.argv[3] ?? process.env.E2E_DATABASE ?? 'tbz_e2e';
const apiDir = fileURLToPath(new URL('../../api/', import.meta.url));

const url = await ensureDatabase(database);
const env = { ...process.env, DATABASE_URL: url, PORT: String(port), HOST: '127.0.0.1' };

// Seed in a child process so the API code runs exactly as `npm run seed` runs it.
await new Promise((resolve, reject) => {
  const seed = spawn(process.execPath, ['src/seed.ts'], { cwd: apiDir, env, stdio: 'inherit' });
  seed.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`seed exited with ${code}`))));
});

const api = spawn(process.execPath, ['src/main.ts'], { cwd: apiDir, env, stdio: ['ignore', 'ignore', 'inherit'] });
console.log(`TBZ test API on http://127.0.0.1:${port} using database ${database}`);
api.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => api.kill('SIGTERM'));
