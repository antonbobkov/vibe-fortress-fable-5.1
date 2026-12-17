// Mock-up helper (not for master): `node diff.mjs out.png before.png after.png [pad]` writes the
// box where two pictures differ (padded), before beside after, at 2x, and prints the box.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
const [out, a, b, padArg] = process.argv.slice(2);
const pad = Number(padArg ?? 24);
const br = await chromium.launch();
const p = await br.newPage();
await p.setContent('<body></body>');
const res = await p.evaluate(async ({ a, b, pad }) => {
  const load = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); return i; };
  const ia = await load(a), ib = await load(b);
  const w = ia.width, h = ia.height;
  const px = (img) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const da = px(ia), db = px(ib);
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) { n++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  }
  if (n === 0) return { n };
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const s = Math.max(1, Math.min(4, Math.floor(1800 / (3 * cw))));
  const c = document.createElement('canvas'); c.width = (3 * cw + 16) * s; c.height = ch * s;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#f0f'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(ia, x0, y0, cw, ch, 0, 0, cw * s, ch * s);
  g.drawImage(ib, x0, y0, cw, ch, (cw + 8) * s, 0, cw * s, ch * s);
  const m = g.createImageData(cw, ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = ((y + y0) * w + x + x0) * 4, o = (y * cw + x) * 4;
    const d = da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2];
    m.data[o] = d ? 255 : db[i] >> 2; m.data[o + 1] = d ? 0 : db[i + 1] >> 2; m.data[o + 2] = d ? 255 : db[i + 2] >> 2; m.data[o + 3] = 255;
  }
  const mc = document.createElement('canvas'); mc.width = cw; mc.height = ch; mc.getContext('2d').putImageData(m, 0, 0);
  g.drawImage(mc, 0, 0, cw, ch, (2 * cw + 16) * s, 0, cw * s, ch * s);
  return { n, box: [x0, y0, cw, ch], png: c.toDataURL('image/png').split(',')[1] };
}, { a: readFileSync(a).toString('base64'), b: readFileSync(b).toString('base64'), pad });
if (res.png) writeFileSync(out, Buffer.from(res.png, 'base64'));
console.log(out, res.n, res.box ?? '');
await br.close();
