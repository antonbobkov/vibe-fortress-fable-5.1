/**
 * The creatures layer of the graphical map (23 § Graphical mode › Creatures): every creature the
 * scene shows on a tile, in the moving pass, by species, facing and animation, with its state ring
 * and marks, up to three side by side, far enough apart that their silhouettes do not run into one
 * blob, and a count over a bigger crowd.
 *
 * - **What** is on a tile is the scene's (`SceneLayers.creatures`: step 6's rank order, stealthed
 *   hostiles left out); this layer only draws it.
 * - **Pictures.** A fortress dwarf is its layers: the body, the clothes, the worn gear, the beard and
 *   hair from its looks (`appearanceOf`, as the portrait), the headgear, then the held gear, each
 *   gear piece in its item's material colour, a piece of clothing of cloth dyed by the looks'
 *   clothing colour; a child is the small body with no gear. A juvenile animal is
 *   `creature-young:<id>` in its species' colour while it idles or walks; every other creature is
 *   `creature:<id>`, whose chain falls back to its body plan and its glyph. A creature of a dark
 *   species is drawn with a lit rim (`tint.ts`'s `rimColor`).
 * - **Presentation memory** (23 § State), per renderer, for every creature on the map (followed
 *   once a frame by `creatureTiles`, drawn or not) and dropped when it dies or leaves the map: its
 *   last tile and the world direction of its last step (the facing), when it stepped (the slide and
 *   the walk, along a stair's or a ramp's slope; a fall heard from 04's `Fell` drops), the last blow
 *   and wound count it was seen with (attack, hurt), what it carried when last drawn and when it
 *   bent to take it up or set it down, and when it was seen becoming warded and when its ward last
 *   glanced a hit (the shell, the flash). A creature coming down from a higher level is drawn on
 *   the tile over its own its feet are at, so the levels it passes do not cover it.
 * - **Carried things.** What a creature carries (the scene's `carrying`: a haul, a body, a raider's
 *   loot) is drawn by its kind at hand size (`art/carried.ts`): at its hands or on its shoulder, in
 *   front of the body while it faces the camera (facings 0 and 1) and behind it while it faces away;
 *   a fallen dwarf across the arms in its looks' colours, a dead one in their pallor. Not while it lies or sleeps.
 *   The pictures are worked out when it takes the thing up and kept while it holds it.
 * - **Picking.** The sprite boxes of the last frame drawn, in world px, for `creatureAt`.
 */

import { C, type Equipment } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { FLUID_DEEP_LEVEL, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { FLUID_ANIM_MS, ISO_CROWN_MIN_ZOOM, ISO_FALL_MS, ISO_FRAME_MS, ISO_GREAT_RING, ISO_RIPPLE_ALPHA, ISO_STEP_TWEEN_MS, ISO_SWIM_SHOWN_PX, ISO_TILE_H, ISO_TILE_W, ISO_TWIRL_HAPPY_PERMILLE, ISO_TWIRL_PERMILLE, ISO_TWIRL_STEPS, ISO_TWIRL_WINDOW_TICKS, ISO_VERMIN_AT, ISO_WARD_SHELL_ALPHA } from '../../constants';
import type { Rgb } from '../../palette';
import type { SceneLayers } from '../../scene/scene';
import { sulkOf } from '../../scene/sulk';
import { CreatureRank, type SceneCreature, type SceneNeed, type SceneNeedPose, type SceneSeat, type SceneWork, type SceneWorkVerb } from '../../scene/types';
import { appearanceOf, dwarfColors } from '../../sprites/appearance';
import { CROWN_KEY, CROWN_RISE } from '../../sprites/art/crown';
import { CARRY_BODY_KEYS, CARRY_BUNDLE_KEY, CARRY_CARCASS_KEY, CARRY_EMBERS_KEY, CARRY_PLACE, carryKeyOf, type CarryPlace } from '../../sprites/art/carried';
import { CHIPS_FRAMES, CHIPS_KEY } from '../../sprites/art/chips';
import { chiselBite, dwarfLayers, HUMANOID_FRAMES, workBite } from '../../sprites/art/creatures-humanoid';
import { spellKey, WARD_SHELL_KEY } from '../../sprites/art/effects';
import { gearStack, toolKey } from '../../sprites/art/gear-layers';
import { SHADOW_KEY, SHADOW_OP_ALPHA } from '../../sprites/art/ground-shadow';
import { SLEEP_Z_KEY, SLEEP_Z_RUNS, SLEEP_Z_SIZE } from '../../sprites/art/sleep';
import type { FrameRef, ResolvedSprite, SpriteAtlas } from '../../sprites/atlas';
import type { SpriteKey } from '../../sprites/keys';
import type { Raster } from '../../sprites/raster';
import { ARTIFACT_MARK_KEY, INSPIRED_KEY, INSPIRED_WORK_KEY } from '../../sprites/art/artifact';
import { DIGIT_H, DIGIT_W, digitKey, TIMES_KEY } from '../../sprites/art/marks';
import { TALK_KEY } from '../../sprites/art/talk';
import { rimColor, tintPixel } from '../../sprites/tint';
import { DrawOrder, TileLayer } from '../order';
import { pickSprite, type SpriteBox } from '../picking';
import { viewDelta } from '../projection';
import { MOCK } from '../../mock-looks';
import type { Bounds, SpriteOp } from '../draw-list';
import { fluidHeightPx } from '../../sprites/art/fluids';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';
import { registerEventRule } from '../layer-events';
import { lookSwitch } from '../look-switch';
import { ARTIFACT_STEPS_MAX, headOf, pale } from './items';

/** Most creatures drawn on one tile (23 › Creatures): the rest cycle into the last place, and a count shows how many stand there. */
export const CREATURES_PER_TILE = 3;

/**
 * Where the creatures of one tile stand, by how many are drawn: world px from the tile's top centre,
 * in rank order (the first in front, nearest the viewer).
 */
export const TILE_SLOTS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0, 0]],
  [
    [-6, 2],
    [6, -2],
  ],
  [
    [0, 4],
    [-11, -1],
    [11, -1],
  ],
];

/** On the map of a tale's fight, looked at from near by and full of blows on one tile (27 § The tale): five, and further apart. */
const MELEE_SLOTS: typeof TILE_SLOTS = [
  [],
  [[0, 0]],
  [
    [-10, 3],
    [10, -3],
  ],
  [
    [0, 6],
    [-14, -2],
    [14, -2],
  ],
  [
    [-8, 6],
    [11, 4],
    [-12, -5],
    [8, -7],
  ],
  [
    [0, 8],
    [-15, 2],
    [15, 1],
    [-9, -8],
    [8, -8],
  ],
];

/** Where the creatures of one tile stand, by how many are drawn. */
export function slotsOf(scene: SceneLayers): typeof TILE_SLOTS {
  return scene.dressed ? MELEE_SLOTS : TILE_SLOTS;
}

/** What a reader of 16 gives this layer. */
interface CombatLike {
  lastEngagementTick(id: EntityId): number | undefined;
  targetOf(id: EntityId): EntityId;
}

/** One creature's presentation memory. */
interface Memory {
  /** The tile it was last drawn on. */
  x: number;
  y: number;
  z: number;
  /** The world direction of its last step (or of its target while it strikes): what it faces. */
  fx: number;
  fy: number;
  /** The tile it slid from (its level too: a stair, a ramp, a fall), when its last step was seen (ms on the presentation clock) and how long its slide takes. */
  fromX: number;
  fromY: number;
  fromZ: number;
  stepAt: number;
  slideMs: number;
  /** Whether its slide is a fall (04's `Fell`): it drops, faster as it goes, in its hurt pose. */
  falling: boolean;
  /** What it carried when last drawn (0: nothing), and when it last took a thing up or set one down: the bend. */
  carrying: EntityId;
  bendAt: number;
  /** The bend is a pick-up (true) or a put-down. */
  bendUp: boolean;
  /** When its current run of steps began: the walk cycle's start. */
  walkSince: number;
  /** The last blow (16's engagement tick) and wound count it was seen with, and when each changed. */
  engaged: number | undefined;
  attackAt: number;
  wounds: number;
  hurtAt: number;
  /** Whether it was warded when last drawn (null: not drawn yet), and when it was last seen becoming warded. */
  warded: boolean | null;
  wardAt: number;
  /** When its ward last stopped a hit (the effects layer's glance), ms on the presentation clock. */
  glanceAt: number;
  /** The frame it was last seen in (drawn or not), and the frame it was last drawn in. */
  seen: number;
  drawn: number;
  /** The twirl (23 › Creatures › The twirl): the game hour it last twirled in (or was first seen in), when its twirl began (ms on the presentation clock) and its way round (1 or 3 facings a step). */
  twirlHour: number;
  twirlAt: number;
  twirlDir: number;
}

/** The layer's state for one renderer (one scene). */
interface LayerState {
  frame: number;
  animMs: number;
  lastZ: number;
  visited: Set<TileIndex>;
  readonly memory: Map<EntityId, Memory>;
  /** The boxes of the frame being drawn, and of the last frame drawn. */
  boxes: SpriteBox<EntityId>[];
  order: DrawOrder | null;
  orderW: number;
  orderH: number;
  /** The frame's waiting caravan: its members' faction and the middles of the depots, world tiles; null when no caravan waits at a depot. */
  stall: Stall | null;
  /** Each fortress dwarf's layers as last worked out, with what they were worked out from; dropped with its memory. */
  readonly pictures: Map<EntityId, DwarfPictureMemo>;
  /** What each creature carries, as last worked out; dropped with its memory. */
  readonly carried: Map<EntityId, CarriedMemo>;
  /** The top of the crown the creature just drawn wears (world px), Infinity for none: the crowd's count stands over it. */
  crownTop: number;
  /** Whether each species (by creatures row) wades in a liquid ({@link wades}). */
  readonly wades: Map<number, boolean>;
  /** The creatures drawn on a tile over their own while they come down to it, by the tile they are drawn on; and each one's own tile. */
  readonly guests: Map<TileIndex, EntityId[]>;
  readonly away: Map<EntityId, TileIndex>;
  /** The falls heard (04's `Fell`) and not drawn yet, by creature: where it landed, how many levels, and the frame it was heard in. */
  readonly falls: Map<EntityId, { readonly tile: TileIndex; readonly levels: number; readonly frame: number }>;
  /** The catapult throws heard (18's `EngineShot`) and not drawn yet, by engine: the face it threw at, and the frame it was heard in. */
  readonly throws: Map<EntityId, { readonly tile: TileIndex; readonly frame: number }>;
}

/** A carried thing's pictures ({@link carriedPicture}), worked out when its carrier takes it up. */
interface CarriedMemo {
  readonly item: EntityId;
  readonly layers: readonly Layer[];
  readonly place: CarryPlace;
}

/** A dwarf's layers ({@link dwarfPicture}) and what they follow: its name, species and childhood, and its equipment's items. */
interface DwarfPictureMemo {
  readonly name: string;
  readonly species: string;
  readonly child: boolean;
  /** Per piece of equipment in the order it is read: the item id, its type and its material (-1 for an item not found). */
  readonly gear: readonly number[];
  readonly layers: Layer[] | null;
}

/** A caravan waiting at its depot (`atDepot`, `unload`): its members face the depot's middle. */
interface Stall {
  readonly faction: string;
  readonly depots: readonly { readonly x: number; readonly y: number; readonly z: number }[];
}

const states = new WeakMap<SceneLayers, LayerState>();

/** A frame's pixels, by atlas and frame id, for the boxes' opaque test. */
const pixelCache = new WeakMap<SpriteAtlas, Map<number, Raster>>();

const NEVER = -1e15;

function stateOf(scene: SceneLayers): LayerState {
  let st = states.get(scene);
  if (st === undefined) {
    st = { frame: 0, animMs: Number.NaN, lastZ: -1, visited: new Set(), memory: new Map(), boxes: [], order: null, orderW: 0, orderH: 0, stall: null, pictures: new Map(), carried: new Map(), crownTop: Infinity, wades: new Map(), falls: new Map(), throws: new Map(), guests: new Map(), away: new Map() };
    states.set(scene, st);
  }
  return st;
}

/**
 * The frame a call belongs to. The renderer calls the moving pass once per shown tile, levels
 * bottom to top, each tile once a frame: a new clock, a tile seen again or a lower level starts a
 * new frame. Then the memory of a creature not seen in the frame before is dropped (it left the
 * view or died), and the boxes start empty.
 */
