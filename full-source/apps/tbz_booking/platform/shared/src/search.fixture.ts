// Fixed search catalogue for tests: the real public theatre directory (1,492 cinemas), the six demo films and
// demo shows built with the same showcase rule as the seed (both demo cinemas, Ravi Theatre and one cinema per
// district; 10:30, 14:15, 18:30, 21:45 IST for four days). Used by search.test.ts, the corpus accuracy test and
// the PHP parity check (tests/integration/platform-v2/search-parity.mjs).
import { readFileSync } from 'node:fs';
import type { Catalog, CatalogCinema, CatalogShow } from './search.ts';

/** Sunday 6 December 2026, 11:30 IST. */
export const FIXTURE_NOW = Date.parse('2026-12-06T06:00:00.000Z');

export const FIXTURE_FILMS = [
  { id: 'demo-akasha-veedhi', title: 'Akasha Veedhi', title_te: 'ఆకాశ వీధి', language: 'Telugu', genres: ['Drama', 'Family'] },
  { id: 'demo-rakta-sindhuram', title: 'Raktha Sindhuram', title_te: 'రక్త సింధూరం', language: 'Telugu', genres: ['Action', 'Thriller'] },
  { id: 'demo-kotha-kathalu', title: 'Kotha Kathalu', title_te: 'కొత్త కథలు', language: 'Telugu', genres: ['Comedy', 'Romance'] },
  { id: 'demo-samudra-raja', title: 'Samudra Raja', title_te: 'సముద్ర రాజు', language: 'Telugu', genres: ['Epic', 'Adventure'] },
  { id: 'demo-last-matinee', title: 'The Last Matinee', title_te: 'చివరి మ్యాటినీ', language: 'English', genres: ['Mystery'] },
  { id: 'demo-chinni-dost', title: 'Chinni Dost', title_te: 'చిన్ని దోస్త్', language: 'Telugu', genres: ['Animation', 'Kids'] },
];

interface Venue { id: string; name: string; state: string; city?: string; area?: string; district?: string; aliases?: string; address?: string; pin?: string }

export function fixtureCatalog(): Catalog {
  const raw = readFileSync(new URL('../../../wordpress-handoff/tbz-booking/assets/directory.js', import.meta.url), 'utf8');
  const dir = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { venues: Venue[] };
  const cinemas: CatalogCinema[] = [];
  const showcase: string[] = ['demo-tbz-cinemas-kadapa', 'demo-tbz-imax-hyderabad'];
  const seen = new Set<string>();
  for (const v of dir.venues) {
    const district = v.district || v.area || 'Other';
    const locality = v.city || district;
    const search = [v.name, v.aliases, v.city, district, v.state, v.pin, v.address].filter(Boolean).join(' ').toLowerCase();
    cinemas.push({ id: v.id, name: v.name, search, locality, district, state: v.state, demo: false });
    const dk = v.state + '/' + district;
    if (v.name === 'Ravi Theatre' || (!seen.has(dk) && showcase.length < 60)) {
      if (!showcase.includes(v.id)) showcase.push(v.id);
      seen.add(dk);
    }
  }
  cinemas.push({ id: 'demo-tbz-cinemas-kadapa', name: 'TBZ Cinemas Kadapa (demo)', search: 'tbz cinemas kadapa (demo) kadapa demo', locality: 'Kadapa', district: 'YSR Kadapa', state: 'Andhra Pradesh', demo: true });
  cinemas.push({ id: 'demo-tbz-imax-hyderabad', name: 'TBZ IMAX Hyderabad (demo)', search: 'tbz imax hyderabad (demo) hyderabad demo', locality: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', demo: true });

  const shows: CatalogShow[] = [];
  const times = [[5, 0], [8, 45], [13, 0], [16, 15]]; // UTC = 10:30, 14:15, 18:30, 21:45 IST
  const day0 = Date.UTC(2026, 11, 6);
  for (let d = 0; d < 4; d++) {
    showcase.forEach((id, n) => {
      times.forEach(([h, m], i) => {
        const film = FIXTURE_FILMS[(i + d + id.length) % FIXTURE_FILMS.length];
        const at = new Date(day0 + d * 86400000 + (h * 60 + m) * 60000).toISOString();
        shows.push({
          id: `show-${id}-${d}-${i}`, movie_id: film.id, theatre_id: id, starts_at: at, language: film.language,
          format: id.includes('imax') ? 'IMAX 2D' : '2D', min_price: n % 5 === 0 ? 250 : 150, free: (n * 37 + d * 11 + i * 7) % 300,
        });
      });
    });
  }
  return { films: FIXTURE_FILMS, cinemas, shows };
}
