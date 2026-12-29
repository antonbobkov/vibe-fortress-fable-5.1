/** T-1690: the first place a hall is told of is a cave near home, with a little less in it than another (27 § The first cave). */
import { describe, expect, it } from 'vitest';
import { HeadlessGame } from '@app/headless';
import { TICKS_PER_YEAR, WORLD_SIZE_STANDARD } from '@core/constants';
import type { TickContext } from '@core/system';
import { contentRegistry } from '@content/loader';
import { drawnPlaces, FIRST_CAVE_GRAINS, FIRST_CAVE_TRAVEL, placeKind, placesInReach, placeStrength, SORTIE_REACH, SortiesSystem } from '@systems/sorties';
import { generate, travelCosts } from '@systems/worldgen';
import { NEWS_YEAR } from '@systems/sorties/constants';

const registry = contentRegistry();
const [LEAST, MOST] = FIRST_CAVE_TRAVEL;

describe('T-1690 the first cave', () => {
  it('is the first place the traders tell of, within five days wherever the land has room, whatever wave is built', () => {
    let told = 0;
    for (const seed of ['t1690-a', 't1690-b', 't1690-c']) {
      const map = generate(seed, WORLD_SIZE_STANDARD, registry);
      const homes = Object.values(map.civHomes);
      const drawn = new Set(drawnPlaces(map, registry).map((p) => p.region));
      const land = (id: number): boolean => !['ocean', 'glacier'].includes(map.regions[id]?.biome ?? 'ocean') && !homes.includes(id);
      for (const { id } of map.regions.filter((r) => land(r.id)).filter((_, i) => i % 97 === 0)) for (const wave of [1, 3]) {
        const near = travelCosts(map, id, SORTIE_REACH);
        const room = Array.from(near).some(([r, cost]) => cost >= LEAST && cost <= MOST && land(r) && !drawn.has(r));
        const first = placesInReach(map, id, registry, wave).filter((p) => p.first === true);
        // An island whose every other region is ice or holds something else has none.
        if (!Array.from(near.keys()).some((r) => r !== id && land(r) && !drawn.has(r))) continue;
        expect(first, `${seed} ${id} wave ${wave}: ${near.size} regions`).toHaveLength(1);
        if (room) expect(first[0]?.travel).toBeLessThanOrEqual(MOST);
        expect(first[0]?.grain).toBeLessThan(FIRST_CAVE_GRAINS);
        // A caravan tells of it before all else, with its name.
        const system = new SortiesSystem({ spec: { regionId: id }, world: map });
        system.wave = wave;
        const game = new HeadlessGame({ seed: map.seed, world: 'empty', worldMap: map, systems: [system] });
        system.handle({ type: 'CaravanAtDepot', civ: 'hillfolk', partyId: 1, depotId: 1 } as never, { world: game.world, tick: (NEWS_YEAR - 1) * TICKS_PER_YEAR, emit: () => undefined } as unknown as TickContext);
        expect(system.reader().seen()).toContainEqual(expect.objectContaining({ kind: 'beast_cave', known: 'known', region: first[0]?.region }));
        expect(system.reader().seen().filter((p) => p.known === 'known')).toHaveLength(1);
        told += 1;
      }
    }
    expect(told).toBeGreaterThan(50);
  }, 60_000);

  it('has one more in it than the least of its kind, or none more, in the first years', () => {
    const { strength } = placeKind(registry, 'beast_cave');
    expect([1, 2, 3].map((year) => placeStrength(strength, FIRST_CAVE_GRAINS - 1, year))).toEqual([4, 4, 4]);
    expect(placeStrength(strength, 0, 1)).toBe(3);
  });
});
