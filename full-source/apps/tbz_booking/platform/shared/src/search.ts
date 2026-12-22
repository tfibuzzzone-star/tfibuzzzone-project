// Smart search (G-07): one box that understands "Telugu IMAX after 6 pm near Kadapa", Telugu script
// ("కొత్త కథలు"), spelling variants and typos ("kota katalu", "kadappa", "vizag"), dates, times, formats,
// language, price and "4 seats together".
//
// Pure TypeScript, no dependencies. The WordPress plugin runs a line-by-line PHP port
// (wordpress-handoff/tbz-booking/includes/platform-search.php) over a byte-identical copy of search-data.json;
// tests/integration/platform-v2/search-parity.mjs proves both return identical JSON for the test corpus.
// Port rules: integer scores only, explicit tie-breakers, ASCII-only keys after transliteration.
import data from './search-data.json' with { type: 'json' };

/* ------------------------------------------------------------------ types */

export interface CatalogFilm { id: string; title: string; title_te?: string | null; language: string; genres?: string[] }
export interface CatalogCinema { id: string; name: string; search?: string; locality: string; district: string; state?: string; demo?: boolean }
export interface CatalogShow {
  id: string; movie_id: string; theatre_id: string; starts_at: string; language: string; format: string;
  min_price: number; free: number; max_together?: number | null;
}
export interface Catalog { films: CatalogFilm[]; cinemas: CatalogCinema[]; shows: CatalogShow[] }

export type ChipKind = 'date' | 'time' | 'format' | 'language' | 'price' | 'seats' | 'place';
export interface Chip { kind: ChipKind; value: string; label: string; label_te: string; query: string }
export interface Filters {
  date?: string[]; // IST dates YYYY-MM-DD
  time?: { from: number; to: number }; // IST minutes of the day, inclusive
  format?: string;
  language?: string;
  maxPrice?: number;
  seats?: number;
  together?: boolean;
  place?: { name: string; key: string };
}
export interface ParsedQuery { q: string; text: string[]; filters: Filters; chips: Chip[] }

export interface FilmResult { type: 'film'; id: string; title: string; title_te: string | null; language: string; score: number; why: string[]; shows: number }
export interface CinemaResult { type: 'cinema'; id: string; name: string; locality: string; district: string; demo: boolean; score: number; why: string[]; shows: number }
export interface ShowResult {
  type: 'show'; id: string; movie_id: string; title: string; title_te: string | null; theatre_id: string; theatre: string; locality: string;
  starts_at: string; language: string; format: string; min_price: number; free: number; score: number; why: string[];
}
export interface SearchResponse {
  q: string; text: string[]; filters: Filters; chips: Chip[]; relaxed: string[];
  results: (FilmResult | CinemaResult)[]; shows: ShowResult[];
}

export const MAX_QUERY = 200;
export const MAX_RESULTS = 12;
export const MAX_SHOWS = 20;
const IST_MS = 19800000; // +05:30, no daylight saving
const DAY_MS = 86400000;

/* ------------------------------------------------------------------ normalising */

const TE = data.telugu;
const VOWELS = TE.vowels as Record<string, string>;
const SIGNS = TE.signs as Record<string, string>;
const CONS = TE.consonants as Record<string, string>;
const DIGITS = TE.digits as Record<string, string>;

/** Telugu script to a plain Latin spelling; other characters pass through. */
export function transliterate(s: string): string {
  const chars = Array.from(s);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (CONS[c] !== undefined) {
      out += CONS[c];
      const next = chars[i + 1] ?? '';
      if (SIGNS[next] !== undefined) { out += SIGNS[next]; i++; } else if (next === TE.virama) { i++; } else { out += 'a'; }
    } else if (VOWELS[c] !== undefined) {
      out += VOWELS[c];
    } else if (c === TE.anusvara) {
      const next = chars[i + 1] ?? '';
      out += CONS[next] !== undefined && !TE.labial.includes(next) ? 'n' : 'm';
    } else if (c === TE.visarga) {
      out += 'h';
    } else if (DIGITS[c] !== undefined) {
      out += DIGITS[c];
    } else if (SIGNS[c] !== undefined || c === TE.virama || c === '‌' || c === '‍') {
      // stray sign or joiner: drop
    } else {
      out += c;
    }
  }
  return out;
}

/** Spelling-insensitive skeleton of a Latin word: "Kotha Kathalu" and "kota katalu" give the same key. */
export function phonetic(s: string): string {
  let t = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  t = t.replace(/([kgcjtdpb])h/g, '$1').replace(/sh/g, 's');
  t = t.replace(/ee/g, 'i').replace(/oo/g, 'u');
  t = t.replace(/q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 'j').replace(/w/g, 'v').replace(/c/g, 'k').replace(/f/g, 'p').replace(/y$/, 'i');
  t = t.replace(/(.)\1+/g, '$1');
  return t;
}

export function lower(s: string): string {
  return s.toLowerCase();
}