function enterFrame(st: LayerState, ctx: LayerContext, tile: LayerTile): void {
  const fresh = st.animMs !== ctx.animMs || st.visited.has(tile.i) || tile.z < st.lastZ;
  if (fresh) startFrame(st, ctx);
  st.visited.add(tile.i);
  st.lastZ = tile.z;
}

/** A new frame: the memory of a creature not seen in the frame before dropped, the boxes empty. */
function startFrame(st: LayerState, ctx: LayerContext): void {
  for (const [id, m] of st.memory) {
    if (m.seen >= st.frame) continue;
    st.memory.delete(id);
    st.pictures.delete(id);
    st.carried.delete(id);
  }
  // A fall heard for a creature not drawn since (out of view) is forgotten.
  for (const [id, f] of st.falls) if (f.frame < st.frame) st.falls.delete(id);
  for (const [id, t] of st.throws) if (t.frame < st.frame) st.throws.delete(id);
  st.guests.clear();
  st.away.clear();
  st.frame += 1;
  st.animMs = ctx.animMs;
  st.visited = new Set();
  st.lastZ = -Infinity;
  st.boxes = [];
  st.stall = stallOf(ctx);
  const map = ctx.readers.map;
  if (st.order === null || st.orderW !== map.w || st.orderH !== map.h) {
    st.order = new DrawOrder(map.w, map.h);
    st.orderW = map.w;
    st.orderH = map.h;
  }
}

/**
 * Where this layer may draw in the frame the renderer starts (`MovingTilesFn`): the tile of every
 * creature, and round each the tiles a worn light's glow falls on. Called once a frame before the
 * moving pass, so it starts the layer's frame too.
 */
export function creatureTiles(ctx: LayerContext): ReadonlySet<TileIndex> {
  startFrame(stateOf(ctx.scene), ctx);
  const readers = ctx.readers;
  const map = readers.map;
  const entities = readers.entities;
  const out = new Set<TileIndex>();
  const st = stateOf(ctx.scene);
  for (const i of MOCK.tiles) out.add(i);
  for (const id of entities.with(C.Creature, C.Position)) {
    const p = entities.get(id, C.Position);
    if (p === undefined || !map.inBounds(p.x, p.y, p.z)) continue;
    const i = map.index(p.x, p.y, p.z);
    out.add(i);
    // Every creature's place, drawn or not, so a step into view slides in.
    const m = st.memory.get(id) ?? newMemory(st, ctx, id, p.x, p.y, p.z, combatOf(ctx));
    stepTo(st, ctx.animMs, m, id, p.x, p.y, p.z, i);
    // On its way down from a higher level, drawn on the tile over its own its feet are at.
    const host = hostLevel(ctx, m);
    if (host !== p.z && map.inBounds(p.x, p.y, host)) {
      const h = map.index(p.x, p.y, host);
      out.add(h);
      st.away.set(id, i);
      const guests = st.guests.get(h);
      if (guests === undefined) st.guests.set(h, [id]);
      else guests.push(id);
    }
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!map.inBounds(p.x + dx, p.y + dy, p.z)) continue;
        const i = map.index(p.x + dx, p.y + dy, p.z);
        if (ctx.scene.glow(i) > 0) out.add(i);
      }
    }
  }
  return out;
}

/** What a reader of 20 gives the stall: the caravan at the fortress and what it is doing. */
interface TradeLike {
  activeCaravan(): { readonly civ: string; readonly state: string } | null;
}

/** What a reader of 14 gives the stall: the depots and their tiles. */
interface DepotsLike {
  byTag(tag: string): readonly EntityId[];
  get(id: EntityId): { readonly footprint: readonly TileIndex[]; readonly state: string } | undefined;
}

/** The caravan waiting at a depot this frame, or null (23 › Creatures). */
function stallOf(ctx: LayerContext): Stall | null {
  const readers = ctx.readers;
  if (!readers.has('20') || !readers.has('14')) return null;
  const caravan = readers.of<TradeLike>('20').activeCaravan();
  if (caravan === null || (caravan.state !== 'atDepot' && caravan.state !== 'unload')) return null;
  const buildings = readers.of<DepotsLike>('14');
  const map = readers.map;
  const depots: { x: number; y: number; z: number }[] = [];
  for (const id of buildings.byTag('depot')) {
    const b = buildings.get(id);
    if (b === undefined || b.state !== 'built' || b.footprint.length === 0) continue;
    let sx = 0;
    let sy = 0;
    for (const i of b.footprint) {
      sx += i % map.w;
      sy += Math.floor(i / map.w) % map.h;
    }
    const first = b.footprint[0] as TileIndex;
    depots.push({ x: sx / b.footprint.length, y: sy / b.footprint.length, z: Math.floor(first / (map.w * map.h)) });
  }
  return depots.length === 0 ? null : { faction: `trader:${caravan.civ}`, depots };
}

/**
 * The world direction from a tile to the middle of the nearest depot on its level, each -1, 0 or 1,
 * for a member of the waiting caravan; null for any other creature, or one on the middle.
 */
function towardStall(ctx: LayerContext, st: LayerState, tile: LayerTile, id: EntityId): readonly [number, number] | null {
  const stall = st.stall;
  if (stall === null || ctx.readers.entities.get(id, C.Creature)?.faction !== stall.faction) return null;
  let best: { x: number; y: number } | null = null;
  let far = Infinity;
  for (const d of stall.depots) {
    if (d.z !== tile.z) continue;
    const dist = Math.abs(d.x - tile.x) + Math.abs(d.y - tile.y);
    if (dist < far) {
      far = dist;
      best = d;
    }
  }
  if (best === null) return null;
  const fx = Math.sign(Math.round(best.x - tile.x));
  const fy = Math.sign(Math.round(best.y - tile.y));
  return fx === 0 && fy === 0 ? null : [fx, fy];
}

/** The view facing (0 … 3: +u, +v, −u, −v) of a world direction under the frame's turn; a view diagonal takes its u side. */
export function facingOf(fx: number, fy: number, turn: LayerContext['turn']): number {
  const { du, dv } = viewDelta(fx, fy, turn);
  if (Math.abs(dv) > Math.abs(du)) return dv > 0 ? 1 : 3;
  if (du !== 0) return du > 0 ? 0 : 2;
  return 0;
}

/** A creature first seen faces one of the four world directions, by its id. */
function firstDirection(id: EntityId): readonly [number, number] {
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const;
  return dirs[Math.imul(id, 0x9e3779b1) >>> 30] as readonly [number, number];
}

function woundCount(ctx: LayerContext, id: EntityId): number {
  const body = ctx.readers.entities.get(id, C.Body);
  if (body === undefined) return 0;
  let n = 0;
  for (const part of body.parts) n += part.wounds.length;
  return n;
}

function combatOf(ctx: LayerContext): CombatLike | null {
  return ctx.readers.has('16') ? ctx.readers.of<CombatLike>('16') : null;
}

/** A fall heard (04's `Fell`): the creature drops from where it stepped off, drawn at the next frames. */
registerEventRule((scene, events) => {
  for (const e of events) {
    if (e.type !== 'Fell' || typeof e['id'] !== 'number' || typeof e['landedOn'] !== 'number') continue;
    const levels = Number(e['levels'] ?? 0);
    if (levels <= 0) continue;
    const st = stateOf(scene);
    st.falls.set(e['id'] as EntityId, { tile: e['landedOn'] as TileIndex, levels, frame: st.frame });
  }
});

/** A catapult's throw heard (18's `EngineShot`): its arm swings as in a blow, the engine facing the face it threw at (23 › Creatures). */
registerEventRule((scene, events) => {
  for (const e of events) {
    if (e.type !== 'EngineShot' || typeof e['id'] !== 'number' || typeof e['tile'] !== 'number') continue;
    const st = stateOf(scene);
    st.throws.set(e['id'] as EntityId, { tile: e['tile'] as TileIndex, frame: st.frame });
  }
});

/** A creature's first memory, at its tile: facing a way chosen by its id, its blows and wounds as they are (not played). */
function newMemory(st: LayerState, ctx: LayerContext, id: EntityId, x: number, y: number, z: number, combat: CombatLike | null): Memory {
  const [fx, fy] = firstDirection(id);
  const m: Memory = { x, y, z, fx, fy, fromX: x, fromY: y, fromZ: z, stepAt: NEVER, slideMs: ISO_STEP_TWEEN_MS, falling: false, carrying: 0, bendAt: NEVER, bendUp: false, walkSince: NEVER, engaged: combat?.lastEngagementTick(id), attackAt: NEVER, wounds: woundCount(ctx, id), hurtAt: NEVER, warded: null, wardAt: NEVER, glanceAt: NEVER, seen: st.frame, drawn: NEVER, twirlHour: Math.floor(ctx.readers.calendar.tick / TICKS_PER_HOUR), twirlAt: NEVER, twirlDir: 1 };
  st.memory.set(id, m);
  st.falls.delete(id);
  return m;
}


/**
 * Bring a creature's place up to this frame, whether it is drawn or not (`creatureTiles` asks every
 * creature once a frame, so one that steps into view up a stair from a tile the cut hides slides
 * in): a step on its level, or up or down a stair or a ramp (along the slope between the levels), or
 * a fall heard; anything else a jump.
 */
function stepTo(st: LayerState, now: number, m: Memory, id: EntityId, x: number, y: number, z: number, i: TileIndex): void {
  m.seen = st.frame;
  if (m.x === x && m.y === y && m.z === z) return;
  const dx = x - m.x;
  const dy = y - m.y;
  const dz = z - m.z;
  const near = Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
  const fall = st.falls.get(id);
  st.falls.delete(id);
  if (fall !== undefined && fall.tile === i) {
    // A fall: from the tile it stepped off (when that is beside it), dropping its levels.
    if (near && (dx !== 0 || dy !== 0)) {
      m.fx = dx;
      m.fy = dy;
    }
    m.fromX = near ? m.x : x;
    m.fromY = near ? m.y : y;
    m.fromZ = z + fall.levels;
    m.stepAt = now;
    m.slideMs = ISO_FALL_MS * Math.sqrt(fall.levels);
    m.falling = true;
  } else if (near && Math.abs(dz) <= 1) {
    // A step: on its level, or up or down a stair or a ramp.
    if (dx !== 0 || dy !== 0) {
      m.fx = dx;
      m.fy = dy;
    }
    if (now - m.stepAt > WALK_MS) m.walkSince = now;
    m.fromX = m.x;
    m.fromY = m.y;
    m.fromZ = m.z;
    m.stepAt = now;
    m.slideMs = ISO_STEP_TWEEN_MS;
    m.falling = false;
  } else {
    // A jump (a cage, a load, a teleport): no slide, the facing kept.
    m.fromX = x;
    m.fromY = y;
    m.fromZ = z;
    m.stepAt = NEVER;
    m.falling = false;
  }
  m.x = x;
  m.y = y;
  m.z = z;
}

/** Bring a creature's memory up to this frame: a step, a blow, a wound, a thing taken up or set down. */
function remember(st: LayerState, ctx: LayerContext, i: TileIndex, c: SceneCreature, combat: CombatLike | null): Memory {
  const id = c.entity;
  const now = ctx.animMs;
  const engaged = combat?.lastEngagementTick(id);
  const wounds = woundCount(ctx, id);
  const carrying = c.carrying ?? 0;
  const tile = ctx.readers.map.unpack(i);
  const m = st.memory.get(id) ?? newMemory(st, ctx, id, tile.x, tile.y, tile.z, combat);
  stepTo(st, now, m, id, tile.x, tile.y, tile.z, i);
  // Not drawn in the frame before (out of view, hidden by the cut): what changed meanwhile is not played as it shows again.
  if (m.drawn < st.frame - 1) {
    m.carrying = carrying;
    m.engaged = engaged;
    m.wounds = wounds;
    m.warded = null;
  }
  m.drawn = st.frame;
  if (carrying !== m.carrying) {
    // A thing taken up, or set down where it still lies (not eaten, drunk or used up): an adult dwarf bends for it.
    const up = carrying !== 0;
    if (bends(ctx, c) && (up || setDown(ctx, m.carrying))) {
      m.bendAt = now;
      m.bendUp = up;
    }
    m.carrying = carrying;
  }
  if (engaged !== undefined && engaged !== m.engaged) {
    m.attackAt = now;
    // It faces what it strikes.
    const target = combat?.targetOf(id) ?? 0;
    const p = target === 0 ? undefined : ctx.readers.entities.get(target, C.Position);
    if (p !== undefined && (p.x !== tile.x || p.y !== tile.y)) {
      m.fx = Math.sign(p.x - tile.x);
      m.fy = Math.sign(p.y - tile.y);
    }
  }
  m.engaged = engaged;
  const thrown = st.throws.get(id);
  if (thrown !== undefined) {
    st.throws.delete(id);
    m.attackAt = now;
    const face = ctx.readers.map.unpack(thrown.tile);
    if (face.x !== tile.x || face.y !== tile.y) {
      m.fx = Math.sign(face.x - tile.x);
      m.fy = Math.sign(face.y - tile.y);
    }
  }
  if (wounds > m.wounds) m.hurtAt = now;
  m.wounds = wounds;
  m.seen = st.frame;
  return m;
}

