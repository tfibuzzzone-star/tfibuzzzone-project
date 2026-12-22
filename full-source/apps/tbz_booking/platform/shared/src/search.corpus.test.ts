// G-07 target: 95% of test queries return the intended film or cinema in the top 3.
// Prints the accuracy and every miss; `CORPUS_REPORT=1` prints one line per query.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { search } from './search.ts';
import { fixtureCatalog, FIXTURE_NOW } from './search.fixture.ts';

interface Entry { q: string; expect: string; kind: string }
const corpus = JSON.parse(readFileSync(new URL('./search.corpus.json', import.meta.url), 'utf8')) as { queries: Entry[] };

export function evaluate() {
  const catalog = fixtureCatalog();
  const misses: { q: string; expect: string; top: string[] }[] = [];
  const byKind = new Map<string, [number, number]>();
  for (const e of corpus.queries) {
    const r = search(e.q, catalog, FIXTURE_NOW);
    const top = r.results.slice(0, 3).map((x) => `${x.type}:${x.id}`);
    const ok = top.includes(e.expect);
    const k = byKind.get(e.kind) ?? [0, 0];
    byKind.set(e.kind, [k[0] + (ok ? 1 : 0), k[1] + 1]);
    if (!ok) misses.push({ q: e.q, expect: e.expect, top });
    if (process.env.CORPUS_REPORT) console.log(`${ok ? 'ok  ' : 'MISS'} ${e.q} → ${top.join(', ')}`);
  }
  const hits = corpus.queries.length - misses.length;
  return { total: corpus.queries.length, hits, accuracy: hits / corpus.queries.length, misses, byKind };
}

test('search corpus: at least 100 queries, intended film or cinema in the top 3 for ≥ 95%', () => {
  const r = evaluate();
  assert.ok(r.total >= 100, `corpus has ${r.total} queries`);
  console.log(`top-3 accuracy ${(r.accuracy * 100).toFixed(1)}% (${r.hits}/${r.total}); by kind: ${[...r.byKind].map(([k, [h, n]]) => `${k} ${h}/${n}`).join(', ')}`);
  for (const m of r.misses) console.log(`  miss: "${m.q}" wanted ${m.expect}, got ${m.top.join(', ') || 'nothing'}`);
  assert.ok(r.accuracy >= 0.95, `top-3 accuracy ${(r.accuracy * 100).toFixed(1)}% is below 95%`);
});

test('corpus covers every query kind', () => {
  const kinds = new Set(corpus.queries.map((e) => e.kind));
  for (const k of ['en', 'te', 'translit', 'typo', 'filters', 'place']) assert.ok(kinds.has(k), k);
  assert.ok(corpus.queries.filter((e) => /[ఀ-౿]/.test(e.q)).length >= 15, 'at least 15 Telugu-script queries');
});