/** Comparison key of one token: transliterate, then phonetic; symbols keep their text. */
export function key(token: string): string {
  const l = lower(token);
  const k = phonetic(transliterate(l));
  return k === '' ? l : k;
}

/** Splits text into tokens; digits and letters separate ("6pm" → "6", "pm") except formats such as "3d", "4dx", "70mm", "4k". */
export function tokenize(s: string): string[] {
  const out: string[] = [];
  for (const piece of s.replace(/(\d) +([mM][mM])\b/g, '$1$2').split(/[ \t\n\r ,;!?()"“”'‘’|]+/)) {
    if (piece === '') continue;
    if (/^(\d[dD][xX]?|\d+[mM][mM]|\d[kK])$/.test(piece)) { out.push(piece); continue; }
    const parts = piece.match(/\d+(?:[:.]\d+)?|\D+/g) ?? [];
    for (const p of parts) out.push(p);
  }
  return out;
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  let prev: number[] = [];
  for (let j = 0; j <= n; j++) prev.push(j);
  for (let i = 1; i <= m; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost));
    }
    prev = cur;
  }
  return prev[n];
}

/** How well a query key matches a name key: 100 same, 85 prefix (typing), 75 one typo, 65 two typos, else 0. */
export function tokenScore(q: string, w: string): number {
  if (q === w) return 100;
  if (q.length >= 3 && w.length > q.length && w.startsWith(q)) return 85;
  if (q.length >= 4 && Math.abs(q.length - w.length) <= 1 && editDistance(q, w) <= 1) return 75;
  if (q.length >= 7 && Math.abs(q.length - w.length) <= 2 && editDistance(q, w) <= 2) return 65;
  return 0;
}

/* ------------------------------------------------------------------ vocabulary */

type Phrases = string[][];
const phrases = (list: string[]): Phrases => list.map((p) => tokenize(p).map(key)).filter((p) => p.length > 0);

const STOP = new Set(data.stopwords.map(key));
const PLACE_STOP = new Set(data.placeStop.map(key));
const D = data.dates;
const T = data.times;
const P = data.price;
const S = data.seats;
const V = {
  today: phrases(D.today), tonight: phrases(D.tonight), tomorrow: phrases(D.tomorrow), dayafter: phrases(D.dayafter), weekend: phrases(D.weekend),
  weekdays: D.weekdays.map(phrases), next: phrases(D.next), this: phrases(D.this), months: D.months.map(phrases), ordinal: phrases(D.ordinal),
  periods: Object.entries(T.periods).map(([name, p]) => ({ name, from: p.from, to: p.to, words: phrases(p.words) })),
  after: phrases(T.after), before: phrases(T.before), at: phrases(T.at), am: phrases(T.am), pm: phrases(T.pm),
  formats: data.formats.map((f) => ({ value: f.value, words: phrases(f.words) })),
  languages: data.languages.map((l) => ({ value: l.value, te: l.te, words: phrases(l.words) })),
  under: phrases(P.under), currency: phrases(P.currency), cheap: phrases(P.cheap),
  seatWords: phrases(S.words), seatFor: phrases(S.for), together: phrases(S.together), couple: phrases(S.couple), family: phrases(S.family),
  numbers: Object.entries(S.numbers as Record<string, number>).map(([w, n]) => ({ k: key(w), n })),
};

/** Length of the longest phrase that matches at position i (0 if none). Single-word phrases of 6+ letters allow one typo. */
function phraseAt(keys: string[], i: number, list: Phrases, fuzzy = true, protect?: Set<string>): number {
  let best = 0;
  for (const p of list) {
    if (p.length <= best || i + p.length > keys.length) continue;
    let ok = true;
    for (let j = 0; j < p.length; j++) {
      if (keys[i + j] !== p[j]) { ok = false; break; }
    }
    if (!ok && fuzzy && p.length === 1 && p[0].length >= 6 && /^[a-z]+$/.test(keys[i]) && !(protect && protect.has(keys[i]))
      && Math.abs(keys[i].length - p[0].length) <= 1 && editDistance(keys[i], p[0]) <= 1) ok = true;
    if (ok) best = p.length;
  }
  return best;
}

/* ------------------------------------------------------------------ labels */

const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_TE = ['ఆది', 'సోమ', 'మంగళ', 'బుధ', 'గురు', 'శుక్ర', 'శని'];
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n: number): string { return n < 10 ? '0' + n : String(n); }

/** IST day number (days since 1970-01-01 in India) for an epoch time in ms. */
export function istDay(ms: number): number { return Math.floor((ms + IST_MS) / DAY_MS); }

export function dayToDate(day: number): string {
  const d = new Date(day * DAY_MS);
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}
function dateParts(day: number): { y: number; m: number; d: number; w: number } {
  const d = new Date(day * DAY_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: ((day % 7) + 11) % 7 };
}
function dayFromDate(y: number, m: number, d: number): number { return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS); }

