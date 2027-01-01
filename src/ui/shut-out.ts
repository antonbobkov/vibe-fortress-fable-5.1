/**
 * The dwarves shut outside when the way in is closed (24 § Announcements and the log, Shut outside; 19 §
 * Hearth alert retreat). A wall or a fortification finished, a door or a hatch locked, a bridge raised or
 * a floodgate closed is a closing. After a batch of events with one, the walker labels (22) as they then
 * stand tell who has no way to the hearth (the wagon): a dwarf in a region that runs to the open edge of
 * the map, which a closed tile of the batch parted from home's. That it had a way before needs no memory: a
 * tile that could be walked, and lies beside both regions, joined them. So no way is searched, and nothing
 * at all is read while nothing closes.
 *
 * Read-only: every reader it calls is a pure query. Presentation state, not saved.
 */
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import { SHUT_OUT_NEAR_TILES, SHUT_OUT_WAIT_TICKS } from './constants';
import { atOpenEdge, blockedTiles, homeLabels, homeOf } from './seal-check';

/** What closed the way, for what would open it: an alert's lock, a lock by hand or lever, a raised bridge, or something built. */
export type ClosedBy = 'alert' | 'lock' | 'bridge' | 'built';

export interface ShutOut {
  /** The dwarves shut outside, those with a title first, then ascending. */
  readonly ids: readonly EntityId[];
  /** They all stand within `SHUT_OUT_NEAR_TILES` of the first. */
  readonly near: boolean;
  readonly by: ClosedBy;
  /** The building that closed the way. */
  readonly buildingId: EntityId;
  /** All of them are wounded: named as the way was shut, or now that they would come home (T-1557). */
  readonly wounded?: true;
  /** One of them at least is wounded: a danger line (T-1732). */
  readonly bleeds?: true;
}

/** 14's `AlertDoorGaveUp`: a door that stopped waiting for those outside, as a foe was nearer to it (19 § Hearth alert retreat, A foe at the door). */
export interface DoorGaveUp {
  readonly id: EntityId;
  readonly foes: number;
  readonly steps: number;
  readonly outside: readonly EntityId[];
}

/** The first door of a batch that stopped waiting, or null. */
export function doorGaveUp(events: readonly GameEvent[]): DoorGaveUp | null {
  const event = events.find((e) => e.type === 'AlertDoorGaveUp');
  return event === undefined ? null : { id: Number(event['id']), foes: Number(event['foes']), steps: Number(event['steps']), outside: event['outside'] as readonly EntityId[] };
}

export interface Closing {
  readonly id: EntityId;
  readonly by: ClosedBy;
  readonly tiles: readonly TileIndex[];
  /** Nothing stands there: the way itself was dug or taken away ({@link CutOffWatch} alone asks of these). */
  readonly gone?: true;
}

/** The states a `BuildingStateChanged` gives of a building that closes, and what closed it. */
const CLOSED_STATES: Readonly<Record<string, ClosedBy>> = { locked: 'lock', raised: 'bridge', closed: 'built' };
/** The closing named when several in a batch part the same dwarves: the one the player opens most easily. */
const ORDER: readonly ClosedBy[] = ['alert', 'lock', 'bridge', 'built'];

export class ShutOutWatch {
  /** The dwarves already told of, until each has a way home again. */
  readonly told = new Set<EntityId>();
  /** Of those, the ones told of as wounded: once for each, until it has a way home again (T-1732). */
  private readonly bled = new Set<EntityId>();
  /** The dwarves an alert's locks shut out with none left at home: told unless 14 says it of the whole fortress first. */
  private held: { readonly found: ShutOut; readonly tick: number } | null = null;

  /** Another fortress: nobody is told of yet. */
  reset(): void {
    this.told.clear();
    this.bled.clear();
    this.held = null;
  }

  /** Those a batch of events shut outside, when some were who are not yet told of; null for none. */
  check(events: readonly GameEvent[], readers: ReaderSet): ShutOut | null {
    const tick = readers.calendar.tick;
    const found = this.look(events, readers);
    if (found !== null && !found.empty) return found.shut;
    // 14 § Doors and hatches: `FortressShutOut` comes a buildings tick or two after the lock, or not at all.
    const wounded = found === null ? this.wounded(events, readers) : null;
    if (wounded !== null) return wounded;
    if (found !== null) this.held = { found: found.shut, tick };
    if (this.held === null) return null;
    if (events.some((event) => event.type === 'FortressShutOut')) { this.held = null; return null; }
    if (tick - this.held.tick < SHUT_OUT_WAIT_TICKS) return null;
    const late = this.held.found;
    this.held = null;
    // Those who have come in meanwhile, or died, are not told of.
    const ids = late.ids.filter((id) => this.told.has(id) && readers.entities.alive(id));
    return ids.length === 0 ? null : { ...late, ids };
  }

