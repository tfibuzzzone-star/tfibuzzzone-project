import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const bundle = await build({
  entryPoints: { app: 'src/main.jsx' },
  outdir: 'dist',
  chunkNames: 'chunks/[name]-[hash]',
  assetNames: 'assets/[name]-[hash]',
  bundle: true,
  splitting: true,
  format: 'esm',
  jsx: 'automatic',
  minify: true,
  write: false,
  loader: { '.woff2': 'file', '.woff': 'file' },
});

for (const output of bundle.outputFiles) {
  await mkdir(dirname(output.path), { recursive: true });
  await writeFile(output.path, output.contents);
  if (/\.(js|css)$/.test(output.path)) {
    const encoded = brotliCompressSync(output.contents, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
    await writeFile(output.path + '.br', encoded);
  }
}
