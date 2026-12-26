/**
 * The small lines of the log, made rarer and truer (24 § Announcements and the log; T-1641, T-1643): which
 * order an idle workshop's missing input holds up, whether a full stockpile has things on its tiles,
 * what stands ready for rotten food, and what is done about an infection.
 */

import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops';
import type { Strings } from './strings';

interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }

/** The name of the first order at a workshop (its own, then the global ones) that waits for `input` there, as a line writes it ("brew drink"); null for none. */
export function orderWaitingFor(env: Env, workshopId: EntityId, input: string): string | null {
  if (!env.readers.has('12')) return null;
  const workshops = env.readers.of<WorkshopsReader>('12');
  // 12 § Work orders: "waiting for log"; for fuel the reader says only `missing_input`.
  const waits = (reason: string | null | undefined): boolean => (input === 'fuel' ? reason === 'missing_input' : /^waiting for (.+)$/.exec(reason ?? '')?.[1] === input);
  const orders = workshops.allOrders().filter((o) => o.workshopId === workshopId || o.workshopId === 0)
    .sort((a, b) => Number(a.workshopId === 0) - Number(b.workshopId === 0));
  for (const { order } of orders) {
    const recipe = workshops.recipe(order.recipe);
    if (recipe === undefined || !waits(workshops.isRunnable(recipe.id, workshopId, order).reason)) continue;
    return recipe.name.charAt(0).toLowerCase() + recipe.name.slice(1);
  }
  return null;
}

/**
 * How full a stockpile is by what lies in it (13 § Stockpiles): `lies`, something on every tile that can
 * take a thing; `coming`, no tile free but some only promised to a hauler; `free`, room again, or no such pile.
 */
export function pileFull(readers: ReaderSet, zoneId: EntityId): 'lies' | 'coming' | 'free' {
  if (!readers.has('13') || !readers.has('14')) return 'free';
  const buildings = readers.of<BuildingsReader>('14');
  const items = readers.of<ItemsReader>('13');
  const tiles = buildings.zone(zoneId)?.tiles;
  if (tiles === undefined || items.freeSlots(zoneId) > 0) return 'free';
  const map = readers.map;
  for (const tile of tiles) {
    if (items.at(tile).length > 0) continue;
    const kind = map.kindAt(tile);
    const stands = kind !== TileKind.Wall && kind !== TileKind.Tree && kind !== TileKind.Boulder && kind !== TileKind.Open && kind !== TileKind.Fortification;
    if (stands && !buildings.blocksMovementAt(tile, 'walker')) return 'coming';
  }
  return 'lies';
}

/** Whether a tile is a doorway: miasma on its way through is in the halls, not "at Door #8". */
export function inDoorway(readers: ReaderSet, tile: TileIndex): boolean {
  if (!readers.has('14')) return false;
  const buildings = readers.of<BuildingsReader>('14');
  const id = buildings.at(tile);
  return id !== 0 && buildings.zoneAt(tile) === 0 && buildings.byTag('door').includes(id);
}

/** The stockpiles that take rotten food: whether one has room, else the first full one, or 0 with no such pile. */
export function rotPiles(readers: ReaderSet): { readonly room: boolean; readonly full: EntityId } {
  if (!readers.has('13') || !readers.has('14')) return { room: false, full: 0 };
  const items = readers.of<ItemsReader>('13');
  const piles = readers.of<BuildingsReader>('14').zonesOfType('stockpile')
    .filter((id) => items.stockpile(id)?.filter.categories.some((c) => c === 'refuse' || c.startsWith('refuse/rotten')) === true);
  return { room: piles.some((id) => items.freeSlots(id) > 0), full: piles[0] ?? 0 };
}

/**
 * What is done about an infection (17 § Infection): a medic cleans it with brimstone salve, taken first,
 * or with brightleaf, `n` to be had; there is neither; or nobody but the patient has Medicine enabled.
 */
export function infectionCare(readers: ReaderSet, patientId: EntityId): { readonly how: 'cure' | 'no_cure' | 'no_medic'; readonly item: string; readonly n: number } | null {
  if (!readers.has('11') || !readers.has('13')) return null;
  if (!readers.of<JobsReader>('11').workersWithLabor('medicine').some((id) => id !== patientId)) return { how: 'no_medic', item: 'brightleaf', n: 0 };
  const items = readers.of<ItemsReader>('13');
  for (const item of ['salve', 'brightleaf']) {
    const n = items.available(item);
    if (n > 0) return { how: 'cure', item, n };
  }
  return { how: 'no_cure', item: 'brightleaf', n: 0 };
}
