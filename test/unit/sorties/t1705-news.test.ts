/** T-1705, T-1706: a caravan tells of two places, a lair in its time; and every hall has a neighbour, and a hold where it is dangerous (27 § What the hall knows, § Places of a region). */
import { describe, expect, it } from 'vitest';
import { HeadlessGame } from '@app/headless';
import { TICKS_PER_YEAR, WORLD_SIZE_STANDARD } from '@core/constants';
import type { TickContext } from '@core/system';
import { contentRegistry } from '@content/loader';
import { GIVEN_HOLD_PERIL, GIVEN_TRAVEL, NEWS_LAIR_YEAR, placeKey, placesInReach, SortiesSystem } from '@systems/sorties';
import { generate } from '@systems/worldgen';

const registry = contentRegistry();
const ALL = 5;
const map = generate('t1705', WORLD_SIZE_STANDARD, registry);
const homes = Object.values(map.civHomes);
const halls = map.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier' && !homes.includes(r.id)).filter((_, i) => i % 61 === 0);

function hall(id: number) {
  const system = new SortiesSystem({ spec: { regionId: id }, world: map });
  system.wave = ALL;
  const game = new HeadlessGame({ seed: map.seed, world: 'empty', worldMap: map, systems: [system] });
  const talk = (tick: number): void => { system.handle({ type: 'CaravanAtDepot', civ: 'hillfolk', partyId: 1, depotId: 1 } as never, { world: game.world, tick, emit: () => undefined } as unknown as TickContext); };
  return { system, talk, seen: () => system.reader().seen() };
}
/** A hall with a lair among the nearest it has, and enough else about it. */
const byALair = halls.find(({ id }) => { const all = placesInReach(map, id, registry, ALL); return all.length > 8 && all.filter((p) => p.first !== true)[0]?.kind === 'beast_lair'; })?.id as number;

describe('T-1705 the traders\' news', () => {
  it('is of two places a caravan', () => {
    const h = hall(byALair);
    for (let n = 1; n <= 3; n += 1) {
      h.talk(0);
      expect(h.seen().length).toBeGreaterThan(n);
      expect(h.seen().length).toBeLessThanOrEqual(2 * n);
    }
  });

  it('is of a lair last at first, and from the third year on in its turn', () => {
    const early = hall(byALair);
    early.talk(0);
    expect(early.seen().map((p) => p.kind)).not.toContain('beast_lair');
    const late = hall(byALair);
    late.talk((NEWS_LAIR_YEAR - 1) * TICKS_PER_YEAR);
    expect(late.seen().map((p) => p.kind)).toContain('beast_lair');
  });
});

describe('T-1706 the hold and the neighbour', () => {
  it('are in reach of nearly every hall, a hold only where it is dangerous and a journey off, and move nothing else', () => {
    let [near, perilous, held] = [0, 0, 0];
    const [least, most] = GIVEN_TRAVEL;
    for (const { id, peril } of halls) {
      const all = placesInReach(map, id, registry, ALL);
      expect(placesInReach(map, id, registry, ALL)).toEqual(all);
      const without = placesInReach(map, id, registry, 3);
      for (const p of without) expect(all, p.name).toContainEqual(p);
      expect(new Set(all.map(placeKey)).size).toBe(all.length);
      const hold = all.filter((p) => p.kind === 'goblin_hold');
      for (const p of all.filter((q) => q.kind === 'goblin_hold' || q.kind === 'settlement')) expect(all.filter((q) => q.region === p.region), p.name).toHaveLength(1);
      for (const p of hold) expect(p.travel).toBeGreaterThanOrEqual(least);
      if (all.some((p) => p.kind === 'settlement' && p.travel <= most)) near += 1;
      if (peril < GIVEN_HOLD_PERIL) continue;
      perilous += 1;
      if (hold.some((p) => p.travel <= most)) held += 1;
    }
    expect(perilous).toBeGreaterThan(5);
    expect(near / halls.length).toBeGreaterThan(0.67);
    expect(held / perilous).toBeGreaterThan(0.67);
  });
});
