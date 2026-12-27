/**
 * The effects layer of the graphical map (23 § Graphical mode › Projectiles and effects), in the
 * moving pass: missiles and flying spells along their flight, spells' casts and impacts, melee
 * blows' swing arcs, hit flashes, blood sprays and the stains they leave, blasts, the splinters
 * and heap of a piece of furniture smashed in a sulk (`wrecks.ts`), and a siege's scaling ladders
 * (`ladders.ts`).
 *
 * - **Readers first.** What the readers show, this layer reads, as the creatures layer does: a
 *   projectile is an entity with `Projectile`; a blow is a new 16 `lastEngagementTick`; a hit is a
 *   new wound (a bleeding one sprays and stains); a cast is a blow by a creature holding a channel
 *   (25's `spellOf` of its weapon).
 * - **Events for the rest** (`layer-events.ts`): what leaves nothing in the readers to find. Every
 *   blast is 03's `Blasted` at its tile (a burst rune's, `cause: 'rune'`, in its own colours); a
 *   support spell's impact lands where 25 says it does, Daze, Dread and Mend at their `SpellCast`'s
 *   `tile` (the target's, the patient's) and Ward on each creature of its `Warded`s. A hit that a
 *   ward stopped is a `DamageDealt` of amount 0 on a warded creature: its shell glances (flares
 *   where it was struck, toward the striker) in place of the hurt, and a spell that flew at it
 *   plays no impact.
 * - **Presentation memory** (23 § State), per renderer: each creature's last blow, wound and
 *   bleeding-wound counts, each projectile's last place on its path and when it moved, the casts,
 *   blows and hits playing, Firebloom's orb on its way, the events heard since the last frame, and
 *   the blood stains by tile. A stain goes when its tile changes (its kind, its material, or a fluid
 *   over it) or after `ISO_STAIN_DAYS`.
 * - **Two calls a tile.** The stains are drawn by {@link drawStains} at the ground's place in the
 *   moving pass (after the overlays, before the items), so a creature standing on a stain stands on
 *   it and the items lying there lie on it; everything else by {@link drawEffects}, after the
 *   creatures. The renderer calls {@link drawEffects} on a block too (a blast at a wall that stands),
 *   and a one-shot there plays on the block's top.
 * - **Clocks.** Effects play on the presentation clock, a frame every `ISO_FRAME_MS`; a missile
 *   slides between the places the simulation gives it over one tick. With Reduced motion the clock
 *   is the simulation's (its tick in ms at normal speed), every effect shows its first frame for as
 *   long as it would play, and nothing slides.
 */

