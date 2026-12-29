/**
 * From the order to the count at the gate: `02-systems/27-sorties.md` § The muster, § The road, § Coming home.
 * One raid at a time walks through the states of a {@link Sortie}; the walking is 10's and 08's, who ask
 * {@link Road.marchTile} where one of the party is called to. The fight itself is behind {@link SortiePort}.
 */

import { C, type Body } from '@core/components';
import type { RejectReason } from '@core/command-types';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { pocketClock, type CrossingRow, type PocketInput, type PocketResult, type PocketTaking } from '@core/pocket';
import { TileFlag } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { Civ, Edge, EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { talkedTogether } from '@systems/dwarves/ties';
import { INFECTION_PERMILLE } from '@systems/health/constants';
import { killCreature } from '@systems/health/tick';
import { exposed } from '@systems/health/wounds';
import { CRITICAL, WANT } from '@systems/dwarves/needs';
import type { ItemsReader } from '@systems/items/reader';
import type { ItemFilter } from '@systems/items/search';
import type { JobsReader } from '@systems/jobs';
import { ARRIVAL_SPREAD } from '@systems/threats/constants';
import { findEdgeTiles } from '@systems/threats/parties';
import type { ThreatsReader } from '@systems/threats/reader';
import type { Way } from '@systems/worldgen';
import { carriedBy, clothesOf, heldBy, revived, stepOff, stepOn, writeThings } from './away';
import {
  CALL_IN_CLEAR, COME_IN_TICKS, EMPTY_FOR_GOOD, FALLEN_DAYS, LOST_DAYS, MARCH_DAYS, MUSTER_DAYS, MUSTER_LOOK_TICKS, MUSTER_NEAR, MUSTER_NEAR_LEVELS, MUSTER_NEEDS, MUSTER_REACH, MUSTER_SPARE, MUSTER_WAIT_DAYS, OVERDUE_DAYS, ROAD_INFECTION_ROLLS, RUNNER_DAYS_AHEAD, RUNNER_MIN_ROAD, SEAL_TICKS, SORTIE_MIN_FIGHTERS, STRAY_DAYS,
} from './constants';
import type { Captivity } from './held';
import type { LostThing } from './grudge-things';
import type { GrudgeBook, LostDwarf } from './grudge';
import type { Holders } from './holders';
import { goodWorth, type HeldGood } from './holds';
import { HOLD, meansFor, meansTaken, theirs } from './hold';
import { comesOnARope, emptyCages, layNew, layTakings } from './loot';
import type { CallIn, MissingWhy, Muster, SortieOutcome } from './order';
import type { Fight, SortiePort } from './port';
import { carries, DRINK, drinksFor, foesAtTheEdge, FOOD, hostileParties, lairBeast, mealsFor, staysHome, threatNear, tripDays } from './rules';
import { RESTLESS } from './fight';
import type { CancelWhy, Fallen, HeardPlace, Sortie } from './state';
import { placeKind } from './tables';

/** What the road asks of the system that owns the raids. */
export interface RoadHost {
  place(key: string): HeardPlace;
  holders(place: HeardPlace, tick: Tick): readonly Holders[];
  /** The trading people whose settlement it is; undefined for any other place. */
  people(place: HeardPlace): Civ | undefined;
  /** The way the place lies, on the world's map. */
  way(place: HeardPlace): Way;
  readonly seaEdges: readonly Edge[];
  /** The place is a lair whose beast is at the hall, or on its way home from it. */
  isOut(place: HeardPlace, tick: Tick): boolean;
  readonly port: SortiePort | null;
  /** The scouts' report. */
  scouted(place: HeardPlace, ctx: TickContext): void;
  readonly rng: RngStream;
  readonly captivity: Captivity;
  /** What was left there is written in it, and what lay there and came home is struck from it. */
  readonly book: GrudgeBook;
  /** The hall is told of it: the tale is written, and the fight put by. */
  tell(s: Sortie, ctx: TickContext): void;
}

/** What the look at a muster reads. */
type Hall = Pick<TickContext, 'world' | 'readers' | 'registry' | 'tick'>;

/** These do not come however long the others wait: when nobody else is missing, the player is asked at once. */
const NEVER_COMES: readonly MissingWhy[] = ['dead', 'child', 'hurt', 'mood', 'idea', 'caged', 'away'];

const EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];

/** Everybody and every animal of a raid, ascending. */
const allOf = (s: Sortie): EntityId[] => [...s.members, ...s.hands, ...s.beasts].sort((a, b) => a - b);
const peopleOf = (s: Sortie): EntityId[] => [...s.members, ...s.hands].sort((a, b) => a - b);

/** How a raid ended, whether or not the hall has been told; nobody there: it was empty; `dead_lie`: nobody stands there, but of the dead some whom nobody struck down lie there still. */
export const outcomeOf = (s: Sortie): SortieOutcome => {
  if (s.order.way === 'scout') return 'looked';
  if (s.result === undefined) return 'empty';
  if (s.result.outcome !== 'won') return s.result.outcome;
  return nobodyThere(s.result) ? 'empty' : stillThere(s.result) > 0 ? 'dead_lie' : 'won';
};

/** How many of the dead nobody struck down: the sunrise laid them down again, or they never rose. */
const stillThere = (result: PocketResult): number => (result.holders.waiting ?? 0) + (result.moments.some((m) => m.kind === 'laid') ? result.holders.standing : 0);

/** Nobody held the place that day, nor lay there to rise. */
const nobodyThere = (result: PocketResult): boolean => result.holders.came === 0 && (result.holders.waiting ?? 0) === 0;

/** The fewest who set out: one scout, or two fighters. */
export const leastOf = (s: { readonly order: Pick<Sortie['order'], 'way'> }): number => (s.order.way === 'scout' ? 1 : SORTIE_MIN_FIGHTERS);

/** The dwarves of it who came away. */
const awayAgain = (s: Sortie): readonly EntityId[] => s.result?.home ?? peopleOf(s);

/** The dwarves of it who did not: the dead, and those left where beasts hold the ground. */
const fallenOf = (result: PocketResult | undefined): EntityId[] =>
  result === undefined ? [] : [...result.dead.map((d) => d.id), ...result.left.map((d) => d.id)].sort((a, b) => a - b);

/** Those a people kept. */
const takenOf = (result: PocketResult | undefined): EntityId[] => (result?.taken ?? []).map((t) => t.id);
/** What they went for and brought: the first good the order names that came home, by the id it names it by; '' for none. */
const soughtOf = (s: Sortie, takings: readonly PocketTaking[]): string => s.order.first.find((id) => takings.some((t) => t.good === id || t.material === id)) ?? '';

const rowOf = (result: PocketResult | undefined, id: EntityId): CrossingRow | undefined => result?.back.find((r) => r.id === id);

