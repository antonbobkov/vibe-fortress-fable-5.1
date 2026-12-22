/**
 * T-1411: a sulk argument gives both dwarves a grudge against the other that fades after
 * `GRUDGE_DAYS` (10 § Relationships): written to last 28 days, dropped at the first `DayPassed`
 * on or after its end, and renewed by another argument between the pair.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { DwarvesSystem } from '@systems/dwarves';
import { GRUDGE_DAYS } from '@systems/dwarves/constants';
import { TestWorld } from '../../scenarios/test-world';

function deliver(w: TestWorld, event: GameEvent, tick: number): void {
  const world = w.game.world;
  const ctx = {
    world, registry: world.registry, rng: world.rngFor('10'), readers: world.readers,
    register: world.registrations, tick, emit: () => {},
    terrain: world.services.terrain, jobs: world.services.jobs, spawn: world.services.spawn,
  } as TickContext;
  (world.scheduler.byId('10') as DwarvesSystem).handle(event, ctx);
}

const grudges = (w: TestWorld, id: EntityId): { id: EntityId; untilTick: number }[] =>
  w.game.world.entities.get(id, C.Relationships)!.grudges;

describe('T-1411: grudges fade', () => {
  it('an argument makes a grudge on both sides that lasts GRUDGE_DAYS; a second renews it', () => {
    const w = new TestWorld({ seed: 't1411-grudges', world: 'flat-test', embark: 'none' });
    const a = w.spawnDwarf({ at: w.index(12, 12, FLAT_TEST_SURFACE_Z) });
    const b = w.spawnDwarf({ at: w.index(14, 12, FLAT_TEST_SURFACE_Z) });
    const day = (n: number): number => n * TICKS_PER_DAY;
    expect(GRUDGE_DAYS).toBe(28);
    deliver(w, { type: 'SulkHappened', id: a, kind: 'argue', partnerId: b }, day(1));
    expect(grudges(w, a)).toEqual([{ id: b, untilTick: day(1 + GRUDGE_DAYS) }]);
    expect(grudges(w, b)).toEqual([{ id: a, untilTick: day(1 + GRUDGE_DAYS) }]);
    deliver(w, { type: 'DayPassed' }, day(28));
    expect(grudges(w, a)).toHaveLength(1);
    deliver(w, { type: 'DayPassed' }, day(29));
    expect(grudges(w, a)).toEqual([]);
    expect(grudges(w, b)).toEqual([]);

    // Another argument on day 40 and a renewal on day 60: the grudge lasts to day 88.
    deliver(w, { type: 'SulkHappened', id: b, kind: 'argue', partnerId: a }, day(40));
    deliver(w, { type: 'SulkHappened', id: a, kind: 'argue', partnerId: b }, day(60));
    expect(grudges(w, a)).toEqual([{ id: b, untilTick: day(88) }]);
    deliver(w, { type: 'DayPassed' }, day(68));
    expect(grudges(w, a)).toHaveLength(1);
    expect(grudges(w, b)).toHaveLength(1);
    deliver(w, { type: 'DayPassed' }, day(88));
    expect(grudges(w, a)).toEqual([]);
    expect(grudges(w, b)).toEqual([]);
  });
});
