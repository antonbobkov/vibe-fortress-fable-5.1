/**
 * 16 § Bearing an artifact, Kept: a pick or axe a dwarf bears by order is never put down as an unused tool is
 * (11 § Assignment), whether its labors are off or it lies down, in the weapon slot or as the tool in its hands.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { JOB_HOLD_TICKS } from '@systems/jobs/constants';
import type { ItemsSystem } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

describe('a borne pick', () => {
  for (const [name, asTool, down] of [['labors off', false, false], ['labors off, held as its tool', true, false], ['its bearer down', true, true]] as const) {
    it(`stays with its bearer: ${name}`, () => {
      const w = new TestWorld({ seed: 'borne-pick', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
      const { world } = w.game;
      const tiles = [0, 1, 2].map((d) => w.index(11 + d, 10, Z));
      const zoneId = w.zone('stockpile', tiles);
      expect(world.applyCommand({ type: 'SetStockpileFilter', zoneId, filter: 'everything' } as never).ok).toBe(true);
      const dain = w.spawnDwarf({ at: tiles[1]!, name: 'Dain' });
      for (const labor of world.registry.table('labors').ids()) w.setLabor(dain, labor, false);
      const core = (world.scheduler.byId('13') as ItemsSystem).core;
      const pick = core.layArtifact({ type: 'pick', material: 'iron', traits: ['old_edge'], name: 'Deepbite' }, 2, tiles[0]!, { road: 'vault', how: 'vault' });
      expect(world.applyCommand({ type: 'SetBearer', itemId: pick, dwarfId: dain } as never)).toEqual({ ok: true });
      if (asTool) world.entities.add(dain, C.Worker, { ...world.entities.get(dain, C.Worker)!, toolId: pick });
      const lie = (): void => { if (down) world.entities.add(dain, C.Body, { ...world.entities.get(dain, C.Body)!, conscious: false }); };
      for (let t = 0; t < JOB_HOLD_TICKS + 20; t += 1) { lie(); w.step(1); }
      expect(w.events('ToolDropped')).toEqual([]);
      expect(world.entities.get(dain, C.Equipment)?.weapon).toBe(pick);
      expect(world.entities.get(pick, C.Item)).toMatchObject({ carriedBy: dain, art: { bearerId: dain } });
    });
  }
});
