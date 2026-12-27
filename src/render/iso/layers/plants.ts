/**
 * The plants layer of the graphical map (23 § Graphical mode › Plants): trees, saplings and shrubs
 * by species, season and fruit in the static pass; crops by growth stage, with the ready sparkle,
 * in the moving pass.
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
 * - **Snow.** A tree, sapling or shrub whose tile is snowed (and not ashen) wears snow whatever the
 *   season: out of winter its season's look with a snow cap (`treeAnim`'s, `saplingAnim`'s and
 *   `shrubAnim`'s `snowed`). The snow comes and goes with 03's `TilesChanged`, which dirties the chunk,
 *   staggered tile by tile as the ground's (`snow-stagger.ts`).
 * - **Crops** grow by the hour with no event, so they are drawn every frame: the crop on a farm tile
 *   at its stage, and a ready one with glints in `green` for one 500 ms phase in four, as the glyph
 *   map flashes it; with Reduced motion nothing sparkles. A crop seen to lose a stage (07's
 *   heatwave wilting, which has no event) is drawn `withered` until it is seen to grow one again:
 *   the layer remembers each crop's stage as it last drew it.
 * - **Stumps.** A tree felled (03's `TreeFelled`, heard through `layer-events.ts`) leaves its
 *   `stump` on the floor it became for {@link STUMP_TICKS} from the first frame after, drawn with the
 *   moving pictures; the memory is the renderer's and is not saved.
 * - **Kind pictures.** A plant whose row has no art of its own is drawn by its kind's
 *   (`plant-kind:<kind>`, `art/plants-base.ts`), in greys tinted by its row's colour, and takes the
 *   plant shade as its own art would: the row's colour times the shade.
 *
 * - **Undiscovered.** Nothing is drawn on an undiscovered tile: it is unexplored rock until 03's
 *   `TilesDiscovered`, which dirties its chunk.
 *
 * The static pictures change on a new season and on a shrub gathered, grazed or regrown: the
 * layer's dirty rule marks those.
 */

import { MOCK } from '../../mock-looks';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { PlantsReader } from '@systems/plants';
import { ISO_CHOP_RING_COLOR, ISO_LEVEL_PX, ISO_TILE_H, ISO_TILE_W, ISO_ZONE_RULE_ALPHA } from '../../constants';
import type { Rgb } from '../../palette';
import type { SceneLayers } from '../../scene/scene';
import { OVERLAY_DESIGNATIONS, SceneTerrainFlag } from '../../scene/types';
import { cropAnim, saplingAnim, shrubAnim, treeAnim } from '../../sprites/art/plants';
import { CUT_UNDISCOVERED } from '../cut';
import { registerDirtyRule } from '../layer-cache';
import { registerEventRule } from '../layer-events';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';
import { shownTerrain } from '../snow-stagger';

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

/** How long a felled tree's stump stays on its floor: a game day. */
export const STUMP_TICKS = TICKS_PER_DAY;

/** A felled tree's stump: its species, and the tick it goes (NaN until a frame first sees it). */
interface Stump {
  readonly species: string;
  until: number;
}

/** A crop as the layer last drew it: its species, its stage, and whether it has wilted since it last grew. */
interface CropSeen {
  readonly species: string;
  stage: number;
  withered: boolean;
}

/** The layer's memory for one renderer (one scene): the stumps and the crops seen, for one map. */
interface PlantMemory {
  map: unknown;
  readonly stumps: Map<TileIndex, Stump>;
  readonly crops: Map<TileIndex, CropSeen>;
  /** Stumps heard of and not yet given their time. */
  fresh: number;
}

const memories = new WeakMap<SceneLayers, PlantMemory>();

function memoryOf(scene: SceneLayers): PlantMemory {
  let m = memories.get(scene);
  if (m === undefined) {
    m = { map: null, stumps: new Map(), crops: new Map(), fresh: 0 };
    memories.set(scene, m);
  }
  return m;
}

/** A tree felled: its stump, to be shown from the next frame. */
registerEventRule((scene, events) => {
  for (const e of events) {
    if (e.type !== 'TreeFelled' || typeof e['tile'] !== 'number') continue;
    const m = memoryOf(scene);
    m.stumps.set(e['tile'] as TileIndex, { species: String(e['species'] ?? ''), until: Number.NaN });
    m.fresh += 1;
  }
});

/** The stumps the renderer of `scene` remembers, by tile (for the tests). */
export function stumpsOf(scene: SceneLayers): ReadonlyMap<TileIndex, { readonly species: string; readonly until: number }> {
  return memories.get(scene)?.stumps ?? new Map();
}

