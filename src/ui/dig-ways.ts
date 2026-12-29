/**
 * The ways a walker has once what is marked is dug (22 § Edges, 03 § Tile transitions), for two questions of 24:
 * whether a dig box takes the wall a ramp leans on and leaves no way up (§ Input model, No way up), and what
 * would let out dwarves who are shut in (§ Announcements and the log, No way home).
 *
 * A step that nothing changes is 22's own; one beside a changed tile is read on the kinds as they will be. A
 * search stops at `DIG_WAY_SEARCH` tiles, and one that got so far has found a way. Read-only.
 */
import type { Command } from '@core/commands';
import { Designation, isSolidBottomed, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { TerrainReader } from '@systems/terrain';
import { DIG_WAY_SEARCH, SEAL_PART_TILES } from './constants';

/** The kinds of the tiles that change, once what is marked is done. */
export type Changed = ReadonlyMap<TileIndex, TileKind>;

const SIDES = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

const STAIRS: Readonly<Record<string, TileKind>> = { stairs_up: TileKind.StairsUp, stairs_down: TileKind.StairsDown, stairs_updown: TileKind.StairsUpDown };
const PENDING: Readonly<Partial<Record<Designation, string>>> = {
  [Designation.Dig]: 'dig', [Designation.Channel]: 'channel', [Designation.Ramp]: 'ramp',
  [Designation.StairsUp]: 'stairs_up', [Designation.StairsDown]: 'stairs_down', [Designation.StairsUpDown]: 'stairs_updown',
};

/** The tile kinds a ramp leans on and a diagonal step may not cut past (22 § Edges). */
export function solid(kind: TileKind): boolean {
  return kind === TileKind.Wall || kind === TileKind.Tree || kind === TileKind.Boulder || kind === TileKind.Fortification;
}

/** Puts in `out` what one job leaves (03 § Tile transitions). */
function work(readers: ReaderSet, out: Map<TileIndex, TileKind>, tile: TileIndex, kind: string): void {
  const { map } = readers;
  const { x, y, z } = map.unpack(tile);
  if (kind === 'dig') out.set(tile, TileKind.Floor);
  else if (kind === 'ramp') {
    out.set(tile, TileKind.Ramp);
    if (map.inBounds(x, y, z + 1)) out.set(map.index(x, y, z + 1), TileKind.Open);
  } else if (kind === 'channel') {
    out.set(tile, TileKind.Open);
    const below = z > 0 ? map.index(x, y, z - 1) : -1;
    if (below >= 0 && !out.has(below) && map.kindAt(below) === TileKind.Wall && (map.flagsAt(below) & TileFlag.Constructed) === 0) out.set(below, TileKind.Ramp);
  } else if (STAIRS[kind] !== undefined) out.set(tile, STAIRS[kind]);
}

/** What the designations among `commands` leave, put in `out`. */
function designated(readers: ReaderSet, out: Map<TileIndex, TileKind>, commands: readonly Command[]): void {
  for (const c of commands) {
    if (c.type !== 'Designate') continue;
    for (const t of c['tiles'] as readonly TileIndex[]) work(readers, out, t, String(c['kind']));
  }
}

/** What is marked on the map now, and `commands` with it, as if it were done. */
export function workedOut(readers: ReaderSet, commands: readonly Command[] = []): Map<TileIndex, TileKind> {
  const out = new Map<TileIndex, TileKind>();
  if (readers.has('03')) for (const d of readers.of<TerrainReader>('03').designations()) {
    const kind = PENDING[d.kind];
    if (kind !== undefined) work(readers, out, d.tile, kind);
  }
  designated(readers, out, commands);
  return out;
}

/** The tiles a walker steps to from a tile once `changed` is done. */
export function waysAfter(readers: ReaderSet, changed: Changed): (from: TileIndex) => TileIndex[] {
  const { map, pathing } = readers;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const at = (x: number, y: number, z: number): TileIndex => (map.inBounds(x, y, z) ? map.index(x, y, z) : -1);
  const kindOf = (i: TileIndex): TileKind => changed.get(i) ?? map.kindAt(i);
  const walkable = (i: TileIndex): boolean => {
    const kind = changed.get(i);
    return kind === undefined ? pathing.passable(i, 'walker') : kind !== TileKind.Open && !solid(kind) && isSolidBottomed(kind);
  };
  const cuts = (i: TileIndex): boolean => (changed.has(i) ? solid(kindOf(i)) : pathing.cornerBlocks(i, 'walker'));
  const up = (k: TileKind): boolean => k === TileKind.StairsUp || k === TileKind.StairsUpDown;
  const down = (k: TileKind): boolean => k === TileKind.StairsDown || k === TileKind.StairsUpDown;
  /** Whether a walker goes from `low` up over the side (dx, dy), or straight up a stair with neither. */
  const climbs = (x: number, y: number, z: number, dx: number, dy: number): boolean => {
    const low = at(x, y, z);
    const over = at(x, y, z + 1);
    const top = at(x + dx, y + dy, z + 1);
    if (low < 0 || over < 0 || top < 0 || !walkable(low) || !walkable(top) || buildings?.lockedHatchAt(over) === true) return false;
    if (dx === 0 && dy === 0) return up(kindOf(low)) && down(kindOf(top));
    return kindOf(low) === TileKind.Ramp && kindOf(over) === TileKind.Open && solid(kindOf(at(x + dx, y + dy, z)));
  };
  return (from) => {
    if (!walkable(from)) return [];
    const { x, y, z } = map.unpack(from);
    let near = false;
    for (let dz = -1; dz <= 1 && !near; dz += 1) for (let dy = -1; dy <= 1 && !near; dy += 1) for (let dx = -1; dx <= 1 && !near; dx += 1) {
      const n = at(x + dx, y + dy, z + dz);
      near = n >= 0 && changed.has(n);
    }
    if (!near) return pathing.edges(from, 'walker').map(([to]) => to);
    const out: TileIndex[] = [];
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const to = dx === 0 && dy === 0 ? -1 : at(x + dx, y + dy, z);
      if (to < 0 || !walkable(to)) continue;
      if (dx !== 0 && dy !== 0 && (cuts(at(x + dx, y, z)) || cuts(at(x, y + dy, z)))) continue;
      out.push(to);
    }
    for (const [dx, dy] of [[0, 0], ...SIDES] as const) {
      if (climbs(x, y, z, dx, dy)) out.push(at(x + dx, y + dy, z + 1));
      if (climbs(x + dx, y + dy, z - 1, -dx, -dy)) out.push(at(x + dx, y + dy, z - 1));
    }
    return out;
  };
}

