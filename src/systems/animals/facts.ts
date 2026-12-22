/**
 * The species rows 08 needs, flattened by `creatures` table index once.
 *
 * `08` § Concepts names the columns: `size`, `speed`, `diet`, `temperament`, `nocturnal`,
 * `movementClass`, `products`, `value`, `tameable`, `trainable`, `biomes` with weights, group size
 * range, `cavern` tier, `perception`. `creatures.md` gives the cap rule
 * (`cap = weight / 5`, rounded up, minimum 2, times the biome's `wildlifeDensity`).
 */

import type { Registry } from '@core/registry';
import { ADOPTING_SPECIES, CAP_MIN, CAP_PER_WEIGHT, DEFAULT_PERCEPTION } from './constants';

export type Diet = 'grazer' | 'carnivore' | 'omnivore' | 'none';
export type Temperament = 'timid' | 'neutral' | 'territorial' | 'aggressive';

export interface SpeciesProduct {
  readonly kind: string;
  readonly intervalDays: number;
}

export interface SpeciesBreeding {
  readonly gestationDays: number;
  readonly litter: readonly [number, number];
  readonly growDays: number;
  readonly hatch?: boolean;
}

export interface SpeciesRow {
  readonly id: string;
  readonly name: string;
  readonly plan: string;
  readonly size: number;
  readonly speed: number;
  readonly diet?: Diet;
  readonly temper?: Temperament;
  readonly movementClass: string;
  readonly nocturnal?: boolean;
  readonly products?: readonly SpeciesProduct[];
  readonly meatValue: number;
  readonly hideValue: number;
  readonly shell?: boolean;
  /** `creatures.md` § Butcher parts: what the corpse gives besides meat, hide, bone, fat, skull and shell. */
  readonly butcherParts?: readonly { readonly item: string; readonly material: string; readonly count: number }[];
  /** `creatures.md` § Wild herds: a domestic species that also lives wild, in herds on their own stream. */
  /** `creatures.md` § Roost colonies: the bat roosts' colonies the species is of (08 § Bat roosts). */
  readonly roost?: readonly { readonly cavern: number; readonly count: readonly [number, number]; readonly perPeril?: number }[];
  readonly herd?: { readonly biomes: readonly { readonly biome: string; readonly weight: number }[]; readonly group: readonly [number, number]; readonly season?: readonly number[] };
  readonly value: number;
  readonly naturalArmor: number;
  readonly fleeBloodPercent: number;
  readonly group: readonly [number, number];
  readonly biomes?: readonly { readonly biome: string; readonly weight: number }[];
  /** The seasons a surface species is on the map in; absent means every season. */
  readonly season?: readonly number[];
  readonly cavern?: { readonly tier: number; readonly weight: number; readonly cap: number; readonly initial: number; readonly respawnPermille: number };
  readonly breeding?: SpeciesBreeding;
  readonly flags: Readonly<Record<string, unknown>>;
  readonly factionDefault: string;
  readonly perception?: number;
  readonly glyph: string;
  readonly fg: string;
  readonly tameable?: boolean;
  readonly trainable?: 'none' | 'war' | 'hunting' | 'both';
}

export class AnimalFacts {
  private readonly rows: (SpeciesRow | undefined)[] = [];
  private readonly index = new Map<string, number>();
  /** By material index: the `metal` class (T-540, a loud armour). */
  private readonly metal: boolean[] = [];
  readonly size: number;

  constructor(registry: Registry) {
    const table = registry.table<SpeciesRow>('creatures');
    this.size = table.size;
    for (let s = 1; s <= table.size; s += 1) {
      const row = table.byIndex(s) as SpeciesRow;
      this.rows[s] = row;
      this.index.set(row.id, s);
    }
    if (registry.hasTable('materials')) {
      const materials = registry.table<{ id: string; class: string }>('materials');
      for (let m = 1; m <= materials.size; m += 1) this.metal[m] = materials.byIndex(m)?.class === 'metal';
    }
  }

  /** Whether the material is of the `metal` class (T-540: metal armour is loud). */
  isMetal(material: number): boolean {
    return this.metal[material] === true;
  }

  row(species: number): SpeciesRow | undefined {
    return this.rows[species];
  }

