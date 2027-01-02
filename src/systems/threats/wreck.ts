/**
 * Wrecking (T-1563): `02-systems/18-threats-monsters-and-raids.md` § Siege breakers, Wrecking.
 *
 * A raid or a siege that has found no way in, by its breakers or by a locked door it can strike, turns on
 * what the hall left outside: workshops, furniture, graves, wells, bridges and depots, stockpiled goods,
 * fields, animals and wooden fences. Bands of three go out from the party, which stays before the gate.
 * What burns is burned (a set fire, 05 § Fire, spreads to nothing), the rest is broken by hand. A party
 * wrecks a share of each kind and of the whole and then goes home, and with nothing to wreck it goes sooner.
 *
 * "Outside" is the ground the party can walk to under the open sky, or under a roof a few steps from it with
 * no door between; once a line of the hall has been broken only what stands under the open sky is.
 *
 * Nothing here draws on a stream. The state is `Party.wreck`, made once a party has no way in.
 */

import { C, type Building, type Hostile, type Party, type UselessBreaker, type WreckBand, type WreckKind, type WreckState } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { atArmsLength } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { pickTicksOf } from '@systems/buildings/breaking';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { MaterialsReader } from '@systems/materials';
import { MATERIALS_CADENCE } from '@systems/materials/constants';
import { askWayAgain, chebyshevDist, positionOf, type FortressTarget } from './ai';
import { breakerStanding, planBreach, standing } from './breakers';
import {
  ARRIVAL_TICKS,
  PICKLOCK_ROLE,
  RAM_ROLE,
  SAPPER_ROLE,
  WRECK_BAND,
  WRECK_BANDS,
  WRECK_GIVE_UP_TICKS,
  WRECK_LOOK_TICKS,
  WRECK_NOTHING_TICKS,
  WRECK_RADIUS,
  WRECK_ROOF_TILES,
  WRECK_SHARE_PERCENT,
  WRECK_TICKS,
} from './constants';
import { hadEnoughFrost } from './frost';
import { siegeTalk } from './siege-talk';

const KINDS: readonly WreckKind[] = ['building', 'goods', 'crops', 'animal', 'fence'];

/** The roles that go out in a band: fighters, and a crew whose tool is of no use here. Archers and hexers keep the gate in range. */
export const WRECKERS: ReadonlySet<string> = new Set(['warriors', RAM_ROLE, 'ladder']);

/** The side of a piece of a field and of a pile of goods, and the most tiles of a piece of fence. */
const FIELD_SIDE = 3;
const GOODS_SIDE = 2;
const FENCE_TILES = 5;

/** A thing outside that a band could go to. */
interface Thing {
  kind: WreckKind;
  id: EntityId;
  tiles: TileIndex[];
  torch: boolean;
}

function buildingsOf(ctx: TickContext): BuildingsReader | null {
  return ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
}

export function burns(material: number, ctx: TickContext): boolean {
  return ctx.readers.has('05') && ctx.readers.of<MaterialsReader>('05').burnable(material);
}

/** Rain and storm put a torch out: what can be is broken by hand, and goods are let be. */
export function wetWeather(ctx: TickContext): boolean {
  const state = ctx.readers.has('06') ? ctx.readers.of<{ state(): string }>('06').state() : '';
  return state === 'rain' || state === 'storm';
}

/** The tiles beside a tile on its level. */
function beside(t: TileIndex, ctx: TickContext): TileIndex[] {
  const map = ctx.world.map;
  const out: TileIndex[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const j = dx === 0 && dy === 0 ? -1 : map.offset(t, dx, dy, 0);
      if (j >= 0) out.push(j);
    }
  }
  return out;
}

/** The party's walker region: its leader's. */
function region(P: Party, ctx: TickContext): number {
  const at = positionOf(P.leaderId, ctx);
  return at < 0 ? 0 : ctx.readers.pathing.labelOf(at, 'walker');
}

/**
 * Whether a tile of the party's ground (`want`) is outside: under the open sky, or a few steps from it on its level with no
 * door between. Behind a line that was broken (`Party.breached`) a roof is the hall's: nothing under one is outside.
 */
