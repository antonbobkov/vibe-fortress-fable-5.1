/**
 * Whether a placement seals dwarves away from home (24 § Input model, the build tool): the tiles a
 * placement's finished building would block, with those of every blocking building still planned
 * or under construction, are taken out of 22's walker graph, and the dwarves who reach home now
 * (the hearth, else the wagon) and would reach it no more are the sealed ones: shut out when their
 * side then runs to the map's edge under the sky, else sealed in. It does not refuse the placement:
 * the player may mean it. The build tool asks first when the hearth, a bed or the drink lies behind it (`cutBehind`). Read-only: every reader it calls is a pure query.
 */
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import { CONSTRUCTION_KIND, type BuildingRow, type BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { Strings } from './strings';

/** The dwarves a placement seals from home, and which home: the hall (its hearth) or the wagon. */
export interface Sealed {
  /** Those it seals in: a pocket with no way to the map's edge. */
  readonly ids: readonly EntityId[];
  /** Those it shuts outside, less the soldiers on duty, who are out there on orders. */
  readonly out: readonly EntityId[];
  readonly home: 'hall' | 'wagon';
}

/**
 * The tiles of `footprint` a finished building of `row` blocks for walkers: every tile of a wall or
 * a fortification, or of a building that is not passable, and the `impassableTiles` of one that
 * is. A door, a hatch, a bridge or a floodgate is never counted: it opens.
 */
export function blockedTiles(row: BuildingRow, footprint: readonly TileIndex[]): TileIndex[] {
  if (row.category === 'construction') {
    const kind = CONSTRUCTION_KIND[row.id];
    return kind === TileKind.Wall || kind === TileKind.Fortification ? footprint.slice() : [];
  }
  if (row.passable === false) return footprint.slice();
  const some = row.impassableTiles ?? [];
  return footprint.filter((_, k) => some.includes(k));
}

/** Home: the hearth, else the wagon; null with neither. */
export function homeOf(readers: ReaderSet): { readonly kind: 'hall' | 'wagon'; readonly footprint: readonly TileIndex[] } | null {
  if (!readers.has('14')) return null;
  const buildings = readers.of<BuildingsReader>('14');
  const hearth = buildings.hearth();
  const home = buildings.get(hearth !== 0 ? hearth : buildings.wagon());
  return home === undefined ? null : { kind: hearth !== 0 ? 'hall' : 'wagon', footprint: home.footprint };
}

/** Home's walkable tiles, less the blocked ones: its own footprint's and those beside it on its level. */
export function homeTiles(readers: ReaderSet, footprint: readonly TileIndex[], blocked: ReadonlySet<TileIndex> = new Set()): Set<TileIndex> {
  const map = readers.map;
  const starts = new Set<TileIndex>();
  for (const t of footprint) {
    const { x, y, z } = map.unpack(t);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!map.inBounds(x + dx, y + dy, z)) continue;
        const n = map.index(x + dx, y + dy, z);
        if (!blocked.has(n) && readers.pathing.passable(n, 'walker')) starts.add(n);
      }
    }
  }
  return starts;
}

/** The walker labels (22) of home's tiles now. */
export function homeLabels(readers: ReaderSet, footprint: readonly TileIndex[]): Set<number> {
  return new Set(Array.from(homeTiles(readers, footprint), (t) => readers.pathing.labelOf(t, 'walker')).filter((l) => l !== 0));
}

/** A tile of the outside's rim: at the map's edge, under the sky, where caravans and raids come and go. */
export function atOpenEdge(readers: ReaderSet, tile: TileIndex): boolean {
  const { map } = readers;
  const { x, y } = map.unpack(tile);
  return (x === 0 || y === 0 || x === map.w - 1 || y === map.h - 1) && map.isOutdoor(tile);
}

