import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const root = new URL('./tbz-booking/', import.meta.url);
const assets = new Map([
  ['/booking.css', ['assets/booking.css', 'text/css; charset=utf-8']],
  ['/directory.js', ['assets/directory.js', 'text/javascript; charset=utf-8']],
  ['/seat-view.js', ['assets/seat-view.js', 'text/javascript; charset=utf-8']],
  ['/booking.js', ['assets/booking.js', 'text/javascript; charset=utf-8']],
  ['/hero.webp', ['assets/hero.webp', 'image/webp']],
  ['/film-frame.webp', ['assets/film-frame.webp', 'image/webp']],
  ['/film-monsoon.webp', ['assets/film-monsoon.webp', 'image/webp']],
  ['/film-dunes.webp', ['assets/film-dunes.webp', 'image/webp']],
  ['/barlow-condensed.woff2', ['assets/barlow-condensed.woff2', 'font/woff2']],
  ['/TBZ-Booking-Preview-0.5.0.zip', ['../releases/TBZ-Booking-Preview-0.5.0.zip', 'application/zip']],
  ['/TBZ-Booking-Preview-0.7.1.zip', ['../releases/TBZ-Booking-Preview-0.7.1.zip', 'application/zip']],
  ['/TBZ-Booking-Preview-0.7.0.zip', ['../releases/TBZ-Booking-Preview-0.7.0.zip', 'application/zip']],
  ['/TBZ-Booking-Preview-0.6.0.zip', ['../releases/TBZ-Booking-Preview-0.6.0.zip', 'application/zip']],
]);

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  try {
    if (pathname === '/') {
      const body = await readFile(new URL('templates/booking.html', root), 'utf8');
      const demo = JSON.parse(await readFile(new URL('assets/demo-shows.json', root), 'utf8'));
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(`<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>TBZ Cinema · Booking Preview</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="./booking.css">
<script defer src="./directory.js"></script>
<script>window.tbzDemo = ${JSON.stringify({ ...demo, mode: 'local' }).replaceAll('<', '\\u003c')};</script>
<script defer src="./seat-view.js"></script>
<script defer src="./booking.js"></script>
<style>body{margin:0}</style>
</head>
<body>${body}</body>
</html>`);
      return;
    }

    const asset = assets.get(pathname);
    if (asset) {
      const [path, type] = asset;
      const contents = await readFile(new URL(path, root));
      const headers = { 'Content-Type': type, 'Cache-Control': 'no-store' };
      if (type === 'application/zip') {
        headers['Content-Disposition'] = `attachment; filename="${pathname.slice(1)}"`;
      }
      response.writeHead(200, headers);
      response.end(contents);
      return;
    }

    response.writeHead(404);
    response.end();
  } catch (error) {
    console.error(error);
    response.writeHead(500);
    response.end('Preview unavailable');
  }
});

const port = Number(process.env.TBZ_PREVIEW_PORT || 3000);
server.listen(port, '0.0.0.0', () => console.log(`TBZ booking preview listening on port ${port}`));
