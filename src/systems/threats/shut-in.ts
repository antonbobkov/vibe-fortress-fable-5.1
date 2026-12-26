/**
 * A party that has turned home and is shut in (T-1751): `02-systems/18-threats-monsters-and-raids.md` § Party AI, Shut in.
 *
 * A gate dropped behind raiders is a deed, and it has an end: they break a way out if they can, else they stand at
 * bay before the way out, offer to lay down what they took, and starve. Only what the hall has built shuts them in
 * so; rock, water and a fault leave a party to its two days (§ Retreat).
 *
 * Nothing here draws on a stream, and a party that always had a way out keeps no state.
 */
import { C, type Hostile, type Party, type ShutInFace, type ShutInState } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, Tick, TileIndex } from '@core/types';
import { pickTicksOf, RAM_BREAKS } from '@systems/buildings/breaking';
import type { BuildingsReader, BuildingView } from '@systems/buildings/reader';
import { CAGE_MAX_SIZE } from '@systems/defense/constants';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items/reader';
import { addEffect } from '@systems/magic/cast';
import { chebyshevDist, checkPartyCasualties, dropLoot, goalStands, hearthGoalTarget, loiterSpot, positionOf, releaseStolenAnimals } from './ai';
import { PICKLOCK_ROLE, RAM_ROLE, standing } from './breakers';
import {
  SHUT_IN_END_DAYS, SHUT_IN_FED_DAYS, SHUT_IN_LOOK_TICKS, SHUT_IN_NUMB, SHUT_IN_OFFER_DAYS, SHUT_IN_RUSH_DAYS, SHUT_IN_SLOW, SHUT_IN_TRUCE_TICKS,
  SHUT_IN_WEAK_DAYS, SHUT_IN_WORK_DAYS,
} from './constants';
import { countCasualty } from './morale';
import { ENGINE_ROLE, wayBackOver } from './siege';

/** The parties that go home, and so can be kept from it. A great beast's visit has its own rules, and the mindless go nowhere. */
const HOMEWARD: ReadonlySet<string> = new Set(['raid', 'siege', 'bandits', 'ambush', 'thief']);

interface Work extends ShutInFace { readonly sides: readonly TileIndex[]; readonly tiles: readonly TileIndex[] }

const exitCache = new WeakMap<object, { revision: number; byClass: Map<MovementClass, Set<number>> }>();

/** The regions of a class that touch the edge of the map: whoever stands in one of them can go home. A pure function of the map. */
function exitLabels(cls: MovementClass, ctx: TickContext): ReadonlySet<number> {
  const pathing = ctx.readers.pathing;
  const revision = pathing.connectivityRevision();
  let cached = exitCache.get(pathing);
  if (cached === undefined || cached.revision !== revision) exitCache.set(pathing, (cached = { revision, byClass: new Map() }));
  let labels = cached.byClass.get(cls);
  if (labels === undefined) {
    labels = new Set();
    const { map } = ctx.world;
    for (let z = 0; z < map.d; z++) {
      for (let x = 0; x < map.w; x++) labels.add(pathing.labelOf(map.index(x, 0, z), cls)).add(pathing.labelOf(map.index(x, map.h - 1, z), cls));
      for (let y = 1; y < map.h - 1; y++) labels.add(pathing.labelOf(map.index(0, y, z), cls)).add(pathing.labelOf(map.index(map.w - 1, y, z), cls));
    }
    labels.delete(0);
    cached.byClass.set(cls, labels);
  }
  return labels;
}

function classOf(m: EntityId, ctx: TickContext): MovementClass {
  return ctx.world.entities.get(m, C.Motion)?.movementClass ?? 'walker';
}

/** Whether the creature can walk to the edge of the map from where it stands, whatever it makes of doors that are shut and not locked. */
export function hasWayOut(m: EntityId, ctx: TickContext): boolean {
  const pos = positionOf(m, ctx);
  if (pos < 0) return false;
  const cls = classOf(m, ctx);
  return exitLabels(cls, ctx).has(ctx.readers.pathing.labelOf(pos, cls));
}