import { C, type Body, type Projectile } from '@core/components';
import { effectValue } from '@core/effects';
import { SIM_TICKS_PER_SECOND, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import { TileKind } from '@core/map3d';
import { PROJECTILE_SPEED } from '@systems/combat/constants';
import type { SpellView } from '@systems/magic';
import type { VaultSeen } from '@systems/terrain/reader';
import { FIREBLOOM_DELAY_TICKS } from '@systems/magic/constants';
import { ISO_FRAME_MS, ISO_LEVEL_PX, ISO_OBJECT_PX, ISO_STAIN_DAYS } from '../../constants';
import type { Rgb } from '../../palette';
import type { SceneLayers } from '../../scene/scene';
import { ammoKey, bloodStainKey, flightFrame, GLANCE_FRAMES, spellKey, swingKey, WARD_GLANCE_KEY } from '../../sprites/art/effects';
import { INSPIRED_WORK_KEY } from '../../sprites/art/artifact';
import type { SpriteKey } from '../../sprites/keys';
import { CUT_BLOCK } from '../cut';
import { registerEventRule } from '../layer-events';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';
import { facingOf, noteWardGlance, shownCreatures, slotsOf } from './creatures';
import { drawSplinters, drawWreck, wreckTiles } from './wrecks';
import { drawLadder, ladderTiles } from './ladders';

/** A simulation tick at normal speed, ms: what a missile's slide from one place to the next takes. */
const TICK_MS = 1000 / SIM_TICKS_PER_SECOND;

/** A missile and a flying spell fly half a level up (of a standing thing's `ISO_OBJECT_PX`), whole pixels. */
export const FLIGHT_LIFT_PX = Math.round(ISO_OBJECT_PX / 2);

/** The trail's sparks: frame k is drawn this many tiles of the path behind the orb, times k + 1. */
const TRAIL_STEP_TILES = 0.5;

/** Frames of the one-shot animations (T-955's art). */
const CAST_FRAMES = 4;
const IMPACT_FRAMES = 6;
const SWING_FRAMES = 3;
const HIT_FRAMES = 3;
const SPRAY_FRAMES = 4;
const BLAST_FRAMES = 6;

/** A point of a flight: a tile's middle, `(x + 0.5, y + 0.5)`, on its level. */
interface Point3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A one-shot animation at a tile: a cast, an impact, a swing, a hit, a spray, a blast. */
interface Shot {
  readonly key: SpriteKey;
  readonly anim: string;
  readonly frames: number;
  readonly tile: TileIndex;
  /** World px from the tile's top centre (a creature's place on a shared tile). */
  readonly ox: number;
  readonly oy: number;
  /** When it starts on the layer's clock, ms (a spell's impact waits for its cast). */
  readonly start: number;
  /** The world direction it faces (a swing toward what it strikes). */
  readonly fx: number;
  readonly fy: number;
  /** Light carries its own colour: not dimmed by night or fog. */
  readonly light: boolean;
}

/** A missile or a spell in flight, as last seen. */
interface Flight {
  readonly key: SpriteKey;
  /** `fly` and `trail` frames of a spell's art; a missile's `fly` is its direction. */
  readonly spell: boolean;
  readonly tint: Rgb | undefined;
  /** Its path: where it was shot from, then each tile of its line. */
  readonly points: readonly Point3[];
  /** Its place on the path (16's `progress`), the place before it, and when it moved there. */
  idx: number;
  prevIdx: number;
  movedAt: number;
  /** Where it lands if it hits: its target's entity (the impact goes to its tile when on the path). */
  readonly target: EntityId;
  readonly hits: boolean;
  seen: number;
}

/** Firebloom's orb on its way: 25 blooms its 3 × 3 `FIREBLOOM_DELAY_TICKS` after the cast. */
interface Orb {
  readonly key: SpriteKey;
  readonly points: readonly Point3[];
  readonly castTick: number;
  readonly to: TileIndex;
}

/** One creature's last blow, wounds and bleeding wounds. */
interface Fighter {
  engaged: number | undefined;
  wounds: number;
  bleeding: number;
  seen: number;
}

/** A stain and what its tile was when it was made. */
interface Stain {
  readonly key: SpriteKey;
  readonly kind: TileKind;
  readonly material: number;
  readonly until: number;
}

/** A flight drawn this frame at a tile. */
interface FlightDraw {
  readonly key: SpriteKey;
  readonly spell: boolean;
  readonly tint: Rgb | undefined;
  readonly x: number;
  readonly y: number;
  readonly frame: number;
  /** The trail's points, world px, frame k at index k. */
  readonly trail: readonly (readonly [number, number])[];
}

/** The layer's state for one renderer (one scene). */
interface LayerState {
  frame: number;
  animMs: number;
  lastZ: number;
  /** The tiles each of the layer's two calls has seen this frame: the floor's (stains) and the top's. */
  visited: Set<TileIndex>;
  visitedFloor: Set<TileIndex>;
  map: unknown;
  /** The layer's clock this frame, ms; the simulation's tick and when it was first seen. */
  now: number;
  tick: number;
  tickAt: number;
  readonly fighters: Map<EntityId, Fighter>;
  readonly flights: Map<EntityId, Flight>;
  orbs: Orb[];
  shots: Shot[];
  readonly stains: Map<TileIndex, Stain>;
  /** The events heard since the last frame, played at the next. */
  heard: GameEvent[];
  /** This frame's creatures whose ward stopped a hit, and who struck each (0 for none). */
  glanced: Map<EntityId, EntityId>;
  /** This frame's shots and flights by the tile they are drawn at. */
  shotsAt: Map<TileIndex, Shot[]>;
  flightsAt: Map<TileIndex, FlightDraw[]>;
}

const states = new WeakMap<SceneLayers, LayerState>();

function freshState(): LayerState {
  return {
    frame: 0,
    animMs: Number.NaN,
    lastZ: -1,
    visited: new Set(),
    visitedFloor: new Set(),
    map: null,
    now: 0,
    tick: Number.NaN,
    tickAt: 0,
    fighters: new Map(),
    flights: new Map(),
    orbs: [],
    shots: [],
    stains: new Map(),
    heard: [],
    glanced: new Map(),
    shotsAt: new Map(),
    flightsAt: new Map(),
  };
}

function stateOf(scene: SceneLayers): LayerState {
  let st = states.get(scene);
  if (st === undefined) {
    st = freshState();
    states.set(scene, st);
  }
  return st;
}

/** What this layer asks of 16, 25 and 03 (a reader without a method answers nothing). */
interface CombatLike {
  lastEngagementTick(id: EntityId): number | undefined;
  targetOf(id: EntityId): EntityId;
  weaponOf?(id: EntityId): EntityId;
}

interface MagicLike {
  spellOf?(itemId: EntityId): SpellView | undefined;
  summonsOf?(id: EntityId): EntityId[];
}

/** The readers this layer asks, each absent without its system. */
interface Readers {
  readonly combat: CombatLike | null;
  readonly magic: MagicLike | null;
}

function readersOf(ctx: LayerContext): Readers {
  const r = ctx.readers;
  return {
    combat: r.has('16') ? r.of<CombatLike>('16') : null,
    magic: r.has('25') ? r.of<MagicLike>('25') : null,
  };
}

/** The events this layer plays: every blast, where a support spell lands, and a hit that did nothing (a ward's glance). */
const HEARD: ReadonlySet<string> = new Set(['Blasted', 'SpellCast', 'Warded', 'DamageDealt', 'VaultOpened']);

registerEventRule((scene, events) => {
  let st: LayerState | undefined;
  for (const e of events) {
    if (!HEARD.has(e.type)) continue;
    if (e.type === 'DamageDealt' && Number(e['amount']) > 0) continue;
    st ??= stateOf(scene);
    st.heard.push(e);
  }
});

// ---------- the frame ----------

/**
 * The frame a call belongs to, as the creatures layer finds it: a new clock, a tile seen again by
 * the same call (the floor's or the top's) or a lower level starts a new frame, and the layer's
 * memory is brought up to it once.
 */
function enterFrame(st: LayerState, ctx: LayerContext, tile: LayerTile, floor: boolean): void {
  const seen = floor ? st.visitedFloor : st.visited;
  const fresh = st.animMs !== ctx.animMs || seen.has(tile.i) || tile.z < st.lastZ;
  if (fresh) startFrame(st, ctx);
  (floor ? st.visitedFloor : st.visited).add(tile.i);
  st.lastZ = tile.z;
}

function startFrame(st: LayerState, ctx: LayerContext): void {
  st.frame += 1;
  st.animMs = ctx.animMs;
  st.visited = new Set();
  st.visitedFloor = new Set();
  update(st, ctx);
  st.lastZ = -Infinity;
}

/**
 * Where this layer's two parts ({@link drawStains} and {@link drawEffects}) may draw in the frame
 * the renderer starts (`MovingTilesFn`): the tiles of the shots and flights playing and of the
 * stains kept. Called once a frame before the moving pass, so it brings the layer's memory up to
 * the frame too.
 */
export function effectTiles(ctx: LayerContext): ReadonlySet<TileIndex> {
  const st = stateOf(ctx.scene);
  startFrame(st, ctx);
  return new Set([...st.shotsAt.keys(), ...st.flightsAt.keys(), ...st.stains.keys(), ...wreckTiles(ctx), ...ladderTiles(ctx)]);
}

/** The layer's clock: the presentation clock, or with Reduced motion the simulation's. */
function clockOf(ctx: LayerContext): number {
  return ctx.reducedMotion ? ctx.readers.calendar.tick * TICK_MS : ctx.animMs;
}

function update(st: LayerState, ctx: LayerContext): void {
  const map = ctx.readers.map;
  if (st.map !== map) {
    const fresh = freshState();
    Object.assign(st, { ...fresh, frame: st.frame, animMs: st.animMs, visited: st.visited, visitedFloor: st.visitedFloor });
    st.map = map;
  }
  const now = clockOf(ctx);
  st.now = now;
  const tick = ctx.readers.calendar.tick;
  if (tick !== st.tick) {
    st.tick = tick;
    st.tickAt = now;
  }
  st.shots = st.shots.filter((s) => now - s.start < s.frames * ISO_FRAME_MS);
  st.glanced = glancesHeard(st, ctx);
  const readers = readersOf(ctx);
  updateFighters(st, ctx, readers);
  updateFlights(st, ctx);
  updateOrbs(st, ctx);
  playHeard(st, ctx);
  for (const [i, s] of st.stains) if (tick >= s.until) st.stains.delete(i);
  st.shotsAt = new Map();
  for (const s of st.shots) {
    const list = st.shotsAt.get(s.tile);
    if (list === undefined) st.shotsAt.set(s.tile, [s]);
    else list.push(s);
  }
}

// ---------- blows, casts and hits ----------

/** A stealthed hostile not yet spotted is not drawn, and neither is what it does. */
function hidden(ctx: LayerContext, id: EntityId): boolean {
  const h = ctx.readers.entities.get(id, C.Hostile);
  return h !== undefined && h.stealthed && !h.spotted;
}

function woundsOf(body: Body | undefined): { wounds: number; bleeding: number } {
  let wounds = 0;
  let bleeding = 0;
  if (body !== undefined) {
    for (const part of body.parts) {
      for (const w of part.wounds) {
        wounds += 1;
        if (w.bleed > 0) bleeding += 1;
      }
    }
  }
  return { wounds, bleeding };
}

/** A creature's place on its tile as the creatures layer draws it (23 › Creatures), world px from the top centre. */
function slotOf(ctx: LayerContext, tile: TileIndex, id: EntityId): readonly [number, number] {
  const shown = shownCreatures(ctx.scene, ctx.scene.creatures(tile));
  const k = shown.findIndex((c) => c.entity === id);
  const slots = slotsOf(ctx.scene)[shown.length];
  return k < 0 || slots === undefined ? [0, 0] : ((slots[k] as readonly [number, number] | undefined) ?? [0, 0]);
}

function shot(st: LayerState, key: SpriteKey, anim: string, frames: number, tile: TileIndex, options: { ox?: number; oy?: number; start?: number; fx?: number; fy?: number; light?: boolean } = {}): void {
  st.shots.push({ key, anim, frames, tile, ox: options.ox ?? 0, oy: options.oy ?? 0, start: options.start ?? st.now, fx: options.fx ?? 1, fy: options.fy ?? 0, light: options.light ?? false });
}

function updateFighters(st: LayerState, ctx: LayerContext, readers: Readers): void {
  const entities = ctx.readers.entities;
  const map = ctx.readers.map;
  for (const id of entities.with(C.Creature, C.Position)) {
    if (hidden(ctx, id)) continue;
    const pos = entities.get(id, C.Position);
    if (pos === undefined || !map.inBounds(pos.x, pos.y, pos.z)) continue;
    const engaged = readers.combat?.lastEngagementTick(id);
    const { wounds, bleeding } = woundsOf(entities.get(id, C.Body));
    const f = st.fighters.get(id);
    if (f === undefined) {
      st.fighters.set(id, { engaged, wounds, bleeding, seen: st.frame });
      continue;
    }
    const tile = map.index(pos.x, pos.y, pos.z);
    if (engaged !== undefined && engaged !== f.engaged) blow(st, ctx, readers, id, pos, tile, engaged);
    if (wounds > f.wounds) {
      const [ox, oy] = slotOf(ctx, tile, id);
      shot(st, 'fx:hit', 'flash', HIT_FRAMES, tile, { ox, oy, light: true });
      if (bleeding > f.bleeding) {
        shot(st, 'fx:blood/spray', 'spray', SPRAY_FRAMES, tile, { ox, oy });
        stain(st, ctx, tile);
      }
    }
    f.engaged = engaged;
    f.wounds = wounds;
    f.bleeding = bleeding;
    f.seen = st.frame;
  }
  for (const [id, f] of st.fighters) if (f.seen < st.frame) st.fighters.delete(id);
}

/** The weapon class a held item swings with (a channel, a staff or a wand, swings as a staff), or null for none. */
function weaponClass(ctx: LayerContext, weapon: EntityId): string | null {
  if (weapon === 0) return null;
  const item = ctx.readers.entities.get(weapon, C.Item);
  const row = item === undefined ? undefined : ctx.registry.table<{ id: string }>('items').byIndex(item.type)?.id;
  if (row === undefined) return null;
  const def = ctx.registry.table<{ id: string; weaponClass?: string }>('weapons').byId(row);
  if (def === undefined) return 'blow';
  return def.weaponClass === 'runecraft' ? 'staff' : (def.weaponClass ?? 'blow');
}

/** A creature's natural attack: its row's first that is not ranged. */
function naturalAttack(ctx: LayerContext, id: EntityId): { readonly name: string; readonly type: string } | undefined {
  const c = ctx.readers.entities.get(id, C.Creature);
  if (c === undefined) return undefined;
  const row = ctx.registry.table<{ id: string; attacks?: readonly { name: string; type: string; range?: number }[] }>('creatures').byIndex(c.species);
  return row?.attacks?.find((a) => a.range === undefined || a.range <= 0);
}

/**
 * A blow (a new engagement tick): a creature holding a channel casts (a bolt's only when its
 * target is not beside it: beside it, it clubs); any other blow at a target beside it swings its
 * weapon class's arc, or its natural attack's, toward the target. A ranged shot draws only its
 * missile.
 */
function blow(st: LayerState, ctx: LayerContext, readers: Readers, id: EntityId, pos: Point3, tile: TileIndex, engaged: number): void {
  const entities = ctx.readers.entities;
  const target = readers.combat?.targetOf(id) ?? 0;
  const tp = target === 0 ? undefined : entities.get(target, C.Position);
  const beside = tp !== undefined && tp.z === pos.z && Math.max(Math.abs(tp.x - pos.x), Math.abs(tp.y - pos.y)) <= 1 && (tp.x !== pos.x || tp.y !== pos.y);
  const weapon = readers.combat?.weaponOf?.(id) ?? 0;
  const spell = weapon === 0 ? undefined : readers.magic?.spellOf?.(weapon);
  const [ox, oy] = slotOf(ctx, tile, id);
  if (spell !== undefined && (!beside || spell.kind !== 'bolt')) {
    cast(st, ctx, readers, id, pos, tile, spell, target, engaged, ox, oy);
    return;
  }
  if (!beside || tp === undefined) return;
  const cls = weaponClass(ctx, weapon);
  const key = swingKey(cls, cls === null ? naturalAttack(ctx, id) : undefined);
  shot(st, key, 'swing', SWING_FRAMES, tile, { ox, oy, fx: tp.x - pos.x, fy: tp.y - pos.y });
}

/**
 * A cast: the spell's `cast` at the caster; then a bolt flies as its projectile, Firebloom's orb
 * flies to its target's tile and blooms there, and Call plays its `impact` on its newest summon
 * once the cast is done. The other spells' impacts are their events' (`playHeard`).
 */
function cast(st: LayerState, ctx: LayerContext, readers: Readers, id: EntityId, pos: Point3, tile: TileIndex, spell: SpellView, target: EntityId, engaged: number, ox: number, oy: number): void {
  const key = spellKey(spell.id);
  if (!ctx.hasArt(key)) return;
  const map = ctx.readers.map;
  const entities = ctx.readers.entities;
  shot(st, key, 'cast', CAST_FRAMES, tile, { ox, oy, light: true });
  if (spell.kind === 'bolt') return;
  const tileOf = (who: EntityId): TileIndex | null => {
    const p = who === 0 ? undefined : entities.get(who, C.Position);
    return p === undefined || !map.inBounds(p.x, p.y, p.z) ? null : map.index(p.x, p.y, p.z);
  };
  if (spell.kind === 'burst') {
    const to = tileOf(target);
    if (to === null) return;
    const end = map.unpack(to);
    st.orbs.push({ key, points: straight({ x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z }, { x: end.x + 0.5, y: end.y + 0.5, z: end.z }), castTick: engaged, to });
    return;
  }
  if (spell.kind !== 'call') return;
  const at = tileOf(readers.magic?.summonsOf?.(id).at(-1) ?? 0) ?? tile;
  const [px, py] = at === tile ? [ox, oy] : [0, 0];
  shot(st, key, 'impact', IMPACT_FRAMES, at, { ox: px, oy: py, start: st.now + CAST_FRAMES * ISO_FRAME_MS, light: true });
}

/** A blood stain on a tile that is not open: its picture by the tile's hash, and what the tile is now. */
function stain(st: LayerState, ctx: LayerContext, tile: TileIndex): void {
  const map = ctx.readers.map;
  const kind = map.kindAt(tile);
  if (kind === TileKind.Open) return;
  st.stains.set(tile, { key: bloodStainKey(Math.imul(tile, 0x9e3779b1) >>> 16), kind, material: map.materialAt(tile), until: ctx.readers.calendar.tick + ISO_STAIN_DAYS * TICKS_PER_DAY });
}

// ---------- flights ----------

/** The points of a straight flight, one a tile of its longest side. */
function straight(a: Point3, b: Point3): Point3[] {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), Math.abs(b.z - a.z))));
  const out: Point3[] = [];
  for (let k = 0; k <= n; k += 1) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  return out;
}

