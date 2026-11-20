// Renders the PNG icons of the PWA from public/icon.svg: `node scripts/make-icons.mjs`.
// The maskable ones fill the square to the edges, with the drawing inside the central 80% circle.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

// sharp comes with Next.js: no dependency of its own, resolved from where next lives.
const require = createRequire(import.meta.url);
const sharp = require(require.resolve('sharp', { paths: [dirname(require.resolve('next'))] }));

const svg = await readFile(new URL('../public/icon.svg', import.meta.url), 'utf8');
// Square corners: the launcher cuts its own shape. The mark already sits within the safe circle.
const maskable = svg.replace(/ rx="14"/, '');

for (const size of [192, 512]) {
  const out = (name) => new URL(`../public/${name}-${size}.png`, import.meta.url).pathname;
  await sharp(Buffer.from(svg), { density: 72 * (size / 64) })
    .resize(size)
    .png()
    .toFile(out('icon'));
  await sharp(Buffer.from(maskable), { density: 72 * (size / 64) })
    .resize(size)
    .png()
    .toFile(out('icon-maskable'));
}
