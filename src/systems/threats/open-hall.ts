/**
 * 18 § Player-facing behavior, The hall lies open: whether a raid would find a way on foot to the hearth, or else to
 * the rooms outside the hearth's own doors, with the Hearth alert's doors shut, and where. The goal and the tiles it is come to from are the raiders' own
 * (`hearthGoalTarget`, `goalStands`), the ground is 22's labels and the walker's steps they are made of, and a
 * locked door is shut as 14 has it; a Lock on alert door still to lock counts as shut while it waits. Read-only.
 */

import type { EntityStore } from '@core/entities';
import { TileFlag, type Map3D } from '@core/map3d';
import type { ReaderSetLike } from '@core/system';
import type { Edge, EntityId, TileIndex } from '@core/types';
import { hatchCrossed } from '@systems/buildings/gate-sides';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { goalStands, hearthGoalTarget } from './ai';
import { OPEN_HALL_TICKS, WRECK_ROOF_TILES } from './constants';
import { findEdgeTiles } from './parties';

/** The zones whose roofed tiles are the hall, beside its workshops: what is kept in it and every room of 14. */
const HALL_ZONES: readonly string[] = ['stockpile', 'barracks', 'bedroom', 'dining_hall', 'hearth_hall', 'hospital', 'sanctum', 'tomb'];

/** The building types that shut a way once they stand. */
const SHUTTING: readonly string[] = ['wall', 'fortification', 'door'];

export interface OpenHall {
  /** The last tile under the open sky on a way from the raiders' edge in; the door's, with a door. */
  readonly tile: TileIndex;
  /** The door that stands open there, 0 for none: a wall or a door would shut it. */
  readonly doorId: EntityId;
  /** It is to be locked, and somebody in its doorway keeps it open. */
  readonly held: boolean;
  /** T-1661: the hearth is shut in behind its own doors, and this is the way into the rest of the hall. */
  readonly rest?: boolean;
  /** T-1747: a wall, a fortification or a door on the way that is not finished; done, it would shut the hall. `tile` is its own; `doorId` a door on the way before or behind it. */
  readonly siteId?: EntityId;
}

/** A way in with the tiles a raider would walk on it, from the edge to the hearth, or to the room of the rest of the hall it leads to. */
export interface HallWay { readonly open: OpenHall; readonly way: readonly TileIndex[] }

/**
 * A way in with the alert's doors shut: to the hearth, else, with the hearth safe behind its doors, to a room of the hall
 * outside them (T-1661, {@link restOfHall}). `shut` for a hall that has none, null for no hall to judge: it has no hearth,
 * or one under the open sky.
 * `calm`: as the doors stand on a quiet day, those that lock on alert open.
 */
export function findHallWay(readers: ReaderSetLike, world: { readonly map: Map3D; readonly entities: EntityStore }, edge: Edge, tick: number, calm = false): HallWay | 'shut' | null {
  if (!readers.has('14') || !readers.has('pathing')) return null;
  const { map } = world;
  const buildings = readers.of<BuildingsReader>('14');
  if (buildings.hearth() === 0) return null;
  const goal = hearthGoalTarget(0, buildings, { world });
  if (map.hasFlag(goal, TileFlag.Outdoor)) return null;
  const from = goalStands(goal, map).filter((t) => readers.pathing.labelOf(t, 'walker') !== 0);
  const toHearth = wayTo(readers, map, edge, tick, from, false, calm);
  if (toHearth !== null) return throughSite(readers, map, edge, tick, from, toHearth, calm);
  const rest = restOfHall(readers, map, from);
  const toRest = rest.length === 0 ? null : wayTo(readers, map, edge, tick, rest, true, calm);
  return toRest === null ? 'shut' : throughSite(readers, map, edge, tick, rest, toRest, calm);
}

/**
 * The first door from outside on the raiders' way in as the doors stand that locks on alert and is not locked now (T-1905); 0 for
 * none, with a nearer way in that has no such door, and with no hall to judge.
 */