/** § What each people does back, *The dead*: others take the place of those who fell; of the restless dead nobody does. */
function fallenThere(slain: PocketResult['slain'], tick: Tick): Fallen[] {
  const rows = (some: PocketResult['slain'], until: Tick): Fallen[] => (some.length === 0 ? [] : [{ from: tick, until, slain: some.map((r) => ({ ...r })) }]);
  return [...rows(slain.filter((r) => r.species !== RESTLESS), tick + FALLEN_DAYS * TICKS_PER_DAY), ...rows(slain.filter((r) => r.species === RESTLESS), tick + EMPTY_FOR_GOOD * TICKS_PER_YEAR)];
}

/** What a fight left of a place's goods, and what came to them since the party went: `went` as it lay then, `now` as the hall has it written. */
function sinceThen(went: readonly HeldGood[] | undefined, now: readonly HeldGood[], left: readonly HeldGood[]): readonly HeldGood[] {
  const old = went ?? [];
  return [...left.map((g, k) => { const more = (now[k]?.count ?? 0) - (old[k]?.count ?? 0); return more > 0 ? { ...g, count: g.count + more } : g; }), ...now.slice(old.length)];
}

export class Road {
  private readonly host: RoadHost;
  /** The fight under way: worked out again from its record after a load, so it is in no save. */
  private fight: { readonly of: number; readonly run: Fight; ran: number } | null = null;
  /** § The grudge book: what the raid that is being settled leaves behind. */
  private left: { readonly things: LostThing[]; readonly dead: LostDwarf[] } = { things: [], dead: [] };

  constructor(host: RoadHost) {
    this.host = host;
  }

  /** A load: nothing here outlives it. */
  forget(): void {
    this.fight = null;
  }

  // ---------- the call ----------

  /** Where one of the party is called to, or -1: its place at the muster, at the map's edge, or at the depot when they are home. */
  marchTile(s: Sortie | undefined, id: EntityId): TileIndex {
    return s?.stands?.find(([who]) => who === id)?.[1] ?? -1;
  }

  /** The order is given: call them to the depot, or to the wagon where there is none. */
  muster(s: Sortie, ctx: TickContext): void {
    s.since = ctx.tick;
    this.callTo(s, this.gathering(ctx, this.tileOf(ctx, s.members[0] ?? 0)), allOf(s), ctx);
    ctx.emit({ type: 'SortieMustering', sortieId: s.id, place: s.order.place, way: s.order.way, members: [...s.members], hands: [...s.hands], beasts: [...s.beasts] });
  }

  /** `missing`: for whom the others waited in vain. */
  cancel(s: Sortie, why: CancelWhy, ctx: TickContext, missing: Muster['missing'] = []): void {
    s.state = 'cancelled';
    delete s.stands;
    delete s.gathered;
    delete s.asked;
    delete s.until;
    ctx.emit({ type: 'SortieCancelled', sortieId: s.id, place: s.order.place, why, missing: missing.map((m) => m.id) });
  }

  /** § The muster: what one who is called sees to before setting out, a need from its mark on; null for one who is not called. */
  marks(s: Sortie | undefined, id: EntityId): Readonly<Record<'thirst' | 'hunger' | 'rest', number>> | null {
    if (s === undefined || s.state !== 'mustering' || s.gathered?.includes(id) === true || this.marchTile(s, id) < 0) return null;
    return MUSTER_NEEDS;
  }

  /**
   * § The muster, *Who waits*: the marks from which one who has come to the depot, or is out of doors on the way to the
   * edge or there, eats and drinks of what is brought out for the road, and lies down where he is; null for any other.
   */
  campMarks(s: Sortie | undefined, id: EntityId, ctx: Pick<TickContext, 'world'>): Readonly<Record<'thirst' | 'hunger' | 'rest', number>> | null {
    if (s === undefined || (s.state !== 'mustering' && s.state !== 'leaving') || this.marchTile(s, id) < 0) return null;
    const waits = this.isNear(s, id, ctx) && (this.atPlace(s, id, ctx) || s.gathered?.includes(id) === true);
    const { map } = ctx.world;
    if (!waits && (s.state === 'mustering' || !map.hasFlag(this.tileOf(ctx, id), TileFlag.Outdoor))) return null;
    return { thirst: WANT.thirst, hunger: WANT.hunger, rest: waits ? WANT.rest : CRITICAL.rest as number };
  }

  /** Who of the party stands where it is called to, and why the others do not; undefined when nobody is called. */
  atMuster(s: Sortie, ctx: Hall): Muster | undefined {
    if (s.state !== 'mustering' && s.state !== 'leaving') return undefined;
    const here: EntityId[] = [];
    const missing: Muster['missing'][number][] = [];
    for (const id of allOf(s)) {
      if (ctx.world.entities.alive(id) && this.isHere(s, id, ctx)) here.push(id);
      else missing.push({ id, why: this.whyMissing(s, id, ctx), ...(s.gathered?.includes(id) === true ? { came: true } : {}) });
    }
    return { here, missing, ...(s.asked === undefined ? {} : { asks: s.asked + MUSTER_WAIT_DAYS * TICKS_PER_DAY }) };
  }

  private whyMissing(s: Sortie, id: EntityId, ctx: Hall): MissingWhy {
    const { entities } = ctx.world;
    if (!entities.alive(id)) return 'dead';
    if (s.beasts.includes(id)) return carries({ entities, registry: ctx.registry, tick: ctx.tick }, id) > 0 ? 'walks' : 'hurt';
    const stays = staysHome({ entities, readers: ctx.readers }, id);
    if (stays !== null) return stays;
    const brain = entities.get(id, C.Brain);
    switch (brain?.behavior) {
      case 'march': return 'walks';
      case 'need': return brain.activity === 'sleep' ? 'sleeps' : brain.activity === 'hunger' ? 'eats' : brain.activity === 'thirst' ? 'drinks' : 'busy';
      case 'patient': return 'hurt';
      case 'retreat': return 'shelter';
      case 'flee': return 'foe';
      // One who stands his watch comes at the next look; one who has a foe before him fights it first.
      case 'duty': return ctx.readers.of<CombatReader>('16').targetOf(id) !== 0 ? 'foe' : 'busy';
      case 'idle': return brain.activity === 'Fighting' ? 'foe' : 'busy';
      case 'work': case 'social': case undefined: return 'busy';
    }
  }

  /** § The muster: the player's word to a party that somebody is missing from. `without`: whom the player has agreed to leave at home. */
  answer(s: Sortie, answer: unknown, without: readonly EntityId[], ctx: TickContext): RejectReason | null {
    if (answer !== 'go' && answer !== 'wait') return 'bad_setting';
    const muster = this.atMuster(s, ctx);
    if (muster === undefined || s.asked === undefined) return 'precondition_failed';
    if (answer === 'wait') {
      delete s.asked;
      s.until = ctx.tick + MUSTER_WAIT_DAYS * TICKS_PER_DAY;
      return null;
    }
    const missing = muster.missing.map((m) => m.id);
    // Somebody has turned away since the player was told: it is another party, and another question.
    if (missing.some((id) => !without.includes(id))) return 'precondition_failed';
    if (s.members.filter((id) => !missing.includes(id)).length < leastOf(s)) return 'too_few';
    this.leaveAtHome(s, missing, ctx);
    delete s.asked;
    delete s.until;
    return null;
  }