function dayLabel(day: number, today: number): [string, string] {
  if (day === today) return ['Today', 'ఈరోజు'];
  if (day === today + 1) return ['Tomorrow', 'రేపు'];
  const p = dateParts(day);
  return [WEEKDAY_EN[p.w] + ' ' + p.d + ' ' + MONTH_EN[p.m - 1], WEEKDAY_TE[p.w] + ' ' + p.d + '/' + p.m];
}

function clock(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + pad2(m) + (h < 12 ? ' am' : ' pm');
}

/* ------------------------------------------------------------------ places */

interface Place { key: string; name: string; te: string }

/** Every town and district in the catalogue plus the alias list, keyed by the joined key of their words. */
export function placeIndex(catalog: Catalog): Map<string, Place> {
  const index = new Map<string, Place>();
  const te = new Map<string, string>();
  for (const p of data.places) te.set(joinKey(p.name), p.te);
  const add = (k: string, name: string) => {
    if (k.length < 3 || index.has(k)) return;
    index.set(k, { key: k, name, te: te.get(k) ?? name });
  };
  for (const p of data.places) {
    const canonical = joinKey(p.name);
    add(canonical, p.name);
    const target = index.get(canonical) as Place;
    for (const a of [...p.aliases, p.te]) {
      const k = joinKey(a);
      if (k.length >= 2 && !index.has(k)) index.set(k, target);
    }
  }
  for (const c of catalog.cinemas) {
    add(joinKey(c.locality), c.locality);
    add(joinKey(c.district), c.district);
    for (const w of tokenize(c.district)) {
      const k = key(w);
      if (k.length >= 5 && !PLACE_STOP.has(k) && /^[a-z]+$/.test(k)) add(k, w);
    }
  }
  return index;
}

function joinKey(s: string): string { return tokenize(s).map(key).join(''); }

function cinemaInPlace(c: CatalogCinema, place: string): boolean {
  if (joinKey(c.locality) === place || joinKey(c.district) === place) return true;
  const words = tokenize(c.district).map(key);
  return words.includes(place);
}

/* ------------------------------------------------------------------ parser */

/** Words that belong to film titles: never read as a place or a fuzzy keyword ("kota" is a town and a film word). */
function filmWords(catalog: Catalog): Set<string> {
  const out = new Set<string>();
  for (const f of catalog.films) for (const w of [...tokenize(f.title), ...tokenize(f.title_te ?? '')]) out.add(key(w));
  return out;
}

function numberAt(lowerTokens: string[], keys: string[], i: number): number | null {
  if (i >= keys.length) return null;
  if (/^\d+$/.test(lowerTokens[i])) return Number(lowerTokens[i]);
  for (const n of V.numbers) if (n.k === keys[i]) return n.n;
  return null;
}

/** Hour (and minutes) token such as "6", "18", "6:30", "6.30" → minutes since midnight before am/pm. */
function clockAt(lowerTokens: string[], i: number): number | null {
  if (i >= lowerTokens.length) return null;
  const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(lowerTokens[i]);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 24 || min > 59) return null;
  return h * 60 + min;
}

/** Reads a clock time at i with an optional am/pm after it; returns [minutes, tokens used, explicit am/pm]. */
function timeAt(lowerTokens: string[], keys: string[], i: number): [number, number, boolean] | null {
  const base = clockAt(lowerTokens, i);
  if (base === null) return null;
  let h = Math.floor(base / 60);
  const m = base % 60;
  const am = phraseAt(keys, i + 1, V.am, false);
  const pm = am ? 0 : phraseAt(keys, i + 1, V.pm, false);
  if (am) { if (h === 12) h = 0; return [h * 60 + m, 1 + am, true]; }
  if (pm) { if (h < 12) h += 12; return [h * 60 + m, 1 + pm, true]; }
  // Cinema context: "after 6" means 6 pm; 9 to 11 stay morning shows.
  if (h >= 1 && h <= 8) h += 12;
  return [Math.min(h, 24) * 60 + m, 1, false];
}

