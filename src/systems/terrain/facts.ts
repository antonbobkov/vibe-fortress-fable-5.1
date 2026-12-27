/**
 * Material and plant facts 03 needs from the registry, flattened into arrays by index once.
 *
 * `materials.md` § Columns gives each material a `class`; `03` § Reader `materialClassAt` names the
 * eight classes 03 reports. `minerals-and-metals.md` marks the deepsilver mineral with its
 * `deepsilver` flag; `plants.md` gives trees their `logs` range and log material and shrubs their
 * `yield`, `yieldItem` and `yieldMaterial`.
 */

import type { Registry } from '@core/registry';
import { OIL_KEGS, RUNE_STOP_MATERIALS, TREE_LOGS_MAX, TREE_LOGS_MIN } from './constants';
import type { MaterialClass, MaterialFacts } from './rules/transitions';

interface MaterialRow {
  readonly id: string;
  readonly class: string;
  readonly hardness: number;
  readonly name: string;
  readonly burnable?: boolean;
  readonly tags?: readonly string[];
}

interface MineralRow {
  readonly id: string;
  readonly deepsilver?: boolean;
  readonly yields?: readonly { readonly metal: string }[];
}

interface PlantRow {
  readonly id: string;
  /** The species as players read it ("wild nettle"). */
  readonly name?: string;
  readonly kind: string;
  readonly logs?: readonly [number, number];
  readonly yield?: readonly [number, number];
  readonly yieldItem?: string;
  readonly yieldMaterial?: string;
  /** `plants.md`: the chance a gathered wild shrub also gives one seed. */
  readonly wildSeedPermille?: number;
  /** The crop species a wild shrub's seed sows. */
  readonly seedOf?: string;
  /** A second product, given with the first at each gathering (`plants.md`: "and 1 `fiber`"). */
  readonly secondary?: { readonly item: string; readonly material?: string; readonly count: number };
  /** Row tags: `fireproof`, the tile never burns (`05` § Fire). */
  readonly tags?: readonly string[];
}

function classOfRow(cls: string): MaterialClass {
  switch (cls) {
    case 'stone':
    case 'obsidian':
      return 'stone';
    case 'soil':
      return 'soil';
    case 'ore':
      return 'ore';
    case 'gem':
      return 'gem';
    case 'bone':
      return 'bone';
    case 'ice':
      return 'ice';
    case 'wood':
      return 'wood';
    default:
      return 'other';
  }
}

/** The metals a hall's first tools and arms are made of (`03` § Discovery, ore signs; `hint_ore` names the same). */
export const FIRST_METALS: readonly string[] = ['iron', 'copper'];

export class TerrainFacts implements MaterialFacts {
  private readonly classes: MaterialClass[];
  private readonly metal: boolean[];
  private readonly deepsilver: boolean[];
  private readonly ward: boolean[];
  private readonly holds: boolean[];
  private readonly soilDrop: boolean[];
  private readonly burnables: boolean[];
  private readonly hardness: number[];
  private readonly names: string[];
  private readonly plants: (PlantRow | undefined)[];
  /** `03` § Blasting, chains: the item types tagged `keg` (a powder keg), by type index. */
  private readonly kegs = new Set<number>();
  /** `03` § Blasting, blasting oil: the keg types also tagged `oil`, which count `OIL_KEGS` each. */
  private readonly oils = new Set<number>();
  /** `03` § Blasting, the burst rune: the materials a rune's line clears and stops in (wardstone). */
  private readonly lineStops: boolean[] = [];
  readonly materialIds: readonly string[];
  /** By material: the names of the metals an ore gives, none for any other. */
  private readonly ores: (readonly string[])[] = [];

  /** By material: what a miner notices from afar (`oreRank`). */
  private readonly ranks: number[] = [];

  readonly registry: Registry;

