/**
 * 24 § Panels, the stockpile inspector, and § Hints (`hint_powder_fire`): a stockpile that takes
 * powder and lies within `POWDER_FIRE_RADIUS` of a fire, by 03's own rule (§ Blasting, the hazards).
 * Read only while some stockpile takes powder, so a fortress without it looks at nothing.
 *
 * And 24 § Input model, *Powder past a fire*: the way from the powder that a blast trap or a charge
 * will be made of to its place, and the fire it passes.
 */
import { TileFlag } from '@core/map3d';
import { STEP_COST } from '@core/path-constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { categoryUnder, type ItemFilter, type ItemsReader } from '@systems/items';
import { fireTiles, nearFire } from '@systems/terrain/powder';
import type { Strings } from './strings';

/** The powder a stockpile can take: the categories of `items.md` § Powder that go off in fire (not wet powder, not a burst rune). */
const POWDER_NODES: readonly string[] = ['powder/blasting', 'powder/keg', 'powder/oil'];

/** Whether a filter's selected nodes take blasting powder or kegs. */
export function takesPowder(categories: readonly string[]): boolean {
  return categories.some((node) => POWDER_NODES.some((leaf) => categoryUnder(leaf, node)));
}

/** Whether a stockpile takes powder and a tile of it lies within reach of a fire; `fires` may be passed to share one look. */
export function powderPileNearFire(readers: ReaderSet, zoneId: EntityId, fires?: readonly TileIndex[]): boolean {
  if (!readers.has('13') || !readers.has('14')) return false;
  const pile = readers.of<ItemsReader>('13').stockpile(zoneId);
  if (pile === undefined || !takesPowder(pile.filter.categories)) return false;
  const tiles = readers.of<BuildingsReader>('14').zone(zoneId)?.tiles ?? [];
  const lit = fires ?? fireTiles(readers);
  return lit.length > 0 && tiles.some((t) => nearFire(readers.map, t, lit));
}

/** `hint_powder_fire`: some stockpile that takes powder lies within reach of a fire. */
export function anyPowderPileNearFire(readers: ReaderSet): boolean {
  if (!readers.has('13') || !readers.has('14')) return false;
  const items = readers.of<ItemsReader>('13');
  const piles = readers.of<BuildingsReader>('14').zonesOfType('stockpile').filter((id) => takesPowder(items.stockpile(id)?.filter.categories ?? []));
  if (piles.length === 0) return false;
  const fires = fireTiles(readers);
  return fires.length > 0 && piles.some((id) => powderPileNearFire(readers, id, fires));
}

/** What a blast trap takes: a powder keg or a cask of blasting oil (`items.md` § Powder, `keg`). */
export const TRAP_POWDER: ItemFilter = { tag: 'keg' };
/** What a charge of the blast tool takes: its kegs, or its casks of oil. A burst rune is no powder to a fire. */
export const CHARGE_POWDER: Readonly<Record<string, ItemFilter | undefined>> = { keg: { category: 'powder/keg' }, oil: { category: 'powder/oil' } };

/**
 * 24 § Input model, *Powder past a fire*: the tile of the first fire that the powder for a blast trap
 * or a charge at `site` would pass within `POWDER_FIRE_RADIUS`, by 03's own rule, on the cheapest way
 * a walker has from it; -1 for none. The powder is the nearest `count` units in stock, as the job will
 * choose them; with none in stock, or no way, there is nothing to say.
 */
export function fireOnPowderWay(readers: ReaderSet, filter: ItemFilter, count: number, site: TileIndex): TileIndex {
  if (!readers.has('13') || !readers.has('14') || !readers.has('pathing')) return -1;
  const map = readers.map;
  const items = readers.of<ItemsReader>('13');
  if (items.countAvailable(filter) <= 0) return -1;
  const fires = fireTiles(readers);
  if (fires.length === 0) return -1;
  // A charge in a rock face is packed from beside it.
  const ends = readers.pathing.passable(site, 'walker') ? [site] : besideOnLevel(readers, site);
  const looked = new Set<TileIndex>();
  for (const end of ends) {
    for (const id of items.findItems(filter, count, end, 'walker', { reservable: true })) {
      const from = items.tileOf(id);
      if (from < 0 || looked.has(from)) continue;
      looked.add(from);
      for (const tile of cheapestWay(readers, from, new Set(ends))) {
        if (!nearFire(map, tile, fires)) continue;
        if ((map.flagsAt(tile) & TileFlag.Burning) !== 0) return tile;
        return fires.find((f) => nearFire(map, tile, [f])) ?? tile;
      }
    }
  }
  return -1;
}

/** "The powder will pass the forge at (31,40,z22). It may go off.", or '' when it passes no fire. */
export function powderWayText(readers: ReaderSet, registry: Registry, strings: Strings, filter: ItemFilter, count: number, site: TileIndex): string {
  const fire = fireOnPowderWay(readers, filter, count, site);
  if (fire < 0) return '';
  const buildings = readers.of<BuildingsReader>('14');
  const type = buildings.get(buildings.at(fire))?.typeId;
  const name = type === undefined ? undefined : registry.table<{ id: string; name: string }>('buildings').byId(type)?.name;
  return strings.get('ui.build.powder_way', { fire: name === undefined ? strings.get('ui.build.powder_way.flames') : name.toLowerCase(), ...readers.map.unpack(fire) });
}

/** The tiles a walker can stand on beside `at` on its level, ascending. */
function besideOnLevel(readers: ReaderSet, at: TileIndex): TileIndex[] {
  const map = readers.map;
  const { x, y, z } = map.unpack(at);
  const out: TileIndex[] = [];
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    if (!map.inBounds(x + dx, y + dy, z)) continue;
    const n = map.index(x + dx, y + dy, z);
    if (n !== at && readers.pathing.passable(n, 'walker')) out.push(n);
  }
  return out;
}

/**
 * The cheapest way of a walker from a tile to the nearest of `ends`, both ends in it, by 22's edges;
 * empty when none leads there. The tiles wait in a bucket for each tenth of a step's cost.
 */
function cheapestWay(readers: ReaderSet, from: TileIndex, ends: ReadonlySet<TileIndex>): TileIndex[] {
  const pathing = readers.pathing;
  const label = pathing.labelOf(from, 'walker');
  if (![...ends].some((t) => pathing.labelOf(t, 'walker') === label)) return [];
  const best = new Map<TileIndex, number>([[from, 0]]);
  const before = new Map<TileIndex, TileIndex>();
  const buckets: TileIndex[][] = [[from]];
  for (let cost = 0; cost < buckets.length; cost += 1) {
    for (const at of buckets[cost] ?? []) {
      if (best.get(at) !== cost) continue;
      if (ends.has(at)) {
        const way = [at];
        for (let t = before.get(at); t !== undefined; t = before.get(t)) way.push(t);
        return way.reverse();
      }
      for (const [to, step] of pathing.edges(at, 'walker')) {
        const next = cost + Math.max(1, Math.round((step * 10) / STEP_COST));
        if (next >= (best.get(to) ?? Infinity)) continue;
        best.set(to, next);
        before.set(to, at);
        (buckets[next] ??= []).push(to);
      }
    }
  }
  return [];
}