/**
 * How long each animation plays, from the creature rigs' frame counts (every creature batch draws
 * idle 2, walk 4, attack 3, hurt 1): a blow and a wound play once; a creature walks while its steps
 * come within one walk cycle of each other.
 */
const WALK_MS = (HUMANOID_FRAMES['walk'] ?? 1) * ISO_FRAME_MS;
const ATTACK_MS = (HUMANOID_FRAMES['attack'] ?? 1) * ISO_FRAME_MS;
const HURT_MS = (HUMANOID_FRAMES['hurt'] ?? 1) * ISO_FRAME_MS;

/**
 * What a dwarf is busy at where it stands (23 › Creatures): the animation of its work's verb, `sit`
 * in its seat, or its need's pose; and the beat it plays it on, or null to hold the first frame (a
 * seat with no meal).
 */
interface Busy {
  readonly anim: string;
  readonly beat: readonly number[] | null;
}

/** The animation a creature shows, the time on its clock, and whether it is the bend of a thing taken up or set down. */
interface Shown {
  readonly anim: string;
  readonly tMs: number;
  readonly bend?: boolean;
}

/**
 * The animation a creature shows and the time on its clock (23 › Creatures). A sleeper whose step
 * onto its bed is still sliding in walks it, and lies down once it is there. A creature falling
 * drops in its hurt pose; one that has just taken a thing up or set one down bends for it.
 */
function animationOf(c: SceneCreature, m: Memory, animMs: number, reduced: boolean, sliding: boolean, busy: Busy | null): Shown {
  if (sliding && m.falling) return { anim: 'hurt', tMs: 0 };
  if (c.unconscious) return { anim: 'lying', tMs: 0 };
  if (c.asleep && !sliding) return { anim: 'asleep', tMs: 0 };
  // A worker holds its work's first frame with Reduced motion (a tool wound up), a sitter sits.
  if (reduced) return { anim: busy?.anim ?? 'idle', tMs: 0 };
  if (animMs - m.hurtAt < HURT_MS) return { anim: 'hurt', tMs: 0 };
  if (animMs - m.attackAt < ATTACK_MS) return { anim: 'attack', tMs: animMs - m.attackAt };
  const bend = bendStep(m, animMs);
  if (bend >= 0) return { anim: BEND_ANIM, tMs: (m.bendUp ? bend : BEND_FRAMES - 1 - bend) * ISO_FRAME_MS, bend: true };
  if (sliding) return { anim: 'walk', tMs: animMs - m.walkSince };
  if (busy !== null) return { anim: busy.anim, tMs: busy.beat === null ? 0 : (busy.beat[beatStep(c, animMs, busy.beat)] as number) * ISO_FRAME_MS };
  if (animMs - m.stepAt < WALK_MS) return { anim: 'walk', tMs: animMs - m.walkSince };
  // Idle creatures breathe out of step with each other.
  return { anim: 'idle', tMs: animMs + ((c.entity * 97) % 1000) };
}

/** The animation each work verb plays (23 › Creatures › Work poses). */
const VERB_ANIM: Readonly<Record<SceneWorkVerb, string>> = Object.freeze({ swing: 'work', tap: 'tap', craft: 'craft', tend: 'tend' });

/**
 * Each work animation's beat, and a meal's in the seat (23 › Creatures › Work poses): its frame at
 * each `ISO_FRAME_MS` step. A swing holds the tool wound up two steps, struck two and eased back
 * one; a tap is raised two and struck two; a bench's and a stoop's hands change every two and three
 * steps; a meal's hand goes to the mouth every half second.
 */
const BEATS: Readonly<Record<string, readonly number[]>> = Object.freeze({
  work: [0, 0, 1, 1, 2],
  tap: [0, 0, 1, 1],
  craft: [0, 0, 1, 1],
  tend: [0, 0, 0, 1, 1, 1],
  sit: [0, 0, 0, 0, 1, 1, 1, 1],
  // 23 › Creatures › Need poses: a drink held low six steps and tipped up four; a bite held three and
  // eaten three; the hands to the fire seven and seven; a huddle's shiver now and then; a talker's
  // hand up three steps, out two, up two, out three.
  drink: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1],
  eat: [0, 0, 0, 1, 1, 1],
  warm: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1],
  huddle: [0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
  chat: [0, 0, 0, 1, 1, 0, 0, 1, 1, 1],
  // A great beast's meal, sat on the ground: the barrel in the lap, then at the mouth.
  feast: [0, 0, 0, 0, 0, 1, 1, 1, 1],
  // Vermin at their meal: the head down to it, and up to look about.
  attack: [1, 1, 2, 1, 1, 0, 0, 0],
});

/** What a need's pose puts in the weapon hand (`tool:<id>`), drawn over the beard. */
const NEED_PROPS: Readonly<Partial<Record<SceneNeedPose, string>>> = Object.freeze({ drink: 'mug', eat: 'bread' });

/** The step of a swing's or a tap's beat its blow lands on: the chips and dust fly from it. */
const STRIKE_STEP = 2;

/** The step of a worker's beat: each worker on its own. */
function beatStep(c: SceneCreature, animMs: number, beat: readonly number[]): number {
  return Math.floor((animMs + ((c.entity * 211) % 1000)) / ISO_FRAME_MS) % beat.length;
}

/** What a dwarf is busy at, from its work, its seat or its need. */
function busyOf(work: SceneWork | null, seat: SceneSeat | null, need: SceneNeed | null): Busy | null {
  if (work !== null) {
    const anim = VERB_ANIM[work.verb];
    return { anim, beat: BEATS[anim] ?? null };
  }
  if (seat !== null) return { anim: 'sit', beat: seat.eating ? (BEATS['sit'] as readonly number[]) : null };
  if (need !== null) return { anim: need.pose, beat: BEATS[need.pose] ?? null };
  return null;
}

/**
 * What a creature that is no dwarf does with a meal (23 › Creatures): a great beast let be sits at it
 * (`feast`), or a species without that picture eats standing (`eat`); one that only waits by the gate
 * holds the first picture. Vermin that have just fed among the goods have their heads down in them.
 */
function mealOf(ctx: LayerContext, c: SceneCreature): Busy | null {
  if (c.amongGoods === 'eats') return { anim: 'attack', beat: BEATS['attack'] as readonly number[] };
  if (c.meal === undefined) return null;
  const frames = ctx.atlas.resolve(`creature:${c.speciesId}`).def?.frames ?? {};
  const anim = frames['feast'] !== undefined ? 'feast' : c.meal === 'eats' && frames['eat'] !== undefined ? 'eat' : null;
  return anim === null ? null : { anim, beat: c.meal === 'eats' ? BEATS[anim] ?? null : null };
}

/**
 * The bend (23 › Creatures): the tend pose's two frames played once, a frame each, stooped low with
 * the hands at the floor: in order as a thing is taken up, backward as one is set down.
 */
const BEND_ANIM = 'tend';
const BEND_FRAMES = 2;

/** The frame step of the bend a creature is in (0 or 1), or -1 for none. */
function bendStep(m: Memory, animMs: number): number {
  if (m.bendAt === NEVER) return -1;
  const step = Math.floor((animMs - m.bendAt) / ISO_FRAME_MS);
  return step >= 0 && step < BEND_FRAMES ? step : -1;
}

/** Whether a creature bends to take a thing up or set it down, and has the need poses: an adult fortress dwarf, whose pictures have them. */
function bends(ctx: LayerContext, c: SceneCreature): boolean {
  if (c.rank !== CreatureRank.Dwarf) return false;
  return !(ctx.readers.has('10') && ctx.readers.of<{ isChild(id: EntityId): boolean }>('10').isChild(c.entity));
}

/** Whether a thing no longer carried was set down: it still lies somewhere (on the floor, in a container), not eaten, drunk or used up. */
function setDown(ctx: LayerContext, itemId: EntityId): boolean {
  if (itemId === 0) return false;
  const item = ctx.readers.entities.get(itemId, C.Item);
  // A fallen dwarf is laid down wherever its carrier leaves it.
  return item === undefined ? ctx.readers.entities.has(itemId, C.Creature) : item.carriedBy === 0;
}

/** Whether its last step is still sliding in: within its slide's time of it (`ISO_STEP_TWEEN_MS`, or a fall's); never with Reduced motion. */
function sliding(ctx: LayerContext, m: Memory): boolean {
  if (ctx.reducedMotion || m.stepAt === NEVER) return false;
  const t = (ctx.animMs - m.stepAt) / m.slideMs;
  return t >= 0 && t < 1;
}

const NO_SLIDE = { dx: 0, dy: 0 } as const;

/**
 * The slide's offset in world px: from the last tile (on its level) toward this one over its slide's
 * time, in a straight line, so a step up or down a stair or a ramp climbs the level's height as it
 * goes; a fall drops its levels faster as it goes (the drop's share left `1 − t²`). None with
 * Reduced motion, and none for a creature lying fallen, which is set down where it is (but one that
 * falls drops first).
 */
function slideOffset(ctx: LayerContext, tile: LayerTile, c: SceneCreature, m: Memory): { dx: number; dy: number } {
  // Drawn on a tile over its own (on its way down, {@link hostLevel}): from that tile to its own first.
  let ox = 0;
  let oy = 0;
  if (tile.z !== m.z) {
    const own = ctx.projection.viewOf(m.x, m.y);
    const at = ctx.projection.projectView(own.u + 0.5, own.v + 0.5, m.z);
    ox = at.sx - tile.sx;
    oy = at.sy - tile.sy;
  }
  if ((c.unconscious && !m.falling) || !sliding(ctx, m)) return ox === 0 && oy === 0 ? NO_SLIDE : { dx: ox, dy: oy };
  const t = (ctx.animMs - m.stepAt) / m.slideMs;
  const own = ctx.projection.viewOf(m.x, m.y);
  const end = ctx.projection.projectView(own.u + 0.5, own.v + 0.5, m.z);
  const from = ctx.projection.viewOf(m.fromX, m.fromY);
  const across = ctx.projection.projectView(from.u + 0.5, from.v + 0.5, m.z);
  const p = ctx.projection.projectView(from.u + 0.5, from.v + 0.5, m.fromZ);
  const rise = riseOf(m, t);
  return { dx: ox + (across.sx - end.sx) * (1 - t) + (p.sx - across.sx) * rise, dy: oy + (across.sy - end.sy) * (1 - t) + (p.sy - across.sy) * rise };
}

/** The share of the levels between its last tile and its own still to go, `t` of the way through its slide: a step's falls evenly, a fall's faster as it goes. */
function riseOf(m: Memory, t: number): number {
  return m.falling ? 1 - t * t : 1 - t;
}

/**
 * The level a creature is drawn on (23 › Creatures): its own, but while it slides down from a
 * higher level (down a stair or a ramp, or falling) the level its feet are still at or under,
 * so the pictures of the levels it passes, drawn after its own, do not cover it: it is drawn in
 * its column on that level, the floor in front of it hiding what is below its floor. Never over the
 * view's level.
 */
function hostLevel(ctx: LayerContext, m: Memory): number {
  if (m.fromZ <= m.z || !sliding(ctx, m)) return m.z;
  const t = (ctx.animMs - m.stepAt) / m.slideMs;
  const h = m.z + (m.fromZ - m.z) * riseOf(m, t);
  return Math.max(m.z, Math.min(Math.ceil(h - 1e-6), ctx.viewZ, m.fromZ));
}

/**
 * One sprite drawn as `LayerContext.sprite` draws it, returning its frame. A species-coloured
 * picture whose colour is dark has a rim of that colour lifted toward `text` (23 › Creatures); an
 * artifact's (`gold`) has a gold one.
 */
