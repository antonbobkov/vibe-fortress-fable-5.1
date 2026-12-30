/**
 * Whether anybody in the shelter of the Hearth alert can be bandaged (T-1819, `panels.md` § Military, § Zones): what the
 * hearth hall reaches once the Lock on alert doors are shut, before they are and after. Read-only: a search of its own over
 * 22's walker graph, not 14's, whose memo is the simulation's.
 */
import { TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { GATE_SEARCH_LIMIT } from '@systems/buildings/constants';
import { hatchCrossed } from '@systems/buildings/gate-sides';
import type { ItemsReader } from '@systems/items';

const DRESSINGS = [{ category: 'medical/bandage' }, { category: 'textile/cloth' }] as const;
/** How many places with each kind are looked at, the nearest: one inside is enough. */
const PIECES = 32;

/** `outside`: there is some, and none within the doors; `none`: there is none in the fortress to be had; `inside`: some is, or it cannot be told. */
export type ShelterCloth = 'inside' | 'outside' | 'none';

/** The tiles of the doors that lock with the alert. */
function alertDoorTiles(buildings: BuildingsReader): Set<TileIndex> {
  const out = new Set<TileIndex>();
  for (const id of buildings.byTag('door')) {
    const b = buildings.get(id);
    if (b?.state === 'built' && b.mode === 'lock_on_alert') for (const t of b.footprint) out.add(t);
  }
  return out;
}

/** Whether the hall reaches one of `goals` with those doors shut; null with no hall to begin at, or when the search came to its limit. */
function reachesShut(readers: ReaderSet, hall: readonly TileIndex[], shut: ReadonlySet<TileIndex>, goals: ReadonlySet<TileIndex>): boolean | null {
  const lids = new Set(readers.of<BuildingsReader>('14').alertHatches());
  const queue = hall.filter((t) => !shut.has(t) && readers.pathing.labelOf(t, 'walker') !== 0);
  if (queue.length === 0) return null;
  const seen = new Set(queue);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const at = queue[cursor] as TileIndex;
    if (goals.has(at)) return true;
    if (seen.size >= GATE_SEARCH_LIMIT) return null;
    for (const [next] of readers.pathing.edges(at, 'walker')) {
      if (seen.has(next) || shut.has(next) || (lids.size > 0 && lids.has(hatchCrossed(readers.map, at, next)))) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return false;
}

/** The last answers, each kept for its hour: a panel asks at every frame. */
const kept = new WeakMap<ReaderSet, Map<string, { readonly key: string; readonly value: boolean | null }>>();

function ask(readers: ReaderSet, what: string, key: string, find: () => boolean | null): boolean | null {
  const mine = kept.get(readers) ?? new Map<string, { readonly key: string; readonly value: boolean | null }>();
  kept.set(readers, mine);
  const known = mine.get(what);
  if (known?.key === key) return known.value;
  const value = find();
  mine.set(what, { key, value });
  return value;
}

/** What names the doors as they stand in this hour. */
function doorsKey(readers: ReaderSet, buildings: BuildingsReader, shut: ReadonlySet<TileIndex>): string {
  const locked = [...buildings.byTag('door'), ...buildings.byTag('hatch')].filter((id) => buildings.mechanismState(id) === 'locked');
  return `${Math.floor(readers.calendar.tick / TICKS_PER_HOUR)}|${[...shut, ...buildings.alertHatches()].join(',')}|${locked.join(',')}`;
}

/** A bandage or a cloth that a carer in the shelter could take. */
export function shelterCloth(readers: ReaderSet): ShelterCloth {
  if (!readers.has('13') || !readers.has('14') || !readers.has('pathing')) return 'inside';
  const buildings = readers.of<BuildingsReader>('14');
  const items = readers.of<ItemsReader>('13');
  const hall = buildings.hearthHallTiles();
  if (hall.length === 0) return 'inside';
  const units = DRESSINGS.reduce((n, filter) => n + items.countAvailable(filter), 0);
  if (units === 0) return 'none';
  const shut = alertDoorTiles(buildings);
  const found = ask(readers, 'cloth', `${doorsKey(readers, buildings, shut)}|${units}`, () => {
    const from = hall.find((t) => readers.pathing.labelOf(t, 'walker') !== 0);
    if (from === undefined) return null;
    const near = new Set(DRESSINGS.flatMap((filter) => items.findItems(filter, PIECES, from, 'walker', { reservable: true, onePerTile: true })).map((id) => items.tileOf(id)));
    // A chest nobody can stand on is reached from beside it.
    for (const t of [...near]) if (readers.pathing.labelOf(t, 'walker') === 0) for (const beside of readers.map.neighbors(t)) near.add(beside);
    // What the hall does not reach now it does not reach with more doors shut.
    return near.size === 0 ? false : shut.size + buildings.alertHatches().length === 0 ? true : reachesShut(readers, hall, shut, near);
  });
  return found === false ? 'outside' : 'inside';
}

/** Whether a zone lies outside the doors that lock with the alert, as the hearth hall sees it. */
export function outsideTheDoors(readers: ReaderSet, zoneId: number, tiles: readonly TileIndex[]): boolean {
  if (!readers.has('14') || !readers.has('pathing')) return false;
  const buildings = readers.of<BuildingsReader>('14');
  const hall = buildings.hearthHallTiles();
  const shut = alertDoorTiles(buildings);
  if (hall.length === 0 || shut.size + buildings.alertHatches().length === 0 || tiles.length === 0) return false;
  return ask(readers, `zone${zoneId}`, `${doorsKey(readers, buildings, shut)}|${tiles.length}`, () => reachesShut(readers, hall, shut, new Set(tiles))) === false;
}