export function outside(t: TileIndex, want: number, P: Party, ctx: TickContext): boolean {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  if (map.hasFlag(t, TileFlag.Outdoor)) return true;
  if (P.breached === true) return false;
  const buildings = buildingsOf(ctx);
  const seen = new Set<TileIndex>([t]);
  let frontier: TileIndex[] = [t];
  for (let step = 0; step < WRECK_ROOF_TILES; step += 1) {
    const next: TileIndex[] = [];
    for (const cur of frontier) {
      for (const j of beside(cur, ctx)) {
        if (seen.has(j)) continue;
        seen.add(j);
        if (pathing.labelOf(j, 'walker') !== want || buildings?.doorAt(j) === true) continue;
        if (map.hasFlag(j, TileFlag.Outdoor)) return true;
        next.push(j);
      }
    }
    frontier = next;
  }
  return false;
}

/** Where a band can stand to work at a thing: beside it, not on it, on the party's ground outside; nearest the gate first. */
function standsFor(tiles: readonly TileIndex[], want: number, P: Party, ctx: TickContext): TileIndex[] {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const own = new Set(tiles);
  const out = new Set<TileIndex>();
  for (const t of tiles) {
    for (const j of beside(t, ctx)) {
      if (!own.has(j) && !out.has(j) && atArmsLength(map, pathing, j, t) && pathing.passable(j, 'walker') && pathing.labelOf(j, 'walker') === want && outside(j, want, P, ctx)) out.add(j);
    }
  }
  const from = P.goalTile;
  return [...out].sort((a, b) => chebyshevDist(a, from, map) - chebyshevDist(b, from, map) || a - b);
}

/** The tiles of a zone in squares of `side`, each square's in order. */
function squares(tiles: readonly TileIndex[], side: number, ctx: TickContext): TileIndex[][] {
  const map = ctx.world.map;
  const out = new Map<string, TileIndex[]>();
  for (const t of tiles) {
    const key = `${Math.floor(map.xOf(t) / side)},${Math.floor(map.yOf(t) / side)},${map.zOf(t)}`;
    const at = out.get(key);
    if (at === undefined) out.set(key, [t]);
    else at.push(t);
  }
  return [...out.values()];
}

/** The goods a fire on a tile would take: what burns of what lies there, and what is in it. */
function goodsOn(t: TileIndex, ctx: TickContext): [EntityId, number][] {
  const entities = ctx.world.entities;
  const out: [EntityId, number][] = [];
  const add = (id: EntityId): void => {
    const it = entities.get(id, C.Item);
    if (it === undefined || !entities.alive(id)) return;
    if (burns(it.material, ctx)) out.push([id, Math.max(1, it.count)]);
    for (const inner of entities.get(id, C.Container)?.contents ?? []) add(inner);
  };
  for (const id of ctx.readers.entities.at(t)) {
    const it = entities.kind(id) === 'item' ? entities.get(id, C.Item) : undefined;
    if (it !== undefined && it.art === undefined && burns(it.material, ctx)) add(id);
  }
  return out;
}

/** A building raiders break: no door, hatch, trap or lever; no hearth or wagon; a bridge only while it is down; a cage only while it is empty. */
export function breakable(b: Building & { typeId: string }, id: EntityId, category: string, tags: readonly string[], buildings: BuildingsReader): boolean {
  if (b.state !== 'built') return false;
  if (tags.includes('door') || tags.includes('hatch') || tags.includes('hearth') || b.typeId === 'wagon') return false;
  if (tags.includes('cage')) return buildings.cageOccupant(id) === 0;
  if (tags.includes('bridge')) return buildings.mechanismState(id) === 'lowered';
  return category === 'workshop' || category === 'furniture' || category === 'special';
}

