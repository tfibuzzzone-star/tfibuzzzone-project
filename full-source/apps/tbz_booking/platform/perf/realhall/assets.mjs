// RH-06 · Real Hall View: finds the halls and their splat files, and checks the file-size budgets
// (platform/docs/REAL-HALL-VIEW.md sections 2 and 7) without opening a browser.
//
// Sources, read independently of the viewer code:
//   - every halls/<screen-id>/manifest.json in the repository (repository root, platform/, platform/app/…);
//   - platform/app/src/lib/halls.ts once it exists (imported with Node's type stripping; URLs scraped as a fallback).
// Each splat reference (.spz, .splat, .ply) is classed as "coarse" when its key path or file name says
// coarse / preview / low, otherwise "full". Stills (.webp/.jpg/.png) are checked against the 60 KB still budget.
// A local path is measured with stat(); an http(s) URL with HEAD (Content-Length), falling back to a full GET.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const platformDir = fileURLToPath(new URL('../../', import.meta.url));
export const repoDir = resolve(platformDir, '..');
export const hallsTs = join(platformDir, 'app/src/lib/halls.ts');

export const SIZE_BUDGETS = { full: 6_000_000, detail: 2_000_000, coarse: 400_000, still: 60 * 1024 };
const SPLAT = /\.(spz|splat|ply|ksplat)(\?.*)?$/i;
const STILL = /\.(webp|jpe?g|png|avif)(\?.*)?$/i;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-perf', 'test-results', 'playwright-report', '.expo', 'results']);

/** All halls/<id>/manifest.json files under the repository. */
export function findManifests(root = repoDir, depth = 0, out = []) {
  if (depth > 6) return out;
  let entries;
  try { entries = readdirSync(root, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
    const dir = join(root, e.name);
    if (e.name === 'halls') {
      for (const hall of readdirSync(dir, { withFileTypes: true })) {
        const file = join(dir, hall.name, 'manifest.json');
        if (hall.isDirectory() && existsSync(file)) out.push(file);
      }
    } else findManifests(dir, depth + 1, out);
  }
  return out;
}

/** Walks a JSON value and returns every string that names a splat or still file, with its key path. */
export function fileRefs(value, path = []) {
  const refs = [];
  if (typeof value === 'string') {
    if (SPLAT.test(value)) refs.push({ ref: value, path: path.join('.'), kind: classify(path, value) });
    else if (STILL.test(value)) refs.push({ ref: value, path: path.join('.'), kind: 'still' });
  } else if (Array.isArray(value)) value.forEach((v, i) => refs.push(...fileRefs(v, [...path, String(i)])));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) refs.push(...fileRefs(v, [...path, k]));
  return refs;
}
// A "fallback" (same level in another format, e.g. .splat when SPZ cannot be decoded) is reported, not budgeted.
const classify = (path, ref) => (path.includes('fallback') ? 'fallback'
  : /coarse|preview|low|lod1|small/i.test(`${path.join('.')} ${ref.split('/').pop()}`) ? 'coarse' : /detail|medium/i.test(`${path.join('.')} ${ref.split('/').pop()}`) ? 'detail' : 'full');

/** Declared byte counts next to a reference (e.g. { url, bytes }) are reported too, but the measured size decides. */
function declaredBytes(manifest, path) {
  const keys = path.split('.');
  let node = manifest;
  for (const k of keys.slice(0, -1)) node = node?.[k];
  const n = node?.bytes ?? node?.size ?? node?.sizeBytes;
  return Number.isFinite(n) ? n : undefined;
}