  /** They are out of it, and the log names them when the others leave. */
  private leaveAtHome(s: Sortie, missing: readonly EntityId[], ctx: TickContext): void {
    const go = (ids: readonly EntityId[]): EntityId[] => ids.filter((id) => !missing.includes(id));
    s.members = go(s.members);
    s.hands = go(s.hands);
    s.beasts = go(s.beasts);
    s.stands = (s.stands ?? []).filter(([id]) => !missing.includes(id));
    const stayed = [...(s.stayed ?? []), ...missing.filter((id) => ctx.world.entities.alive(id))];
    if (stayed.length > 0) s.stayed = stayed.sort((a, b) => a - b);
  }

  /** § The muster, *One in six*: so few are missing that the others go without them, of all who were ordered. */
  private spares(s: Sortie, missing: Muster['missing']): boolean {
    if (s.order.way === 'scout') return false;
    const gone = missing.length + (s.stayed ?? []).length;
    const ordered = allOf(s).length + (s.stayed ?? []).length;
    return gone * MUSTER_SPARE <= ordered && s.members.filter((id) => !missing.some((m) => m.id === id)).length >= leastOf(s);
  }

  tick(s: Sortie, ctx: TickContext): void {
    if (s.state === 'away' || s.state === 'waiting') this.away(s, ctx);
    else if ((ctx.tick - s.since) % MUSTER_LOOK_TICKS === 0) this.gather(s, ctx);
  }

  // ---------- on the map ----------

  /** Whether a raid that is on its way home has left nobody standing in a place, though the hall has not heard of it yet: nothing is brought there any more. */
  emptied(s: Sortie | undefined, key: string, tick: Tick): boolean {
    const { result } = s ?? {};
    if (s === undefined || result === undefined || s.order.place !== key || s.told !== undefined) return false;
    return tick >= (s.left as Tick) + tripDays(this.host.place(key).travel).out * TICKS_PER_DAY && result.holders.came > 0 && result.holders.standing === 0 && (result.holders.waiting ?? 0) === 0;
  }

  /** The muster, the march to the edge, and the walk home from it: each is over when all are there, or its days are. */
  private gather(s: Sortie, ctx: TickContext): void {
    const up = s.until ?? s.since + (s.state === 'mustering' ? MUSTER_DAYS : MARCH_DAYS) * TICKS_PER_DAY;
    if (s.state === 'returning') {
      if (ctx.tick < up && (s.stands ?? []).some(([id]) => ctx.world.entities.alive(id) && !this.isHere(s, id, ctx))) return;
      s.state = 'home';
      delete s.stands;
      return;
    }
    if (threatNear(ctx.readers, ctx.tick, lairBeast(this.host.place(s.order.place))) !== undefined) { this.cancel(s, 'threat', ctx); return; }
    const dismissed = this.dismissed(s, ctx);
    if (s.members.length < leastOf(s)) { this.cancel(s, 'too_few', ctx, dismissed.map((id) => ({ id, why: 'busy' }))); return; }
    const come = allOf(s).filter((id) => s.gathered?.includes(id) === true || (ctx.world.entities.alive(id) && this.arrives(s, id, ctx)));
    if (come.length > (s.gathered?.length ?? 0)) s.gathered = come;
    const { here, missing } = this.atMuster(s, ctx) as Muster;
    const due = ctx.tick >= up || (s.until === undefined && missing.every((m) => NEVER_COMES.includes(m.why)));
    if (missing.length > 0 && due && this.spares(s, missing)) this.leaveAtHome(s, missing.map((m) => m.id), ctx);
    else if (missing.length > 0) {
      // Nobody leaves without who is missing but by the player's word; where no word comes, the raid is called off.
      if (s.asked !== undefined) {
        if (ctx.tick >= s.asked + MUSTER_WAIT_DAYS * TICKS_PER_DAY) this.cancel(s, 'too_few', ctx, missing);
      } else if (due) {
        s.asked = ctx.tick;
        ctx.emit({ type: 'SortieShort', sortieId: s.id, place: s.order.place, here, missing: missing.map((m) => m.id), until: ctx.tick + MUSTER_WAIT_DAYS * TICKS_PER_DAY });
      }
      return;
    }
    delete s.asked;
    delete s.until;
    delete s.gathered;
    if (s.state === 'leaving') { this.leave(s, ctx); return; }
    const gate = this.gate(s, this.tileOf(ctx, s.members[0] as EntityId), ctx);
    if (gate < 0) { this.cancel(s, 'no_way', ctx); return; }
    s.state = 'leaving';
    s.since = ctx.tick;
    s.gate = gate;
    this.callTo(s, gate, allOf(s), ctx);
  }

  /** § The muster: whom the player has taken out of the squads that go, since he ordered it, stays at home. The dead are missing. */
  private dismissed(s: Sortie, ctx: TickContext): EntityId[] {
    if (s.order.way === 'scout') return [];
    const { entities } = ctx.world;
    const theirs = new Set(s.order.squads.flatMap((id) => entities.get(id, C.Squad)?.members ?? []));
    const out = s.members.filter((id) => entities.alive(id) && !theirs.has(id));
    if (out.length === 0) return out;
    s.members = s.members.filter((id) => !out.includes(id));
    s.stands = (s.stands ?? []).filter(([id]) => !out.includes(id));
    s.stayed = [...(s.stayed ?? []), ...out].sort((a, b) => a - b);
    return out;
  }

  /** Whether one of the party stands or lies where it is called to. */
  atPlace(s: Sortie | undefined, id: EntityId, ctx: Pick<TickContext, 'world'>): boolean {
    const { map } = ctx.world;
    const at = this.tileOf(ctx, id);
    const to = this.marchTile(s, id);
    return at >= 0 && to >= 0 && Math.max(Math.abs(map.xOf(at) - map.xOf(to)), Math.abs(map.yOf(at) - map.yOf(to))) <= MUSTER_REACH && map.zOf(at) === map.zOf(to);
  }

  /** Whether one of the party is about its place: near enough to step off with the others. */
  private isNear(s: Sortie, id: EntityId, ctx: Pick<TickContext, 'world'>): boolean {
    const { map } = ctx.world;
    const at = this.tileOf(ctx, id);
    const to = this.marchTile(s, id);
    return at >= 0 && to >= 0 && Math.max(Math.abs(map.xOf(at) - map.xOf(to)), Math.abs(map.yOf(at) - map.yOf(to))) <= MUSTER_NEAR && Math.abs(map.zOf(at) - map.zOf(to)) <= MUSTER_NEAR_LEVELS;
  }

  /** The party has set out for the edge, and he is not about his place there yet. */
  rises(s: Sortie | undefined, id: EntityId, ctx: Pick<TickContext, 'world'>): boolean {
    return s?.state === 'leaving' && this.marchTile(s, id) >= 0 && !this.isNear(s, id, ctx);
  }

  /** Whether one of the party can go at all: a dwarf nothing keeps at home, an animal that can carry. */
  private isAble(s: Sortie, id: EntityId, ctx: Hall): boolean {
    const { entities } = ctx.world;
    return s.beasts.includes(id) ? carries({ entities, registry: ctx.registry, tick: ctx.tick }, id) > 0 : staysHome({ entities, readers: ctx.readers }, id) === null;
  }