/** `placed` with the tiles of every blocking building still planned or under construction. */
function withPlanned(readers: ReaderSet, placed: readonly TileIndex[]): Set<TileIndex> {
  const buildings = readers.of<BuildingsReader>('14');
  const blocked = new Set<TileIndex>(placed);
  for (const row of buildings.types()) {
    if (blockedTiles(row, [0]).length === 0 && (row.impassableTiles ?? []).length === 0) continue;
    for (const id of buildings.byType(row.id)) {
      const b = buildings.get(id);
      if (b === undefined || b.state === 'built' || b.state === 'ruined') continue;
      for (const t of blockedTiles(row, b.footprint)) blocked.add(t);
    }
  }
  return blocked;
}

/**
 * Whether blocking `placed` could part anything, by a look round it alone: false when every tile a
 * walker steps to from it still joins the others within two tiles of it, as on open ground. The build
 * tool's preview asks it for each tile the pointer passes, before the search of the whole map.
 */
export function mayPart(readers: ReaderSet, placed: readonly TileIndex[]): boolean {
  if (placed.length === 0 || !readers.has('pathing') || !readers.has('14')) return false;
  const { map, pathing } = readers;
  const blocked = withPlanned(readers, placed);
  const rim = new Set<TileIndex>();
  let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (const t of placed) {
    const at = map.unpack(t);
    x0 = Math.min(x0, at.x - 2); x1 = Math.max(x1, at.x + 2);
    y0 = Math.min(y0, at.y - 2); y1 = Math.max(y1, at.y + 2);
    if (!pathing.passable(t, 'walker')) continue;
    for (const [to] of pathing.edges(t, 'walker')) {
      // A way up or down from the tile: the look round it does not see where that leads.
      if (map.unpack(to).z !== at.z) return true;
      if (!blocked.has(to)) rim.add(to);
    }
  }
  const first = rim.values().next().value;
  if (first === undefined || rim.size === 1) return false;
  const seen = new Set<TileIndex>([first]);
  const queue: TileIndex[] = [first];
  let left = rim.size - 1;
  for (let k = 0; k < queue.length && left > 0; k += 1) {
    const from = queue[k] as TileIndex;
    for (const [to] of pathing.edges(from, 'walker')) {
      if (seen.has(to) || blocked.has(to) || cutsCorner(readers, from, to, blocked)) continue;
      const { x, y, z } = map.unpack(to);
      if (z !== map.unpack(from).z || x < x0 || x > x1 || y < y0 || y > y1) continue;
      seen.add(to);
      queue.push(to);
      if (rim.has(to)) left -= 1;
    }
  }
  return left > 0;
}

/**
 * The dwarves `placed` would seal from home once built, ascending; null when it seals none, or when
 * there is no home, no pathing or no dwarf to ask.
 */
