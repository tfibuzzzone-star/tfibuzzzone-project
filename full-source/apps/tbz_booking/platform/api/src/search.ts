// GET /v1/search?q= (G-07): loads the catalogue (films, cinemas, upcoming shows with cheapest price and free seats),
// parses the query with @tbz/shared/search and ranks films, cinemas and shows. The WordPress plugin answers
// tbz/v2/search with the same contract (includes/platform-search.php).
import type pg from 'pg';
import { maxTogether, parseQuery, search, togetherCandidates, type Catalog, type SearchResponse } from '@tbz/shared/search';

const CATALOG_TTL_MS = 15000; // free-seat counts in search may lag 15 s; the seat map itself is always live
const cache = new WeakMap<pg.Pool, { at: number; catalog: Promise<Catalog> }>();
const layouts = new Map<string, { rows: { positions: { kind: string; key?: string }[] }[] }>();

async function loadCatalog(pool: pg.Pool): Promise<Catalog> {
  const [films, cinemas, shows] = await Promise.all([
    pool.query('select id, title, title_te, language, genres from movies order by id'),
    pool.query(
      `select t.id, t.name, t.search, l.name as locality, d.name as district, s.name as state, t.demo
         from theatres t join localities l on l.id = t.locality_id join districts d on d.id = l.district_id join states s on s.id = d.state_id
        order by t.id`,
    ),
    pool.query(
      `select sh.id, sh.movie_id, sc.theatre_id, sh.starts_at, sh.language, sh.format,
              coalesce(min(ss.price), 0)::int as min_price,
              (count(*) filter (where ss.status = 'free' or (ss.status = 'held' and ss.hold_expires_at <= now())))::int as free
         from shows sh join screens sc on sc.id = sh.screen_id left join show_seats ss on ss.show_id = sh.id
        where sh.starts_at > now() group by sh.id, sc.theatre_id order by sh.starts_at, sh.id`,
    ),
  ]);
  return {
    films: films.rows,
    cinemas: cinemas.rows,
    shows: shows.rows.map((r) => ({ ...r, starts_at: new Date(r.starts_at).toISOString() })),
  };
}

export async function catalog(pool: pg.Pool): Promise<Catalog> {
  const hit = cache.get(pool);
  if (hit && Date.now() - hit.at < CATALOG_TTL_MS) return hit.catalog;
  const entry = { at: Date.now(), catalog: loadCatalog(pool) };
  cache.set(pool, entry);
  entry.catalog.catch(() => cache.delete(pool));
  return entry.catalog;
}

export function clearSearchCache(pool: pg.Pool) { cache.delete(pool); }

/** Longest block of free seats side by side for each show (live seat status). */
async function together(pool: pg.Pool, ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const res = await pool.query(
    `select sh.id, sh.layout_id,
            array_agg(ss.seat_key) filter (where ss.status = 'free' or (ss.status = 'held' and ss.hold_expires_at <= now())) as free
       from shows sh left join show_seats ss on ss.show_id = sh.id where sh.id = any($1::text[]) group by sh.id`,
    [ids],
  );
  const missing = [...new Set(res.rows.map((r) => r.layout_id as string))].filter((id) => !layouts.has(id));
  if (missing.length) {
    const ls = await pool.query('select id, data from layouts where id = any($1::text[])', [missing]);
    for (const l of ls.rows) layouts.set(l.id, l.data);
  }
  for (const r of res.rows) {
    const layout = layouts.get(r.layout_id);
    if (!layout) continue;
    const free = new Set<string>(r.free ?? []);
    out.set(r.id, maxTogether(layout, (k) => free.has(k)));
  }
  return out;
}

export async function runSearch(pool: pg.Pool, q: string, nowMs = Date.now()): Promise<SearchResponse> {
  const base = await catalog(pool);
  const parsed = parseQuery(q, base, nowMs);
  const ids = togetherCandidates(parsed, base, nowMs);
  if (!ids.length) return search(q, base, nowMs, parsed);
  const mt = await together(pool, ids);
  const shows = base.shows.map((s) => (mt.has(s.id) ? { ...s, max_together: mt.get(s.id) } : s));
  return search(q, { films: base.films, cinemas: base.cinemas, shows }, nowMs, parsed);
}