function blit(ctx: LayerContext, tile: LayerTile, key: SpriteKey, x: number, y: number, anim: string, tMs: number, facing: number, tint: Rgb | null, alpha = 1, clip?: Bounds, gold = false): FrameRef {
  const s = ctx.atlas.resolve(key);
  const frame = frameOf(ctx, s, anim, tMs, facing);
  const white: Rgb = 0xffffff;
  const own = s.tint === 'none' ? null : (s.fg ?? tint ?? white);
  let c: Rgb | null = own;
  const warm = tile.light ?? 0;
  if (tile.steps > 0 || warm > 0) c = ctx.palette.lit(c ?? white, tile.steps, warm);
  if (c === white) c = null;
  let rim = s.tint === 'species' && own !== null ? rimColor(own, ctx.palette.color('text')) : null;
  if (gold) rim = ctx.palette.lit(ctx.palette.color('artifact_gold'), Math.min(tile.steps, ARTIFACT_STEPS_MAX), warm);
  else if (rim !== null && (tile.steps > 0 || warm > 0)) rim = ctx.palette.lit(rim, tile.steps, warm);
  // Its fields in the order the spreads made them, made at once (no object made for each spread).
  let op: { -readonly [K in keyof SpriteOp]: SpriteOp[K] };
  if (frame.accent !== undefined || frame.glow !== undefined) {
    const light = tile.steps > 0 || warm > 0 ? ctx.palette.lit(white, tile.steps, warm) : null;
    op = rim === null ? { kind: 'sprite', frame, x, y, tint: c, light, alpha } : { kind: 'sprite', frame, x, y, tint: c, light, rim, alpha };
  } else op = rim === null ? { kind: 'sprite', frame, x, y, tint: c, alpha } : { kind: 'sprite', frame, x, y, tint: c, rim, alpha };
  if (clip !== undefined) op.clip = clip;
  ctx.push(op);
  return frame;
}

/** `atlas.frame`, as the renderer keeps it when it does (a creature's frames are asked for every frame). */
function frameOf(ctx: LayerContext, s: ResolvedSprite, anim: string, tMs: number, facing: number): FrameRef {
  return ctx.frameOf?.(s, anim, tMs, facing) ?? ctx.atlas.frame(s, anim, tMs, facing);
}

/** A frame drawn again in one colour over itself: the ward's shimmer, the attack flash. */
function wash(ctx: LayerContext, frame: FrameRef, x: number, y: number, color: Rgb, alpha: number, clip?: Bounds): void {
  ctx.push({ kind: 'sprite', frame, x, y, tint: color, alpha, ...(clip === undefined ? {} : { clip }) });
}

/** The layers one creature is drawn with, bottom first: a key and its tint (null: the sprite's own colour). */
interface Layer {
  readonly key: SpriteKey;
  readonly tint: Rgb | null;
  /** Part of the body for picking (a dwarf's held pike is not). */
  readonly body: boolean;
  /** The items row of a piece of gear, which an artifact's mark finds it by; absent: any other layer. */
  readonly shows?: string;
  /** A piece worn on the body, where no star goes. */
  readonly worn?: true;
}

/** The equipment's pieces in the order {@link dwarfLayersOf} reads them, `hand` in the weapon's place. */
function gearIds(eq: Equipment, hand: EntityId): EntityId[] {
  return [hand, eq.shield, ...Object.values(eq.armor), ...Object.values(eq.clothing)];
}

/**
 * What a dwarf holds in its weapon hand (23 › Creatures): `hold` when it is given (the tool it swings
 * at its work, or nothing at a work or a seat that is not a swing); else its weapon; else the pick
 * or axe it holds (11's held tool).
 */
function handOf(ctx: LayerContext, id: EntityId, eq: Equipment, hold: EntityId | null): EntityId {
  if (hold !== null) return hold;
  if (eq.weapon !== 0) return eq.weapon;
  const entities = ctx.readers.entities;
  const tool = entities.get(id, C.Worker)?.toolId ?? 0;
  return tool !== 0 && entities.get(tool, C.Item)?.carriedBy === id ? tool : 0;
}

/**
 * A fortress dwarf's layers (23 › Creatures), worked out again only when its name, childhood or
 * equipment's items have changed since the last frame that drew it. A raised one (`grown`) is never a
 * child: no child's body can be raised (25 § Summons), and the body that got up has no age of its own.
 */
function dwarfPicture(ctx: LayerContext, st: LayerState, c: SceneCreature, hold: EntityId | null, grown = false): Layer[] | null {
  const entities = ctx.readers.entities;
  const creature = entities.get(c.entity, C.Creature);
  if (creature === undefined) return null;
  const child = !grown && ctx.readers.has('10') && ctx.readers.of<{ isChild(id: EntityId): boolean }>('10').isChild(c.entity);
  const eq = child ? undefined : entities.get(c.entity, C.Equipment);
  const hand = eq === undefined ? 0 : handOf(ctx, c.entity, eq, hold);
  const gear: number[] = [];
  if (eq !== undefined) {
    for (const itemId of gearIds(eq, hand)) {
      const item = itemId === 0 ? undefined : entities.get(itemId, C.Item);
      gear.push(itemId, item?.type ?? -1, item?.material ?? -1);
    }
  }
  const kept = st.pictures.get(c.entity);
  if (kept !== undefined && kept.name === creature.name && kept.species === c.speciesId && kept.child === child && sameNumbers(kept.gear, gear)) return kept.layers;
  const layers = dwarfLayersOf(ctx, c, creature.name, child, eq, hand);
  st.pictures.set(c.entity, { name: creature.name, species: c.speciesId, child, gear, layers });
  return layers;
}

/** The species whose looks a lingerer keeps: it is the dwarf it was, by its name (10 § The lingering). */
const LINGERER_LOOKS = 'dwarf';
/** How much of a lingerer shows (23 › Creatures). */
const LINGERER_ALPHA = 0.6;

/** A lingerer: the dead dwarf's own body, clothes, beard and hair in one cold tone, with no gear; null without the art. */
function lingererPicture(ctx: LayerContext, st: LayerState, c: SceneCreature): Layer[] | null {
  const name = ctx.readers.entities.get(c.entity, C.Creature)?.name ?? '';
  const kept = st.pictures.get(c.entity);
  if (kept !== undefined && kept.name === name && kept.species === c.speciesId) return kept.layers;
  const cold = ctx.palette.color('lingerer_pale');
  const looks = dwarfLayers(appearanceOf(name, LINGERER_LOOKS), false);
  const layers = looks.every((l) => ctx.hasArt(l.key)) ? looks.map((l): Layer => ({ key: l.key, tint: cold, body: true })) : null;
  st.pictures.set(c.entity, { name, species: c.speciesId, child: false, gear: [], layers });
  return layers;
}

function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let n = 0; n < a.length; n += 1) if (a[n] !== b[n]) return false;
  return true;
}

/** A fortress dwarf's layers (23 › Creatures): body, clothes, worn gear, beard and hair, headgear, held gear. */
function dwarfLayersOf(ctx: LayerContext, c: SceneCreature, name: string, child: boolean, eq: Equipment | undefined, hand: EntityId): Layer[] | null {
  const entities = ctx.readers.entities;
  const looks = dwarfLayers(appearanceOf(name, c.speciesId), child);
  if (!looks.every((l) => ctx.hasArt(l.key))) return null;
  const body: Layer[] = looks.map((l) => ({ key: l.key, tint: l.color, body: true }));
  if (child || eq === undefined) return body;
  const rows = ctx.registry.table<{ id: string }>('items');
  const materials = ctx.registry.table<{ id: string; class: string }>('materials');
  // dwarfLayers: body, clothes, beard (an adult's), hair; the clothes' colour is the looks' dye.
  const dye = body[1]?.tint ?? null;
  const colorOf = new Map<string, Rgb>();
  const ids: string[] = [];
  const clothing = new Set(Object.values(eq.clothing));
  for (const itemId of gearIds(eq, hand)) {
    if (itemId === 0) continue;
    const item = entities.get(itemId, C.Item);
    const row = item === undefined ? undefined : rows.byIndex(item.type)?.id;
    if (item === undefined || row === undefined) continue;
    ids.push(row);
    const color = ctx.materialColor(item.material);
    // Clothing of cloth takes the looks' clothing colour over the cloth's, as a dye would.
    const cloth = clothing.has(itemId) && materials.byIndex(item.material)?.class === 'cloth';
    colorOf.set(row, cloth && dye !== null ? tintPixel(color, dye) : color);
  }
  const gear = gearStack(ids).filter((g) => ctx.hasArt(g.key));
  const layer = (g: (typeof gear)[number]): Layer => ({ key: g.key, tint: colorOf.get(g.item) ?? null, body: false, shows: g.item, ...(g.group === 'worn' ? { worn: true as const } : {}) });
  const [skin, clothes, ...hair] = body;
  return [skin as Layer, clothes as Layer, ...gear.filter((g) => g.group === 'worn').map(layer), ...hair, ...gear.filter((g) => g.group === 'helm').map(layer), ...gear.filter((g) => g.group === 'held').map(layer)];
}

/**
 * A body a bone-caller raised (25 § Summons, The risen): a dwarf in its own looks and gear, their
 * colours in a corpse's pallor, with the risen's red eyes; anyone else its species' picture gone dead. Null for a
 * creature that is no risen, or a body with no such picture.
 */
function risenPicture(ctx: LayerContext, st: LayerState, c: SceneCreature): Layer[] | null {
  const risen = c.hostile ? ctx.readers.entities.get(c.entity, C.Risen) : undefined;
  if (risen === undefined) return null;
  const from = ctx.registry.table<{ id: string }>('creatures').byIndex(risen.fromSpecies)?.id ?? '';
  if (risen.name === undefined) return ctx.hasArt(`risen:${from}`) ? [{ key: `risen:${from}`, tint: null, body: true }] : null;
  const own = dwarfPicture(ctx, st, { ...c, speciesId: from }, null, true);
  return own === null ? null : [...own.map((l): Layer => ({ ...l, tint: l.tint === null ? null : pale(l.tint) })), { key: 'risen:eyes', tint: null, body: false }];
}

/** A juvenile of a tame species. */
function juvenile(ctx: LayerContext, id: EntityId): boolean {
  const tame = ctx.readers.entities.get(id, C.Tame);
  return tame !== undefined && tame.juvenileUntil > ctx.readers.calendar.tick;
}

/** The layers of any creature; `hold` is a dwarf's weapon hand when its work decides it ({@link handOf}). */
function pictureOf(ctx: LayerContext, st: LayerState, c: SceneCreature, anim: string, hold: EntityId | null): Layer[] {
  if (c.rank === CreatureRank.Dwarf) {
    const dwarf = dwarfPicture(ctx, st, c, hold);
    if (dwarf !== null) return dwarf;
  }
  const raised = risenPicture(ctx, st, c);
  if (raised !== null) return raised;
  if (c.rank === CreatureRank.Lingerer) {
    const ghost = lingererPicture(ctx, st, c);
    if (ghost !== null) return ghost;
  }
  const own = `creature:${c.speciesId}`;
  if (juvenile(ctx, c.entity)) {
    const young = `creature-young:${c.speciesId}`;
    const def = ctx.atlas.resolve(young).def;
    // The young picture has no row: it takes its species' colour.
    if (def !== null && def.frames[anim] !== undefined) return [{ key: young, tint: ctx.atlas.resolve(own).fg, body: true }];
  }
  return [{ key: own, tint: null, body: true }];
}

interface CarriedRowLike {
  readonly id: string;
  readonly category: string;
}

/** 14 § Carry the hearth: a pan of embers, no thing of 13's. */
const EMBERS_CARRIED: CarriedMemo = { item: 0, layers: [{ key: CARRY_EMBERS_KEY, tint: null, body: false }], place: 'hands' };

/** What a creature carries, as pictures to draw at its hands or on its shoulder (23 › Creatures); null for nothing. */
function carriedPicture(ctx: LayerContext, st: LayerState, c: SceneCreature): CarriedMemo | null {
  if (c.embers === true) return EMBERS_CARRIED;
  const item = c.carrying;
  if (item === null) return null;
  const kept = st.carried.get(c.entity);
  if (kept !== undefined && kept.item === item) return kept;
  const layers = carriedLayersOf(ctx, item);
  const memo: CarriedMemo = c.rank === CreatureRank.Tame ? { ...layers, place: 'back' } : layers;
  st.carried.set(c.entity, memo);
  return memo;
}

