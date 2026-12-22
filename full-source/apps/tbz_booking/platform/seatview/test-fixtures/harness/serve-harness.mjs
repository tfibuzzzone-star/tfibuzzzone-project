#!/usr/bin/env node
// Stand-alone page for the Real Hall viewer, without the app: serves platform/seatview and platform/shared TypeScript
// as browser modules (types stripped by Node, no bundler) plus three.js and the synthetic hall. Used to render the
// still frames (render-stills.mjs) and to measure frame rates in isolation.
//
//   node seatview/test-fixtures/harness/serve-harness.mjs [port]      → http://127.0.0.1:8899/?seat=K14
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const platform = fileURLToPath(new URL('../../../', import.meta.url));
const port = Number(process.argv[2] ?? 8899);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
const routes = [
  ['/seatview/', join(platform, 'seatview/')],
  ['/shared/', join(platform, 'shared/')],
  ['/three/', join(platform, 'node_modules/three/')],
  ['/halls/', join(platform, 'app/public/halls/')],
  ['/', join(platform, 'seatview/test-fixtures/harness/')],
];

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const route = routes.find(([prefix]) => path.startsWith(prefix));
  const file = join(route[1], path.slice(route[0].length) || 'index.html');
  try {
    let body = await readFile(file);
    let type = types[extname(file)] ?? 'application/octet-stream';
    if (file.endsWith('.ts')) {
      body = stripTypeScriptTypes(body.toString('utf8'), { mode: 'strip' });
      type = 'text/javascript';
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Real Hall harness on http://127.0.0.1:${port}/`));
