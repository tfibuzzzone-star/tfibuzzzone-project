// Seeds the platform with the public theatre directory and fictional demo films and shows.
// Real films, posters and prices arrive later with rights and operator agreements; everything here is marked demo.
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { capacity, illustrativeLayout, seats, type Layout } from '@tbz/shared';
import { createPool, SCRIPT_POOL, tx } from './db.ts';
import { migrate } from './migrate.ts';

const DIRECTORY = new URL('../../../wordpress-handoff/tbz-booking/assets/directory.js', import.meta.url);

interface DirectoryRecord { id: string; name: string; screen: string | null; seats: number | null }
interface DirectoryVenue {
  id: string; name: string; state: string; city?: string; area?: string; district?: string; aliases?: string;
  address?: string; pin?: string; source?: string; sourceLabel?: string; statusEvidence?: string; records: DirectoryRecord[];
}

export const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unknown';

export const DEMO_MOVIES = [
  { id: 'demo-akasha-veedhi', title: 'Akasha Veedhi', title_te: 'ఆకాశ వీధి', language: 'Telugu', certificate: 'U/A 13+', runtime_min: 152, genres: ['Drama', 'Family'], synopsis: 'A night-shift taxi driver in Vijayawada and the stranger who changes his route. Fictional demo film.' },
  { id: 'demo-rakta-sindhuram', title: 'Raktha Sindhuram', title_te: 'రక్త సింధూరం', language: 'Telugu', certificate: 'A', runtime_min: 168, genres: ['Action', 'Thriller'], synopsis: 'A Rayalaseema police officer reopens a case nobody wants solved. Fictional demo film.' },
  { id: 'demo-kotha-kathalu', title: 'Kotha Kathalu', title_te: 'కొత్త కథలు', language: 'Telugu', certificate: 'U', runtime_min: 128, genres: ['Comedy', 'Romance'], synopsis: 'Four Hyderabad flatmates, one wedding and a lot of borrowed suits. Fictional demo film.' },
  { id: 'demo-samudra-raja', title: 'Samudra Raja', title_te: 'సముద్ర రాజు', language: 'Telugu', certificate: 'U/A 7+', runtime_min: 171, genres: ['Epic', 'Adventure'], synopsis: 'A fisherman from the Godavari delta becomes the legend of the coast. Fictional demo film.' },
  { id: 'demo-last-matinee', title: 'The Last Matinee', title_te: 'చివరి మ్యాటినీ', language: 'English', certificate: 'U/A 13+', runtime_min: 118, genres: ['Mystery'], synopsis: 'An old single-screen cinema hides one final reel. Fictional demo film.' },
  { id: 'demo-chinni-dost', title: 'Chinni Dost', title_te: 'చిన్ని దోస్త్', language: 'Telugu', certificate: 'U', runtime_min: 104, genres: ['Animation', 'Kids'], synopsis: 'A curious robot and a girl from Warangal build a kite that can fly to the moon. Fictional demo film.' },
];

const DEMO_TIMES = ['10:30', '14:15', '18:30', '21:45'];

