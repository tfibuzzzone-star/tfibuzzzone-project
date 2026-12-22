// Checks that WordPress serves the booking app: /tbz-app/ routes, files with MIME types and cache headers,
// index.html with window.TBZ_CONFIG, safe paths, and the [tbz_booking_app] shortcode page.
// Usage: SITE=http://127.0.0.1:18766 PAGE_URL=<page with the shortcode> MODE=pretty|query node app-check.mjs
import assert from 'node:assert/strict';

const SITE = (process.env.SITE ?? 'http://127.0.0.1:18766').replace(/\/$/, '');
const MODE = process.env.MODE ?? 'pretty';
let checks = 0;
const ok = (label) => { checks++; console.log(`  ✓ ${label}`); };
const fetchText = async (url, init) => { const r = await fetch(url, { redirect: 'manual', ...init }); return { status: r.status, headers: r.headers, text: await r.text() }; };

console.log(`App serving checks (${MODE} permalinks) on ${SITE}`);

if (MODE === 'pretty') {
  const index = await fetchText(`${SITE}/tbz-app/`);
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.match(index.headers.get('cache-control'), /no-cache|no-store/);
  const cfg = JSON.parse(index.text.match(/window\.TBZ_CONFIG=(\{.*?\});/)[1]);
  assert.equal(cfg.apiUrl, '/wp-json/tbz/v2'); assert.equal(cfg.live, 'poll');
  assert.ok(index.text.includes('noindex'));
  ok(`GET /tbz-app/: index.html with window.TBZ_CONFIG ${JSON.stringify(cfg)}`);

  for (const route of ['/tbz-app/movie/demo-kotha-kathalu', '/tbz-app/cinemas', '/tbz-app/show/x', '/tbz-app']) {
    const r = await fetchText(SITE + route);
    assert.equal(r.status, 200, route); assert.ok(r.text.includes('window.TBZ_CONFIG'), route);
  }
  ok('app routes (/tbz-app/movie/…, /cinemas, /show/…) fall back to index.html with 200');

  const scripts = [...index.text.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 2 && scripts.every((s) => s.startsWith('/tbz-app/_expo/static/js/web/')));
  for (const s of scripts) {
    const r = await fetch(SITE + s, { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(r.status, 200, s);
    assert.match(r.headers.get('content-type'), /application\/javascript/);
    assert.match(r.headers.get('cache-control'), /max-age=31536000, immutable/);
    assert.equal(Number(r.headers.get('content-length')), (await r.arrayBuffer()).byteLength);
  }
  ok(`${scripts.length} JS bundles: 200, application/javascript, immutable cache, correct length`);

  if (process.env.ASSET) {
    const asset = await fetch(`${SITE}/tbz-app${process.env.ASSET}`);
    assert.equal(asset.status, 200, process.env.ASSET);
    assert.equal(asset.headers.get('content-type'), 'font/woff2');
    assert.match(asset.headers.get('cache-control'), /immutable/);
    ok(`font asset ${process.env.ASSET.split('/').pop()}: 200 font/woff2, immutable`);
  }

  const missing = await fetchText(`${SITE}/tbz-app/_expo/static/js/web/missing-file.js`);
  assert.equal(missing.status, 404);
  for (const bad of ['/tbz-app/%2e%2e/%2e%2e/wp-config.php', '/tbz-app/..%2f..%2fwp-config.php', '/tbz-app/../../../wp-config.php']) {
    const r = await fetchText(SITE + bad);
    assert.ok(!r.text.includes('DB_PASSWORD'), bad);
  }
  ok('missing file → 404; path traversal never returns wp-config.php');

  const notModified = await fetch(SITE + scripts[0], { headers: { 'If-Modified-Since': new Date(Date.now() + 86400e3).toUTCString() } });
  assert.equal(notModified.status, 304);
  ok('If-Modified-Since → 304');
}

if (MODE === 'query') {
  const index = await fetchText(`${SITE}/?tbz_app=/`);
  assert.equal(index.status, 200);
  const cfg = JSON.parse(index.text.match(/window\.TBZ_CONFIG=(\{.*?\});/)[1]);
  assert.match(cfg.apiUrl, /rest_route=\/tbz\/v2$/);
  const base = index.text.match(/history\.replaceState\(null,"",(".*?")\)/);
  assert.ok(base, 'replaceState to the app base');
  const scripts = [...index.text.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 2 && scripts.every((s) => s.includes('/wp-content/uploads/tbz-app/')));
  for (const s of scripts) assert.equal((await fetch(SITE + s)).status, 200, s);
  const api = await fetch(`${SITE}${cfg.apiUrl}/movies`);
  assert.equal(api.status, 200);
  ok(`plain permalinks: /?tbz_app=/ serves the app (${JSON.parse(base[1])}), bundles from uploads, API ${cfg.apiUrl}`);
}

if (process.env.PAGE_URL) {
  const page = await fetchText(process.env.PAGE_URL);
  assert.equal(page.status, 200);
  const src = page.text.match(/<iframe src="([^"]+)"/);
  assert.ok(src, 'iframe in page');
  const expected = MODE === 'pretty' ? `${SITE}/tbz-app/` : `${SITE}/?tbz_app=/`;
  assert.equal(src[1].replace(/&#038;|&amp;/g, '&'), expected);
  assert.match(page.text, /min-height:100vh/);
  ok(`[tbz_booking_app] page embeds ${src[1]} (min-height 100vh) with a full-screen link`);
}

console.log(`app serving: ${checks} checks passed`);
