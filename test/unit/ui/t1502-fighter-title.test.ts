/**
 * T-1502: outside a squad a dwarf is titled by its best civilian skill, a weapon skill only when it has no
 * other; in one, by its best skill of any kind (`skills-and-professions.md`). The Units list and Look
 * read the UI's rule, epitaphs and the lingering 12's.
 */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { WorkshopsReader } from '@systems/workshops';
import { professionOf } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

it('a fighter outside a squad has its civilian title', () => {
  const w = new TestWorld({ seed: 't1502', world: 'flat-test', embark: 'none' });
  const ctx = { readers: w.readers, registry: w.game.registry, strings };
  const titles = (id: number): string[] => [professionOf(ctx, id), w.readers.of<WorkshopsReader>('12').professionOf(id)];
  const mason = w.spawnDwarf({ at: w.index(30, 30, Z), skills: { axe: 8, dodge: 9, masonry: 3 } });
  const fighter = w.spawnDwarf({ at: w.index(31, 30, Z), skills: { axe: 5, dodge: 6 } });
  expect(titles(mason)).toEqual(['Mason', 'Mason']);
  expect(titles(fighter)).toEqual(['Axedwarf', 'Axedwarf']);
  w.game.world.entities.add(mason, C.Soldier, { squadId: 1, onDuty: false, stance: 'hold', targetId: 0, cooldownUntil: 0, lastShiftTick: 0 });
  expect(titles(mason)).toEqual(['Axedwarf', 'Axedwarf']);
});