/** Whether pulling a wooden wall down opens nothing: every tile a walker could step to from it is the party's ground already. */
function opensNothing(t: TileIndex, want: number, ctx: TickContext): boolean {
  let ours = false;
  for (const j of beside(t, ctx)) {
    const label = ctx.readers.pathing.labelOf(j, 'walker');
    if (label !== 0 && label !== want) return false;
    if (label === want) ours = true;
  }
  return ours;
}

/** Everything outside that the party could wreck within `WRECK_RADIUS` of where it waits, by kind. */
export function thingsOutside(P: Party, ctx: TickContext): Thing[] {
  const out: Thing[] = [];
  const buildings = buildingsOf(ctx);
  const want = region(P, ctx);
  if (buildings === null || want === 0) return out;
  const map = ctx.world.map;
  const entities = ctx.world.entities;
  const pathing = ctx.readers.pathing;
  const near = (t: TileIndex): boolean => chebyshevDist(t, P.goalTile, map) <= WRECK_RADIUS;
  const comeAt = (tiles: readonly TileIndex[]): boolean => tiles.some((t) =>
    beside(t, ctx).some((j) => !tiles.includes(j) && pathing.labelOf(j, 'walker') === want && pathing.passable(j, 'walker') && outside(j, want, P, ctx)));
  const wet = wetWeather(ctx);
  const rows = new Map(buildings.types().map((row) => [row.id, row] as const));

  const fence = new Set<TileIndex>();
  for (const id of entities.with(C.Building)) {
    const raw = entities.get(id, C.Building);
    const first = raw?.footprint[0];
    if (raw === undefined || raw.state !== 'built' || first === undefined || !near(first)) continue;
    const b = buildings.get(id);
    const row = b === undefined ? undefined : rows.get(b.typeId);
    if (b === undefined || row === undefined) continue;
    if (b.typeId === 'wall') {
      if (map.hasFlag(first, TileFlag.Constructed) && map.hasFlag(first, TileFlag.Outdoor) && burns(b.material, ctx) && opensNothing(first, want, ctx)) fence.add(first);
      continue;
    }
    if (P.wreck?.fires.some((f) => f.id === id) === true) continue;
    if (breakable(b, id, row.category, row.tags, buildings) && comeAt(b.footprint)) {
      out.push({ kind: 'building', id, tiles: b.footprint.slice(), torch: !wet && burns(b.material, ctx) && !row.tags.includes('bridge') });
    }
  }
  // A fence is pulled down a piece at a time.
  for (const t of [...fence].sort((a, b) => a - b)) {
    if (!fence.delete(t)) continue;
    const piece = [t];
    for (let k = 0; k < piece.length && piece.length < FENCE_TILES; k += 1) {
      for (const j of beside(piece[k] as TileIndex, ctx)) if (piece.length < FENCE_TILES && fence.delete(j)) piece.push(j);
    }
    if (comeAt(piece)) out.push({ kind: 'fence', id: 0, tiles: piece, torch: false });
  }
  if (!wet) {
    for (const zone of buildings.zonesOfType('stockpile')) {
      const laden = (buildings.zone(zone)?.tiles ?? []).filter((t) => near(t) && pathing.labelOf(t, 'walker') === want && map.kindAt(t) === TileKind.Floor &&
        !map.hasFlag(t, TileFlag.Burning) && goodsOn(t, ctx).length > 0 && outside(t, want, P, ctx));
      for (const tiles of squares(laden, GOODS_SIDE, ctx)) if (comeAt(tiles)) out.push({ kind: 'goods', id: zone, tiles, torch: true });
    }
  }
  const fields = new Map<EntityId, TileIndex[]>();
  for (const id of entities.with(C.Crop)) {
    const crop = entities.get(id, C.Crop);
    if (crop === undefined || !near(crop.tile) || pathing.labelOf(crop.tile, 'walker') !== want || !outside(crop.tile, want, P, ctx)) continue;
    const at = fields.get(crop.plotZoneId);
    if (at === undefined) fields.set(crop.plotZoneId, [crop.tile]);
    else at.push(crop.tile);
  }
  for (const [zone, tiles] of fields) {
    for (const piece of squares(tiles.sort((a, b) => a - b), FIELD_SIDE, ctx)) if (comeAt(piece)) out.push({ kind: 'crops', id: zone, tiles: piece, torch: false });
  }
  for (const id of entities.with(C.Tame)) {
    const creature = entities.get(id, C.Creature);
    const t = positionOf(id, ctx);
    if (!entities.alive(id) || creature?.faction !== 'fortress' || entities.has(id, C.Summoned) || t < 0) continue;
    if (near(t) && pathing.labelOf(t, 'walker') === want && outside(t, want, P, ctx)) out.push({ kind: 'animal', id, tiles: [t], torch: false });
  }
  return out;
}

