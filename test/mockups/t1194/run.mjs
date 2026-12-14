// `node test/mockups/t1194/run.mjs [outDir]` (not for master): T-1194's mock-ups, a hill above the
// view's level drawn as one blank slab, Now and options A, B and C, each drawn by the game's own iso
// renderer with `src/render/iso/layers/terrain.ts` patched as Vite loads it (C moves the camera only).
// Hidden things stay hidden: the surface a cut top takes is found by walking up its column, through
// blocks and undiscovered tiles alike (so a hidden cave looks like rock), to the first discovered
// tile that is not a block, within `HILL` levels, and only if it is outdoor ground (a floor, a plant,
// a boulder); nothing of an undiscovered tile is ever read.
//
// - Now: the cut plane, slate with hatching in the block's material, the hill's whole outline.
// - A: the cut takes a faint tint (`TINT`) of the surface straight above: grass green, sand, snow.
// - B: the surface above (its ground and its trees and shrubs) ghosted at `GHOST` alpha on the cut.
// - C: the view opens at the highest surface level within `RAISE` tiles of the view's centre (the
//   first view and Home would do this round the wagon); the slab is unchanged for a player who goes down.
//
// MOCKUP_DIR=<play-test 11's out folder>, MOCKUP_PT10=<play-test 10's pt10a-d13.deepholm>.
import { mkdirSync } from 'node:fs';
import { patch, sheet, shots, writePng } from './sheet.mjs';

const outDir = process.argv[2] ?? 'out/t-gfx-pt11-shots/t1194';
const PT11 = process.env.MOCKUP_DIR ?? '../../../out/t-playtest-11-shots';
const PT10 = process.env.MOCKUP_PT10 ?? '../../../out/t-playtest-10-shots/pt10a-d13.deepholm';
const YEAR = `${PT11}/year/perf/gfx-pt4`;
const HILL = 3;
const TINT = 0.35;
const GHOST = 0.45;
const RAISE = 8;

const T_FILE = 'src/render/iso/layers/terrain.ts';
const T_SECTION = "      ctx.sprite(tile, refinedKey(ctx, 'tile:cut/section', material), tile.sx, tile.sy, { tint: cutTint(ctx, material, vein) });";
const T_MARKS = "      if (vein) ctx.sprite(tile, refinedKey(ctx, 'tile:cut/marks', material), tile.sx, tile.sy, { tint: mix(tint, 0xffffff, CUT_VEIN_LIGHT) });";
const T_IMPORT = "import { viewDelta } from '../projection';";
const HELPERS = `${T_IMPORT}
import { drawPlants as __drawPlants } from './plants';
/** The outdoor ground straight above a cut top, within ${HILL} levels, through blocks and undiscovered tiles; or null. */
function __surfaceAbove(ctx: LayerContext, tile: LayerTile): number | null {
  const map = ctx.readers.map;
  for (let k = tile.z + 1; k <= tile.z + ${HILL} && k < map.d; k += 1) {
    const a = map.index(tile.x, tile.y, k);
    if ((map.flagsAt(a) & TileFlag.Discovered) === 0) continue;
    const kind = map.kindAt(a);
    if (kind === TileKind.Wall || kind === TileKind.Fortification) continue;
    if (!map.isOutdoor(a)) return null;
    return kind === TileKind.Floor || kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub || kind === TileKind.Boulder ? a : null;
  }
  return null;
}
/** The colour and picture of that ground: snow, ash, grass (a plant's tile on a hill is grass), mud, else its bare material. */
function __surfaceLook(ctx: LayerContext, a: number): { key: string; color: Rgb } {
  const map = ctx.readers.map;
  const t = ctx.scene.terrainAt(map, a);
  const c = colors(ctx.palette);
  const f = t.flags;
  const x = a % map.w;
  const y = Math.floor(a / map.w) % map.h;
  if ((f & SceneTerrainFlag.Ash) !== 0) return { key: 'tile:floor/ash', color: c.ash };
  if ((f & SceneTerrainFlag.Snow) !== 0) return { key: 'tile:floor/snow', color: c.snow };
  const plant = t.kind === TileKind.Tree || t.kind === TileKind.Sapling || t.kind === TileKind.Shrub;
  if (plant || (f & SceneTerrainFlag.Grass) !== 0) return { key: 'tile:floor/grass', color: ctx.surface.grassTone((f & SceneTerrainFlag.Dry) !== 0 ? c.grassDry : c.grass, x, y) };
  if ((f & SceneTerrainFlag.Mud) !== 0) return { key: 'tile:floor/mud', color: c.mud };
  return { key: 'tile:floor/rough', color: ctx.materialColor(t.material) };
}
function __hillTint(ctx: LayerContext, tile: LayerTile, cut: Rgb): Rgb {
  const a = __surfaceAbove(ctx, tile);
  return a === null ? cut : mix(cut, __surfaceLook(ctx, a).color, ${TINT});
}
/** The ground above and its plants, ghosted on the cut top (anchored one level up). */
function __ghost(ctx: LayerContext, tile: LayerTile): void {
  const a = __surfaceAbove(ctx, tile);
  if (a === null) return;
  const o = ctx.projection.projectView(0, 0, 1);
  const X = tile.sx + o.sx;
  const Y = tile.sy + o.sy;
  const look = __surfaceLook(ctx, a);
  ctx.sprite(tile, look.key, X, Y, { tint: look.color, alpha: ${GHOST} });
  const c = ctx as unknown as { push: (op: { alpha?: number }) => void };
  const push = c.push;
  c.push = (op) => push.call(ctx, { ...op, alpha: (op.alpha ?? 1) * ${GHOST} });
  try {
    __drawPlants(ctx, { ...tile, i: a as LayerTile['i'], sx: X, sy: Y, mask: CUT_SEEN }, 'static');
  } finally {
    delete (c as { push?: unknown }).push;
  }
}`;

