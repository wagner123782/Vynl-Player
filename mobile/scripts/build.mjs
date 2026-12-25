import { build } from 'esbuild';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'www/js/vendor');

await mkdir(outDir, { recursive: true });

const targets = [
  {
    entry: 'src/vendor/music-metadata-entry.js',
    out: 'music-metadata.js',
    globalName: 'VynlMetadata',
  },
  {
    entry: 'src/vendor/capacitor-entry.js',
    out: 'capacitor.js',
    globalName: 'VynlNative',
  },
];

for (const target of targets) {
  const outfile = resolve(outDir, target.out);
  await build({
    entryPoints: [resolve(root, target.entry)],
    bundle: true,
    format: 'iife',
    globalName: target.globalName,
    target: ['es2020'],
    minify: true,
    legalComments: 'none',
    outfile,
  });
  const info = await stat(outfile);
  console.log(`${target.out}: ${(info.size / 1024).toFixed(1)} KB`);
}
