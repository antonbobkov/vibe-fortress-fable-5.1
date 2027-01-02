/**
 * The dwarves something the player did leaves with no way to the drink or the food in the stores (24 §
 * Announcements and the log, Cut off): a rack finished in the only doorway, a wall, a door or a hatch locked, a
 * bridge raised, a floodgate closed, a stair dug away or a floor taken up; and a tree that stands in the way, which
 * in an older save may have grown up before a door (07 lets none grow there now).
 *
 * What was closed or taken away is remembered as its events come, while it stands between two walker regions
 * (22). Once a game hour, and only while something is remembered, the labels tell which dwarves reach none of
 * what the stores hold, and which closing parted them from it. No way is searched for that: a dwarf shut in
 * with a brook of its own costs one search for the water.
 *
 * Read-only: every reader it calls is a pure query. Presentation state, not saved: after a load the closings
 * are read off the buildings and the trees, and the log's own lines say what was told.
 */
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import { CUT_OFF_MEANT_DAYS, CUT_OFF_REST_TICKS, SEAL_PREVIEW_TICKS } from './constants';
import { raidOnMap } from './raid-lines';
import { homeLabels, homeOf } from './seal-check';
import { markCutOff, SHUT_NEEDS, storeOutOfReach, type ShutNeed } from './shut-in';
import { closingOf, labelOf, openLabels, partedFrom, touching, type Closing } from './shut-out';

/** What stands in the way now: a door or hatch locked, a bridge raised, a floodgate closed, something built, or a way taken away. */
export type CutBy = 'locked' | 'raised' | 'closed' | 'built' | 'gone' | 'tree';

export interface CutOff {
  /** The dwarves cut off, ascending. */
  readonly ids: readonly EntityId[];
  /** What they no longer reach in the stores, the drink first. */
  readonly needs: readonly ShutNeed[];
  readonly by: CutBy;
  /** The building in the way; 0 for a way taken away, and for a tree. */
  readonly buildingId: EntityId;
  readonly tile: TileIndex;
}

/** A closing and when it came; `tree`: a grown tree is what stands there. */
type Shut = Closing & { readonly tick: number; readonly tree?: true };

/** The jobs that take a way away where they are done. */
const TAKES_AWAY: ReadonlySet<string> = new Set(['dig', 'channel', 'carve_stairs', 'carve_ramp', 'remove_construction']);
/** The buildings that open and shut at will; under an alert or with raiders about they are shut on purpose. */
const OPENS = ['door', 'hatch', 'bridge', 'floodgate'] as const;

/** When the log last told of one of these tiles as what cuts dwarves off, or of any with null; undefined for never. */
export type ToldAt = (tiles: readonly TileIndex[] | null) => number | undefined;

export class CutOffWatch {
  /** What was closed or taken away and still parts two regions, the oldest first; a way taken away, and a tree, by its tile, negative. */
  private readonly closings = new Map<number, Shut>();
  /** The dwarves told of, or shut in again by what was told of lately, until they reach the stores. */
  private readonly told = new Set<EntityId>();
  /** The dwarves cut off now, as the Units panel marks them, with what each lacks. */
  private cut = new Map<EntityId, readonly ShutNeed[]>();
  /** Of those, the ones a tree cuts off, with its tile. */
  private trees = new Map<EntityId, TileIndex>();
  private looked = 0;
  private seeded = false;

  reset(): void {
    this.closings.clear();
    this.told.clear();
    this.cut.clear();
    this.trees.clear();
    this.seeded = false;
  }

