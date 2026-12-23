/**
 * The fluids layer of the graphical map (23 § Graphical mode › Fluids, fire and weather): water and
 * magma at their level, the light moving on an active surface, mist and smoke veils and flames.
 *
 * - **Static pass** (the chunk's cached layer): the surface of every water or magma tile, still,
 *   at `level / FLUID_MAX_LEVEL` of its level's height (whole px, `fluidHeightPx`), and the +u and
 *   +v sides the view sees where the tile in front on the same level is not a block and holds less
 *   of it. Water is `fluid:water` in greys tinted by its colour ({@link waterLook}: the shallows a
 *   dwarf wades by band of the water ramp, water deep enough to drown in one dark colour that
 *   darkens a little with depth), at its opacity, so the floor shows through at levels 1 and 2,
 *   with a few glints in their own colour; magma is `fluid:magma` the same with the magma ramp, opaque, its seams
 *   glowing in their own colours, and drawn with no lighting step since it lights itself. A level change comes with 04's `FluidsChanged`, which
 *   dirties the chunk. Frozen water is ice, a block or floor of `ice` that the terrain layer draws.
 * - **Moving pass** (every frame): on an active tile (04's `isActive`, which turns off with no
 *   event when the tile settles, so it is never cached) the surface's light flowing in four frames
 *   on the presentation clock, the active tiles and their levels read as its frame changes (T-1115:
 *   a river 04 moves between levels at every step does not move its light at every step); mist and
 *   smoke as veils drifting over the tile; a burning tile's
 *   flames, three frames, unlit by the night like magma, and a burning tree's crown alight too.
 *   With Reduced motion the clock is 0: every animation shows its first frame.
 * - **A burning block** (a wooden wall or fortification alight; 05): its static pass marks it as
 *   having moving pictures, and the renderer's moving pass calls {@link drawBlockFire} on it, which
 *   stands its flames on its top, three frames on the clock, unlit by the night; the occluders in
 *   front of it are drawn again over them as over any moving picture. The burning flag's change
 *   comes with 03's `TilesChanged`, which dirties the chunk, so the mark comes and goes with the fire.
 */

import { TileFlag, TileKind } from '@core/map3d';
import { FLUID_DEEP_LEVEL, FLUID_MAX_LEVEL } from '@core/constants';
import { ISO_DEEP_WATER_MIX, ISO_FRAME_MS, ISO_LEVEL_PX, ISO_MERE_ALPHA, ISO_MERE_GLINT_ALPHA, ISO_VEIL_ALPHA, ISO_VEIL_SLOW, ISO_WATER_ALPHA } from '../../constants';
import { PaletteMemo, type Palette, type Rgb } from '../../palette';
import { hash01, mix } from '../../sprites/raster';
import type { SceneFluid } from '../../scene/types';
import { fluidBand, fluidHeightPx, GLINT_VARIANTS, magmaVariant, surfaceVariant } from '../../sprites/art/fluids';
import type { MapReader } from '@core/readers';
import type { TileIndex } from '@core/types';
import { CUT_BLOCK, CUT_TOP, CUT_UNDISCOVERED } from '../cut';
import { lightSwitch } from '../look-switch';
import { worldDelta } from '../projection';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';
import type { SceneLayers } from '../../scene/scene';

/** How far above the floor a burning tree's crown burns, world px. */
const CROWN_PX = 22;

/** The water and magma ramps' colours by band (levels 1–2, 3–4, 5–6, 7), read once per palette. */
const rampOf = new PaletteMemo<{ readonly water: readonly Rgb[]; readonly magma: readonly Rgb[] }>();
function ramps(palette: Palette): { readonly water: readonly Rgb[]; readonly magma: readonly Rgb[] } {
  let r = rampOf.get(palette);
  if (r === undefined) {
    const of = (ids: readonly string[]): readonly Rgb[] => ids.map((id) => palette.color(id));
    r = { water: of(['water_1', 'water_2', 'water_3', 'water_7']), magma: of(['magma_1', 'magma_2', 'magma_3', 'magma_7']) };
    rampOf.set(palette, r);
  }
  return r;
}

/** A tile's glints, by its world place, so neighbours differ. */
function glintOf(tile: LayerTile): number {
  return (((tile.x * 7 + tile.y * 13 + tile.z * 5) % GLINT_VARIANTS) + GLINT_VARIANTS) % GLINT_VARIANTS;
}