/**
 * What a projectile is drawn by: a spell bolt by its spell's flight, a missile by its ammunition's
 * (a sling stone in its stone's colour, an item with no flight art by its own picture), and a
 * natural ranged attack with no item (the magma wyrm's fire breath) as an Emberbolt if it is fire (`ember`),
 * else as a stone.
 */
function flightLook(ctx: LayerContext, p: Projectile): { key: SpriteKey; spell: boolean; tint: Rgb | undefined } | null {
  if (p.spell !== undefined) {
    const id = ctx.registry.table<{ id: string }>('spells').byIndex(p.spell)?.id;
    const key = id === undefined ? null : spellKey(id);
    return key !== null && ctx.atlas.resolve(key).def?.frames['fly'] !== undefined ? { key, spell: true, tint: undefined } : null;
  }
  if (p.itemId !== 0) {
    const item = ctx.readers.entities.get(p.itemId, C.Item);
    const row = item === undefined ? undefined : ctx.registry.table<{ id: string }>('items').byIndex(item.type)?.id;
    if (item === undefined || row === undefined) return null;
    const key = ammoKey(row);
    return { key: ctx.hasArt(key) ? key : `item:${row}`, spell: false, tint: ctx.materialColor(item.material) };
  }
  if (p.damageType === 'ember' && ctx.hasArt(spellKey('emberbolt'))) return { key: spellKey('emberbolt'), spell: true, tint: undefined };
  return { key: ammoKey('sling_stone'), spell: false, tint: undefined };
}