/** Whether a breaker of the party has a face, a tunnel or a ladder to work at, or a member strikes at a door: a way in in the making. */
export function wayInMaking(P: Party, alive: readonly EntityId[], entities: TickContext['world']['entities']): boolean {
  if (alive.some((m) => (entities.get(m, C.Hostile)?.breakingDoorId ?? 0) !== 0)) return true;
  for (const [key, plan] of Object.entries(P.breach ?? {})) {
    if (plan.dropped === true || plan.loose === true || plan.broke === true || plan.outcome !== undefined) continue;
    if (plan.ladder === 'broken' || plan.ladder === 'dropped') continue;
    if (plan.targetId === 0 && plan.tile < 0 && plan.route === undefined) continue;
    const role = key.split(':')[0] as string;
    if (role === 'powder' ? breakerStanding(entities, P, 'blaster') || breakerStanding(entities, P, 'porter') : breakerStanding(entities, P, role)) return true;
  }
  return false;
}

/**
 * Whether a member of the party stands in the hall: under a roof that is not `outside`, once a line of the hall has given;
 * with none broken, only where the party's ground holds a zone's tile under such a roof too, for a long passage before a
 * shut gate is not the hall.
 */
function indoors(P: Party, alive: readonly EntityId[], ctx: TickContext): boolean {
  const { pathing } = ctx.readers;
  const roofed = (t: TileIndex): boolean => t >= 0 && pathing.labelOf(t, 'walker') !== 0 && !outside(t, pathing.labelOf(t, 'walker'), P, ctx);
  if (!alive.some((m) => roofed(positionOf(m, ctx)))) return false;
  if (P.breached === true) return true;
  const entities = ctx.world.entities;
  const want = region(P, ctx);
  return entities.with(C.Zone).some((id) => entities.get(id, C.Zone)?.tiles.some((t) => pathing.labelOf(t, 'walker') === want && roofed(t)) === true);
}

/** Why the breakers that still stand are of no use here, for the player's lines. */
function uselessBreakers(P: Party, ctx: TickContext): UselessBreaker[] {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const out: UselessBreaker[] = [];
  const at = positionOf(P.leaderId, ctx);
  const face = at < 0 ? null : planBreach(P, at, 'walker', { walls: false }, ctx);
  const door = face === null ? undefined : buildingsOf(ctx)?.get(face.targetId);
  const about = face === null || door === undefined ? {} : { tile: face.tile, material: ctx.registry.table<{ id: string }>('materials').byIndex(door.material)?.id ?? '' };
  const stands = (role: string): EntityId | undefined => P.members.find((m) => entities.get(m, C.Hostile)?.role === role && standing(entities, m));
  const ram = stands(RAM_ROLE);
  if (ram !== undefined && P.breach?.[RAM_ROLE]?.dropped !== true) {
    const z = map.zOf(positionOf(ram, ctx));
    const reason = face === null ? 'none' : map.zOf(face.tile) < z ? 'down' : map.zOf(face.tile) > z ? 'up' : 'narrow';
    out.push({ role: RAM_ROLE, reason, ...about });
  }
  if (stands('ladder') !== undefined) out.push({ role: 'ladder', reason: 'none' });
  if (stands(PICKLOCK_ROLE) !== undefined) {
    const metal = door !== undefined && pickTicksOf(door, ctx.registry) === 0;
    out.push({ role: PICKLOCK_ROLE, reason: metal ? 'metal' : 'none', ...(metal ? about : {}) });
  }
  if (stands(SAPPER_ROLE) !== undefined && P.breach?.[SAPPER_ROLE]?.broke !== true) out.push({ role: SAPPER_ROLE, reason: 'none' });
  return out;
}