/** The member is shut in: it does not walk home, and no two days end it. */
export function isShutIn(P: Party, m: EntityId): boolean {
  return P.shutIn?.who.includes(m) === true;
}

/** The hall has given its word, and the creature is on its way out by it (19's traps know: the hall has said where they lie). */
export function underTruce(ctx: Pick<TickContext, 'world'>, H: Hostile | undefined): boolean {
  return H !== undefined && H.quiet === true && H.partyId !== 0 && ctx.world.entities.get(H.partyId, C.Party)?.shutIn?.truce !== undefined;
}

/** What the hall has built that is shut to the class now, each with the tiles beside it a way could go by. */
function worksShut(cls: MovementClass, ctx: TickContext): Work[] {
  if (!ctx.readers.has('14')) return [];
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const { map } = ctx.world;
  const pathing = ctx.readers.pathing;
  const out: Work[] = [];
  const add = (type: string, kind: ShutInFace['kind'], shut: (b: BuildingView) => boolean): void => {
    for (const id of buildings.byType(type)) {
      const b = buildings.get(id);
      if (b === undefined || b.state !== 'built' || !shut(b)) continue;
      const tiles = b.footprint;
      const sides = kind === 'hatch' ? [b.origin, map.below(b.origin)] : tiles.flatMap((t) => [map.offset(t, 0, -1, 0), map.offset(t, -1, 0, 0), map.offset(t, 1, 0, 0), map.offset(t, 0, 1, 0)]);
      out.push({ id, kind, tile: b.origin, tiles, sides: sides.filter((t) => t >= 0 && (kind === 'hatch' || !tiles.includes(t))), stands: [] });
    }
  };
  const blocked = (b: BuildingView): boolean => b.footprint.some((t) => pathing.labelOf(t, cls) === 0);
  add('door', 'door', blocked);
  add('hatch', 'hatch', (b) => buildings.lockedHatchAt(b.origin));
  add('drawbridge', 'bridge', (b) => buildings.mechanismState(b.id) === 'raised');
  add('floodgate_building', 'gate', blocked);
  add('wall', 'wall', (b) => map.hasFlag(b.origin, TileFlag.Constructed) && blocked(b));
  add('fortification', 'wall', (b) => map.hasFlag(b.origin, TileFlag.Constructed) && blocked(b));
  return out;
}

/**
 * The way out of the region `from` stands in through the fewest of the hall's works, and of those by the nearest: its
 * first work, with where to stand at it. Walls are asked only where no door, hatch, bridge or gate serves. Null when
 * no way leads out, or it begins on open ground already.
 */
function wayThrough(from: TileIndex, cls: MovementClass, works: readonly Work[], ctx: TickContext): ShutInFace | null {
  const pathing = ctx.readers.pathing;
  const { map } = ctx.world;
  const home = pathing.labelOf(from, cls);
  const exits = exitLabels(cls, ctx);
  if (home === 0 || exits.has(home)) return null;
  const far = (w: Work): number => chebyshevDist(w.tile, from, map) + Math.abs(map.zOf(w.tile) - map.zOf(from));
  const label = (t: TileIndex): number => pathing.labelOf(t, cls);
  for (const walls of [false, true]) {
    const ask = works.filter((w) => walls || w.kind !== 'wall').sort((a, b) => far(a) - far(b) || a.id - b.id);
    const byTile = new Map<TileIndex, Work>(ask.flatMap((w) => w.tiles.map((t): [TileIndex, Work] => [t, w])));
    const seen = new Set<number>([home]);
    /** Each work the search has come to, with the first of its way. */
    const first = new Map<Work, Work>();
    let frontier: Work[] = ask.filter((w) => w.sides.some((t) => label(t) === home));
    for (const w of frontier) first.set(w, w);
    while (frontier.length > 0) {
      const next: Work[] = [];
      for (const w of frontier) {
        const begun = first.get(w) as Work;
        const labels = new Set(w.sides.map(label));
        if ([...labels].some((l) => exits.has(l))) return { id: begun.id, kind: begun.kind, tile: begun.tile, stands: standsAt(begun, home, cls, ctx) };
        for (const l of labels) {
          if (l === 0 || seen.has(l)) continue;
          seen.add(l);
          for (const o of ask) if (!first.has(o) && o.sides.some((t) => label(t) === l)) { first.set(o, begun); next.push(o); }
        }
        // Behind one work another: a wall two thick, a door before a raised bridge.
        for (const t of w.sides) {
          const o = byTile.get(t);
          if (o !== undefined && !first.has(o)) { first.set(o, begun); next.push(o); }
        }
      }
      frontier = next;
    }
  }
  return null;
}

