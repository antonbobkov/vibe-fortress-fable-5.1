/**
 * Where a hunter's ammunition lies when it has run out and can fetch none (09 § Hunting, § Registrations):
 * the units of its launcher's ammunition the fortress has loose on the ground (on no stockpile tile, in no
 * container, carried by nobody) and on stockpile tiles. The `no_ammo` alert says them, so a count in the stock bar
 * that the hunter cannot use is explained where it is felt. Presentation only.
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';

export interface HuntAmmo {
  /** The ammunition's item id (`bolt`). */
  readonly ammo: string;
  /** Units on the ground: on no stockpile tile, in no container, carried by nobody. */
  readonly loose: number;
  /** Units on stockpile tiles. */
  readonly stocked: number;
}

/** The ammunition of the launcher the hunter holds and where it lies; null with no launcher or no items reader. */
export function huntAmmo(readers: ReaderSet, registry: Registry, hunter: EntityId): HuntAmmo | null {
  if (!readers.has('13')) return null;
  const items = readers.of<ItemsReader>('13');
  const weapon = readers.entities.get(hunter, C.Equipment)?.weapon ?? 0;
  const launcher = weapon !== 0 ? weapon : readers.entities.get(hunter, C.Worker)?.toolId ?? 0;
  const it = launcher === 0 ? undefined : items.get(launcher);
  const id = it === undefined ? undefined : items.def(it.type)?.id;
  const ammo = id === undefined ? undefined : registry.table<{ id: string; launcher?: { ammo?: string } }>('weapons').byId(id)?.launcher?.ammo;
  if (ammo === undefined || !registry.table('items').has(ammo)) return null;
  let loose = 0;
  let stocked = 0;
  for (const item of items.ofTypes([registry.table('items').index(ammo)])) {
    const row = items.get(item);
    if (row === undefined || row.count <= 0 || row.carriedBy !== 0) continue;
    const container = items.containerOf(item);
    if (container !== 0 && (items.get(container)?.carriedBy ?? 0) !== 0) continue;
    const tile = items.tileOf(item);
    if (tile < 0) continue;
    if (items.stockpileAt(tile) !== 0) stocked += row.count;
    // In a container off a stockpile (the wagon, a bin by the door) is neither loose nor stocked.
    else if (container === 0) loose += row.count;
  }
  return { ammo, loose, stocked };
}
