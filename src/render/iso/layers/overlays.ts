/**
 * The overlays layer of the graphical map (23 § Graphical mode › Overlays): the overlays of step 8
 * on the topmost drawn surface of each column of the view's level, on the ground and never over a
 * creature, an item or a building's picture.
 *
 * - **What** a tile carries is the scene's (`SceneLayers.overlays`, the toggles switched on, in step
 *   8's order); this layer only draws it. The overlays of a view-level tile are drawn where its
 *   column's surface shows: the tile's own top (a block's top a level up, a floor's surface), the
 *   liquid in it, or, through open tiles, the first surface below (to the lowest level drawn).
 * - **Looks.** Each tint (its palette colour {@link lifted}) is a diamond over the surface at {@link ZONE_TINT_ALPHA} (the selected
 *   zone at {@link ZONE_SELECTED_ALPHA_FACTOR} times it); a designation at
 *   {@link DESIGNATION_ALPHA} with its kind's outline, blinking as 23 § Animation says (queued:
 *   tint and its outline alone; assigned: tint and the tint brightened; blocked: steady; never with Reduced
 *   motion, and phase 0 steady); an undiscovered designation a dashed outline in its tint, steady;
 *   a zone in its own graphics colour (`ISO_ZONE_COLORS`) with a solid band of it on its edge and a
 *   dark rule inside the band, so it reads on grass and stone alike. Then the small marks: a priority digit
 *   (`priority_digits`) and a fluid level as numerals (`render/sprites/art/marks.ts`), the stockpile
 *   usage as a band showing the fullness in its colour, and a heard tunnel as a `hostile` dot (half
 *   strength where still to dig), so its route reads as a dotted line.
 * - **Static pass.** Everything but a moving surface goes into the chunk's cached layer, in its
 *   tile's place between the fluid and the items: flat on the ground (drawn with the floors, before
 *   every standing picture), standing on a block's top, so the block drawn again over a creature
 *   behind it keeps its tint. What the cache key cannot see
 *   comes in through {@link overlayKey}, part of the layer's key: the toggles, the selected zone on
 *   the chunks it touches, the blink phase and the work state of the designations the layer drew,
 *   and the chunks' squad stations, job targets, heard tunnels, stockpile bands, the surface's
 *   temperature and the walkers' connectivity. The rest dirties its chunk by event (a designation
 *   placed or removed, a zone, a fluid level, a building's light).
 * - **Moving pass.** A liquid surface (its tile's fluid layer draws moving pictures over it) has its
 *   overlays drawn every frame over its fluid; the routes of `jobs` and `paths` change every step,
 *   so they are drawn every frame on a view tile that is not a block, over its cached layer. The
 *   static pass marks the liquid tiles (a level changes with 04's `FluidsChanged`, which dirties the
 *   chunk), so while neither route overlay is on the moving pass visits those alone
 *   ({@link overlayTiles}).
 */

import { CHUNK_SIZE } from '@core/constants';
import { FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, TileFlag, TileKind } from '@core/map3d';
import type { MapReader, ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DefenseReader } from '@systems/defense';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { MaterialsReader } from '@systems/materials';
import type { TerrainReader } from '@systems/terrain';
import type { ThreatsReader } from '@systems/threats';
import { DESIGNATION_PULSE_FACTOR, ISO_FIRE_LINE_FILL_ALPHA, ISO_FIRE_LINE_HATCH_ALPHA, ISO_TILE_H, ISO_TILE_W, ISO_ZONE_BORDER_PX, ISO_ZONE_BORDER_SELECTED_PX, ISO_ZONE_COLORS, ISO_ZONE_RULE_ALPHA, ZONE_SELECTED_ALPHA_FACTOR, ZONE_TINT_ALPHA } from '../../constants';
import { DESIGNATION_TINTS } from '../../compositor';
import { CONNECTIVITY_COLORS, DEBUG_OVERLAY_COLORS } from '../../debug-overlays';
import { TEMPERATURE_RAMP_COLD_C, TEMPERATURE_RAMP_HOT_C } from '../../environment';
import { blend, brighten, PaletteMemo, type Palette, type Rgb } from '../../palette';
import { jobTargetTile } from '../../scene/scene';
import {
  DEFAULT_OVERLAYS,
  OVERLAY_CHUNKS,
  OVERLAY_CONNECTIVITY,
  OVERLAY_DESIGNATIONS,
  OVERLAY_FLUID_LEVELS,
  OVERLAY_JOBS,
  OVERLAY_LIGHT,
  OVERLAY_PATHS,
  OVERLAY_PRIORITY_DIGITS,
  OVERLAY_SQUAD_STATIONS,
  OVERLAY_STOCKPILE_USAGE,
  OVERLAY_TEMPERATURE,
  OVERLAY_ZONES,
  type SceneOverlay,
} from '../../scene/types';
import { fluidHeightPx } from '../../sprites/art/fluids';
import { digitKey, DIGIT_W } from '../../sprites/art/marks';
import { ZONE_TINTS } from '../../things';
import { CUT_BLOCK, isBlock } from '../cut';
import type { IsoFrame, LayerContext, LayerPass, LayerTile } from '../renderer';

