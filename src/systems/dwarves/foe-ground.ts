/**
 * 10 § Eating and drinking, *While a party is on the map*: the foe's ground and the ways round it, for a dwarf's food
 * and drink (T-1532) and for what a carer fetches for a patient (17 § Patients and hospitals, *Supplies in a raid*, T-1556).
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import { TileFlag, type Map3D } from '@core/map3d';
import type { ReaderSetLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { isSenseless } from '@systems/combat/factions';
import { walksTo } from '@systems/combat/threats';
import { RAID_PATH_NODE_LIMIT, THREAT_RADIUS } from './constants';

/** The part of a world and its readers these searches read: a tick context, or a system's own hold of both. */
export interface GroundView {
  readonly world: { readonly entities: EntityStore; readonly map: Map3D };
  readonly readers: ReaderSetLike;
}

/** Adds to `ground` the tiles within `THREAT_RADIUS` of a hostile on its level that it can walk to. */
export function addGroundOf({ world: { entities, map }, readers }: GroundView, id: EntityId, ground: Set<TileIndex>): void {
  const p = entities.get(id, C.Position);
  if (p === undefined) return;
  const at = map.index(p.x, p.y, p.z);
  for (let y = Math.max(0, p.y - THREAT_RADIUS); y <= Math.min(map.h - 1, p.y + THREAT_RADIUS); y += 1) {
    for (let x = Math.max(0, p.x - THREAT_RADIUS); x <= Math.min(map.w - 1, p.x + THREAT_RADIUS); x += 1) {
      const to = map.index(x, y, p.z);
      if (ground.has(to) || readers.pathing.labelOf(to, 'walker') === 0) continue;
      if (walksTo(readers, entities, id, at, to)) ground.add(to);
    }
  }
}

/** The ground of the beasts that the hall keeps out of a cavern for (18 § Cavern monsters, Keep out); null while there is none. */
export function keptBeastGround(view: GroundView): ReadonlySet<TileIndex> | null {
  return view.readers.has('18') ? view.readers.of<{ keptBeastGround?(): ReadonlySet<TileIndex> | null }>('18').keptBeastGround?.() ?? null : null;
}

/** The ground of the hostiles of the parties on the map ({@link partyGroundOf}) and of the beasts kept away from ({@link keptBeastGround}); null while there is neither. */
export function foeGroundOf(view: GroundView): ReadonlySet<TileIndex> | null {
  const party = partyGroundOf(view);
  const beasts = keptBeastGround(view);
  if (party === null || beasts === null) return party ?? beasts;
  for (const t of beasts) party.add(t);
  return party;
}

/** The ground of the hostiles of the parties on the map that are not hidden, caged, senseless or a great beast nobody has struck; null while there is no such hostile. */
export function partyGroundOf(view: GroundView): Set<TileIndex> | null {
  const { entities } = view.world;
  let ground: Set<TileIndex> | null = null;
  for (const id of entities.with(C.Hostile)) {
    const h = entities.get(id, C.Hostile);
    if (h === undefined || h.partyId === 0 || h.stealthed || h.quiet === true || !entities.has(id, C.Position) || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0 || isSenseless(entities, id)) continue;
    ground ??= new Set();
    addGroundOf(view, id, ground);
  }
  return ground;
}

const groundMemo = new WeakMap<EntityStore, { readonly key: string; readonly ground: ReadonlySet<TileIndex> | null }>();

/** {@link foeGroundOf}, kept for the tick while nobody moves and no way changes. Derived; not saved. */
export function keptGround(view: GroundView): ReadonlySet<TileIndex> | null {
  const e = view.world.entities;
  const key = `${view.readers.calendar.tick}|${e.revision(C.Position)}|${view.readers.pathing.connectivityRevision()}`;
  const kept = groundMemo.get(e);
  if (kept?.key === key) return kept.ground;
  const ground = foeGroundOf(view);
  groundMemo.set(e, { key, ground });
  return ground;
}

/** From so many tiles on a way keeps its steps in an array of the whole map: a hall that looks for a drink far off walks over fourteen thousand. */
const NEAR_TILES = 512;
const NOWHERE = new Int32Array(0);
/** So many walks to a single place are made on one way (`leadsTo`). */
const SINGLE_WALKS = 2;

/** The tiles known to have a way to a place, in the order they were come to; from the first `gone` of them the search has gone on. Once it has from all, no other tile has a way there. */
interface Round { readonly on: Set<TileIndex>; readonly queue: TileIndex[]; gone: number }
/**
 * What was found round one foe's ground, which is drawn anew every tick, for the walkers of one faction while no way of the
 * map changes (`Map3D.wayWrites`): the ground round each place asked for, and what each search came to that found no way.
 * `edges`: the steps, whose memo of the ground they share too. Derived; not saved.
 */
