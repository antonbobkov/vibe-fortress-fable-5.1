/**
 * The dwarves with no way home (24 § Announcements and the log, No way home): a pit whose ramps lean on
 * nothing any more, a ledge whose stair was dug away. Once a game hour the walker labels (22) tell who stands in
 * a part that neither home nor the map's open edge belongs to; only such a part is looked through.
 *
 * What somebody shut or built on purpose is left alone: a part that a door, a hatch, a bridge, a floodgate or
 * something built parts from home is Cut off's (`cut-off.ts`) to tell of, and one with drink and food of its own, or
 * one that what is marked to be dug will open, is nobody's worry yet.
 *
 * Read-only: every reader it calls is a pure query. Presentation state, not saved: after a load the log's own
 * lines say who was told of.
 */
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { NO_WAY_HOME_SEARCH } from './constants';
import { solid, waysAfter, workedOut } from './dig-ways';
import { besideDeepWater, besideMagma } from './panels/designate';
import { homeLabels, homeOf } from './seal-check';
import { goesWithout, markNoWayHome, SHUT_NEEDS } from './shut-in';
import { labelOf, openLabels } from './shut-out';

/** What lets them out: rock to dig through on their level, a channel from the ledge above that leaves a ramp; null for neither. */
export interface WayOut {
  readonly by: 'dig' | 'channel';
  readonly tile: TileIndex;
}

export interface NoWayHome {
  /** Those in one part, ascending. */
  readonly ids: readonly EntityId[];
  /** Where the first of them stands. */
  readonly tile: TileIndex;
  readonly out: WayOut | null;
}

const SIDES = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

/** Whether the log told of one of these lately. */
export type ToldOf = (ids: readonly EntityId[]) => boolean;

export class WayHomeWatch {
  /** The dwarves told of, until they are home or outside again. */
  readonly told = new Set<EntityId>();
  /** Looked once since the load: until then the log says who was told of. */
  private seeded = false;

  reset(): void {
    this.told.clear();
    this.seeded = false;
  }

  /** The part to tell of after a batch of events, the one with the most dwarves; null for none. */
  check(events: readonly GameEvent[], readers: ReaderSet, registry: Registry, toldOf: ToldOf): NoWayHome | null {
    if (!events.some((event) => event.type === 'HourPassed') || !readers.has('pathing') || !readers.has('10') || !readers.has('13') || !readers.has('14') || !readers.has('03')) return null;
    const parts = partsOf(readers);
    const now = new Set(parts.flatMap(({ ids }) => ids));
    for (const id of this.told) if (!now.has(id)) this.told.delete(id);
    let best: { ids: readonly EntityId[]; tile: TileIndex; ground: ReadonlySet<TileIndex> } | null = null;
    const marked = new Set<EntityId>();
    for (const { ids, tile } of parts) {
      const ground = strandedOn(readers, tile);
      if (ground === null) continue;
      for (const id of ids) marked.add(id);
      if (ids.every((id) => this.told.has(id)) || (best !== null && ids.length <= best.ids.length)) continue;
      if (!this.seeded && toldOf(ids)) { for (const id of ids) this.told.add(id); continue; }
      best = { ids, tile, ground };
    }
    this.seeded = true;
    markNoWayHome(readers, marked);
    if (best === null) return null;
    for (const id of best.ids) this.told.add(id);
    return { ids: best.ids, tile: best.tile, out: wayOut(readers, registry, best.ground) };
  }
}

/** The dwarves in parts that neither home nor the open edge belongs to, by part. */
function partsOf(readers: ReaderSet): { ids: EntityId[]; tile: TileIndex }[] {
  const home = homeOf(readers);
  const inside = home === null ? new Set<number>() : homeLabels(readers, home.footprint);
  if (inside.size === 0) return [];
  const away = readers.of<DwarvesReader>('10').list().filter((id) => (readers.entities.get(id, C.Creature)?.cagedIn ?? 0) === 0)
    .map((id) => ({ id, label: labelOf(readers, id) })).filter(({ label }) => label !== 0 && !inside.has(label)).sort((a, b) => a.id - b.id);
  if (away.length === 0) return [];
  const open = openLabels(readers);
  const parts = new Map<number, { ids: EntityId[]; tile: TileIndex }>();
  for (const { id, label } of away) {
    if (open.has(label)) continue;
    const p = readers.entities.get(id, C.Position);
    if (p === undefined) continue;
    const part = parts.get(label) ?? { ids: [], tile: readers.map.index(p.x, p.y, p.z) };
    part.ids.push(id);
    parts.set(label, part);
  }
  return Array.from(parts.values());
}

