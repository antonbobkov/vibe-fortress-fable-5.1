// `node test/mockups/T-1567/sheet.mjs <out.png> <zoom> <key[:#rgb]> ...` (T-1567, not for master): every frame of sprites, front and back.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
const [out, zoom, ...keys] = process.argv.slice(2);
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  await server.ssrLoadModule('/src/app/graphics-kit.ts');
  const { SPRITES } = await server.ssrLoadModule('/src/render/sprites/registry.ts');
  const R = await server.ssrLoadModule('/src/render/sprites/raster.ts');
  const { encodePng } = await server.ssrLoadModule('/src/app/screenshot.ts');
  const Z = Number(zoom);
  const rows = [];
  for (const kk of keys) { const [k, hex] = kk.split('#'); const def = SPRITES.get(k); if (!def) { console.log('no', k, [...SPRITES.keys()].length); continue; }
    for (const facing of def.facings === 2 ? [0, 3] : [0]) { const cells = []; for (const [anim, n] of Object.entries(def.frames)) for (let f = 0; f < n; f += 1) {
      const r = new R.Raster(def.size.w, def.size.h);
      def.draw(r, { facing, anim, frame: f, basis: R.STEEP_TILE_BASIS, object: R.STEEP_OBJECT_BASIS, origin: R.tileOrigin(def.anchor, R.STEEP_TILE_BASIS) });
      cells.push(r); }
      rows.push({ cells, w: def.size.w, h: def.size.h, tint: hex ? parseInt(hex, 16) : 0xffffff }); }
    console.log(k, def.size, def.anchor); }
  const W = Math.max(...rows.map((r) => r.cells.length * r.w)) * Z; const H = rows.reduce((a, r) => a + r.h, 0) * Z;
  const data = new Uint8ClampedArray(W * H * 4); for (let p = 0; p < W * H; p += 1) { data[p * 4] = 40; data[p * 4 + 1] = 90; data[p * 4 + 2] = 40; data[p * 4 + 3] = 255; }
  let y0 = 0;
  for (const row of rows) { row.cells.forEach((c, k) => { for (let y = 0; y < row.h * Z; y += 1) for (let x = 0; x < row.w * Z; x += 1) { const s = (Math.floor(y / Z) * row.w + Math.floor(x / Z)) * 4; const a = c.data[s + 3] / 255; if (a === 0) continue; const d = ((y0 + y) * W + k * row.w * Z + x) * 4; for (let q = 0; q < 3; q += 1) data[d + q] = data[d + q] * (1 - a) + a * c.data[s + q] * (((row.tint >> (16 - 8 * q)) & 255) / 255); } }); y0 += row.h * Z; }
  writeFileSync(out, encodePng({ width: W, height: H, w: W, h: H, rgb: Uint8Array.from({ length: W * H * 3 }, (_, i) => data[Math.floor(i / 3) * 4 + (i % 3)]) }, (d) => deflateSync(d)));
} finally { await server.close(); }