function none(): Record<WreckKind, number> {
  return { building: 0, goods: 0, crops: 0, animal: 0, fence: 0 };
}

/** A share of a count, at least one of what there is. */
function shareOf(n: number, percent: number): number {
  return n === 0 ? 0 : Math.max(1, Math.floor((n * percent) / 100));
}

/** A band is done with its thing, or called back. */
function disband(W: WreckState, band: WreckBand, ctx: TickContext): void {
  for (const m of band.crew) {
    const H = ctx.world.entities.get(m, C.Hostile);
    if (H?.behaviorState === 'wreck') H.behaviorState = 'loiter';
  }
  W.bands = W.bands.filter((b) => b !== band);
}

/** Whether a band's thing still stands to be wrecked. */
function holds(band: WreckBand, ctx: TickContext): boolean {
  const entities = ctx.world.entities;
  if (band.kind === 'building') return entities.get(band.id, C.Building)?.state === 'built';
  if (band.kind === 'animal') return entities.alive(band.id) && positionOf(band.id, ctx) >= 0;
  if (band.kind === 'fence') return band.tiles.some((t) => ctx.world.map.hasFlag(t, TileFlag.Constructed));
  if (band.kind === 'crops') return cropsOn(band.tiles, ctx) > 0;
  return band.tiles.some((t) => goodsOn(t, ctx).length > 0);
}

function cropsOn(tiles: readonly TileIndex[], ctx: TickContext): number {
  if (!ctx.readers.has('07')) return 0;
  const plants = ctx.readers.of<{ cropAt(i: TileIndex): EntityId }>('07');
  return tiles.filter((t) => plants.cropAt(t) !== 0).length;
}

/**
 * A loitering party's think: true when it goes home, its fill of wrecking had or nothing found to wreck; or when it has
 * frozen its patience (§ Party AI, Freezing) and all that is left is in the hands of bands, who finish it and follow.
 * Its look for a way in starts anew each time a breaker has something to work at, or a member stands in the hall.
 */
export function wreckParty(partyId: EntityId, P: Party, alive: readonly EntityId[], ctx: TickContext): boolean {
  if (P.purpose !== 'raid' && P.purpose !== 'siege') return false;
  const callBack = (): void => { for (const band of P.wreck?.bands.slice() ?? []) disband(P.wreck as WreckState, band, ctx); };
  if (P.goalUnreachable !== true) {
    callBack();
    return false;
  }
  if (ctx.tick - P.arrivedTick <= ARRIVAL_TICKS || wayInMaking(P, alive, ctx.world.entities) || indoors(P, alive, ctx)) {
    callBack();
    if (P.wreck !== undefined) delete P.wreck.idleSince;
    return false;
  }
  const W = (P.wreck ??= { why: [], left: none(), total: 0, sent: 0, bands: [], fires: [], skipped: [], lost: { buildings: [], crops: 0, goods: 0, animals: 0, fences: 0 } });
  W.idleSince ??= ctx.tick;
  if (ctx.tick - W.idleSince < WRECK_LOOK_TICKS) return false;
  if (W.shutOut === undefined) {
    const things = thingsOutside(P, ctx);
    const percent = WRECK_SHARE_PERCENT[P.purpose];
    for (const kind of KINDS) W.left[kind] = shareOf(things.filter((t) => t.kind === kind).length, percent);
    W.total = shareOf(things.length, percent);
    W.shutOut = ctx.tick;
    W.why = uselessBreakers(P, ctx);
    if (things.length === 0) W.nothing = true;
    ctx.emit({ type: 'RaidShutOut', partyId, tile: P.goalTile, nothing: things.length === 0, why: W.why });
  }
  siegeTalk(partyId, P, alive, ctx);
  if (W.nothing === true) return ctx.tick - W.shutOut >= WRECK_NOTHING_TICKS[P.purpose] || hadEnoughFrost(P);

  reviewBands(P, W, ctx);
  if (sendBands(P, W, alive, ctx) === 0) return true;
  if (!hadEnoughFrost(P) || W.total > W.bands.length || W.bands.some((band) => band.kind === 'animal')) return false;
  W.last = true;
  return true;
}