/**
 * Where the moving pass may draw this frame: the active tiles, the misty, the smoky and the burning
 * (a burning block's flames are the block's moving pass); any tile when the readers do not list them.
 */
export function fluidTiles(ctx: LayerContext): ReadonlySet<TileIndex> | null {
  const tiles = ctx.scene.movingFluidTiles();
  const m = lightsOf(ctx.scene);
  if (tiles === null) {
    // Any tile: the light read on each as it is now.
    m.lit = null;
    return null;
  }
  const step = Math.floor(ctx.animMs / ISO_FRAME_MS);
  if (m.lit === null || m.map !== ctx.readers.map || m.step !== step || lightSwitch.off) {
    m.map = ctx.readers.map;
    m.step = step;
    const lit = new Map<TileIndex, number>();
    for (const i of tiles) {
      const f = ctx.scene.fluid(i);
      if (liquid(f) && f.active) lit.set(i, f.level | (f.kind === 'magma' ? MAGMA_BIT : 0));
    }
    m.lit = lit;
  }
  // The tiles lit at the light's last frame, and those whose mist, smoke or fire may move now (a set, so the renderer visits its tiles alone).
  let out: Set<TileIndex> | null = null;
  for (const i of m.lit.keys()) {
    if (tiles.has(i)) continue;
    out ??= new Set(tiles);
    out.add(i);
  }
  return out ?? tiles;
}

/** A lit surface's magma bit, beside its level ({@link FlowLights}). */
const MAGMA_BIT = 0x100;

/**
 * The flowing light's memory for one renderer (23 § State: the animation phase): the active surfaces
 * and their levels as the light's frame last changed (every `ISO_FRAME_MS` of the presentation clock),
 * by tile, each its level with {@link MAGMA_BIT} for magma; null when the readers do not list the
 * active tiles (the light is read on each tile as it is).
 */
interface FlowLights {
  map: MapReader | null;
  step: number;
  lit: Map<TileIndex, number> | null;
}

const flowLights = new WeakMap<SceneLayers, FlowLights>();

function lightsOf(scene: SceneLayers): FlowLights {
  let m = flowLights.get(scene);
  if (m === undefined) {
    m = { map: null, step: 0, lit: null };
    flowLights.set(scene, m);
  }
  return m;
}

/** Whether a tile shows a liquid surface (water or magma, not ice). */
function liquid(f: SceneFluid | null): f is SceneFluid & { kind: 'water' | 'magma' } {
  return f !== null && f.kind !== null && !f.frozen && f.level > 0;
}

export function drawFluids(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if ((tile.mask & CUT_BLOCK) !== 0) {
    if (pass === 'static') blockFire(ctx, tile);
    return;
  }
  const f = ctx.scene.fluid(tile.i);
  if (pass === 'static') {
    if (liquid(f)) surface(ctx, tile, f);
    return;
  }
  const tMs = ctx.reducedMotion ? 0 : ctx.animMs;
  // The flowing light, as the surface was at the light's last frame (as it is now when the active tiles are not listed).
  const lit = lightsOf(ctx.scene).lit;
  const at = lit === null ? (liquid(f) && f.active ? f.level | (f.kind === 'magma' ? MAGMA_BIT : 0) : undefined) : lit.get(tile.i);
  if (at !== undefined) {
    const lh = fluidHeightPx(at & ~MAGMA_BIT);
    if ((at & MAGMA_BIT) !== 0) ctx.sprite(tile, 'fluid:magma-light', tile.sx, tile.sy - lh, { anim: 'flow', tMs, steps: 0 });
    else ctx.sprite(tile, 'fluid:water-light', tile.sx, tile.sy - lh, { anim: 'flow', tMs });
  }
  if (f === null) return;
  const h = liquid(f) ? fluidHeightPx(f.level) : 0;
  if (f.mist) veil(ctx, tile, 'fx:veil/mist', tile.sx, tile.sy - h);
  if (f.smoke) veil(ctx, tile, 'fx:veil/smoke', tile.sx, tile.sy - h);
  if (f.burning) {
    ctx.sprite(tile, 'fx:fire', tile.sx, tile.sy - h, { anim: 'burn', tMs, steps: 0 });
    if (ctx.readers.map.kindAt(tile.i) === TileKind.Tree) ctx.sprite(tile, 'fx:fire', tile.sx, tile.sy - CROWN_PX, { anim: 'burn', tMs: ctx.reducedMotion ? 0 : tMs + ISO_FRAME_MS, steps: 0 });
  }
}