export function openFrontDoor(readers: ReaderSetLike, world: { readonly map: Map3D; readonly entities: EntityStore }, edge: Edge, tick: number): EntityId {
  const found = findHallWay(readers, world, edge, tick, true);
  if (found === null || found === 'shut') return 0;
  const buildings = readers.of<BuildingsReader>('14');
  const door = found.way.find((t) => buildings.doorAt(t) && buildings.get(buildings.at(t))?.mode === 'lock_on_alert');
  return door === undefined || buildings.mechanismState(buildings.at(door)) === 'locked' ? 0 : buildings.at(door);
}

/** The unfinished building on a tile that would shut it, 0 for none. */
function siteOn(buildings: BuildingsReader, t: TileIndex): EntityId {
  const b = buildings.get(buildings.at(t));
  return b !== undefined && (b.state === 'planned' || b.state === 'constructing') && SHUTTING.includes(b.typeId) ? b.id : 0;
}

/** T-1747: the way, told by the unfinished wall, fortification or door on it when that is all that keeps the hall open (every such site taken as done, no way is left). */
function throughSite(readers: ReaderSetLike, map: Map3D, edge: Edge, tick: number, goals: readonly TileIndex[], found: HallWay, calm: boolean): HallWay {
  const buildings = readers.of<BuildingsReader>('14');
  const tile = found.way.find((t) => siteOn(buildings, t) !== 0);
  if (tile === undefined || wayTo(readers, map, edge, tick, goals, false, calm, (t) => siteOn(buildings, t) !== 0) !== null) return found;
  return { ...found, open: { ...found.open, tile, siteId: siteOn(buildings, tile) } };
}

/** The nearest way from the raiders' edge to any of `goals`, the alert's doors shut; null for none. */
export function wayTo(readers: ReaderSetLike, map: Map3D, edge: Edge, tick: number, goals: readonly TileIndex[], rest: boolean, calm: boolean, done: (t: TileIndex) => boolean = () => false): HallWay | null {
  const { pathing } = readers;
  const buildings = readers.of<BuildingsReader>('14');
  const labels = new Set(goals.map((t) => pathing.labelOf(t, 'walker')));
  const ends = new Set(findEdgeTiles(map, edge, map.w + map.h).filter((t) => labels.has(pathing.labelOf(t, 'walker'))));
  if (ends.size === 0) return null;
  const doorOn = (t: TileIndex): ReturnType<BuildingsReader['get']> => (buildings.doorAt(t) ? buildings.get(buildings.at(t)) : undefined);
  const shuts = (t: TileIndex): boolean => {
    const door = doorOn(t);
    if (calm || door?.mode !== 'lock_on_alert') return false;
    if (door.settings['carryIn'] === true) return true;
    const at = door.settings['alertAt'];
    return typeof at !== 'number' || tick - at < ALERT_LOCK_GRACE_TICKS;
  };
  // The hatches that lock with it, shut whoever stands on them.
  const lids = new Set(calm ? [] : buildings.alertHatches());
  // From the goals outward, a walker's steps, to the first tile of the raiders' edge.
  const steps = pathing.searchEdges('walker');
  const back = new Map<TileIndex, TileIndex>(goals.map((t) => [t, -1]));
  const queue = goals.slice();
  let end = -1;
  for (let k = 0; k < queue.length && end < 0; k += 1) {
    const cur = queue[k] as TileIndex;
    if (ends.has(cur)) end = cur;
    else steps(cur, (to) => {
      if (back.has(to) || shuts(to) || done(to) || (lids.size > 0 && lids.has(hatchCrossed(map, cur, to)))) return;
      back.set(to, cur);
      queue.push(to);
    });
  }
  if (end < 0) return null;
  const way: TileIndex[] = [];
  for (let t = end; t >= 0; t = back.get(t) ?? -1) way.push(t);
  let last = way.length - 1;
  while (last > 0 && !map.hasFlag(way[last] as TileIndex, TileFlag.Outdoor)) last -= 1;
  // A door that stands at the way in is what shuts it, not a wall before it.
  const doorTile = way.slice(last, last + 1 + WRECK_ROOF_TILES).find((t) => doorOn(t) !== undefined);
  const door = doorTile === undefined ? undefined : doorOn(doorTile);
  const open = door === undefined ? { tile: way[last] as TileIndex, doorId: 0, held: false }
    : { tile: doorTile as TileIndex, doorId: door.id, held: door.mode === 'lock_on_alert' || door.mode === 'locked' };
  return { open: rest ? { ...open, rest } : open, way };
}