interface Found { readonly writes: number; readonly edges: (i: TileIndex, fn: (to: TileIndex) => void) => void; readonly ways: Map<TileIndex, Round>; readonly lost: Int32Array[] }
const foundOf = new WeakMap<ReadonlySet<TileIndex>, Map<string | undefined, Found>>();

function foundRound(view: GroundView, foe: ReadonlySet<TileIndex>, faction: string | undefined): Found {
  const writes = view.world.map.wayWrites;
  let all = foundOf.get(foe);
  if (all === undefined) foundOf.set(foe, all = new Map());
  let found = all.get(faction);
  if (found === undefined || found.writes !== writes) all.set(faction, found = { writes, edges: view.readers.pathing.searchEdges('walker', { faction }), ways: new Map(), lost: [] });
  return found;
}

/** An array of the whole map, all 0, for one short walk: to make one afresh for each cost more than the walk. */
let blank = NOWHERE;

/**
 * The ways a creature of the fortress has from `from` that do not lead over the foe's ground: breadth first by legal
 * steps with its faction, as far as it is asked, at most `RAID_PATH_NODE_LIMIT` tiles.
 */
export class WayRoundFoe {
  /** The steps to each tile the way has come to, one more than there are; 0 where it has not. A short way keeps a few in `near`. */
  private near: Map<TileIndex, number> | null = new Map();
  private far = NOWHERE;
  private met = 1;
  private frontier: TileIndex[];
  private depth = 1;
  private readonly tiles: number;
  private readonly edges: (i: TileIndex, fn: (to: TileIndex) => void) => void;

  /** How many tiles the walks from here come to at most; null until it is asked. */
  private wide: number | null = null;
  private singles = 0;
  private readonly faction: string | undefined;

  constructor(private readonly view: GroundView, id: EntityId, private readonly from: TileIndex, private readonly foe: ReadonlySet<TileIndex>) {
    this.faction = view.world.entities.get(id, C.Creature)?.faction;
    this.edges = foundRound(view, foe, this.faction).edges;
    this.tiles = view.world.map.tileCount;
    this.near?.set(from, 1);
    this.frontier = [from];
  }

  /**
   * Whether a way leads to a tile. How far it is does not matter where there is no other to choose, so the way goes
   * towards it first, and to all the rest only when none does: a hall whose one barrel stands below had each thirsty
   * dwarf walk over ten thousand tiles. The place's own ground is gone over at the same pace, for whoever asks next too: a
   * place that a foe shuts in is found to be so after a few hundred. (Between two tiles that may be stood on every step can be
   * taken back.) Asked only where `RAID_PATH_NODE_LIMIT` cuts no way short. Null once
   * `SINGLE_WALKS` of these walks are made: one who asks of place after place is better served by the way that keeps them all.
   */
  private leadsTo(to: TileIndex): boolean | null {
    if (this.stepsTo(to) > 0) return true;
    if (this.foe.has(to) || this.frontier.length === 0) return false;
    const { map } = this.view.world;
    const stands = (t: TileIndex): boolean => !this.foe.has(t) && this.view.readers.pathing.passable(t, 'walker', { faction: this.faction });
    if (!stands(to)) return false;
    // One on a tile that shuts behind him (a fire, a fuse zone, the foe's ground) may walk off it, and no way leads back.
    const back = stands(this.from);
    const found = foundRound(this.view, this.foe, this.faction);
    if (found.lost.some((seen) => (seen[this.from] !== 0 ? seen[to] === 0 : back && seen[to] !== 0))) return false;
    let round = found.ways.get(to);
    if (round === undefined) found.ways.set(to, round = { on: new Set([to]), queue: [to], gone: 0 });
    const { on, queue } = round;
    const { edges } = found;
    if (on.has(this.from)) return true;
    if (back && round.gone === queue.length) return false;
    if (this.singles >= SINGLE_WALKS) return null;
    this.singles += 1;
    const [x, y, z] = [map.xOf(to), map.yOf(to), map.zOf(to)];
    // Two more than the tile before; 1 where the way begins.
    const seen = blank.length === this.tiles ? blank : new Int32Array(this.tiles);
    blank = NOWHERE;
    seen[this.from] = 1;
    const came: TileIndex[] = [this.from];
    const ends = (leads: boolean): boolean => {
      for (const t of came) seen[t] = 0;
      blank = seen;
      return leads;
    };
    // The tiles come to and not gone on from, by how far off the place they lie.
    const open: TileIndex[][] = [];
    let least = Infinity;
    let at = this.from;
    let met = -1;
    const come = (t: TileIndex): void => {
      if (seen[t] !== 0 || this.foe.has(t)) return;
      seen[t] = at + 2;
      came.push(t);
      if (on.has(t)) met = t;
      const off = Math.max(Math.abs(map.xOf(t) - x), Math.abs(map.yOf(t) - y)) + Math.abs(map.zOf(t) - z);
      (open[off] ??= []).push(t);
      if (off < least) least = off;
    };
    const spread = (t: TileIndex): void => {
      if (on.has(t) || this.foe.has(t)) return;
      on.add(t);
      queue.push(t);
      if (seen[t] !== 0) met = t;
    };
    for (;;) {
      edges(at, come);
      if (met < 0 && back) {
        if (round.gone === queue.length) return ends(false);
        edges(queue[round.gone] as TileIndex, spread);
        round.gone += 1;
      }
      if (met >= 0) {
        for (let t = met; t >= 0; t = (seen[t] as number) - 2) {
          if (on.has(t)) continue;
          on.add(t);
          if (back || t !== this.from) queue.push(t);
        }
        return ends(true);
      }
      while (least < open.length && (open[least]?.length ?? 0) === 0) least += 1;
      if (least >= open.length) break;
      at = (open[least] as TileIndex[]).pop() as TileIndex;
    }
    found.lost.push(seen);
    return false;
  }

