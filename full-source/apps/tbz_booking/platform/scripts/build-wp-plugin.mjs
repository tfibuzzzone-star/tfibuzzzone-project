#!/usr/bin/env node
// Builds the WordPress plugin release ZIP that runs the new booking app on a WordPress-only host.
//
//   cd platform && npm run build:wp-plugin                 # → wordpress-handoff/releases/TBZ-Booking-Preview-0.7.19.zip
//   npm run build:wp-plugin -- --version 0.7.18 --out /tmp  # other version or output folder
//   npm run build:wp-plugin -- --demo-hall               # also write the independently installable demo hall ZIP
//   npm run build:wp-plugin -- --skip-export                # reuse the last web export (faster while iterating)
//
// Steps: (1) Expo web export with base path /tbz-app (TBZ_WEB_BASE_URL, read by platform/app/app.config.js),
// (2) copy wordpress-handoff/tbz-booking + the export as tbz-booking/app into a staging folder,
// (3) set the version in the plugin header, the TBZ_BOOKING_VERSION constant and readme.txt,
// (4) write a reproducible ZIP (sorted entries, fixed timestamps and permissions, no extra fields),
// (5) print SHA-256, size and file count. Same source → same bytes.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const root = fileURLToPath(new URL('../../', import.meta.url));
const platform = join(root, 'platform');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const version = opt('--version', '0.7.19');
const outDir = opt('--out', join(root, 'wordpress-handoff', 'releases'));
const skipExport = args.includes('--skip-export');
const demoHall = args.includes('--demo-hall');
const BASE = '/tbz-app';
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Bad version ${version}`);

const work = join(platform, '.wp-plugin-build');
const exportDir = join(work, 'export');
const stage = join(work, 'stage');
const pluginDir = join(stage, 'tbz-booking');

// 1. Web export with the WordPress base path.
if (!skipExport || !existsSync(join(exportDir, 'index.html'))) {
  rmSync(exportDir, { recursive: true, force: true });
  console.log(`Exporting the web app with base path ${BASE} …`);
  const env = { ...process.env, TBZ_WEB_BASE_URL: BASE, EXPO_OFFLINE: '1', CI: '1' };
  delete env.EXPO_PUBLIC_API_URL; // the plugin injects window.TBZ_CONFIG at runtime
  // scripts/export-web.mjs = expo export + the boot shell in index.html (G-03 B-013).
  const r = spawnSync(process.execPath, ['scripts/export-web.mjs', '--output-dir', exportDir, '--clear'], { cwd: join(platform, 'app'), env, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const index = readFileSync(join(exportDir, 'index.html'), 'utf8');
if (!index.includes(`src="${BASE}/_expo/static/js/web/`)) throw new Error(`Export is not built for ${BASE}: ${join(exportDir, 'index.html')}`);

// 2. Stage plugin source + app.
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
const source = join(root, 'wordpress-handoff', 'tbz-booking');
cpSync(source, pluginDir, { recursive: true, filter: (src) => !relative(source, src).split(sep).some((p) => p.startsWith('.')) && relative(source, src) !== 'app' });
// Hall splats and stills (app/public/halls) are not shipped in the ZIP (2 MB upload limit, plan section 2): the
// app finds them at window.TBZ_CONFIG.hallsUrl, and a hall whose files are missing opens the drawn 3D view.
cpSync(exportDir, join(pluginDir, 'app'), { recursive: true, filter: (src) => !relative(exportDir, src).split(sep).includes('halls') });

// 3. Version everywhere.
const setVersion = (file, pattern, replacement) => {
  const path = join(pluginDir, file);
  const text = readFileSync(path, 'utf8');
  if (!pattern.test(text)) throw new Error(`No version marker ${pattern} in ${file}`);
  writeFileSync(path, text.replace(pattern, replacement));
};
setVersion('tbz-booking.php', /^ \* Version: .*$/m, ` * Version: ${version}`);
setVersion('tbz-booking.php', /define\( 'TBZ_BOOKING_VERSION', '[^']*' \);/, `define( 'TBZ_BOOKING_VERSION', '${version}' );`);
setVersion('readme.txt', /^Stable tag: .*$/m, `Stable tag: ${version}`);
if (!readFileSync(join(pluginDir, 'readme.txt'), 'utf8').includes(`= ${version} =`)) {
  throw new Error(`readme.txt has no changelog entry "= ${version} =". Add one in wordpress-handoff/tbz-booking/readme.txt.`);
}

// 4. Reproducible ZIP.
function entriesOf(directory) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p); else files.push(p);
    }
  };
  walk(directory);
  return files.map((p) => ({ name: relative(directory, p).split(sep).join('/'), data: readFileSync(p) }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

const epoch = Number(process.env.SOURCE_DATE_EPOCH ?? Date.UTC(2026, 11, 6) / 1000);
const d = new Date(epoch * 1000);
const dosTime = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
const dosDate = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zipOf(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const deflated = deflateRawSync(e.data, { level: 9 });
    const stored = deflated.length >= e.data.length;
    const body = stored ? e.data : deflated;
    const crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(e.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, body);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE((3 << 8) | 20, 4); // made by Unix
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(stored ? 0 : 8, 10);
    c.writeUInt16LE(dosTime, 12);
    c.writeUInt16LE(dosDate, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(body.length, 20);
    c.writeUInt32LE(e.data.length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(((0o100644) << 16) >>> 0, 38); // regular file, rw-r--r--
    c.writeUInt32LE(offset, 42);
    central.push(c, name);
    offset += local.length + name.length + body.length;
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...central, end]);
}

mkdirSync(outDir, { recursive: true });
const zipPath = join(outDir, `TBZ-Booking-Preview-${version}.zip`);
const entries = entriesOf(stage);
const zip = zipOf(entries);
writeFileSync(zipPath, zip);
const sha = createHash('sha256').update(zip).digest('hex');
const appFiles = entries.filter((e) => e.name.startsWith('tbz-booking/app/')).length;
console.log(`\nWrote ${zipPath}`);
console.log(`Version ${version} · ${entries.length} files (${appFiles} in app/) · ${zip.length} bytes`);
console.log(`SHA-256 ${sha}`);
writeFileSync(join(work, 'last-build.json'), JSON.stringify({ zip: zipPath, version, sha256: sha, bytes: zip.length, files: entries.length }, null, 2));

if (demoHall) {
  const hallStage = join(work, 'hall-stage');
  const plugin = join(hallStage, 'tbz-booking-demo-hall');
  rmSync(hallStage, { recursive: true, force: true });
  const fixture = 'demo-tbz-imax-hyderabad-s1';
  cpSync(join(platform, 'app/public/halls', fixture), join(plugin, 'halls', fixture), { recursive: true });
  const companion = `<?php
/**
 * Plugin Name: TBZ Booking Demo Hall
 * Description: Synthetic 2DGS hall assets for the TBZ Booking staging preview.
 * Version: ${version}
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
add_filter( 'tbz_v2_halls_url', static function ( $url ) {
    return '' !== $url ? $url : plugins_url( 'halls', __FILE__ );
}, 20 );
`;
  writeFileSync(join(plugin, 'tbz-booking-demo-hall.php'), companion);
  const archive = zipOf(entriesOf(hallStage));
  const path = join(outDir, `TBZ-Booking-Demo-Hall-${version}.zip`);
  writeFileSync(path, archive);
  console.log(`Wrote ${path} (${archive.length} bytes)`);
  console.log(`SHA-256 ${createHash('sha256').update(archive).digest('hex')}`);
}