/** Where the region stands at a work: the tiles beside it, square to it first. */
function standsAt(w: Work, home: number, cls: MovementClass, ctx: TickContext): TileIndex[] {
  const { map } = ctx.world;
  const mine = (t: TileIndex): boolean => t >= 0 && ctx.readers.pathing.labelOf(t, cls) === home;
  const square = w.sides.filter(mine).sort((a, b) => a - b);
  if (w.kind === 'hatch') return square;
  const corners = w.tiles.flatMap((t) => [map.offset(t, -1, -1, 0), map.offset(t, 1, -1, 0), map.offset(t, -1, 1, 0), map.offset(t, 1, 1, 0)]);
  return [...new Set([...square, ...corners.filter((t) => mine(t) && !w.tiles.includes(t)).sort((a, b) => a - b)])];
}

interface SpeciesRow { readonly id: string; readonly flags?: { readonly breaksDoors?: boolean; readonly opensDoors?: boolean } }

function flagsOf(m: EntityId, ctx: TickContext): NonNullable<SpeciesRow['flags']> {
  return ctx.registry.table<SpeciesRow>('creatures').byIndex(ctx.world.entities.get(m, C.Creature)?.species ?? 0)?.flags ?? {};
}

/** Whether a role can open a work: a trollkin a door, a picklock a lock, a ram a door or a wall. */
function opens(role: 'breaker' | 'picklock' | 'ram', w: ShutInFace, ctx: TickContext): boolean {
  if (role === 'breaker') return w.kind === 'door';
  if (role === 'ram') return w.kind === 'door' || (w.kind === 'wall' && RAM_BREAKS.has(typeOf(w.id, ctx)));
  if (w.kind !== 'door' && w.kind !== 'hatch') return false;
  const b = ctx.world.entities.get(w.id, C.Building);
  return b !== undefined && pickTicksOf(b, ctx.registry) > 0;
}

function typeOf(id: EntityId, ctx: TickContext): string {
  return ctx.registry.table<{ id: string }>('buildings').byIndex(ctx.world.entities.get(id, C.Building)?.type ?? -1)?.id ?? '';
}

/** Who of them has which way of opening things: a ram wants its pair. */
function openers(who: readonly EntityId[], ctx: TickContext): Map<'breaker' | 'picklock' | 'ram', EntityId[]> {
  const roles = new Map<'breaker' | 'picklock' | 'ram', EntityId[]>();
  const able = who.filter((m) => standing(ctx.world.entities, m));
  const role = (m: EntityId): string => ctx.world.entities.get(m, C.Hostile)?.role ?? '';
  const ram = able.filter((m) => role(m) === RAM_ROLE);
  if (ram.length >= 2) roles.set('ram', ram);
  const breakers = able.filter((m) => flagsOf(m, ctx).breaksDoors === true && !(ram.length >= 2 && ram.includes(m)));
  if (breakers.length > 0) roles.set('breaker', breakers);
  const pick = able.filter((m) => role(m) === PICKLOCK_ROLE);
  if (pick.length > 0) roles.set('picklock', pick);
  return roles;
}

