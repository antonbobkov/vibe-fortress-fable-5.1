/**
 * The plants layer of the graphical map (23 § Graphical mode › Plants): trees, saplings and shrubs
 * by species, season and fruit in the static pass; crops by growth stage, with the ready sparkle,
 * in the moving pass. A tree is an occluder.
 *
 * Every plant is its `plant:<id>` sprite (`art/plants.ts`), whose states are one-frame animations
 * named by `treeAnim`, `cropAnim` and `shrubAnim`; the layer always names one, since a sprite asked
 * for an animation it lacks shows its first. The sprite's anchor is the tile's top centre, so a
 * tree's crown reaches into the level above and is drawn with the tile it stands on (23 › Draw
 * order). Nothing is mirrored: a plant has no facing, and its light stays on the upper left.
 *
 * - **Trees** take the calendar's season and one of two shapes by the tile's surface hash; a fungus
 *   tree's art draws its seasons alike. A tree and a shrub take step 2's plant shade by tile: the
 *   darker shade multiplies the picture, and the lighter one, which a multiply cannot draw over
 *   coloured art, leaves it as drawn.
 * - **Saplings** are their tree's `sapling` picture.
 * - **Shrubs** show fruit while they are mature (07's `shrubReady`, not regrowing after a gather or
 *   a graze), and an outdoor shrub its winter look in winter.
 * - **Crops** grow by the hour with no event, so they are drawn every frame: the crop on a farm tile
 *   at its stage, and a ready one with glints in `green` for one 500 ms phase in four, as the glyph
 *   map flashes it; with Reduced motion nothing sparkles.
 *
 * The static pictures change on a new season and on a shrub gathered, grazed or regrown: the
 * layer's dirty rule marks those.
 */

import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { PlantsReader } from '@systems/plants';
import type { Rgb } from '../../palette';
import { cropAnim, shrubAnim, treeAnim } from '../../sprites/art/plants';
import { registerDirtyRule } from '../layer-cache';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';

/** The plant shade's multiplier is a grey: white leaves the art as drawn. */
const WHITE: Rgb = 0xffffff;

/** The season a plant with no seasons, or out of the weather, is drawn in: summer. */
const NO_SEASON = 1;

/** The phases of the ready sparkle's cycle, and the one it shows in (the glyph map's flash). */
const SPARKLE_CYCLE = 4;

/** Where a ready crop's glints may sit, world px from the tile's top centre; three are drawn, picked by tile. */
const GLINT_SPOTS: readonly (readonly [number, number])[] = [
  [-7, -11],
  [5, -15],
  [0, -6],
  [8, -7],
  [-4, -18],
  [-10, -5],
];
const GLINTS = 3;

/** One of a tree's two shapes, by its tile's surface hash (bits the glyph map's variety does not read). */
export function treeShape(variant: number): number {
  return (variant >>> 16) & 1;
}

/** Whether a ready crop sparkles this frame (`animFrame` in `FLUID_ANIM_MS` phases): one phase in four, never with Reduced motion. */
export function cropSparkles(animFrame: number, reducedMotion: boolean): boolean {
  return !reducedMotion && ((animFrame % SPARKLE_CYCLE) + SPARKLE_CYCLE) % SPARKLE_CYCLE === 0;
}

export function drawPlants(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass === 'static') wildPlant(ctx, tile);
  else crop(ctx, tile);
}

/** A tree, sapling or shrub standing on the tile. */
function wildPlant(ctx: LayerContext, tile: LayerTile): void {
  const map = ctx.readers.map;
  const kind = map.kindAt(tile.i);
  if (kind !== TileKind.Tree && kind !== TileKind.Sapling && kind !== TileKind.Shrub) return;
  const t = ctx.scene.terrainAt(map, tile.i);
  if (t.plant === null) return;
  const key = `plant:${t.plant}`;
  const variant = t.variant;
  const season = ctx.readers.calendar.season;
  if (kind === TileKind.Sapling) {
    ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'sapling' });
    return;
  }
  const shade = ctx.surface.plantShade(WHITE, variant);
  if (kind === TileKind.Tree) {
    ctx.occluding(true);
    shaded(ctx, tile, key, treeAnim(season, treeShape(variant)), shade);
    ctx.occluding(false);
    return;
  }
  const outdoor = map.isOutdoor(tile.i);
  shaded(ctx, tile, key, shrubAnim(outdoor ? season : NO_SEASON, shrubFruit(ctx, tile.i)), shade);
}

/** A shrub has fruit to gather while it is mature; without 07 every shrub is. */
function shrubFruit(ctx: LayerContext, i: TileIndex): boolean {
  const readers = ctx.readers;
  return !readers.has('07') || readers.of<PlantsReader>('07').shrubReady(i);
}

/**
 * A plant's picture multiplied by its shade. A `plant:` sprite is drawn in colour (`tint: 'none'`),
 * which the context's sprite does not tint, so its op is made here. A sprite of the fallback chain
 * (a kind's picture, a glyph) is drawn by the context's rule, in its row's colour, unshaded.
 */
function shaded(ctx: LayerContext, tile: LayerTile, key: string, anim: string, shade: Rgb): void {
  const s = ctx.atlas.resolve(key);
  if (shade === WHITE || s.def === null || s.tint !== 'none') {
    ctx.sprite(tile, key, tile.sx, tile.sy, { anim });
    return;
  }
  const frame = ctx.atlas.frame(s, anim, 0, 0);
  const tint = tile.steps > 0 ? ctx.palette.dim(shade, tile.steps) : shade;
  ctx.push({ kind: 'sprite', frame, x: tile.sx, y: tile.sy, tint, alpha: 1 });
}

/** The crop on a farm tile at its stage, and a ready one's glints. */
function crop(ctx: LayerContext, tile: LayerTile): void {
  const c = ctx.scene.crop(tile.i);
  if (c === null) return;
  ctx.sprite(tile, `plant:${c.species}`, tile.sx, tile.sy, { anim: cropAnim(c.stage) });
  if (!c.ready || !cropSparkles(ctx.scene.animFrame, ctx.reducedMotion)) return;
  const green = ctx.palette.color('green');
  const white = ctx.palette.color('white');
  const first = ctx.scene.variant(ctx.readers.map, tile.i) % GLINT_SPOTS.length;
  for (let g = 0; g < GLINTS; g += 1) {
    const [dx, dy] = GLINT_SPOTS[(first + g * 2) % GLINT_SPOTS.length] as readonly [number, number];
    const x = tile.sx + dx;
    const y = tile.sy + dy;
    ctx.push({ kind: 'line', x0: x - 1, y0: y, x1: x + 1, y1: y, color: green, alpha: 1, dash: 0 });
    ctx.push({ kind: 'line', x0: x, y0: y - 1, x1: x, y1: y + 1, color: green, alpha: 1, dash: 0 });
    ctx.push({ kind: 'line', x0: x, y0: y, x1: x, y1: y, color: white, alpha: 1, dash: 0 });
  }
}

/** A new season redraws every tree and shrub; a shrub gathered, grazed or regrown redraws its tile. */
registerDirtyRule((e, marks) => {
  if (e.type === 'SeasonChanged') marks.all();
  else if (e.type === 'ShrubRegrown' || e.type === 'ShrubGrazed') {
    if (typeof e['tile'] === 'number') marks.tile(e['tile'] as TileIndex);
  } else if (e.type === 'JobCompleted' && e['jobType'] === 'gather' && typeof e['target'] === 'number') {
    marks.tile(e['target'] as TileIndex);
  }
});
