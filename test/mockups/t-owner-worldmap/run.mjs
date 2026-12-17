// `node test/mockups/t-owner-worldmap/run.mjs [outDir] [scene[:option[:dpr]] ...]` (not for master):
// the world map, New world and main menu at 1920 x 1080 as the owner's screen shows them, at device
// pixel ratios 1, 1.25 and 1.5 (CSS 1920 x 1080, 1536 x 864, 1280 x 720), with the options' source
// patches (`patches.mjs`) switched per picture. Writes <scene>-<option>-<dpr>.png at device pixels.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-owner-worldmap-shots/mockups';
const only = process.argv.slice(3);

// Each option: the patches' switches, and the Interface size setting (`zoom`, the owner's 1.5 unless 'auto').
export const OPTIONS = {
  now: { zoom: 1.5, flags: {} },
  nowAuto: { flags: {} },
  A: { zoom: 1.5, flags: { frontZoom: 'auto', cellPx: 16, fill: true, panelCols: 64 } },
  B: { zoom: 1.5, flags: { frontZoom: 0.875, cellPx: 14, fill: true, panelCols: 64, stretchText: true } },
  C: { zoom: 1.5, flags: { frontZoom: 0.75, cellPx: 12, fill: true, panelCols: 64, stretchText: true } },
  D: { zoom: 1.5, flags: { frontZoom: 0.75, cellPx: 12, fill: true, panelCols: 64 } },
};
export const SCENES = {
  map: { scene: 'map' },
  gen: { scene: 'gen' },
  menu: { scene: 'menu' },
  glyphsMap: { scene: 'map', display: 'glyphs' },
  fort: { scene: 'fort', hints: true },
  fortBuild: { scene: 'fort', hints: true, keys: ['b'] },
  fortStocks: { scene: 'fort', hints: true, keys: ['s'] },
};
// The CSS viewport of a maximised browser window on a 1920 x 1080 screen at each Windows scale (the
// taskbar and the browser's bars take about 130 device px); `full` is the whole screen (F11).
const DPRS = { 1: [1920, 950], 1.25: [1536, 740], 1.5: [1280, 610], full: [1920, 1080] };

mkdirSync(outDir, { recursive: true });
const s = await server(plugins);
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-owner-worldmap/screens.ts');
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
  const wanted = only.length === 0 ? ['map:now:1', 'map:now:1.25', 'map:now:1.5'] : only;
  for (const w of wanted) {
    const [sceneId, option = 'now', dprText = '1', zoomText, hText] = w.split(':');
    const dpr = dprText === 'full' ? 1 : Number(dprText);
    const [width, h0] = DPRS[dprText] ?? [Math.round(1920 / dpr), Math.round(1080 / dpr)];
    const height = hText === undefined ? h0 : Number(hText);
    const t0 = Date.now();
    const o = OPTIONS[option];
    const zoom = zoomText === undefined || zoomText === '' ? o.zoom : Number(zoomText);
    const r = await sc.screen({ ...SCENES[sceneId], flags: o.flags, width, height, dpr, ...(zoom === undefined ? {} : { zoom }) });
    const name = `${sceneId}-${option}-${dprText}${zoomText ? `-z${zoomText}` : ''}${hText ? `-h${hText}` : ''}`;
    writeFileSync(`${outDir}/${name}.png`, png(r.picture));
    console.log(`${name}: ${r.picture.width}x${r.picture.height} ${r.info} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
} finally {
  await s.close();
}