export function parseQuery(q: string, catalog: Catalog, nowMs: number): ParsedQuery {
  const query = q.slice(0, MAX_QUERY);
  const raw = tokenize(query);
  const low = raw.map(lower);
  const keys = low.map(key);
  const used: boolean[] = raw.map(() => false);
  const filters: Filters = {};
  const chips: Chip[] = [];
  const chipTokens: number[][] = [];
  const today = istDay(nowMs);
  const prep = prepare(catalog);
  const protect = prep.protect;
  const places = prep.places;

  const take = (from: number, count: number, kind: ChipKind, value: string, label: string, labelTe: string) => {
    const idx: number[] = [];
    for (let j = from; j < from + count; j++) { used[j] = true; idx.push(j); }
    const existing = chips.findIndex((c) => c.kind === kind);
    if (existing >= 0) {
      chips[existing] = { kind, value, label, label_te: labelTe, query: '' };
      chipTokens[existing] = chipTokens[existing].concat(idx);
    } else {
      chips.push({ kind, value, label, label_te: labelTe, query: '' });
      chipTokens.push(idx);
    }
  };
  const setDays = (days: number[], from: number, count: number, label: [string, string]) => {
    filters.date = days.map(dayToDate);
    take(from, count, 'date', filters.date.join(','), label[0], label[1]);
  };
  const setTime = (from: number, to: number, start: number, count: number, label: string, labelTe: string) => {
    filters.time = { from, to };
    take(start, count, 'time', from + '-' + to, label, labelTe);
  };
  const setSeats = (n: number, start: number, count: number) => {
    filters.seats = Math.max(1, Math.min(10, n));
    const together = filters.together === true;
    const label = together ? filters.seats + ' seats together' : filters.seats + (filters.seats === 1 ? ' seat' : ' seats');
    const labelTe = filters.seats + ' సీట్లు' + (together ? ' పక్కపక్కనే' : '');
    take(start, count, 'seats', filters.seats + (together ? '+together' : ''), label, labelTe);
  };

  let i = 0;
  while (i < raw.length) {
    let n = 0;
    // Dates.
    if ((n = phraseAt(keys, i, V.dayafter, true, protect))) { setDays([today + 2], i, n, dayLabel(today + 2, today)); i += n; continue; }
    if ((n = phraseAt(keys, i, V.tonight, true, protect))) {
      setDays([today], i, n, ['Today', 'ఈరోజు']);
      setTime(1080, 1439, i, n, 'Tonight', 'ఈ రాత్రి');
      i += n; continue;
    }
    if ((n = phraseAt(keys, i, V.today, true, protect))) { setDays([today], i, n, ['Today', 'ఈరోజు']); i += n; continue; }
    if ((n = phraseAt(keys, i, V.tomorrow, true, protect))) { setDays([today + 1], i, n, ['Tomorrow', 'రేపు']); i += n; continue; }
    {
      const lead = phraseAt(keys, i, V.next, false) || phraseAt(keys, i, V.this, false);
      const isNext = phraseAt(keys, i, V.next, false) > 0;
      const w0 = lead ? i + lead : i;
      let wk = -1;
      let wn = 0;
      for (let w = 0; w < 7; w++) {
        const len = phraseAt(keys, w0, V.weekdays[w], true, protect);
        if (len > wn) { wn = len; wk = w; }
      }
      if (wk >= 0) {
        const tw = dateParts(today).w;
        let delta = (wk - tw + 7) % 7;
        if (isNext && delta === 0) delta = 7;
        setDays([today + delta], i, lead + wn, dayLabel(today + delta, today));
        i += lead + wn; continue;
      }
      const we = phraseAt(keys, w0, V.weekend, true, protect);
      if (we) {
        const tw = dateParts(today).w;
        const days = tw === 0 ? [today] : tw === 6 ? [today, today + 1] : [today + (6 - tw), today + (7 - tw)];
        const p = dateParts(days[0]);
        setDays(days, i, lead + we, ['Weekend', 'వీకెండ్ ' + p.d + '/' + p.m]);
        i += lead + we; continue;
      }
    }
    // "7 dec", "7th december", "dec 7".
    {
      let day = -1;
      let month = -1;
      let len = 0;
      const d1 = /^\d{1,2}$/.test(low[i]) ? Number(low[i]) : -1;
      if (d1 >= 1 && d1 <= 31) {
        let j = i + 1;
        if (phraseAt(keys, j, V.ordinal, false)) j++;
        for (let mo = 0; mo < 12; mo++) if (phraseAt(keys, j, V.months[mo], false)) { month = mo + 1; day = d1; len = j + 1 - i; break; }
      }
      if (month < 0) {
        for (let mo = 0; mo < 12; mo++) {
          if (phraseAt(keys, i, V.months[mo], false) && i + 1 < raw.length && /^\d{1,2}$/.test(low[i + 1])) {
            const d2 = Number(low[i + 1]);
            if (d2 >= 1 && d2 <= 31) { month = mo + 1; day = d2; len = 2; if (phraseAt(keys, i + 2, V.ordinal, false)) len = 3; }
            break;
          }
        }
      }
      if (month > 0) {
        const p = dateParts(today);
        let target = dayFromDate(p.y, month, day);
        if (target < today - 31) target = dayFromDate(p.y + 1, month, day);
        setDays([target], i, len, dayLabel(target, today));
        i += len; continue;
      }
    }
    // Times: "after 6 pm", "before 3", "at 9:30 pm", "6 pm", "6 తర్వాత", periods.
    {
      const after = phraseAt(keys, i, V.after, false);
      const before = after ? 0 : phraseAt(keys, i, V.before, false);
      const at = after || before ? 0 : phraseAt(keys, i, V.at, false);
      const lead = after || before || at;
      const t = timeAt(low, keys, i + lead);
      const nextIsSeat = t ? phraseAt(keys, i + lead + t[1], V.seatWords, false) > 0 : false;
      if (t && !nextIsSeat && (lead || t[2])) {
        const [min, used2] = t;
        if (after) setTime(min, 1439, i, lead + used2, 'After ' + clock(min), clock(min) + ' తర్వాత');
        else if (before) setTime(0, min, i, lead + used2, 'Before ' + clock(min), clock(min) + ' ముందు');
        else setTime(min, Math.min(1439, min + 59), i, lead + used2, 'At ' + clock(min), clock(min) + ' కి');
        i += lead + used2; continue;
      }
      if (!lead && t && !nextIsSeat) {
        // Telugu order: "6 తర్వాత" / "6 pm tarvata" / "9 ముందు".
        const post = i + t[1];
        const pa = phraseAt(keys, post, V.after, false);
        const pb = pa ? 0 : phraseAt(keys, post, V.before, false);
        if (pa || pb) {
          const min = t[0];
          if (pa) setTime(min, 1439, i, t[1] + pa, 'After ' + clock(min), clock(min) + ' తర్వాత');
          else setTime(0, min, i, t[1] + pb, 'Before ' + clock(min), clock(min) + ' ముందు');
          i += t[1] + pa + pb; continue;
        }
      }
      let pn = 0;
      let period: { name: string; from: number; to: number } | null = null;
      for (const p of V.periods) {
        const len = phraseAt(keys, i, p.words, true, protect);
        if (len > pn) { pn = len; period = p; }
      }
      if (period) {
        const te: Record<string, string> = { morning: 'ఉదయం', afternoon: 'మధ్యాహ్నం', evening: 'సాయంత్రం', night: 'రాత్రి' };
        const en = period.name[0].toUpperCase() + period.name.slice(1);
        setTime(period.from, period.to, i, pn, en + ' (' + clock(period.from) + '–' + clock(period.to + 1 === 1440 ? 1439 : period.to + 1) + ')', te[period.name]);
        i += pn; continue;
      }
    }
    // Format.
    {
      let fn = 0;
      let fv = '';
      for (const f of V.formats) {
        const len = phraseAt(keys, i, f.words, true, protect);
        if (len > fn) { fn = len; fv = f.value; }
      }
      if (fn) { filters.format = fv; take(i, fn, 'format', fv, fv, fv); i += fn; continue; }
    }
    // Language.
    {
      let ln = 0;
      let lang: { value: string; te: string } | null = null;
      for (const l of V.languages) {
        const len = phraseAt(keys, i, l.words, true, protect);
        if (len > ln) { ln = len; lang = l; }
      }
      if (lang) { filters.language = lang.value; take(i, ln, 'language', lang.value, lang.value, lang.te); i += ln; continue; }
    }
    // Price: "under 200", "below ₹200", "₹200", "200 rs", "200 లోపు", "cheap".
    {
      const u = phraseAt(keys, i, V.under, false);
      let j = i + u;
      const cur = phraseAt(keys, j, V.currency, false);
      j += cur;
      const amount = /^\d{2,4}$/.test(low[j] ?? '') ? Number(low[j]) : -1;
      if (amount >= 0) {
        const after = phraseAt(keys, j + 1, V.currency, false);
        const post = phraseAt(keys, j + 1 + after, V.under, false);
        if (u || cur || after || post) {
          filters.maxPrice = amount;
          const len = j + 1 + after + post - i;
          take(i, len, 'price', String(amount), 'Under ₹' + amount, '₹' + amount + ' లోపు');
          i += len; continue;
        }
      }
      const ch = phraseAt(keys, i, V.cheap, true, protect);
      if (ch) {
        filters.maxPrice = P.cheapMax;
        take(i, ch, 'price', String(P.cheapMax), 'Under ₹' + P.cheapMax, '₹' + P.cheapMax + ' లోపు');
        i += ch; continue;
      }
    }
    // Seats: "4 seats", "for 4", "family of 4", "couple", "together".
    {
      const tg = phraseAt(keys, i, V.together, true, protect);
      if (tg) {
        filters.together = true;
        setSeats(filters.seats ?? 2, i, tg);
        i += tg; continue;
      }
      const cp = phraseAt(keys, i, V.couple, true, protect);
      if (cp) { filters.together = true; setSeats(2, i, cp); i += cp; continue; }
      const lead = phraseAt(keys, i, V.seatFor, false);
      const num = numberAt(low, keys, i + lead);
      if (num !== null && num >= 1 && num <= 10) {
        const sw = phraseAt(keys, i + lead + 1, V.seatWords, true, protect);
        if (lead || sw) {
          const tg2 = phraseAt(keys, i + lead + 1 + sw, V.together, true, protect);
          if (tg2) filters.together = true;
          setSeats(num, i, lead + 1 + sw + tg2);
          i += lead + 1 + sw + tg2; continue;
        }
      }
      const fam = phraseAt(keys, i, V.family, false);
      if (fam && numberAt(low, keys, i + 1) === null) { setSeats(filters.seats ?? 4, i, fam); i += fam; continue; }
    }
    // Places: longest window of up to three words whose joined key is a known town, district or alias.
    {
      let found: Place | null = null;
      let fl = 0;
      for (let w = Math.min(3, raw.length - i); w >= 1 && !found; w--) {
        let k = '';
        for (let j = i; j < i + w; j++) k += keys[j];
        if (w === 1 && protect.has(k)) continue;
        const hit = places.get(k);
        if (hit) { found = hit; fl = w; }
      }
      if (!found && keys[i].length >= 5 && /^[a-z]+$/.test(keys[i]) && !protect.has(keys[i]) && !STOP.has(keys[i])) {
        // One typo in a longer place name ("vijayawda"), never for film-title words.
        let best: Place | null = null;
        for (const [k, p] of places) {
          if (k.length >= 5 && /^[a-z]+$/.test(k) && Math.abs(k.length - keys[i].length) <= 1 && editDistance(k, keys[i]) <= 1) {
            if (!best || k < best.key) best = p;
          }
        }
        if (best) { found = best; fl = 1; }
      }
      if (found) {
        filters.place = { name: found.name, key: found.key };
        take(i, fl, 'place', found.name, found.name, found.te);
        i += fl; continue;
      }
    }
    i++;
  }

  const text: string[] = [];
  for (let j = 0; j < raw.length; j++) {
    if (used[j]) continue;
    const k = keys[j];
    if (STOP.has(k) || !/[a-z0-9]/.test(k)) continue;
    if (/^\d+$/.test(k) && k.length < 3) continue;
    text.push(k);
  }
  for (let c = 0; c < chips.length; c++) {
    const drop = new Set(chipTokens[c]);
    chips[c].query = raw.filter((_, j) => !drop.has(j)).join(' ');
  }
  return { q: query, text, filters, chips };
}

