// Mock-up helper (not for master): crops, nearest-neighbour scaling and JPEG/PNG encoding in a
// headless Chromium. node imgtool.mjs jobs.json, a list of
// { in, out, x?, y?, w?, h?, scale?, quality? } (out .jpg -> JPEG at quality, .png -> PNG).
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const b = await chromium.launch();
const p = await b.newPage();
await p.setContent('<body></body>');
for (const j of jobs) {
  const data = readFileSync(j.in).toString('base64');
  const out = await p.evaluate(async ({ data, j }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const x = j.x ?? 0, y = j.y ?? 0, w = j.w ?? img.width - x, h = j.h ?? img.height - y, s = j.scale ?? 1;
    const c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = s < 1;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
    const jpg = j.out.endsWith('.jpg'); const webp = j.out.endsWith('.webp');
    return c.toDataURL(webp ? 'image/webp' : jpg ? 'image/jpeg' : 'image/png', j.quality ?? 0.86).split(',')[1];
  }, { data, j });
  writeFileSync(j.out, Buffer.from(out, 'base64'));
}
await b.close();
console.log('wrote', jobs.length);
