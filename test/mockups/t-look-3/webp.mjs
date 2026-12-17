// Mock-up helper (not for master): PNGs to WebP through headless Chromium's canvas, each optionally
// cropped. `node webp.mjs outDir quality in.png[:name[:x,y,w,h]] ...`
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';

const [outDir, q, ...files] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const spec of files) {
  const [file, name, box, sc] = spec.split(':');
  const b64 = readFileSync(file).toString('base64');
  const data = await page.evaluate(async ([src, quality, crop, k]) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const [x, y, w, h] = crop ?? [0, 0, img.width, img.height];
    const c = document.createElement('canvas');
    c.width = w * k; c.height = h * k;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(img, x, y, w, h, 0, 0, w * k, h * k);
    return quality === 0 ? c.toDataURL('image/png') : c.toDataURL('image/webp', quality);
  }, [`data:image/png;base64,${b64}`, Number(q), box === undefined || box === '' ? null : box.split(',').map(Number), sc === undefined ? 1 : Number(sc)]);
  const out = join(outDir, (name || basename(file, '.png')) + (Number(q) === 0 ? '.png' : '.webp'));
  writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
  console.log(out);
}
await browser.close();
