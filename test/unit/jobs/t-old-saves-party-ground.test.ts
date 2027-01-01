/**
 * In an old hall under siege a third of the tick went on drawing the raiders' ground for each job and each dwarf, only to know
 * that raiders were there. It is drawn once while nobody moves (`reports/audits/2027-01-01-old-saves.md`).
 */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { supplyPlaces, type GroundView } from '@systems/dwarves/foe-ground';
import { TestWorld } from '../../scenarios/test-world';

it('the ground of a party is drawn once for all who ask while nobody moves', () => {
  const w = new TestWorld({ seed: 'old-saves-party-ground', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const foe = w.spawnCreature('gloam_snatcher', w.index(20, 20, Z), 'hostile:gloam');
  w.game.world.entities.add(foe, C.Hostile, { partyId: 999 as EntityId, leftBehind: 0, role: 'thief', behaviorState: 'approach', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
  const dwarf = w.spawnDwarf({ at: w.index(60, 60, Z) });
  w.step(1);
  let asked = 0;
  const pathing = new Proxy(w.readers.pathing, {
    get: (on, key) => {
      const value = Reflect.get(on, key) as unknown;
      if (typeof value !== 'function') return value;
      if (key === 'labelOf') asked += 1;
      return value.bind(on) as unknown;
    },
  });
  const readers = { has: (id: string) => w.readers.has(id as never), of: (id: string) => w.readers.of(id as never), pathing, calendar: w.readers.calendar };
  const view = { world: w.game.world, readers } as unknown as GroundView;
  const ask = (): number => { asked = 0; expect(supplyPlaces(view, dwarf, w.index(60, 60, Z))).toHaveLength(2); return asked; };
  expect(ask()).toBeGreaterThan(100);
  expect(ask()).toBe(0);
});
