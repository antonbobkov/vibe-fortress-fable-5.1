// `node test/mockups/t1198/run.mjs [outDir]` (not for master): T-1198's mock-ups, the rain's puddles
// on wet grass, Now and options A to D, each drawn by the game's own iso renderer with
// `src/render/sprites/art/tiles.ts`, `src/render/iso/layers/terrain.ts` and `src/render/constants.ts`
// patched as Vite loads them.
//
// - Now: one wet grass tile in 3 shows 2 to 4 small puddles in the mud colour (dark red-brown).
// - A (the work file's A): the same puddles as water, a dark grey-blue, with a one-pixel pale glint
//   across the middle of each one's far edge (the sky's reflection); the mud tile's own puddles drawn
//   the same way. Night darkens them as it darkens the ground (the tile's light steps on the tint).
// - B (the work file's B): fewer and larger: one tile in 8, one larger puddle, the mud colour
//   lightened toward grey.
// - C (the work file's C): no puddles: the darker wet tone alone.
// - D (added): the brook's own shallow blue (`water_1`), one uneven pool on one tile in 5, its far
//   edge a pixel darker (the bank's shadow) and a one-pixel glint a row in; mud's puddles the same, on
//   every other mud tile (its own dark ones left out).
//
// Saves (copied under saves/ from play-test 11): the scripted fortress `pt11-a` on day 20 and day 112
// (its meadow wet for months; by day 112 some bare floors outdoors lie under mud), and the browser
// fortress `pt11a` on day 10 at 8 a.m. (the finding's own view, `k-wet-meadow-crop.png`).
// MOCKUP_ONLY=<option ids>[:<view names>] draws only those (no sheets), to try one quickly.
import { mkdirSync } from 'node:fs';
import { crop, patch, sheet, shots, upscale, writePng } from './sheet.mjs';

const outDir = process.argv[2] ?? '../../../out/t1198-shots';
const D20 = 'test/mockups/t1198/saves/pt11-a-day20.deepholm';
const D50 = 'test/mockups/t1198/saves/pt11-a-day50.deepholm';
const B10 = 'test/mockups/t1198/saves/pt11a-d10.deepholm';

// The water's tint: a pale sky grey-blue, the glint's colour; the body and lip are it darkened.
const WATER = 0x9cb4c8;

/**
 * The puddles' picture, as tiles.ts source: `n` puddles a tile (`extra` more a variant step), each of
 * `lobes` round lobes (an uneven pool), radius `r0` plus up to `dr`. Its levels: `body`; the far edge
 * (the pixel beyond it toward the far corner off the puddle) `lip`; `glint`: 'rim' (the middle of
 * the far edge at 1, the rest of it the body) or 'streak' (a one-pixel row a third in from the far
 * edge, across the middle, at 1) or null.
 */
const puddleArt = ({ n, extra, lobes, r0, dr, body, lip, glint }) => `
const __E = 0.045;
function __pool(variant: number, k: number): { ca: number; cb: number; r: number } {
  return { ca: 0.28 + hash01(variant, k, 141) * 0.44, cb: 0.28 + hash01(variant, k, 142) * 0.44, r: ${r0} + hash01(variant, k, 143) * ${dr} };
}
function __inPuddle(a: number, b: number, variant: number): number {
  for (let k = 0; k < Math.floor(${n} + ${extra} * variant); k += 1) {
    const { ca, cb, r } = __pool(variant, k);
    for (let j = 0; j < ${lobes}; j += 1) {
      const oa = j === 0 ? 0 : (hash01(variant, k, j, 144) - 0.5) * 1.5 * r;
      const ob = j === 0 ? 0 : (hash01(variant, k, j, 145) - 0.5) * 1.5 * r;
      const rr = j === 0 ? r : r * (0.55 + hash01(variant, k, j, 146) * 0.3);
      if (Math.hypot((a - ca - oa) * 1.2, b - cb - ob) < rr) return k;
    }
  }
  return -1;
}
function __puddles(a: number, b: number, _px: number, _py: number, variant: number): number {
  const k = __inPuddle(a, b, variant);
  if (k < 0) return -1;
  const { ca, cb, r } = __pool(variant, k);
  const far = __inPuddle(a - __E, b - __E, variant) < 0;
  const mid = Math.abs(a - b - (ca - cb)) < 0.6 * r;
  ${glint === 'rim' ? 'if (far) return mid ? 1 : ' + body + ';' : ''}
  ${glint === 'streak' ? 'if (!far && mid && Math.abs(a + b - (ca + cb - 0.9 * r)) < __E) return 1;' : ''}
  return far ? ${lip} : ${body};
}`;

