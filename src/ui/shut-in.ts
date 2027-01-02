/**
 * The dwarves the locked doors keep from their drink or their food (19 § Hearth alert retreat,
 * 24 § Announcements and the log, `panels.md` § Military).
 *
 * The lock rule does not change: a locked door does not open for a drink. These readers only say
 * so. The rule holds under a `hearth` alert while some door stands locked, and under a `watchful`
 * alert while a Lock on alert door the Hearth alert locked still holds (14 § Doors and hatches).
 * A dwarf counts while it is a civilian with a shelter (not one of 10's `unsheltered()`) or a
 * soldier on duty, its hunger or thirst is at 10's critical mark, its brain serves nothing for the
 * need (10 found no reachable item, well or water, so it shelters, works or stands its post
 * instead; a patient is served in bed and does not count) and the fortress stores some of it, none
 * of which the dwarf can reach. Read-only: every reader it calls is a pure query.
 */
import { C } from '@core/components';
import { NEED_MAX } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import { CRITICAL } from '@systems/dwarves/needs';
import type { ItemsReader } from '@systems/items';
import { STAND_POCKET_TILES } from '@systems/jobs/constants';
import type { TerrainReader } from '@systems/terrain';

/** The two needs a locked door can keep from a dwarf. */
export type ShutNeed = 'thirst' | 'hunger';

export const SHUT_NEEDS: readonly ShutNeed[] = ['thirst', 'hunger'];

/** What serves each need, as 10 looks for it (13's filter). */
const FILTER: Readonly<Record<ShutNeed, { drinkable?: true; edible?: true }>> = {
  thirst: { drinkable: true },
  hunger: { edible: true },
};

/**
 * The locks hold the fortress in now: a `hearth` alert with some door locked, or a `watchful` one
 * with a Lock on alert door still locked from the Hearth alert before it. Never under `calm`.
 */
export function locksHold(readers: ReaderSet): boolean {
  if (!readers.has('14') || !readers.has('16')) return false;
  const alert = readers.of<CombatReader>('16').alert();
  if (alert === 'calm') return false;
  const buildings = readers.of<BuildingsReader>('14');
  return buildings.byTag('door').some((door) => buildings.mechanismState(door) === 'locked' &&
    (alert === 'hearth' || buildings.get(door)?.mode === 'lock_on_alert')) || buildings.alertHatches().some((hatch) => buildings.lockedHatchAt(hatch));
}

/**
 * The dwarves cut off from `need` now, ascending: sheltered civilians and soldiers on duty alike.
 * Empty unless the locks hold ({@link locksHold}) and the fortress stores some of it.
 */
export function cutOff(readers: ReaderSet, need: ShutNeed): EntityId[] {
  if (!readers.has('10') || !readers.has('13') || !locksHold(readers)) return [];
  const critical = CRITICAL[need] as number;
  const dwarves = readers.of<DwarvesReader>('10');
  const candidates = dwarves.list().filter((id) => {
    // The locks are not what keeps these: the alert Cut off has named it.
    if (dwarves.isUnsheltered(id) || isCutOff(readers, id)) return false;
    if ((readers.entities.get(id, C.Needs)?.[need] ?? 0) < critical) return false;
    const brain = readers.entities.get(id, C.Brain);
    if (brain === undefined || brain.behavior === 'patient') return false;
    // 10 names a need it serves by the need itself (rest's is `sleep`): walking to the drink counts as served.
    return !(brain.behavior === 'need' && brain.activity === need);
  });
  if (candidates.length === 0) return [];
  const items = readers.of<ItemsReader>('13');
  if (items.countAvailable(FILTER[need]) <= 0) return [];
  // One search per walker region: the dwarves shut in together reach the same things.
  const reach = new Map<number, boolean>();
  const out: EntityId[] = [];
  for (const id of candidates) {
    const tile = tileOf(readers, id);
    if (tile < 0) continue;
    const label = readers.pathing.labelOf(tile, 'walker');
    let found = reach.get(label);
    if (found === undefined) {
      found = items.findItem(FILTER[need], tile, 'walker', { reservable: true }) !== 0;
      reach.set(label, found);
    }
    if (!found) out.push(id);
  }
  return out.sort((a, b) => a - b);
}

/**
 * 10 § Needs, the starving line (24 § Announcements and the log): the fortress stores something for
 * `need` that a dwarf could take (13's `countAvailable`), and none of it lies on the dwarf's walker
 * label (22): a wall, a coffin, a cave-in or a locked door shuts it in. Forbidden traffic does too,
 * which the labels do not know ({@link forbiddenBefore}). False with no pathing or
 * items to ask, and for a dwarf not on the map.
 */