/** One of a tree's two shapes, by its tile's surface hash (bits the glyph map's variety does not read). */
export function treeShape(variant: number): number {
  return (variant >>> 16) & 1;
}

/** Whether a ready crop sparkles this frame (`animFrame` in `FLUID_ANIM_MS` phases): one phase in four, never with Reduced motion. */
export function cropSparkles(animFrame: number, reducedMotion: boolean): boolean {
  return !reducedMotion && ((animFrame % SPARKLE_CYCLE) + SPARKLE_CYCLE) % SPARKLE_CYCLE === 0;
}

export function drawPlants(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  // An undiscovered tile is drawn as unexplored rock: a cavern's tree or shrub there is not shown (play-test 8).
  if ((tile.mask & CUT_UNDISCOVERED) !== 0) return;
  if (pass === 'static') {
    wildPlant(ctx, tile);
    if (MOCK.standing !== null) MOCK.standing(ctx as never, tile as never);
    return;
  }
  const m = memoryOn(ctx);
  crop(ctx, tile, m);
  stump(ctx, tile, m);
}

/** The layer's memory, on the frame's map (a new map, a load or a new world, forgets the old one's), its fresh stumps given their time. */
function memoryOn(ctx: LayerContext): PlantMemory {
  const m = memoryOf(ctx.scene);
  if (m.map !== ctx.readers.map) {
    // A new map (a load, a new world): what was remembered was of the old one.
    if (m.map !== null) {
      m.stumps.clear();
      m.crops.clear();
      m.fresh = 0;
    }
    m.map = ctx.readers.map;
  }
  if (m.fresh > 0) {
    const tick = ctx.readers.calendar.tick;
    for (const st of m.stumps.values()) if (Number.isNaN(st.until)) st.until = tick + STUMP_TICKS;
    m.fresh = 0;
  }
  return m;
}

/**
 * Where this layer may draw in the moving pass (`MovingTilesFn`): the tile of every crop, of every
 * crop it remembers (so a crop gone is forgotten when its tile is seen) and of every stump.
 */
export function plantTiles(ctx: LayerContext): ReadonlySet<TileIndex> {
  const m = memoryOn(ctx);
  const out = new Set<TileIndex>(m.crops.keys());
  for (const i of m.stumps.keys()) out.add(i);
  if (ctx.readers.has('07')) {
    const entities = ctx.readers.entities;
    for (const id of entities.with(C.Crop)) {
      const c = entities.get(id, C.Crop);
      if (c !== undefined) out.add(c.tile);
    }
  }
  return out;
}

/** A felled tree's stump on the floor it left, for a day from the first frame after its felling. */
function stump(ctx: LayerContext, tile: LayerTile, m: PlantMemory): void {
  if (m.stumps.size === 0) return;
  const tick = ctx.readers.calendar.tick;
  const st = m.stumps.get(tile.i);
  if (st === undefined) return;
  if (tick >= st.until || ctx.readers.map.kindAt(tile.i) !== TileKind.Floor) {
    m.stumps.delete(tile.i);
    return;
  }
  if (st.species === '' || ctx.scene.building(tile.i) !== null || ctx.scene.crop(tile.i) !== null) return;
  ctx.sprite(tile, `plant:${st.species}`, tile.sx, tile.sy, { anim: 'stump' });
}

/** A tree, sapling or shrub standing on the tile. */
function wildPlant(ctx: LayerContext, tile: LayerTile): void {
  plantAt(ctx, tile, tile.i, tile.sx, tile.sy, 1, tile.steps, tile.light ?? 0);
  // What grows on the hill of a tale's place is drawn with the hill (`terrain.ts`'s mound).
  if (ctx.scene.dressed && ctx.scene.mound(tile.i)) plantAt(ctx, tile, tile.i + ctx.readers.map.w * ctx.readers.map.h, tile.sx, tile.sy - ISO_LEVEL_PX, 1, tile.steps, tile.light ?? 0);
}

