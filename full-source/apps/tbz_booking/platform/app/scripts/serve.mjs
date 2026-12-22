// Tiny static server for the exported web app with single-page fallback. Usage: node scripts/serve.mjs [dir] [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
const dir = process.argv[2] ?? 'dist';
const port = Number(process.argv[3] ?? 8081);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const compress = promisify(gzip);
const compressed = new Map();
const acceptsGzip = (value = '') => value.split(',').some((entry) => /^gzip(?:\s*;\s*q=(?!0(?:\.0*)?$)[\d.]+)?$/i.test(entry.trim()));
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  for (const file of [join(dir, path), join(dir, 'index.html')]) {
    try {
      const ext = extname(file);
      const mime = types[ext] ?? 'application/octet-stream';
      const body = await readFile(file);
      const text = /^(text\/|application\/json)/.test(mime);
      const headers = { 'Content-Type': mime };
      if (text && body.length > 1024) {
        headers.Vary = 'Accept-Encoding';
        if (acceptsGzip(req.headers['accept-encoding'])) {
          const immutable = /-[a-f0-9]{16,}\.js$/.test(file);
          const zipped = (immutable ? compressed.get(file) : undefined) ?? compress(body);
          if (immutable) compressed.set(file, zipped);
          const encoded = await zipped;
          res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' });
          return res.end(encoded);
        }
      }
      res.writeHead(200, headers);
      return res.end(body);
    } catch {}
  }
  res.writeHead(404).end();
}).listen(port, () => console.log(`Serving ${dir} on http://localhost:${port}`));