function updateFlights(st: LayerState, ctx: LayerContext): void {
  const entities = ctx.readers.entities;
  const map = ctx.readers.map;
  const centre = (i: TileIndex): Point3 => {
    const p = map.unpack(i);
    return { x: p.x + 0.5, y: p.y + 0.5, z: p.z };
  };
  for (const id of entities.with(C.Projectile)) {
    const p = entities.get(id, C.Projectile);
    if (p === undefined) continue;
    const idx = Math.min(p.line.length, Math.max(0, Math.floor(p.progress)));
    let f = st.flights.get(id);
    if (f === undefined) {
      const look = flightLook(ctx, p);
      if (look === null) continue;
      f = { ...look, points: [centre(p.from), ...p.line.map(centre)], idx, prevIdx: Math.max(0, idx - PROJECTILE_SPEED), movedAt: st.now, target: p.targetId, hits: p.hitRoll > 0, seen: st.frame };
      st.flights.set(id, f);
    } else if (idx !== f.idx) {
      f.prevIdx = f.idx;
      f.idx = idx;
      f.movedAt = st.now;
    }
    f.seen = st.frame;
  }
  for (const [id, f] of st.flights) {
    if (f.seen === st.frame) continue;
    st.flights.delete(id);
    // A spell lands where its flight ended: its target if it was on the rest of the path, else the next tiles' last.
    if (!f.spell) continue;
    const last = Math.min(f.points.length - 1, f.idx + PROJECTILE_SPEED);
    let end = f.points[last] as Point3;
    const tp = f.hits && f.target !== 0 ? entities.get(f.target, C.Position) : undefined;
    if (tp !== undefined) {
      for (let k = f.idx; k <= last; k += 1) {
        const q = f.points[k] as Point3;
        if (Math.floor(q.x) === tp.x && Math.floor(q.y) === tp.y && q.z === tp.z) end = q;
      }
    }
    const tx = Math.floor(end.x);
    const ty = Math.floor(end.y);
    // On a creature whose ward stopped it, the shell glances instead (`playHeard`).
    if (tp !== undefined && st.glanced.has(f.target) && tx === tp.x && ty === tp.y && end.z === tp.z) continue;
    if (map.inBounds(tx, ty, end.z)) shot(st, f.key, 'impact', IMPACT_FRAMES, map.index(tx, ty, end.z), { light: true });
  }
  st.flightsAt = new Map();
  for (const f of st.flights.values()) {
    const t = ctx.reducedMotion ? 1 : Math.min(1, Math.max(0, (st.now - f.movedAt) / TICK_MS));
    placeFlight(st, ctx, f.key, f.spell, f.tint, f.points, f.prevIdx + (f.idx - f.prevIdx) * t);
  }
}

