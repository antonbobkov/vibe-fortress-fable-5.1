/**
 * The embark catalog's price rule (`03-content/embark-catalog.md`, T-1412): an entry costs its
 * value at common quality (13 § Value) × (100 + `EMBARK_MARKUP_PERCENT`) / 100, rounded up. An item
 * entry's value is its items' and its container's (a barrel of ale is the ale and the barrel); a
 * seed entry counts its seeds alone (the bag is not charged); an animal entry is the species'
 * value per animal, twice that for a war-trained one. Brightleaf is worth nothing (13) and is
 * priced by hand.
 */

import type { Registry } from '@core/registry';
import { itemValue } from '@systems/items/value';
import { SUPPLY_CONTAINER_MATERIAL } from './arrival';
import { EMBARK_MARKUP_PERCENT } from './constants';

interface PriceRow {
  readonly id: string;
  readonly item?: string;
  readonly material?: string;
  readonly count?: number;
  readonly container?: string;
  readonly species?: string;
  readonly trained?: string;
  readonly category?: string;
}

/** The catalog entries priced by hand, which the rule does not price (embark-catalog.md). */
export const EMBARK_HAND_PRICED: readonly string[] = Object.freeze(['e_brightleaf']);

/** A war-trained animal costs this many times its species' price (embark-catalog.md § Animals). */
export const EMBARK_WAR_TRAINED_FACTOR = 2;

/** Value × the markup, rounded up. */
function marked(value: number): number {
  return Math.ceil((value * (100 + EMBARK_MARKUP_PERCENT)) / 100);
}

/** The price the catalog's rule gives an entry, or null for an entry priced by hand. */
export function embarkRulePrice(registry: Registry, entryId: string): number | null {
  if (EMBARK_HAND_PRICED.includes(entryId)) return null;
  const entry = registry.table<PriceRow>('embarkCatalog').byId(entryId);
  if (entry === undefined) throw new RangeError(`embark price: no catalog entry ${entryId}`);
  const count = entry.count ?? 1;
  if (entry.species !== undefined) {
    const species = registry.table<{ id: string; value: number }>('creatures').byId(entry.species);
    if (species === undefined) throw new RangeError(`embark price: no species ${entry.species}`);
    return marked(species.value * count) * (entry.trained === 'war' ? EMBARK_WAR_TRAINED_FACTOR : 1);
  }
  const items = registry.table<{ id: string; mult: number; quality: boolean }>('items');
  const materials = registry.table<{ id: string; value: number }>('materials');
  const row = items.byId(entry.item ?? '');
  const material = materials.byId(entry.material ?? '');
  if (row === undefined || material === undefined) throw new RangeError(`embark price: ${entryId} names no item or material`);
  let value = itemValue(material.value, row.mult, 1, row.quality, count);
  if (entry.container !== undefined && entry.category !== 'seeds') {
    const holder = items.byId(entry.container);
    const holderMaterial = materials.byId(SUPPLY_CONTAINER_MATERIAL[entry.container] ?? '');
    if (holder === undefined || holderMaterial === undefined) throw new RangeError(`embark price: no ${entry.container} for ${entryId}`);
    value += itemValue(holderMaterial.value, holder.mult, 1, holder.quality, 1);
  }
  return marked(value);
}
