import { constants as zlib } from 'node:zlib';
import compress from '@fastify/compress';
import Fastify, { type FastifyInstance } from 'fastify';
import type pg from 'pg';
import { SeatFeed } from './live.ts';
import { getLayout, getMovie, getShow, getTheatre, listMovies, listStates, listTheatres } from './catalog.ts';
import { runSearch } from './search.ts';
import { confirmHold, holdSeats, InventoryError, releaseHold, seatStatus, sweepExpired } from './inventory.ts';

export const BUSY_MESSAGE = 'The booking service is busy. Please try again in a moment.';

export function buildServer(pool: pg.Pool, opts: { logger?: boolean; feed?: SeatFeed } = {}): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? false, trustProxy: true });
  // One LISTEN connection per process for all live seat maps (B-009); created here unless the caller shares one.
  const feed = opts.feed ?? new SeatFeed((pool as unknown as { options: { connectionString: string } }).options.connectionString, {
    log: (msg) => app.log.warn(msg),
  });
  if (!opts.feed) app.addHook('onClose', async () => feed.close());

  // B-012: brotli/gzip for JSON (a show with its seat map is ~114 KB raw). Brotli quality 4 keeps CPU per response
  // around a millisecond; the default (11) costs tens of milliseconds on large seat maps. SSE streams are hijacked
  // and written raw, so they are never compressed or buffered.
  app.register(compress, {
    global: true,
    threshold: 1024,
    encodings: ['br', 'gzip'],
    brotliOptions: { params: { [zlib.BROTLI_PARAM_QUALITY]: 4 } },
    zlibOptions: { level: 6 },
  });

  app.addHook('onSend', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', process.env.TBZ_ALLOWED_ORIGIN ?? '*');
    reply.header('Access-Control-Allow-Headers', 'Content-Type, X-TBZ-Hold-Token');
    reply.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    // Live inventory must never be cached (RULES.md and BLUEPRINT.md).
    if (request.url.startsWith('/v1/shows') || request.url.startsWith('/v1/holds')) reply.header('Cache-Control', 'no-store');
  });
  app.options('/*', async (_req, reply) => reply.code(204).send());

  const busy = { count: 0, loggedAt: 0 };
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof InventoryError) {
      return reply.code(error.status).send({ error: error.code, message: error.message, detail: error.detail });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: 'request', message: error.message });
    // B-010: database busy (pool wait, statement or lock timeout) or unreachable. Answer at once instead of hanging.
    // Logged at most every 5 s (with a count) so a rush of 503s does not spend the CPU it needs on logging.
    busy.count++;
    if (Date.now() - busy.loggedAt > 5000) {
      app.log.warn({ err: error, busySince: busy.count }, 'answering 503 busy');
      busy.loggedAt = Date.now();
      busy.count = 0;
    }
    return reply.code(503).header('Retry-After', '2').send({ error: 'busy', message: BUSY_MESSAGE });
  });

  // Routes live in a child context registered after @fastify/compress, so its onRoute hook sees every route.
  app.register(async (app) => {
    // B-011: health reports the database instead of failing with it. 200 = serving (status 'ok', or 'degraded' when
    // requests are queueing for a connection or the live feed is reconnecting); 503 = database unreachable.
    app.get('/health', async (_req, reply) => {
      let db: 'ok' | 'down' = 'down';
      let error: string | undefined;
      if (feed.state === 'ok' && (await feed.ping())) db = 'ok';
      else {
        let timer: NodeJS.Timeout | undefined;
        try {
          await Promise.race([
            pool.query('select 1'),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('database did not answer within 4 s')), 4000); }),
          ]);
          db = 'ok';
        } catch (e) {
          error = (e as Error).message;
        } finally {
          clearTimeout(timer);
        }
      }
      const poolInfo = { max: (pool as unknown as { options: { max: number } }).options.max, total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount };
      const live = { state: feed.state, clients: feed.size, maxClients: feed.maxClients };
      const degraded = db !== 'ok' || poolInfo.waiting > 0 || feed.state === 'down';
      const body = { ok: db === 'ok', status: degraded ? 'degraded' : 'ok', db, pool: poolInfo, live, ...(error ? { error } : {}) };
      if (db !== 'ok') {
        reply.header('Retry-After', '2');
        return reply.code(503).send({ ...body, message: BUSY_MESSAGE });
      }
      return body;
    });

    app.get('/v1/regions', async () => ({ states: await listStates(pool) }));

    app.get<{ Querystring: { state?: string; district?: string; q?: string; page?: string } }>('/v1/theatres', async (req) =>
      listTheatres(pool, { state: req.query.state, district: req.query.district, q: req.query.q, page: Number(req.query.page ?? 0) }),
    );

    app.get<{ Params: { id: string } }>('/v1/theatres/:id', async (req, reply) => {
      const theatre = await getTheatre(pool, req.params.id);
      return theatre ?? reply.code(404).send({ error: 'theatre', message: 'Theatre not found.' });
    });

    app.get<{ Params: { id: string } }>('/v1/layouts/:id', async (req, reply) => {
      const layout = await getLayout(pool, req.params.id);
      if (!layout) return reply.code(404).send({ error: 'layout', message: 'Layout not found.' });
      reply.header('Cache-Control', 'public, max-age=300');
      return layout;
    });

    // Smart search (G-07): films, cinemas and shows from one query. Includes free-seat counts, so never cached.
    app.get<{ Querystring: { q?: string } }>('/v1/search', {
      schema: { querystring: { type: 'object', properties: { q: { type: 'string', maxLength: 200 } } } },
    }, async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      return runSearch(pool, req.query.q ?? '');
    });

    app.get('/v1/movies', async () => ({ movies: await listMovies(pool) }));

    app.get<{ Params: { id: string } }>('/v1/movies/:id', async (req, reply) => {
      const movie = await getMovie(pool, req.params.id);
      return movie ?? reply.code(404).send({ error: 'movie', message: 'Movie not found.' });
    });

    app.get<{ Params: { id: string } }>('/v1/shows/:id', async (req, reply) => {
      const show = await getShow(pool, req.params.id);
      if (!show) return reply.code(404).send({ error: 'show', message: 'Show not found.' });
      return { ...show, seats: await seatStatus(pool, req.params.id) };
    });

    app.get<{ Params: { id: string } }>('/v1/shows/:id/seats', async (req) => ({ seats: await seatStatus(pool, req.params.id) }));

    // Server-sent events: clients refetch seat status when this show changes. No database connection per stream:
    // every stream subscribes to the process-wide SeatFeed (B-009).
    app.get<{ Params: { id: string } }>('/v1/shows/:id/stream', {
      schema: { params: { type: 'object', properties: { id: { type: 'string', maxLength: 80 } } } },
    }, async (req, reply) => {
      if (feed.full) {
        return reply.code(503).header('Retry-After', '30').send({
          error: 'busy', message: 'Too many people are watching seat maps right now. Live updates are paused; seats refresh when you tap.',
        });
      }
      const showId = req.params.id;
      reply.hijack();
      const res = reply.raw;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive',
        'X-Accel-Buffering': 'no', 'Access-Control-Allow-Origin': process.env.TBZ_ALLOWED_ORIGIN ?? '*',
      });
      res.write('retry: 3000\n: connected\n\n');
      const unsubscribe = feed.subscribe(showId, () => {
        res.write(`event: seats\ndata: ${JSON.stringify({ showId, at: Date.now() })}\n\n`);
      });
      const ping = setInterval(() => res.write(': ping\n\n'), 20000);
      const done = () => { clearInterval(ping); unsubscribe(); };
      req.raw.on('close', done);
      res.on('close', done);
      res.on('error', done);
    });

    app.post<{ Body: { showId: string; seats: string[] } }>('/v1/holds', {
      schema: {
        body: {
          type: 'object', required: ['showId', 'seats'], additionalProperties: false,
          properties: { showId: { type: 'string', maxLength: 80 }, seats: { type: 'array', items: { type: 'string', maxLength: 12 }, maxItems: 20 } },
        },
      },
    }, async (req, reply) => reply.code(201).send(await holdSeats(pool, req.body.showId, req.body.seats)));

    app.post<{ Params: { id: string }; Body: { token: string } }>('/v1/holds/:id/confirm', {
      schema: { body: { type: 'object', required: ['token'], properties: { token: { type: 'string', maxLength: 100 } } } },
    }, async (req) => confirmHold(pool, req.params.id, req.body.token));

    app.delete<{ Params: { id: string }; Headers: { 'x-tbz-hold-token'?: string } }>('/v1/holds/:id', async (req, reply) => {
      await releaseHold(pool, req.params.id, req.headers['x-tbz-hold-token'] ?? '');
      return reply.code(204).send();
    });
  });

  // Release expired holds every 15 seconds so other customers see them free promptly.
  const sweeper = setInterval(() => { sweepExpired(pool).catch((e) => app.log.warn(e)); }, 15000);
  app.addHook('onClose', async () => clearInterval(sweeper));

  return app;
}