  private stepsTo(t: TileIndex): number {
    return this.near === null ? this.far[t] ?? 0 : this.near.get(t) ?? 0;
  }

  /** The index of the choice the fewest steps away, ties by the order given; -1 when every way to them leads over the foe's ground. */
  nearest(choices: readonly TileIndex[]): number {
    if (choices.length === 1) {
      this.wide ??= this.view.readers.pathing.labelSize(this.from, 'walker');
      const leads = this.wide > 0 && this.wide <= RAID_PATH_NODE_LIMIT ? this.leadsTo(choices[0] as TileIndex) : null;
      if (leads !== null) return leads ? 0 : -1;
    }
    for (;;) {
      let best = -1;
      for (let k = 0; k < choices.length; k += 1) {
        const steps = this.stepsTo(choices[k] as TileIndex);
        if (steps > 0 && (best < 0 || steps < this.stepsTo(choices[best] as TileIndex))) best = k;
      }
      if (best >= 0 || this.frontier.length === 0) return best;
      this.depth += 1;
      if (this.near !== null && this.met > NEAR_TILES) {
        this.far = new Int32Array(this.tiles);
        for (const [t, steps] of this.near) this.far[t] = steps;
        this.near = null;
      }
      const { near, far, foe, depth } = this;
      const next: TileIndex[] = [];
      const come = (to: TileIndex): void => {
        if ((near === null ? far[to] !== 0 : near.has(to)) || foe.has(to) || this.met >= RAID_PATH_NODE_LIMIT) return;
        if (near === null) far[to] = depth;
        else near.set(to, depth);
        this.met += 1;
        next.push(to);
      };
      for (const at of this.frontier) this.edges(at, come);
      this.frontier = next;
    }
  }
}

/**
 * The ways and grounds that several carers' {@link supplyPlaces} and {@link placesNotPast} share within one look at the
 * blocked jobs (11 § Blocking and retry, T-1846): one who stands where another's way has come to has the same places to go
 * to as he, so he walks no way of his own. Kept for that look alone.
 */
export class SharedWays {
  private readonly ways: { readonly foe: ReadonlySet<TileIndex>; readonly way: WayRoundFoe }[] = [];
  private readonly past = new Map<EntityId, ReadonlySet<TileIndex>>();

  wayFrom(view: GroundView, id: EntityId, from: TileIndex, foe: ReadonlySet<TileIndex>): WayRoundFoe {
    const met = this.ways.find((w) => w.foe === foe && w.way.nearest([from]) >= 0);
    if (met !== undefined) return met.way;
    const way = new WayRoundFoe(view, id, from, foe);
    this.ways.push({ foe, way });
    return way;
  }

  groundPast(hostile: EntityId, make: () => ReadonlySet<TileIndex>): ReadonlySet<TileIndex> {
    let ground = this.past.get(hostile);
    if (ground === undefined) this.past.set(hostile, ground = make());
    return ground;
  }

  /** Tells apart who has other places to go to: the way a carer at `from` shares, or that he stands on the foe's ground. */
  keyOf(view: GroundView, id: EntityId, from: TileIndex, foe: ReadonlySet<TileIndex>): number {
    if (foe.has(from)) return -1;
    const way = this.wayFrom(view, id, from, foe);
    return this.ways.findIndex((w) => w.way === way);
  }
}

/** A place a supply may lie in: whether a tile is in it, and whether one of several is, which ends at the first the way comes to. */
export interface SupplyPlace { (tile: TileIndex): boolean; any(tiles: readonly TileIndex[]): boolean }

