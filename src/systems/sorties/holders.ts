/** Who holds a place and how strong they are: `02-systems/27-sorties.md` § Strength, § Beasts of a cave. */

import { toInt } from '@core/fixed';
import { hash, hash64 } from '@core/noise';
import type { PocketMarks } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import { regionFauna, type RegionRecord, type WorldMap } from '@systems/worldgen';
import { CAVE_BEAST_LEAST, CAVE_BEAST_SIZE, CAVE_CRAWLER_DEEPNESS, CAVE_CRAWLER_WEIGHT, CAVE_SPIDER_GRAIN } from './constants';
import { BARROWS, HOME_CAVE, LAIR, settledBy, type Place } from './places';
import { placeKind, type HolderRow, type StrengthRow } from './tables';

/** Some of one species. */
export interface Holders {
  /** A creature id. */
  readonly species: string;
  readonly n: number;
}

const CRAWLER = 'cave_crawler';
const SPIDER = 'giant_cave_spider';

interface CreatureRow {
  readonly id: string;
  readonly size: number;
  readonly temper: string;
  readonly movementClass: string;
  readonly factionDefault: string;
  readonly biomes?: readonly { readonly biome: string; readonly weight: number }[];
  readonly flags?: { readonly fauna?: boolean };
}

interface TraitRow {
  readonly fauna?: readonly { readonly species: string; readonly cap?: number }[];
}

/** What a place is without the years: its base and its grain's part. Its goods go by this alone. */
export const foundStrength = (row: StrengthRow, grain: number): number => Math.min(row.max, row.base + Math.floor((grain * row.spread) / 1000));

/** The strength of a place `years` after the first; `taken`: how often the hall has driven its people out, who come back stronger each time where the row says so. */
export function placeStrength(row: StrengthRow, grain: number, years: number, taken = 0): number {
  const strength = Math.min(row.max, row.base + Math.floor((grain * row.spread) / 1000) + toInt(Math.max(0, years) * row.perYear));
  return taken === 0 || row.backPercent === undefined ? strength : Math.min(row.backMax ?? row.max, strength + Math.floor((strength * row.backPercent * taken) / 100));
}

/** The kinds of beast that may hold a cave of a region, `[species, weight]` in row order. */
export function caveBeasts(world: WorldMap, region: RegionRecord, registry: Registry): readonly (readonly [string, number])[] {
  const later = new Set(region.fauna ?? regionFauna(hash64(world.seed), region, registry).species);
  const rules = region.traits.flatMap((t) => registry.table<TraitRow & { id: string }>('regionTraits').byId(t)?.fauna ?? []);
  const out: (readonly [string, number])[] = [];
  for (const row of registry.table<CreatureRow>('creatures').where('27:beasts', (row) => row.id === CRAWLER || (row.factionDefault === 'wild' && row.temper === 'aggressive' && row.movementClass === 'walker'))) {
    if (row.id === CRAWLER) {
      if (region.deepness >= CAVE_CRAWLER_DEEPNESS) out.push([row.id, CAVE_CRAWLER_WEIGHT]);
      continue;
    }
    const weight = row.biomes?.find((b) => b.biome === region.biome)?.weight ?? 0;
    if (weight <= 0 || (row.flags?.fauna === true && !later.has(row.id))) continue;
    if (rules.some((rule) => rule.species === row.id && rule.cap === 0)) continue;
    out.push([row.id, weight]);
  }
  return out.length > 0 ? out : [[CRAWLER, CAVE_CRAWLER_WEIGHT]];
}

/** The kind of beast a cave has, as the world has it: drawn once, whatever its strength. */
export function caveBeast(world: WorldMap, place: Pick<Place, 'region'>, registry: Registry): string {
  const region = world.regions[place.region] as RegionRecord;
  const beasts = caveBeasts(world, region, registry);
  const rng = new RngStream(hash(hash64(world.seed), 'places.holders', region.id));
  let pick = rng.int(1, beasts.reduce((sum, [, weight]) => sum + weight, 0));
  return (beasts.find(([, weight]) => (pick -= weight) <= 0) as readonly [string, number])[0];
}

/** What a place's holders are found from: its record, and what its region is. */
export interface HeldPlace {
  readonly kind: string;
  readonly grain: number;
  /** A cave's kind of beast, or a lair's great one. */
  readonly beast?: string;
  readonly marks?: PocketMarks;
}

/** The gear tier at a place: its region's peril, up to 3 (18 § Hostile gear). */
export const placeTier = (region: Pick<RegionRecord, 'peril'> | undefined): number => Math.min(3, region?.peril ?? 0);

/** The holders of a place at a strength, in the order of `places.md` § Who holds them. */
export function placeHolders(place: HeldPlace, strength: number, region: Pick<RegionRecord, 'peril' | 'civDistance'> | undefined, registry: Registry): readonly Holders[] {
  if (place.kind === HOME_CAVE) return caveHolders(place, strength, registry);
  if (place.kind === LAIR) return place.beast === undefined ? [] : [{ species: place.beast, n: 1 }];
  // One of the dead for each mound but those whose own lies slain.
  if (place.kind === BARROWS) strength -= place.marks?.quiet?.length ?? 0;
  const rows = placeKind(registry, place.kind).holders.filter((h) => holds(h, place, strength, region));
  const leaders = rows.reduce((sum, h) => sum + (h.onTop === true ? 0 : (h.number.n ?? 0)), 0);
  const some = Math.max(0, strength - leaders);
  let left = some;
  const out: Holders[] = [];
  for (const { species, number, onTop } of rows) {
    const n = number.n ?? (number.each !== undefined ? Math.floor(strength / number.each) : number.perPoint !== undefined ? strength * number.perPoint : number.oneIn !== undefined ? Math.floor(some / number.oneIn) : left);
    if (onTop !== true && number.n === undefined) left = Math.max(0, left - n);
    // Two rows of one kind, as the hexers of a strong hold, are one word: "2 goblin hexers".
    const last = out.at(-1);
    if (n > 0 && last?.species === species) out[out.length - 1] = { species, n: last.n + n };
    else if (n > 0) out.push({ species, n });
  }
  return out;
}

function holds(row: HolderRow, place: HeldPlace, strength: number, region: Pick<RegionRecord, 'peril' | 'civDistance'> | undefined): boolean {
  if (row.strength !== undefined && strength < row.strength) return false;
  if (row.tier !== undefined && placeTier(region) < row.tier) return false;
  if (row.grain !== undefined && (place.grain < row.grain[0] || place.grain > row.grain[1])) return false;
  return row.people === undefined || (region !== undefined && settledBy(region) === row.people);
}

function caveHolders(place: HeldPlace, strength: number, registry: Registry): readonly Holders[] {
  const species = place.beast ?? CRAWLER;
  const size = registry.table<CreatureRow>('creatures').byId(species)?.size ?? CAVE_BEAST_SIZE;
  const each = Math.max(size, CAVE_BEAST_LEAST);
  const pack = { species, n: Math.max(1, Math.floor((strength * CAVE_BEAST_SIZE + (each >> 1)) / each)) };
  return species === CRAWLER && place.grain >= CAVE_SPIDER_GRAIN ? [pack, { species: SPIDER, n: 1 }] : [pack];
}