const TILES = 'src/render/sprites/art/tiles.ts';
const T_DEF = "definePartialFloor('tile:floor/puddles', { idle: puddles }, VARIANTS);";
const T_MUD = '  const p = puddles(a, b, px, py, variant);\n  if (p >= 0) return p;\n';
const art = (shape, mudToo) => patch(TILES, [
  [T_DEF, "definePartialFloor('tile:floor/puddles', { idle: __puddles }, VARIANTS);" + puddleArt(shape)],
  ...(mudToo ? [[T_MUD, '']] : []),
]);

const TERRAIN = 'src/render/iso/layers/terrain.ts';
const P_LINE = "  if (s.wet === true && !meadow && puddled(t)) ctx.sprite(tile, 'tile:floor/puddles', tile.sx, tile.sy, { variant: variantOf(t), tint: colors(ctx.palette).mud, alpha });";
const P_NONE = 'const puddled = (t: SceneTerrain): boolean => (t.variant >>> 24) % ISO_PUDDLE_ONE_IN === 0;';
/** The puddles' tint; `mudToo`: the mud tile's puddles drawn over it in the same tint (its own left out), 'all' on every mud tile, 'half' on one in 2. */
const tint = (expr, mudToo) => patch(TERRAIN, [
  [P_LINE, P_LINE.replace('colors(ctx.palette).mud', expr) + (mudToo ? `\n  if (s.key === 'tile:floor/mud' && ${mudToo === 'all' ? 'true' : '(t.variant >>> 24) % 2 === 0'}) ctx.sprite(tile, 'tile:floor/puddles', tile.sx, tile.sy, { variant: variantOf(t), tint: ${expr}, alpha });` : '')],
]);
const oneIn = (n) => patch('src/render/constants.ts', [['export const ISO_PUDDLE_ONE_IN = 3;', `export const ISO_PUDDLE_ONE_IN = ${n};`]]);

const ALL_OPTIONS = [
  { id: 'now', title: 'Now: mud-brown dots', plugins: [] },
  { id: 'A', title: 'A: dark water, glint', plugins: [art({ n: 2, extra: 1, lobes: 1, r0: 0.09, dr: 0.07, body: 0.42, lip: 0.42, glint: 'rim' }, true), tint(`0x${WATER.toString(16)}`, 'all')] },
  { id: 'B', title: 'B: 1 in 8, big, greyed', plugins: [art({ n: 1, extra: 0, lobes: 1, r0: 0.17, dr: 0.07, body: 0.44, lip: 0.44, glint: null }, false), tint('mix(colors(ctx.palette).mud, 0x808080, 0.4)', false), oneIn(8)] },
  { id: 'C', title: 'C: no puddles', plugins: [patch(TERRAIN, [[P_NONE, 'const puddled = (_t: SceneTerrain): boolean => false;']])] },
  { id: 'D', title: 'D: brook blue, 1 in 5', plugins: [art({ n: 1, extra: 0, lobes: 3, r0: 0.14, dr: 0.06, body: 0.62, lip: 0.38, glint: 'streak' }, true), tint("ctx.palette.color('water_1')", 'half'), oneIn(5)] },
];

