/**
 * How to look for ore (24 § Hints, `hint_ore`; T-1642): which of the rocks the player has seen may hold
 * iron and copper, read from the ores' host layers (minerals-and-metals.md § Ores).
 */

import { FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { capitalize, listText } from './messages';
import type { Strings } from './strings';

/** The metals a hall's first tools and arms are made of, the ones the hint speaks of. */
const HINT_METALS: readonly string[] = ['iron', 'copper'];

interface MineralRow { readonly id: string; readonly hosts?: readonly string[]; readonly count?: number; readonly yields?: readonly { readonly metal?: string; readonly material?: string }[] }

/** Whether magma lies on a tile. */
export function magmaAt(readers: ReaderSet, tile: TileIndex): boolean {
  const fluid = readers.map.fluidAt(tile);
  return (fluid & FLUID_LEVEL_MASK) !== 0 && (fluid & FLUID_TYPE_BIT) !== 0;
}

/** "Of the rock seen so far, sandstone and shale may hold iron, limestone may hold copper."; none of them holds either, said so. */
export function oreSeenText(env: { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }): string {
  const { readers, registry, strings } = env;
  const map = readers.map;
  const seen = new Set<number>();
  for (let i = 0; i < map.w * map.h * map.d; i += 1) {
    if ((map.flagsAt(i) & TileFlag.Discovered) !== 0 && map.kindAt(i) === TileKind.Wall) seen.add(map.materialAt(i));
  }
  const materials = registry.table<{ id: string; name: string }>('materials');
  const rocks = new Map(Array.from(seen, (index) => materials.byIndex(index)).filter((row) => row !== undefined).map((row) => [row.id, row.name.toLowerCase()]));
  const minerals = registry.table<MineralRow>('minerals');
  const parts: string[] = [];
  for (const metal of HINT_METALS) {
    const hosts = new Set<string>();
    for (const id of minerals.ids()) {
      const row = minerals.byId(id) as MineralRow;
      if ((row.count ?? 0) > 0 && row.yields?.some((y) => (y.metal ?? y.material) === metal) === true) for (const host of row.hosts ?? []) if (rocks.has(host)) hosts.add(rocks.get(host) as string);
    }
    if (hosts.size > 0) parts.push(strings.get('ui.ore_hint.holds', { rocks: listText(strings, Array.from(hosts), 'and'), metal }));
  }
  return parts.length === 0 ? capitalize(strings.get('ui.ore_hint.none')) : strings.get('ui.ore_hint.seen', { list: parts.join('; ') });
}