export function sealedBy(readers: ReaderSet, placed: readonly TileIndex[]): Sealed | null {
  if (placed.length === 0 || !readers.has('pathing') || !readers.has('10')) return null;
  const pathing = readers.pathing;
  const map = readers.map;
  const home = homeOf(readers);
  if (home === null) return null;
  // Every blocking building not yet built stands with this one.
  const blocked = withPlanned(readers, placed);
  const starts = homeTiles(readers, home.footprint, blocked);
  const homeSide = new Set(Array.from(starts, (t) => pathing.labelOf(t, 'walker')).filter((l) => l !== 0));
  // The dwarves who reach home now: where each stands, or, on a tile the building will block, the tiles beside it.
  const waiting = new Map<EntityId, TileIndex[]>();
  for (const id of readers.of<DwarvesReader>('10').list()) {
    const p = readers.entities.get(id, C.Position);
    if (p === undefined) continue;
    const at = map.index(p.x, p.y, p.z);
    if (!homeSide.has(pathing.labelOf(at, 'walker'))) continue;
    waiting.set(id, blocked.has(at) ? besides(readers, at, blocked) : [at]);
  }
  if (waiting.size === 0) return null;
  const want = new Map<TileIndex, EntityId[]>();
  for (const [id, tiles] of waiting) for (const t of tiles) want.set(t, [...want.get(t) ?? [], id]);
  // Flood a side of the graph without the blocked tiles, until `done` says it is enough.
  const seen = new Set<TileIndex>(starts);
  const flood = (queue: TileIndex[], met: (t: TileIndex) => void, done: () => boolean): void => floodWays(readers, blocked, seen, queue, met, done);
  // Home's side first: every dwarf it meets keeps its way.
  flood(Array.from(starts), (t) => { for (const id of want.get(t) ?? []) waiting.delete(id); }, () => waiting.size === 0);
  if (waiting.size === 0) return null;
  // Then the side of each dwarf left: outside when it runs to the open edge of the map.
  const left = Array.from(waiting.keys()).sort((a, b) => a - b);
  const outside = new Set<EntityId>();
  const sided = new Set<EntityId>();
  for (const id of left) {
    const from = (waiting.get(id) ?? []).filter((t) => !seen.has(t));
    if (sided.has(id) || from.length === 0) continue;
    const side = new Set<EntityId>([id]);
    let edge = false;
    for (const t of from) seen.add(t);
    flood([...from], (t) => {
      for (const other of want.get(t) ?? []) if (waiting.has(other)) side.add(other);
      if (atOpenEdge(readers, t)) edge = true;
    }, () => false);
    for (const other of side) { sided.add(other); if (edge) outside.add(other); }
  }
  const combat = readers.has('16') ? readers.of<CombatReader>('16') : null;
  const ids = left.filter((id) => !outside.has(id));
  const out = left.filter((id) => outside.has(id) && combat?.onDuty(id) !== true);
  return ids.length === 0 && out.length === 0 ? null : { ids, out, home: home.kind };
}

/** What `placed` parts from home once built, with no dwarf in it. */
export interface WayShut {
  /** The zones with ground home reaches now and none it would reach then, by id, each with a tile of it. */
  readonly rooms: readonly { readonly zone: EntityId; readonly tile: TileIndex }[];
  /** Home reaches the map's open edge now, by the way this shuts, and no more then. */
  readonly out: boolean;
  /** The walkable tiles of the parts shut off that do not run to the open edge. */
  readonly tiles: number;
}

/**
 * What `placed` shuts off from home once built, on the far side of the placed tiles. A side that runs to the open
 * edge of the map is no room, and a zone that keeps some of its ground is not shut off. Null when the way stays open.
 */
export function wayShutBy(readers: ReaderSet, placed: readonly TileIndex[]): WayShut | null {
  if (!mayPart(readers, placed)) return null;
  const { pathing } = readers;
  const home = homeOf(readers);
  if (home === null) return null;
  const buildings = readers.of<BuildingsReader>('14');
  const blocked = withPlanned(readers, placed);
  const starts = homeTiles(readers, home.footprint, blocked);
  const homeSide = new Set(Array.from(starts, (t) => pathing.labelOf(t, 'walker')).filter((l) => l !== 0));
  const reachedNow = (t: TileIndex): boolean => pathing.passable(t, 'walker') && homeSide.has(pathing.labelOf(t, 'walker'));
  const rim = new Set(placed.filter(reachedNow).flatMap((t) => pathing.edges(t, 'walker').map(([to]) => to)).filter((t) => !blocked.has(t) && !starts.has(t)));
  const seen = new Set<TileIndex>(starts);
  let homeOpen = false;
  floodWays(readers, blocked, seen, Array.from(starts), (t) => { rim.delete(t); homeOpen ||= atOpenEdge(readers, t); }, () => rim.size === 0);
  if (rim.size === 0) return null;
  const cut = new Set<TileIndex>();
  let open = false;
  for (const from of rim) {
    if (cut.has(from) || seen.has(from)) continue;
    const part = new Set<TileIndex>([from]);
    let edge = false;
    floodWays(readers, blocked, part, [from], (t) => { edge ||= atOpenEdge(readers, t); }, () => edge);
    if (edge) { open = true; for (const t of part) seen.add(t); } else for (const t of part) cut.add(t);
  }
  const zones = new Set(Array.from(cut).flatMap((t) => buildings.zonesAt(t)));
  const rooms = Array.from(zones).sort((a, b) => a - b).flatMap((zone) => {
    const ground = (buildings.zone(zone)?.tiles ?? []).filter((t) => !blocked.has(t) && reachedNow(t));
    return ground.length > 0 && ground.every((t) => cut.has(t)) ? [{ zone, tile: ground[0] as TileIndex }] : [];
  });
  const out = open && !homeOpen && home.kind === 'hall';
  return rooms.length === 0 && !out && cut.size === 0 ? null : { rooms, out, tiles: cut.size };
}

