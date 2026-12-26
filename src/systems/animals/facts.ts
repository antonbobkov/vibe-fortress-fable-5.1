/**
 * The species rows 08 needs, flattened by `creatures` table index once.
 *
 * `08` § Concepts names the columns: `size`, `speed`, `diet`, `temperament`, `nocturnal`,
 * `movementClass`, `products`, `value`, `tameable`, `trainable`, `biomes` with weights, group size
 * range, `cavern` tier, `perception`. `creatures.md` gives the cap rule
 * (`cap = weight / 5`, rounded up, minimum 2, times the biome's `wildlifeDensity`).
 */

import type { Registry } from '@core/registry';
import { habitOf, type Habit, type HabitHook } from './habits';
import { ADOPTING_SPECIES, CAP_MIN, CAP_PER_WEIGHT, DEFAULT_PERCEPTION } from './constants';

export type Diet = 'grazer' | 'carnivore' | 'omnivore' | 'none';
export type Temperament = 'timid' | 'neutral' | 'territorial' | 'aggressive';

export interface SpeciesProduct {
  readonly kind: string;
  readonly intervalDays: number;
  /** The wool's own material (`creatures.md` § Column key); absent: `wool`. */
  readonly material?: string;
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
  readonly cavern?: { readonly tier: number; readonly weight: number; readonly cap: number; readonly initial: number; readonly respawnPermille: number; readonly also?: readonly { readonly tier: number; readonly weight: number }[] };
  readonly breeding?: SpeciesBreeding;
  readonly flags: Readonly<Record<string, unknown>>;
  readonly factionDefault: string;
  readonly perception?: number;
  readonly glyph: string;
  readonly fg: string;
  readonly tameable?: boolean;
  readonly trainable?: 'none' | 'war' | 'hunting' | 'both';
  /** The row of `habits.md` it lives by (08 § Habits). */
  readonly habit?: string;
}

/** What a row's temper, diet and class say of its dealings with dwarves (`08` § Registrations). */
type Manners = Pick<SpeciesRow, 'temper' | 'diet' | 'movementClass'>;

/** Not `timid`, and a carnivore or `aggressive` or `territorial`. */
function preys(row: Manners): boolean {
  const temper = row.temper ?? 'timid';
  return temper !== 'timid' && (row.diet === 'carnivore' || temper === 'aggressive' || temper === 'territorial');
}

/**
 * `08` § Registrations: it goes for dwarves, by itself or on its ground, and is told as a danger. A
 * `neutral` hunter (the lynx) lets them be, and a territorial `small` one (the badger) only nips who
 * walks into it.
 */
export function goesForDwarves(row: Manners): boolean {
  return preys(row) && row.temper !== 'neutral' && row.movementClass !== 'small';
}

export class AnimalFacts {
  private readonly rows: (SpeciesRow | undefined)[] = [];
  private readonly index = new Map<string, number>();
  private readonly habits: (Habit | undefined)[] = [];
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
      this.habits[s] = habitOf(registry, row);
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

  /** The species' habit, with its own way of it (08 § Habits). */
  habitOf(species: number): Habit | undefined {
    return this.habits[species];
  }

  /** The species whose habit runs the hook, ascending. */
  withHook(hook: HabitHook): number[] {
    const out: number[] = [];
    for (let s = 1; s <= this.size; s += 1) if (this.habits[s]?.hooks.includes(hook) === true) out.push(s);
    return out;
  }

  /** `08` § Fauna: every animal of the later waves, ascending species. */
  fauna(): number[] {
    const out: number[] = [];
    for (let s = 1; s <= this.size; s += 1) if (this.isFauna(s)) out.push(s);
    return out;
  }

  /** `08` § Fauna: an animal of the later waves, which arrives on a stream of its own. */
  isFauna(species: number): boolean {
    return this.rows[species]?.flags?.['fauna'] === true;
  }