export async function seed(pool: pg.Pool, opts: { showcase?: number; days?: number } = {}) {
  await migrate(pool);
  const raw = readFileSync(DIRECTORY, 'utf8');
  const dir = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { checked: string; governmentSource: string; venues: DirectoryVenue[] };

  const states = new Map<string, string>();
  const districts = new Map<string, [string, string]>();
  const localities = new Map<string, [string, string]>();
  const theatres: unknown[][] = [];
  const screens: unknown[][] = [];
  const layouts: unknown[][] = [];
  const firstScreenByTheatre = new Map<string, { screenId: string; layout: Layout }>();

  for (const v of dir.venues) {
    const stateId = v.state === 'Telangana' ? 'ts' : 'ap';
    states.set(stateId, v.state);
    const districtName = v.district || v.area || 'Other';
    const districtId = `${stateId}-${slug(districtName)}`;
    districts.set(districtId, [stateId, districtName]);
    const localityName = v.city || districtName;
    const localityId = `${districtId}-${slug(localityName)}`;
    localities.set(localityId, [districtId, localityName]);
    const sources = [
      { label: 'Central Bureau of Communication cinema directory', url: dir.governmentSource, checked: dir.checked },
      ...(v.source ? [{ label: v.sourceLabel || 'Public listing', url: v.source, checked: dir.checked }] : []),
    ];
    const search = [v.name, v.aliases, v.city, districtName, v.state, v.pin, v.address].filter(Boolean).join(' ').toLowerCase();
    theatres.push([v.id, localityId, v.name, v.address ?? null, v.pin ?? null, v.statusEvidence ?? 'Listing from public directories. Seat map is illustrative until the cinema confirms it.', JSON.stringify(sources), false, false, search]);
    const recs = v.records.length ? v.records : [{ id: v.id, name: v.name, screen: null, seats: null }];
    recs.forEach((r, i) => {
      const screenId = `${v.id}-s${i + 1}`;
      const name = r.screen || (recs.length > 1 ? `Screen ${i + 1}` : 'Screen 1');
      const layout = illustrativeLayout(`${screenId}-v1`, r.seats ?? 250);
      screens.push([screenId, v.id, name, r.seats ?? null]);
      layouts.push([layout.id, screenId, 1, true, JSON.stringify(layout), capacity(layout)]);
      if (i === 0) firstScreenByTheatre.set(v.id, { screenId, layout });
    });
  }

  // Two fictional showcase cinemas so the full experience works before any partner joins.
  const demoCinemas = [
    { id: 'demo-tbz-cinemas-kadapa', name: 'TBZ Cinemas Kadapa (demo)', localityId: 'ap-ysr-kadapa-kadapa', district: ['ap', 'YSR Kadapa'], locality: 'Kadapa', seats: 312 },
    { id: 'demo-tbz-imax-hyderabad', name: 'TBZ IMAX Hyderabad (demo)', localityId: 'ts-hyderabad-hyderabad', district: ['ts', 'Hyderabad'], locality: 'Hyderabad', seats: 486 },
  ];
  for (const c of demoCinemas) {
    const districtId = c.localityId.split('-').slice(0, -1).join('-');
    if (!districts.has(districtId)) districts.set(districtId, c.district as [string, string]);
    if (!localities.has(c.localityId)) localities.set(c.localityId, [districtId, c.locality]);
    theatres.push([c.id, c.localityId, c.name, 'Fictional demo venue', null, 'Fictional demo cinema for trying the full booking experience.', '[]', true, false, `${c.name} ${c.locality} demo`.toLowerCase()]);
    const screenId = `${c.id}-s1`;
    const layout = illustrativeLayout(`${screenId}-v1`, c.seats);
    screens.push([screenId, c.id, c.id.includes('imax') ? 'IMAX Screen' : 'Screen 1', c.seats]);
    layouts.push([layout.id, screenId, 1, true, JSON.stringify(layout), capacity(layout)]);
    firstScreenByTheatre.set(c.id, { screenId, layout });
  }

  await tx(pool, async (db) => {
    await db.query('truncate seat_events, bookings, holds, show_seats, shows, layouts, screens, theatres, localities, districts, states, movies cascade');
    await insertMany(db, 'states', ['id', 'name'], [...states].map(([id, name]) => [id, name]));
    await db.query(`update states set name_te = case id when 'ap' then 'ఆంధ్రప్రదేశ్' when 'ts' then 'తెలంగాణ' end`);
    await insertMany(db, 'districts', ['id', 'state_id', 'name'], [...districts].map(([id, [s, n]]) => [id, s, n]));
    await insertMany(db, 'localities', ['id', 'district_id', 'name'], [...localities].map(([id, [d, n]]) => [id, d, n]));
    await insertMany(db, 'theatres', ['id', 'locality_id', 'name', 'address', 'pin', 'status_note', 'sources', 'demo', 'verified', 'search'], theatres);
    await insertMany(db, 'screens', ['id', 'theatre_id', 'name', 'reported_capacity'], screens);
    await insertMany(db, 'layouts', ['id', 'screen_id', 'version', 'illustrative', 'data', 'capacity'], layouts);
    await insertMany(db, 'movies', ['id', 'title', 'title_te', 'language', 'certificate', 'runtime_min', 'genres', 'synopsis', 'demo'],
      DEMO_MOVIES.map((m) => [m.id, m.title, m.title_te, m.language, m.certificate, m.runtime_min, m.genres, m.synopsis, true]));

    // Demo shows: both demo cinemas plus one listed cinema per district, for the next few days.
    const showcase = new Set<string>(demoCinemas.map((c) => c.id));
    const seenDistrict = new Set<string>();
    for (const v of dir.venues) {
      const districtId = `${v.state === 'Telangana' ? 'ts' : 'ap'}-${slug(v.district || v.area || 'Other')}`;
      if (v.name === 'Ravi Theatre' || (!seenDistrict.has(districtId) && showcase.size < (opts.showcase ?? 60))) {
        showcase.add(v.id);
        seenDistrict.add(districtId);
      }
    }
    const days = opts.days ?? 4;
    let showCount = 0;
    for (const theatreId of showcase) {
      const first = firstScreenByTheatre.get(theatreId);
      if (!first) continue;
      const seatList = seats(first.layout);
      for (let d = 0; d < days; d++) {
        DEMO_TIMES.forEach((time, i) => {
          const movie = DEMO_MOVIES[(i + d + theatreId.length) % DEMO_MOVIES.length];
          showCount++;
          const id = `show-${slug(theatreId)}-${d}-${time.replace(':', '')}`;
          pendingShows.push({ id, movie: movie.id, screen: first.screenId, layout: first.layout.id, day: d, time, language: movie.language, format: first.screenId.includes('imax') ? 'IMAX 2D' : '2D', seats: seatList.map((s) => [s.key, s.tier, first.layout.tierPrices[s.tier]]) });
        });
      }
    }
    for (const s of pendingShows) {
      const res = await db.query(
        `insert into shows (id, movie_id, screen_id, layout_id, starts_at, language, format, demo)
         values ($1, $2, $3, $4, ((current_date + $5::int)::text || ' ' || $6 || ' Asia/Kolkata')::timestamptz, $7, $8, true)
         on conflict do nothing returning starts_at`,
        [s.id, s.movie, s.screen, s.layout, s.day, s.time, s.language, s.format],
      );
      if (!res.rowCount) continue;
      await db.query(
        `insert into show_seats (show_id, seat_key, tier, price) select $1, k, t, p from unnest($2::text[], $3::text[], $4::int[]) as x(k, t, p)`,
        [s.id, s.seats.map((x) => x[0]), s.seats.map((x) => x[1]), s.seats.map((x) => x[2])],
      );
    }
    pendingShows.length = 0;
    return showCount;
  });
  const counts = await pool.query(`select (select count(*) from theatres)::int theatres, (select count(*) from screens)::int screens,
    (select count(*) from shows)::int shows, (select count(*) from show_seats)::int seats`);
  return counts.rows[0];
}

const pendingShows: { id: string; movie: string; screen: string; layout: string; day: number; time: string; language: string; format: string; seats: (string | number)[][] }[] = [];

async function insertMany(db: pg.PoolClient, table: string, cols: string[], rows: unknown[][]) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const values = chunk.map((row, r) => `(${row.map((_, c) => `$${r * cols.length + c + 1}`).join(',')})`).join(',');
    await db.query(`insert into ${table} (${cols.join(',')}) values ${values}`, chunk.flat());
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pool = createPool(undefined, SCRIPT_POOL);
  const counts = await seed(pool);
  await pool.end();
  console.log('Seeded:', counts);
}