  /**
   * Those to tell of after a batch of events; null for none. `elsewhere` are the dwarves the line of those shut
   * outside has named, and `toldAt` reads the log.
   */
  check(events: readonly GameEvent[], readers: ReaderSet, elsewhere: ReadonlySet<EntityId>, toldAt: ToldAt): CutOff | null {
    const tick = readers.calendar.tick;
    let hour = false;
    let changed = false;
    const removed = events.some((event) => event.type === 'BuildingRemoved');
    for (const event of events) {
      if (event.type === 'HourPassed') hour = true;
      else if (event.type === 'BuildingCompleted' || event.type === 'BuildingStateChanged' || event.type === 'BuildingRemoved') {
        changed = true;
        const id = Number(event['id']);
        const closing = event.type === 'BuildingRemoved' ? null : closingOf(event as unknown as Record<string, unknown>, event.type, readers);
        // The newest closing goes last: it is the one that shut the way.
        this.closings.delete(id);
        if (closing !== null) this.closings.set(id, { ...closing, tick });
      } else if (event.type === 'JobCompleted' && TAKES_AWAY.has(String(event['jobType']))) this.takenAway(Number(event['target']), tick);
      else if (event.type === 'TilesChanged') {
        changed = true;
        // A bridge or a floor taken apart: its building is gone, and its tiles are open.
        if (removed) for (const t of event['tiles'] as readonly TileIndex[]) if (readers.map.kindAt(t) === TileKind.Open) this.takenAway(t, tick);
      }
    }
    if (!hour) {
      if (changed && this.cut.size > 0 && Math.abs(tick - this.looked) >= SEAL_PREVIEW_TICKS) this.look(readers, tick);
      return null;
    }
    if (!readers.has('pathing') || !readers.has('10') || !readers.has('13') || !readers.has('14')) return null;
    if (!this.seeded) this.seed(readers);
    return this.news(readers, elsewhere, toldAt, tick);
  }

  private takenAway(tile: TileIndex, tick: number): void {
    if (tile >= 0) this.closings.set(-1 - tile, { id: 0, by: 'built', tiles: [tile], gone: true, tick });
  }

  /** After a load: what stands shut now, the trees, the furniture and then what opens and shuts, so that those are asked first. */
  private seed(readers: ReaderSet): void {
    this.seeded = true;
    const buildings = readers.of<BuildingsReader>('14');
    const found: [EntityId, Closing][] = [];
    for (const row of buildings.types()) {
      if (row.category === 'construction' || (row.passable !== false && (row.impassableTiles ?? []).length === 0)) continue;
      for (const id of buildings.byType(row.id)) {
        if (buildings.get(id)?.state !== 'built') continue;
        const closing = closingOf({ id, buildingType: row.id }, 'BuildingCompleted', readers);
        if (closing !== null) found.push([id, closing]);
      }
    }
    for (const tag of OPENS) for (const id of buildings.byTag(tag)) {
      const closing = closingOf({ id, state: buildings.mechanismState(id) }, 'BuildingStateChanged', readers);
      if (closing !== null) found.push([id, closing]);
    }
    const since = Array.from(this.closings);
    this.closings.clear();
    for (const tile of treesBetween(readers)) this.closings.set(-1 - tile, { id: 0, by: 'built', tiles: [tile], tree: true, tick: 0 });
    for (const [id, closing] of found) this.closings.set(id, { ...closing, tick: 0 });
    for (const [id, closing] of since) { this.closings.delete(id); this.closings.set(id, closing); }
  }

  /** Forgets the closings that part nothing: one alone, or a row of them that touch, with a single region beside it. */
  private prune(readers: ReaderSet, tick: number): void {
    for (const [key, c] of this.closings) if ((c.gone === true && tick - c.tick > TICKS_PER_DAY) || (c.tree === true && readers.map.kindAt(c.tiles[0] as TileIndex) !== TileKind.Tree)) this.closings.delete(key);
    const beside = touching(readers, Array.from(this.closings.values()));
    const keep = new Set<Closing>();
    const seen = new Set<Closing>();
    for (const first of beside.keys()) {
      if (seen.has(first)) continue;
      seen.add(first);
      const row: Closing[] = [first];
      const labels = new Set<number>();
      for (let k = 0; k < row.length; k += 1) {
        const entry = beside.get(row[k] as Closing);
        for (const label of entry?.labels ?? []) labels.add(label);
        for (const next of entry?.next ?? []) if (!seen.has(next)) { seen.add(next); row.push(next); }
      }
      if (labels.size >= 2) for (const c of row) keep.add(c);
    }
    for (const [key, c] of this.closings) if (!keep.has(c)) this.closings.delete(key);
  }

