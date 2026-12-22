import { createPool } from './db.ts';
import { migrate } from './migrate.ts';
import { buildServer } from './server.ts';

const pool = createPool();
await migrate(pool);
const app = buildServer(pool, { logger: true });
const port = Number(process.env.PORT ?? 8787);
await app.listen({ port, host: process.env.HOST ?? '0.0.0.0' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await app.close(); await pool.end(); process.exit(0); });
// Last line of defence (B-011): a stray database error must be logged, not take the whole API down.
process.on('unhandledRejection', (error) => app.log.error({ err: error }, 'unhandled rejection'));
