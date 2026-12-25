/**
 * What the hall has none of and a far place may hold: `02-systems/27-sorties.md` § What the hall lacks. The traders
 * tell of a place that has it, and the panel puts it in its line.
 */

import type { ReaderSetLike } from '@core/system';
import type { Registry } from '@core/registry';
import type { ItemsReader } from '@systems/items/reader';
import { RARE_GOODS } from './constants';
import type { SortOfGood } from './holds';

interface MaterialRow { readonly id: string; readonly tags?: readonly string[] }
interface MineralRow { readonly id: string; readonly hosts?: readonly string[]; readonly yields?: readonly { readonly metal: string }[] }
interface GemRow { readonly id: string; readonly hosts?: readonly string[]; readonly cavernOnly?: boolean }

/** Whether a material answers a lack: a metal is in its ores, flux is any flux stone, and salt is crushed from halite. */
export function materialAnswers(lack: string, material: string, registry: Registry): boolean {
  if (material === lack) return true;
  if (lack === 'flux') return registry.table<MaterialRow>('materials').byId(material)?.tags?.includes('flux') === true;
  if (lack === 'halite') return material === 'salt';
  return registry.table<MineralRow>('minerals').byId(material)?.yields?.some((y) => y.metal === lack) === true;
}

export const goodAnswers = (lack: string, good: SortOfGood, registry: Registry): boolean => good.material !== undefined && materialAnswers(lack, good.material, registry);

/** Whether the layers of a geology bear it: a miner may find it at home. */
function inTheRock(lack: string, layers: ReadonlySet<string>, registry: Registry): boolean {
  const borne = (hosts: readonly string[] | undefined): boolean => (hosts ?? []).some((h) => layers.has(h));
  if (lack === 'flux') return [...layers].some((m) => materialAnswers('flux', m, registry));
  const gem = registry.table<GemRow>('gems').byId(lack);
  if (gem !== undefined) return gem.cavernOnly !== true && borne(gem.hosts);
  const minerals = registry.table<MineralRow>('minerals');
  return minerals.ids().some((id) => materialAnswers(lack, id, registry) && borne(minerals.byId(id)?.hosts));
}

/** The rare goods the hall has none of, those its own rock does not bear first: `RARE_GOODS` ids. */
export function hallLacks(readers: ReaderSetLike, registry: Registry, geology: string | undefined): readonly string[] {
  if (!readers.has('13')) return [];
  const materials = registry.table<MaterialRow>('materials');
  const had = Array.from(readers.of<ItemsReader>('13').availableByMaterial({}).keys(), (index) => materials.byIndex(index)?.id ?? '');
  const none = RARE_GOODS.filter((lack) => !had.some((m) => materialAnswers(lack, m, registry)));
  const rows = registry.table<{ id: string; layers: readonly { material: string }[] }>('geologyTemplates').byId(geology ?? '')?.layers ?? [];
  const layers = new Set(rows.map((l) => l.material));
  return [...none.filter((lack) => !inTheRock(lack, layers, registry)), ...none.filter((lack) => inTheRock(lack, layers, registry))];
}