/** A place that is told by looking at the tile alone. */
const byLook = (holds: (tile: TileIndex) => boolean): SupplyPlace => Object.assign(holds, { any: (tiles: readonly TileIndex[]) => tiles.some(holds) });

/** Whether a tile is off `foe` with a way to it (or beside it, for a chest that cannot be stood on) round it, from `from`; one on that ground already is not kept from crossing it. */
function wayTo(view: GroundView, id: EntityId, from: TileIndex, foe: ReadonlySet<TileIndex>, shared?: SharedWays): SupplyPlace {
  if (foe.has(from)) return byLook((t) => !foe.has(t));
  const { map } = view.world;
  const { pathing } = view.readers;
  const way = shared?.wayFrom(view, id, from, foe) ?? new WayRoundFoe(view, id, from, foe);
  const ends = (t: TileIndex): TileIndex[] => (foe.has(t) ? [] : pathing.labelOf(t, 'walker') !== 0 ? [t] : map.neighbors8(t).filter((n) => n >= 0));
  // With nowhere to go to nothing is walked: a way that is not found goes over the whole hall.
  const reaches = (choices: readonly TileIndex[]): boolean => choices.length > 0 && way.nearest(choices) >= 0;
  return Object.assign((t: TileIndex) => reaches(ends(t)), { any: (tiles: readonly TileIndex[]) => reaches(tiles.flatMap(ends)) });
}

/**
 * 17 § Patients and hospitals, *Supplies in a raid*: where a carer looks for a patient's supplies, the first place
 * first: indoors with a way round the foe, then anywhere with one. Null in peace: neither a hostile of a party on
 * the map nor a `hearth` alert.
 */
export function supplyPlaces(view: GroundView, id: EntityId, from: TileIndex, shared?: SharedWays): readonly SupplyPlace[] | null {
  const { readers, world: { map } } = view;
  if (from < 0 || !readers.has('pathing')) return null;
  const foe = keptGround(view);
  const raid = foe !== null && partyGroundOf(view) !== null;
  const hearth = readers.has('16') && readers.of<{ alert(): string }>('16').alert() === 'hearth';
  if (foe === null && !hearth) return null;
  const hall = new Set(readers.has('14') ? readers.of<BuildingsReader>('14').hearthHallTiles() : []);
  const indoors = (t: TileIndex): boolean => !map.hasFlag(t, TileFlag.Outdoor) || hall.has(t);
  if (foe === null) return [byLook(indoors)];
  const clear = wayTo(view, id, from, foe, shared);
  // Only a beast below that the hall keeps away from: under the sky is as good as indoors.
  if (!raid && !hearth) return [clear];
  return [Object.assign((t: TileIndex) => indoors(t) && clear(t), { any: (tiles: readonly TileIndex[]) => clear.any(tiles.filter(indoors)) }), clear];
}

/** *Supplies in a raid*, for a job that remembers `hostile`: the places not past it, or past any party on the map. */
export function placesNotPast(view: GroundView, id: EntityId, from: TileIndex, hostile: EntityId, shared?: SharedWays): (tile: TileIndex) => boolean {
  return wayTo(view, id, from, groundPast(view, hostile, shared), shared);
}

/** The foe's ground with that of `hostile`. */
export function groundPast(view: GroundView, hostile: EntityId, shared?: SharedWays): ReadonlySet<TileIndex> {
  const make = (): ReadonlySet<TileIndex> => {
    const kept = keptGround(view);
    const foe = new Set(kept ?? []);
    addGroundOf(view, hostile, foe);
    // One of a party adds nothing: its ground is there already, and its ways are the party's.
    return kept !== null && foe.size === kept.size ? kept : foe;
  };
  return shared?.groundPast(hostile, make) ?? make();
}

const fledMemo = new WeakMap<EntityStore, { readonly tick: number; readonly byFoe: Map<EntityId, { readonly ground: ReadonlySet<TileIndex>; readonly ways: SharedWays }> }>();

/**
 * 10 § Behavior selection step 1, *Past the foe*: where one whom `hostile` drove off lately may set out for: the places with a
 * way round its ground, and that of a party on the map. All who fled one foe share what is found in a tick. Derived; not saved.
 */
export function roundFled(view: GroundView, id: EntityId, from: TileIndex, hostile: EntityId): SupplyPlace {
  const { entities } = view.world;
  const tick = view.readers.calendar.tick;
  let memo = fledMemo.get(entities);
  if (memo?.tick !== tick) fledMemo.set(entities, memo = { tick, byFoe: new Map() });
  let known = memo.byFoe.get(hostile);
  if (known === undefined) memo.byFoe.set(hostile, known = { ground: groundPast(view, hostile), ways: new SharedWays() });
  return wayTo(view, id, from, known.ground, known.ways);
}
