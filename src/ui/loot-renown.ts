/**
 * What raids leave behind draws the next one (18 § Renown, What loot does): the arms and armor of a hall that nobody
 * there made and nobody bears, as renown counts them, and whether it is time to say so (`hint_loot`). Presentation only.
 */

import { ItemFlag } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { ItemsReader } from '@systems/items';
import { portableValue, weightUnits } from '@systems/items/value';
import type { ThreatsReader } from '@systems/threats';
import { RENOWN_GOODS_DIVISOR, RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
import { LOOT_RENOWN_MIN, LOOT_RENOWN_PERCENT } from './constants';

interface ItemRow { readonly id: string; readonly category: string; readonly weight: string }

const NOT_SPARE = ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed;

/** The renown that spare arms, armor and ammunition nobody here made are worth, once renown has caught up with them. Artifacts are left out. */
export function lootRenown(readers: ReaderSet, registry: Registry): number {
  const items = readers.of<ItemsReader>('13');
  const rows = registry.table<ItemRow>('items').rows;
  const arms = rows.flatMap((row, i) => (/^(weapon|armor|ammo)/.test(row.category) ? [i] : []));
  let marks = 0;
  for (const id of items.ofTypes(arms)) {
    const it = items.get(id);
    if (it === undefined || (it.flags & NOT_SPARE) !== 0 || it.ownerId !== 0 || it.carriedBy !== 0 || it.crafterId !== 0 || it.art !== undefined) continue;
    marks += portableValue(items.value(id), weightUnits((rows[it.type] as ItemRow).weight) * it.count, RENOWN_PORTABLE_CAP);
  }
  return marks / RENOWN_GOODS_DIVISOR;
}

/** Whether loot is a good part of what draws raiders here: never where no raid, siege or ambush comes. */
export function lootDrawsRaids(readers: ReaderSet, registry: Registry): boolean {
  if (!readers.has('13') || !readers.has('18')) return false;
  const threats = readers.of<ThreatsReader>('18');
  const comes = threats.schedulePreview();
  if (['raid', 'siege', 'ambush'].every((kind) => (comes[kind] ?? null) === null)) return false;
  const loot = lootRenown(readers, registry);
  return loot >= LOOT_RENOWN_MIN && loot * 100 >= LOOT_RENOWN_PERCENT * threats.renown();
}