/** The wild plant of tile `i`, if any, anchored at world px `(x, y)`, at `alpha`, lit by `steps` and `light`. */
function plantAt(ctx: LayerContext, tile: LayerTile, i: TileIndex, x: number, y: number, alpha: number, steps: number, light: number): void {
  const map = ctx.readers.map;
  const kind = map.kindAt(i);
  if (kind !== TileKind.Tree && kind !== TileKind.Sapling && kind !== TileKind.Shrub) return;
  const t = shownTerrain(ctx.scene, map, i, ctx.readers.calendar.tick, ctx.scene.terrainAt(map, i));
  if (t.plant === null) return;
  const key = `plant:${t.plant}`;
  const variant = t.variant;
  const season = ctx.readers.calendar.season;
  const snowed = (t.flags & (SceneTerrainFlag.Snow | SceneTerrainFlag.Ash)) === SceneTerrainFlag.Snow;
  if (kind === TileKind.Sapling) {
    ctx.sprite(tile, key, x, y, { anim: saplingAnim(snowed), alpha, steps, light });
    return;
  }
  const shade = ctx.surface.plantShade(WHITE, variant);
  if (kind === TileKind.Tree) {
    shaded(ctx, tile, key, treeAnim(season, treeShape(variant), snowed), shade, x, y, alpha, steps, light);
    if (i === tile.i && tile.z === ctx.viewZ && map.designationAt(i) === Designation.Chop && ctx.scene.overlayOn(OVERLAY_DESIGNATIONS)) chopRing(ctx, x, y, steps);
    return;
  }
  const outdoor = map.isOutdoor(i);
  shaded(ctx, tile, key, shrubAnim(outdoor ? season : NO_SEASON, shrubFruit(ctx, i), outdoor && snowed), shade, x, y, alpha, steps, light);
}

/**
 * A chop mark's outline drawn over the tree it marks (its diamond lies on the ground, under the
 * crown): a pale ring round the foot, two lines with a dark rule inside, steady.
 */
function chopRing(ctx: LayerContext, x: number, y: number, steps: number): void {
  const c = steps > 0 ? ctx.palette.dim(ISO_CHOP_RING_COLOR, steps) : ISO_CHOP_RING_COLOR;
  const ring = (inset: number, color: Rgb, alpha: number): void => {
    ctx.push({ kind: 'diamond', x, y, w: ISO_TILE_W - inset, h: ISO_TILE_H - inset, color, alpha, fill: false });
  };
  ring(4, c, 1);
  ring(6, c, 1);
  ring(8, 0x000000, ISO_ZONE_RULE_ALPHA);
}

/** A shrub has fruit to gather while it is mature; without 07 every shrub is. */
function shrubFruit(ctx: LayerContext, i: TileIndex): boolean {
  const readers = ctx.readers;
  return !readers.has('07') || readers.of<PlantsReader>('07').shrubReady(i);
}

/**
 * A plant's picture multiplied by its shade. A `plant:` sprite is drawn in colour (`tint: 'none'`),
 * which the context's sprite does not tint, so its op is made here. A kind's picture
 * (`plant-kind:<kind>`, greys tinted by the row's colour) takes the row's colour times the shade;
 * the glyph fallback is drawn by the context's rule, in its row's colour, unshaded.
 */
function shaded(ctx: LayerContext, tile: LayerTile, key: string, anim: string, shade: Rgb, x: number, y: number, alpha: number, steps: number, light: number): void {
  const s = ctx.atlas.resolve(key);
  if (shade === WHITE || s.def === null || s.tint === 'material') {
    ctx.sprite(tile, key, x, y, { anim, alpha, steps, light });
    return;
  }
  const frame = ctx.atlas.frame(s, anim, 0, 0);
  const tinted = s.tint === 'species' ? times(s.fg ?? WHITE, shade) : shade;
  const tint = steps > 0 || light > 0 ? ctx.palette.lit(tinted, steps, light) : tinted;
  ctx.push({ kind: 'sprite', frame, x, y, tint, alpha });
}

/** Two colours multiplied channel by channel. */
function times(a: Rgb, b: Rgb): Rgb {
  const ch = (shift: number): number => Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** The crop on a farm tile at its stage (withered since it lost one), and a ready one's glints. */
function crop(ctx: LayerContext, tile: LayerTile, m: PlantMemory): void {
  const c = ctx.scene.crop(tile.i);
  if (c === null) {
    m.crops.delete(tile.i);
    return;
  }
  let seen = m.crops.get(tile.i);
  if (seen === undefined || seen.species !== c.species) {
    seen = { species: c.species, stage: c.stage, withered: false };
    m.crops.set(tile.i, seen);
  } else if (c.stage !== seen.stage) {
    seen.withered = c.stage < seen.stage;
    seen.stage = c.stage;
  }
  ctx.sprite(tile, `plant:${c.species}`, tile.sx, tile.sy, { anim: cropAnim(c.stage, seen.withered) });
  if (seen.withered || !c.ready || !cropSparkles(ctx.scene.animFrame, ctx.reducedMotion)) return;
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
