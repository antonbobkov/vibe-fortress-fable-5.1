/** T-1657: old halls, barrow fields and lairs that the parties of `sortie-caves.ts` go to, for the fight's tests and its table of odds. */
import type { PocketInput } from '@core/pocket';
import { TICKS_PER_DAY, TICKS_PER_HOUR, WORLD_SIZE_STANDARD } from '@core/constants';
import type { Registry } from '@core/registry';
import { drawHolds } from '@systems/sorties';
import { groundFight, hourOfFight } from '@systems/sorties/fight';
import { placeHolders, placeStrength } from '@systems/sorties/holders';
import { placeKind } from '@systems/sorties/tables';
import { generate, type WorldMap } from '@systems/worldgen';
import type { SortieSending } from './sortie-caves';

export interface SortieOld {
  readonly kind: 'old_hall' | 'barrow_field' | 'beast_lair';
  /** 0 to 999: how strong it is, and in an old hall who is there (stalkers below 500, the dead above). */
  readonly grain: number;
  /** A lair's great beast. */
  readonly beast?: string;
  readonly goods?: PocketInput['goods'];
}

let kept: WorldMap | undefined;
/** One world for all of them: a place's goods are of its region. */
export const oldWorld = (registry: Registry): WorldMap => (kept ??= generate('t1657', WORLD_SIZE_STANDARD, registry));

export function sortieOnOld(sending: SortieSending, old: SortieOld, n: number, order: Partial<Pick<PocketInput, 'way' | 'first' | 'turnBack'>> = {}): PocketInput {
  const { registry } = sending.hall.game;
  const { kind, grain, beast } = old;
  const world = oldWorld(registry);
  const land = world.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier');
  const region = land[(n * 37 + 5) % land.length] as (typeof land)[number];
  const place = { kind, grain, region: region.id, name: 'Emberhall', ...(beast === undefined ? {} : { beast }) };
  const holders = placeHolders(place, placeStrength(placeKind(registry, kind).strength, grain, 0), region, registry);
  const way = order.way ?? 'storm';
  const seed = `t1657|${kind}|${beast ?? grain}|${n}`;
  return {
    version: 1, seed, startTick: 3 * TICKS_PER_DAY + hourOfFight(holders, way, registry) * TICKS_PER_HOUR, party: sending.party, turnBack: 0, way,
    goods: old.goods ?? drawHolds(world, place, registry), ...groundFight(place, holders, way, region, seed, registry), ...order,
  };
}