/** The ground of the part around `from`, nearest first, when those on it are stranded there; null when it was shut on purpose, feeds them, or is about to be opened. */
function strandedOn(readers: ReaderSet, from: TileIndex): ReadonlySet<TileIndex> | null {
  if (!SHUT_NEEDS.some((need) => goesWithout(readers, from, need))) return null;
  const { pathing } = readers;
  const home = homeOf(readers);
  if (home === null) return null;
  const inside = homeLabels(readers, home.footprint);
  const atHome = (i: TileIndex): boolean => pathing.passable(i, 'walker') && inside.has(pathing.labelOf(i, 'walker'));
  if (reaches(from, throughBuilt(readers), atHome)) return null;
  const changed = workedOut(readers);
  if (changed.size > 0 && reaches(from, waysAfter(readers, changed), atHome)) return null;
  const ground = new Set<TileIndex>([from]);
  for (const i of ground) {
    if (ground.size >= NO_WAY_HOME_SEARCH) break;
    for (const [to] of pathing.edges(i, 'walker')) ground.add(to);
  }
  return ground;
}

/** Whether a walk of `ways` from `from` comes to a tile that `there` tells, within `NO_WAY_HOME_SEARCH` tiles. */
function reaches(from: TileIndex, ways: (i: TileIndex) => readonly TileIndex[], there: (i: TileIndex) => boolean): boolean {
  const seen = new Set<TileIndex>([from]);
  for (const i of seen) {
    if (seen.size >= NO_WAY_HOME_SEARCH) return false;
    for (const to of ways(i)) {
      if (there(to)) return true;
      seen.add(to);
    }
  }
  return false;
}

/** A walker's steps, and those through what was built or shut: a wall, a door, a hatch, a bridge, a rack. */
function throughBuilt(readers: ReaderSet): (i: TileIndex) => TileIndex[] {
  const { map, pathing } = readers;
  const buildings = readers.of<BuildingsReader>('14');
  const built = (i: TileIndex): boolean => buildings.blocksMovementAt(i, 'walker') || (solid(map.kindAt(i)) && (map.flagsAt(i) & TileFlag.Constructed) !== 0);
  return (i) => {
    const here = built(i);
    const out = here ? [] : pathing.edges(i, 'walker').map(([to]) => to);
    const { x, y, z } = map.unpack(i);
    const add = (dx: number, dy: number, dz: number, any: boolean): void => {
      if (!map.inBounds(x + dx, y + dy, z + dz)) return;
      const to = map.index(x + dx, y + dy, z + dz);
      if (built(to) || (any && pathing.passable(to, 'walker'))) out.push(to);
    };
    for (const [dx, dy] of SIDES) add(dx, dy, 0, here);
    // A locked hatch lies over the stair or the ramp it shuts.
    if (buildings.lockedHatchAt(i)) { add(0, 0, -1, true); for (const [dx, dy] of SIDES) add(dx, dy, 0, true); }
    if (map.inBounds(x, y, z + 1) && buildings.lockedHatchAt(map.index(x, y, z + 1))) {
      add(0, 0, 1, true);
      for (const [dx, dy] of SIDES) add(dx, dy, 1, true);
    }
    return out;
  };
}

/** The nearest single cut that joins `ground` to home, by a miner on either side: no wardstone, and nothing beside water or magma. */
export function wayOut(readers: ReaderSet, registry: Registry, ground: ReadonlySet<TileIndex>): WayOut | null {
  const { map, pathing } = readers;
  const home = homeOf(readers);
  const inside = home === null ? new Set<number>() : homeLabels(readers, home.footprint);
  const buildings = readers.of<BuildingsReader>('14');
  /** Nothing the hall has seen runs in by the cut. */
  const dry = (tile: TileIndex, channel: boolean): boolean => !besideDeepWater(map, tile, channel) && !besideMagma(map, tile, channel ? 'channel' : 'dig');
  const at = (x: number, y: number, z: number): TileIndex => (map.inBounds(x, y, z) ? map.index(x, y, z) : -1);
  const atHome = (i: TileIndex): boolean => i >= 0 && pathing.passable(i, 'walker') && inside.has(pathing.labelOf(i, 'walker'));
  const rock = (i: TileIndex): boolean => i >= 0 && map.kindAt(i) === TileKind.Wall && (map.flagsAt(i) & TileFlag.Constructed) === 0 && registry.table<{ id: string; class: string }>('materials').byIndex(map.materialAt(i))?.class !== 'ward';
  let climb: WayOut | null = null;
  for (const i of ground) {
    const { x, y, z } = map.unpack(i);
    for (const [dx, dy] of SIDES) {
      const wall = at(x + dx, y + dy, z);
      if (!rock(wall)) continue;
      const beyond = SIDES.map(([ex, ey]) => [at(x + dx + ex, y + dy + ey, z), at(x + dx + ex, y + dy + ey, z + 1)] as const);
      if (beyond.some(([level]) => atHome(level)) && dry(wall, false)) return { by: 'dig', tile: wall };
      // A channel through the floor over the rock leaves a ramp there, which leans on the rock behind it.
      const over = at(x + dx, y + dy, z + 1);
      if (climb === null && atHome(over) && map.kindAt(over) === TileKind.Floor && buildings.at(over) === 0 && beyond.some(([level, up]) => level >= 0 && solid(map.kindAt(level)) && atHome(up)) && dry(over, true)) {
        climb = { by: 'channel', tile: over };
      }
    }
  }
  return climb;
}