/** Firebloom's orbs: flying over the bloom's delay, sliding within a tick; blooming on their tick. */
function updateOrbs(st: LayerState, ctx: LayerContext): void {
  const tick = st.tick;
  const sub = ctx.reducedMotion ? 0 : Math.min(1, Math.max(0, (st.now - st.tickAt) / TICK_MS));
  st.orbs = st.orbs.filter((o) => {
    const due = o.castTick + FIREBLOOM_DELAY_TICKS;
    if (tick >= due) {
      shot(st, o.key, 'impact', IMPACT_FRAMES, o.to, { light: true });
      return false;
    }
    const along = Math.min(1, (tick - o.castTick + sub) / FIREBLOOM_DELAY_TICKS);
    placeFlight(st, ctx, o.key, true, undefined, o.points, along * (o.points.length - 1));
    return true;
  });
}

/** World px of a point of a flight, lifted. */
function worldPx(ctx: LayerContext, p: Point3): readonly [number, number] {
  const v = ctx.projection.viewOfC(p.x, p.y);
  const s = ctx.projection.projectView(v.u, v.v, p.z);
  return [s.sx, s.sy - FLIGHT_LIFT_PX];
}

/** The point at place `at` (fractional) along a path. */
function along(points: readonly Point3[], at: number): Point3 {
  const k = Math.max(0, Math.min(points.length - 1, Math.floor(at)));
  const a = points[k] as Point3;
  const b = points[Math.min(points.length - 1, k + 1)] as Point3;
  const t = Math.max(0, Math.min(1, at - k));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/** A flight at place `at` of its path: drawn at the tile under it, turned along its screen direction, its trail behind it. */
function placeFlight(st: LayerState, ctx: LayerContext, key: SpriteKey, spell: boolean, tint: Rgb | undefined, points: readonly Point3[], at: number): void {
  const map = ctx.readers.map;
  const here = along(points, at);
  const z = Math.round(here.z);
  const tx = Math.floor(here.x);
  const ty = Math.floor(here.y);
  if (!map.inBounds(tx, ty, z)) return;
  const [x, y] = worldPx(ctx, here);
  // Its direction on the screen: the segment it is on (the last one at its end).
  const k = Math.min(points.length - 2, Math.floor(at));
  const [ax, ay] = worldPx(ctx, points[Math.max(0, k)] as Point3);
  const [bx, by] = worldPx(ctx, points[Math.max(0, k) + 1] ?? (points[Math.max(0, k)] as Point3));
  const trail: (readonly [number, number])[] = [];
  if (spell) {
    for (let n = 1; n <= 4; n += 1) {
      const back = at - n * TRAIL_STEP_TILES;
      if (back < 0) break;
      const [px, py] = worldPx(ctx, along(points, back));
      trail.push([Math.round(px), Math.round(py)]);
    }
  }
  const draw: FlightDraw = { key, spell, tint, x: Math.round(x), y: Math.round(y), frame: flightFrame(bx - ax, by - ay), trail };
  const i = map.index(tx, ty, z);
  const list = st.flightsAt.get(i);
  if (list === undefined) st.flightsAt.set(i, [draw]);
  else list.push(draw);
}

// ---------- what the events say ----------

/**
 * The creatures whose ward stopped a hit among the events heard: a `DamageDealt` of amount 0 on a
 * creature under a `ward` effect (25 § Effects) that is drawn, with who struck it.
 */
function glancesHeard(st: LayerState, ctx: LayerContext): Map<EntityId, EntityId> {
  const out = new Map<EntityId, EntityId>();
  const tick = ctx.readers.calendar.tick;
  for (const e of st.heard) {
    if (e.type !== 'DamageDealt' || Number(e['amount']) > 0) continue;
    const id = Number(e['defenderId']);
    if (!(id > 0) || hidden(ctx, id) || effectValue(ctx.readers.entities, id, 'ward', tick) <= 0) continue;
    out.set(id, Number(e['attackerId']) || 0);
  }
  return out;
}

/**
 * A ward's glance on each creature of {@link glancesHeard}: `fx:ward/glance` at its place on its
 * tile, facing who struck it (+u with no striker), light; the creatures layer is told, so it does
 * not draw the attack flash over it.
 */
function playGlances(st: LayerState, ctx: LayerContext): void {
  if (st.glanced.size === 0 || !ctx.hasArt(WARD_GLANCE_KEY)) return;
  const map = ctx.readers.map;
  const entities = ctx.readers.entities;
  for (const [id, by] of st.glanced) {
    const p = entities.get(id, C.Position);
    if (p === undefined || !map.inBounds(p.x, p.y, p.z)) continue;
    const at = map.index(p.x, p.y, p.z);
    const [ox, oy] = slotOf(ctx, at, id);
    const q = by === 0 ? undefined : entities.get(by, C.Position);
    const [fx, fy] = q === undefined || (q.x === p.x && q.y === p.y) ? [1, 0] : [Math.sign(q.x - p.x), Math.sign(q.y - p.y)];
    shot(st, WARD_GLANCE_KEY, 'glance', GLANCE_FRAMES, at, { ox, oy, fx, fy, light: true });
    noteWardGlance(ctx.scene, id, ctx.animMs);
  }
}

/** How long a glint waits for each tile between the hole in a vault's wall and the thing it runs over, and between its rounds. */
const VAULT_GLINT_STEP_MS = 140;
const VAULT_GLINT_ROUND_MS = 1500;
const VAULT_GLINT_ROUNDS = 3;
const INSPIRED_WORK_FRAMES = 4;

/** 03 § Sealed vaults: light falls in on what lies in a vault just opened: a gold glint on each thing, the nearest to the hole first, three times. */
function playGlints(st: LayerState, ctx: LayerContext, vault: number, hole: TileIndex): void {
  const map = ctx.readers.map;
  const laid = ctx.readers.has('03') ? ctx.readers.of<{ vaultsFound?(): readonly VaultSeen[] }>('03').vaultsFound?.().find((v) => v.index === vault)?.waits ?? [] : [];
  const from = map.unpack(hole);
  const seen = new Set<TileIndex>();
  for (const id of laid) {
    const p = ctx.readers.entities.get(id, C.Position);
    if (p === undefined || !map.inBounds(p.x, p.y, p.z) || seen.has(map.index(p.x, p.y, p.z))) continue;
    seen.add(map.index(p.x, p.y, p.z));
    const far = Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y));
    for (let k = 0; k < VAULT_GLINT_ROUNDS; k += 1) {
      shot(st, INSPIRED_WORK_KEY, 'idle', INSPIRED_WORK_FRAMES, map.index(p.x, p.y, p.z), { oy: -3, start: st.now + far * VAULT_GLINT_STEP_MS + k * VAULT_GLINT_ROUND_MS, light: true });
    }
  }
}