/** The work before them, and who opens it: by what they have among them if that leads out, else the way they stand at with none. */
function look(S: ShutInState, from: TileIndex, cls: MovementClass, ctx: TickContext): void {
  S.lookedTick = ctx.tick;
  const works = worksShut(cls, ctx);
  const roles = openers(S.who, ctx);
  const able = works.filter((w) => S.given?.includes(w.id) !== true && [...roles.keys()].some((r) => opens(r, w, ctx)));
  const way = able.length === 0 ? null : wayThrough(from, cls, able, ctx);
  const face = way ?? wayThrough(from, cls, works, ctx);
  if (face === null) delete S.face;
  else S.face = face;
  let role: 'breaker' | 'picklock' | 'ram' | undefined;
  if (way !== null) {
    // One a shut door keeps from the face does not count.
    const comes = (m: EntityId): boolean => {
      const at = positionOf(m, ctx);
      return at >= 0 && way.stands.some((t) => ctx.readers.pathing.reachable(at, t, classOf(m, ctx)));
    };
    role = [...roles].find(([r, crew]) => opens(r, way, ctx) && crew.filter(comes).length >= (r === 'ram' ? 2 : 1))?.[0];
  }
  if (role === undefined || way === null) delete S.work;
  else if (S.work?.id !== way.id || S.work.role !== role) S.work = { id: way.id, role, done: 0, since: ctx.tick };
}

/** A captain if one is among them, else the leader, else the first who has words: a trollkin has none. 0: nobody. */
function speaker(P: Party, S: ShutInState, ctx: TickContext): EntityId {
  const speaks = (m: EntityId): boolean => flagsOf(m, ctx).opensDoors === true;
  return [...(P.captainIds ?? []), P.leaderId, ...S.who].find((m) => S.who.includes(m) && speaks(m)) ?? 0;
}

type Said = 'work' | 'fed' | 'cornered' | 'paid' | 'waited' | 'broken' | 'rush' | 'starved' | 'kept';

/** One word to the player on how it stands with them. */
function tell(what: Said, partyId: EntityId, P: Party, S: ShutInState, ctx: TickContext, more: Readonly<Record<string, unknown>> = {}): void {
  ctx.emit({ type: 'RaidersShutIn', partyId, what, purpose: P.purpose, count: S.who.length, tile: S.face?.tile ?? S.at ?? -1, ...faceFacts(S, ctx), ...more });
}

/** What they stand at, for the words. */
function faceFacts(S: ShutInState, ctx: TickContext): { kind: string; buildingId: EntityId; material: string } {
  const b = S.face === undefined ? undefined : ctx.world.entities.get(S.face.id, C.Building);
  return { kind: S.face?.kind ?? '', buildingId: S.face?.id ?? 0, material: b === undefined ? '' : ctx.registry.table<{ id: string }>('materials').byIndex(b.material)?.id ?? '' };
}

/**
 * Each think of a party on its way home, before its two days are counted: who of it has no way out for the hall's own
 * works, and how it stands with them. True when some are shut in.
 */
