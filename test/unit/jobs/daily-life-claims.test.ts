import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { JobsSystem } from '@systems/jobs';
import { RESERVE_KEEP_TICKS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

/** The review of daily life (2026-12-26): what a dwarf had claimed is let go when he is no longer there to want it. */
const kill = (w: TestWorld, id: EntityId): void => {
  const world = w.game.world as unknown as { tickContext(s: unknown): TickContext };
  killCreature(world.tickContext(w.game.world.scheduler.byId('17')), id, 'killed', 0);
};
const boardOf = (w: TestWorld): JobsSystem['board'] => (w.game.world.scheduler.byId('11') as JobsSystem).board;

describe('a claim outlives nobody', () => {
  it('what the only smith was to fetch is the hall\'s again half a day after his death', () => {
    const w = new TestWorld({ seed: 'claims', world: 'flat-test', embark: 'none' });
    const smelter = w.build('smelter', w.index(15, 15, 32));
    const smith = w.spawnDwarf({ at: w.index(18, 18, 32), ageYears: 60, skills: { smelting: 8 } });
    const iron = w.spawnItem('bar', 'iron', w.index(34, 20, 32));
    const flux = w.spawnItem('raw_stone', 'limestone', w.index(34, 17, 32));
    const coal = w.spawnItem('charcoal_bar', 'charcoal', w.index(34, 18, 32), 2);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: smelter, order: { recipeId: 'alloy_steel', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
    const kept = (): EntityId[] => [iron, flux, coal].filter((id) => (w.game.world.entities.get(id, C.Item)?.reservedBy ?? 0) !== 0);
    w.until(() => kept().length === 3, 200);
    kill(w, smith);
    w.step(2);
    // Another may take it up at once.
    expect(kept().length).toBe(3);
    w.step(RESERVE_KEEP_TICKS);
    expect(kept()).toEqual([]);
    expect(w.readers.of<ItemsReader>('13').countAvailable({ type: w.game.registry.table('items').index('raw_stone') })).toBe(1);
    expect([...boardOf(w).jobs.values()].some((job) => job.target.ref === smelter)).toBe(true);
  });
});
