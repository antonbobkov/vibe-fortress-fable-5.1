/** T-1659: settlements of the two trading peoples that the parties of `sortie-caves.ts` go to, for the fight's tests and its table of odds. */
import type { PocketInput } from '@core/pocket';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { drawHolds, settledBy } from '@systems/sorties';
import { hourOfFight } from '@systems/sorties/fight';
import { placeHolders, placeStrength, type Holders } from '@systems/sorties/holders';
import { SETTLEMENT, steadingFight } from '@systems/sorties/steading';
import { kindLies } from '@systems/sorties/places';
import { placeKind } from '@systems/sorties/tables';
import type { SortieSending } from './sortie-caves';
import { oldWorld } from './sortie-old';

export type SettledPeople = 'hillfolk' | 'wildwood';

/** A region of the people's where a settlement may lie, another for each `n`. */
export function steadingRegion(people: SettledPeople, n: number, registry: Registry): number {
  const land = oldWorld(registry).regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier' && settledBy(r) === people && kindLies(placeKind(registry, SETTLEMENT), r));
  return (land[(n * 37 + 5) % land.length] as (typeof land)[number]).id;
}

/** Who holds one of a grain in the hall's `year`. */
export const steadingHeld = (people: SettledPeople, grain: number, registry: Registry, year = 0): readonly Holders[] => {
  const region = oldWorld(registry).regions[steadingRegion(people, 0, registry)];
  return placeHolders({ kind: SETTLEMENT, grain }, placeStrength(placeKind(registry, SETTLEMENT).strength, grain, year), region, registry);
};

export function sortieOnSteading(
  sending: SortieSending, { people, grain, year = 0, wary = false, held }: { readonly people: SettledPeople; readonly grain: number; readonly year?: number; readonly wary?: boolean; readonly held?: readonly Holders[] },
  n: number, order: Partial<Pick<PocketInput, 'way' | 'first' | 'turnBack' | 'captives'>> = {},
): PocketInput {
  const { registry } = sending.hall.game;
  const holders = held ?? steadingHeld(people, grain, registry, year);
  const way = order.way ?? 'storm';
  const seed = `t1659|${people}|${grain}|${n}`;
  const { morale, ...fight } = steadingFight({ people, holders, way, seed, wary }, registry);
  return {
    version: 1, seed, startTick: 3 * TICKS_PER_DAY + hourOfFight(holders, way, registry) * TICKS_PER_HOUR, party: sending.party, turnBack: 0, way, morale, ...fight,
    goods: drawHolds(oldWorld(registry), { kind: SETTLEMENT, grain, region: steadingRegion(people, n, registry) }, registry), ...order,
  };
}