/* ------------------------------------------------------------------ matching and ranking */

interface Words { strong: string[]; te: string[]; weak: string[] }

function words(s: string): string[] {
  const out: string[] = [];
  for (const t of tokenize(s)) {
    const k = key(t);
    if (/[a-z0-9]/.test(k) && !out.includes(k)) out.push(k);
  }
  return out;
}
function withoutStop(list: string[]): string[] {
  const kept = list.filter((w) => !STOP.has(w));
  return kept.length ? kept : list;
}

interface TextMatch { score: number; why: string[] }

/** Scores the free-text words of the query against a name. Strong words count fully, weak (address, genre) half. */
function matchText(text: string[], w: Words): TextMatch {
  if (!text.length) return { score: 0, why: [] };
  let sum = 0;
  let best = 0;
  let matched = 0;
  const hitStrong = new Set<string>();
  const hitTe = new Set<string>();
  const why: string[] = [];
  for (const q of text) {
    let s = 0;
    let src = '';
    let hit = '';
    for (const x of w.strong) { const v = tokenScore(q, x); if (v > s) { s = v; src = 'name'; hit = x; } }
    for (const x of w.te) { const v = tokenScore(q, x); if (v > s) { s = v; src = 'te'; hit = x; } }
    for (const x of w.weak) { const v = Math.floor(tokenScore(q, x) / 2); if (v > s) { s = v; src = 'weak'; hit = x; } }
    // Words typed without spaces: "kothakathalu".
    let joined = '';
    if (w.strong.length >= 2) { const v = tokenScore(q, w.strong.join('')); if (v > s) { s = v; src = 'name'; hit = ''; joined = 'name'; } }
    if (w.te.length >= 2) { const v = tokenScore(q, w.te.join('')); if (v > s) { s = v; src = 'te'; hit = ''; joined = 'te'; } }
    if (s > 0) {
      matched++;
      if (joined === 'name') for (const x of w.strong) hitStrong.add(x);
      else if (joined === 'te') for (const x of w.te) hitTe.add(x);
      else if (src === 'name') hitStrong.add(hit);
      else if (src === 'te') hitTe.add(hit);
      const reason = src === 'weak' ? 'address' : s < 100 && s !== 85 ? 'spelling' : src === 'te' ? 'title_te' : 'name';
      if (!why.includes(reason)) why.push(reason);
    }
    sum += s;
    if (s > best) best = s;
  }
  if (best < 50) return { score: 0, why: [] };
  const cover = Math.max(
    w.strong.length ? Math.floor((30 * hitStrong.size) / w.strong.length) : 0,
    w.te.length ? Math.floor((30 * hitTe.size) / w.te.length) : 0,
  );
  const all = matched === text.length ? 20 : 0;
  return { score: Math.floor(sum / text.length) + cover + all, why };
}