/** A search that goes a tile at a time from `start`. */
class Spread {
  readonly seen: Set<TileIndex>;
  private readonly queue: TileIndex[];
  private k = 0;
  constructor(start: TileIndex, private readonly ways: (from: TileIndex) => TileIndex[]) {
    this.seen = new Set([start]);
    this.queue = [start];
  }

  get done(): boolean { return this.k >= this.queue.length; }

  step(): void {
    for (const to of this.ways(this.queue[this.k] as TileIndex)) if (!this.seen.has(to)) { this.seen.add(to); this.queue.push(to); }
    this.k += 1;
  }
}

/**
 * 24 § Input model, No way up: the ramps that lead up now and lose every wall they lean on to `commands` (and what
 * is marked already), with no other way left between their foot and where they led. A ledge of less than
 * `SEAL_PART_TILES` tiles that such a ramp led to is nowhere, unless somebody stands on it (`stands`).
 */
export function rampsCut(readers: ReaderSet, commands: readonly Command[], stands: ReadonlySet<TileIndex> = new Set()): readonly TileIndex[] {
  if (!readers.has('pathing')) return [];
  const { map, pathing } = readers;
  const own = new Map<TileIndex, TileKind>();
  designated(readers, own, commands);
  const ramps = new Set<TileIndex>();
  for (const [tile, kind] of own) {
    if (solid(kind) || !solid(map.kindAt(tile)) || (map.flagsAt(tile) & TileFlag.Discovered) === 0) continue;
    const { x, y, z } = map.unpack(tile);
    for (const [dx, dy] of SIDES) {
      const ramp = map.inBounds(x + dx, y + dy, z) ? map.index(x + dx, y + dy, z) : -1;
      if (ramp >= 0 && map.kindAt(ramp) === TileKind.Ramp && !own.has(ramp) && (map.flagsAt(ramp) & TileFlag.Discovered) !== 0) ramps.add(ramp);
    }
  }
  if (ramps.size === 0) return [];
  const ways = waysAfter(readers, workedOut(readers, commands));
  const level = (i: TileIndex): number => map.unpack(i).z;
  const cut: TileIndex[] = [];
  /** The parts a search went all through: a foot with no way up, and a ledge that is nowhere. */
  const pits: ReadonlySet<TileIndex>[] = [];
  const ledges: ReadonlySet<TileIndex>[] = [];
  let looked = 0;
  for (const ramp of [...ramps].sort((a, b) => a - b)) {
    const tops = pathing.edges(ramp, 'walker').map(([to]) => to).filter((to) => level(to) > level(ramp));
    if (tops.length === 0 || ways(ramp).some((to) => level(to) > level(ramp))) continue;
    if (tops.every((top) => ledges.some((part) => part.has(top)))) continue;
    if (pits.some((part) => part.has(ramp) && !tops.some((top) => part.has(top)))) { cut.push(ramp); continue; }
    let joined = false;
    let nowhere = true;
    for (const top of tops) {
      if (joined) break;
      const foot = new Spread(ramp, ways);
      const head = new Spread(top, ways);
      while (!joined && !foot.done && !head.done && looked < DIG_WAY_SEARCH) {
        foot.step();
        head.step();
        looked += 2;
        joined = foot.seen.has(top) || head.seen.has(ramp);
      }
      joined ||= looked >= DIG_WAY_SEARCH;
      if (joined) break;
      if (foot.done) pits.push(foot.seen);
      // The foot may be the smaller part: the ledge is looked through a little further, to tell that it is one.
      while (!head.done && head.seen.size < SEAL_PART_TILES) head.step();
      if (head.done && head.seen.size < SEAL_PART_TILES && ![...head.seen].some((t) => stands.has(t))) ledges.push(head.seen);
      else nowhere = false;
    }
    if (!joined && !nowhere) cut.push(ramp);
  }
  return cut;
}
