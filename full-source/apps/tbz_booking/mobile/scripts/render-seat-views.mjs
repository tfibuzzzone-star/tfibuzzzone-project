import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { seatViewDirectory, seatViewHeight, seatViewSources, seatViewWidth } from './seat-view-assets.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { renderer, fingerprint, views } = await seatViewSources();
await mkdir(seatViewDirectory, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: renderer });
  const frames = await page.evaluate(({ views, width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return views.map(({ layout, seat }) => {
      if (!window.tbzDrawSeatView(canvas, layout, seat)) throw new Error('Could not render a seat view.');
      const output = canvas.toDataURL('image/webp', 0.88);
      if (!output.startsWith('data:image/webp;base64,')) throw new Error('Chromium did not export WebP.');
      return output.split(',', 2)[1];
    });
  }, { views, width: seatViewWidth, height: seatViewHeight });

  await Promise.all(views.map(({ filename }, index) => writeFile(new URL(filename, seatViewDirectory), Buffer.from(frames[index], 'base64'))));
  await writeFile(new URL('manifest.json', seatViewDirectory), JSON.stringify({ fingerprint, width: seatViewWidth, height: seatViewHeight }, null, 2) + '\n');
  console.log('Rendered ' + views.length + ' fictional seat views from the WordPress renderer.');
} finally {
  await browser.close();
}