/** Halls found in manifests and in halls.ts, each with its file references. */
export async function discoverHalls() {
  const halls = [];
  for (const file of findManifests()) {
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    const id = manifest.screenId ?? manifest.screen_id ?? manifest.id ?? dirname(file).split('/').pop();
    halls.push({ id, source: relative(repoDir, file), base: dirname(file), manifest,
      refs: fileRefs(manifest).map((r) => ({ ...r, declared: declaredBytes(manifest, r.path) })) });
  }
  if (existsSync(hallsTs)) {
    let registry = null;
    try {
      const mod = await import(pathToFileURL(hallsTs).href);
      registry = mod.HALLS ?? mod.halls ?? mod.default ?? mod;
    } catch (e) { registry = null; console.log(`halls.ts could not be imported directly (${e.message.split('\n')[0]}); scraping URLs instead.`); }
    const refs = registry ? fileRefs(JSON.parse(JSON.stringify(registry))) : scrapeRefs(readFileSync(hallsTs, 'utf8'));
    for (const r of refs) {
      // halls.ts usually only points at a manifest's files; attach unknown references to a pseudo hall.
      const known = halls.some((h) => h.refs.some((x) => x.ref === r.ref));
      if (!known) {
        let h = halls.find((x) => x.source === 'platform/app/src/lib/halls.ts');
        if (!h) halls.push(h = { id: 'halls.ts', source: 'platform/app/src/lib/halls.ts', base: dirname(hallsTs), manifest: null, refs: [] });
        h.refs.push(r);
      }
    }
  }
  return halls;
}
const scrapeRefs = (src) => [...src.matchAll(/['"`]([^'"`\s]+\.(?:spz|splat|ply|ksplat|webp|jpe?g|png|avif)(?:\?[^'"`\s]*)?)['"`]/gi)]
  .map((m) => ({ ref: m[1], path: 'halls.ts', kind: STILL.test(m[1]) ? 'still' : classify([], m[1]) }));

/** Measured size in bytes of a reference: local file (relative to the manifest, the repo, or the web export) or URL. */
export async function measure(ref, base) {
  if (/^https?:\/\//i.test(ref)) {
    try {
      const head = await fetch(ref, { method: 'HEAD', redirect: 'follow' });
      const len = Number(head.headers.get('content-length'));
      if (head.ok && len > 0) return { bytes: len, how: 'HEAD' };
    } catch {}
    const res = await fetch(ref, { redirect: 'follow' });
    if (!res.ok) throw new Error(`GET ${ref} → HTTP ${res.status}`);
    return { bytes: (await res.arrayBuffer()).byteLength, how: 'GET' };
  }
  const clean = ref.replace(/\?.*$/, '');
  const candidates = isAbsolute(clean)
    ? [clean, join(repoDir, clean), join(platformDir, clean), join(platformDir, 'app/public', clean)]
    : [resolve(base, clean), join(repoDir, clean), join(platformDir, clean), join(platformDir, 'app/public', clean), join(platformDir, 'app', clean)];
  for (const c of candidates) if (existsSync(c) && statSync(c).isFile()) return { bytes: statSync(c).size, how: `file ${relative(repoDir, c)}` };
  throw new Error(`file not found: ${ref} (looked in ${candidates.map((c) => relative(repoDir, c)).join(', ')})`);
}

/** Size check for every hall: returns rows { hall, kind, ref, bytes, budget, pass, how, error? }. */
export async function checkSizes(halls) {
  const rows = [];
  for (const hall of halls) {
    const kinds = new Set(hall.refs.map((r) => r.kind));
    for (const r of hall.refs) {
      const budget = SIZE_BUDGETS[r.kind];
      try {
        const m = await measure(r.ref, hall.base);
        rows.push({ hall: hall.id, kind: r.kind, ref: r.ref, path: r.path, bytes: m.bytes, declared: r.declared, budget, pass: budget == null || m.bytes <= budget, how: m.how });
      } catch (e) {
        rows.push({ hall: hall.id, kind: r.kind, ref: r.ref, path: r.path, bytes: NaN, budget, pass: r.kind === 'fallback', error: e.message });
      }
    }
    // Every hall with a capture needs both levels (section 2: coarse preview first, then full detail).
    if (hall.manifest) for (const need of (hall.manifest.files?.detail ? ['full', 'detail', 'coarse'] : ['full', 'coarse'])) if (!kinds.has(need)) {
      rows.push({ hall: hall.id, kind: need, ref: '(none in manifest)', bytes: NaN, budget: SIZE_BUDGETS[need], pass: false, error: `no ${need} splat file listed in ${hall.source}` });
    }
  }
  return rows;
}

export const mb = (b) => (Number.isFinite(b) ? `${(b / 1024 / 1024).toFixed(2)} MB` : '–');
export const kb = (b) => (Number.isFinite(b) ? `${(b / 1024).toFixed(1)} KB` : '–');
