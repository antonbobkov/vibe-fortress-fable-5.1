/**
 * Stage 10: the signature set. `02-systems/01-world-generation.md` § The signature set.
 *
 * The later animals (`creatures.md`, the word `fauna`) of a biome are a pool. While a pool is small a
 * region has the whole of it; past `FAUNA_SIGNATURE_MIN_POOL` each region draws a few, which are its
 * own. A region's set is a function of the world's seed, the region and the content, so a world saved
 * before a pool grew draws the same set when it is read.
 */

import type { Registry } from '@core/registry';
import { FAUNA_SIGNATURE_CAVERN, FAUNA_SIGNATURE_MIN_POOL, FAUNA_SIGNATURE_SIZE } from '../constants';
import type { GenWorld, RegionRecord } from '../state';
import { stageStream } from './common';

/** What a habit asks of the land (`habits.md`, `water` and `peril`). */
export interface LandNeeds {
  readonly water?: 'brook' | 'any';
  readonly peril?: number;
}

/** What of the land it looks at: a region's record or a local map's spec. */
export interface Land {
  readonly river: { readonly class: string | null } | null;
  readonly lake: boolean;
  readonly peril: number;
}

/** `08` § Fauna, *What the land must have*: whether a species with these needs lives here at all. */
export function landHas(needs: LandNeeds | undefined, land: Partial<Land>, anyPeril = false): boolean {
  if (needs === undefined) return true;
  if (needs.water === 'brook' && land.river?.class !== 'brook') return false;
  if (needs.water === 'any' && land.lake !== true && (land.river ?? null) === null) return false;
  return needs.peril === undefined || anyPeril || (land.peril ?? 0) >= needs.peril;
}

interface CreatureRow {
  readonly id: string;
  readonly habit?: string;
  readonly biomes?: readonly { readonly biome: string; readonly weight: number }[];
  readonly herd?: { readonly biomes: readonly { readonly biome: string; readonly weight: number }[] };
  readonly cavern?: { readonly tier: number; readonly weight: number; readonly also?: readonly { readonly tier: number; readonly weight: number }[] };
  readonly flags?: { readonly fauna?: boolean };
}

interface HabitRow {
  readonly id: string;
  readonly params: LandNeeds;
  /** Another species' own way of the habit. */
  readonly own?: readonly { readonly species: string; readonly params: LandNeeds }[];
}

interface TraitRow {
  readonly id: string;
  readonly fauna?: readonly { readonly species: string; readonly cap?: number; readonly comes?: number; readonly anyPeril?: boolean }[];
}

/** How large a pool may be before it is drawn from, and how many a region then has. */
export interface SignatureSizes {
  readonly minPool: number;
  readonly surface: number;
  readonly cavern: number;
}

const SIZES: SignatureSizes = { minPool: FAUNA_SIGNATURE_MIN_POOL, surface: FAUNA_SIGNATURE_SIZE, cavern: FAUNA_SIGNATURE_CAVERN };

const CAVERNS = [1, 2, 3] as const;

export interface RegionFauna {
  /** The later species of the region, in row order. */
  readonly species: readonly string[];
  /** One of its pools was large enough to be drawn from: the region's record keeps the set. */
  readonly drawn: boolean;
}

/** The later species of a region: its pools, whole or drawn from, with what its traits bring and ban. */
export function regionFauna(s: string, region: Pick<RegionRecord, 'id' | 'biome' | 'traits' | 'lake' | 'peril'> & Pick<Land, 'river'>, registry: Registry, sizes: SignatureSizes = SIZES): RegionFauna {
  const rows = registry.table<CreatureRow>('creatures');
  const habits = registry.hasTable('creatureHabits') ? registry.table<HabitRow>('creatureHabits') : null;
  const rules = region.traits.flatMap((t) => (registry.hasTable('regionTraits') ? registry.table<TraitRow>('regionTraits').byId(t)?.fauna : undefined) ?? []);
  const banned = new Set(rules.filter((r) => r.cap === 0).map((r) => r.species));
  const brought = new Set(rules.filter((r) => r.comes !== undefined).map((r) => r.species));
  const free = new Set(rules.filter((r) => r.anyPeril === true).map((r) => r.species));
  // The biome's pool, then each cavern layer's.
  const biomePool: [string, number][] = [];
  const cavernPools = CAVERNS.map((tier) => ({ tier, pool: [] as [string, number][] }));
  const own = new Set<string>();
  for (const row of rows.rows) {
    // Rows are 1-based.
    if (row === undefined) continue;
    if (row.flags?.fauna !== true || banned.has(row.id)) continue;
    const habit = row.habit === undefined ? undefined : habits?.byId(row.habit);
    const needs = habit === undefined ? undefined : { ...habit.params, ...habit.own?.find((o) => o.species === row.id)?.params };
    if (!landHas(needs, region, free.has(row.id))) continue;
    if (brought.has(row.id)) {
      own.add(row.id);
      continue;
    }
    const weight = [...(row.biomes ?? []), ...(row.herd?.biomes ?? [])].reduce((sum, b) => (b.biome === region.biome ? sum + b.weight : sum), 0);
    if (weight > 0) biomePool.push([row.id, weight]);
    for (const { tier, pool } of cavernPools) {
      const n = row.cavern?.tier === tier ? row.cavern.weight : row.cavern?.also?.find((a) => a.tier === tier)?.weight ?? 0;
      if (n > 0) pool.push([row.id, n]);
    }
  }
  const pools = [biomePool, ...cavernPools.map((c) => c.pool)];
  let drawn = false;
  // The region's own stream, made only for a draw: no other region's set, and no other stage, hangs on it.
  const rng = pools.some((p) => p.length > sizes.minPool) ? stageStream(s, 'worldgen.fauna', region.id) : null;
  pools.forEach((pool, k) => {
    let left = pool;
    if (rng !== null && pool.length > sizes.minPool) {
      drawn = true;
      for (let n = k === 0 ? sizes.surface : sizes.cavern; n > 0 && left.length > 0; n -= 1) {
        let roll = rng.int(0, left.reduce((sum, [, w]) => sum + w, 0) - 1);
        const at = left.findIndex(([, w]) => (roll -= w) < 0);
        own.add((left[at] as [string, number])[0]);
        left = left.filter((_, i) => i !== at);
      }
    } else for (const [id] of pool) own.add(id);
  });
  return { species: rows.rows.filter((r) => r !== undefined && own.has(r.id)).map((r) => r.id), drawn };
}

/** The stage: the set of every region one may settle whose pool is large enough to be drawn from. */
export function stageFauna(g: GenWorld, registry: Registry, sizes: SignatureSizes = SIZES): void {
  const biomes = registry.table<{ id: string; embarkable: boolean }>('biomes');
  for (const r of g.regions) {
    if (biomes.byId(r.biome)?.embarkable !== true) continue;
    const { species, drawn } = regionFauna(g.s, r, registry, sizes);
    if (drawn) r.fauna = [...species];
  }
}