export function shutInThink(partyId: EntityId, P: Party, ctx: TickContext): boolean {
  if (!HOMEWARD.has(P.purpose)) return false;
  const { entities } = ctx.world;
  const pathing = ctx.readers.pathing;
  const caught = P.members.filter((m) => {
    if (!entities.alive(m) || (entities.get(m, C.Creature)?.cagedIn ?? 0) !== 0 || entities.get(m, C.Body)?.conscious === false) return false;
    const H = entities.get(m, C.Hostile);
    if (H === undefined || H.leftBehind !== undefined || H.role === ENGINE_ROLE || hasWayOut(m, ctx)) return false;
    const at = positionOf(m, ctx);
    if (at < 0 || pathing.labelOf(at, classOf(m, ctx)) === 0) return false;
    const over = wayBackOver(m, P, at, ctx);
    return over === 0 || !exitLabels('walker', ctx).has(over);
  });
  const freed = P.shutIn?.who.filter((m) => entities.alive(m) && (entities.get(m, C.Creature)?.cagedIn ?? 0) === 0 && entities.get(m, C.Body)?.conscious !== false && !caught.includes(m)) ?? [];
  if (freed.length > 0) wayOpens(partyId, P, P.shutIn as ShutInState, freed, ctx);
  if (caught.length === 0) {
    if (P.shutIn !== undefined) letGo(P.shutIn);
    return false;
  }
  const S = (P.shutIn ??= { since: ctx.tick, who: [], lookedTick: -SHUT_IN_LOOK_TICKS });
  const began = S.who.length === 0;
  const same = caught.length === S.who.length && caught.every((m, i) => S.who[i] === m);
  S.who = caught;
  const walkers = caught.filter((m) => classOf(m, ctx) === 'walker');
  const cls: MovementClass = walkers.length > 0 ? 'walker' : classOf(caught[0] as EntityId, ctx);
  const chief = caught.includes(P.leaderId) && classOf(P.leaderId, ctx) === cls ? P.leaderId : (walkers[0] ?? caught[0]) as EntityId;
  if (!same || ctx.tick - S.lookedTick >= SHUT_IN_LOOK_TICKS || (S.face !== undefined && !entities.alive(S.face.id))) look(S, positionOf(chief, ctx), cls, ctx);
  if (S.face === undefined) {
    // Rock, water or a fault: the two days of § Retreat, and what they took stays where they stood.
    letGo(S);
    if (!began) P.stateSince = ctx.tick;
    return false;
  }
  S.at = positionOf(chief, ctx);
  P.goalTile = S.face.stands[0] ?? S.at;
  for (const m of caught) {
    const H = entities.get(m, C.Hostile) as Hostile;
    if (began) ctx.world.services.movement?.stopWalking(m);
    delete H.retreat;
    // At a shut door nobody stays hidden.
    if (H.stealthed) { H.stealthed = false; H.spotted = true; }
    // A captain who came to call somebody out goes home in peace (§ What an old hall is worth): the shut gate ends that.
    if (S.truce !== undefined) H.quiet = true;
    else delete H.quiet;
  }
  if (S.work !== undefined) {
    if (ctx.tick - S.work.since >= SHUT_IN_WORK_DAYS * TICKS_PER_DAY) {
      (S.given ??= []).push(S.work.id);
      look(S, S.at, cls, ctx);
    } else if (S.told !== S.work.id) {
      S.told = S.work.id;
      tell('work', partyId, P, S, ctx, { by: S.work.role });
    }
  } else if (S.cornered !== true) {
    S.cornered = true;
    tell('cornered', partyId, P, S, ctx, { loot: lootCount(P, ctx) });
  }
  return goHungry(partyId, P, S, ctx);
}

/** What those shut in have in hand of the hall's, in units. */
function lootCount(P: Party, ctx: TickContext): number {
  return P.loot.reduce((n, id) => {
    const item = ctx.world.entities.get(id, C.Item);
    return item !== undefined && P.shutIn?.who.includes(item.carriedBy) === true ? n + item.count : n;
  }, 0);
}

/** The days they have been shut in without food. False when none is shut in any more. */
function goHungry(partyId: EntityId, P: Party, S: ShutInState, ctx: TickContext): boolean {
  const days = Math.floor((ctx.tick - S.since) / TICKS_PER_DAY);
  const newDay = days > (S.day ?? 0);
  if (newDay && eats(partyId, P, S, ctx)) return true;
  S.day = days;
  if (S.truce !== undefined && ctx.tick - S.truce >= SHUT_IN_TRUCE_TICKS) {
    // A yes and a door that stays shut: they wait on it no longer.
    endTruce(P, S, ctx);
    S.offer = 'no';
    tell('waited', partyId, P, S, ctx);
  }
  if (S.truce !== undefined) return true;
  if (S.work === undefined && S.offer === undefined && days >= SHUT_IN_OFFER_DAYS && S.rush === undefined) {
    const id = speaker(P, S, ctx);
    if (id !== 0) {
      S.offer = 'open';
      ctx.emit({ type: 'RaidersOffer', partyId, id, tile: positionOf(id, ctx), purpose: P.purpose, count: S.who.length, loot: lootCount(P, ctx), ...faceFacts(S, ctx) });
    }
  }
  if (days >= SHUT_IN_END_DAYS) return starve(partyId, P, S, ctx);
  if (!newDay || days < SHUT_IN_WEAK_DAYS) return true;
  const worse = days - SHUT_IN_WEAK_DAYS + 1;
  for (const m of S.who) {
    addEffect(ctx.world.entities, m, { kind: 'numb', value: Math.min(100, SHUT_IN_NUMB * worse), until: ctx.tick + TICKS_PER_DAY, sourceId: partyId });
    addEffect(ctx.world.entities, m, { kind: 'slow', value: Math.min(45, SHUT_IN_SLOW * worse), until: ctx.tick + TICKS_PER_DAY, sourceId: partyId }, ctx.registry);
  }
  if (S.work !== undefined) return true;
  if (S.rush === undefined && giveUp(partyId, P, S, ctx)) {
    if (S.who.length === 0) return false;
  }
  if (days >= SHUT_IN_RUSH_DAYS && S.rush === undefined && S.face?.kind === 'door') {
    // The last rush: nobody runs well with his arms full.
    S.rush = ctx.tick;
    for (const m of S.who) layDown(m, P, ctx);
    tell('rush', partyId, P, S, ctx);
  }
  return true;
}

