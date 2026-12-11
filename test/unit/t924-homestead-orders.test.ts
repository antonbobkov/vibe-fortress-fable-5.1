import { describe, expect, it } from 'vitest';
import { command, UnexpectedRejection } from '../scenarios/script-commands';
import { TestWorld } from '../scenarios/test-world';

describe('T-924 the homestead script\'s orders are checked', () => {
  it('an order for a recipe that does not exist (make_barrel_wood, which went unseen from T-153 to T-915) now fails the script', () => {
    const w = new TestWorld({ seed: 't924', world: 'flat-test', embark: 'none' });
    const carpenter = w.build('carpenter', w.index(30, 30, 32), 'oak');
    w.step(1);
    const bad = { type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId: 'make_barrel_wood', mode: 'once', remaining: 4 } } as const;
    expect(w.game.world.applyCommand(bad).ok).toBe(false);
    expect(() => command(w, bad)).toThrow(UnexpectedRejection);
    expect(command(w, { ...bad, order: { ...bad.order, recipeId: 'make_barrel' } })).toEqual({ ok: true });
  });
});