  indexOf(id: string): number {
    return this.index.get(id) ?? 0;
  }

  idOf(species: number): string {
    return this.rows[species]?.id ?? '';
  }

  perceptionOf(species: number): number {
    return this.rows[species]?.perception ?? DEFAULT_PERCEPTION;
  }

  dietOf(species: number): Diet {
    return this.rows[species]?.diet ?? 'none';
  }

  temperOf(species: number): Temperament {
    return this.rows[species]?.temper ?? 'timid';
  }

  /**
   * `08` § Wild behavior: a surface species that attacks dwarves unprovoked or hunts, which the
   * player is told about when it arrives: not `timid`, a carnivore or `aggressive` or `territorial`,
   * and found on the surface (it has biomes; cavern species arrive through a breach).
   */
  isDangerous(species: number): boolean {
    const row = this.rows[species];
    if (row === undefined || (row.biomes ?? []).length === 0) return false;
    const temper = row.temper ?? 'timid';
    return temper !== 'timid' && (row.diet === 'carnivore' || temper === 'aggressive' || temper === 'territorial');
  }

  fleeBloodPercentOf(species: number): number | null {
    const row = this.rows[species];
    if (!row) return null;
    return row.fleeBloodPercent ?? null;
  }

  isNocturnal(species: number): boolean {
    return this.rows[species]?.nocturnal === true;
  }

  sizeOf(species: number): number {
    return this.rows[species]?.size ?? 0;
  }

  /** `08` § Pets: the species that adopt a dwarf each season. */
  adopts(species: number): boolean {
    return ADOPTING_SPECIES.includes(this.idOf(species));
  }

  isTameable(species: number): boolean {
    const row = this.rows[species];
    return row?.tameable === true || row?.flags?.['tameable'] === true;
  }

  isTrainable(species: number, kind: 'war' | 'hunting'): boolean {
    const row = this.rows[species];
    const t = (row?.trainable ?? row?.flags?.['trainable']) as string | undefined;
    if (t === 'both') return true;
    if (t === kind) return true;
    return false;
  }

  /** `creatures.md`: `cap = weight / 5`, rounded up, minimum 2. */
  baseCap(weight: number): number {
    return Math.max(CAP_MIN, Math.ceil(weight / CAP_PER_WEIGHT));
  }

  /** The wild surface species of a biome in a season, `[species, weight]`, ascending species. */
  surfaceSpecies(biome: string, season: number): (readonly [number, number])[] {
    const out: (readonly [number, number])[] = [];
    for (let s = 1; s <= this.size; s += 1) {
      const row = this.rows[s] as SpeciesRow;
      if (row.factionDefault !== 'wild' || row.cavern !== undefined) continue;
      const weight = row.biomes?.reduce((acc, b) => (b.biome === biome ? acc + b.weight : acc), 0) ?? 0;
      if (weight <= 0) continue;
      if (row.season !== undefined && !row.season.includes(season)) continue;
      out.push([s, weight]);
    }
    return out;
  }

  /** `creatures.md` § Wild herds: the herd species of a biome in a season, `[species, weight]`, ascending species. */
  herdSpecies(biome: string, season: number): (readonly [number, number])[] {
    const out: (readonly [number, number])[] = [];
    for (let s = 1; s <= this.size; s += 1) {
      const herd = this.rows[s]?.herd;
      if (herd === undefined) continue;
      const weight = herd.biomes.reduce((acc, b) => (b.biome === biome ? acc + b.weight : acc), 0);
      if (weight <= 0) continue;
      if (herd.season !== undefined && !herd.season.includes(season)) continue;
      out.push([s, weight]);
    }
    return out;
  }

  /** The cavern fauna of a tier, `[species, weight]`, ascending species. */
  cavernSpecies(tier: number): (readonly [number, number])[] {
    const out: (readonly [number, number])[] = [];
    for (let s = 1; s <= this.size; s += 1) {
      const row = this.rows[s] as SpeciesRow;
      if (row.factionDefault !== 'wild' || row.cavern === undefined || row.cavern.tier !== tier) continue;
      if (row.movementClass === 'aquatic') continue;
      if (row.cavern.weight <= 0) continue;
      out.push([s, row.cavern.weight]);
    }
    return out;
  }
}