/** Shut in with the hall's food, they eat of it once a day, one thing each, and that day is no hungry one: `SHUT_IN_FED_DAYS` in all. */
function eats(partyId: EntityId, P: Party, S: ShutInState, ctx: TickContext): boolean {
  if ((S.fed ?? 0) >= SHUT_IN_FED_DAYS || S.at === undefined || !ctx.readers.has('13')) return false;
  const stock = ctx.readers.of<ItemsReader>('13');
  let eaten = 0;
  for (const m of S.who) {
    const food = stock.findItem({ edible: true }, positionOf(m, ctx), classOf(m, ctx), { reservable: true });
    if (food === 0) break;
    ctx.world.services.items?.consume(food, 1);
    eaten += 1;
  }
  if (eaten === 0) return false;
  S.fed = (S.fed ?? 0) + 1;
  S.since += TICKS_PER_DAY;
  tell('fed', partyId, P, S, ctx, { loot: eaten });
  return true;
}

/** What of the hall's the member holds lies where it stands. */
function layDown(m: EntityId, P: Party, ctx: TickContext): void {
  const pos = positionOf(m, ctx);
  if (pos < 0) return;
  dropLoot(m, P, pos, ctx);
  releaseStolenAnimals(m, pos, P, ctx);
}

/** Day by day one of them has had enough, the captain never while there is another: with an empty cage in stock he is let out by himself, and sits in it. True when one did. */
function giveUp(partyId: EntityId, P: Party, S: ShutInState, ctx: TickContext): boolean {
  const { entities, services } = ctx.world;
  if (!ctx.readers.has('13') || services.items?.setOccupant === undefined) return false;
  const fits = S.who.filter((m) => flagsOf(m, ctx).opensDoors === true && (entities.get(m, C.Creature)?.sizeClass ?? Infinity) <= CAGE_MAX_SIZE);
  const chief = (m: EntityId): boolean => m === P.leaderId || P.captainIds?.includes(m) === true;
  const m = fits.filter((id) => !chief(id)).at(-1) ?? (S.who.length === 1 ? fits[0] : undefined);
  if (m === undefined) return false;
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  // A cage in the hall's reach, counted from its hearth.
  const from = goalStands(hearthGoalTarget(P.goalTile, buildings, ctx), ctx.world.map).find((t) => ctx.readers.pathing.labelOf(t, 'walker') !== 0) ?? P.goalTile;
  const cage = ctx.readers.of<ItemsReader>('13').findItem({ type: ctx.registry.table<{ id: string }>('items').index('cage'), unoccupied: true, noArt: true },
    from, 'walker', { reservable: true });
  if (cage === 0) return false;
  layDown(m, P, ctx);
  const pos = positionOf(m, ctx);
  const creature = entities.get(m, C.Creature);
  const H = entities.get(m, C.Hostile);
  if (creature === undefined || H === undefined || pos < 0) return false;
  services.combat?.clearTarget(m);
  services.movement?.stopWalking(m);
  services.spatial?.remove(m, pos);
  entities.remove(m, C.Position);
  entities.add(m, C.Creature, { ...creature, cagedIn: cage });
  services.items.setOccupant(cage, m);
  S.who = S.who.filter((id) => id !== m);
  countCasualty(P, H, 'caged', ctx.tick);
  ctx.emit({ type: 'CreatureCaged', creatureId: m, cageItemId: cage, yielded: true });
  checkPartyCasualties(partyId, P, ctx);
  return true;
}