  constructor(registry: Registry) {
    this.registry = registry;
    const materials = registry.table<MaterialRow>('materials');
    const minerals = registry.table<MineralRow>('minerals');
    const plants = registry.table<PlantRow>('plants');
    this.classes = [];
    this.metal = [];
    this.deepsilver = [];
    this.ward = [];
    this.holds = [];
    this.soilDrop = [];
    this.burnables = [];
    this.hardness = [];
    this.names = [];
    const ids: string[] = [''];
    for (let m = 1; m <= materials.size; m += 1) {
      const row = materials.byIndex(m) as MaterialRow;
      this.classes[m] = classOfRow(row.class);
      this.metal[m] = row.class === 'metal';
      this.deepsilver[m] = minerals.byId(row.id)?.deepsilver === true;
      this.ward[m] = row.class === 'ward';
      this.soilDrop[m] = row.class === 'soil' && row.tags?.includes('soil_drop') === true;
      this.hardness[m] = row.hardness;
      this.burnables[m] = row.burnable === true;
      this.names[m] = row.name;
      this.ores[m] = (minerals.byId(row.id)?.yields ?? []).map((y) => (materials.has(y.metal) ? materials.byId(y.metal)?.name ?? y.metal : y.metal));
      ids[m] = row.id;
      this.ranks[m] = 0;
      if ((this.classes[m] === 'ore' || this.classes[m] === 'gem') && this.deepsilver[m] !== true) {
        this.ranks[m] = (minerals.byId(row.id)?.yields ?? []).some((y) => FIRST_METALS.includes(y.metal)) ? 1 : 2;
      }
    }
    this.materialIds = ids;
    // `03` § Blasting, the burst rune: wardstone stops its line one tile in (absent before the vaults).
    for (const id of RUNE_STOP_MATERIALS) if (materials.has(id)) this.lineStops[materials.index(id)] = true;
    // `03` § Blasting: "the pale metal holds": deepsilver ore, and the metal a deepsilver mineral yields (bars, constructions).
    for (let m = 1; m <= materials.size; m += 1) if (this.deepsilver[m] === true) this.holds[m] = true;
    for (let k = 1; k <= minerals.size; k += 1) {
      const row = minerals.byIndex(k);
      if (row?.deepsilver !== true) continue;
      for (const y of row.yields ?? []) if (materials.has(y.metal)) this.holds[materials.index(y.metal)] = true;
    }
    // A tree, sapling or shrub tile carries the *material* index of its species (`07` § Concepts,
    // and stage 9 of local map generation writes `materialIndex(species)`), so the plant rows are
    // indexed by material index here, not by the `plants` table's own index (T-M4-02).
    if (registry.hasTable('items')) {
      const items = registry.table<{ id: string; tags?: readonly string[] }>('items');
      for (let t = 1; t <= items.size; t += 1) {
        const tags = items.byIndex(t)?.tags;
        if (tags?.includes('keg') !== true) continue;
        this.kegs.add(t);
        if (tags.includes('oil')) this.oils.add(t);
      }
    }
    this.plants = [];
    for (let p = 1; p <= plants.size; p += 1) {
      const row = plants.byIndex(p) as PlantRow;
      if (materials.has(row.id)) this.plants[materials.index(row.id)] = row;
    }
  }

  classOf(material: number): MaterialClass {
    return this.classes[material] ?? 'other';
  }

  isMetal(material: number): boolean {
    return this.metal[material] === true;
  }

  isDeepsilver(material: number): boolean {
    return this.deepsilver[material] === true;
  }

  /** `materials.md` § Wardstone: the sealed vaults' stone, of class `ward` (03 § Sealed vaults). */
  isWardstone(material: number): boolean {
    return this.ward[material] === true;
  }

  /** `03` § Blasting: a tile of this material holds against a blast (deepsilver, ore or metal). */
  holdsBlast(material: number): boolean {
    return this.holds[material] === true;
  }

