/**
 * How to look for ore (24 § Hints, `hint_ore`; T-1642): which of the rocks the player has seen may hold
 * iron and copper, read from the ores' host layers (minerals-and-metals.md § Ores).
 */

import { CAVERN_1_Z_MAX } from '@core/constants';
import { FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { TerrainReader } from '@systems/terrain';
import { FIRST_METALS } from '@systems/terrain/facts';
import { ORE_SIGN_NEAR } from '@systems/terrain/constants';
import { compassWay } from './great-moments';
import { capitalize, listText } from './messages';
import type { Strings } from './strings';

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
  for (const metal of FIRST_METALS) {
    const hosts = new Set<string>();
    for (const id of minerals.ids()) {
      const row = minerals.byId(id) as MineralRow;
      if ((row.count ?? 0) > 0 && row.yields?.some((y) => (y.metal ?? y.material) === metal) === true) for (const host of row.hosts ?? []) if (rocks.has(host)) hosts.add(rocks.get(host) as string);
    }
    if (hosts.size > 0) parts.push(strings.get('ui.ore_hint.holds', { rocks: listText(strings, Array.from(hosts), 'and'), metal }));
  }
  return parts.length === 0 ? capitalize(strings.get('ui.ore_hint.none')) : strings.get('ui.ore_hint.seen', { list: parts.join('; ') });
}

/**
 * Whether the hall has dug rock, has seen no ore of the first metals in it and has been told of none: who still looks for ore.
 * A boulder of ore on the grass is no vein, and nobody is told of it.
 */
export function noOreYet(readers: ReaderSet, registry: Registry): boolean {
  if (!readers.has('03')) return false;
  const terrain = readers.of<Partial<TerrainReader>>('03');
  if (terrain.rockDug?.() !== true || (terrain.oreSigns?.().length ?? 0) > 0) return false;
  const minerals = registry.table<MineralRow>('minerals');
  const materials = registry.table('materials');
  const ores = new Set(minerals.ids().filter((id) => minerals.byId(id)?.yields?.some((y) => FIRST_METALS.includes(y.metal ?? '')) === true).map((id) => materials.index(id)));
  const { map } = readers;
  for (let i = 0; i < map.w * map.h * map.d; i += 1) if (ores.has(map.materialAt(i)) && map.kindAt(i) !== TileKind.Boulder && (map.flagsAt(i) & TileFlag.Discovered) !== 0) return false;
  return true;
}

/** What a miner noticed: the ore's material index and the steps to it, east, south and up; `plain`: told with its tiles. */
export interface OreNoticed { readonly material: number; readonly dx: number; readonly dy: number; readonly dz: number; readonly plain: boolean; /** The marked tile's level. */ readonly z: number }

/** The signs of an ore in the rock, by the metal it gives; an ore of any other has the sign `other`, a gem `gem`. */
const SIGNS: readonly string[] = ['iron', 'copper', 'tin', 'coal', 'gold', 'silver', 'lead'];

/**
 * 03 § Discovery, ore signs: what is told of an ore a miner noticed: `sign`, what shows in the rock; `ore`, its name,
 * with the metals it gives when its name does not say them; `where`, its side and level, with the tiles each way when they were told.
 */
export function oreSignWords(registry: Registry, strings: Strings, o: OreNoticed): { sign: string; ore: string; Ore: string; where: string } {
  const row = registry.table<{ id: string; name: string; class?: string }>('materials').byIndex(o.material);
  const metals = (registry.table<MineralRow>('minerals').byId(row?.id ?? '')?.yields ?? []).map((y) => y.metal ?? y.material ?? '');
  const name = (row?.name ?? '').toLowerCase();
  const sign = row?.class === 'gem' ? 'gem' : SIGNS.find((s) => metals.includes(s)) ?? 'other';
  const first = FIRST_METALS.find((m) => metals.includes(m));
  // An ore whose name does not say what it gives says so: "cassiterite, an ore of tin"; not coal, which is no metal.
  const gives = first !== undefined ? [first] : metals.filter((m) => m !== 'coal' && !m.includes('_') && !name.includes(m));
  const n = Math.max(Math.abs(o.dx), Math.abs(o.dy));
  const levels = Math.abs(o.dz);
  const way = compassWay(o.dx, o.dy);
  const side = (key: string): string => strings.get(`ui.brink.way.${key}`);
  const level = strings.get(o.dz === 0 ? 'ui.ore_sign.level' : o.dz < 0 ? 'ui.ore_sign.down' : 'ui.ore_sign.up', { n: levels });
  // From above the first cavern to as deep as it lies: the way there may open it.
  const deep = o.z > CAVERN_1_Z_MAX && o.z + o.dz <= CAVERN_1_Z_MAX;
  const said = way === 'here' ? strings.get(o.dz < 0 ? 'ui.ore_sign.under' : 'ui.ore_sign.over', { n: levels })
    // Told with its tiles, both ways are counted: "12 tiles to the west" of what lies 12 west and 6 south has a tunnel miss it.
    : o.plain && o.dx !== 0 && o.dy !== 0 ? strings.get('ui.ore_sign.tiles_both', { n: Math.abs(o.dx), way: side(compassWay(o.dx, 0)), m: Math.abs(o.dy), other: side(compassWay(0, o.dy)), level })
    : strings.get(o.plain ? 'ui.ore_sign.tiles' : 'ui.ore_sign.side', { n, way: side(way), level });
  const ore = gives.length === 0 ? name : strings.get('ui.ore_sign.of', { ore: name, metal: listText(strings, gives, 'and') });
  const near = Math.max(n, levels) <= ORE_SIGN_NEAR;
  return {
    sign: strings.get(`ui.ore_sign.${near ? 'near' : 'sign'}.${sign}`),
    ore,
    Ore: capitalize(ore),
    where: deep ? strings.get('ui.ore_sign.caverns', { where: said }) : said,
  };
}