/** A band with nobody left, with nothing left to wreck, or that cannot come at its thing is done with it. */
export function reviewBands(P: Party, W: WreckState, ctx: TickContext): void {
  for (const band of W.bands.slice()) {
    // The leader keeps the gate; of the last bands anyone may come to lead, as the rest leave the map.
    band.crew = band.crew.filter((m) => (W.last === true || m !== P.leaderId) && standing(ctx.world.entities, m));
    const stuck = ctx.tick - band.since >= WRECK_GIVE_UP_TICKS;
    if (stuck) W.skipped.push(band.kind === 'animal' ? -band.id : band.tiles[0] as TileIndex);
    if (stuck || band.crew.length === 0 || !holds(band, ctx)) disband(W, band, ctx);
  }
}

/** Send bands out while there are hands, things and a share left; the bands that are out. */
function sendBands(P: Party, W: WreckState, alive: readonly EntityId[], ctx: TickContext): number {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const half = Math.max(1, Math.floor(alive.length / 2));
  const bands = Math.max(1, Math.min(WRECK_BANDS, Math.floor(half / WRECK_BAND)));
  if (W.bands.length >= bands || W.total <= W.bands.length) return W.bands.length;
  const out = new Set(W.bands.flatMap((b) => b.crew));
  // The last to join go first: the captains and the leader keep the gate.
  const free = alive.filter((m) => m !== P.leaderId && P.captainIds?.includes(m) !== true && !out.has(m) &&
    WRECKERS.has(entities.get(m, C.Hostile)?.role ?? '') && standing(entities, m)).reverse();
  // A party of nobody but its leader, captains and archers sends whoever else there is.
  if (free.length === 0 && W.bands.length === 0) free.push(...alive.filter((m) => (alive.length === 1 || m !== P.leaderId) && standing(entities, m)).slice(0, 1));
  if (free.length === 0) return W.bands.length;
  const want = region(P, ctx);
  const taken = new Set(W.bands.map((b) => (b.kind === 'animal' ? -b.id : b.tiles[0])));
  let things = thingsOutside(P, ctx).filter((t) => {
    const key = t.kind === 'animal' ? -t.id : t.tiles[0] as TileIndex;
    return !taken.has(key) && !W.skipped.includes(key);
  });
  while (W.bands.length < bands && W.total > W.bands.length && free.length > 0) {
    const kinds = KINDS.map((_, k) => KINDS[(W.sent + k) % KINDS.length] as WreckKind);
    const kind = kinds.find((k) => W.left[k] > W.bands.filter((b) => b.kind === k).length && things.some((t) => t.kind === k));
    if (kind === undefined) break;
    const far = (t: Thing): number => Math.min(...t.tiles.map((tile) => chebyshevDist(tile, P.goalTile, map)));
    const thing = things.filter((t) => t.kind === kind).map((t) => ({ t, d: far(t) })).sort((a, b) => a.d - b.d || (a.t.tiles[0] as number) - (b.t.tiles[0] as number))[0]?.t as Thing;
    things = things.filter((t) => t !== thing);
    W.bands.push({ crew: free.splice(0, Math.min(WRECK_BAND, half)), kind, id: thing.id, tiles: thing.tiles, stands: kind === 'animal' ? [] : standsFor(thing.tiles, want, P, ctx), torch: thing.torch, done: 0, since: ctx.tick });
    W.sent += 1;
  }
  return W.bands.length;
}