  /** `03` § Blasting, chains: an item of this type is a powder keg (`items.md` tag `keg`), which joins a blast it lies in. */
  isKeg(itemType: number): boolean {
    return this.kegs.has(itemType);
  }

  /** `03` § Blasting: the kegs one item of this type counts in a blast: a keg 1, a cask of blasting oil `OIL_KEGS`, else 0. */
  kegsOf(itemType: number): number {
    return this.oils.has(itemType) ? OIL_KEGS : this.kegs.has(itemType) ? 1 : 0;
  }

  /** `03` § Blasting, the burst rune: a tile of this material ends a rune's line, cleared (wardstone). */
  stopsLine(material: number): boolean {
    return this.lineStops[material] === true;
  }

  /** `03` § Tile transitions: a dug tile of class `bone` drops a `fossil`, or a `tusk` when it is ivory (stage 9b). */
  boneItem(material: number): string {
    return this.materialIds[material] === 'ivory' ? 'tusk' : 'fossil';
  }

  /** The gems that grow in a stone with their counts a map, or all that grow in some stone when none grows in it (an artifact's `dig_bonus_drop`). */
  gemsIn(material: number): readonly (readonly [id: string, count: number])[] {
    const table = this.registry.table<{ id: string; count: number; hosts: readonly string[] }>('gems');
    const all = table.ids().map((id) => table.byId(id)).filter((gem) => gem !== undefined && gem.hosts.length > 0) as { id: string; count: number; hosts: readonly string[] }[];
    const here = all.filter((gem) => gem.hosts.includes(this.materialId(material)));
    return (here.length > 0 ? here : all).map((gem) => [gem.id, gem.count] as const);
  }

  /** `materials.md` § Soil: a soil tagged `soil_drop` drops a `soil_load` when dug, half the time. */
  dropsSoil(material: number): boolean {
    return this.soilDrop[material] === true;
  }

  /** `materials.md` `burnable` (`05` § Fire: peat burns, other soils do not). */
  burnable(material: number): boolean {
    return this.burnables[material] === true;
  }

  /** `materials.md` `hardness`: 100 is one `DIG_BASE_TICKS`. */
  hardnessOf(material: number): number {
    return this.hardness[material] ?? 100;
  }

  /** `03` § Discovery, ore signs: 1 for an ore of a metal a hall needs first (iron, copper), 2 for any other ore or gem, 0 for deepsilver and all else. */
  oreRank(material: number): number {
    return this.ranks[material] ?? 0;
  }

  /** The names of the metals an ore gives when it is smelted; none for any other material. */
  oreOf(material: number): readonly string[] {
    return this.ores[material] ?? [];
  }

  materialName(material: number): string {
    return this.names[material] ?? '';
  }

  materialId(material: number): string {
    return this.materialIds[material] ?? '';
  }

  /** `plants.md`: a species whose row is tagged `fireproof` (the salt crust) never burns (`05` § Fire). */
  fireproof(material: number): boolean {
    return this.plants[material]?.tags?.includes('fireproof') === true;
  }

  /** The `plants` row of a species material index (a tree, sapling or shrub tile's material). */
  plant(species: number): PlantRow | undefined {
    return this.plants[species];
  }

  /** `plants.md` tree `logs` range, clamped to `TREE_LOGS_MIN … TREE_LOGS_MAX`. */
  logRange(species: number): [number, number] {
    const row = this.plants[species];
    const lo = Math.max(TREE_LOGS_MIN, row?.logs?.[0] ?? TREE_LOGS_MIN);
    const hi = Math.min(TREE_LOGS_MAX, Math.max(lo, row?.logs?.[1] ?? lo));
    return [lo, hi];
  }

  /** The wood a tree species is felled into: its `yieldMaterial` (`plants.md`, trees yield `log`). */
  logMaterial(species: number): string {
    const row = this.plants[species];
    return row?.yieldMaterial ?? row?.id ?? '';
  }
}