/** Whether a block shows flames: it burns and its top is drawn. */
function blockBurns(ctx: LayerContext, tile: LayerTile): boolean {
  return (tile.mask & CUT_TOP) !== 0 && (tile.mask & CUT_UNDISCOVERED) === 0 && ctx.scene.fluid(tile.i)?.burning === true;
}

/** The static pass on a burning block: it has moving pictures, its flames. */
function blockFire(ctx: LayerContext, tile: LayerTile): void {
  if (blockBurns(ctx, tile)) ctx.moving?.();
}

/**
 * A burning block's flames on its top, where its top is drawn, in the moving pass: three frames on
 * the presentation clock (the first with Reduced motion), unlit by the night.
 */
export function drawBlockFire(ctx: LayerContext, tile: LayerTile): void {
  if (!blockBurns(ctx, tile)) return;
  ctx.sprite(tile, 'fx:fire', tile.sx, tile.sy - ISO_LEVEL_PX, { anim: 'burn', tMs: ctx.reducedMotion ? 0 : ctx.animMs, steps: 0 });
}

/**
 * A veil over a tile (mist, smoke, and the weather's fog, heat and frost), in its first animation,
 * a frame every {@link ISO_VEIL_SLOW} sprite frames. Each tile starts its drift at a frame its hash
 * picks, so the veils of a field do not line up into stripes; with Reduced motion each keeps that
 * frame, still.
 */
export function veil(ctx: LayerContext, tile: LayerTile, key: string, x: number, y: number): void {
  const s = ctx.atlas.resolve(key);
  const anim = s.def === null ? 'idle' : (Object.keys(s.def.frames)[0] as string);
  const frames = s.def?.frames[anim] ?? 1;
  const phase = tilePhase(tile) % frames;
  if (ctx.reducedMotion) ctx.sprite(tile, key, x, y, { anim, variant: phase, alpha: ISO_VEIL_ALPHA });
  else ctx.sprite(tile, key, x, y, { anim, tMs: ctx.animMs / ISO_VEIL_SLOW + phase * ISO_FRAME_MS, alpha: ISO_VEIL_ALPHA });
}