/** A designation's fill: stronger than a zone's, as the glyph map paints its whole cell. */
export const DESIGNATION_ALPHA = 0.45;
/** A designation's outline, inside its diamond, in its tint. */
export const DESIGNATION_EDGE_ALPHA = 0.9;
/** The dashes of an undiscovered designation's outline, px. */
export const EDGE_DASH_PX = 2;
const BLACK: Rgb = 0x000000;
/** How far a tile's edges are drawn toward its middle, so the floors drawn after it do not cover them. */
const EDGE_SHRINK = 0.88;
/** The stockpile usage band: its width and where it lies below the diamond's middle, px. */
export const USAGE_BAND_W = 14;
const USAGE_BAND_DY = 5;
/** The band's ground, dark under the fullness. */
const USAGE_BAND_GROUND_ALPHA = 0.6;
/** A heard tunnel's dot, px, and its strength where it is still to be dug. */
const TUNNEL_DOT_W = 6;
const TUNNEL_DOT_H = 4;
export const TUNNEL_TO_DIG_ALPHA = 0.5;

interface Colors {
  readonly designation: ReadonlyMap<number, Rgb>;
  readonly zone: ReadonlyMap<string, Rgb>;
  readonly station: Rgb;
  readonly patrol: Rgb;
  readonly good: Rgb;
  readonly half: Rgb;
  readonly full: Rgb;
  readonly glow: Rgb;
  readonly digit: Rgb;
  readonly cold: Rgb;
  readonly hot: Rgb;
  readonly jobTarget: Rgb;
  readonly jobPath: Rgb;
  readonly path: Rgb;
  readonly chunk: Rgb;
  readonly labels: readonly Rgb[];
  readonly hostile: Rgb;
  readonly black: Rgb;
}

/**
 * The brightest channel a tint is raised to: the palette's zone and designation tints are dark
 * backgrounds for glyphs, and over the lit ground they would only darken it, so each is scaled up
 * to this, its hue kept (as the glyph map lifts a zone's tint to `ZONE_TINT_MIN_LUMA`).
 */
export const TINT_LIFT = 192;

/** A tint raised so its brightest channel is at least {@link TINT_LIFT}. */
export function lifted(c: Rgb): Rgb {
  const r = (c >> 16) & 0xff;
  const g = (c >> 8) & 0xff;
  const b = c & 0xff;
  const top = Math.max(r, g, b);
  if (top >= TINT_LIFT) return c;
  if (top === 0) return (TINT_LIFT << 16) | (TINT_LIFT << 8) | TINT_LIFT;
  const f = TINT_LIFT / top;
  return (Math.round(r * f) << 16) | (Math.round(g * f) << 8) | Math.round(b * f);
}

const colorsOf = new PaletteMemo<Colors>();
function colors(palette: Palette): Colors {
  let c = colorsOf.get(palette);
  if (c !== undefined) return c;
  const p = (id: string): Rgb => lifted(palette.color(id));
  const designation = new Map<number, Rgb>();
  for (const [kind, id] of Object.entries(DESIGNATION_TINTS)) designation.set(Number(kind), p(id as string));
  const zone = new Map<string, Rgb>();
  for (const [type, id] of Object.entries(ZONE_TINTS)) zone.set(type, ISO_ZONE_COLORS[type] ?? p(id));
  c = {
    designation,
    zone,
    station: p('zone_barracks'),
    patrol: p('zone_range'),
    good: p('green'),
    half: p('yellow'),
    full: p('red'),
    glow: p('glow_halo'),
    digit: palette.color('white'),
    cold: p('blue'),
    hot: p('red'),
    jobTarget: p(DEBUG_OVERLAY_COLORS.jobTarget),
    jobPath: p(DEBUG_OVERLAY_COLORS.jobPath),
    path: p(DEBUG_OVERLAY_COLORS.path),
    chunk: p(DEBUG_OVERLAY_COLORS.chunk),
    labels: CONNECTIVITY_COLORS.map(p),
    hostile: palette.color('hostile'),
    black: palette.color('black'),
  };
  colorsOf.set(palette, c);
  return c;
}