export function shutAway(readers: ReaderSet, id: EntityId, need: ShutNeed): boolean {
  if (!readers.has('13') || !readers.has('pathing')) return false;
  const tile = tileOf(readers, id);
  return tile >= 0 && (storeOutOfReach(readers, tile, need) || forbiddenBefore(readers, id, need) >= 0);
}

/** The ground forbidden traffic closes around a tile, and the nearest forbidden tile beside it; kept until the ways change. */
interface Pocket { readonly tiles: ReadonlySet<TileIndex>; readonly gate: TileIndex }
const pockets = new WeakMap<ReaderSet, { revision: number; readonly of: Map<TileIndex, Pocket | null> }>();

/** The pocket of `from` as a dwarf walks (03 § Restricted traffic), or null when he comes out, or no forbidden tile is what closes it. */
function pocketOf(readers: ReaderSet, from: TileIndex): Pocket | null {
  const terrain = readers.of<TerrainReader>('03');
  if (terrain.forbiddenTiles().length === 0) return null;
  const { pathing } = readers;
  const revision = pathing.connectivityRevision();
  let kept = pockets.get(readers);
  if (kept === undefined || kept.revision !== revision) { kept = { revision, of: new Map() }; pockets.set(readers, kept); }
  const known = kept.of.get(from);
  if (known !== undefined) return known;
  const tiles = new Set<TileIndex>([from]);
  let gate = -1;
  let open = false;
  for (const at of tiles) {
    if (gate < 0) gate = pathing.edges(at, 'walker').find(([t]) => terrain.isForbidden(t))?.[0] ?? -1;
    for (const [next] of pathing.edges(at, 'walker', { faction: 'fortress' })) tiles.add(next);
    if (tiles.size > STAND_POCKET_TILES) { open = true; break; }
  }
  const pocket = open || gate < 0 ? null : { tiles, gate };
  for (const t of open ? [from] : tiles) kept.of.set(t, pocket);
  return pocket;
}

/**
 * The forbidden tile that keeps a dwarf from what the fortress stores for `need`, or -1: the labels join him to it, but he
 * stands in ground that forbidden traffic closes (22), with none of it, and for thirst no water, inside.
 */
export function forbiddenBefore(readers: ReaderSet, id: EntityId, need: ShutNeed): TileIndex {
  if (!readers.has('03') || !readers.has('13') || !readers.has('pathing')) return -1;
  const from = tileOf(readers, id);
  const pocket = from < 0 ? null : pocketOf(readers, from);
  if (pocket === null) return -1;
  const items = readers.of<ItemsReader>('13');
  if (items.countAvailable(FILTER[need]) <= 0 || storeOutOfReach(readers, from, need)) return -1;
  if (items.findItem(FILTER[need], from, 'walker', { reservable: true, allowedTile: (t) => pocket.tiles.has(t) }) !== 0) return -1;
  if (need === 'thirst' && pocket.tiles.has(readers.of<DwarvesReader>('10').drinkingWater(from))) return -1;
  return pocket.gate;
}

/** The fortress stores something for `need`, and none of it lies on the walker label of `from`. */
export function storeOutOfReach(readers: ReaderSet, from: TileIndex, need: ShutNeed): boolean {
  const items = readers.of<ItemsReader>('13');
  return items.countAvailable(FILTER[need]) > 0 && items.findItem(FILTER[need], from, 'walker', { reservable: true }) === 0;
}

/** Nothing for `need` lies on the walker label of `from`: no store there, and for thirst no well or water either. */
export function goesWithout(readers: ReaderSet, from: TileIndex, need: ShutNeed): boolean {
  return readers.of<ItemsReader>('13').findItem(FILTER[need], from, 'walker', { reservable: true }) === 0 &&
    (need !== 'thirst' || readers.of<DwarvesReader>('10').drinkingWater(from) < 0);
}

/** The dwarves the alert Cut off (`cut-off.ts`) knows of now, for each reader set. */
const cutOffNow = new WeakMap<ReaderSet, ReadonlySet<EntityId>>();
/** Of those, the ones a tree keeps from the stores, each with its tile. */
const treesNow = new WeakMap<ReaderSet, ReadonlyMap<EntityId, TileIndex>>();

