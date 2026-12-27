/** 17 § Infection: how many live. Cleaned within the day nine in ten do, and nobody dies on the midnight it begins. */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { HealthSystem } from '@systems/health';
import { INFECTION_CURE_DAYS, INFECTION_DEATH_PERMILLE } from '@systems/health/constants';
import { TestWorld } from '../../scenarios/test-world';

function scratched(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const id = w.spawnDwarf({ at: w.index(10, 10, Z) });
  w.setLabor(id, 'medicine', false);
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 15 });
  w.step(1);
  const cut = w.game.world.entities.get(id, C.Body)!.parts.flatMap((p) => p.wounds)[0]!;
  Object.assign(cut, { bleed: 0, bandaged: false });
  const health = w.game.world.scheduler.byId('17') as HealthSystem;
  const fed = (): void => { for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(id, need, 0); };
  return { w, id, cut, health, fed };
}

describe('17 § Infection, how many live', () => {
  it('spares it on the midnight it begins, and not on the next', () => {
    const { w, id, cut, health, fed } = scratched('infection-first-night');
    // Every roll is the worst there is.
    const roll = vi.spyOn(health.rng, 'int').mockReturnValue(0);
    try {
      w.until(() => cut.infected, 3 * TICKS_PER_DAY);
      expect(w.game.world.entities.alive(id)).toBe(true);
      fed();
      w.until(() => !w.game.world.entities.alive(id), TICKS_PER_DAY + 1);
    } finally { roll.mockRestore(); }
    expect(w.events('CreatureDied')).toMatchObject([{ id, cause: 'infection' }]);
  });

  it('cleaned within the day, nine in ten live: a roll for each midnight of the cure', () => {
    expect(1 - (1 - INFECTION_DEATH_PERMILLE / 1000) ** INFECTION_CURE_DAYS).toBeLessThanOrEqual(0.1);
  });
});
