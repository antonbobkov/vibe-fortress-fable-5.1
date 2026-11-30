/**
 * 24 § Panels, the stockpile inspector, and § Hints (`hint_powder_fire`): a stockpile that takes
 * powder and lies within `POWDER_FIRE_RADIUS` of a fire, by 03's own rule (§ Blasting, the hazards).
 * Read only while some stockpile takes powder, so a fortress without it looks at nothing.
 */
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { categoryUnder, type ItemsReader } from '@systems/items';
import { fireTiles, nearFire } from '@systems/terrain/powder';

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