  /** Called, and not at a fight or on an errand at home: he walks or waits, or eats, drinks or sleeps where he is. */
  private isFree(s: Sortie, id: EntityId, ctx: Hall): boolean {
    if (s.beasts.includes(id)) return true;
    const brain = ctx.world.entities.get(id, C.Brain);
    return brain?.behavior === 'march' || (brain?.behavior === 'need' && brain.targetTile === this.tileOf(ctx, id) && (brain.activity === 'sleep' || brain.activity === 'hunger' || brain.activity === 'thirst'));
  }

  /** He has come: he is at his place, and able. */
  private arrives(s: Sortie, id: EntityId, ctx: Hall): boolean {
    return this.atPlace(s, id, ctx) && (s.state === 'returning' || (this.isFree(s, id, ctx) && this.isAble(s, id, ctx)));
  }

  /** § The muster: who has come once has come. From the depot he sets out from wherever he is; off the map he steps with the others when he is about his place. */
  private isHere(s: Sortie, id: EntityId, ctx: Hall): boolean {
    if (this.arrives(s, id, ctx)) return true;
    if (s.gathered?.includes(id) !== true || !this.isAble(s, id, ctx)) return false;
    return s.state === 'mustering' || (s.state === 'leaving' && this.isNear(s, id, ctx) && this.isFree(s, id, ctx));
  }

  /** The nearest standing room about `tile`, a place each. */
  private callTo(s: Sortie, tile: TileIndex, ids: readonly EntityId[], ctx: TickContext): void {
    const map = ctx.world.map;
    const { pathing } = ctx.readers;
    const room: TileIndex[] = [tile];
    const seen = new Set(room);
    for (let k = 0; k < room.length && room.length < ids.length; k += 1) {
      for (const next of map.neighbors8(room[k] as TileIndex)) {
        if (seen.has(next) || !pathing.passable(next, 'walker') || !pathing.reachable(tile, next, 'walker')) continue;
        seen.add(next);
        room.push(next);
      }
    }
    s.stands = ids.map((id, k): [EntityId, TileIndex] => [id, room[k % room.length] as TileIndex]);
  }

  /** The depot they can walk to, else the wagon, else where they are. */
  private gathering(ctx: TickContext, from: TileIndex): TileIndex {
    const { pathing } = ctx.readers;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    for (const id of buildings.depots()) {
      const tile = (buildings.get(id)?.footprint ?? []).find((t) => pathing.passable(t, 'walker') && (from < 0 || pathing.reachable(from, t, 'walker')));
      if (tile !== undefined) return tile;
    }
    const wagon = ctx.readers.of<DwarvesReader>('10').wagonTile();
    if (wagon >= 0) for (const tile of [wagon, ...ctx.world.map.neighbors8(wagon)]) if (pathing.passable(tile, 'walker') && (from < 0 || pathing.reachable(from, tile, 'walker'))) return tile;
    return from;
  }

