// Shared helpers for the load suites (holds-steady, rush-10k, degrade).
// Each suite starts its own freshly seeded API on its own port and database unless LOAD_API_URL and
// LOAD_DATABASE_URL point at a running one. HTTP goes through an undici Agent with a high connection limit so the
// client, not the server, is never the bottleneck (Node's global fetch would queue behind its default pool).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { cpus } from 'node:os';
import { Agent, request } from 'undici';
import { ensureDatabase, waitForHttp } from '../e2e/support/db.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));

/** Command-line flags (--name=value) override environment variables. */
export function option(name, env, fallback) {
  const flag = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (flag) return flag.slice(name.length + 3);
  return process.env[env] ?? fallback;
}

/** Starts a seeded API (start-api.mjs) unless LOAD_API_URL is set. Returns { api, dbUrl, child, stop }. */
export async function startApi({ port, database, env = {} }) {
  if (process.env.LOAD_API_URL) {
    if (!process.env.LOAD_DATABASE_URL) throw new Error('LOAD_DATABASE_URL is required with LOAD_API_URL');
    return { api: process.env.LOAD_API_URL, dbUrl: process.env.LOAD_DATABASE_URL, child: null, stop: () => {} };
  }
  const dbUrl = await ensureDatabase(database);
  const child = spawn(process.execPath, [`${here}../e2e/support/start-api.mjs`, String(port), database], {
    stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, ...env },
  });
  const api = `http://127.0.0.1:${port}`;
  await waitForHttp(`${api}/health`, 180_000);
  return { api, dbUrl, child, stop: () => child.kill('SIGTERM') };
}

export const agent = (connections = 20_000) => new Agent({ connections, pipelining: 1, keepAliveTimeout: 30_000, connectTimeout: 60_000, headersTimeout: 120_000, bodyTimeout: 120_000 });

/** One HTTP call: returns { status, ms, body } and never throws (status 0 = network error). */
export async function call(dispatcher, method, url, { body, headers = {}, timeoutMs } = {}) {
  const t0 = performance.now();
  const signal = timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined;
  try {
    const res = await request(url, {
      method, dispatcher, signal,
      headers: body ? { 'content-type': 'application/json', ...headers } : headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.body.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch {}
    return { status: res.statusCode, ms: performance.now() - t0, body: parsed };
  } catch (error) {
    return { status: 0, ms: performance.now() - t0, body: error?.name === 'TimeoutError' ? 'client timeout' : String(error?.code ?? error?.name ?? error) };
  }
}

export function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))] ?? 0;
}

export function stats(results) {
  const ms = results.map((r) => r.ms);
  return { n: results.length, p50: percentile(ms, 50), p95: percentile(ms, 95), p99: percentile(ms, 99), max: ms.length ? Math.max(...ms) : 0 };
}

export const fmtStats = (s) => `n ${s.n} · p50 ${s.p50.toFixed(0)} ms · p95 ${s.p95.toFixed(0)} ms · p99 ${s.p99.toFixed(0)} ms · max ${s.max.toFixed(0)} ms`;

export function statusCounts(results) {
  const counts = {};
  for (const r of results) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return counts;
}

export function machine() {
  let commit = process.env.GITHUB_SHA;
  try { commit ??= execSync('git rev-parse HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
  return { commit, cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, ci: !!process.env.CI };
}

export const resultsDir = `${here}results`;
