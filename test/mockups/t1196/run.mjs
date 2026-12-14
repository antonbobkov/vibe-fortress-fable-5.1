// `node test/mockups/t1196/run.mjs [outDir]` (not for master): T-1196's mock-ups, a fire's light on
// the cut rock round its hall, Now and options A, B and C, each drawn by the game's own iso renderer
// with `src/render/iso/renderer.ts` and `layers/terrain.ts` patched as Vite loads them. Only the cut
// plane on a wall's top changes: the wall's faces onto the lit floor keep their light in every option.
//
// - Now: the cut top of a wall takes the wall's light (`ISO_FIRE_LIGHT_WALL` of the floor before it):
//   warm smudges on the rock round a lit hall, where the pool reached the ring.
// - A: the cut top keeps the shade it would have with no fire light (the underground's), as the rock
//   beyond the ring.
// - B: every wall beside a lit floor (8 sides) has the same small share of light on its cut top
//   (`RING_PARTS` parts), the rest none: an even soft rim round the hall.
// - (C, dropped: A, and a thin warm line on the cut top's edges that border a lit floor; its lines
//   did not land on the edges at zoom 3 in the raster backend, so it is not shown.)
//
// MOCKUP_SAVE=<play-test 11's pt11-a-day150.deepholm> (its year/perf/gfx-pt4 folder).
import { mkdirSync } from 'node:fs';
import { patch, sheet, shots, writePng } from './sheet.mjs';

const outDir = process.argv[2] ?? 'out/t-gfx-pt11-shots/t1196';
const SAVE = process.env.MOCKUP_SAVE ?? '../../../out/t-playtest-11-shots/year/perf/gfx-pt4/pt11-a-day150.deepholm';
const HALLS = 'test/fixtures/played-halls.deepholm';
const RING_PARTS = 1;

// The renderer: each tile's shade with no fire light (`__base`), and for a wall the world sides (and
// corners) on its level where a floor (not a wall) has light (`__ring`, bits by `__STEPS`).
const R_FILE = 'src/render/iso/renderer.ts';
const R_LINE = '    tile.steps = litSteps(this.outdoor, how, part);';
const R_EDIT = `${R_LINE}
    (tile as unknown as { __base: number }).__base = litSteps(this.outdoor, how, 0);
    let __ring = 0;
    if (map.kindAt(i) === TileKind.Wall) {
      for (let k = 0; k < 8; k += 1) {
        const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]][k] as [number, number];
        const nx = tile.x + dx;
        const ny = tile.y + dy;
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        const n = i + dy * map.w + dx;
        if (map.kindAt(n) !== TileKind.Wall && fire.at(n, plane) > 0) __ring |= 1 << k;
      }
    }
    (tile as unknown as { __ring: number }).__ring = __ring;`;

const T_FILE = 'src/render/iso/layers/terrain.ts';
const T_SECTION = "      ctx.sprite(tile, refinedKey(ctx, 'tile:cut/section', material), tile.sx, tile.sy, { tint: cutTint(ctx, material, vein) });\n      if (vein) ctx.sprite(tile, refinedKey(ctx, 'tile:cut/marks', material), tile.sx, tile.sy, { tint: mix(tint, 0xffffff, CUT_VEIN_LIGHT) });";
const T_SECTION_LIT = "      ctx.sprite(tile, refinedKey(ctx, 'tile:cut/section', material), tile.sx, tile.sy, { tint: cutTint(ctx, material, vein), ...__cutLight(tile) });\n      if (vein) ctx.sprite(tile, refinedKey(ctx, 'tile:cut/marks', material), tile.sx, tile.sy, { tint: mix(tint, 0xffffff, CUT_VEIN_LIGHT), ...__cutLight(tile) });";
const T_IMPORT = "import { viewDelta } from '../projection';";

