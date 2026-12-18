// `node test/mockups/t1361/webp.mjs <outDir> <png...>` (not for master): each PNG re-encoded as a
// WebP (quality 0.7) in a headless Chromium, written to <outDir>/<name>.webp.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename } from 'node:path';

const [outDir, ...files] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
for (const f of files) {
  const data = readFileSync(f).toString('base64');
  const url = await p.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.7);
  }, `data:image/png;base64,${data}`);
  const out = `${outDir}/${basename(f, '.png')}.webp`;
  writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log(out);
}
await b.close();