function showDay(s: CatalogShow): number { return istDay(Date.parse(s.starts_at)); }
function showMinute(s: CatalogShow): number { return Math.floor(((Date.parse(s.starts_at) + IST_MS) % DAY_MS) / 60000); }

const SHOW_FILTERS = ['format', 'time', 'price', 'seats', 'date', 'language', 'place'] as const;

function showPasses(s: CatalogShow, f: Filters, cinemaOk: (id: string) => boolean): boolean {
  if (f.date && !f.date.includes(dayToDate(showDay(s)))) return false;
  if (f.time) { const m = showMinute(s); if (m < f.time.from || m > f.time.to) return false; }
  if (f.format && !s.format.toUpperCase().includes(f.format.toUpperCase())) return false;
  if (f.language && s.language !== f.language) return false;
  if (f.maxPrice !== undefined && s.min_price > f.maxPrice) return false;
  if (f.seats !== undefined) {
    if (f.together && s.max_together !== undefined && s.max_together !== null) { if (s.max_together < f.seats) return false; }
    else if (s.free < f.seats) return false;
  }
  if (f.place && !cinemaOk(s.theatre_id)) return false;
  return true;
}

function hasShowFilter(f: Filters): boolean {
  return f.date !== undefined || f.time !== undefined || f.format !== undefined || f.maxPrice !== undefined || f.seats !== undefined;
}

