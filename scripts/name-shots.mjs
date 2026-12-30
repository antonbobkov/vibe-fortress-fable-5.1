// Throwaway (T-1884): pictures of one moment under each way of naming a crowd, from the game's own renderer.
// node scripts/name-shots.mjs <out dir> <save> <steps> <x,y,z> <name> [modes] [hoverX,hoverY]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
const [dir, save, steps, at, name, modes = 'today', hover] = process.argv.slice(2);
const server = await createServer({ configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
const shot = await server.ssrLoadModule('/src/app/screenshot.ts');
const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const [x, y, z] = at.split(',').map(Number);
mkdirSync(dir, { recursive: true });
const stops = steps.split('/').map(Number);
globalThis.__NAMES = 'today';
globalThis.__MASKS = (await server.ssrLoadModule('/src/app/raster-canvas.ts')).fontMasksByChar(font, registry);
const s = await shot.screenOfSave(new Uint8Array(readFileSync(save)), { registry, font, display: 'graphics', width: 1920, height: 1080, steps: stops[0], centre: { x, y, z }, keys: (process.env.KEYS ?? "").split(",").filter((k) => k !== "") });
const { game } = s;
let first = true;
for (const n of stops) {
  if (!first) { game.host.step(n); }
  first = false;
  const tick = game.host.readers.calendar.tick;
  for (const mode of modes.split(',')) {
    globalThis.__NAMES = mode;
    if (hover !== undefined) {
      const [hx, hy] = hover.split(',').map(Number);
      const p = game.mapView.screenOf({ x: hx, y: hy, z });
      const css = game.cssPx(p.x, p.y);
      game.pointerMove({ x: css.x, y: css.y, button: 0, buttons: 0, shift: false, ctrl: false, alt: false, meta: false });
    }
    shot.renderSettled(game);
    game.render();
    const pic = s.raster.picture();
    const f = `${dir}/${name}-${tick}-${mode}.png`;
    writeFileSync(f, shot.encodePng(pic, (d) => deflateSync(d, { level: 6 })));
    console.log(f, s.cellPx);
  }
}
await server.close();
process.exit(0);