  /**
   * T-1557, T-1732: the soldiers on duty, and those told of before, unhurt, whom the batch made patients and whom a door, a hatch, a bridge or a floodgate that is shut
   * now parts from home. They were sent out, so the closing did not name them; wounded, they would come in.
   */
  private wounded(events: readonly GameEvent[], readers: ReaderSet): ShutOut | null {
    if (!events.some((event) => event.type === 'PatientAdmitted') || !readers.has('pathing') || !readers.has('14') || !readers.has('16')) return null;
    const combat = readers.of<CombatReader>('16');
    const hurt = [...new Set(events.flatMap((event) => (event.type === 'PatientAdmitted' ? [Number(event['id'])] : [])))]
      .filter((id) => !this.bled.has(id) && readers.entities.alive(id) && (this.told.has(id) || combat.onDuty(id))).sort((a, b) => a - b);
    const parted = hurt.length === 0 ? null : partedNow(readers);
    if (parted === null) return null;
    const ways = hurt.flatMap((id) => {
      const closers = parted.get(labelOf(readers, id));
      return closers === undefined ? [] : [{ id, closers }];
    });
    const closing = ORDER.flatMap((kind) => ways.flatMap(({ closers }) => closers.filter((c) => c.by === kind)))[0];
    if (closing === undefined) return null;
    const ids = ways.map(({ id }) => id);
    for (const id of ids) { this.told.add(id); this.bled.add(id); }
    return { ids, near: standNear(readers, ids), by: closing.by, buildingId: closing.id, wounded: true, bleeds: true };
  }

  /** The dwarves the batch shut out who are not yet told of, and whether an alert's lock left none at home. */
  private look(events: readonly GameEvent[], readers: ReaderSet): { shut: ShutOut; empty: boolean } | null {
    let changed = false;
    const closings: Closing[] = [];
    for (const event of events) {
      // A way dug open has no event of its own: those told of are looked at each hour.
      if (event.type === 'HourPassed' && this.told.size > 0) changed = true;
      if (event.type !== 'BuildingCompleted' && event.type !== 'BuildingStateChanged' && event.type !== 'BuildingRemoved') continue;
      changed = true;
      const closing = event.type === 'BuildingRemoved' ? null : closingOf(event as unknown as Record<string, unknown>, event.type, readers);
      if (closing !== null) closings.push(closing);
    }
    if (!changed || (closings.length === 0 && this.told.size === 0) || !readers.has('pathing') || !readers.has('10')) return null;
    const home = homeOf(readers);
    if (home === null) return null;
    const inside = homeLabels(readers, home.footprint);
    if (inside.size === 0) return null;
    const dwarves = readers.of<DwarvesReader>('10').list().map((id) => ({ id, label: labelOf(readers, id) }));
    const cut = new Set(dwarves.filter(({ label }) => label !== 0 && !inside.has(label)).map(({ id }) => id));
    // A way was opened, or a dwarf is gone: the next closing tells of it again. A door that stands open for one who is brought in (16 § Squads)
    // shuts again in a moment, and nobody is told of twice for it.
    const forOne = this.told.size > 0 && readers.has('14') && ['door', 'hatch'].some((tag) => readers.of<BuildingsReader>('14').byTag(tag).some((id) => readers.of<BuildingsReader>('14').get(id)?.settings['carryIn'] === true));
    if (!forOne) for (const id of this.told) if (!cut.has(id)) { this.told.delete(id); this.bled.delete(id); }
    if (closings.length === 0 || cut.size === 0) return null;
    const parted = partedFrom(readers, inside, closings);
    const outside = openLabels(readers);
    const combat = readers.has('16') ? readers.of<CombatReader>('16') : null;
    const ids: EntityId[] = [];
    const by = new Set<Closing>();
    for (const { id, label } of dwarves) {
      const closers = parted.get(label);
      if (!cut.has(id) || this.told.has(id) || closers === undefined || !outside.has(label)) continue;
      // A squad under orders stands out there because it was sent; one of it that is wounded would come in.
      if (combat?.onDuty(id) === true && !readers.entities.has(id, C.Patient)) continue;
      this.told.add(id);
      ids.push(id);
      for (const closing of closers) by.add(closing);
    }
    const closing = ORDER.flatMap((kind) => [...by].filter((c) => c.by === kind))[0];
    if (closing === undefined) return null;
    const empty = [...by].some((c) => c.by === 'alert') && dwarves.every(({ label }) => label !== 0 && !inside.has(label));
    const titled = (id: EntityId): number => (readers.of<DwarvesReader>('10').titles(id).length > 0 ? 0 : 1);
    ids.sort((a, b) => titled(a) - titled(b) || a - b);
    const hurt = ids.filter((id) => readers.entities.has(id, C.Patient));
    for (const id of hurt) this.bled.add(id);
    return {
      shut: {
        ids, near: standNear(readers, ids), by: closing.by, buildingId: closing.id,
        ...(hurt.length === ids.length ? { wounded: true as const } : {}), ...(hurt.length > 0 ? { bleeds: true as const } : {}),
      }, empty,
    };
  }
}

