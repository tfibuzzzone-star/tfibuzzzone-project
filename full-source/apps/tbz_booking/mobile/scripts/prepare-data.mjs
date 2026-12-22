import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { seatViewDirectory, seatViewHeight, seatViewSources, seatViewWidth } from './seat-view-assets.mjs';

const root = new URL('../', import.meta.url);
const assets = new URL('../../wordpress-handoff/tbz-booking/assets/', import.meta.url);
const generated = new URL('src/generated/', root);
const art = new URL('assets/generated/', root);
const source = await readFile(new URL('directory.js', assets), 'utf8');
const match = /^window\.tbzDirectory = (\{.*\});\s*$/s.exec(source);
if (!match) throw new Error('The WordPress theatre export could not be read.');

const { venues, checked } = JSON.parse(match[1]);
const directory = venues.map(({ id, name, state, city, area, address, pin }) => ({
  id, name, state, city: city || area, area, address: address || '', pin: pin || '',
}));
const directoryIds = new Set(directory.map(({ id }) => id));
if (!directory.length || directoryIds.size !== directory.length) {
  throw new Error('The theatre export must contain a unique ID for each listing.');
}

const { fingerprint, views } = await seatViewSources();
const manifest = JSON.parse(await readFile(new URL('manifest.json', seatViewDirectory), 'utf8'));
if (manifest.fingerprint !== fingerprint || manifest.width !== seatViewWidth || manifest.height !== seatViewHeight) {
  throw new Error('The bundled seat views are out of date. Run npm run render:seat-views.');
}
await Promise.all(views.map(({ filename }) => access(new URL(filename, seatViewDirectory))));
const viewEntries = views.map(({ id, seat, filename }) =>
  '  ' + JSON.stringify(id + ':' + seat) + ': require(' + JSON.stringify('../../assets/seat-views/' + filename) + '),');
const viewSource = "import type { ImageSourcePropType } from 'react-native';\n\n"
  + 'export const seatViewRatio = ' + seatViewWidth + ' / ' + seatViewHeight + ';\n'
  + 'export const seatViews: Partial<Record<string, ImageSourcePropType>> = {\n' + viewEntries.join('\n') + '\n};\n';

await Promise.all([mkdir(generated, { recursive: true }), mkdir(art, { recursive: true })]);
await Promise.all([
  writeFile(new URL('directory.json', generated), JSON.stringify({ checked, venues: directory }) + '\n'),
  copyFile(new URL('demo-shows.json', assets), new URL('demo-shows.json', generated)),
  copyFile(new URL('hero.webp', assets), new URL('hero.webp', art)),
  writeFile(new URL('seat-views.ts', generated), viewSource),
]);
