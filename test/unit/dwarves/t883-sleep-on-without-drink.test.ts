/**
 * T-883: a sleeper whose hunger or thirst is the critical need furthest over its mark wakes at the hour
 * to eat or drink (10 § Sleeping), but only when it can reach something to eat or drink. A fortress
 * sheltering under the hearth alert with its drink outside the locked gate woke every hour for a drink
 * it could not have; awake, its rest was below the critical mark and the shelter offered no bed, so it
 * stayed up until rest was critical again. Its rest went round between 77 and 95 for days, and when the
 * gate opened the dwarves went out to the brook and fell asleep where they drank, on the open ground,
 * where the next alert's lock found them.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { contentRegistry } from '@content/loader';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z } from '../../scenarios/three_years_fortress';

const sx = 46;
const sy = 46;

/** A hearth hall dug at the three-year fortress's hall level, with no way out and no drink, and a dwarf in it. */
function hall(seed: string): { w: TestWorld; id: EntityId } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.digRoom(sx, sy, HALL_Z, 8, 6);
  for (let y = sy - 2; y <= sy + 8; y += 1) for (let x = sx - 2; x <= sx + 10; x += 1) w.discover(w.index(x, y, HALL_Z));
  w.build('hearth', w.index(sx + 4, sy + 2, HALL_Z));
  const tiles: number[] = [];
  for (let y = sy; y < sy + 6; y += 1) for (let x = sx; x < sx + 8; x += 1) tiles.push(w.index(x, y, HALL_Z));
  w.zone('hearth_hall', tiles);
  const id = w.spawnDwarf({ at: w.index(sx + 1, sy + 1, HALL_Z) });
  w.setNeed(id, 'hunger', 0);
  w.setNeed(id, 'thirst', 100);
  w.setNeed(id, 'rest', 95);
  return { w, id };
}

const asleep = (w: TestWorld, id: EntityId): boolean => {
  const b = w.game.world.entities.get(id, C.Brain);
  return b?.behavior === 'need' && b.activity === 'sleep';
};
const need = (w: TestWorld, id: EntityId, n: 'rest' | 'thirst'): number => w.game.world.entities.get(id, C.Needs)![n];

describe('T-883 a sleeper with nothing to eat or drink sleeps on', () => {
  it('sheltering under the hearth alert with no drink to be had, it sleeps its rest off instead of waking each hour', () => {
    const { w, id } = hall('t883-no-drink');
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    expect(w.until(() => asleep(w, id), 200)).toBeGreaterThanOrEqual(0);
    let least = need(w, id, 'rest');
    for (let t = 0; t < 600; t += 10) {
      w.step(10);
      least = Math.min(least, need(w, id, 'rest'));
    }
    expect(need(w, id, 'thirst'), 'still nothing to drink').toBe(100);
    expect(least, 'slept until rested').toBeLessThan(20);
  });

  it('with ale in the hall it still wakes at the hour and drinks, its rest kept', () => {
    const { w, id } = hall('t883-ale');
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    expect(w.until(() => asleep(w, id), 200)).toBeGreaterThanOrEqual(0);
    w.spawnItem('drink', 'ale', w.index(sx + 6, sy + 4, HALL_Z), 3);
    expect(w.until(() => need(w, id, 'thirst') < 50, 200), 'drank within the hour and its errand').toBeGreaterThanOrEqual(0);
    expect(need(w, id, 'rest'), 'woke with its rest kept, not rested').toBeGreaterThan(60);
  });
});
