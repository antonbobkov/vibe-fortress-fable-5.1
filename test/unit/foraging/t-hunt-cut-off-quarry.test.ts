/**
 * 09 § Hunting: a quarry that stands where nobody can walk to. The hunter goes to the nearest tile beside it that he can come
 * to, shoots if he has a line there, and gives the hunt up for a day if not. (He asked for a path to its own tile over and
 * over, each asking set his patience back to nought, and he stood where he was for as long as the quarry did: two days and
 * more in the play-tests' halls.)
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { HUNT_GIVE_UP_TICKS } from '@systems/foraging/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

/** A deer in a cell of four walls: the tiles off its corners are open, and no walker cuts a corner. */
function cell(seed: string): { w: TestWorld; hunter: EntityId; deer: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const hunter = w.spawnDwarf({ at: w.index(30, 20, Z), skills: { crossbow: 10, hunting: 5 } });
  const items = w.game.registry.table('items');
  const iron = w.game.registry.table('materials').index('iron');
  const crossbow = w.spawnItem(items.index('crossbow'), iron, w.index(30, 20, Z));
  const bolts = w.spawnItem(items.index('bolt'), iron, w.index(30, 20, Z), 20);
  ent.add(hunter, C.Equipment, { weapon: crossbow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: bolts });
  for (const [x, y] of [[49, 20], [51, 20], [50, 19], [50, 21]] as const) w.carve(w.index(x, y, Z), TileKind.Wall, w.game.registry.table('materials').index('granite'));
  const deer = w.spawnCreature('deer', w.index(50, 20, Z), 'wild');
  return { w, hunter, deer };
}

describe('a quarry nobody can walk to', () => {
  it('is gone to as near as can be, and given up for a day when there is no shot at it', () => {
    const { w, hunter } = cell('hunt-cell-wall');
    for (let t = 0; t < TICKS_PER_DAY && w.events('HuntStarted').length === 0; t += 1) w.step(1);
    expect(w.events('HuntStarted')).toHaveLength(1);
    let near = 99;
    for (let t = 0; t < 500 + HUNT_GIVE_UP_TICKS && w.events('HuntAbandoned').length === 0; t += 1) {
      w.step(1);
      const p = w.game.world.entities.get(hunter, C.Position)!;
      near = Math.min(near, Math.max(Math.abs(p.x - 50), Math.abs(p.y - 20)));
    }
    expect(near).toBe(1);
    expect(w.events('HuntAbandoned')).toEqual([expect.objectContaining({ hunterId: hunter, reason: 'unreachable' })]);
    w.step(TICKS_PER_DAY - 100);
    expect(w.events('HuntAbandoned')).toHaveLength(1);
    expect(w.game.world.entities.get(hunter, C.Worker)?.jobId ?? 0).toBe(0);
  });
});