// ---------- the surface of a column ----------

/** A tile's liquid level: water or magma, not ice. */
function liquidAt(map: MapReader, i: TileIndex): number {
  const f = map.fluidAt(i);
  return (f & FLUID_FROZEN_BIT) !== 0 ? 0 : f & FLUID_LEVEL_MASK;
}

/** The view down a column passes the tile: a discovered open tile holding no liquid. */
function passes(map: MapReader, i: TileIndex): boolean {
  return (map.flagsAt(i) & TileFlag.Discovered) !== 0 && map.kindAt(i) === TileKind.Open && liquidAt(map, i) === 0;
}

/** Where a view-level tile's overlays are drawn. */
interface Surface {
  /** The view-level tile whose overlays these are. */
  readonly iView: TileIndex;
  readonly x: number;
  readonly y: number;
  /** The plane of the surface (a block's top is its level + 1) and the liquid's height above it, px. */
  readonly plane: number;
  readonly lift: number;
  /** World px of the surface's middle. */
  readonly sx: number;
  readonly sy: number;
  readonly block: boolean;
  readonly liquid: boolean;
  /** The view-level tile is undiscovered (drawn as unexplored rock). */
  readonly undiscovered: boolean;
}

/**
 * The surface the overlays of `tile`'s column are drawn on, when `tile` holds it: the view-level
 * tile itself unless the view passes it, else the first tile below that the view does not pass
 * (the lowest level drawn at the end). Null when the tile is not its column's surface.
 */
function surfaceOf(ctx: LayerContext, tile: LayerTile): Surface | null {
  const map = ctx.readers.map;
  const top = ctx.viewZ;
  const k = tile.z;
  if (k > top) return null;
  if (k < top) {
    if (!passes(map, map.index(tile.x, tile.y, k + 1))) return null;
    if (k > ctx.fromZ && passes(map, tile.i)) return null;
    for (let j = k + 2; j <= top; j += 1) if (!passes(map, map.index(tile.x, tile.y, j))) return null;
  } else if (k > ctx.fromZ && passes(map, tile.i)) {
    return null;
  }
  const iView = k === top ? tile.i : map.index(tile.x, tile.y, top);
  const block = isBlock(map, tile.i);
  const level = block ? 0 : liquidAt(map, tile.i);
  const lift = level > 0 ? fluidHeightPx(level) : 0;
  let sx = tile.sx;
  let sy = tile.sy;
  if (block) {
    const p = ctx.projection.projectView(tile.u + 0.5, tile.v + 0.5, k + 1);
    sx = p.sx;
    sy = p.sy;
  }
  return {
    iView, x: tile.x, y: tile.y, plane: block ? k + 1 : k, lift, sx, sy: sy - lift, block, liquid: level > 0,
    undiscovered: (map.flagsAt(iView) & TileFlag.Discovered) === 0,
  };
}

// ---------- the layer ----------

/**
 * The designated view-level tiles each static layer drew, by map, then by chunk column and view
 * level, with the level whose layer drew each: {@link overlayKey} asks their work state every frame
 * (a job taken or released has no event), and blinks the layers that hold one queued or assigned.
 */
const drawnDesignations = new WeakMap<MapReader, Map<number, Map<TileIndex, number>>>();

function recordKey(cx: number, cy: number, viewZ: number): number {
  return (viewZ * 4096 + cy) * 4096 + cx;
}

function recordOf(map: MapReader, cx: number, cy: number, viewZ: number, create: boolean): Map<TileIndex, number> | undefined {
  let byChunk = drawnDesignations.get(map);
  if (byChunk === undefined) {
    if (!create) return undefined;
    byChunk = new Map();
    drawnDesignations.set(map, byChunk);
  }
  const key = recordKey(cx, cy, viewZ);
  let rec = byChunk.get(key);
  if (rec === undefined && create) {
    rec = new Map();
    byChunk.set(key, rec);
  }
  return rec;
}

/** Which overlays a call draws: the cached ones, the routes alone, or all (a liquid surface). */
type Part = 'cached' | 'routes' | 'all';

const isRoute = (o: SceneOverlay): boolean => o.kind === 'path' || (o.kind === 'job' && o.role === 'path');