/** A dwarf across the arms, in its looks' colours toned by `tone` (the dead's pallor, or none for the living). */
function bodyInArms(looks: { readonly skin: Rgb; readonly clothes: Rgb; readonly hair: Rgb }, tone: (c: Rgb) => Rgb): Layer[] {
  return [
    { key: CARRY_BODY_KEYS.skin, tint: tone(looks.skin), body: false },
    { key: CARRY_BODY_KEYS.clothes, tint: tone(looks.clothes), body: false },
    { key: CARRY_BODY_KEYS.hair, tint: tone(looks.hair), body: false },
  ];
}

/**
 * A carried thing's pictures: a fallen dwarf across the arms in its looks' colours, a dead one in their pallor,
 * any other corpse a carcass in its species' colour in its pallor, a skeleton, a body part or a
 * rotten thing a bundle in its refuse colour, anything else by its kind in its row's colour, else
 * its material's.
 */
function carriedLayersOf(ctx: LayerContext, itemId: EntityId): CarriedMemo {
  const entities = ctx.readers.entities;
  const fallen = entities.get(itemId, C.Creature);
  if (fallen !== undefined) return { item: itemId, layers: bodyInArms(dwarfColors(appearanceOf(fallen.name, 'dwarf')), (c) => c), place: 'hands' };
  const item = entities.get(itemId, C.Item);
  const row = item === undefined ? undefined : ctx.registry.table<CarriedRowLike>('items').byIndex(item.type);
  if (item === undefined || row === undefined) return { item: itemId, layers: [], place: 'hands' };
  const one = (key: string, tint: Rgb): CarriedMemo => ({ item: itemId, layers: [{ key, tint, body: false }], place: CARRY_PLACE[key] ?? 'hands' });
  const p = ctx.palette;
  if (row.category === 'refuse/corpse') {
    const corpse = entities.get(itemId, C.Corpse);
    const species = corpse === undefined ? undefined : ctx.registry.table<{ id: string }>('creatures').byIndex(corpse.species);
    if (corpse !== undefined && species !== undefined && corpse.dwarfName !== null) {
      return { item: itemId, layers: bodyInArms(dwarfColors(appearanceOf(corpse.dwarfName, species.id)), pale), place: 'hands' };
    }
    const fg = species === undefined ? null : ctx.atlas.resolve(`creature:${species.id}`).fg;
    return one(CARRY_CARCASS_KEY, pale(fg ?? p.color('gray')));
  }
  if (row.category === 'refuse/skeleton') return one(CARRY_BUNDLE_KEY, p.color('bone_white'));
  if (row.category === 'refuse/rotten') return one(CARRY_BUNDLE_KEY, p.color('rot_green'));
  if (row.category === 'refuse/bog_body') return one(CARRY_CARCASS_KEY, p.color('mere_teal'));
  if (row.category.startsWith('refuse')) return one(CARRY_BUNDLE_KEY, p.color('corpse_red'));
  return one(carryKeyOf(row.category), ctx.atlas.resolve(`item:${row.id}`).fg ?? ctx.materialColor(item.material));
}

/**
 * Draw a carried thing at a creature whose picture's first frame is `lead`, anchored at world px
 * `(x, y)`: at its hands, about a third of its height up, or on its shoulder, half way
 * up, each to the side it faces on the screen (held at the hands behind it, in its middle); `low`,
 * at its hands on the floor before it, as it bends to take it up.
 */
function drawCarried(ctx: LayerContext, tile: LayerTile, carried: CarriedMemo, lead: FrameRef, x: number, y: number, facing: number, behind: boolean, low: boolean, clip: Bounds | undefined, gold: boolean): void {
  const h = lead.anchor.y - opaqueTop(ctx.atlas, lead);
  const dir = facing === 1 || facing === 2 ? -1 : 1;
  const shoulder = carried.place === 'shoulder' && !low;
  // Held before the body, it shows beside the hip it faces; behind it, centred, so both its ends show past the body.
  if (carried.place === 'back') {
    // Behind its neck what it carries across its back, and over its flank a bag.
    if (behind) for (const layer of carried.layers) blit(ctx, tile, layer.key, x - dir * 2, y - Math.round(h * CARRY_BACK_UP), 'idle', 0, facing, layer.tint, 1, clip, gold);
    else blit(ctx, tile, 'carry:sack', x - dir * 3, y - Math.round(h * CARRY_FLANK_UP), 'idle', 0, facing, ctx.palette.color('leather_brown'), 1, clip);
    return;
  }
  const cx = x + dir * (shoulder ? CARRY_SHOULDER_SIDE : low ? CARRY_FLOOR_SIDE : behind ? 0 : CARRY_HANDS_SIDE);
  const cy = y - (low ? CARRY_FLOOR_UP : Math.round(h * (shoulder ? CARRY_SHOULDER_UP : CARRY_HANDS_UP)));
  for (const layer of carried.layers) blit(ctx, tile, layer.key, cx, cy, 'idle', layer.key === CARRY_EMBERS_KEY ? ctx.animMs : 0, facing, layer.tint, 1, clip, gold);
}

/** Where a carried thing is held: its share of the carrier's height up from the feet, and px to the side it faces. */
const CARRY_HANDS_UP = 0.36;
const CARRY_HANDS_SIDE = 1;
const CARRY_SHOULDER_UP = 0.5;
const CARRY_SHOULDER_SIDE = 4;
/** On a pack animal: the bag at its flank, and over its back the thing itself. */
const CARRY_FLANK_UP = 0.42;
const CARRY_BACK_UP = 0.66;
/** A thing being taken up: px up from the feet and to the side it faces, at the stooped hands. */
const CARRY_FLOOR_UP = 2;
const CARRY_FLOOR_SIDE = 4;

/** The ring's colour under a creature (23 › Creatures), or null for none: a dwarf's state (not `normal`), a hostile, a trader. */
function ringColor(ctx: LayerContext, c: SceneCreature): Rgb | null {
  const p = ctx.palette;
  if (c.state !== null) return c.state === 'normal' ? null : p.color(`dwarf_${c.state}`);
  if (c.hostile) return p.color('hostile');
  const faction = ctx.readers.entities.get(c.entity, C.Creature)?.faction ?? '';
  if (faction.startsWith('trader:')) {
    const civ = `trader_${faction.slice('trader:'.length)}`;
    return p.has(civ) ? p.color(civ) : null;
  }
  return null;
}

/** What a reader of 18 gives the raider ring: a party's purpose. */
interface ThreatsLike {
  party(id: EntityId): { readonly purpose: string } | undefined;
}

/**
 * The purposes of a party that is a raid at the fortress, whose members are raiders (24 § Graphical
 * interface › The alert moment); the same list as `ui/raid-lines.ts`'s, which `render/` does not read.
 */
export const RAIDER_PURPOSES: ReadonlySet<string> = new Set(['raid', 'siege', 'bandits', 'ambush']);

/**
 * 24 › The alert moment: a raider (a member of a raid, a siege, bandits or an ambush) wears a red
 * ring in `danger` round its hostile ring, and a fainter one round that which swells and fades on
 * the frame clock (still with Reduced motion). Its name's tag is the interface's, over the map.
 */
function drawRaiderRing(ctx: LayerContext, tile: LayerTile, c: SceneCreature, x: number, y: number, small: boolean): void {
  if (!c.hostile || !ctx.readers.has('18')) return;
  const partyId = ctx.readers.entities.get(c.entity, C.Hostile)?.partyId ?? 0;
  const purpose = partyId === 0 ? undefined : ctx.readers.of<ThreatsLike>('18').party(partyId)?.purpose;
  if (purpose === undefined || !RAIDER_PURPOSES.has(purpose)) return;
  const red = ctx.palette.color('danger');
  const color = tile.steps > 0 ? ctx.palette.dim(red, tile.steps) : red;
  const w = small ? 22 : 30;
  const h = small ? 12 : 16;
  ctx.push({ kind: 'diamond', x, y, w, h, color, alpha: 1, fill: false });
  const beat = ctx.reducedMotion ? 0 : Math.floor(ctx.animMs / ISO_FRAME_MS) % RAIDER_GLOW.length;
  ctx.push({ kind: 'diamond', x, y, w: w + 6, h: h + 3, color, alpha: RAIDER_GLOW[beat] as number, fill: false });
}

/** The outer raider ring's opacity on each frame of its beat. */
const RAIDER_GLOW: readonly number[] = [0.6, 0.45, 0.3, 0.45];

/**
 * Where a sleeper's `z` lies, world px of its top left: over the sleeper's anchor `(x, y)`, its
 * bottom row 10 px over it, rising a pixel a step on the fast clock (23 § Animation).
 */
function sleepAt(ctx: LayerContext, x: number, y: number): readonly [number, number] {
  const rise = ctx.reducedMotion ? 0 : Math.floor(ctx.animMs / FLUID_ANIM_MS) % 3;
  return [x + 4, y - 10 - (SLEEP_Z_SIZE - 1) - rise];
}

/** The `z` (`fx:sleep_z`'s pixels, 5 px since T-1221) with its top left at world px `(x0, y0)`, drawn as lines. */
function drawZ(ctx: LayerContext, x0: number, y0: number, color: Rgb): void {
  for (const [a, b, y] of SLEEP_Z_RUNS) ctx.push({ kind: 'line', x0: x0 + a, y0: y0 + y, x1: x0 + b, y1: y0 + y, color, alpha: 1, dash: 0 });
}

/** A `z` above a sleeper. */
function sleepMark(ctx: LayerContext, x: number, y: number, color: Rgb): void {
  const [x0, y0] = sleepAt(ctx, x, y);
  drawZ(ctx, x0, y0, color);
}

/** What a reader of 10 gives the crown: a title's holder. */
interface TitlesLike {
  holder?(title: string): EntityId;
}

/** Whether a creature is the Thane (10 § Titles), and the view near enough for its crown. */
function crowned(ctx: LayerContext, c: SceneCreature): boolean {
  if (c.rank !== CreatureRank.Dwarf || (ctx.zoom ?? 1) < ISO_CROWN_MIN_ZOOM || !ctx.readers.has('10')) return false;
  return ctx.readers.of<TitlesLike>('10').holder?.('thane') === c.entity;
}

/** The Thane's crown (`fx:crown`) on its head, the outline under its band on the head's top row; returns its top, world px. */
function crownMark(ctx: LayerContext, tile: LayerTile, body: readonly FrameRef[], x: number, y: number): number {
  let top = Infinity;
  for (const f of body) top = Math.min(top, y - f.anchor.y + opaqueTop(ctx.atlas, f));
  if (top === Infinity) return top;
  ctx.sprite(tile, CROWN_KEY, x, top, { anim: 'idle' });
  return top - CROWN_RISE;
}

/** A sulker's dark scribble cloud (`fx:sulk`) a pixel over the top of its head, its scribble wriggling on the frame clock. */
function sulkMark(ctx: LayerContext, tile: LayerTile, body: readonly FrameRef[], x: number, y: number): void {
  let top = Infinity;
  for (const f of body) top = Math.min(top, y - f.anchor.y + opaqueTop(ctx.atlas, f));
  if (top === Infinity) return;
  ctx.sprite(tile, 'fx:sulk', x, top - 1, { anim: 'idle', tMs: ctx.reducedMotion ? 0 : ctx.animMs * 0.5 });
}

/** Where the star of an artifact that does not show goes, px from the feet's middle and under the head's top. */
const ART_MARK_SIDE = 9;
const ART_MARK_DOWN = 2;

/** The layer an artifact on a creature shows as, or none (busy hands, a creature of one picture). */
function artLayer(ctx: LayerContext, layers: readonly Layer[], art: EntityId): Layer | undefined {
  const type = ctx.readers.entities.get(art, C.Item)?.type ?? -1;
  const id = ctx.registry.table<{ id: string }>('items').byIndex(type)?.id;
  return layers.find((l) => l.shows !== undefined && l.shows === id);
}

/**
 * The star of a foe who has an artifact on it (13 § Artifacts), and of anyone else whose artifact does
 * not show: a pixel over the topmost pixel of its picture when it is held in the hand or worn on the
 * head, else (a piece of the body, a creature of one picture, busy hands) beside the head, on the side
 * it faces, where a foe's picture has its weapon.
 */
