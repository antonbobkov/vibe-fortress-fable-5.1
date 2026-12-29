/**
 * The small lines of the log, made rarer and truer (24 § Announcements and the log; T-1641, T-1643): which
 * order an idle workshop's missing input holds up, whether a full stockpile has things on its tiles,
 * what stands ready for rotten food, and what is done about an infection.
 */

import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { landingTile } from '@core/movement';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { TerrainReader } from '@systems/terrain';
import { cavernOver } from '@systems/terrain/api';
import type { WorkshopsReader } from '@systems/workshops';
import type { Strings } from './strings';

interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }

/** 06 § Registrations: a river runs over the map. A map made without a site (a test's) has none. */
export function hasRiver(readers: ReaderSet): boolean {
  return readers.has('03') && (readers.of<TerrainReader>('03').spec()?.river ?? null) !== null;
}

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

/** Whether something lies about for want of room on this stockpile (13 `waitsForRoom`). */
export function wantsRoom(readers: ReaderSet, zoneId: EntityId): boolean {
  return !readers.has('13') || readers.of<ItemsReader>('13').waitsForRoom(zoneId);
}

/** Whether a creature is the quarry of a hunt somebody is on. */
export function quarry(readers: ReaderSet, id: unknown): boolean {
  return typeof id === 'number' && readers.has('11') && readers.of<JobsReader>('11').isHuntQuarry(id);
}

/** A `CreatureDied` of a wild animal that one of our dwarves killed. */
export function killedByOurs(readers: ReaderSet, died: Readonly<Record<string, unknown>>): boolean {
  return died['faction'] === 'wild' && typeof died['killerId'] === 'number' && died['killerId'] !== 0 && readers.entities.has(died['killerId'], C.Brain);
}

/** Whether a tile lies in a cavern that no dwarf of the hall can walk to; for what hangs in the air, the ground under it. */
export function inClosedCavern(readers: ReaderSet, tile: TileIndex): boolean {
  if (cavernOver(readers.map, tile) === 0 || !readers.has('pathing')) return false;
  const area = readers.pathing.labelOf(landingTile(readers.map, tile), 'walker');
  if (area === 0) return false;
  return !readers.entities.with(C.Brain, C.Position).some((id) => {
    const at = readers.entities.get(id, C.Position);
    return at !== undefined && readers.pathing.labelOf(readers.map.index(at.x, at.y, at.z), 'walker') === area;
  });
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

/** Whether a grown dwarf but this one is on his feet: with none, there is nobody to turn a labor on for (T-1805). */
export function othersWell(readers: ReaderSet, but: EntityId): boolean {
  return !readers.has('10') || readers.of<DwarvesReader>('10').adults().some((id) => id !== but && readers.entities.has(id, C.Position) &&
    readers.entities.get(id, C.Patient) === undefined && readers.entities.get(id, C.Body)?.conscious !== false);
}

/**
 * What is done about an infection (17 § Infection): a medic cleans it with brimstone salve, taken first,
 * or with brightleaf, `n` to be had; there is neither; there is no bucket to bring the water in, neither lying
 * ready nor in a hand at work; or nobody but the patient has Medicine enabled.
 */
export function infectionCare(readers: ReaderSet, patientId: EntityId): { readonly how: 'cure' | 'no_cure' | 'no_bucket' | 'no_medic'; readonly item: string; readonly n: number } | null {
  if (!readers.has('11') || !readers.has('13')) return null;
  const jobs = readers.of<JobsReader>('11');
  if (!jobs.workersWithLabor('medicine').some((id) => id !== patientId)) return { how: 'no_medic', item: 'brightleaf', n: 0 };
  const items = readers.of<ItemsReader>('13');
  for (const item of ['salve', 'brightleaf']) {
    const n = items.available(item);
    if (n === 0) continue;
    const bucket = items.countAvailable({ category: 'container/bucket' }) > 0 || jobs.list().some((job) => job.tool === 'bucket' && job.workerId !== 0);
    return { how: bucket ? 'cure' : 'no_bucket', item, n };
  }
  return { how: 'no_cure', item: 'brightleaf', n: 0 };
}