// pt11-a saves stand at 1 a.m.: 550 ticks on is 12 noon (50 ticks an hour). pt11a-d10 stands at 8 a.m.
const ALL_VIEWS = [
  { name: 'meadow-z1-day', save: D20, skip: 550, centre: { x: 22, y: 20, z: 32 }, zoom: 1, w: 1280, h: 800, cell: { x: 540, y: 0 }, close: { x: 600, y: 20, k: 2 } },
  { name: 'meadow-z1-night', save: D20, skip: 0, centre: { x: 22, y: 20, z: 32 }, zoom: 1, w: 1280, h: 800, cell: { x: 540, y: 0 }, close: { x: 600, y: 20, k: 2 } },
  { name: 'meadow-z2-day', save: D20, skip: 550, centre: { x: 24, y: 28, z: 32 }, zoom: 2, w: 1280, h: 800 },
  { name: 'meadow-z2-night', save: D20, skip: 0, centre: { x: 24, y: 28, z: 32 }, zoom: 2, w: 1280, h: 800 },
  { name: 'meadow-z4-day', save: D20, skip: 550, centre: { x: 24, y: 28, z: 32 }, zoom: 4, w: 1280, h: 800, close: { x: 0, y: 200, k: 1 } },
  { name: 'meadow-z4-night', save: D20, skip: 0, centre: { x: 24, y: 28, z: 32 }, zoom: 4, w: 1280, h: 800, close: { x: 0, y: 200, k: 1 } },
  { name: 'browser-z2-day', save: B10, skip: 0, centre: { x: 50, y: 39, z: 28 }, zoom: 2, w: 1280, h: 800 },
  { name: 'mudfloor-z2-day', save: D50, skip: 550, centre: { x: 16, y: 30, z: 32 }, zoom: 2, w: 1280, h: 800 },
  { name: 'mudfloor-z4-day', save: D50, skip: 550, centre: { x: 16, y: 30, z: 32 }, zoom: 4, w: 1280, h: 800, close: { x: 0, y: 200, k: 1 } },
];

const [onlyO, onlyV] = (process.env.MOCKUP_ONLY ?? '').split(':');
const OPTIONS = onlyO ? ALL_OPTIONS.filter((o) => onlyO.split(',').includes(o.id)) : ALL_OPTIONS;
const VIEWS = onlyV ? ALL_VIEWS.filter((v) => onlyV.split(',').includes(v.name)) : ALL_VIEWS;
mkdirSync(outDir, { recursive: true });
const byOption = [];
for (const o of OPTIONS) {
  const pics = await shots(o.plugins, VIEWS);
  byOption.push(pics);
  for (const [k, v] of VIEWS.entries()) await writePng(`${outDir}/t1198-${o.id}-${v.name}.png`, pics[k]);
  console.log('option', o.id, 'done');
}
if (!process.env.MOCKUP_ONLY) {
  // The sixth cell: the pick (D) closer, a part of its picture `close` ({ x, y, k }: its top-left and scale; the middle, twice as large, by default).
  const PICK = OPTIONS.findIndex((o) => o.id === 'D');
  for (const [k, v] of VIEWS.entries()) {
    const cells = OPTIONS.map((o, n) => ({ title: o.title, picture: byOption[n][k], at: v.cell }));
    const p = byOption[PICK][k];
    const c = v.close ?? { x: Math.floor((p.width - 213) / 2), y: Math.floor((p.height - 200) / 2), k: 2 };
    cells.push(c.k === 2
      ? { title: 'D, twice as large', picture: upscale(crop(p, c.x, c.y, 213, 200), 2) }
      : { title: 'D, more of it', picture: p, at: { x: c.x, y: c.y } });
    const s = await sheet(cells);
    await writePng(`${outDir}/t1198-sheet-${v.name}.png`, s);
    if (v.name === 'meadow-z2-day') await writePng(`${outDir}/t1198-sheet.png`, s);
  }
}
console.log('wrote', outDir);