/** A band member's think: to its thing, and at it. True when this was its think. */
export function wreckStep(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  const W = P.wreck;
  const band = P.state !== 'loiter' && !(P.state === 'retreat' && W?.last === true) ? undefined : W?.bands.find((b) => b.crew.includes(m));
  if (W === undefined || band === undefined) return false;
  const movement = ctx.world.services.movement;
  if (band.kind === 'animal') {
    // Once it is in sight the party falls on it as on any of the fortress's (§ Engage).
    const at = positionOf(band.id, ctx);
    if (at >= 0) movement?.walkTo(m, at, 'combat', ctx);
    return true;
  }
  const map = ctx.world.map;
  const at = !band.tiles.includes(pos) && band.tiles.some((t) => atArmsLength(map, ctx.readers.pathing, pos, t));
  if (!at) {
    if (band.stands.length === 0) return false;
    movement?.walkTo(m, band.stands[band.crew.indexOf(m) % band.stands.length] as TileIndex, 'combat', ctx);
    return true;
  }
  H.behaviorState = 'wreck';
  band.done += 1;
  band.since = ctx.tick;
  const need = band.kind === 'crops' ? WRECK_TICKS.crops : band.kind === 'fence' ? WRECK_TICKS.fence : band.torch ? WRECK_TICKS.torch : WRECK_TICKS.building;
  if (band.done >= need) finish(m, H.partyId, W, band, ctx);
  return true;
}

/** A band's work is done: the thing burns, breaks or is trodden down, and the band is free for the next. */
function finish(m: EntityId, partyId: EntityId, W: WreckState, band: WreckBand, ctx: TickContext): void {
  const entities = ctx.world.entities;
  const b = band.kind === 'building' ? buildingsOf(ctx)?.get(band.id) : undefined;
  const about = { type: 'OutdoorWrecked' as const, partyId, id: m, tile: band.tiles[0] as TileIndex, tiles: band.tiles.slice(), what: band.kind,
    buildingId: b?.id ?? 0, buildingType: b?.typeId ?? '', number: b?.number ?? 0, zoneId: band.kind === 'goods' || band.kind === 'crops' ? band.id : 0 };
  const clear = band.tiles.filter((t) => !ctx.readers.entities.at(t).some((id) => entities.kind(id) === 'creature'));
  if (band.torch && wetWeather(ctx)) {
    // The rain came first: a building is broken by hand after all, and goods are let be.
    band.torch = false;
    if (band.kind === 'goods') disband(W, band, ctx);
    return;
  }
  if (band.torch) {
    // Nobody is set alight: the torch waits for whoever stands on the thing.
    if (clear.length === 0) return;
    for (const t of clear) ctx.emit({ type: 'TileIgnited', tile: t, dwarfId: 0, set: true });
    W.fires.push({ since: ctx.tick, tiles: clear, id: about.buildingId, typeId: about.buildingType, number: about.number, goods: clear.flatMap((t) => goodsOn(t, ctx)) });
    ctx.emit({ ...about, how: 'alight' });
  } else if (band.kind === 'building') {
    // A bridge is not cut with somebody on it.
    if (b !== undefined && clear.length < band.tiles.length && buildingsOf(ctx)?.mechanismState(band.id) === 'lowered') return;
    loseBuilding(W, about.buildingType);
    ctx.emit({ ...about, how: 'broken' });
  } else if (band.kind === 'crops') {
    W.lost.crops += cropsOn(band.tiles, ctx);
    ctx.emit({ ...about, how: 'trampled' });
  } else {
    for (const t of band.tiles) ctx.world.services.terrain.breakConstruction?.(t);
    W.lost.fences += 1;
    ctx.emit({ ...about, how: 'torn_down' });
  }
  W.left[band.kind] -= 1;
  W.total -= 1;
  disband(W, band, ctx);
}

function loseBuilding(W: WreckState, typeId: string): void {
  const row = W.lost.buildings.find(([type]) => type === typeId);
  if (row === undefined) W.lost.buildings.push([typeId, 1]);
  else row[1] += 1;
}