export function drawOverlays(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  const map = ctx.readers.map;
  if (pass === 'moving') {
    if (liquidAt(map, tile.i) > 0) {
      const s = surfaceOf(ctx, tile);
      if (s !== null && s.liquid) draw(ctx, tile, s, ctx.scene.overlays(s.iView), 'all');
      return;
    }
    if (tile.z !== ctx.viewZ || !(ctx.scene.overlayOn(OVERLAY_JOBS) || ctx.scene.overlayOn(OVERLAY_PATHS))) return;
    routes(ctx, tile);
    return;
  }
  // A liquid tile has overlays the moving pass draws over its fluid.
  if ((tile.mask & CUT_BLOCK) === 0 && liquidAt(map, tile.i) > 0) ctx.moving?.();
  const s = surfaceOf(ctx, tile);
  if (s === null) return;
  const rec = recordOf(map, Math.floor(tile.x / CHUNK_SIZE), Math.floor(tile.y / CHUNK_SIZE), ctx.viewZ, true) as Map<TileIndex, number>;
  if (s.liquid) {
    rec.delete(s.iView);
    return;
  }
  const ov = ctx.scene.overlays(s.iView);
  if (ov.length > 0 && ov[0]?.kind === 'designation') rec.set(s.iView, tile.z);
  else rec.delete(s.iView);
  if (ov.length === 0) return;
  // On the ground they lie flat; on a block's top they stand with the block, drawn again with it over a creature behind it.
  ctx.flat(!s.block);
  draw(ctx, tile, s, ov, 'cached');
  ctx.flat(false);
}

/**
 * Where this layer may draw in the moving pass (`MovingTilesFn`): the liquid tiles its static pass
 * marked, or any tile while the `jobs` or `paths` overlay is on (their routes have no event).
 */
export function overlayTiles(ctx: LayerContext): 'marked' | null {
  return ctx.scene.overlayOn(OVERLAY_JOBS) || ctx.scene.overlayOn(OVERLAY_PATHS) ? null : 'marked';
}

/** The routes of `jobs` and `paths` on a view tile that is not a block, on its column's surface. */
function routes(ctx: LayerContext, tile: LayerTile): void {
  const ov = ctx.scene.overlays(tile.i);
  if (!ov.some(isRoute)) return;
  const map = ctx.readers.map;
  let k = tile.z;
  while (k > ctx.fromZ && passes(map, map.index(tile.x, tile.y, k))) k -= 1;
  const i = map.index(tile.x, tile.y, k);
  const block = isBlock(map, i);
  const level = block ? 0 : liquidAt(map, i);
  if (level > 0) return;
  const p = ctx.projection.projectView(tile.u + 0.5, tile.v + 0.5, block ? k + 1 : k);
  const s: Surface = { iView: tile.i, x: tile.x, y: tile.y, plane: block ? k + 1 : k, lift: 0, sx: p.sx, sy: p.sy, block, liquid: false, undiscovered: false };
  draw(ctx, tile, s, ov, 'routes');
}

function lit(ctx: LayerContext, c: Rgb, steps: number): Rgb {
  return steps > 0 ? ctx.palette.dim(c, steps) : c;
}

function fill(ctx: LayerContext, s: Surface, c: Rgb, alpha: number, steps: number): void {
  ctx.push({ kind: 'diamond', x: s.sx, y: s.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: lit(ctx, c, steps), alpha, fill: true });
}

/** One edge of the surface's diamond between two world corners, a little inside it, in world px. */
function edgePx(ctx: LayerContext, s: Surface, fx0: number, fy0: number, fx1: number, fy1: number): { x0: number; y0: number; x1: number; y1: number } {
  const mx = s.x + 0.5;
  const my = s.y + 0.5;
  const a = ctx.projection.project(mx + (fx0 - mx) * EDGE_SHRINK, my + (fy0 - my) * EDGE_SHRINK, s.plane);
  const b = ctx.projection.project(mx + (fx1 - mx) * EDGE_SHRINK, my + (fy1 - my) * EDGE_SHRINK, s.plane);
  return { x0: Math.round(a.sx), y0: Math.round(a.sy - s.lift), x1: Math.round(b.sx), y1: Math.round(b.sy - s.lift) };
}

function edge(ctx: LayerContext, s: Surface, fx0: number, fy0: number, fx1: number, fy1: number, c: Rgb, alpha: number, dash: number): void {
  ctx.push({ kind: 'line', ...edgePx(ctx, s, fx0, fy0, fx1, fy1), color: c, alpha, dash });
}

/** The four sides of a tile: the neighbour's step and the side's world corners. */
const SIDES: readonly (readonly [number, number, number, number, number, number])[] = [
  [-1, 0, 0, 0, 0, 1],
  [1, 0, 1, 0, 1, 1],
  [0, -1, 0, 0, 1, 0],
  [0, 1, 0, 1, 1, 1],
];

function outlineAll(ctx: LayerContext, s: Surface, c: Rgb, alpha: number, dash: number): void {
  for (const [, , ax, ay, bx, by] of SIDES) edge(ctx, s, s.x + ax, s.y + ay, s.x + bx, s.y + by, c, alpha, dash);
}