function artifactMark(ctx: LayerContext, tile: LayerTile, art: EntityId, layers: readonly Layer[], body: readonly FrameRef[], x: number, y: number, anim: string, tMs: number, facing: number, clip: Bounds | undefined): void {
  const layer = artLayer(ctx, layers, art);
  let mx: number;
  let my: number;
  if (layer !== undefined && layer.worn !== true) {
    const head = headOf(ctx.atlas, frameOf(ctx, ctx.atlas.resolve(layer.key), anim, tMs, facing));
    mx = x + head.x;
    my = y + head.y - 1;
  } else {
    let top = Infinity;
    for (const f of body) top = Math.min(top, y - f.anchor.y + opaqueTop(ctx.atlas, f));
    if (top === Infinity) return;
    mx = x + (facing === 1 || facing === 2 ? -ART_MARK_SIDE : ART_MARK_SIDE);
    my = top + ART_MARK_DOWN;
  }
  if (clip !== undefined && my >= clip.y1) return;
  ctx.sprite(tile, ARTIFACT_MARK_KEY, mx, my, { anim: 'idle', steps: Math.min(tile.steps, ARTIFACT_STEPS_MAX) });
}

/** The idea of a dwarf that waits for the player's answer (`fx:inspired`, 10 § Inspiration), its lowest puff a pixel over the head's top and two to its right; unlit, so it is seen at night. */
function ideaMark(ctx: LayerContext, tile: LayerTile, body: readonly FrameRef[], x: number, y: number, under: number): void {
  let top = under;
  for (const f of body) top = Math.min(top, y - f.anchor.y + opaqueTop(ctx.atlas, f));
  if (top === Infinity) return;
  ctx.sprite(tile, INSPIRED_KEY, x + 2, top - 1, { anim: 'idle', steps: 0 });
}

/** Where the glint of an inspired work is, px from the maker's feet: over its hands, on the side it faces. */
const INSPIRED_WORK_AT = { x: 7, y: 9 } as const;

/** The gold glint at the hands of a dwarf that makes an artifact (`fx:inspired_work`), on the frame clock; held whole with Reduced motion. */
function inspiredWorkMark(ctx: LayerContext, tile: LayerTile, x: number, y: number, facing: number): void {
  const dir = facing === 1 || facing === 2 ? -1 : 1;
  ctx.sprite(tile, INSPIRED_WORK_KEY, x + dir * INSPIRED_WORK_AT.x, y - INSPIRED_WORK_AT.y, { anim: 'idle', tMs: ctx.reducedMotion ? 2 * ISO_FRAME_MS : ctx.animMs, steps: 0 });
}

/** A talker's speech puff (`fx:talk`) over its head and a little to the side, its tail a pixel over the head's top. */
function talkMark(ctx: LayerContext, tile: LayerTile, body: readonly FrameRef[], x: number, y: number): void {
  let top = Infinity;
  for (const f of body) top = Math.min(top, y - f.anchor.y + opaqueTop(ctx.atlas, f));
  if (top === Infinity || !ctx.hasArt(TALK_KEY)) return;
  ctx.sprite(tile, TALK_KEY, x + 4, top - 1, { anim: 'idle' });
}

function pixelsOf(atlas: SpriteAtlas, frame: FrameRef): Raster {
  let cache = pixelCache.get(atlas);
  if (cache === undefined) {
    cache = new Map();
    pixelCache.set(atlas, cache);
  }
  let r = cache.get(frame.id);
  if (r === undefined) {
    r = atlas.pixels(frame);
    cache.set(frame.id, r);
  }
  return r;
}

/**
 * A worker turns to the tile it works, and a sitter to its table, when that is beside it (not under
 * it: a channel, stairs dug down, a field it stands in).
 */
function faceTile(ctx: LayerContext, tile: LayerTile, m: Memory, target: TileIndex): void {
  const t = ctx.readers.map.unpack(target);
  const fx = Math.sign(t.x - tile.x);
  const fy = Math.sign(t.y - tile.y);
  if (fx === 0 && fy === 0) return;
  m.fx = fx;
  m.fy = fy;
}

/**
 * The chips and dust a stroke knocks loose (23 › Creatures): from the step the tool lands on, at its
 * head (a pick's, an axe's, a chisel's edge), in the colour of the material struck, flying back
 * toward the worker.
 */
function drawChips(ctx: LayerContext, tile: LayerTile, c: SceneCreature, work: SceneWork, x: number, y: number, facing: number, clip: Bounds | undefined): void {
  const beat = BEATS[VERB_ANIM[work.verb]] as readonly number[];
  const burst = beatStep(c, ctx.animMs, beat) - STRIKE_STEP;
  if (burst < 0 || burst >= CHIPS_FRAMES || !ctx.hasArt(CHIPS_KEY)) return;
  const toward = facing === 0 || facing === 1;
  const bite = work.verb === 'swing' ? workBite(toward ? 0 : 3) : chiselBite(toward ? 0 : 3);
  const dir = facing === 1 || facing === 2 ? -1 : 1;
  // Facing the camera, the face struck stands in front of the worker and hides the tool's head: the
  // chips start a little back from it and above, where they show.
  const pull = toward ? CHIPS_PULL : 0;
  const tint = ctx.materialColor(ctx.readers.map.materialAt(work.target));
  const px = x + dir * (bite.x - pull);
  const py = y + bite.y - pull;
  if (clip !== undefined && py >= clip.y1) return;
  ctx.sprite(tile, CHIPS_KEY, px, py, { anim: 'burst', tMs: burst * ISO_FRAME_MS, facing, tint });
}

/** Whether a work's blow knocks chips or dust loose: a swing, and a chisel's tap. */
function chipsFly(work: SceneWork): boolean {
  return work.verb === 'swing' || (work.verb === 'tap' && work.tool === 'chisel');
}

/** The need poses a dwarf twirls in (23 › Creatures › The twirl): at rest by the fire, in shelter, in a talk; not with a mug or bread in its hand. */
const TWIRL_POSES: ReadonlySet<SceneNeedPose> = new Set<SceneNeedPose>(['warm', 'huddle', 'chat']);

/**
 * 23 › Creatures › The twirl: the tick within game hour `hour` at which dwarf `id` twirls, or null when
 * it does not twirl that hour: a hash of the id and the hour against `permille`, so a replay twirls
 * the same dwarves at the same moments, and nothing in the world is drawn on.
 */
