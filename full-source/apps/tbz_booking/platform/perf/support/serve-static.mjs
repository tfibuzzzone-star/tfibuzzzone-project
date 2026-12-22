// Static server for the web export used by the speed measurements (G-03).
// Unlike app/scripts/serve.mjs (a plain dev helper) it behaves like a production host or CDN: gzip for text,
// long-lived cache headers on hashed bundles, no-cache on index.html, single-page fallback.
// Usage: node perf/support/serve-static.mjs <dir> <port>
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const dir = process.argv[2] ?? 'app/dist-perf';
const port = Number(process.argv[3] ?? 8811);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
};
const compressible = new Set(['.html', '.js', '.css', '.json', '.svg', '.ttf']);
const cache = new Map();

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  for (const file of [join(dir, path), join(dir, 'index.html')]) {
    try {
      const ext = extname(file);
      const gzip = compressible.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
      const key = `${file}|${gzip}`;
      let body = cache.get(key);
      if (!body) {
        body = await readFile(file);
        if (gzip) body = gzipSync(body, { level: 6 });
        cache.set(key, body);
      }
      const headers = { 'Content-Type': types[ext] ?? 'application/octet-stream', 'Content-Length': body.length, Vary: 'Accept-Encoding' };
      if (gzip) headers['Content-Encoding'] = 'gzip';
      headers['Cache-Control'] = ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';
      res.writeHead(200, headers);
      return res.end(body);
    } catch {}
  }
  res.writeHead(404).end();
}).listen(port, '127.0.0.1', () => console.log(`Serving ${dir} (gzip) on http://127.0.0.1:${port}`));