/** The spells whose impact its `SpellCast` places: at the event's tile, the target's, the patient's or the body's. */
const IMPACT_AT_TILE: ReadonlySet<string> = new Set(['single', 'dread', 'mend', 'raise']);

/**
 * The events heard since the last frame: a blast at every `Blasted`'s tile (a burst rune's in its
 * own colours); Daze's, Dread's, Mend's and Raise's impact at its `SpellCast`'s tile, and Ward's on each
 * creature it wards, each once its cast is done; a ward's glance on each creature whose ward stopped
 * a hit. A spell with no art, or a tile off the map, plays nothing.
 */
function playHeard(st: LayerState, ctx: LayerContext): void {
  if (st.heard.length === 0) return;
  playGlances(st, ctx);
  const map = ctx.readers.map;
  const entities = ctx.readers.entities;
  const spells = ctx.registry.table<{ id: string; kind: string }>('spells');
  const after = st.now + CAST_FRAMES * ISO_FRAME_MS;
  let ward: SpriteKey | null = null;
  for (const e of st.heard) {
    const tile = e['tile'];
    if (e.type === 'Blasted') {
      if (typeof tile !== 'number' || tile < 0 || tile >= map.w * map.h * map.d) continue;
      shot(st, e['cause'] === 'rune' ? 'fx:blast/rune' : 'fx:blast', 'burst', BLAST_FRAMES, tile, { light: true });
    } else if (e.type === 'VaultOpened') {
      playGlints(st, ctx, Number(e['vault']), Number(tile));
    } else if (e.type === 'SpellCast' && e['burned'] !== true) {
      const id = String(e['spellId']);
      const kind = spells.byId(id)?.kind;
      const key = spellKey(id);
      if (kind === 'ward') ward = key;
      if (kind === undefined || !IMPACT_AT_TILE.has(kind) || !ctx.hasArt(key)) continue;
      if (typeof tile !== 'number' || tile < 0 || tile >= map.w * map.h * map.d) continue;
      const target = Number(e['targetId']);
      const [ox, oy] = target > 0 ? slotOf(ctx, tile, target) : [0, 0];
      shot(st, key, 'impact', IMPACT_FRAMES, tile, { ox, oy, start: after, light: true });
    } else if (e.type === 'Warded') {
      const key = ward ?? spellKey('ward');
      const id = Number(e['id']);
      const p = entities.get(id, C.Position);
      if (p === undefined || !map.inBounds(p.x, p.y, p.z) || hidden(ctx, id) || !ctx.hasArt(key)) continue;
      const at = map.index(p.x, p.y, p.z);
      const [ox, oy] = slotOf(ctx, at, id);
      shot(st, key, 'impact', IMPACT_FRAMES, at, { ox, oy, start: after, light: true });
    }
  }
  st.heard = [];
}