export function twirlTick(id: EntityId, hour: number, permille: number): number | null {
  let h = Math.imul(id ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(hour + 0x7f4a7c15, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  h ^= h >>> 13;
  const roll = (h >>> 0) % 1000;
  return roll < permille ? hour * TICKS_PER_HOUR + ((h >>> 10) % TICKS_PER_HOUR) : null;
}

/** The facing a twirl shows at `step` of its `ISO_TWIRL_STEPS` (null once it is over): a quarter turn a step from `from`, `dir` 1 or 3. */
export function twirlStep(from: number, dir: number, step: number): number | null {
  if (step < 0 || step >= ISO_TWIRL_STEPS) return null;
  return (from + dir * (step + 1)) % 4;
}

/**
 * 23 › Creatures › The twirl: the facing a fortress dwarf is drawn in. A dwarf `resting` (awake,
 * standing still, idle or in the `warm`, `huddle` or `chat` pose, not at work, seated or bending)
 * within `ISO_TWIRL_WINDOW_TICKS` of its hour's twirl tick ({@link twirlTick}: `ISO_TWIRL_PERMILLE`,
 * `ISO_TWIRL_HAPPY_PERMILLE` for one content or better or one talking) turns through the four facings
 * twice on the frame clock and stands as it was. Once an hour at most, never in the hour it is first
 * seen (so a save loaded or a dwarf come into view does not set a crowd spinning), never with Reduced
 * motion.
 */
function twirlFacing(ctx: LayerContext, m: Memory, id: EntityId, resting: boolean, talking: boolean, facing: number): number {
  if (ctx.reducedMotion) return facing;
  const tick = ctx.readers.calendar.tick;
  const hour = Math.floor(tick / TICKS_PER_HOUR);
  if (resting && hour !== m.twirlHour) {
    const morale = ctx.readers.has('15') ? ctx.readers.of<{ tier(id: EntityId): number }>('15') : null;
    const glad = talking || (morale !== null && morale.tier(id) >= TWIRL_GLAD_TIER);
    const at = twirlTick(id, hour, glad ? ISO_TWIRL_HAPPY_PERMILLE : ISO_TWIRL_PERMILLE);
    if (at !== null && tick >= at && tick - at < ISO_TWIRL_WINDOW_TICKS) {
      m.twirlHour = hour;
      m.twirlAt = ctx.animMs;
      m.twirlDir = (at & 1) === 0 ? 1 : 3;
    }
  }
  if (m.twirlAt === NEVER) return facing;
  const turned = resting ? twirlStep(facing, m.twirlDir, Math.floor((ctx.animMs - m.twirlAt) / ISO_FRAME_MS)) : null;
  if (turned === null) m.twirlAt = NEVER;
  return turned ?? facing;
}

/** 15's mood tier `content`: a dwarf at it or `ecstatic` twirls at `ISO_TWIRL_HAPPY_PERMILLE`. */
const TWIRL_GLAD_TIER = 3;

/** The work tools that are no item (`art/gear-layers.ts`'s `tool:` layers). */
const WORK_TOOL_LAYERS: ReadonlySet<string> = new Set(['hammer', 'chisel', 'rod']);

/** How far back toward the worker and up the chips start when the face stands in front of it, px. */
const CHIPS_PULL = 3;

/** What one creature was drawn as: its body's frames for picking, and the anchor's y it was drawn at (a swimmer floats). */
interface Drawn {
  readonly body: FrameRef[];
  readonly y: number;
}

/**
 * Draw one creature at world px `(x, y)` (its anchor, on its tile's floor), with its ring and marks.
 * Standing in a liquid it wades, cut at the surface with a ripple round it; in deep water it swims,
 * its head and shoulders over the surface.
 */
function drawOne(ctx: LayerContext, st: LayerState, tile: LayerTile, c: SceneCreature, m: Memory, x: number, floorY: number, small: boolean, sleepers = false): Drawn {
  const awake = c.rank === CreatureRank.Dwarf && !c.unconscious && !c.asleep;
  const work = awake ? ctx.scene.work(c.entity) : null;
  const seat = awake && work === null ? ctx.scene.seat(c.entity) : null;
  // The need poses are an adult's (a child's pictures have none): a child at its needs stands idle.
  const asked = awake && work === null && seat === null ? ctx.scene.need(c.entity) : null;
  const need = asked !== null && bends(ctx, c) ? asked : null;
  const look = MOCK.creatures.get(c.entity);
  if (look?.hidden === true) return { body: [], y: floorY };
  const { anim: anim0, tMs, bend } = animationOf(c, m, ctx.animMs, ctx.reducedMotion, sliding(ctx, m), busyOf(work, seat, need) ?? mealOf(ctx, c));
  const anim = look?.anim ?? anim0;
  const atWork = bend !== true && work !== null && anim === VERB_ANIM[work.verb];
  const seated = bend !== true && seat !== null && anim === 'sit';
  const needy = bend !== true && need !== null && anim === need.pose;
  // A worker faces the face, the tree, the wall or the workshop it works (and goes on facing it); a
  // sitter its table, or with none the fire beside it; a dwarf at its needs the fire, the one it
  // talks to or the water it drinks.
  if (atWork) faceTile(ctx, tile, m, work.target);
  else if (seated && seat.table !== null) faceTile(ctx, tile, m, seat.table);
  else if (seated && seat.fire !== null) faceTile(ctx, tile, m, seat.fire);
  else if (needy && need.face !== null) faceTile(ctx, tile, m, need.face);
  else if (needy && need.glance !== undefined) [m.fx, m.fy] = need.glance;
  // A member of a caravan waiting at its depot faces the depot while it stands there.
  const stall = anim === 'idle' || anim === 'asleep' ? towardStall(ctx, st, tile, c.entity) : null;
  // T-1186: a huddler by the fire glances toward the danger on its shiver (the huddle's second frame).
  const glance = needy && need.glance !== undefined && Math.floor(tMs / ISO_FRAME_MS) === 1 ? need.glance : null;
  const facing0 = glance !== null ? facingOf(glance[0], glance[1], ctx.turn) : stall === null ? facingOf(m.fx, m.fy, ctx.turn) : facingOf(stall[0], stall[1], ctx.turn);
  // The twirl (owner, T-1343): a dwarf at rest now and then turns round on the spot, twice.
  const resting = awake && bend !== true && !atWork && !seated && !sliding(ctx, m) && (anim === 'idle' || (needy && TWIRL_POSES.has(need.pose)));
  const facing = look?.facing ?? twirlFacing(ctx, m, c.entity, resting, needy && need.pose === 'chat', facing0);
  // The weapon hand: the swung tool at a swing, empty at any other work, in the seat and at its needs.
  const hold = atWork ? (work.verb === 'swing' ? (work.item !== 0 ? work.item : null) : 0) : seated || needy ? 0 : null;
  const layers = look?.key !== undefined ? [{ key: look.key, tint: look.tint ?? null, body: true } as Layer] : pictureOf(ctx, st, c, anim, hold);
  // In a liquid: cut at its surface, or floating with its head and shoulders over it.
  // A lingerer has no body: the water neither floats nor cuts it, and it casts no shadow.
  const ghost = c.rank === CreatureRank.Lingerer;
  const wade = ghost || anim === 'lying' || anim === 'asleep' ? null : wadeOf(ctx, st, tile, c, layers, anim, tMs, facing, floorY);
  const y = floorY + (wade?.dy ?? 0);
  const clip = wade?.clip;
  const ringY = wade === null ? y : wade.clip.y1;
  // The wounded limp: a pixel down on every other walking frame.
  const limp = c.state === 'wounded' && anim === 'walk' && Math.floor(tMs / ISO_FRAME_MS) % 2 === 1 ? 1 : 0;
  // T-1182: its ground shadow, at its own anchor, at less than whole (so not drawn as one picture with its layers); not lying, asleep or in a liquid.
  if (look?.shadow !== false && wade === null && !ghost && anim !== 'lying' && anim !== 'asleep' && !lookSwitch.off) ctx.push({ kind: 'sprite', frame: frameOf(ctx, ctx.atlas.resolve(SHADOW_KEY), small ? 'small' : 'idle', 0, 0), x, y: y + limp, tint: null, alpha: SHADOW_OP_ALPHA });
  const ring = look?.ring !== undefined ? look.ring : ringColor(ctx, c);
  if (ring !== null) {
    const color = tile.steps > 0 ? ctx.palette.dim(ring, tile.steps) : ring;
    // A great beast is larger than its tile, and so is its ring.
    const [w, h] = c.great === true ? ISO_GREAT_RING : small ? [16, 9] : [22, 12];
    ctx.push({ kind: 'diamond', x, y: ringY, w, h, color, alpha: 0.35, fill: true });
    ctx.push({ kind: 'diamond', x, y: ringY, w, h, color, alpha: 1, fill: false });
  }
  drawRaiderRing(ctx, tile, c, x, ringY, small);
  const body: FrameRef[] = [];
  // What it carries: in front of it facing the camera, behind it facing away; not while it lies, works
  // or sits. Bending to take it up, it is at the hands on the floor; bending after it set it down, gone.
  const carried = anim === 'lying' || anim === 'asleep' || atWork || seated || needy || (bend === true && !m.bendUp) ? null : carriedPicture(ctx, st, c);
  const behind = facing === 2 || facing === 3;
  const pack = carried?.place === 'back';
  const lead = carried === null || layers[0] === undefined ? null : frameOf(ctx, ctx.atlas.resolve(layers[0].key), anim, tMs, facing);
  const low = bend === true;
  // An artifact on anyone but a foe has the gold rim where it shows: a piece of the kit, or the thing in its arms.
  const mine = c.art !== undefined && !c.hostile ? c.art : null;
  const goldLoad = mine !== null && mine === c.carrying;
  const goldLayer = mine === null || goldLoad ? undefined : artLayer(ctx, layers, mine);
  if (carried !== null && lead !== null && (behind || pack)) drawCarried(ctx, tile, carried, lead, x, y + limp, facing, true, low, clip, goldLoad);
  for (const layer of layers) {
    const frame = blit(ctx, tile, layer.key, x, y + limp, anim, tMs, facing, layer.tint, ghost ? LINGERER_ALPHA : 1, clip, layer === goldLayer);
    if (layer.body) body.push(frame);
  }
  // The work's own tool (a hammer, a mallet and chisel, a rod), over the held gear.
  if (atWork && work.tool !== null && WORK_TOOL_LAYERS.has(work.tool) && ctx.hasArt(toolKey(work.tool))) blit(ctx, tile, toolKey(work.tool), x, y + limp, anim, tMs, facing, null, 1, clip);
  // A meal's mug or bread in the hand, standing or seated, over the beard.
  const meal = needy ? (NEED_PROPS[need.pose] ?? null) : seated && seat.eating && bends(ctx, c) ? (seat.drink ? 'mug' : 'bread') : null;
  if (meal !== null && ctx.hasArt(toolKey(meal))) blit(ctx, tile, toolKey(meal), x, y + limp, anim, tMs, facing, null, 1, clip);
  if (carried !== null && lead !== null && (!behind || pack)) drawCarried(ctx, tile, carried, lead, x, y + limp, facing, false, low, clip, goldLoad);
  const top = body[0];
  if (top !== undefined) {
    // A hit the ward stopped is its glance (the effects layer's), not the red of an attack.
    const glanced = c.ward && ctx.animMs - m.glanceAt < GLANCE_HIDES_FLASH_MS;
    if (c.flash && !glanced) for (const f of body) wash(ctx, f, x, y + limp, ctx.palette.color('red'), 0.55, clip);
    else if (c.ward) {
      const shimmer = ctx.reducedMotion ? 0.3 : 0.2 + 0.15 * (Math.floor(ctx.animMs / ISO_FRAME_MS) % 2);
      for (const f of body) wash(ctx, f, x, y + limp, ctx.palette.color('ward_cyan'), shimmer, clip);
    }
  }
  if (atWork && chipsFly(work) && !ctx.reducedMotion) drawChips(ctx, tile, c, work, x, y, facing, clip);
  if (wade !== null) ripple(ctx, tile, x, wade.clip.y1, small, wade.ripple);
  wardShell(ctx, tile, c, m, x, y + limp);
  if (c.art !== undefined && goldLayer === undefined && !(goldLoad && carried !== null)) artifactMark(ctx, tile, c.art, layers, body, x, y + limp, anim, tMs, facing, clip);
  st.crownTop = Infinity;
  const sulking = anim !== 'asleep' && anim !== 'lying' && c.rank === CreatureRank.Dwarf && sulkOf(ctx.readers, ctx.registry, c.entity) !== null;
  // T-1221: on a tile of sleepers the tile's one mark (`sleepersMark`) stands for every `z`.
  if (anim === 'asleep') {
    if (!sleepers) sleepMark(ctx, x, y, ctx.palette.color('dwarf_asleep'));
  } else if (sulking) sulkMark(ctx, tile, body, x, y + limp);
  // The Thane wears its crown, standing (the sulk's cloud, the sleeper's `z` and a fallen body go without).
  else if (anim !== 'lying' && crowned(ctx, c)) st.crownTop = crownMark(ctx, tile, body, x, y + limp);
  // An idea that waits for an answer, over the crown of a Thane; a sulker's cloud wins.
  const asks = c.idea === 'asks' && !sulking && anim !== 'asleep' && anim !== 'lying';
  if (asks) ideaMark(ctx, tile, body, x, y + limp, st.crownTop);
  if (c.idea === 'makes' && atWork) inspiredWorkMark(ctx, tile, x, y, facing);
  // A talker's puff over its head on the beat its hand is up (held there with Reduced motion); a sulker's cloud and an idea win.
  if (!asks && needy && need.pose === 'chat' && !sulking && Math.floor(tMs / ISO_FRAME_MS) % 2 === 0) talkMark(ctx, tile, body, x, y + limp);
  const focused = ctx.focus === c.entity;
  const outline = look !== undefined ? (look.ring ?? null) : silhouetteColor(ctx, c) ?? (focused ? (ring ?? ctx.palette.color('world_cursor')) : c.rank === CreatureRank.Tame ? ctx.palette.color('text_dim') : null);
  // T-1200: a sleeper is not drawn through what hides it (but the one Look shows): its whole `z` is, over it.
  if (outline !== null && body.length > 0 && (anim !== 'asleep' || focused)) ctx.silhouette?.(body, x, y + limp, tile.steps > 0 ? ctx.palette.dim(outline, tile.steps) : outline, focused);
  if (outline !== null && anim === 'asleep' && !sleepers) {
    const [zx, zy] = sleepAt(ctx, x, y);
    ctx.silhouette?.(sleepZ(ctx), zx, zy, ctx.palette.color('dwarf_asleep'), true);
  }
  return { body, y };
}

/** The `z`'s frame as a creature's frames to silhouette, one list per atlas (a silhouette is kept by its frames' list). */
const sleepZs = new WeakMap<SpriteAtlas, readonly FrameRef[]>();

function sleepZ(ctx: LayerContext): readonly FrameRef[] {
  let z = sleepZs.get(ctx.atlas);
  if (z === undefined) {
    z = [frameOf(ctx, ctx.atlas.resolve(SLEEP_Z_KEY), 'idle', 0, 0)];
    sleepZs.set(ctx.atlas, z);
  }
  return z;
}

/** A creature in a liquid: how far its picture is drawn down (up, floating) and the surface it is cut at. */
interface Wade {
  readonly dy: number;
  readonly clip: Bounds;
  /** The ripple's colour: the palest of the liquid's ramp. */
  readonly ripple: string;
}

/** Everywhere above a line, world px: a cut at a surface. */
const FAR = 1 << 24;

/**
 * 23 › Creatures: a creature that walks (its movement class `walker`, `small` or `large`), standing
 * on a tile of water or magma, wades: its picture is cut at the surface, `fluidHeightPx(level)` over
 * its floor. In deep water (from `FLUID_DEEP_LEVEL`) it swims: drawn up or down so that
 * `ISO_SWIM_SHOWN_PX` of it, from the top of its head, stands over the surface. Null on a dry tile,
 * on ice, and for a creature that swims or flies as it is drawn.
 */
function wadeOf(ctx: LayerContext, st: LayerState, tile: LayerTile, c: SceneCreature, layers: readonly Layer[], anim: string, tMs: number, facing: number, floorY: number): Wade | null {
  const f = ctx.scene.fluid(tile.i);
  if (f === null || f.kind === null || f.frozen || f.level <= 0 || !wades(ctx.registry, st, c.species)) return null;
  const surface = floorY - fluidHeightPx(f.level);
  let dy = 0;
  if (f.level >= FLUID_DEEP_LEVEL && layers[0] !== undefined) {
    const lead = frameOf(ctx, ctx.atlas.resolve(layers[0].key), anim, tMs, facing);
    const headTop = floorY - lead.anchor.y + opaqueTop(ctx.atlas, lead);
    dy = surface - (headTop + ISO_SWIM_SHOWN_PX);
  }
  return { dy, clip: { x0: -FAR, y0: -FAR, x1: FAR, y1: surface }, ripple: f.kind === 'magma' ? 'magma_1' : 'water_1' };
}

/** The movement classes that wade: the walkers, not the swimmers. */
const WADERS: ReadonlySet<string> = new Set(['walker', 'small', 'large']);

/** Whether a species wades, by its row's movement class; kept per layer state. */
function wades(registry: Registry, st: LayerState, species: number): boolean {
  let w = st.wades.get(species);
  if (w === undefined) {
    w = WADERS.has(registry.table<{ id: string; movementClass?: string }>('creatures').byIndex(species)?.movementClass ?? '');
    st.wades.set(species, w);
  }
  return w;
}

/**
 * The ripple round a creature in a liquid (23 › Creatures): a ring on the surface in `water_1` (`magma_1` on magma),
 * swelling a little and back on the frame clock (held small with Reduced motion), lit as its tile.
 */
function ripple(ctx: LayerContext, tile: LayerTile, x: number, y: number, small: boolean, name: string): void {
  const wide = !ctx.reducedMotion && Math.floor(ctx.animMs / (2 * ISO_FRAME_MS)) % 2 === 1 ? 2 : 0;
  const base = ctx.palette.color(name);
  const color = tile.steps > 0 ? ctx.palette.dim(base, tile.steps) : base;
  const w = (small ? 12 : 16) + 2 * wide;
  const h = (small ? 6 : 8) + wide;
  ctx.push({ kind: 'diamond', x, y, w, h, color, alpha: ISO_RIPPLE_ALPHA, fill: false });
}

/**
 * The ward's shell (23 › Creatures): over a creature under a ward, the dome its cast closed, faint,
 * its opacity stepping between the two of `ISO_WARD_SHELL_ALPHA` with the shimmer, held at the first
 * with Reduced motion; light, so not dimmed by the night. A creature seen becoming warded gets it
 * once the ward's impact has closed (its cast and impact frames less the last, the impact's own
 * faint shell); one first seen already warded has it at once.
 */
function wardShell(ctx: LayerContext, tile: LayerTile, c: SceneCreature, m: Memory, x: number, y: number): void {
  if (c.ward && m.warded === false) m.wardAt = ctx.animMs;
  m.warded = c.ward;
  if (!c.ward || !ctx.hasArt(WARD_SHELL_KEY)) return;
  if (!ctx.reducedMotion && ctx.animMs - m.wardAt < wardClosingMs(ctx)) return;
  const alpha = ISO_WARD_SHELL_ALPHA[ctx.reducedMotion ? 0 : Math.floor(ctx.animMs / ISO_FRAME_MS) % 2] as number;
  ctx.sprite(tile, WARD_SHELL_KEY, x, y, { anim: 'shell', alpha, steps: 0 });
}

/** How long after a ward's glance the attack flash is not drawn on its creature: the flash's second (two 500 ms phases). */
const GLANCE_HIDES_FLASH_MS = 2 * FLUID_ANIM_MS;

/**
 * The effects layer's word that a creature's ward stopped a hit at `animMs` (its glance plays): the
 * attack flash is not drawn on it for {@link GLANCE_HIDES_FLASH_MS}. A creature this layer has not
 * drawn is not remembered.
 */
export function noteWardGlance(scene: SceneLayers, id: EntityId, animMs: number): void {
  const m = states.get(scene)?.memory.get(id);
  if (m !== undefined) m.glanceAt = animMs;
}

/** How long the ward's cast and impact play before the impact's last frame: the shell takes over there. */
function wardClosingMs(ctx: LayerContext): number {
  const frames = ctx.atlas.resolve(spellKey('ward')).def?.frames;
  return ((frames?.['cast'] ?? 0) + (frames?.['impact'] ?? 1) - 1) * ISO_FRAME_MS;
}

/**
 * The colour a creature's silhouette is drawn in over the pictures that hide it (23 › Draw order),
 * or null for none: a fortress dwarf's state colour (`dwarf_normal` too), a hostile's `hostile`.
 * The creature Look shows has one whatever it is: its ring's colour, else `world_cursor`; any other
 * tame animal a dim `text_dim` (so a heap of pets behind a wall shows under its crowd's count).
 */
function silhouetteColor(ctx: LayerContext, c: SceneCreature): Rgb | null {
  if (c.state !== null) return ctx.palette.color(`dwarf_${c.state}`);
  return c.hostile ? ctx.palette.color('hostile') : null;
}

/** The glow of a worn light on this tile: `glow_core` under the wearer, `glow_halo` around it (23 step 6). */
function drawGlow(ctx: LayerContext, tile: LayerTile): void {
  const g = ctx.scene.glow(tile.i);
  if (g <= 0) return;
  const color = ctx.palette.color(g >= 2 ? 'glow_core' : 'glow_halo');
  ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: ISO_TILE_W, h: ISO_TILE_H, color, alpha: 0.3, fill: true });
}