/** A tile's phase: a hash of its place. */
function tilePhase(tile: LayerTile): number {
  let h = Math.imul(tile.x + 1, 73856093) ^ Math.imul(tile.y + 1, 19349663) ^ Math.imul(tile.z + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

/** The still surface and the sides the view sees. */
function surface(ctx: LayerContext, tile: LayerTile, f: SceneFluid & { kind: 'water' | 'magma' }): void {
  const level = f.level;
  const band = fluidBand(level);
  const h = fluidHeightPx(level);
  const variant = surfaceVariant(tile.u, tile.v);
  const magma = f.kind === 'magma';
  const sides = facesSeen(ctx, tile, level);
  if (magma) {
    const tint = ramps(ctx.palette).magma[band] as Rgb;
    for (const face of sides) ctx.sprite(tile, 'fluid:magma', tile.sx, tile.sy, { anim: `${face}${level}`, tint, steps: 0 });
    ctx.sprite(tile, 'fluid:magma-top', tile.sx, tile.sy - h, { anim: 'top', variant: magmaTopVariant(ctx, tile), tint, steps: 0 });
    return;
  }
  // 03 § The black mere: one black at any level, its glints faint.
  const { tint, alpha } = f.black === true ? { tint: ctx.palette.color('mere_tint'), alpha: ISO_MERE_ALPHA } : waterLook(ctx.palette, level);
  for (const face of sides) ctx.sprite(tile, 'fluid:water', tile.sx, tile.sy, { anim: `${face}${level}`, tint, alpha });
  ctx.sprite(tile, 'fluid:water-top', tile.sx, tile.sy - h, { anim: 'top', variant, tint, alpha });
  ctx.sprite(tile, 'fluid:water-light', tile.sx, tile.sy - h, { anim: 'still', variant: glintOf(tile), ...(f.black === true ? { alpha: ISO_MERE_GLINT_ALPHA } : {}) });
}

/**
 * A magma tile's surface frame (T-1287): its piece of the square and its corners' swelling, each
 * corner's bit a hash of that corner of the world's grid and the level, so the swelling stays on its
 * place of the sea as the view turns and two tiles sharing a corner swell alike there.
 */
function magmaTopVariant(ctx: LayerContext, tile: LayerTile): number {
  const du = worldDelta(1, 0, ctx.turn);
  const dv = worldDelta(0, 1, ctx.turn);
  // The tile's middle in the world, and from it the world corner under each view corner.
  const mx = tile.x + 0.5;
  const my = tile.y + 0.5;
  return magmaVariant(tile.u, tile.v, (cu, cv) => {
    const x = Math.round(mx + (cu - 0.5) * du.dx + (cv - 0.5) * dv.dx);
    const y = Math.round(my + (cu - 0.5) * du.dy + (cv - 0.5) * dv.dy);
    return hash01(x, y, tile.z, 93) < 0.5 ? 1 : 0;
  });
}

/**
 * The first level of deep water: 04's `FLUID_DEEP_LEVEL`, where a creature drowns and 22 closes the
 * tile to walkers. From it to `FLUID_MAX_LEVEL` the water is one colour, darkening a little with depth.
 */
const DEEP_FROM = FLUID_DEEP_LEVEL;

/** The water ramp's band whose opacity deep water starts from: the 5–6 band's, so drowning water is as opaque at once. */
const DEEP_BAND = 2;

/** Deep water's colours and opacities by level, read once per palette. */
const deepOf = new PaletteMemo<readonly { readonly tint: Rgb; readonly alpha: number }[]>();

/**
 * Water's colour and opacity at a level. The shallows a dwarf wades (below `FLUID_DEEP_LEVEL`) take
 * their band's colour of the water ramp; deep water (`FLUID_DEEP_LEVEL` to 7) is `water_3` blended
 * toward `water_7` by {@link ISO_DEEP_WATER_MIX}, linearly by level, and its opacity runs from the
 * 5–6 band's to the 7's, so water that drowns reads dark at once and a level 6 and a level 7 tile
 * differ by a few percent and a sloshing river does not flicker.
 */
export function waterLook(palette: Palette, level: number): { readonly tint: Rgb; readonly alpha: number } {
  const band = fluidBand(level);
  if (level < DEEP_FROM) return { tint: ramps(palette).water[band] as Rgb, alpha: ISO_WATER_ALPHA[band] as number };
  let deep = deepOf.get(palette);
  if (deep === undefined) {
    const [shallow, deepest] = [palette.color('water_3'), palette.color('water_7')];
    const [a0, a1] = [ISO_WATER_ALPHA[DEEP_BAND] as number, ISO_WATER_ALPHA[fluidBand(FLUID_MAX_LEVEL)] as number];
    const out: { tint: Rgb; alpha: number }[] = [];
    for (let l = DEEP_FROM; l <= FLUID_MAX_LEVEL; l += 1) {
      const t = (l - DEEP_FROM) / (FLUID_MAX_LEVEL - DEEP_FROM);
      out.push({ tint: mix(shallow, deepest, ISO_DEEP_WATER_MIX[0] + (ISO_DEEP_WATER_MIX[1] - ISO_DEEP_WATER_MIX[0]) * t), alpha: a0 + (a1 - a0) * t });
    }
    deep = out;
    deepOf.set(palette, deep);
  }
  return deep[Math.min(level, FLUID_MAX_LEVEL) - DEEP_FROM] as { tint: Rgb; alpha: number };
}

/**
 * The sides of the fluid the view sees: the +u and +v faces, where the tile in front on the same
 * level is in the map, is not a block and holds less of a liquid. The tile in front draws after
 * this one, so its own fluid covers the foot of the side.
 */
function facesSeen(ctx: LayerContext, tile: LayerTile, level: number): ('u' | 'v')[] {
  const out: ('u' | 'v')[] = [];
  const proj = ctx.projection;
  const map = ctx.readers.map;
  for (const [face, du, dv] of [['u', 1, 0], ['v', 0, 1]] as const) {
    const fu = tile.u + du;
    const fv = tile.v + dv;
    if (!proj.inView(fu, fv)) continue;
    const w = proj.worldOf(fu, fv);
    const j = map.index(w.x, w.y, tile.z);
    const k = map.kindAt(j);
    if ((map.flagsAt(j) & TileFlag.Discovered) === 0 || k === TileKind.Wall || k === TileKind.Fortification) continue;
    const n = ctx.scene.fluid(j);
    if (liquid(n) && n.level >= level) continue;
    out.push(face);
  }
  return out;
}
