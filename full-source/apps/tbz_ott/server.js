import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { createAccountApi } from './account-api.js';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const handleApi = createAccountApi();

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && start <= end ? { start, end } : null;
}

function fileFor(pathname) {
  if (/^\/assets\/(app\.(?:js|css)|assets\/[\w-]+\.woff2?|chunks\/[\w-]+\.js)$/.test(pathname)) {
    return 'dist/' + pathname.slice('/assets/'.length);
  }
  if (/^\/media\/(big-buck-bunny(?:-poster)?\.jpg|big-buck-bunny\.mp4|hls\/(master\.m3u8|(?:480p|360p)\/(index\.m3u8|segment-\d+\.ts)))$/.test(pathname)) {
    return pathname.slice(1);
  }
  if (pathname === '/ott' || pathname.startsWith('/ott/')) return 'index.html';
  return null;
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const pathname = request.url.split('?', 1)[0];
  if (pathname.startsWith('/api/')) return handleApi(request, response, pathname);
  if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
  if (pathname === '/') return response.writeHead(302, { Location: '/ott' }).end();

  const filename = fileFor(pathname);
  if (!filename) return response.writeHead(404).end('Not found');
  const compressible = filename.startsWith('dist/') && /\.(js|css)$/.test(filename);
  const canUseBrotli = compressible && !request.headers.range &&
    /(?:^|,)\s*br\s*(?:,|$)/i.test(request.headers['accept-encoding'] ?? '');
  let file = new URL(filename + (canUseBrotli ? '.br' : ''), import.meta.url);
  let info = await stat(file).catch(() => null);
  const encoded = canUseBrotli && info?.isFile();
  if (canUseBrotli && !encoded) {
    file = new URL(filename, import.meta.url);
    info = await stat(file).catch(() => null);
  }
  if (!info?.isFile()) return response.writeHead(404).end('Not found');

  const type = types[extname(filename)];
  const headers = { 'Content-Type': type, 'Accept-Ranges': encoded ? 'none' : 'bytes' };
  if (compressible) headers.Vary = 'Accept-Encoding';
  if (encoded) headers['Content-Encoding'] = 'br';
  if (filename.startsWith('media/')) headers['Cache-Control'] = 'public, max-age=3600';
  if (filename.startsWith('dist/chunks/') || filename.startsWith('dist/assets/')) {
    headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  }
  const range = request.headers.range && byteRange(request.headers.range, info.size);
  if (request.headers.range && !range) {
    return response.writeHead(416, { ...headers, 'Content-Range': `bytes */${info.size}` }).end();
  }
  if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
  headers['Content-Length'] = range ? range.end - range.start + 1 : info.size;
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === 'HEAD') return response.end();
  const stream = createReadStream(file, range || undefined);
  response.on('close', () => stream.destroy());
  stream.on('error', () => response.destroy());
  stream.pipe(response);
});

server.listen(Number(process.env.PORT || 3000), '0.0.0.0');