/** A zone's border: the sides whose neighbour on the view's level is not in the zone. */
function zoneEdge(ctx: LayerContext, s: Surface, zone: EntityId, c: Rgb, width: number): void {
  const map = ctx.readers.map;
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  for (const [dx, dy, ax, ay, bx, by] of SIDES) {
    const nx = s.x + dx;
    const ny = s.y + dy;
    if (buildings !== null && map.inBounds(nx, ny, ctx.viewZ) && buildings.zoneAt(map.index(nx, ny, ctx.viewZ)) === zone) continue;
    zoneSide(ctx, s, s.x + ax, s.y + ay, s.x + bx, s.y + by, c, width);
  }
}

/** One side of a zone: a solid band `width` px deep, from the tile's edge inward, and a dark rule a pixel further in. */
function zoneSide(ctx: LayerContext, s: Surface, fx0: number, fy0: number, fx1: number, fy1: number, c: Rgb, width: number): void {
  const { x0, y0, x1, y1 } = edgePx(ctx, s, fx0, fy0, fx1, fy1);
  const inward = (y0 + y1) / 2 < s.sy ? 1 : -1;
  const line = (k: number, color: Rgb, alpha: number): void => {
    ctx.push({ kind: 'line', x0, y0: y0 + k * inward, x1, y1: y1 + k * inward, color, alpha, dash: 0 });
  };
  for (let k = 0; k < width; k += 1) line(k, c, 1);
  line(width, BLACK, ISO_ZONE_RULE_ALPHA);
}

/** The blink of 23 § Animation on the fast clock's odd phase; phase 0 and Reduced motion are steady. */
function blinkOff(ctx: LayerContext): boolean {
  return !ctx.scene.reducedMotion && (ctx.scene.animFrame & 1) === 1;
}

/** A tile's overlays: the tints in step 8's order, then the edges, then the small marks. */
function draw(ctx: LayerContext, tile: LayerTile, s: Surface, ov: readonly SceneOverlay[], part: Part): void {
  const c = colors(ctx.palette);
  const steps = tile.steps;
  const odd = blinkOff(ctx);
  // The tints.
  for (const o of ov) {
    if (part === 'routes' ? !isRoute(o) : part === 'cached' && isRoute(o)) continue;
    switch (o.kind) {
      case 'designation': {
        const tint = c.designation.get(o.designation);
        if (tint === undefined || s.undiscovered) break;
        // T-1232: a queued one's hidden phase keeps its outline, so a still frame (a designation
        // made while paused, a screenshot) never shows it gone.
        if (odd && o.work === 'queued') {
          outlineAll(ctx, s, lit(ctx, tint, steps), DESIGNATION_EDGE_ALPHA, 0);
          break;
        }
        const shown = odd && o.work === 'assigned' ? brighten(tint, DESIGNATION_PULSE_FACTOR) : tint;
        fill(ctx, s, shown, DESIGNATION_ALPHA, steps);
        outlineAll(ctx, s, lit(ctx, shown, steps), DESIGNATION_EDGE_ALPHA, 0);
        break;
      }
      case 'zone': {
        const tint = c.zone.get(o.type);
        if (tint !== undefined) fill(ctx, s, tint, o.selected ? Math.min(1, ZONE_TINT_ALPHA * ZONE_SELECTED_ALPHA_FACTOR) : ZONE_TINT_ALPHA, steps);
        break;
      }
      case 'squad': fill(ctx, s, o.role === 'station' ? c.station : c.patrol, ZONE_TINT_ALPHA, steps); break;
      case 'usage': fill(ctx, s, c[o.band], ZONE_TINT_ALPHA, steps); break;
      case 'light': fill(ctx, s, c.glow, ZONE_TINT_ALPHA, steps); break;
      case 'temperature': {
        const a = Math.max(0, Math.min(1, (o.celsius - TEMPERATURE_RAMP_COLD_C) / (TEMPERATURE_RAMP_HOT_C - TEMPERATURE_RAMP_COLD_C)));
        fill(ctx, s, blend(c.cold, c.hot, a), ZONE_TINT_ALPHA, steps);
        break;
      }
      case 'job': fill(ctx, s, o.role === 'target' ? c.jobTarget : c.jobPath, ZONE_TINT_ALPHA, steps); break;
      case 'connectivity': fill(ctx, s, c.labels[(o.label - 1) % c.labels.length] as Rgb, ZONE_TINT_ALPHA, steps); break;
      case 'path': fill(ctx, s, c.path, ZONE_TINT_ALPHA, steps); break;
      case 'chunk_edge': fill(ctx, s, c.chunk, ZONE_TINT_ALPHA, steps); break;
      case 'fire_line': fireHatch(ctx, s, lit(ctx, c.hostile, steps)); break;
      case 'fluid_level':
      case 'tunnel':
      case 'ladder':
        break;
    }
  }
  if (part === 'routes') return;
  // The edges.
  for (const o of ov) {
    if (o.kind === 'zone') {
      const tint = c.zone.get(o.type);
      if (tint !== undefined) zoneEdge(ctx, s, o.zone, lit(ctx, tint, steps), o.selected ? ISO_ZONE_BORDER_SELECTED_PX : ISO_ZONE_BORDER_PX);
    } else if (o.kind === 'designation' && s.undiscovered) {
      const tint = c.designation.get(o.designation);
      if (tint !== undefined) outlineAll(ctx, s, lit(ctx, tint, steps), 1, EDGE_DASH_PX);
    }
  }
  // The small marks.
  let digitShown = false;
  for (const o of ov) {
    switch (o.kind) {
      case 'designation':
        if (!s.undiscovered && ctx.scene.overlayOn(OVERLAY_PRIORITY_DIGITS)) {
          ctx.sprite(tile, digitKey(o.priority), s.sx, s.sy, { tint: c.digit, steps });
          digitShown = true;
        }
        break;
      case 'usage': band(ctx, s, o.fullness, c[o.band], c.black, steps); break;
      case 'fluid_level': ctx.sprite(tile, digitKey(o.level), digitShown ? s.sx + DIGIT_W + 1 : s.sx, s.sy, { tint: c.digit, steps }); break;
      case 'tunnel':
        ctx.push({ kind: 'diamond', x: s.sx, y: s.sy, w: TUNNEL_DOT_W, h: TUNNEL_DOT_H, color: c.hostile, alpha: o.dug ? 1 : TUNNEL_TO_DIG_ALPHA, fill: true });
        break;
      case 'zone':
      case 'squad':
      case 'light':
      case 'temperature':
      case 'job':
      case 'connectivity':
      case 'path':
      case 'chunk_edge':
      case 'fire_line':
      case 'ladder':
        break;
    }
  }
}