// ---------- drawing ----------

/** The stains, at the ground's place in the moving pass: under what stands or lies on their tile. */
export function drawStains(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'moving') return;
  const st = stateOf(ctx.scene);
  enterFrame(st, ctx, tile, true);
  drawStain(st, ctx, tile);
  // A sulk's smashed furniture leaves its heap there (`wrecks.ts`).
  drawWreck(ctx, tile);
}

export function drawEffects(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'moving') return;
  const st = stateOf(ctx.scene);
  enterFrame(st, ctx, tile, false);
  // On a block (a blast at a wall that stands) a one-shot plays on its top.
  const lift = (tile.mask & CUT_BLOCK) !== 0 ? ISO_LEVEL_PX : 0;
  for (const s of st.shotsAt.get(tile.i) ?? []) {
    if (st.now < s.start) continue;
    const tMs = ctx.reducedMotion ? 0 : st.now - s.start;
    const facing = facingOf(s.fx, s.fy, ctx.turn);
    ctx.sprite(tile, s.key, tile.sx + s.ox, tile.sy + s.oy - lift, { anim: s.anim, tMs, facing, ...(s.light ? { steps: 0 } : {}) });
  }
  for (const f of st.flightsAt.get(tile.i) ?? []) {
    if (f.spell) {
      // The trail's sparks, the faintest (farthest) first, then the orb.
      for (let k = f.trail.length - 1; k >= 0; k -= 1) {
        const [x, y] = f.trail[k] as readonly [number, number];
        ctx.sprite(tile, f.key, x, y, { anim: 'trail', variant: k, steps: 0 });
      }
      const flicker = ctx.reducedMotion ? 0 : Math.floor(st.now / ISO_FRAME_MS);
      ctx.sprite(tile, f.key, f.x, f.y, { anim: 'fly', variant: flicker, steps: 0 });
    } else {
      ctx.sprite(tile, f.key, f.x, f.y, { anim: 'fly', variant: f.frame, ...(f.tint === undefined ? {} : { tint: f.tint }) });
    }
  }
  drawSplinters(ctx, tile);
  // 18 § Siege breakers, ladders: a scaling ladder at its foot (`ladders.ts`).
  if ((tile.mask & CUT_BLOCK) === 0) drawLadder(ctx, tile);
}

/**
 * A tile's blood stain, on its floor: gone when the tile has changed (kind, material, a fluid over
 * it). It is drawn under a creature standing on it, and under the items lying on it: the tile's
 * static items, standing pictures of a later place in its order, are drawn again over it as an
 * occluder is over any moving picture, and its moving items come after it in the moving pass.
 */
function drawStain(st: LayerState, ctx: LayerContext, tile: LayerTile): void {
  const s = st.stains.get(tile.i);
  if (s === undefined) return;
  const map = ctx.readers.map;
  if (map.kindAt(tile.i) !== s.kind || map.materialAt(tile.i) !== s.material || map.fluidLevelAt(tile.i) > 0) {
    st.stains.delete(tile.i);
    return;
  }
  ctx.sprite(tile, s.key, tile.sx, tile.sy, { anim: 'stain' });
}

/** The blood stains the renderer of `scene` keeps, by tile (for the tests). */
export function stainsOf(scene: SceneLayers): ReadonlyMap<TileIndex, { readonly key: SpriteKey }> {
  return states.get(scene)?.stains ?? new Map();
}