  /** `08` § Vermin: it lives on what the hall leaves about. */
  /** `creatures.md`, the word `only`: one of its kind, which never leaves the map. */
  isOnly(species: number): boolean {
    return this.rows[species]?.flags?.['only'] === true;
  }

  isVermin(species: number): boolean {
    return this.rows[species]?.flags?.['vermin'] === true;
  }

  /** A species that hunts by stealth (`stealth`): an animal notices a wild one only near (`STEALTH_NOTICE_RADIUS`). */
  isStealthy(species: number): boolean {
    return this.row(species)?.flags['stealth'] === true;
  }

  /** `08` § Vermin, Ratters: tame, it hunts vermin. */
  isRatter(species: number): boolean {
    return this.rows[species]?.flags?.['ratter'] === true;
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
   * `08` § Wild spawning, the quiet spell: a surface species that hunts or attacks: not `timid`, a
   * carnivore or `aggressive` or `territorial`, and found on the surface (it has biomes; cavern
   * species arrive through a breach). What the player is told is a danger is {@link alarms}.
   */
  isDangerous(species: number): boolean {
    const row = this.rows[species];
    return row !== undefined && (row.biomes ?? []).length > 0 && preys(row);
  }

  /**
   * `08` § Registrations: a species told as a danger: one of {@link isDangerous} that goes for dwarves
   * ({@link goesForDwarves}).
   */
  alarms(species: number): boolean {
    const row = this.rows[species];
    return row !== undefined && this.isDangerous(species) && goesForDwarves(row);
  }

  /** `08` § Registrations: a danger that comes for dwarves by itself (`aggressive`), not only on its ground. */
  huntsDwarves(species: number): boolean {
    return this.isDangerous(species) && this.temperOf(species) === 'aggressive';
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

  /** The wild surface species of a biome in a season, `[species, weight]`, ascending species; the later fauna's with `fauna` (08 § Fauna). */
  surfaceSpecies(biome: string, season: number, fauna = false): (readonly [number, number])[] {
    const out: (readonly [number, number])[] = [];
    for (let s = 1; s <= this.size; s += 1) {
      const row = this.rows[s] as SpeciesRow;
      if (row.factionDefault !== 'wild' || row.cavern !== undefined || this.isFauna(s) !== fauna) continue;
      const weight = row.biomes?.reduce((acc, b) => (b.biome === biome ? acc + b.weight : acc), 0) ?? 0;
      if (weight <= 0) continue;
      if (row.season !== undefined && !row.season.includes(season)) continue;
      out.push([s, weight]);
    }
    return out;
  }

  /** `creatures.md` § Wild herds: the herd species of a biome in a season, `[species, weight]`, ascending species. */
  herdSpecies(biome: string, season: number, fauna = false): (readonly [number, number])[] {
    const out: (readonly [number, number])[] = [];
    for (let s = 1; s <= this.size; s += 1) {
      const herd = this.rows[s]?.herd;
      if (herd === undefined || this.isFauna(s) !== fauna) continue;
      const weight = herd.biomes.reduce((acc, b) => (b.biome === biome ? acc + b.weight : acc), 0);
      if (weight <= 0) continue;
      if (herd.season !== undefined && !herd.season.includes(season)) continue;
      out.push([s, weight]);
    }
    return out;
  }

  /** The cavern fauna of a tier, `[species, weight]`, ascending species. */
  cavernSpecies(tier: number, fauna = false): (readonly [number, number])[] {
    const out: (readonly [number, number])[] = [];
    for (let s = 1; s <= this.size; s += 1) {
      const row = this.rows[s] as SpeciesRow;
      if (row.factionDefault !== 'wild' || row.cavern === undefined || this.isFauna(s) !== fauna) continue;
      if (row.movementClass === 'aquatic') continue;
      const weight = row.cavern.tier === tier ? row.cavern.weight : row.cavern.also?.find((a) => a.tier === tier)?.weight ?? 0;
      if (weight <= 0) continue;
      out.push([s, weight]);
    }
    return out;
  }
}
