/**
 * T-1152: a sleeping wild animal or cavern monster is asleep for 16's to-hit (16 § Melee
 * resolution: +40 against a defender unconscious or asleep, who neither parries nor blocks). The
 * rule read only a dwarf's sleep, so a hunter's or a soldier's first blow at a wolf in its `sleep`
 * state (08 § Wild behavior) or a monster lying `asleep` (18 § Cavern monsters) was struck as at
 * one awake.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { isAsleep, resolveMelee } from '@systems/combat/melee';
import { TestWorld } from '../../scenarios/test-world';

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/**
 * Hits of `n` blows struck at `defender` by a dwarf with no weapon, gaining no experience.
 */
function hitsOn(w: TestWorld, defender: EntityId, n: number): number {
  const game = w.game;
  const attacker = w.spawnDwarf({ at: w.index(5, 5, Z) });
  const cooldown = new Map<EntityId, number>();
  const rng = game.world.rngFor('16');
  let hits = 0;
  for (let i = 0; i < n; i += 1) {
    const res = resolveMelee({ world: game.world, registry: game.registry, rng, tick: i, emit: () => {} } as never,
      attacker, defender, cooldown, { skipXp: true, overrideDamage: 0 });
    if (res.outcome === 'hit') hits += 1;
  }
  game.world.entities.destroy(attacker);
  return hits;
}

describe('T-1152 a sleeping animal or cavern monster is struck as asleep', () => {
  it('a wolf in its sleep state is asleep, and is hit more often than the same wolf awake', () => {
    const asleep = world('t1152-wolf');
    const awake = world('t1152-wolf');
    const wolves = [asleep, awake].map((w) => w.spawnCreature('wolf', w.index(32, 32, Z), 'wild'));
    const e = asleep.game.world.entities;
    e.add(wolves[0]!, C.Wild, { ...e.get(wolves[0]!, C.Wild)!, state: 'sleep', stateUntil: asleep.tick + 600 });
    expect(isAsleep(e, asleep.game.world.map, wolves[0]!)).toBe(true);
    expect(isAsleep(awake.game.world.entities, awake.game.world.map, wolves[1]!)).toBe(false);
    const hitsAsleep = hitsOn(asleep, wolves[0]!, 200);
    const hitsAwake = hitsOn(awake, wolves[1]!, 200);
    // +40 to hit, clamped at 95: well over the awake wolf's share.
    expect(hitsAsleep).toBeGreaterThan(hitsAwake + 40);
  });

  it('a cavern monster lying asleep is asleep; awake (wander) it is not', () => {
    const w = world('t1152-monster');
    const monster = w.spawnCreature('giant_cave_spider', w.index(32, 32, Z), 'hostile');
    const e = w.game.world.entities;
    const hostile = { partyId: 0, role: 'monster', behaviorState: 'asleep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 };
    e.add(monster, C.Hostile, hostile);
    expect(isAsleep(e, w.game.world.map, monster)).toBe(true);
    const hitsAsleep = hitsOn(w, monster, 200);
    e.add(monster, C.Hostile, { ...hostile, behaviorState: 'wander' });
    expect(isAsleep(e, w.game.world.map, monster)).toBe(false);
    const hitsAwake = hitsOn(w, monster, 200);
    expect(hitsAsleep).toBeGreaterThan(hitsAwake + 40);
  });
});