/** Keeps who is cut off from the stores now, as the watch last found it, and the tree that does it, where one does. */
export function markCutOff(readers: ReaderSet, ids: ReadonlySet<EntityId>, trees: ReadonlyMap<EntityId, TileIndex>): void {
  cutOffNow.set(readers, ids);
  treesNow.set(readers, trees);
}

/** The tree that keeps a dwarf from the stores, or -1. */
export function treeBefore(readers: ReaderSet, id: EntityId): TileIndex {
  return treesNow.get(readers)?.get(id) ?? -1;
}

/** The dwarves with no way home now, as the note No way home (`way-home.ts`) last found them. */
const noWayHomeNow = new WeakMap<ReaderSet, ReadonlySet<EntityId>>();

export function markNoWayHome(readers: ReaderSet, ids: ReadonlySet<EntityId>): void {
  noWayHomeNow.set(readers, ids);
}

/** 24 § Announcements and the log, Cut off and No way home: something built, shut or dug away keeps the dwarf from the drink or the food, needed yet or not. */
export function isCutOff(readers: ReaderSet, id: EntityId): boolean {
  return cutOffNow.get(readers)?.has(id) === true || noWayHomeNow.get(readers)?.has(id) === true;
}

/**
 * `panels.md` § Units and the creature view: the need, thirst first, that a dwarf is shut away from
 * now: its hunger or thirst is at 10's critical mark, its brain is not on its way to serve it (a
 * well or a brook on its side serves thirst), and {@link shutAway} holds. Null for none. The check
 * runs only for a dwarf at a critical mark, so a list of eighty asks it of few.
 */
export function shutInNeed(readers: ReaderSet, id: EntityId): ShutNeed | null {
  return SHUT_NEEDS.find((need) => shutInFrom(readers, id, need)) ?? null;
}

/** {@link shutInNeed} for one need: at its critical mark, not on its way to serve it, and {@link shutAway}. */
export function shutInFrom(readers: ReaderSet, id: EntityId, need: ShutNeed): boolean {
  const needs = readers.entities.get(id, C.Needs);
  if (needs === undefined || needs[need] < (CRITICAL[need] as number)) return false;
  const brain = readers.entities.get(id, C.Brain);
  if (brain?.behavior === 'need' && brain.activity === need) return false;
  return shutAway(readers, id, need);
}

/** The fortress dwarves starving now (hunger at `NEED_MAX`, 10's `Starving`) whom {@link shutAway} keeps from food, ascending. */
export function starvingShutIn(readers: ReaderSet): EntityId[] {
  if (!readers.has('10')) return [];
  const dwarves = readers.of<DwarvesReader>('10');
  return dwarves.list()
    .filter((id) => (readers.entities.get(id, C.Needs)?.hunger ?? 0) >= NEED_MAX && shutAway(readers, id, 'hunger'))
    .sort((a, b) => a - b);
}

function tileOf(readers: ReaderSet, id: EntityId): TileIndex {
  const p = readers.entities.get(id, C.Position);
  return p === undefined ? -1 : readers.map.index(p.x, p.y, p.z);
}

/**
 * The once-per-alert shut-in alert (24 § Announcements and the log): checked each game hour; a need
 * is told when some dwarf has been cut off from it at two checks in a row (an hour at a critical
 * need with nothing served, so a dwarf whose need has only just turned critical, and who is about
 * to walk to a well inside, is not counted), once per need in each Watch or Hearth alert.
 * Presentation state, not saved: a game loaded under the alert may tell it once more.
 */
export class ShutInWatch {
  private readonly said = new Set<ShutNeed>();
  private readonly lastHour = new Map<ShutNeed, ReadonlySet<EntityId>>();

  /** The alert changed: a new Watch or Hearth alert may tell each need again. */
  reset(): void {
    this.said.clear();
    this.lastHour.clear();
  }

  /** The needs to tell this hour and the dwarves cut off from each now. */
  check(readers: ReaderSet): { need: ShutNeed; ids: EntityId[] }[] {
    if (!readers.has('16') || readers.of<CombatReader>('16').alert() === 'calm') { this.reset(); return []; }
    const out: { need: ShutNeed; ids: EntityId[] }[] = [];
    for (const need of SHUT_NEEDS) {
      if (this.said.has(need)) continue;
      const ids = cutOff(readers, need);
      const before = this.lastHour.get(need);
      this.lastHour.set(need, new Set(ids));
      if (before === undefined || !ids.some((id) => before.has(id))) continue;
      this.said.add(need);
      out.push({ need, ids });
    }
    return out;
  }
}