/** What a placement would leave no way to, for the question asked first (T-1827). */
export interface CutBehind {
  /** The dwarves who would have no way to the hearth. */
  readonly dwarves: number;
  /** The built beds that home reaches now and would not then. */
  readonly beds: number;
  /** Home would reach less than half of the drink it reaches now. */
  readonly drink: boolean;
}

/**
 * 24 § Input model: whether `placed` closes the only way between home and a bed or the drink, or between dwarves and the
 * hearth; null when none of these lies behind it.
 */
export function cutBehind(readers: ReaderSet, placed: readonly TileIndex[]): CutBehind | null {
  if (!mayPart(readers, placed)) return null;
  const home = homeOf(readers);
  if (home === null) return null;
  const { pathing } = readers;
  const buildings = readers.of<BuildingsReader>('14');
  const blocked = withPlanned(readers, placed);
  const starts = homeTiles(readers, home.footprint, blocked);
  const homeSide = new Set(Array.from(starts, (t) => pathing.labelOf(t, 'walker')).filter((l) => l !== 0));
  const kept = new Set<TileIndex>(starts);
  floodWays(readers, blocked, kept, Array.from(starts), () => {}, () => false);
  const beds = buildings.byTag('sleep').filter((id) => {
    const bed = buildings.get(id);
    return bed?.state === 'built' && !bed.footprint.some((t) => kept.has(t)) && bed.footprint.some((t) => pathing.passable(t, 'walker') && homeSide.has(pathing.labelOf(t, 'walker')));
  }).length;
  const from = starts.values().next().value;
  let drink = false;
  if (from !== undefined && readers.has('13')) {
    const items = readers.of<ItemsReader>('13');
    const now = items.countReachable({ drinkable: true }, from);
    drink = now > 0 && !items.foundWithin({ drinkable: true }, Math.ceil(now / 2), true, from, kept);
  }
  const sealed = home.kind === 'hall' ? sealedBy(readers, placed) : null;
  const dwarves = sealed === null ? 0 : sealed.ids.length + sealed.out.length;
  return dwarves === 0 && beds === 0 && !drink ? null : { dwarves, beds, drink };
}

/** Walk on from `queue` over the walker's steps without the blocked tiles, marking `seen`, until `done`. */
function floodWays(readers: ReaderSet, blocked: ReadonlySet<TileIndex>, seen: Set<TileIndex>, queue: TileIndex[], met: (t: TileIndex) => void, done: () => boolean): void {
  for (const t of queue) met(t);
  for (let k = 0; k < queue.length && !done(); k += 1) {
    const from = queue[k] as TileIndex;
    for (const [to] of readers.pathing.edges(from, 'walker')) {
      if (seen.has(to) || blocked.has(to) || cutsCorner(readers, from, to, blocked)) continue;
      seen.add(to);
      queue.push(to);
      met(to);
    }
  }
}

/** 14 § Burial: whether a dwarf can come to stand beside a coffin; `reached` says it of a tile. */
export function coffinReached(readers: ReaderSet, id: EntityId, reached: (tile: TileIndex) => boolean): boolean {
  const none = new Set<TileIndex>();
  return readers.of<BuildingsReader>('14').get(id)?.footprint.some((t) => besides(readers, t, none).some(reached)) === true;
}

/**
 * 14 § Burial: another coffin that stands between a coffin nobody reaches and the ground they walk on: with it gone the
 * way is open; 0 when it is something else that shuts the way.
 */