/**
 * 19 § Hearth alert retreat: a tile in a hostile shooter's line of fire, a faint `hostile` wash with a
 * hatch of three strokes across it, along the tile's x axis, so the strip the archers see reads as
 * striped ground under the dwarves.
 */
function fireHatch(ctx: LayerContext, s: Surface, c: Rgb): void {
  fill(ctx, s, c, ISO_FIRE_LINE_FILL_ALPHA, 0);
  for (const f of FIRE_HATCH) {
    const a = ctx.projection.project(s.x + f, s.y + 0.08, s.plane);
    const b = ctx.projection.project(s.x + f, s.y + 0.92, s.plane);
    ctx.push({ kind: 'line', x0: Math.round(a.sx), y0: Math.round(a.sy - s.lift), x1: Math.round(b.sx), y1: Math.round(b.sy - s.lift), color: c, alpha: ISO_FIRE_LINE_HATCH_ALPHA, dash: 0 });
  }
}

/** Where along the tile's x the hatch's strokes lie. */
const FIRE_HATCH: readonly number[] = [0.25, 0.5, 0.75];

/** The stockpile usage band: a dark ground, and the fullness over it in the band's colour, two px tall. */
function band(ctx: LayerContext, s: Surface, fullness: number, c: Rgb, ground: Rgb, steps: number): void {
  const x0 = Math.round(s.sx - USAGE_BAND_W / 2);
  const y = Math.round(s.sy + USAGE_BAND_DY);
  const w = Math.round(USAGE_BAND_W * Math.max(0, Math.min(1, fullness)));
  for (const dy of [0, 1]) ctx.push({ kind: 'line', x0, y0: y + dy, x1: x0 + USAGE_BAND_W - 1, y1: y + dy, color: ground, alpha: USAGE_BAND_GROUND_ALPHA, dash: 0 });
  if (w <= 0) return;
  const shown = lit(ctx, c, steps);
  for (const dy of [0, 1]) ctx.push({ kind: 'line', x0, y0: y + dy, x1: x0 + w - 1, y1: y + dy, color: shown, alpha: 1, dash: 0 });
}

// ---------- the cache key ----------

/** The overlay toggles a key carries, by bit. */
const TOGGLES: readonly string[] = [
  OVERLAY_DESIGNATIONS, OVERLAY_PRIORITY_DIGITS, OVERLAY_ZONES, OVERLAY_STOCKPILE_USAGE, OVERLAY_SQUAD_STATIONS, OVERLAY_LIGHT,
  OVERLAY_FLUID_LEVELS, OVERLAY_TEMPERATURE, OVERLAY_JOBS, OVERLAY_CONNECTIVITY, OVERLAY_PATHS, OVERLAY_CHUNKS,
];