function filterWhy(f: Filters): string[] {
  const out: string[] = [];
  if (f.place) out.push('place');
  if (f.language) out.push('language');
  if (f.format) out.push('format');
  if (f.date) out.push('date');
  if (f.time) out.push('time');
  if (f.maxPrice !== undefined) out.push('price');
  if (f.seats !== undefined) out.push(f.together ? 'together' : 'seats');
  return out;
}

function cmpStr(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }

/**
 * IDs of upcoming shows that pass every filter except the seat count: the API computes "max_together"
 * (longest block of free seats side by side) for these before calling search().
 */
export function togetherCandidates(parsed: ParsedQuery, catalog: Catalog, nowMs: number, limit = 80): string[] {
  if (!parsed.filters.together) return [];
  const f: Filters = { ...parsed.filters };
  delete f.seats;
  delete f.together;
  const inPlace = placeChecker(catalog, f);
  return catalog.shows
    .filter((s) => Date.parse(s.starts_at) > nowMs && showPasses(s, f, inPlace))
    .sort((a, b) => cmpStr(a.starts_at, b.starts_at) || cmpStr(a.id, b.id))
    .slice(0, limit)
    .map((s) => s.id);
}

function placeChecker(catalog: Catalog, f: Filters): (id: string) => boolean {
  const ok = new Set<string>();
  if (f.place) for (const c of catalog.cinemas) if (cinemaInPlace(c, f.place.key)) ok.add(c.id);
  return (id) => ok.has(id);
}

interface Prepared { protect: Set<string>; places: Map<string, Place>; films: Map<string, Words>; cinemas: Map<string, Words>; source: CatalogFilm[] }
// Keyed by the cinema list, so a catalogue copied with new show data (max_together) reuses the word lists.
const PREPARED = new WeakMap<object, Prepared>();

/** Word lists and the place index of a catalogue, computed once per catalogue object. */
export function prepare(catalog: Catalog): Prepared {
  const cached = PREPARED.get(catalog.cinemas);
  if (cached && cached.source === catalog.films) return cached;
  const films = new Map<string, Words>();
  for (const film of catalog.films) {
    films.set(film.id, { strong: withoutStop(words(film.title)), te: withoutStop(words(film.title_te ?? '')), weak: words((film.genres ?? []).join(' ')) });
  }
  const cinemas = new Map<string, Words>();
  for (const c of catalog.cinemas) {
    const strong = withoutStop(words(c.name));
    const all = words(c.search ?? c.name + ' ' + c.locality + ' ' + c.district);
    cinemas.set(c.id, { strong, te: [], weak: all.filter((x) => !strong.includes(x)) });
  }
  const prep = { protect: filmWords(catalog), places: placeIndex(catalog), films, cinemas, source: catalog.films };
  PREPARED.set(catalog.cinemas, prep);
  return prep;
}

