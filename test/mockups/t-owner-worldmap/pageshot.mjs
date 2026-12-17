// Mock-up helper (not for master): a screenshot of a local page.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const [file, out, y = '0'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
await p.goto(pathToFileURL(file).href);
await p.evaluate((yy) => window.scrollTo(0, Number(yy)), y);
const n = await p.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).length);
console.log('broken images', n, 'total', await p.evaluate(() => document.images.length));
await p.screenshot({ path: out });
await b.close();