/** The labels that a door, a hatch, a bridge or a floodgate that is shut now parts from home's, each with the closings on the way; null for none. */
function partedNow(readers: ReaderSet): Map<number, readonly Closing[]> | null {
  const home = homeOf(readers);
  const inside = home === null ? null : homeLabels(readers, home.footprint);
  if (inside === null || inside.size === 0) return null;
  const buildings = readers.of<BuildingsReader>('14');
  const shut = ['door', 'hatch', 'bridge', 'floodgate'].flatMap((tag) => buildings.byTag(tag)).flatMap((id) =>
    closingOf({ id, state: buildings.mechanismState(id) }, 'BuildingStateChanged', readers) ?? []);
  return shut.length === 0 ? null : partedFrom(readers, inside, shut);
}

/** What is shut now between a dwarf and home, the one of several that the player opens most easily; null when he has a way home, or nothing that opens is what parts him. */
export function shutBeforeHome(readers: ReaderSet, id: EntityId): Closing | null {
  if (!readers.has('pathing') || !readers.has('14')) return null;
  const closers = partedNow(readers)?.get(labelOf(readers, id)) ?? [];
  return ORDER.flatMap((by) => closers.filter((c) => c.by === by))[0] ?? null;
}

/** Whether they all stand within `SHUT_OUT_NEAR_TILES` of the first. */
function standNear(readers: ReaderSet, ids: readonly EntityId[]): boolean {
  const first = readers.entities.get(ids[0] as EntityId, C.Position);
  return ids.every((id) => {
    const p = readers.entities.get(id, C.Position);
    return p !== undefined && first !== undefined && Math.max(Math.abs(p.x - first.x), Math.abs(p.y - first.y)) <= SHUT_OUT_NEAR_TILES;
  });
}

/** What an event closed, with the tiles a walker can no longer enter; null when it closed nothing. */
export function closingOf(event: Record<string, unknown>, type: string, readers: ReaderSet): Closing | null {
  if (!readers.has('14')) return null;
  const buildings = readers.of<BuildingsReader>('14');
  const id = Number(event['id']);
  const b = buildings.get(id);
  if (b === undefined) return null;
  if (type === 'BuildingCompleted') {
    const row = buildings.types().find((r) => r.id === event['buildingType']);
    // A floodgate is built shut.
    const tiles = row === undefined ? [] : buildings.mechanismState(id) === 'closed' ? b.footprint : blockedTiles(row, b.footprint);
    return tiles.length === 0 ? null : { id, by: 'built', tiles };
  }
  const by = CLOSED_STATES[String(event['state'])];
  if (by === undefined) return null;
  return { id, by: by === 'lock' && b.mode === 'lock_on_alert' ? 'alert' : by, tiles: b.footprint };
}

/** The labels of the regions that run to the open edge of the map. */
export function openLabels(readers: ReaderSet): Set<number> {
  const { map, pathing } = readers;
  const out = new Set<number>();
  const look = (x: number, y: number): void => {
    const z = map.columnSurfaceZ(x, y);
    for (const at of [z, z + 1]) {
      if (at < 0 || !map.inBounds(x, y, at)) continue;
      const tile = map.index(x, y, at);
      const label = atOpenEdge(readers, tile) ? pathing.labelOf(tile, 'walker') : 0;
      if (label !== 0) out.add(label);
    }
  };
  for (let x = 0; x < map.w; x += 1) { look(x, 0); look(x, map.h - 1); }
  for (let y = 1; y < map.h - 1; y += 1) { look(0, y); look(map.w - 1, y); }
  return out;
}