/** What every layer's key of one frame is built from. */
interface FrameKeys {
  readonly frame: IsoFrame;
  /** The toggles, and the temperature and connectivity they show while on. */
  readonly base: string;
  readonly designations: boolean;
  /** The fast clock's phase, or -1 when nothing blinks (Reduced motion). */
  readonly phase: number;
  readonly terrain: TerrainReader | null;
  readonly selected: EntityId;
  /** The chunk columns (`cy * cols + cx`) holding a tile of the selected zone on the view's level. */
  readonly selectedChunks: ReadonlySet<number>;
  /** Per tag, a hash by chunk column of what a chunk's tiles on the view's level show. */
  readonly hashes: readonly (readonly [string, ReadonlyMap<number, number>])[];
  readonly cols: number;
}

let lastKeys: FrameKeys | null = null;

function mix(h: number, n: number): number {
  return Math.imul(h ^ n, 0x01000193) >>> 0;
}

/** A hash per chunk column of the view level's tiles of a list, each with a value. */
class ChunkHashes {
  readonly map = new Map<number, number>();
  constructor(private readonly readers: ReaderSet, private readonly viewZ: number, private readonly cols: number) {}

  add(i: TileIndex, value: number): void {
    const m = this.readers.map;
    const plane = m.w * m.h;
    if (Math.floor(i / plane) !== this.viewZ) return;
    const x = i % m.w;
    const y = Math.floor((i % plane) / m.w);
    const c = Math.floor(y / CHUNK_SIZE) * this.cols + Math.floor(x / CHUNK_SIZE);
    this.map.set(c, mix(mix(this.map.get(c) ?? 0x811c9dc5, i), value));
  }
}

/** The stockpiles' usage last worked out, by 13's reader. */
const usageKept = new WeakMap<ItemsReader, { tick: number; generation: number; shape: string; usage: readonly (readonly [readonly TileIndex[], number])[] }>();

/**
 * Each stockpile's tiles with what its band shows: the band's colour and the fullness in the band's
 * 1/{@link USAGE_BAND_W} steps. 13's `freeSlots` is the cost, so it is asked again only when the
 * tick, 13's render generation or the stockpiles (their ids and sizes) moved.
 */
function usageOf(readers: ReaderSet, buildings: BuildingsReader, items: ItemsReader): readonly (readonly [readonly TileIndex[], number])[] {
  const ids = buildings.zonesOfType('stockpile');
  const zones = ids.map((id) => [id, buildings.zone(id)?.tiles ?? []] as const);
  const shape = zones.map(([id, tiles]) => `${id}:${tiles.length}`).join(',');
  const kept = usageKept.get(items);
  const tick = readers.calendar.tick;
  const generation = items.renderChangesSince(kept?.generation ?? 0).generation;
  if (kept !== undefined && kept.tick === tick && kept.generation === generation && kept.shape === shape) return kept.usage;
  const usage = zones.filter(([, tiles]) => tiles.length > 0).map(([id, tiles]) => {
    const f = (tiles.length - items.freeSlots(id)) / tiles.length;
    const bandOf = f >= 1 ? 3 : f >= 0.5 ? 2 : 1;
    return [tiles, bandOf * 64 + Math.round(USAGE_BAND_W * Math.max(0, Math.min(1, f)))] as const;
  });
  usageKept.set(items, { tick, generation, shape, usage });
  return usage;
}

