/** T-1740, 1: the Thane does not wish for a thing again within two years while there is anything else (10 § The Thane's whim, The draw). */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import { whimFacts, whimsToDraw } from '@systems/dwarves/whims';
import { TestWorld } from '../../scenarios/test-world';

it('what was wished for of late comes last', () => {
  const Z = FLAT_TEST_SURFACE_Z - 6;
  const w = new TestWorld({ seed: 't1740-wish', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 130 * TICKS_PER_DAY });
  w.digRoom(10, 10, Z, 14, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, Z));
  const thane = w.spawnDwarf({ at: w.index(12, 16, Z) });
  w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' });
  w.build('hearth', w.index(17, 13, Z), 'granite');
  w.zone('hearth_hall', Array.from({ length: 14 * 8 }, (_, k) => w.index(10 + (k % 14), 10 + Math.floor(k / 14), Z)));
  w.spawnItem('statue', 'granite', w.index(12, 12, Z));
  w.step(3);
  const draw = (recent: readonly string[], last: string | null = null): string[] =>
    whimsToDraw(w.readers, w.game.registry, whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities), thane, { winter: false, first: false }, { id: last, missed: false }, new Set(recent)).map((r) => r.id);
  const all = draw([]);
  expect(all).toContain('whim_statue_hall');
  expect(all.length).toBeGreaterThan(1);
  expect(draw(all.filter((id) => id !== 'whim_statue_hall'))).toEqual(['whim_statue_hall']);
  // With nothing else to wish for it wishes for the same again, but not twice running.
  expect(draw(all, 'whim_statue_hall')).toEqual(all.filter((id) => id !== 'whim_statue_hall'));

  // The wish of the season that ends is kept with the tick it was set, and through a load.
  w.dwarves.whim = { id: 'whim_statue_hall', setTick: w.tick, met: true };
  w.newSeason(2);
  w.step(1);
  expect(w.dwarves.serialize().wished).toEqual([['whim_statue_hall', expect.any(Number)]]);
});
