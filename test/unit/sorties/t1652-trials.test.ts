/** T-1652: what the send screen's trials are made from: what the hall knows, and nothing it does not (27 § The reckoning). */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z } from '@app/headless';
import { SortieTrials, sortieRecord, turnBackAt } from '@app/sortie-record';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_HOUR, WORLD_SIZE_STANDARD } from '@core/constants';
import type { TickContext } from '@core/system';
import { generate } from '@systems/worldgen';
import { placeKey, SortiesSystem, type SortieOrder, type SortiesReader } from '@systems/sorties';
import { TestWorld } from '../../scenarios/test-world';
import { fieldSquad } from '../../scenarios/wild-squad-arena';

const registry = contentRegistry();
const map = generate('t1652-a', WORLD_SIZE_STANDARD, registry);
const sum = (holders: readonly { n: number }[]): number => holders.reduce((all, h) => all + h.n, 0);

/** A hall with a squad in iron and one cave it has been told of. */
function sender(known: 'known' | 'scouted'): { hall: TestWorld; order: SortieOrder; reader: SortiesReader } {
  const regionId = map.regions.find((r) => r.biome === 'temperate_forest' && !Object.values(map.civHomes).includes(r.id))?.id ?? 0;
  const hall = new TestWorld({ seed: 't1652', world: 'flat-test', embark: 'none', worldMap: map, spec: { ...FLAT_TEST_SPEC, regionId } });
  const squad = fieldSquad(hall, 'iron5', 46, 40, FLAT_TEST_SURFACE_Z);
  hall.step(5);
  const system = hall.game.world.scheduler.byId('27') as SortiesSystem;
  const cave = system.inReach().find((p) => p.kind === 'beast_cave');
  if (cave === undefined) throw new Error('no cave in reach');
  system.learn(cave, known, 'scouts', { world: hall.game.world, tick: hall.tick, emit: () => {} } as unknown as TickContext);
  const order: SortieOrder = { place: placeKey(cave), way: 'storm', squads: [squad.guard], members: [], hands: [], beasts: [], first: [], turnBack: 'third', confirmed: [] };
  return { hall, order, reader: hall.game.world.readers.of<SortiesReader>('27') };
}

describe('T-1652 what the trials are made from', () => {
  it('guesses at a place it was told of, among all that the words fit, and leaves the hall as it is', () => {
    const { hall, order, reader } = sender('known');
    const before = hall.hash();
    const trials = new SortieTrials(hall.game);
    const view = reader.seenPlace(order.place);
    const guesses = reader.guesses(order.place).map((g) => JSON.stringify(g));
    expect(guesses).toContain(JSON.stringify(reader.holders(order.place)));
    expect(new Set(guesses).size).toBeGreaterThan(1);
    for (const guess of reader.guesses(order.place)) expect(sum(guess) < 6 ? 'few' : 'band').toBe(sum(guess) === 1 ? 'few' : view?.holder?.size);
    expect(trials.about(order)).toBe(true);
    const patches = Array.from({ length: 48 }, (_, k) => trials.patch(order, k + 1));
    expect(new Set(patches.map((p) => p.seed)).size).toBe(48);
    expect(new Set(patches.map((p) => p.holders.length)).size).toBeGreaterThan(1);
    expect(trials.record(order)?.goods?.length).toBeLessThanOrEqual(3);
    expect(hall.hash()).toBe(before);
  });

  it('is the real fight but for the seed where scouts have just looked', () => {
    const { hall, order, reader } = sender('scouted');
    const trials = new SortieTrials(hall.game);
    const days = reader.seenPlace(order.place)?.days ?? 0;
    const real = sortieRecord(hall.game, order, hall.tick + days * 1200, 1);
    const trial = trials.record(order);
    const patch = trials.patch(order, 1);
    expect(trials.about(order)).toBe(false);
    expect({ ...trial, ...patch, seed: '', goods: [] }).toEqual({ ...real, seed: '', goods: [] });
    expect(patch.seed).not.toBe(real?.seed);
    expect((real?.startTick ?? 0) % TICKS_PER_HOUR).toBe(0);
    expect(real).toMatchObject({ turnBack: 2, way: 'storm' });
    expect(trials.worst(order)).toMatchObject({ dwarves: 5, beasts: 0, stay: 0 });
    expect(trials.worst(order).marks).toBeGreaterThan(0);
    expect(trials.key({ ...order, turnBack: 'half' })).not.toBe(trials.key(order));
  });

  it('turns them back by the count of all who go', () => {
    expect((['first', 'third', 'half', 'never'] as const).map((t) => turnBackAt(t, 7))).toEqual([1, 3, 4, 0]);
  });
});