/**
 * The hall outside the hearth's doors: the walkable tiles of its workshops, stockpiles and rooms that are joined to the
 * hearth under the roof, through any door, locked or not. A shed across the yard is no part of it. The search stops once
 * it has them all, so it runs on into the caverns only for a room it cannot find.
 */
function restOfHall(readers: ReaderSetLike, map: Map3D, from: readonly TileIndex[]): TileIndex[] {
  const { pathing } = readers;
  const buildings = readers.of<BuildingsReader>('14');
  const wanted = new Set<TileIndex>();
  const want = (tiles: readonly TileIndex[]): void => {
    for (const t of tiles) if (!map.hasFlag(t, TileFlag.Outdoor) && pathing.labelOf(t, 'walker') !== 0) wanted.add(t);
  };
  for (const row of buildings.types()) if (row.category === 'workshop') for (const id of buildings.byType(row.id)) {
    const shop = buildings.get(id);
    if (shop?.state === 'built') want(shop.footprint);
  }
  for (const type of HALL_ZONES) for (const id of buildings.zonesOfType(type)) want(buildings.zone(id)?.tiles ?? []);
  const found: TileIndex[] = [];
  const steps = pathing.searchEdges('walker');
  const seen = new Set<TileIndex>(from);
  const queue = from.slice();
  const step = (to: TileIndex): void => {
    if (seen.has(to) || map.hasFlag(to, TileFlag.Outdoor)) return;
    seen.add(to);
    queue.push(to);
  };
  for (let k = 0; k < queue.length && found.length < wanted.size; k += 1) {
    const cur = queue[k] as TileIndex;
    if (wanted.has(cur)) found.push(cur);
    // A locked door has no steps of its own: the search passes it from one side to the other.
    const door = buildings.doorAt(cur);
    for (const next of map.neighbors8(cur)) if (door ? pathing.labelOf(next, 'walker') !== 0 : buildings.doorAt(next)) step(next);
    if (!door) steps(cur, step);
  }
  return found.sort((a, b) => a - b);
}

/**
 * `threats.openHall()`: {@link findHallWay}'s place under a `hearth` alert, null under any other. The search is made again at most
 * once in `OPEN_HALL_TICKS` while the panel asks, and at once for the log's line (`now`): nothing in the tick asks for it.
 */
export class OpenHallView {
  private last: { readonly tick: number; readonly alert: string; readonly found: OpenHall | null } | null = null;

  constructor(private readonly readers: ReaderSetLike, private readonly world: { readonly map: Map3D; readonly entities: EntityStore }, private readonly edge: () => Edge) {}

  /** `threats.hallWay()`: the search itself, whatever the alert. */
  way(tick: number): HallWay | 'shut' | null {
    return findHallWay(this.readers, this.world, this.edge(), tick);
  }

  /** `threats.openFrontDoor()`. */
  frontDoor(tick: number): EntityId {
    return openFrontDoor(this.readers, this.world, this.edge(), tick);
  }

  get(tick: number, now = false): OpenHall | null {
    const alert = this.readers.has('16') ? this.readers.of<CombatReader>('16').alert() : 'calm';
    if (now || this.last === null || this.last.alert !== alert || tick < this.last.tick || tick - this.last.tick >= OPEN_HALL_TICKS) {
      const found = alert === 'hearth' ? this.way(tick) : null;
      this.last = { tick, alert, found: found === null || found === 'shut' ? null : found.open };
    }
    return this.last.found;
  }
}