  /** The dwarves of `cut` who still lack something, marked for the Units panel; those who reach the stores may be told of again. */
  private look(readers: ReaderSet, tick: number): void {
    this.looked = tick;
    const lacks = lackOf(readers);
    const still = new Map<EntityId, readonly ShutNeed[]>();
    for (const id of this.cut.keys()) {
      const needs = readers.entities.alive(id) ? lacks(id) : [];
      if (needs.length > 0) still.set(id, needs);
      else this.told.delete(id);
    }
    this.cut = still;
    markCutOff(readers, new Set(still.keys()), this.trees);
  }

  private news(readers: ReaderSet, elsewhere: ReadonlySet<EntityId>, toldAt: ToldAt, tick: number): CutOff | null {
    this.prune(readers, tick);
    const before = this.cut;
    this.cut = new Map();
    this.trees = new Map();
    const groups = new Map<Shut, { ids: EntityId[]; needs: Set<ShutNeed> }>();
    if (this.closings.size > 0) {
      const lacks = lackOf(readers);
      const lacking = readers.of<DwarvesReader>('10').list().filter((id) => (readers.entities.get(id, C.Creature)?.cagedIn ?? 0) === 0)
        .map((id) => ({ id, label: labelOf(readers, id), needs: lacks(id) })).filter(({ needs }) => needs.length > 0);
      if (lacking.length > 0) this.blame(readers, lacking, elsewhere, groups);
    }
    for (const id of before.keys()) if (!this.cut.has(id)) this.told.delete(id);
    this.looked = tick;
    markCutOff(readers, new Set(this.cut.keys()), this.trees);
    const rested = (at: number | undefined, ticks: number): boolean => at === undefined || at > tick || tick - at >= ticks;
    let best: { closing: Shut; ids: EntityId[]; needs: Set<ShutNeed> } | null = null;
    for (const [closing, { ids, needs }] of groups) {
      // The same thing shut again after its line: the player has read what it does, and means it.
      if (!rested(toldAt(closing.tiles), CUT_OFF_MEANT_DAYS * TICKS_PER_DAY)) { for (const id of ids) this.told.add(id); continue; }
      if (ids.some((id) => !this.told.has(id)) && (best === null || ids.length > best.ids.length)) best = { closing, ids, needs };
    }
    if (best === null || !rested(toldAt(null), CUT_OFF_REST_TICKS)) return null;
    for (const id of best.ids) this.told.add(id);
    const { closing, ids, needs } = best;
    const state = closing.id === 0 ? '' : readers.of<BuildingsReader>('14').mechanismState(closing.id);
    const by: CutBy = closing.gone === true ? 'gone' : closing.tree === true ? 'tree' : state === 'locked' || state === 'raised' || state === 'closed' ? state : 'built';
    return { ids: ids.sort((a, b) => a - b), needs: SHUT_NEEDS.filter((need) => needs.has(need)), by, buildingId: closing.id, tile: closing.tiles[0] as TileIndex };
  }