/** The cut top's light: `rule` is the body of a function of (base, ring) returning { steps, light }. */
const cutLight = (rule, lip) => patch(T_FILE, [
  [T_SECTION, T_SECTION_LIT + (lip ? '\n      __lip(ctx, tile);' : '')],
  [T_IMPORT, `${T_IMPORT}
function __cutLight(tile: LayerTile): { steps: number; light: number } | Record<string, never> {
  const base = (tile as unknown as { __base?: number }).__base;
  const ring = (tile as unknown as { __ring?: number }).__ring ?? 0;
  if (base === undefined) return {};
  ${rule}
}
/** A thin warm line on each edge of the cut top that borders a lit floor (a side, not a corner). */
function __lip(ctx: LayerContext, tile: LayerTile): void {
  const ring = (tile as unknown as { __ring?: number }).__ring ?? 0;
  // The top's corners, from the tile's anchor (its top centre on its floor plane), one level up.
  const P = (u: number, v: number) => {
    const o = ctx.projection.projectView(u - 0.5, v - 0.5, 1);
    return { sx: tile.sx + o.sx, sy: tile.sy + o.sy };
  };
  const W = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let k = 0; k < 4; k += 1) {
    if ((ring & (1 << k)) === 0) continue;
    const [dx, dy] = W[k] as [number, number];
    const { du, dv } = viewDelta(dx, dy, ctx.turn);
    const [u0, v0, u1, v1] = dv < 0 ? [0, 0, 1, 0] : du > 0 ? [1, 0, 1, 1] : dv > 0 ? [0, 1, 1, 1] : [0, 0, 0, 1];
    const p0 = P(u0 as number, v0 as number);
    const p1 = P(u1 as number, v1 as number);
    ctx.push({ kind: 'line', x0: p0.sx, y0: p0.sy, x1: p1.sx, y1: p1.sy, color: 0xffa854, alpha: 0.55, dash: 0 });
  }
}`],
]);

const ALL_OPTIONS = [
  { id: 'now', title: 'Now: the wall\'s light on its cut', plugins: [] },
  { id: 'A', title: 'A: cut keeps the rock\'s shade', plugins: [patch(R_FILE, [[R_LINE, R_EDIT]]), cutLight('return { steps: base, light: 0 };', false)] },
  { id: 'B', title: 'B: an even soft rim', plugins: [patch(R_FILE, [[R_LINE, R_EDIT]]), cutLight(`return ring !== 0 ? { steps: base * (1 - ${RING_PARTS} / 8), light: ${RING_PARTS} } : { steps: base, light: 0 };`, false)] },
  // C was tried and dropped: the raster backend placed its line ops off the cut's edges at zoom 3.
  // { id: 'C', title: 'C: A, the lip lit', plugins: [patch(R_FILE, [[R_LINE, R_EDIT]]), cutLight('return { steps: base, light: 0 };', true)] },
];

const ALL_VIEWS = [
  { name: 'shops-z1', save: SAVE, centre: { x: 20, y: 18, z: 26 }, zoom: 1, w: 1280, h: 800, skip: 500 },
  { name: 'kiln-z3', save: SAVE, centre: { x: 8, y: 21, z: 26 }, zoom: 3, w: 1280, h: 800, skip: 500 },
  { name: 'hearth-z2', save: HALLS, centre: { x: 27, y: 14, z: 26 }, zoom: 2, w: 1280, h: 800 },
];

// MOCKUP_ONLY=<option ids>[:<view names>] draws only those (no sheets), to try one quickly.
const [onlyO, onlyV] = (process.env.MOCKUP_ONLY ?? '').split(':');
const OPTIONS = onlyO ? ALL_OPTIONS.filter((o) => onlyO.split(',').includes(o.id)) : ALL_OPTIONS;
const VIEWS = onlyV ? ALL_VIEWS.filter((v) => onlyV.split(',').includes(v.name)) : ALL_VIEWS;
mkdirSync(outDir, { recursive: true });
const byOption = [];
for (const o of OPTIONS) {
  const pics = await shots(o.plugins, VIEWS);
  byOption.push(pics);
  for (const [k, v] of VIEWS.entries()) await writePng(`${outDir}/t1196-${o.id}-${v.name}.png`, pics[k]);
  console.log('option', o.id, 'done');
}
if (!process.env.MOCKUP_ONLY) for (const [k, v] of VIEWS.entries()) {
  const s = await sheet(OPTIONS.map((o, n) => ({ title: o.title, picture: byOption[n][k] })));
  await writePng(`${outDir}/t1196-sheet-${v.name}.png`, s);
}
console.log('wrote', outDir);
