import type pg from 'pg';

export async function listTheatres(pool: pg.Pool, opts: { state?: string; district?: string; q?: string; page?: number; pageSize?: number }) {
  const where: string[] = [];
  const args: unknown[] = [];
  if (opts.state) { args.push(opts.state); where.push(`s.id = $${args.length}`); }
  if (opts.district) { args.push(opts.district); where.push(`d.id = $${args.length}`); }
  if (opts.q?.trim()) {
    for (const term of opts.q.trim().toLowerCase().split(/\s+/).slice(0, 6)) {
      args.push(`%${term}%`);
      where.push(`t.search like $${args.length}`);
    }
  }
  const size = Math.min(100, Math.max(1, opts.pageSize ?? 24));
  const page = Math.max(0, opts.page ?? 0);
  const filter = where.length ? `where ${where.join(' and ')}` : '';
  const base = `from theatres t join localities l on l.id = t.locality_id join districts d on d.id = l.district_id join states s on s.id = d.state_id ${filter}`;
  const count = await pool.query(`select count(*)::int as n ${base}`, args);
  args.push(size, page * size);
  const rows = await pool.query(
    `select t.id, t.name, t.address, t.pin, t.demo, t.verified, l.name as locality, d.name as district, s.name as state,
            (select count(*)::int from screens sc where sc.theatre_id = t.id) as screens,
            exists (select 1 from shows sh join screens sc on sc.id = sh.screen_id where sc.theatre_id = t.id and sh.starts_at > now()) as has_shows
       ${base} order by t.demo desc, has_shows desc, t.name limit $${args.length - 1} offset $${args.length}`,
    args,
  );
  return { total: count.rows[0].n, page, pageSize: size, theatres: rows.rows };
}

export async function getTheatre(pool: pg.Pool, id: string) {
  const t = await pool.query(
    `select t.*, l.name as locality, d.name as district, s.name as state from theatres t
       join localities l on l.id = t.locality_id join districts d on d.id = l.district_id join states s on s.id = d.state_id
      where t.id = $1`,
    [id],
  );
  if (!t.rowCount) return null;
  const screens = await pool.query(
    `select sc.id, sc.name, sc.format, sc.reported_capacity,
            (select json_build_object('id', l.id, 'version', l.version, 'illustrative', l.illustrative, 'capacity', l.capacity)
               from layouts l where l.screen_id = sc.id order by l.version desc limit 1) as layout
       from screens sc where sc.theatre_id = $1 order by sc.name`,
    [id],
  );
  const shows = await pool.query(
    `select sh.id, sh.starts_at, sh.language, sh.format, sc.name as screen, m.id as movie_id, m.title, m.certificate
       from shows sh join screens sc on sc.id = sh.screen_id join movies m on m.id = sh.movie_id
      where sc.theatre_id = $1 and sh.starts_at > now() order by sh.starts_at limit 60`,
    [id],
  );
  const { search: _search, ...theatre } = t.rows[0];
  return { ...theatre, screens: screens.rows, shows: shows.rows };
}

export async function getLayout(pool: pg.Pool, id: string) {
  const res = await pool.query('select data from layouts where id = $1', [id]);
  return res.rowCount ? res.rows[0].data : null;
}

export async function listMovies(pool: pg.Pool) {
  const res = await pool.query(
    `select m.id, m.title, m.title_te, m.language, m.certificate, m.runtime_min, m.genres, m.poster_url, m.backdrop_url, m.trailer_url, m.synopsis, m.demo,
            (select count(*)::int from shows sh where sh.movie_id = m.id and sh.starts_at > now()) as upcoming_shows
       from movies m order by upcoming_shows desc, m.title`,
  );
  return res.rows;
}

export async function getMovie(pool: pg.Pool, id: string) {
  const m = await pool.query('select * from movies where id = $1', [id]);
  if (!m.rowCount) return null;
  const shows = await pool.query(
    `select sh.id, sh.starts_at, sh.language, sh.format, sc.name as screen, t.id as theatre_id, t.name as theatre, l.name as locality, d.name as district,
            (select count(*)::int from show_seats ss where ss.show_id = sh.id) as capacity,
            (select count(*)::int from show_seats ss where ss.show_id = sh.id and (ss.status = 'free' or (ss.status = 'held' and ss.hold_expires_at <= now()))) as free
       from shows sh join screens sc on sc.id = sh.screen_id join theatres t on t.id = sc.theatre_id
       join localities l on l.id = t.locality_id join districts d on d.id = l.district_id
      where sh.movie_id = $1 and sh.starts_at > now() order by sh.starts_at, t.name`,
    [id],
  );
  return { ...m.rows[0], shows: shows.rows };
}

export async function getShow(pool: pg.Pool, id: string) {
  const s = await pool.query(
    `select sh.*, sc.name as screen, t.id as theatre_id, t.name as theatre, t.address, l.name as locality,
            m.title, m.title_te, m.certificate, m.runtime_min, m.poster_url, m.backdrop_url, m.trailer_url, lay.data as layout
       from shows sh join screens sc on sc.id = sh.screen_id join theatres t on t.id = sc.theatre_id
       join localities l on l.id = t.locality_id join movies m on m.id = sh.movie_id join layouts lay on lay.id = sh.layout_id
      where sh.id = $1`,
    [id],
  );
  return s.rowCount ? s.rows[0] : null;
}

export async function listStates(pool: pg.Pool) {
  const states = await pool.query('select id, name, name_te from states order by name');
  const districts = await pool.query(
    `select d.id, d.name, d.state_id, count(t.id)::int as theatres from districts d
       left join localities l on l.district_id = d.id left join theatres t on t.locality_id = l.id
      group by d.id order by d.name`,
  );
  return states.rows.map((s) => ({ ...s, districts: districts.rows.filter((d) => d.state_id === s.id) }));
}