/** The hunger ends it: those who are left die where they stand, told in one line. */
function starve(partyId: EntityId, P: Party, S: ShutInState, ctx: TickContext): boolean {
  for (const m of S.who) layDown(m, P, ctx);
  tell('starved', partyId, P, S, ctx);
  for (const m of S.who) killCreature(ctx, m, 'starvation');
  return true;
}

function endTruce(P: Party, S: ShutInState, ctx: TickContext): void {
  delete S.truce;
  for (const m of P.members) {
    const H = ctx.world.entities.get(m, C.Hostile);
    if (H?.quiet === true) delete H.quiet;
  }
}

/** The way out is open: by the hall's word they lay down what they took and their arms, and go; else they run for it with what they hold. */
function wayOpens(partyId: EntityId, P: Party, S: ShutInState, who: readonly EntityId[], ctx: TickContext): void {
  const { entities, services } = ctx.world;
  P.stateSince = ctx.tick;
  if (S.truce === undefined) return;
  const held = lootCount(P, ctx);
  let arms = 0;
  for (const m of who) {
    layDown(m, P, ctx);
    const equip = entities.get(m, C.Equipment);
    const pos = positionOf(m, ctx);
    if (equip === undefined || pos < 0) continue;
    for (const slot of ['weapon', 'shield'] as const) {
      const itemId = equip[slot];
      if (itemId === 0 || !entities.has(itemId, C.Item)) continue;
      equip[slot] = 0;
      services.items?.setOwner(itemId, 0);
      services.items?.dropAt(itemId, pos);
      arms += 1;
    }
  }
  S.paid = true;
  P.outcome = 'withdrew';
  tell('paid', partyId, P, S, ctx, { count: who.length, loot: held - lootCount(P, ctx), arms });
}

function letGo(S: ShutInState): void {
  S.who = [];
  delete S.work;
  delete S.face;
  delete S.cornered;
}

/** The party is off the map: the hall that kept its word is named for it. */
export function wordKept(partyId: EntityId, P: Party, ctx: TickContext): void {
  const S = P.shutIn;
  if (S?.paid === true && S.truce !== undefined && (P.despawnedCount ?? 0) > 0) tell('kept', partyId, P, { ...S, who: [] }, ctx, { count: P.despawnedCount });
}

/** One of the hall struck one of a party it had given its word: the word is broken. */
export function truceStruck(ctx: TickContext, defender: EntityId, attacker: EntityId): void {
  const { entities } = ctx.world;
  const H = entities.get(defender, C.Hostile);
  if (!underTruce(ctx, H) || entities.get(attacker, C.Creature)?.faction !== 'fortress') return;
  const partyId = (H as Hostile).partyId;
  const P = entities.get(partyId, C.Party) as Party;
  const S = P.shutIn as ShutInState;
  endTruce(P, S, ctx);
  if (S.offer === 'yes') S.offer = 'no';
  tell('broken', partyId, P, S, ctx);
}

/** The offer that stands, and what the hall may still say to it: until the way is open or they rush the door. */
export function offerStands(P: Party, tick: Tick): boolean {
  const S = P.shutIn;
  return S?.offer !== undefined && S.who.length > 0 && S.rush === undefined && (S.word === undefined || tick - S.word < SHUT_IN_TRUCE_TICKS);
}