function run(parsed: ParsedQuery, catalog: Catalog, nowMs: number, f: Filters) {
  const prep = prepare(catalog);
  const text = parsed.text;
  const inPlace = placeChecker(catalog, f);
  const upcoming = catalog.shows.filter((s) => Date.parse(s.starts_at) > nowMs);
  const passing = upcoming.filter((s) => showPasses(s, f, inPlace));
  const showFilter = hasShowFilter(f);
  const fWhy = filterWhy(f);
  const filmShows = new Map<string, number>();
  const cinemaShows = new Map<string, number>();
  const anyShows = new Set<string>();
  for (const s of upcoming) anyShows.add(s.theatre_id);
  for (const s of passing) {
    filmShows.set(s.movie_id, (filmShows.get(s.movie_id) ?? 0) + 1);
    cinemaShows.set(s.theatre_id, (cinemaShows.get(s.theatre_id) ?? 0) + 1);
  }

  const filmText = new Map<string, number>();
  const films: FilmResult[] = [];
  for (const film of catalog.films) {
    const w = prep.films.get(film.id) as Words;
    const m = matchText(text, w);
    if (text.length && m.score === 0) continue;
    filmText.set(film.id, m.score);
    const n = filmShows.get(film.id) ?? 0;
    if (f.language && film.language !== f.language) continue;
    if ((showFilter || f.place) && n === 0) continue;
    if (!text.length && !showFilter && !f.place && !f.language) continue;
    const score = text.length ? m.score : (f.language && !f.place ? 65 : 55) + Math.min(n, 20);
    films.push({ type: 'film', id: film.id, title: film.title, title_te: film.title_te ?? null, language: film.language, score, why: m.why.concat(fWhy.filter((x) => x !== 'place' || n > 0)), shows: n });
  }

  const cinemaText = new Map<string, number>();
  const cinemas: CinemaResult[] = [];
  const cinemaById = new Map<string, CatalogCinema>();
  for (const c of catalog.cinemas) {
    cinemaById.set(c.id, c);
    let m: TextMatch = { score: 0, why: [] };
    if (text.length) {
      m = matchText(text, prep.cinemas.get(c.id) as Words);
      if (m.score === 0) continue;
      cinemaText.set(c.id, m.score);
    }
    if (f.place && !inPlace(c.id)) continue;
    const n = cinemaShows.get(c.id) ?? 0;
    if ((showFilter || f.language) && n === 0) continue;
    if (!text.length && !showFilter && !f.place && !f.language) continue;
    const has = anyShows.has(c.id);
    const bonus = (has ? 5 : 0) + (c.demo ? 3 : 0);
    const score = (text.length ? m.score : 60 + Math.min(n, 20)) + bonus;
    cinemas.push({ type: 'cinema', id: c.id, name: c.name, locality: c.locality, district: c.district, demo: c.demo === true, score, why: m.why.concat(fWhy), shows: n });
  }

  const results: (FilmResult | CinemaResult)[] = [...films, ...cinemas];
  results.sort((a, b) => b.score - a.score || (a.type === b.type ? 0 : a.type === 'film' ? -1 : 1)
    || cmpStr(a.type === 'film' ? a.title : a.name, b.type === 'film' ? b.title : b.name) || cmpStr(a.id, b.id));

  const shows: ShowResult[] = [];
  const filmById = new Map<string, CatalogFilm>();
  for (const film of catalog.films) filmById.set(film.id, film);
  for (const s of passing) {
    const film = filmById.get(s.movie_id);
    const c = cinemaById.get(s.theatre_id);
    if (!film || !c) continue;
    if (f.language && film.language !== f.language) continue;
    let score = 0;
    const why: string[] = [];
    if (text.length) {
      const ft = filmText.get(film.id) ?? 0;
      const ct = cinemaText.get(c.id) ?? 0;
      if (ft === 0 && ct === 0) continue;
      score = ft + ct;
      if (ft) why.push('film');
      if (ct) why.push('cinema');
    } else if (!showFilter && !f.place && !f.language) {
      continue;
    }
    shows.push({
      type: 'show', id: s.id, movie_id: s.movie_id, title: film.title, title_te: film.title_te ?? null, theatre_id: c.id, theatre: c.name,
      locality: c.locality, starts_at: s.starts_at, language: s.language, format: s.format, min_price: s.min_price, free: s.free, score, why: why.concat(fWhy),
    });
  }
  shows.sort((a, b) => b.score - a.score || cmpStr(a.starts_at, b.starts_at) || cmpStr(a.id, b.id));
  return { results: results.slice(0, MAX_RESULTS), shows: shows.slice(0, MAX_SHOWS) };
}

/**
 * Parses the query and ranks films, cinemas and shows. When the filters leave nothing, filters are relaxed one at a
 * time (format, time, price, seats, date, language, place) and `relaxed` lists what was dropped, so the customer
 * always gets the closest honest answer ("No IMAX near Kadapa – showing other formats").
 */
export function search(q: string, catalog: Catalog, nowMs: number, parsedIn?: ParsedQuery): SearchResponse {
  const parsed = parsedIn ?? parseQuery(q, catalog, nowMs);
  const f: Filters = { ...parsed.filters };
  const relaxed: string[] = [];
  let out = run(parsed, catalog, nowMs, f);
  const empty = parsed.text.length === 0 && Object.keys(parsed.filters).length === 0;
  if (!empty) {
    for (const k of SHOW_FILTERS) {
      if (out.results.length > 0) break;
      if (k === 'price') { if (f.maxPrice === undefined) continue; delete f.maxPrice; }
      else if (k === 'seats') { if (f.seats === undefined) continue; delete f.seats; delete f.together; }
      else { if (f[k] === undefined) continue; delete f[k]; }
      relaxed.push(k);
      out = run(parsed, catalog, nowMs, f);
    }
  }
  return { q: parsed.q, text: parsed.text, filters: parsed.filters, chips: parsed.chips, relaxed, results: out.results, shows: out.shows };
}

/** Longest block of free seats side by side (no aisle or gap between them) in any row of a layout. */
export function maxTogether(layout: { rows: { positions: { kind: string; key?: string }[] }[] }, isFree: (key: string) => boolean): number {
  let best = 0;
  for (const row of layout.rows) {
    let run = 0;
    for (const p of row.positions) {
      if (p.kind === 'seat' && p.key !== undefined && isFree(p.key)) { run++; if (run > best) best = run; } else run = 0;
    }
  }
  return best;
}