/** What lies beside each closing: the walker regions, a tile of each, and the other closings its own tiles touch. */
export function touching(readers: ReaderSet, closings: readonly Closing[]): Map<Closing, { labels: Set<number>; next: Set<Closing>; at: Map<number, TileIndex> }> {
  const { map, pathing } = readers;
  const at = new Map<TileIndex, Closing>();
  for (const closing of closings) for (const t of closing.tiles) at.set(t, closing);
  const beside = new Map<Closing, { labels: Set<number>; next: Set<Closing>; at: Map<number, TileIndex> }>();
  for (const [tile, closing] of at) {
    const entry = beside.get(closing) ?? { labels: new Set<number>(), next: new Set<Closing>(), at: new Map<number, TileIndex>() };
    beside.set(closing, entry);
    const meet = (n: TileIndex): void => {
      const label = pathing.passable(n, 'walker') ? pathing.labelOf(n, 'walker') : 0;
      if (label === 0) return;
      entry.labels.add(label);
      if (!entry.at.has(label)) entry.at.set(label, n);
    };
    const { x, y, z } = map.unpack(tile);
    for (let dz = -1; dz <= 1; dz += 1) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx === 0 && dy === 0 && dz === 0) || !map.inBounds(x + dx, y + dy, z + dz)) continue;
      const n = map.index(x + dx, y + dy, z + dz);
      const other = at.get(n);
      if (dz === 0 && other !== undefined) { if (other !== closing) entry.next.add(other); continue; }
      // Up and down only by a stair or a ramp there.
      if (dz !== 0 && !climbs(map.kindAt(n))) continue;
      meet(n);
    }
    if (closing.gone !== true) continue;
    // What was dug away may leave the digger at the bottom of the hole.
    if (z + 1 < map.d && leanedOn(readers, tile)) meet(map.index(x, y, z + 1));
    let down = z;
    while (down > 0 && map.kindAt(map.index(x, y, down)) === TileKind.Open) down -= 1;
    if (down < z) meet(map.index(x, y, down));
  }
  return beside;
}

/**
 * The labels the closings parted from home's, each with the closings on the way: closed tiles that touch, and the
 * regions beside them, were one walk before (the two doors of an airlock locked in one batch join the outside to
 * the hall through the room between them). The way is the shortest in closings, so a wall elsewhere is not named.
 */
export function partedFrom(readers: ReaderSet, inside: ReadonlySet<number>, closings: readonly Closing[]): Map<number, readonly Closing[]> {
  const beside = touching(readers, closings);
  const out = new Map<number, readonly Closing[]>();
  const reached = new Map<Closing, readonly Closing[]>();
  let front: { labels: Set<number>; closings: Set<Closing>; way: readonly Closing[] }[] = [{ labels: new Set(inside), closings: new Set(), way: [] }];
  while (front.length > 0) {
    const next: typeof front = [];
    for (const { labels, closings: touching, way } of front) {
      for (const [closing, entry] of beside) {
        if (reached.has(closing) || !(touching.has(closing) || [...entry.labels].some((l) => labels.has(l)))) continue;
        const to = [...way, closing];
        reached.set(closing, to);
        const fresh = new Set([...entry.labels].filter((l) => !inside.has(l) && !out.has(l)));
        for (const label of fresh) out.set(label, to);
        next.push({ labels: fresh, closings: entry.next, way: to });
      }
    }
    front = next;
  }
  return out;
}

/** Whether a ramp beside the tile led up over it while there was rock there: it leans on nothing now. */
function leanedOn(readers: ReaderSet, tile: TileIndex): boolean {
  const { map } = readers;
  const { x, y, z } = map.unpack(tile);
  return map.kindAt(tile) !== TileKind.Open && ([[0, -1], [-1, 0], [1, 0], [0, 1]] as const).some(([dx, dy]) => map.inBounds(x + dx, y + dy, z) &&
    map.kindAt(map.index(x + dx, y + dy, z)) === TileKind.Ramp && map.kindAt(map.index(x + dx, y + dy, z + 1)) === TileKind.Open);
}

function climbs(kind: TileKind): boolean {
  return kind === TileKind.Ramp || kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown;
}

export function labelOf(readers: ReaderSet, id: EntityId): number {
  const p = readers.entities.get(id, C.Position);
  return p === undefined ? 0 : readers.pathing.labelOf(readers.map.index(p.x, p.y, p.z), 'walker');
}
