import { describe, expect, it } from 'vitest';
import type { EntityId } from '@core/types';
import { LEISURE_RETRY_TICKS, SOCIAL_WAIT_TICKS } from '@systems/dwarves/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

/** Holds every need of the dwarf at zero but its social one, at `social`. */
function lonely(w: TestWorld, id: EntityId, social: number): void {
  for (const name of ['hunger', 'thirst', 'rest', 'comfort', 'purpose', 'joy'] as const) w.setNeed(id, name, 0);
  w.setNeed(id, 'social', social);
}

/** A meeting place of two corners: its west one at (10, 10), its east one at (30, 10). */
function corners(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.zone('meeting_area', [w.index(10, 10, Z), w.index(11, 10, Z), w.index(30, 10, Z), w.index(31, 10, Z)]);
  return w;
}

describe('T-1558 a talk errand ends', () => {
  it('after one vain wait the dwarf starts no other social errand for LEISURE_RETRY_TICKS', () => {
    const w = corners('t1558-vain-wait');
    const id = w.spawnDwarf({ at: w.index(10, 10, Z) });
    const far = w.spawnDwarf({ at: w.index(60, 60, Z) });
    let waited = 0;
    for (let tick = 0; tick < SOCIAL_WAIT_TICKS + LEISURE_RETRY_TICKS - 10; tick += 10) {
      lonely(w, id, 100);
      lonely(w, far, 0);
      w.step(10);
      if (w.dwarves.activities.plans.get(id)?.need === 'social') waited += 10;
    }
    expect(waited).toBeGreaterThan(0);
    expect(waited).toBeLessThanOrEqual(SOCIAL_WAIT_TICKS + 10);
  });

  it('goes to the social place where somebody stands, past a nearer empty one', () => {
    const w = corners('t1558-company');
    const id = w.spawnDwarf({ at: w.index(12, 10, Z) });
    const other = w.spawnDwarf({ at: w.index(32, 11, Z) });
    for (let tick = 0; tick < 60 && w.dwarves.activities.plans.get(id)?.need !== 'social'; tick += 1) {
      lonely(w, id, 60);
      lonely(w, other, 0);
      w.step(1);
    }
    expect(w.dwarves.activities.plans.get(id)).toMatchObject({ need: 'social', target: w.index(30, 10, Z) });
  });
});
