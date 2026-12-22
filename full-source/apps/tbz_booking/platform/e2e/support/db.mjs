// Test database helpers shared by the E2E, accessibility and load suites.
// Each suite uses its own database (tbz_e2e, tbz_load) so it never touches the dev database (tbz)
// or the integration-test database (tbz_test).
import pg from 'pg';

export const PG_BASE = process.env.TBZ_PG_BASE ?? 'postgres://tbz:tbz-local-dev@127.0.0.1:55432';

/** Creates the database if it does not exist yet and returns its connection URL. */
export async function ensureDatabase(name) {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Unsafe database name: ${name}`);
  const admin = new pg.Client({ connectionString: `${PG_BASE}/postgres` });
  await admin.connect();
  try {
    const exists = await admin.query('select 1 from pg_database where datname = $1', [name]);
    if (!exists.rowCount) await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  return `${PG_BASE}/${name}`;
}

/** Waits until url answers with HTTP 200, or throws after timeoutMs. */
export async function waitForHttp(url, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    if (Date.now() > end) throw new Error(`Timed out waiting for ${url}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}