  /** The tile of the map's edge that faces the place, nearest to `from`; another edge when that one is sea or cannot be walked to; -1 when none can. */
  private gate(s: { readonly order: Pick<Sortie['order'], 'place'> }, from: TileIndex, ctx: TickContext): TileIndex {
    const map = ctx.world.map;
    const reach = (t: TileIndex): boolean => ctx.readers.pathing.passable(t, 'walker') && ctx.readers.pathing.reachable(from, t, 'walker');
    // With the beast of the lair at the hall, they go by the way that is farthest from it.
    const foes = this.foesSeen(ctx);
    if (foes.length > 0) {
      const tiles = EDGES.filter((e) => !this.host.seaEdges.includes(e)).flatMap((e) => findEdgeTiles(map, e, Math.ceil(Math.max(map.w, map.h) / ARRIVAL_SPREAD), ARRIVAL_SPREAD, reach));
      return this.farthest(tiles, foes.map((id) => this.tileOf(ctx, id)), ctx);
    }
    const way = this.host.way(this.host.place(s.order.place));
    const facing = EDGES.filter((e) => way.includes(e));
    const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(from)), Math.abs(map.yOf(t) - map.yOf(from)));
    for (const edge of [...facing, ...EDGES.filter((e) => !facing.includes(e))]) {
      if (this.host.seaEdges.includes(edge)) continue;
      const tiles = findEdgeTiles(map, edge, Math.ceil(Math.max(map.w, map.h) / ARRIVAL_SPREAD), ARRIVAL_SPREAD, reach);
      if (tiles.length > 0) return tiles.reduce((best, t) => (far(t) < far(best) ? t : best));
    }
    return -1;
  }

  private tileOf(ctx: Pick<TickContext, 'world'>, id: EntityId): TileIndex {
    return ctx.world.services.movement?.tileOf(id) ?? -1;
  }

  // ---------- stepping off ----------

  private leave(s: Sortie, ctx: TickContext): void {
    const place = this.host.place(s.order.place);
    const people = peopleOf(s);
    const days = tripDays(place.travel);
    s.supplies = { meals: mealsFor(people.length, days.total), drinks: drinksFor(people.length, days.total) };
    const items = ctx.readers.of<ItemsReader>('13');
    if (items.countAvailable(FOOD) < s.supplies.meals || items.countAvailable(DRINK) < s.supplies.drinks) { this.cancel(s, 'short_supplies', ctx); return; }
    // What they are through the wall of a hold with is what the hall has on the day they go.
    const held = s.order.way !== 'scout' && place.kind === HOLD && this.host.holders(place, ctx.tick).length > 0;
    const means = held ? meansFor(s.order.way === 'sneak' ? 'sneak' : 'storm', ctx.readers, ctx.registry) : undefined;
    if (held && means === undefined) { this.cancel(s, 'no_way_in', ctx); return; }
    this.load(FOOD, s.supplies.meals, s.gate as TileIndex, ctx);
    this.load(DRINK, s.supplies.drinks, s.gate as TileIndex, ctx);
    const taken = meansTaken(ctx.registry, means);
    if (taken !== null) this.load(taken.filter, taken.count, s.gate as TileIndex, ctx);

    s.state = 'away';
    s.since = ctx.tick;
    s.left = ctx.tick;
    s.due = ctx.tick + days.total * TICKS_PER_DAY;
    delete s.stands;
    if (s.order.way !== 'scout') {
      place.visits = (place.visits ?? 0) + 1;
      const out = this.host.isOut(place, ctx.tick);
      if (out) s.out = true;
      if (out || this.host.holders(place, ctx.tick).length > 0 || place.goods.some((g) => g.count > 0)) {
        const order = { ...s.order, hands: s.hands, beasts: s.beasts };
        const input = this.host.port?.record({ order, members: s.members, visit: place.visits, ...(means === undefined ? {} : { means }), startTick: ctx.tick + days.out * TICKS_PER_DAY });
        if (input) s.input = input;
      }
    }
    const gone = allOf(s);
    // The cages for what is to come home alive go along, on an animal where there is one.
    const cages = emptyCages(ctx, s.input?.cages ?? 0, s.gate as TileIndex);
    if (cages.length > 0) s.cages = [...cages];
    for (const cage of cages) ctx.world.services.items?.attachToCarrier(cage, s.beasts[0] ?? s.hands[0] ?? s.members[0] as EntityId);
    for (const job of ctx.readers.of<JobsReader>('11').list()) if (gone.includes(Number(job.target.ref ?? 0)) && job.target.kind === 'entity') ctx.jobs.cancel(job.id, 'target_invalid');
    for (const id of gone) stepOff(ctx, id, s.id);
    ctx.emit({ type: 'SortieLeft', sortieId: s.id, place: s.order.place, way: s.order.way, dwarves: people, beasts: [...s.beasts], dueTick: s.due, stayed: [...(s.stayed ?? [])] });
  }

  /** The supplies go with them: so many units of the stock, the nearest to the edge first. */
  load(filter: ItemFilter, units: number, from: TileIndex, ctx: TickContext): void {
    const items = ctx.readers.of<ItemsReader>('13');
    let left = units;
    while (left > 0) {
      const ids = items.findItems(filter, left, from);
      if (ids.length === 0) return;
      for (const id of ids) {
        const take = Math.min(left, items.get(id)?.count ?? 0);
        ctx.world.services.items?.consume(id, take);
        left -= take;
        if (left <= 0) return;
      }
    }
  }

  // ---------- away ----------

  private away(s: Sortie, ctx: TickContext): void {
    this.fightOn(s, ctx);
    const due = s.due as Tick;
    const outcome = outcomeOf(s);
    if (outcome === 'lost') {
      if (s.overdue !== true && ctx.tick >= due + OVERDUE_DAYS * TICKS_PER_DAY) {
        s.overdue = true;
        ctx.emit({ type: 'SortieOverdue', sortieId: s.id, place: s.order.place, dueTick: due, dwarves: peopleOf(s) });
      }
      if (s.stray === undefined && s.beasts.length > 0 && ctx.tick >= due + STRAY_DAYS * TICKS_PER_DAY && foesAtTheEdge(ctx.readers, ctx.tick) === undefined) this.strayHome(s, ctx);
      if (ctx.tick >= due + LOST_DAYS * TICKS_PER_DAY) this.lost(s, ctx);
      return;
    }
    if (s.state === 'away' && s.runner === undefined && ctx.tick < due && ctx.tick >= due - RUNNER_DAYS_AHEAD * TICKS_PER_DAY) this.sendRunner(s, ctx);
    if (ctx.tick < due) return;
    const kind = foesAtTheEdge(ctx.readers, ctx.tick);
    if (kind === undefined) this.comeHome(s, outcome, ctx);
    else if (s.state === 'away') {
      s.state = 'waiting';
      ctx.emit({ type: 'SortieWaiting', sortieId: s.id, place: s.order.place, kind });
    }
  }

  /**
   * The fight is worked out in the day after they left, a little each tick, and sealed at its end: nothing reads it before
   * the hall is told. After a load it begins again, and what it is behind is spread over what is left of the day: it is
   * seconds of work, which made up in the first tick would hold the game up as long.
   */
  private fightOn(s: Sortie, ctx: TickContext): void {
    if (s.out === true) this.comeToTheLair(s, ctx);
    if (s.out === true || s.input === undefined || s.result !== undefined || this.host.port === null) return;
    if (this.fight?.of !== s.id) this.fight = { of: s.id, run: this.host.port.open(s.input), ran: 0 };
    const since = ctx.tick - (s.came ?? s.left as Tick);
    const whole = SEAL_TICKS * pocketClock(s.input.ground.kind).perHallTick;
    // Never behind, this is `perHallTick` at every tick.
    if (since > 0) this.fight.ran += Math.ceil((whole - this.fight.ran) / Math.max(1, SEAL_TICKS + 1 - since));
    this.fight.run.runTo(this.fight.ran);
    if (since < SEAL_TICKS) return;
    s.result = this.fight.run.seal();
    const film = this.fight.run.filmed?.();
    if (film !== undefined) s.film = film;
    this.fight = null;
  }

  /** § The lair, *While the beast is out*: who is at home is seen on the day they come there, and the fight is worked out in the day after. */
  private comeToTheLair(s: Sortie, ctx: TickContext): void {
    const place = this.host.place(s.order.place);
    if (ctx.tick < (s.left as Tick) + tripDays(place.travel).out * TICKS_PER_DAY) return;
    delete s.out;
    s.came = ctx.tick;
    const order = { ...s.order, hands: s.hands, beasts: s.beasts };
    if (this.host.holders(place, ctx.tick).length > 0) {
      if (s.input !== undefined) s.input = this.host.port?.meets?.(s.input, order, ctx.tick) ?? s.input;
    } else if (!place.goods.some((g) => g.count > 0)) delete s.input;
  }

  /** § The runner: the fastest of the unhurt, two days ahead of a party that won and has three days or more to walk. */
  private sendRunner(s: Sortie, ctx: TickContext): void {
    const { result } = s;
    if (result === undefined || (result.outcome !== 'won' && result.outcome !== 'slipped_out') || this.host.place(s.order.place).travel < RUNNER_MIN_ROAD || foesAtTheEdge(ctx.readers, ctx.tick) !== undefined) return;
    const { entities } = ctx.world;
    const fit = result.home.filter((id) => !this.hurt(result, id, ctx));
    // A wound they went with is no news to the hall.
    const hurt = result.home.filter((id) => this.hurt(result, id, ctx, s.input?.startTick));
    if (fit.length === 0 || result.home.length < 2) return;
    const quick = (id: EntityId): number => entities.get(id, C.Attributes)?.agi ?? 0;
    const id = fit.reduce((best, next) => (quick(next) > quick(best) ? next : best));
    const taken = takenOf(result);
    const outcome = result.outcome !== 'won' ? result.outcome : nobodyThere(result) ? 'empty' : stillThere(result) > 0 ? 'dead_lie' : 'won';
    s.runner = { tick: ctx.tick, id, outcome, hurt, dead: fallenOf(result), ...(taken.length === 0 ? {} : { taken }) };
    const gate = this.arrival(s, ctx);
    writeThings(ctx, result.back, [id], this.gathering(ctx, gate));
    // What of his is used up is gone; what another has, or what lies there, is still on its way or lost, and not his to show.
    const other = result.home.find((who) => who !== id) as EntityId;
    const his = new Set(heldBy(ctx, result.back, id));
    const spent = new Set(result.things.filter((t) => t.tile < 0).map((t) => t.id));
    for (const thing of carriedBy(ctx, [id])) {
      if (his.has(thing) || ctx.world.entities.get(thing, C.Item)?.containerId !== 0) continue;
      if (spent.has(thing)) ctx.world.services.items?.destroy(thing, 'used');
      else ctx.world.services.items?.attachToCarrier(thing, other);
    }
    stepOn(ctx, id, gate, rowOf(result, id));
    ctx.emit({ type: 'SortieRunner', sortieId: s.id, dwarfId: id, place: s.order.place, outcome, hurt, dead: s.runner.dead, taken });
  }

  private bodyNow(result: PocketResult, id: EntityId, ctx: Pick<Hall, 'registry'>): Body | undefined {
    const saved = rowOf(result, id)?.components[C.Body.name];
    return saved === undefined ? undefined : revived(C.Body.name, saved, ctx.registry);
  }

  /** Whether he has a wound; with `since`, one he got from that tick on. */
  private hurt(result: PocketResult, id: EntityId, ctx: Pick<Hall, 'registry'>, since = -Infinity): boolean {
    const body = this.bodyNow(result, id, ctx);
    if (body === undefined) return false;
    return !body.conscious || body.parts.some((p) => p.wounds.some((w) => w.createdTick >= since));
  }

  // ---------- coming home ----------

  /** The tile of the edge they left by, or the nearest that can be walked from now. */
  arrival(s: { readonly order: Pick<Sortie['order'], 'place'>; readonly gate?: TileIndex }, ctx: TickContext): TileIndex {
    const depot = this.gathering(ctx, -1);
    const gate = s.gate ?? -1;
    if (gate >= 0 && ctx.readers.pathing.passable(gate, 'walker') && (depot < 0 || ctx.readers.pathing.reachable(gate, depot, 'walker'))) return gate;
    const other = depot < 0 ? -1 : this.gate(s, depot, ctx);
    if (other >= 0) return other;
    if (gate >= 0 && ctx.readers.pathing.passable(gate, 'walker')) return gate;
    // Every way in is shut and a wall stands on theirs: they come on where they can, and find their own way.
    const map = ctx.world.map;
    const open = EDGES.flatMap((edge) => (this.host.seaEdges.includes(edge) ? [] : findEdgeTiles(map, edge, Math.max(map.w, map.h), 1, (t) => ctx.readers.pathing.passable(t, 'walker'))));
    return open[0] ?? gate;
  }

  /** § The road, *Calling them in*: where they would step on, who, and how far the foe is; undefined where they cannot. */
  wouldComeIn(s: Sortie, ctx: Hall): CallIn | undefined {
    if (s.state !== 'waiting' || !ctx.readers.has('18')) return undefined;
    const { map, entities } = ctx.world;
    const threats = ctx.readers.of<ThreatsReader>('18');
    const seen = this.foesSeen(ctx);
    const foes = seen.map((id) => this.tileOf(ctx, id));
    const coming = threats.coming().filter((c) => c.arrivalTick - ctx.tick < COME_IN_TICKS);
    const far = (t: TileIndex): number => this.nearest(t, foes, ctx);
    const edgeOf = (t: TileIndex): Edge => (map.yOf(t) === 0 ? 'n' : map.yOf(t) === map.h - 1 ? 's' : map.xOf(t) === 0 ? 'w' : 'e');
    const clear = (t: TileIndex): boolean => far(t) >= CALL_IN_CLEAR && !coming.some((c) => c.edge === edgeOf(t));
    const { pathing } = ctx.readers;
    const theirs = s.gate ?? -1;
    let tile = theirs >= 0 && pathing.passable(theirs, 'walker') ? theirs : -1;
    if (tile < 0 || !clear(tile)) {
      const open = EDGES.filter((e) => !this.host.seaEdges.includes(e) && !coming.some((c) => c.edge === e)).flatMap((e) => findEdgeTiles(map, e, Math.max(map.w, map.h), ARRIVAL_SPREAD, (t) => pathing.passable(t, 'walker')));
      // From where they can walk up to a foe, if there is such a place.
      const near = open.filter((t) => foes.some((f) => pathing.reachable(t, f, 'walker')));
      const round = near.length > 0 ? near : open;
      if (round.length > 0) tile = this.farthest(round, foes, ctx);
    }
    if (tile < 0) return undefined;
    const { result } = s;
    const dwarves = awayAgain(s).filter((id) => entities.alive(id) && entities.has(id, C.Away));
    const next = coming[0];
    return {
      sortieId: s.id, tile, edge: edgeOf(tile), dwarves, beasts: s.beasts.filter((id) => result === undefined || rowOf(result, id) !== undefined).length,
      hurt: result === undefined ? 0 : dwarves.filter((id) => this.hurt(result, id, ctx)).length,
      senseless: result === undefined ? 0 : dwarves.filter((id) => this.bodyNow(result, id, ctx)?.conscious === false).length,
      ...(foes.length === 0 ? {} : { foes: { seen, tiles: far(tile) } }),
      ...(hostileParties(ctx.readers).length > 0 || next === undefined ? {} : { coming: { tick: next.arrivalTick, edge: next.edge } }),
    };
  }

  /** The enemies on the map whom somebody can see. */
  private foesSeen(ctx: Hall): EntityId[] {
    if (!ctx.readers.has('18')) return [];
    const threats = ctx.readers.of<ThreatsReader>('18');
    const known = (tile: TileIndex): boolean => tile >= 0 && (ctx.world.map.flagsAt(tile) & TileFlag.Discovered) !== 0;
    return hostileParties(ctx.readers).flatMap((p) => p.members).filter((id) => ctx.world.entities.alive(id) && known(this.tileOf(ctx, id)) && (!threats.isStealthed(id) || threats.isSpotted(id)));
  }

  /** Tiles from `t` to the nearest of `foes`; endless where there is none. */
  private nearest(t: TileIndex, foes: readonly TileIndex[], ctx: Hall): number {
    const { map } = ctx.world;
    return Math.min(...foes.map((f) => Math.max(Math.abs(map.xOf(t) - map.xOf(f)), Math.abs(map.yOf(t) - map.yOf(f)))));
  }

  /** The one of `tiles` that is farthest from the nearest of `foes`; -1 for none. */
  private farthest(tiles: readonly TileIndex[], foes: readonly TileIndex[], ctx: Hall): TileIndex {
    return tiles.reduce((best, t) => (best < 0 || this.nearest(t, foes, ctx) > this.nearest(best, foes, ctx) ? t : best), -1);
  }

  /** The player calls them in: they step on there with all they have, and are his to command. */
  callIn(s: Sortie, ctx: TickContext): RejectReason | null {
    if (s.state !== 'waiting') return 'precondition_failed';
    const at = this.wouldComeIn(s, ctx);
    if (at === undefined) return 'precondition_failed';
    s.called = true;
    this.comeHome(s, outcomeOf(s), ctx, at.tile);
    return null;
  }

  /** § The count at the gate. `called`: the tile they were called in to; there they lay down what they carry, and nobody walks them to the depot. */
  private comeHome(s: Sortie, outcome: SortieOutcome, ctx: TickContext, called?: TileIndex): void {
    const { result } = s;
    const place = this.host.place(s.order.place);
    const home = [...awayAgain(s)].filter((id) => ctx.world.entities.alive(id));
    const walking = home.filter((id) => ctx.world.entities.has(id, C.Away));
    const fallen = fallenOf(result);
    const bodies = fallen.filter((id) => result?.bodies.includes(id) === true);
    // With no fight every animal comes home; from one, those the record brings.
    const beasts = s.beasts.filter((id) => result === undefined || rowOf(result, id) !== undefined);
    const gate = called ?? this.arrival(s, ctx);
    const depot = called ?? this.gathering(ctx, gate);

    this.settleThings(s, [...walking, ...beasts, ...bodies], depot, ctx);
    for (const cage of this.cagesOf(s, ctx)) ctx.world.services.items?.dropAt(cage, depot);
    const takings = this.takeIn(s, depot, ctx);
    for (const id of walking) {
      stepOn(ctx, id, gate, rowOf(result, id));
      this.roadWounds(s, id, place.travel, ctx);
    }
    for (const id of beasts) {
      stepOn(ctx, id, gate, rowOf(result, id));
      for (const thing of ctx.readers.of<ItemsReader>('13').carriedItems(id)) ctx.world.services.items?.dropAt(thing, depot);
    }
    // The dead whom a comrade or an animal carried home are laid down at the depot, in what they wore.
    for (const id of bodies) { stepOn(ctx, id, depot); killCreature(ctx, id, 'abroad'); }
    const left = [...fallen.filter((id) => !bodies.includes(id)), ...takenOf(result)].map((id) => ctx.world.entities.get(id, C.Creature)?.name ?? '').filter((n) => n !== '');
    this.leaveThere([...fallen.filter((id) => !bodies.includes(id)), ...s.beasts.filter((id) => !beasts.includes(id))], gate, ctx);
    const taken = takenOf(result);
    // Dwarves who walk so many days together talk.
    const days = Math.floor((ctx.tick - (s.left as Tick)) / TICKS_PER_DAY);
    home.forEach((a, k) => { for (const b of home.slice(k + 1)) for (let day = 0; day < days; day += 1) talkedTogether(ctx.world.entities, a, b); });

    this.asLeft(place, result, ctx);
    if (outcome === 'looked') this.host.scouted(place, ctx);
    else {
      place.known = 'scouted';
      place.scouted = ctx.tick;
    }
    // Once it is told of, the fight's record is put by.
    const freed = (result?.freed ?? []).flatMap((c) => (c.who === undefined ? [] : [c.who]));
    s.told = {
      outcome, tick: ctx.tick, home, dead: fallen, beasts, ...(taken.length === 0 ? {} : { taken }), ...(freed.length === 0 ? {} : { freed }), ...(takings.length === 0 ? {} : { takings }),
    };
    // Those who held it fell, and not on an earlier day; of the dead no more can be asked than to lie down.
    const won = (outcome === 'won' || outcome === 'dead_lie') && (result?.holders.came ?? 1) > 0;
    const ours = this.broughtOfOurs(s, outcome);
    const went = s.input;
    this.host.tell(s, ctx);
    s.state = 'returning';
    s.since = ctx.tick;
    if (called === undefined) this.callTo(s, depot, [...walking, ...beasts], ctx);
    ctx.emit({ type: 'SortieReturned', sortieId: s.id, place: s.order.place, outcome, home, dead: fallen, taken, beasts, sent: peopleOf(s).length, takings, sought: soughtOf(s, takings), left, ours: ours.length, ...(outcome === 'dead_lie' ? { lie: stillThere(result as PocketResult) } : {}) });
    this.host.captivity.take(s, result?.taken ?? [], went, ctx);
    this.host.captivity.freed(result?.freed ?? [], gate, ctx);
    this.host.captivity.strangers(s.order.place, result?.freed ?? [], gate, ctx);
    this.sacked(s, result, went, takings, ctx);
    if (won || ours.length > 0) this.host.book.settle(s.order.place, { things: ours, won, at: depot }, ctx);
    this.writeLeft(s, ctx);
  }

  /** § The grudge book, *Striking a line*: what of the hall's own they carried out. A raid that left before the fight knew of such things brings all that lay there then, unless it turned back. */
  private broughtOfOurs(s: Sortie, outcome: SortieOutcome): readonly { readonly key: string; readonly count?: number }[] {
    if (s.input?.ours !== undefined) return s.result?.ours ?? [];
    if (outcome !== 'won' && outcome !== 'dead_lie' && outcome !== 'empty' && outcome !== 'slipped_out') return [];
    return this.host.book.lostAt(s.order.place).filter((t) => t.since < (s.left as Tick)).map(({ key }) => ({ key }));
  }

  /** What the fight did to the ground stays, and where nobody stood any more nobody holds it for its kind's years, or ever again: whoever is left to tell of it. */
  private asLeft(place: HeardPlace, result: PocketResult | undefined, ctx: TickContext): void {
    if (result?.marks !== undefined) place.marks = result.marks;
    if (result !== undefined && result.holders.came > 0 && result.holders.standing === 0 && (result.holders.waiting ?? 0) === 0) place.emptyUntil = ctx.tick + (placeKind(ctx.registry, place.kind).strength.emptyYears ?? EMPTY_FOR_GOOD) * TICKS_PER_YEAR;
  }

  private cagesOf(s: Sortie, ctx: TickContext): EntityId[] {
    return (s.cages ?? []).filter((id) => ctx.world.entities.alive(id));
  }

  /** § The takings: what they brought is laid down at the depot, and what they left there is what the place holds from now on. */
  private takeIn(s: Sortie, depot: TileIndex, ctx: TickContext): PocketTaking[] {
    const { input, result } = s;
    if (input === undefined || result === undefined) return [];
    layNew(ctx, result.back, input.party.firstSlot, depot);
    const place = this.host.place(s.order.place);
    place.goods = sinceThen(input.goods as readonly HeldGood[] | undefined, place.goods, theirs(place.goods, result.remains as readonly HeldGood[])).filter((g) => g.count > 0);
    // A raid that left before cages went along takes what cage it finds here.
    const caged = result.takings.reduce((sum, t) => (t.what === 'animal' && !comesOnARope(ctx.registry, t.good) ? sum + t.count : sum), 0);
    // 18 § What a grave wants back: what lay with one of the dead who was not laid to rest there.
    const graves = new Map<number, EntityId[]>();
    const laid = layTakings(ctx, result.takings, s.cages === undefined ? emptyCages(ctx, caged, depot) : this.cagesOf(s, ctx), depot, ({ grave }, id) => {
      if (grave !== undefined && result.marks?.quiet?.includes(grave) !== true) graves.set(grave, [...(graves.get(grave) ?? []), id]);
    });
    if (graves.size > 0) ctx.emit({ type: 'GraveRobbed', place: s.order.place, graves: [...graves].map(([grave, things]) => ({ grave, things })) });
    return laid;
  }

  /** § Lost: a trader's boy brings the word, ten days after they were due. */
  private lost(s: Sortie, ctx: TickContext): void {
    const fallen = fallenOf(s.result);
    const gate = this.arrival(s, ctx);
    // They are gone from the hall's books before the word is read.
    const names = fallen.map((id) => ctx.world.entities.get(id, C.Creature)?.name ?? '').filter((name) => name !== '');
    this.settleThings(s, [], gate, ctx);
    this.leaveThere([...fallen, ...s.beasts.filter((id) => id !== s.stray)], gate, ctx);
    const taken = takenOf(s.result);
    const { result, input: went } = s;
    this.asLeft(this.host.place(s.order.place), result, ctx);
    s.told = { outcome: 'lost', tick: ctx.tick, home: [], dead: fallen, beasts: s.stray === undefined ? [] : [s.stray], ...(taken.length === 0 ? {} : { taken }) };
    this.host.tell(s, ctx);
    s.state = 'lost';
    ctx.emit({ type: 'SortieLost', sortieId: s.id, place: s.order.place, dead: fallen, names, taken });
    this.host.captivity.take(s, result?.taken ?? [], went, ctx);
    this.writeLeft(s, ctx);
    this.sacked(s, result, went, [], ctx);
  }

  /** § What each people does back: told of once, when the hall is; and the place is as the fight left it. */
  private sacked(s: Sortie, result: PocketResult | undefined, went: PocketInput | undefined, takings: readonly PocketTaking[], ctx: TickContext): void {
    if (result === undefined) return;
    const place = this.host.place(s.order.place);
    const row = placeKind(ctx.registry, place.kind);
    // § The settlement: its folk come out when we have gone, and carry off what is left.
    if (this.host.people(place) !== undefined && result.holders.came > 0 && result.holders.standing === 0) place.goods = [];
    // § The settlement: its people mind what is gone, whether anybody was at home; and mind nothing of a visit they never learn of.
    const robbed = this.host.people(place);
    const minds = robbed !== undefined && (result.seen || takings.length > 0 || result.slain.length > 0);
    const beast = lairBeast(place);
    // § The lair: the beast that was out comes home to what is left of its heap, and counts it.
    const missed = beast !== undefined && result.holders.came === 0 && takings.length > 0 && (place.emptyUntil ?? 0) <= ctx.tick;
    if (result.holders.came === 0) {
      if (!minds && !missed) return;
    } else if (result.holders.standing === 0) {
      delete place.wary;
      delete place.fallen;
      // A people that comes back stronger has learned: it never sleeps again.
      if (row.strength.backPercent !== undefined) {
        place.wary = true;
        place.taken = (place.taken ?? 0) + 1;
      }
      this.host.captivity.opened(s.order.place, ctx);
    } else {
      if (result.seen && row.strength.wary === true) place.wary = true;
      // The dead of the mounds are laid to rest for good: the place's marks have them.
      if (result.slain.length > 0 && row.ground !== 'mounds') place.fallen = [...(place.fallen ?? []).filter((f) => f.until > ctx.tick), ...fallenThere(result.slain, ctx.tick)];
    }
    if ((row.offends.length === 0 && beast === undefined) || (robbed !== undefined && !minds)) return;
    const opened = row.ground === 'mounds' ? (result.marks?.dug?.length ?? 0) - (went?.ground.marks?.dug?.length ?? 0) : 0;
    ctx.emit({
      type: 'PlaceSacked', place: s.order.place, kind: place.kind, ...(beast === undefined ? { civ: robbed ?? row.offends[0] } : { beast }), outcome: result.outcome, seen: result.seen, standing: missed ? 1 : result.holders.standing, ...(missed ? { out: true } : {}),
      ...(result.holders.standing === 0 && place.taken === 1 ? { first: true } : {}),
      slain: result.slain.map((r) => ({ ...r })), ...(opened === 0 ? {} : { mounds: opened }), loot: Math.round(takings.reduce((sum, t) => sum + goodWorth(t, ctx.registry) * t.count, 0)),
    });
  }

  private strayHome(s: Sortie, ctx: TickContext): void {
    const id = s.beasts[0] as EntityId;
    s.stray = id;
    const gate = this.arrival(s, ctx);
    stepOn(ctx, id, gate);
    // Its pack is still on it: the empty cages.
    for (const thing of ctx.readers.of<ItemsReader>('13').carriedItems(id)) ctx.world.services.items?.dropAt(thing, gate);
    ctx.emit({ type: 'StrayCameHome', sortieId: s.id, place: s.order.place, animalId: id });
  }

  /**
   * Each thing of the hall's that went, once: what `carriers` bring is as it is now, what was used up is gone, and
   * the rest lies where the fight left it.
   */
  private settleThings(s: Sortie, carriers: readonly EntityId[], depot: TileIndex, ctx: TickContext): void {
    const { result } = s;
    if (result === undefined) return;
    writeThings(ctx, result.back, carriers, depot);
    // They leave one whom they keep the clothes on his back.
    const worn = new Set(result.taken.flatMap((t) => clothesOf(t.row, ctx.registry)));
    for (const { id, tile } of result.things) {
      if (ctx.world.entities.get(id, C.Item) === undefined) continue;
      if (tile < 0) ctx.world.services.items?.destroy(id, 'used');
      else if (!worn.has(id)) this.leaveThing(id, ctx);
    }
  }

  private leaveThing(id: EntityId, ctx: TickContext): void {
    const items = ctx.world.services.items;
    const thing = this.host.book.leaving(id, ctx);
    if (thing !== null) this.left.things.push(thing);
    if (ctx.world.entities.get(id, C.Item)?.art !== undefined) items?.loseArtifact?.(id, 'left_abroad');
    items?.destroy(id, 'left_abroad');
  }

  /** The dead whose bodies nobody brought, and the animals that did not come home: `at`, where they were last seen. */
  private leaveThere(ids: readonly EntityId[], at: TileIndex, ctx: TickContext): void {
    for (const id of carriedBy(ctx, ids)) if (ctx.world.entities.alive(id)) this.leaveThing(id, ctx);
    for (const id of ids) {
      if (ctx.world.entities.has(id, C.Attributes)) {
        const { thing, who } = this.host.book.fallen(id, ctx);
        this.left.things.push(thing);
        this.left.dead.push(who);
      }
      killCreature(ctx, id, 'abroad', 0, { noCorpse: true, at });
    }
  }

  /** § The grudge book: one line for all that this raid left where it was. */
  private writeLeft(s: Sortie, ctx: TickContext): void {
    const { things, dead } = this.left;
    this.left = { things: [], dead: [] };
    this.host.book.leftThere(s.order.place, things, dead, ctx);
  }

  /** § Wounds on the road: nobody bleeds to death on it; a medic along keeps a wound clean, and an open one is rolled for a day at a time. */
  private roadWounds(s: Sortie, id: EntityId, days: number, ctx: TickContext): void {
    const body = ctx.world.entities.get(id, C.Body);
    if (body === undefined) return;
    const medic = s.hands.some((h) => awayAgain(s).includes(h) && ctx.readers.of<DwarvesReader>('10').skill(h, 'medicine') > 0);
    let infected = false;
    for (const wound of body.parts.flatMap((p) => p.wounds)) {
      if (medic && exposed(wound)) wound.bandaged = true;
      wound.bleed = 0;
      for (let k = 0; k < Math.min(days, ROAD_INFECTION_ROLLS) && exposed(wound) && !wound.infected; k += 1) {
        if (this.host.rng.int(0, 999) >= INFECTION_PERMILLE) continue;
        wound.infected = true;
        wound.infectedSince = ctx.tick;
        infected = true;
      }
    }
    if (infected) ctx.emit({ type: 'InfectionStarted', id });
  }
}
