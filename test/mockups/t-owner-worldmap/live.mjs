import { chromium } from 'playwright';
const [url, out, w, h, dpr, ...keys] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: Number(dpr) });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
for (const k of keys) {
  if (k.startsWith('wait')) { await page.waitForTimeout(Number(k.slice(4))); continue; }
  await page.keyboard.press(k);
  await page.waitForTimeout(800);
}
const info = await page.evaluate(() => ({ dpr: window.devicePixelRatio, iw: innerWidth, ih: innerHeight, text: document.title }));
console.log(JSON.stringify(info));
await page.screenshot({ path: out });
await browser.close();
