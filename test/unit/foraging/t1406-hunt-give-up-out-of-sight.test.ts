/**
 * T-1406: 09 § Hunting gives up a hunt whose quarry has fled out of the hunter's perception for
 * `HUNT_GIVE_UP_TICKS`. The hunt step counted only a quarry with no position, against a literal 300,
 * so a deer far away was chased for as long as a path existed. Now beyond 16's `PERCEPTION_RADIUS`
 * (or out of sight) counts, and seeing it again resets the count.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { HUNT_GIVE_UP_TICKS } from '@systems/foraging/constants';
import { FAILED_WALK_RETRY_TICKS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function huntWorld(seed: string): { w: TestWorld; hunter: EntityId; deer: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const hunter = w.spawnDwarf({ at: w.index(21, 20, Z), skills: { crossbow: 10, hunting: 5 } });
  const items = w.game.registry.table('items');
  const iron = w.game.registry.table('materials').index('iron');
  const crossbow = w.spawnItem(items.index('crossbow'), iron, w.index(21, 20, Z));
  const bolts = w.spawnItem(items.index('bolt'), iron, w.index(21, 20, Z), 20);
  ent.add(hunter, C.Equipment, { weapon: crossbow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: bolts });
  const deer = w.spawnCreature('deer', w.index(35, 20, Z), 'wild');
  return { w, hunter, deer };
}

/**
 * Step once, then put the deer 30 tiles from the hunter (out of perception), or 14 (at the edge of
 * perception, where it is seen).
 */
function stepWithDeer(w: TestWorld, hunter: EntityId, deer: EntityId, near: boolean): void {
  w.step(1);
  const p = w.game.world.entities.get(hunter, C.Position)!;
  const dx = near ? 14 : 30;
  const x = p.x >= 40 ? p.x - dx : p.x + dx;
  w.game.movement.teleport(deer, w.index(x, p.y, Z));
}

describe('T-1406 a hunter gives up a quarry out of sight for HUNT_GIVE_UP_TICKS', () => {
  it('a deer kept 30 tiles away is given up as lost_target after HUNT_GIVE_UP_TICKS, not before', () => {
    const { w, hunter, deer } = huntWorld('t1406-lost');
    for (let t = 0; t < TICKS_PER_DAY && w.events('HuntStarted').length === 0; t += 1) stepWithDeer(w, hunter, deer, true);
    for (let t = 0; t < HUNT_GIVE_UP_TICKS - 10; t += 1) stepWithDeer(w, hunter, deer, false);
    expect(w.events('HuntAbandoned')).toEqual([]);
    for (let t = 0; t < 20; t += 1) stepWithDeer(w, hunter, deer, false);
    expect(w.events('HuntAbandoned')).toEqual([expect.objectContaining({ hunterId: hunter, targetId: deer, reason: 'lost_target' })]);
  });

  it('the next to go for it looks for it anew, and does not give it up at his first step', () => {
    const { w, hunter, deer } = huntWorld('t1406-again');
    for (let t = 0; t < TICKS_PER_DAY && w.events('HuntStarted').length === 0; t += 1) stepWithDeer(w, hunter, deer, true);
    for (let t = 0; t < TICKS_PER_DAY && w.events('HuntAbandoned').length === 0; t += 1) stepWithDeer(w, hunter, deer, false);
    const jobOf = () => w.game.world.entities.get(hunter, C.Worker)?.jobId ?? 0;
    for (let t = 0; t < 2 * FAILED_WALK_RETRY_TICKS && jobOf() === 0; t += 1) stepWithDeer(w, hunter, deer, false);
    expect(jobOf()).not.toBe(0);
    for (let t = 0; t < 100; t += 1) stepWithDeer(w, hunter, deer, false);
    expect(w.events('HuntAbandoned')).toHaveLength(1);
  });

  it('a deer seen again at tick 200 resets the count', () => {
    const { w, hunter, deer } = huntWorld('t1406-reset');
    for (let t = 0; t < TICKS_PER_DAY && w.events('HuntStarted').length === 0; t += 1) stepWithDeer(w, hunter, deer, true);
    for (let t = 0; t < 200; t += 1) stepWithDeer(w, hunter, deer, false);
    stepWithDeer(w, hunter, deer, true);
    for (let t = 0; t < HUNT_GIVE_UP_TICKS - 10; t += 1) stepWithDeer(w, hunter, deer, false);
    expect(w.events('HuntAbandoned')).toEqual([]);
    for (let t = 0; t < 20; t += 1) stepWithDeer(w, hunter, deer, false);
    expect(w.events('HuntAbandoned')).toEqual([expect.objectContaining({ reason: 'lost_target' })]);
  });
});