  /** Puts each dwarf with the closing that parted it from what it lacks: the newest, where several stand side by side. */
  private blame(readers: ReaderSet, lacking: readonly { id: EntityId; label: number; needs: readonly ShutNeed[] }[], elsewhere: ReadonlySet<EntityId>,
    groups: Map<Shut, { ids: EntityId[]; needs: Set<ShutNeed> }>): void {
    const newest = Array.from(this.closings.values()).reverse();
    const labels = new Set(Array.from(touching(readers, newest).values()).flatMap(({ labels: l }) => [...l]));
    const at = tileOfLabel(readers, newest);
    const home = homeOf(readers);
    const inside = home === null ? new Set<number>() : homeLabels(readers, home.footprint);
    const outside = home === null ? new Set<number>() : openLabels(readers);
    const combat = readers.has('16') ? readers.of<CombatReader>('16') : null;
    const guarded = (combat !== null && combat.alert() !== 'calm') || raidOnMap(readers);
    const openable = newest.filter((c) => c.by !== 'built' || (c.id !== 0 && c.gone !== true && isMechanism(readers, c.id)));
    for (const need of SHUT_NEEDS) {
      const without = lacking.filter(({ needs }) => needs.includes(need));
      if (without.length === 0) continue;
      const from = new Set(Array.from(labels).filter((label) => at.has(label) && !storeOutOfReach(readers, at.get(label) as TileIndex, need)));
      if (from.size === 0) continue;
      const held = guarded ? partedFrom(readers, from, openable) : null;
      const parted = partedFrom(readers, from, guarded ? newest.filter((c) => !openable.includes(c)) : newest);
      for (const { id, label } of without) {
        const way = held?.has(label) === true ? undefined : parted.get(label);
        const closing = way === undefined ? undefined : newest.find((c) => way.includes(c));
        if (closing === undefined || elsewhere.has(id)) continue;
        // Those outside are the other line's, but for a way that was dug away or has a tree in it; a soldier out there was sent.
        if (outside.has(label) && !inside.has(label) && ((closing.gone !== true && closing.tree !== true) || combat?.onDuty(id) === true)) continue;
        this.cut.set(id, [...this.cut.get(id) ?? [], need]);
        if (closing.tree === true) this.trees.set(id, closing.tiles[0] as TileIndex);
        const group = groups.get(closing) ?? { ids: [], needs: new Set<ShutNeed>() };
        groups.set(closing, group);
        if (!group.ids.includes(id)) group.ids.push(id);
        group.needs.add(need);
      }
    }
  }
}

/** The grown trees that stand between two walker regions. */
function treesBetween({ map, pathing }: ReaderSet): TileIndex[] {
  const out: TileIndex[] = [];
  for (let t = 0; t < map.w * map.h * map.d; t += 1) {
    if (map.kindAt(t) !== TileKind.Tree) continue;
    const { x, y, z } = map.unpack(t);
    let beside = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const label = pathing.labelOf(map.index(x + dx, y + dy, z), 'walker');
      if (label === 0 || label === beside) continue;
      if (beside === 0) beside = label;
      else beside = -1;
    }
    if (beside < 0) out.push(t);
  }
  return out;
}

function isMechanism(readers: ReaderSet, id: EntityId): boolean {
  const tags = readers.of<BuildingsReader>('14');
  return OPENS.some((tag) => tags.byTag(tag).includes(id));
}

/** What a dwarf reaches none of, though the stores hold some; asked once for each walker region. */
function lackOf(readers: ReaderSet): (id: EntityId) => readonly ShutNeed[] {
  const known = new Map<number, readonly ShutNeed[]>();
  return (id) => {
    const label = labelOf(readers, id);
    if (label === 0) return [];
    let needs = known.get(label);
    if (needs === undefined) {
      const p = readers.entities.get(id, C.Position) as { x: number; y: number; z: number };
      const tile = readers.map.index(p.x, p.y, p.z);
      needs = SHUT_NEEDS.filter((need) => storeOutOfReach(readers, tile, need) && (need !== 'thirst' || readers.of<DwarvesReader>('10').drinkingWater(tile) < 0));
      known.set(label, needs);
    }
    return needs;
  };
}

/** A tile of each region beside the closings, to ask from. */
function tileOfLabel(readers: ReaderSet, closings: readonly Closing[]): Map<number, TileIndex> {
  const out = new Map<number, TileIndex>();
  for (const { at } of touching(readers, closings).values()) for (const [label, tile] of at) if (!out.has(label)) out.set(label, tile);
  return out;
}