export function coffinBefore(readers: ReaderSet, id: EntityId, reached: (tile: TileIndex) => boolean): EntityId {
  const buildings = readers.of<BuildingsReader>('14');
  const none = new Set<TileIndex>();
  const coffins = new Map<TileIndex, EntityId>();
  for (const other of buildings.byTag('coffin')) if (other !== id) for (const t of buildings.get(other)?.footprint ?? []) coffins.set(t, other);
  const queue = [...(buildings.get(id)?.footprint ?? [])];
  const seen = new Set<TileIndex>(queue);
  for (let k = 0; k < queue.length && seen.size < COFFIN_POCKET_TILES; k += 1) {
    const at = queue[k] as TileIndex;
    const next = [...besides(readers, at, none), ...around(readers, at).filter((t) => coffins.has(t))];
    for (const to of next) {
      if (seen.has(to)) continue;
      seen.add(to);
      const coffin = coffins.get(to);
      if (coffin !== undefined && besides(readers, to, none).some(reached)) return coffin;
      queue.push(to);
    }
  }
  return 0;
}

/** 14 § Burial, Remains: " No coffin stands free: build one [b]." while the hall has none that is kept for nobody; else ''. */
export function coffinLack(readers: ReaderSet, strings: Strings): string {
  return freeForStranger(readers) ? '' : strings.get('announce.bog_body.no_coffin');
}

/** Whether a coffin stands empty and is kept for nobody, as a stranger's remains need. */
export function freeForStranger(readers: ReaderSet): boolean {
  if (!readers.has('14')) return true;
  const buildings = readers.of<BuildingsReader>('14');
  return buildings.freeCoffins().some((id) => (buildings.get(id)?.ownerId ?? 0) === 0);
}

/** The most tiles {@link coffinBefore} looks at behind the coffins. */
const COFFIN_POCKET_TILES = 256;

/** 03 § Blasting, a stair broken (`StairsBlown`): whether nothing else joins its two ends, on tiles the player knows. */
export function stairsCut(readers: ReaderSet, event: Readonly<Record<string, unknown>>): boolean {
  const { map, pathing } = readers;
  const foot = Number(event['foot'] ?? -1);
  if (foot < 0 || (map.flagsAt(Number(event['tile'])) & TileFlag.Discovered) === 0) return false;
  const label = (t: TileIndex): number => pathing.passable(t, 'walker') ? pathing.labelOf(t, 'walker') : 0;
  const below = label(foot);
  const above = new Set((event['heads'] as readonly TileIndex[]).map(label).filter((l) => l !== 0));
  return below !== 0 && above.size > 0 && !above.has(below);
}

/** The eight tiles beside `at` on its level. */
function around(readers: ReaderSet, at: TileIndex): TileIndex[] {
  const map = readers.map;
  const { x, y, z } = map.unpack(at);
  const out: TileIndex[] = [];
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if ((dx !== 0 || dy !== 0) && map.inBounds(x + dx, y + dy, z)) out.push(map.index(x + dx, y + dy, z));
  return out;
}

/** The walkable tiles beside `at` on its level that no blocked tile covers. */
function besides(readers: ReaderSet, at: TileIndex, blocked: ReadonlySet<TileIndex>): TileIndex[] {
  return around(readers, at).filter((n) => !blocked.has(n) && readers.pathing.passable(n, 'walker'));
}

/** A diagonal step on one level past a corner the placement blocks (22 § Movement: no corner is cut). */
function cutsCorner(readers: ReaderSet, from: TileIndex, to: TileIndex, blocked: ReadonlySet<TileIndex>): boolean {
  const map = readers.map;
  const a = map.unpack(from);
  const b = map.unpack(to);
  if (a.z !== b.z || a.x === b.x || a.y === b.y) return false;
  return blocked.has(map.index(b.x, a.y, a.z)) || blocked.has(map.index(a.x, b.y, a.z));
}
