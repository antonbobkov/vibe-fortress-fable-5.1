/**
 * 18 § Player-facing behavior, The hall lies open: whether a raid would find a way on foot to the hearth with the
 * Hearth alert's doors shut, and where. The goal and the tiles it is come to from are the raiders' own
 * (`hearthGoalTarget`, `goalStands`), the ground is 22's labels and the walker's steps they are made of, and a
 * locked door is shut as 14 has it; a Lock on alert door still to lock counts as shut while it waits. Read-only.
 */

import type { EntityStore } from '@core/entities';
import { TileFlag, type Map3D } from '@core/map3d';
import type { ReaderSetLike } from '@core/system';
import type { Edge, EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { goalStands, hearthGoalTarget } from './ai';
import { OPEN_HALL_TICKS, WRECK_ROOF_TILES } from './constants';
import { findEdgeTiles } from './parties';

export interface OpenHall {
  /** The last tile under the open sky on a way from the raiders' edge to the hearth; the door's, with a door. */
  readonly tile: TileIndex;
  /** The door that stands open there, 0 for none: a wall or a door would shut it. */
  readonly doorId: EntityId;
  /** It is to be locked, and somebody in its doorway keeps it open. */
  readonly held: boolean;
}

/** A way in with the tiles a raider would walk on it, from the edge to the hearth. */
export interface HallWay { readonly open: OpenHall; readonly way: readonly TileIndex[] }

/** A way in with the alert's doors shut; `shut` for a hall that has none, null for no hall to judge: it has no hearth, or one under the open sky. */
export function findHallWay(readers: ReaderSetLike, world: { readonly map: Map3D; readonly entities: EntityStore }, edge: Edge, tick: number): HallWay | 'shut' | null {
  if (!readers.has('14') || !readers.has('pathing')) return null;
  const { map } = world;
  const { pathing } = readers;
  const buildings = readers.of<BuildingsReader>('14');
  if (buildings.hearth() === 0) return null;
  const goal = hearthGoalTarget(0, buildings, { world });
  if (map.hasFlag(goal, TileFlag.Outdoor)) return null;
  const from = goalStands(goal, map).filter((t) => pathing.labelOf(t, 'walker') !== 0);
  const labels = new Set(from.map((t) => pathing.labelOf(t, 'walker')));
  const ends = new Set(findEdgeTiles(map, edge, map.w + map.h).filter((t) => labels.has(pathing.labelOf(t, 'walker'))));
  if (ends.size === 0) return 'shut';
  const doorOn = (t: TileIndex): ReturnType<BuildingsReader['get']> => (buildings.doorAt(t) ? buildings.get(buildings.at(t)) : undefined);
  const shuts = (t: TileIndex): boolean => {
    const door = doorOn(t);
    if (door?.mode !== 'lock_on_alert') return false;
    const at = door.settings['alertAt'];
    return typeof at !== 'number' || tick - at < ALERT_LOCK_GRACE_TICKS;
  };
  // From the hearth outward, a walker's steps, to the first tile of the raiders' edge.
  const steps = pathing.searchEdges('walker');
  const back = new Map<TileIndex, TileIndex>(from.map((t) => [t, -1]));
  const queue = from.slice();
  let end = -1;
  for (let k = 0; k < queue.length && end < 0; k += 1) {
    const cur = queue[k] as TileIndex;
    if (ends.has(cur)) end = cur;
    else steps(cur, (to) => {
      if (back.has(to) || shuts(to)) return;
      back.set(to, cur);
      queue.push(to);
    });
  }
  if (end < 0) return 'shut';
  const way: TileIndex[] = [];
  for (let t = end; t >= 0; t = back.get(t) ?? -1) way.push(t);
  let last = way.length - 1;
  while (last > 0 && !map.hasFlag(way[last] as TileIndex, TileFlag.Outdoor)) last -= 1;
  // A door that stands at the way in is what shuts it, not a wall before it.
  const doorTile = way.slice(last, last + 1 + WRECK_ROOF_TILES).find((t) => doorOn(t) !== undefined);
  const door = doorTile === undefined ? undefined : doorOn(doorTile);
  const open = door === undefined ? { tile: way[last] as TileIndex, doorId: 0, held: false }
    : { tile: doorTile as TileIndex, doorId: door.id, held: door.mode === 'lock_on_alert' || door.mode === 'locked' };
  return { open, way };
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

  get(tick: number, now = false): OpenHall | null {
    const alert = this.readers.has('16') ? this.readers.of<CombatReader>('16').alert() : 'calm';
    if (now || this.last === null || this.last.alert !== alert || tick < this.last.tick || tick - this.last.tick >= OPEN_HALL_TICKS) {
      const found = alert === 'hearth' ? this.way(tick) : null;
      this.last = { tick, alert, found: found === null || found === 'shut' ? null : found.open };
    }
    return this.last.found;
  }
}
