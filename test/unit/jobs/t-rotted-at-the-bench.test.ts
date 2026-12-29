/**
 * `11` § Job steps: what was brought to a bench and rots there, while the work waits, is no input any more. Five goat
 * meats of which one had gone rotten beside the smokehouse came out of it as five good ones.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { JobsSystem } from '@systems/jobs';
import type { Job } from '@systems/jobs/state';
import { TestWorld } from '../../scenarios/test-world';

describe('meat that rots beside the smokehouse', () => {
  it('is let go, and other meat is fetched', () => {
    const w = new TestWorld({ seed: 't-rotted-at-the-bench', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const { entities } = w.game.world;
    const itemTypes = w.game.registry.table<{ id: string }>('items');
    const units = (type: string): number => entities.with(C.Item).reduce((n, id) => n + (entities.get(id, C.Item)!.type === itemTypes.index(type) ? entities.get(id, C.Item)!.count : 0), 0);
    const bench = w.build('smokehouse', w.index(15, 15, Z), 'granite');
    const cook = w.spawnDwarf({ at: w.index(20, 18, Z), skills: { cooking: 5 } });
    w.spawnItem('raw_meat', 'goat_meat', w.index(21, 18, Z), 2);
    w.spawnItem('raw_meat', 'goat_meat', w.index(40, 18, Z), 3);
    w.spawnItem('charcoal_bar', 'charcoal', w.index(42, 18, Z));
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: bench, order: { recipeId: 'smoke_meat', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
    const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
    const job = (): Job | undefined => Array.from(board.jobs.values()).find((j) => j.producer === 'workshops') as Job | undefined;
    w.until(() => (job()?.inputs[0]!.delivered.length ?? 0) > 0, 2000);
    const meat = job()!.inputs[0]!.delivered[0] as EntityId;
    const spoilt = entities.get(meat, C.Item)!.count;
    w.setLabor(cook, 'cooking', false);
    (w.items as unknown as { setRot(id: EntityId, stage: number, type: number): void }).setRot(meat, 2, itemTypes.index('rotten'));
    w.game.world.emit({ type: 'ItemRotted', id: meat });
    w.step(2);
    expect(job()?.inputs[0]!.delivered ?? []).not.toContain(meat);
    expect(entities.get(meat, C.Item)!.reservedBy).toBe(0);
    w.setLabor(cook, 'cooking', true);
    w.step(3000);
    // The good meat there is does not make five.
    expect(units('cured_meat')).toBe(0);
    w.spawnItem('raw_meat', 'goat_meat', w.index(21, 18, Z), 10);
    w.until(() => units('cured_meat') === 5, 6000);
    expect(units('rotten')).toBe(spoilt);
  });
});