/** Each threats tick: a set fire that is out has taken its building and its goods, or the rain has saved them; a party gone is told of once. */
export function watchWrecks(ctx: TickContext): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  for (const partyId of entities.with(C.Party)) {
    const P = entities.get(partyId, C.Party);
    const W = P?.wreck;
    if (P === undefined || W === undefined || W.told === true) continue;
    for (const fire of W.fires.slice()) {
      // Lit at the next materials tick after the torch.
      if (ctx.tick - fire.since <= 2 * MATERIALS_CADENCE || fire.tiles.some((t) => map.hasFlag(t, TileFlag.Burning))) continue;
      W.fires = W.fires.filter((f) => f !== fire);
      for (const [id, count] of fire.goods) if (!entities.alive(id)) W.lost.goods += count;
      if (fire.id === 0 || entities.get(fire.id, C.Building)?.state !== 'built' || !fire.tiles.some((t) => map.hasFlag(t, TileFlag.Ash))) continue;
      loseBuilding(W, fire.typeId);
      ctx.emit({ type: 'OutdoorWrecked', partyId, id: 0, tile: fire.tiles[0] as TileIndex, tiles: fire.tiles, how: 'burned', what: 'building', buildingId: fire.id, buildingType: fire.typeId, number: fire.number, zoneId: 0 });
    }
    if (P.state !== 'gone' || W.fires.length > 0) continue;
    W.told = true;
    const { buildings, crops, goods, animals, fences } = W.lost;
    if (buildings.length + crops + goods + animals + fences > 0) ctx.emit({ type: 'YardLost', partyId, buildings, crops, goods, animals, fences });
  }
}

/**
 * A door, a wall or a lock of the hall gave: every party on the map asks for its way again (§ Party AI, Loiter), and what is
 * roofed is the hall's from now on, for every raid and siege.
 */
export function lineBroken(ctx: TickContext): void {
  for (const id of ctx.world.entities.with(C.Party)) {
    const P = ctx.world.entities.get(id, C.Party);
    if (P === undefined) continue;
    askWayAgain(P);
    // A broken line's own rule: a line behind it has a clock of its own.
    delete P.lineOpened;
    if (P.state !== 'gone' && (P.purpose === 'raid' || P.purpose === 'siege')) P.breached = true;
  }
}

/**
 * The hall opened a door of its own: every party on the map asks for its way again, as when a line gives (§ Party AI, Loiter).
 * Nothing was broken, so what is roofed is no more the hall's than before; and one that waits goes on with its clock.
 */
export function lineOpened(ctx: TickContext): void {
  for (const id of ctx.world.entities.with(C.Party)) {
    const P = ctx.world.entities.get(id, C.Party);
    if (P === undefined || P.state === 'gone') continue;
    askWayAgain(P);
    if (P.state === 'loiter' && P.goalUnreachable === true) P.lineOpened = true;
  }
}

/** A tame animal of the fortress killed by a party that has turned to wrecking is of its share, and among what was lost. */
export function animalFelled(ctx: TickContext, victim: EntityId, killer: EntityId): void {
  const entities = ctx.world.entities;
  if (killer === 0 || !entities.has(victim, C.Tame) || entities.has(victim, C.Summoned)) return;
  const W = entities.get(entities.get(killer, C.Hostile)?.partyId ?? 0, C.Party)?.wreck;
  if (W?.shutOut === undefined) return;
  W.lost.animals += 1;
  W.left.animal = Math.max(0, W.left.animal - 1);
  W.total = Math.max(0, W.total - 1);
}

/** A party that has killed its share of the animals outside lets the rest be. */
export function sparesHerd(P: Party): boolean {
  return P.wreck?.shutOut !== undefined && P.goalUnreachable === true && P.wreck.left.animal <= 0;
}

const lean = new WeakMap<readonly FortressTarget[], readonly FortressTarget[]>();

/** The targets without the livestock: dwarves and animals trained to fight stay. */
export function withoutHerd(targets: readonly FortressTarget[]): readonly FortressTarget[] {
  let out = lean.get(targets);
  if (out === undefined) lean.set(targets, out = targets.filter((t) => t.dwarf || t.soldier || t.guard));
  return out;
}
