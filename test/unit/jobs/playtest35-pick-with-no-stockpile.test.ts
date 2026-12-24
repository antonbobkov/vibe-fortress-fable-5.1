/**
 * `11-jobs-and-labor.md` § Assignment: a worker whose mining and woodcutting labors are both off puts
 * its pick down on the next stockpile tile it passes, and after `JOB_HOLD_TICKS` where it stands when it
 * passes none. A new fortress with no stockpile had both its picks held for days by a smith and a hunter.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { JOB_HOLD_TICKS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

function holder(labors: string[]): { w: TestWorld; dain: EntityId; pick: EntityId } {
  const w = new TestWorld({ seed: 'pt35-pick', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dain = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Dain' });
  for (const name of w.game.world.registry.table('labors').ids()) w.setLabor(dain, name, labors.includes(name));
  const pick = w.spawnItem('pick', 'iron', w.index(12, 10, Z));
  w.game.world.services.items!.attachToCarrier(pick, dain);
  w.game.world.entities.add(dain, C.Worker, { ...w.game.world.entities.get(dain, C.Worker)!, toolId: pick });
  return { w, dain, pick };
}

describe('a pick held by a dwarf who no longer mines, with no stockpile', () => {
  it('is put down where he stands once he has held it so for the hold', () => {
    const { w, dain, pick } = holder(['smithing']);
    const start = w.tick;
    w.until(() => w.events('ToolDropped').some((e) => e['itemId'] === pick), JOB_HOLD_TICKS + 20);
    expect(w.tick - start).toBeGreaterThanOrEqual(JOB_HOLD_TICKS);
    expect(w.game.world.entities.get(dain, C.Worker)?.toolId).toBe(0);
  });

  it('stays with a miner', () => {
    const { w, dain, pick } = holder(['mining']);
    w.step(JOB_HOLD_TICKS + 20);
    expect(w.events('ToolDropped')).toEqual([]);
    expect(w.game.world.entities.get(dain, C.Worker)?.toolId).toBe(pick);
  });
});
