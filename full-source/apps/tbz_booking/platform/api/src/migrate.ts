import { readFileSync } from 'node:fs';
import { createPool, SCRIPT_POOL } from './db.ts';

export async function migrate(pool = createPool()): Promise<void> {
  const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pool = createPool(undefined, SCRIPT_POOL);
  await migrate(pool);
  await pool.end();
  console.log('Schema is up to date.');
}