const optionA = patch(T_FILE, [
  [T_SECTION, T_SECTION.replace('{ tint: cutTint(ctx, material, vein) }', '{ tint: __hillTint(ctx, tile, cutTint(ctx, material, vein)) }')],
  [T_IMPORT, HELPERS],
]);
const optionB = patch(T_FILE, [
  [T_MARKS, `${T_MARKS}\n      __ghost(ctx, tile);`],
  [T_IMPORT, HELPERS],
]);

const OPTIONS = [
  { id: 'now', title: 'Now: the slab', plugins: [] },
  { id: 'A', title: 'A: tint of the ground above', plugins: [optionA] },
  { id: 'B', title: 'B: the hill top ghosted', plugins: [optionB] },
  { id: 'C', title: 'C: open on the hill top', plugins: [], raise: RAISE },
];

const VIEWS = [
  { name: 'arrival-z1-day', save: `${PT11}/pt11a-d0.deepholm`, centre: { x: 44, y: 9, z: 28 }, zoom: 1, w: 1280, h: 800 },
  { name: 'arrival-z2-day', save: `${PT11}/pt11a-d0.deepholm`, centre: { x: 44, y: 9, z: 28 }, zoom: 2, w: 1280, h: 800 },
  { name: 'arrival-z2-night', save: `${PT11}/pt11a-night.deepholm`, centre: { x: 44, y: 9, z: 28 }, zoom: 2, w: 1280, h: 800 },
  { name: 'pt11a-d20-z1-day', save: `${YEAR}/pt11-a-day20.deepholm`, centre: { x: 22, y: 14, z: 32 }, zoom: 1, w: 1280, h: 800, skip: 500 },
  { name: 'pt11a-d20-z1-night', save: `${YEAR}/pt11-a-day20.deepholm`, centre: { x: 22, y: 14, z: 32 }, zoom: 1, w: 1280, h: 800 },
  { name: 'pt10a-z1-day', save: PT10, centre: { x: 90, y: 50, z: 28 }, zoom: 1, w: 1280, h: 800 },
  { name: 'pt10a-z2-night', save: PT10, centre: { x: 90, y: 50, z: 28 }, zoom: 2, w: 1280, h: 800, skip: 900 },
];

mkdirSync(outDir, { recursive: true });
const byOption = [];
for (const o of OPTIONS) {
  const pics = await shots(o.plugins, VIEWS.map((v) => ({ ...v, raise: o.raise })));
  byOption.push(pics);
  for (const [k, v] of VIEWS.entries()) await writePng(`${outDir}/t1194-${o.id}-${v.name}.png`, pics[k]);
  console.log('option', o.id, 'done');
}
for (const [k, v] of VIEWS.entries()) {
  const s = await sheet(OPTIONS.map((o, n) => ({ title: o.title, picture: byOption[n][k] })));
  await writePng(`${outDir}/t1194-sheet-${v.name}.png`, s);
}
console.log('wrote', outDir);