function keysOf(frame: IsoFrame): FrameKeys {
  if (lastKeys !== null && lastKeys.frame === frame) return lastKeys;
  const { readers, view } = frame;
  const viewZ = frame.camera.z;
  const map = readers.map;
  const cols = Math.ceil(map.w / CHUNK_SIZE);
  const ids = view.overlays ?? DEFAULT_OVERLAYS;
  const on = (id: string): boolean => ids.includes(id);
  let bits = 0;
  TOGGLES.forEach((id, n) => {
    if (on(id)) bits |= 1 << n;
  });
  let base = `|o${bits}`;
  if (on(OVERLAY_TEMPERATURE) && readers.has('05')) base += `T${Math.round(readers.of<MaterialsReader>('05').surfaceTempC())}`;
  if (on(OVERLAY_CONNECTIVITY) && readers.has('pathing')) base += `C${readers.pathing.connectivityRevision()}`;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const selected = on(OVERLAY_ZONES) ? (view.selectedZone ?? 0) : 0;
  const selectedChunks = new Set<number>();
  if (selected !== 0 && buildings !== null) {
    const plane = map.w * map.h;
    for (const t of buildings.zone(selected)?.tiles ?? []) {
      if (Math.floor(t / plane) !== viewZ) continue;
      selectedChunks.add(Math.floor((t % plane) / map.w / CHUNK_SIZE) * cols + Math.floor((t % map.w) / CHUNK_SIZE));
    }
  }
  const hashes: [string, ReadonlyMap<number, number>][] = [];
  const tagged = (tag: string, fill: (h: ChunkHashes) => void): void => {
    const h = new ChunkHashes(readers, viewZ, cols);
    fill(h);
    if (h.map.size > 0) hashes.push([tag, h.map]);
  };
  if (on(OVERLAY_SQUAD_STATIONS) && readers.has('16')) {
    tagged('q', (h) => {
      for (const squad of readers.of<CombatReader>('16').squads()) {
        if (squad.station !== null) h.add(squad.station, 1);
        for (const t of squad.patrol ?? []) h.add(t, 2);
      }
    });
  }
  if (on(OVERLAY_JOBS) && readers.has('10') && readers.has('11')) {
    tagged('j', (h) => {
      const board = readers.of<JobsReader>('11');
      for (const id of readers.of<DwarvesReader>('10').list()) {
        const job = board.forWorker(id);
        if (job === undefined) continue;
        const target = jobTargetTile(readers, job);
        if (target !== null) h.add(target, 1);
      }
    });
  }
  if (on(OVERLAY_STOCKPILE_USAGE) && buildings !== null && readers.has('13')) {
    tagged('u', (h) => {
      for (const [tiles, value] of usageOf(readers, buildings, readers.of<ItemsReader>('13'))) for (const t of tiles) h.add(t, value);
    });
  }
  // 19 § Hearth alert retreat: the line of fire has no event of its own; its tiles go into the key.
  if (readers.has('19')) {
    tagged('f', (h) => {
      for (const t of readers.of<DefenseReader>('19').fireLine()) h.add(t, 1);
    });
  }
  if (readers.has('18')) {
    tagged('t', (h) => {
      const threats = readers.of<ThreatsReader>('18');
      for (const id of threats.activeParties()) {
        for (const plan of Object.values(threats.party(id)?.breach ?? {})) {
          if (plan.route === undefined || plan.heard !== true) continue;
          const step = plan.step ?? 1;
          for (let k = 1; k < plan.route.length; k += 1) h.add(plan.route[k] as TileIndex, k < step ? 2 : 1);
        }
      }
    });
  }
  const keys: FrameKeys = {
    frame,
    base,
    designations: on(OVERLAY_DESIGNATIONS),
    phase: view.reducedMotion === true ? -1 : (view.animFrame ?? 0) & 1,
    terrain: readers.has('03') ? readers.of<TerrainReader>('03') : null,
    selected,
    selectedChunks,
    hashes,
    cols,
  };
  lastKeys = keys;
  return keys;
}

const WORK_CODE = { queued: 1, assigned: 2, blocked: 3 } as const;

/**
 * The part of a static layer's key that is the overlays' (23 › Performance): what the layer's
 * overlays show that no render-dirty event marks. The renderer adds it to the key of the layer of
 * chunk column `(cx, cy)` on level `k`; a layer whose overlays would draw otherwise has another key
 * and is built again, and two keys a blink alternates between are both kept.
 */
export function overlayKey(frame: IsoFrame, cx: number, cy: number, k: number): string {
  const keys = keysOf(frame);
  let key = keys.base;
  if (keys.designations) {
    const rec = recordOf(frame.readers.map, cx, cy, frame.camera.z, false);
    if (rec !== undefined && rec.size > 0) {
      let h = 0x811c9dc5;
      let n = 0;
      let blinks = false;
      for (const [t, level] of rec) {
        if (level !== k) continue;
        const work = keys.terrain?.designationWork(t) ?? null;
        const code = work === null ? 0 : WORK_CODE[work];
        h = mix(mix(h, t), code);
        n += 1;
        if (work === 'queued' || work === 'assigned') blinks = true;
      }
      if (n > 0) key += `d${h}`;
      if (blinks && keys.phase >= 0) key += `p${keys.phase}`;
    }
  }
  const chunk = cy * keys.cols + cx;
  if (keys.selectedChunks.has(chunk)) key += `s${keys.selected}`;
  for (const [tag, hashes] of keys.hashes) {
    const h = hashes.get(chunk);
    if (h !== undefined) key += `${tag}${h}`;
  }
  return key;
}
