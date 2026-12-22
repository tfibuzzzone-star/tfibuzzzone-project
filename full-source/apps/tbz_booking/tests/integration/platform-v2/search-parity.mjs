// Checks that the PHP search port (wordpress-handoff/tbz-booking/includes/platform-search.php) returns exactly the
// same JSON as platform/shared/src/search.ts: chips, filters, relaxed filters, ranked films/cinemas and shows,
// for every query of the G-07 corpus plus parser edge cases, on the fixed test catalogue (1,492 cinemas).
// Usage: node tests/integration/platform-v2/search-parity.mjs [php-binary]
// Needs Node 22.18+ (type stripping) and PHP 7.4+ with mbstring on the PATH (or pass the binary).
import { execFileSync } from 'node:child_process';
import { deepStrictEqual } from 'node:assert';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { search, parseQuery, togetherCandidates } = await import(root + 'platform/shared/src/search.ts');
const { fixtureCatalog, FIXTURE_NOW } = await import(root + 'platform/shared/src/search.fixture.ts');
const php = process.argv[2] ?? 'php';

const a = readFileSync(root + 'platform/shared/src/search-data.json');
const b = readFileSync(root + 'wordpress-handoff/tbz-booking/includes/search-data.json');
if (!a.equals(b)) throw new Error('wordpress-handoff/tbz-booking/includes/search-data.json differs from platform/shared/src/search-data.json');

const corpus = JSON.parse(readFileSync(root + 'platform/shared/src/search.corpus.json', 'utf8')).queries.map((e) => e.q);
const extra = [
  '', '   ', 'the movie', 'x'.repeat(250), 'కొత్త'.repeat(60), 'after 6pm', 'before 11 am', 'at 9:30 pm', '6pm', '6.30 pm', 'after 25',
  'tomorrow', 'tommorow', 'రేపు', 'ఈరోజు', 'Saturday', 'శనివారం', 'next sunday', 'this friday', 'day after tomorrow', 'ఎల్లుండి',
  '8 dec', 'dec 9th', '31 jan', 'weekend', 'tonight', 'evning', 'morning', 'సాయంత్రం', '6 తర్వాత', '9 ముందు', 'imax 3d 4dx',
  'telgu', 'తెలుగు', 'english', 'hindi', 'under 200', 'below ₹250', '₹180', '200 rs', '200 లోపు', 'cheap', '4 seats together',
  'for 3', 'two tickets', 'couple', 'family', 'family of 5', '4 సీట్లు', '12 seats', 'vizag', 'hyd', 'bezawada', 'vijayawda', 'sri kalahasti',
  'srikalahasti', 'west godavari', 'godavari', 'ysr', 'kot', 'ra', 'rav', 'ravi 70mm', 'sudarshan 35 mm', '516001', 'maria puram',
  'Telugu IMAX after 6 pm near Kadapa 4 seats together under 200 tomorrow', 'చివరి', 'ॐ नमः', 'emoji 🎬 kotha', 'A/C DTS',
  'KOTHA KATHALU', 'Kotha-Kathalu', '"kotha" (kathalu)', 'kotha, kathalu; tomorrow!', 'హైదరాబాద్ ఐమ్యాక్స్ రాత్రి',
];
const queries = [...new Set([...corpus, ...extra])];

const catalog = fixtureCatalog();
// A second catalogue with live "max_together" values, as the APIs supply for "N seats together".
const parsed = parseQuery('6 seats together', catalog, FIXTURE_NOW);
const ids = togetherCandidates(parsed, catalog, FIXTURE_NOW);
const withTogether = { ...catalog, shows: catalog.shows.map((s, i) => (ids.includes(s.id) ? { ...s, max_together: i % 9 } : s)) };

const dir = mkdtempSync(join(tmpdir(), 'tbz-search-parity-'));
try {
  const input = join(dir, 'input.json');
  writeFileSync(input, JSON.stringify({ now: FIXTURE_NOW, queries, catalogs: [catalog, withTogether], together: ['6 seats together', 'tbz kadapa 6 seats together', 'couple tonight'] }));
  const script = `define('TBZ_SEARCH_CLI', 1); require '${root}wordpress-handoff/tbz-booking/includes/platform-search.php';
$in = json_decode(file_get_contents($argv[1]), true); $out = array(); $prep = TBZ_Platform_Search::prepare($in['catalogs'][0]);
foreach ($in['queries'] as $q) { $out[] = TBZ_Platform_Search::search($q, $in['catalogs'][0], $in['now'], null, $prep); }
$ids = TBZ_Platform_Search::together_candidates(TBZ_Platform_Search::parse_query('6 seats together', $in['catalogs'][0], $in['now'], $prep), $in['catalogs'][0], $in['now']);
foreach ($in['together'] as $q) { $out[] = TBZ_Platform_Search::search($q, $in['catalogs'][1], $in['now'], null, $prep); }
echo json_encode(array('results' => $out, 'ids' => $ids), JSON_UNESCAPED_UNICODE);`;
  const started = Date.now();
  const fromPhp = JSON.parse(execFileSync(php, ['-d', 'memory_limit=512M', '-r', script, input], { maxBuffer: 1 << 30 }).toString());
  const phpMs = Date.now() - started;
  deepStrictEqual(fromPhp.ids, ids, 'together candidates');
  let checked = 0;
  queries.forEach((q, i) => {
    deepStrictEqual(fromPhp.results[i], JSON.parse(JSON.stringify(search(q, catalog, FIXTURE_NOW))), `query ${JSON.stringify(q)}`);
    checked++;
  });
  ['6 seats together', 'tbz kadapa 6 seats together', 'couple tonight'].forEach((q, i) => {
    deepStrictEqual(fromPhp.results[queries.length + i], JSON.parse(JSON.stringify(search(q, withTogether, FIXTURE_NOW))), `together ${q}`);
    checked++;
  });
  console.log(`search parity: ${checked} queries identical (PHP vs TypeScript), PHP ${Math.round(phpMs / checked)} ms/query`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
