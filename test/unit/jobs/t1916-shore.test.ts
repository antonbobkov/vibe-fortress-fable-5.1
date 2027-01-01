/**
 * T-1916 (play-test 72), 11 § Blocking and retry, *Where one of us fell*: after a crocodile's first kill the next one went out for the work
 * that the first had left at the same water. For a day nobody works beside water that holds a beast which killed there.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { JobsReader } from '@systems/jobs';
import { BEAST_ABOUT_TILES, SHORE_DAYS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

/** A pond at (40..46, 40..46), a building of the hall beside the place where Unn is killed at (38, 43), and her killer in the pond. */
function pond(seed: string, species: string) {
  const w = new TestWorld({ seed: `t1916-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const world = w.game.world;
  for (let x = 40; x <= 46; x += 1) for (let y = 40; y <= 46; y += 1) { w.carve(w.index(x, y, Z - 1), 0); w.setFluid(w.index(x, y, Z - 1), 7); }
  w.build('coffin', w.index(34, 43, Z), 'granite');
  const unn = w.spawnDwarf({ at: w.index(38, 43, Z), name: 'Unn Hollowroot' });
  const beast = w.spawnCreature(species, w.index(39, 43, Z), 'wild');
  w.step(1);
  world.emit({ type: 'DamageDealt', defenderId: unn, attackerId: beast, part: 'torso', damageType: 'edge', amount: 400 });
  for (let k = 0; k < 400 && world.entities.with(C.Corpse).length === 0; k += 1) w.step(1);
  w.step(1);
  const shut = (x: number, y: number): boolean => w.readers.of<JobsReader>('11').deathGround()?.(w.index(x, y, Z)) === true;
  const put = (x: number, y = 43): void => { w.movement.teleport(beast, w.index(x, y, Z)); w.step(1); w.movement.teleport(beast, w.index(x, y, Z)); w.step(1); };
  return { w, shut, put };
}

describe('T-1916 nobody works beside water that holds a killer', () => {
  it('for a day, all round the water, close by the hall too, and not away from it', () => {
    const f = pond('croc', 'crocodile');
    f.put(39);
    expect([f.shut(48, 43), f.shut(43, 48), f.shut(38, 40)]).toEqual([true, true, true]);
    expect([f.shut(52, 43), f.shut(30, 43)]).toEqual([false, false]);
    f.put(39 + 2 * BEAST_ABOUT_TILES);
    expect(f.shut(48, 43)).toBe(false);
    f.w.step(SHORE_DAYS * TICKS_PER_DAY);
    f.put(39);
    expect(f.shut(48, 43)).toBe(false);
  });

  it('a boar holds no water', () => {
    const f = pond('boar', 'boar');
    f.put(39);
    expect(f.shut(48, 43)).toBe(false);
  });
});