/**
 * The creatures shown on a tile, in rank order, at most {@link CREATURES_PER_TILE}: the first ones
 * stay, the rest take the last place in turn on the 1000 ms clock (the scene's `cycle`).
 */
export function shownCreatures(scene: SceneLayers, here: readonly SceneCreature[]): readonly SceneCreature[] {
  const all = afoot(here);
  const most = slotsOf(scene).length - 1;
  if (all.length <= most) return all;
  const fixed = all.slice(0, most - 1);
  const rest = all.slice(most - 1);
  return [...fixed, rest[scene.cycle(rest.length)] as SceneCreature];
}

/** The creatures of a tile but for a fallen dwarf in its carrier's arms, which is drawn there ({@link drawCarried}). */
function afoot(here: readonly SceneCreature[]): readonly SceneCreature[] {
  return here.some((c) => c.held === true) ? here.filter((c) => c.held !== true) : here;
}

/** The creatures drawn on a tile: the scene's, but for those drawn over it on their way down, and those coming down to a tile under it. */
function tileCreatures(ctx: LayerContext, st: LayerState, tile: LayerTile): readonly SceneCreature[] {
  const own = afoot(ctx.scene.creatures(tile.i));
  const guests = st.guests.get(tile.i);
  if (st.away.size === 0) return own;
  const out = own.filter((c) => !st.away.has(c.entity));
  if (guests !== undefined) {
    for (const id of guests) {
      const c = ctx.scene.creatures(st.away.get(id) as TileIndex).find((x) => x.entity === id);
      if (c !== undefined) out.push(c);
    }
  }
  return out;
}

export function drawCreatures(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'moving') return;
  const st = stateOf(ctx.scene);
  enterFrame(st, ctx, tile);
  drawGlow(ctx, tile);
  if (MOCK.tile !== null) MOCK.tile(ctx as never, tile as never, true);
  const everyone = tileCreatures(ctx, st, tile);
  if (everyone.length === 0) { if (MOCK.tile !== null) MOCK.tile(ctx as never, tile as never, false); return; }
  const combat = combatOf(ctx);
  // Every creature of the tile is remembered, drawn or not, so one cycled out keeps its facing.
  const memory = new Map(everyone.map((c) => [c.entity, remember(st, ctx, st.away.get(c.entity) ?? tile.i, c, combat)]));
  const order = st.order as DrawOrder;
  const base = order.thing(tile.u, tile.v, tile.z, TileLayer.Creature);
  /** One creature drawn off the tile's middle, and its box; answers the row its picture's top is at. */
  const place = (c: SceneCreature, ox: number, oy: number, small: boolean, sleepers: boolean, key: number): number => {
    const m = memory.get(c.entity) as Memory;
    const slide = slideOffset(ctx, tile, c, m);
    const x = Math.round(tile.sx + ox + slide.dx);
    const y = Math.round(tile.sy + oy + slide.dy);
    const drawn = drawOne(ctx, st, tile, c, m, x, y, small, sleepers);
    const frames = drawn.body;
    const first = frames[0];
    if (first === undefined) return Infinity;
    const atlas = ctx.atlas;
    st.boxes.push({
      x: x - first.anchor.x,
      y: drawn.y - first.anchor.y,
      w: first.w,
      h: first.h,
      key,
      target: c.entity,
      opaqueAt: (dx, dy) => frames.some((f) => pixelsOf(atlas, f).alphaAt(dx - first.anchor.x + f.anchor.x, dy - first.anchor.y + f.anchor.y) > 0),
    });
    return Math.min(st.crownTop, ...frames.map((f) => drawn.y - f.anchor.y + opaqueTop(atlas, f)));
  };
  // Vermin among goods, or beside a creature that is none, keep off the middle and behind it, and take none of its room.
  const vermin = everyone.filter((c) => c.rank === CreatureRank.Vermin);
  const aside = vermin.length > 0 && (vermin.length < everyone.length || vermin[0]?.amongGoods !== undefined) ? vermin.slice(0, ISO_VERMIN_AT.length) : [];
  const taken = new Set<number>();
  aside.forEach((c, k) => {
    let at = c.entity % ISO_VERMIN_AT.length;
    while (taken.has(at)) at = (at + 1) % ISO_VERMIN_AT.length;
    taken.add(at);
    const [ox, oy] = ISO_VERMIN_AT[at] as readonly [number, number];
    place(c, ox, oy, true, false, base + (k + 1) / ((ISO_VERMIN_AT.length + 1) * (CREATURES_PER_TILE + 1)));
  });
  const all = aside.length > 0 ? everyone.filter((c) => c.rank !== CreatureRank.Vermin) : everyone;
  if (all.length === 0) return;
  const shown = shownCreatures(ctx.scene, all);
  const most = slotsOf(ctx.scene).length - 1;
  const slots = slotsOf(ctx.scene)[shown.length] as readonly (readonly [number, number])[];
  // T-1221: a tile of sleepers (two or more, every one asleep) shows one mark for them all, `z×N`.
  const sleepers = all.length > 1 && all.every((c) => c.asleep);
  let top = Infinity;
  // Back to front: the last of the rank first, the first in front.
  for (let k = shown.length - 1; k >= 0; k -= 1) {
    const [ox, oy] = slots[k] as readonly [number, number];
    top = Math.min(top, place(shown[k] as SceneCreature, ox, oy, shown.length > 1, sleepers, base + (shown.length - k) / (most + 1)));
  }
  if (MOCK.tile !== null) MOCK.tile(ctx as never, tile as never, false);
  if (top === Infinity) return;
  if (sleepers) sleepersMark(ctx, tile, all.length, top);
  else if (all.length > most) drawCount(ctx, tile, all.length, top);
}

/**
 * T-1221: the one mark over a tile of sleepers (23 › Creatures): a `z` and the count beside it,
 * `z×5`, in `dwarf_asleep`, centred on the tile, the numerals where a crowd's count stands (their
 * bottom a pixel over the highest head drawn there) and the `z` level with them, neither darkened by
 * the night. It stands for the sleepers' own `z`s, which they do not draw.
 */
function sleepersMark(ctx: LayerContext, tile: LayerTile, n: number, top: number): void {
  const color = ctx.palette.color('dwarf_asleep');
  const keys = [TIMES_KEY, ...[...String(n)].map((d) => digitKey(Number(d)))];
  const step = DIGIT_W - 1;
  // The `z`, a column of the times sign's outline, then the numerals: their first anchor 7 px in from the `z`'s left.
  const first = SLEEP_Z_SIZE + 2;
  const w = first + (keys.length - 1) * step + 2;
  const x0 = Math.round(tile.sx - w / 2);
  const y = top - 1 - (DIGIT_H - Math.floor(DIGIT_H / 2));
  // The numerals' own pixels start a row under their frame's outline.
  drawZ(ctx, x0, y - Math.floor(DIGIT_H / 2) + 1, color);
  // Not darkened by the night, as the `z` (a line) is not: the mark is read at night above all.
  keys.forEach((key, k) => ctx.sprite(tile, key, x0 + first + k * step, y, { tint: color, steps: 0 }));
}

/**
 * The count over a crowd of more than {@link CREATURES_PER_TILE} (23 › Creatures): a times sign and
 * the number of creatures on the tile in numerals, centred over the tile, its bottom a pixel over the highest
 * head drawn there.
 */
function drawCount(ctx: LayerContext, tile: LayerTile, n: number, top: number): void {
  const keys = [TIMES_KEY, ...[...String(n)].map((d) => digitKey(Number(d)))];
  const y = top - 1 - (DIGIT_H - Math.floor(DIGIT_H / 2));
  const step = DIGIT_W - 1;
  const x0 = Math.round(tile.sx - ((keys.length - 1) * step) / 2);
  const tint = ctx.palette.color('white');
  keys.forEach((key, k) => ctx.sprite(tile, key, x0 + k * step, y, { tint }));
}

/** The first row of a frame with an opaque pixel (its height when it has none), by atlas and frame id. */
const topCache = new WeakMap<SpriteAtlas, Map<number, number>>();

function opaqueTop(atlas: SpriteAtlas, frame: FrameRef): number {
  let cache = topCache.get(atlas);
  if (cache === undefined) {
    cache = new Map();
    topCache.set(atlas, cache);
  }
  let t = cache.get(frame.id);
  if (t === undefined) {
    const px = pixelsOf(atlas, frame);
    t = frame.h;
    for (let j = 0; j < frame.h && t === frame.h; j += 1) for (let i = 0; i < frame.w; i += 1) if (px.alphaAt(i, j) > 0) { t = j; break; }
    cache.set(frame.id, t);
  }
  return t;
}

/** The sprite boxes of the creatures in the frame last drawn by the renderer of `scene`, in world px at zoom 1. */
export function creatureBoxes(scene: SceneLayers): readonly SpriteBox<EntityId>[] {
  return states.get(scene)?.boxes ?? [];
}

/**
 * The creature whose picture is under world px `(wx, wy)` in the frame last drawn, the topmost
 * first, or null (23 › Picking): what the iso `MapView`'s `creatureAt` answers, after turning a
 * screen px into world px through its camera.
 */
export function creatureAtWorld(scene: SceneLayers, wx: number, wy: number): EntityId | null {
  return pickSprite(wx, wy, creatureBoxes(scene));
}
