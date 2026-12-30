import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

/** Holds every need of the dwarf at zero but its social one, at `social`. */
function lonely(w: TestWorld, id: EntityId, social: number): void {
  for (const name of ['hunger', 'thirst', 'rest', 'comfort', 'purpose', 'joy'] as const) w.setNeed(id, name, 0);
  w.setNeed(id, 'social', social);
}

/** Two dwarves in a meeting place for 700 ticks, the second awake or out cold: how often they talked. */
function talks(seed: string, awake: boolean): number {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.zone('meeting_area', [w.index(10, 10, Z), w.index(11, 10, Z)]);
  const id = w.spawnDwarf({ at: w.index(10, 10, Z) });
  const other = w.spawnDwarf({ at: w.index(11, 10, Z) });
  for (let tick = 0; tick < 700; tick += 1) {
    lonely(w, id, 100);
    lonely(w, other, 0);
    const body = w.game.world.entities.get(other, C.Body);
    if (body !== undefined && !awake) { body.conscious = false; body.pain = 95; }
    w.step(1);
  }
  return w.events('Talked').length;
}

describe('a talk needs two who are awake', () => {
  it('a social errand talks with a dwarf who is awake, and never with one who lies unconscious', () => {
    expect(talks('hunt-last-talk', true)).toBeGreaterThan(0);
    expect(talks('hunt-last-talk', false)).toBe(0);
  });
});