/** The player's answer. */
export function answerOffer(P: Party, yes: boolean, ctx: TickContext): void {
  const S = P.shutIn as ShutInState;
  S.offer = yes ? 'yes' : 'no';
  if (!yes) return endTruce(P, S, ctx);
  // The day they wait on it is counted from the first yes: a word given and taken back buys no time.
  S.truce = S.word ??= ctx.tick;
  for (const m of S.who) {
    const H = ctx.world.entities.get(m, C.Hostile);
    if (H !== undefined) H.quiet = true;
    ctx.world.services.combat?.clearTarget(m);
  }
}

/** One shut in, with nobody to fight in reach: it works at the way out, or stands before it. */
export function shutInStep(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): void {
  const S = P.shutIn;
  const face = S?.face;
  if (S === undefined || face === undefined) return;
  const movement = ctx.world.services.movement;
  const { map } = ctx.world;
  const crew = S.work === undefined ? undefined : openers(S.who, ctx).get(S.work.role);
  const strikes = S.rush !== undefined && S.truce === undefined && face.kind === 'door';
  H.behaviorState = S.truce !== undefined ? 'truce' : crew?.includes(m) === true || strikes ? 'breakout' : 'cornered';
  if (S.truce === undefined && (crew?.includes(m) === true || strikes)) {
    const beside = (t: TileIndex): boolean => t >= 0 && (face.stands.includes(t) || (map.zOf(t) === map.zOf(face.tile) && chebyshevDist(t, face.tile, map) <= 1 && t !== face.tile));
    if (!beside(pos)) {
      const cls = classOf(m, ctx);
      const stands = face.stands.filter((t) => ctx.readers.pathing.reachable(pos, t, cls));
      const at = stands[(crew ?? S.who).indexOf(m) % Math.max(1, stands.length)];
      H.breakingDoorId = 0;
      if (at !== undefined) movement?.walkTo(m, at, 'combat', ctx);
      return;
    }
    if (S.work?.role === 'picklock' && !strikes) {
      const b = ctx.world.entities.get(face.id, C.Building);
      S.work.done += 1;
      if (b === undefined || S.work.done < pickTicksOf(b, ctx.registry)) return;
      ctx.emit({ type: 'LockPicked', partyId: H.partyId, id: m, doorId: face.id, tile: face.tile, kind: face.kind === 'hatch' ? 'hatch' : 'door',
        material: ctx.registry.table<{ id: string }>('materials').byIndex(b.material)?.id ?? '' });
      delete S.work;
      return;
    }
    H.breakingDoorId = face.id;
    if (S.work?.role === 'ram' && !strikes) {
      // A ram is swung by two.
      if (m === crew?.[0] && crew.every((id) => beside(positionOf(id, ctx)))) ctx.emit({ type: 'DoorBreakAttempt', id: m, doorId: face.id, ram: true });
    } else if (!strikes || S.who.filter((id) => beside(positionOf(id, ctx))).indexOf(m) < 2) {
      // The rush: there is room for two at a door.
      ctx.emit({ type: 'DoorBreakAttempt', id: m, doorId: face.id });
    }
    return;
  }
  const spot = m === P.leaderId ? P.goalTile : loiterSpot(m, P, pos, ctx);
  if (spot >= 0 && spot !== pos && ctx.readers.pathing.reachable(pos, spot, classOf(m, ctx))) movement?.walkTo(m, spot, 'combat', ctx);
}

/**
 * § Loiter: a party with no way on to its goal and none home, for the hall's own works, and nobody who opens things: caught
 * between two gates, it turns home at once, and so is at bay.
 */
export function shutBetween(P: Party, alive: readonly EntityId[], ctx: TickContext): boolean {
  if (P.goalUnreachable !== true || !HOMEWARD.has(P.purpose) || ctx.tick - P.stateSince < SHUT_IN_LOOK_TICKS || alive.some((m) => hasWayOut(m, ctx))) return false;
  if ((P.breakers?.length ?? 0) > 0 || openers(alive, ctx).size > 0) return false;
  const at = positionOf(P.leaderId, ctx);
  const cls = classOf(P.leaderId, ctx);
  return at >= 0 && wayThrough(at, cls, worksShut(cls, ctx), ctx) !== null;
}
