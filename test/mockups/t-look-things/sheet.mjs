// `node sheet.mjs out.png cols label=file ...` (not for master): pictures side by side with labels, in a headless Chromium.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
const [out, cols, ...items] = process.argv.slice(2);
const cells = items.map((s) => { const i = s.indexOf('='); return { label: s.slice(0, i), data: readFileSync(s.slice(i + 1)).toString('base64') }; });
const b = await chromium.launch();
const p = await b.newPage();
await p.setContent(`<body style="margin:0;background:#222;color:#eee;font:14px monospace"><div id=g style="display:inline-grid;grid-template-columns:repeat(${cols},auto);gap:6px;padding:6px">${cells.map((c) => `<div><div>${c.label}</div><img src="data:image/png;base64,${c.data}" style="image-rendering:pixelated;display:block"></div>`).join('')}</div></body>`);
await p.waitForTimeout(100);
const el = await p.$('#g');
writeFileSync(out, await el.screenshot());
await b.close();
