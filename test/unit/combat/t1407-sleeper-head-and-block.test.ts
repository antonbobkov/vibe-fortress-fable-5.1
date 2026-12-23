/**
 * T-1407: 16 § Melee resolution doubles the head weight for unconscious targets only; a sleeper is
 * hit at +40 and does not defend, but is struck where an awake creature is. The melee pick doubled
 * the head for a sleeper too, and a sleeping shield-bearer blocked missiles as if awake.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { resolveMelee } from '@systems/combat/melee';
import { resolveProjectileHit } from '@systems/combat/ranged';
import { TestWorld } from '../../scenarios/test-world';

type State = 'awake' | 'asleep' | 'unconscious';

function wolfIn(seed: string, state: State): { w: TestWorld; wolf: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const wolf = w.spawnCreature('wolf', w.index(32, 32, Z), 'wild');
  const e = w.game.world.entities;
  if (state === 'asleep') e.add(wolf, C.Wild, { ...e.get(wolf, C.Wild)!, state: 'sleep', stateUntil: w.tick + 100_000 });
  if (state === 'unconscious') e.add(wolf, C.Body, { ...e.get(wolf, C.Body)!, conscious: false });
  return { w, wolf };
}

/** The share in 1000 of hits that land on the head, of `n` blows at the wolf. */
function headShare(state: State, n: number): number {
  const { w, wolf } = wolfIn(`t1407-head-${state}`, state);
  const game = w.game;
  const attacker = w.spawnDwarf({ at: w.index(31, 32, Z) });
  const rng = game.world.rngFor('16');
  let hits = 0;
  let head = 0;
  for (let i = 0; i < n; i += 1) {
    const res = resolveMelee({ world: game.world, registry: game.registry, rng, tick: i, emit: () => {} } as never,
      attacker, wolf, new Map(), { skipXp: true, overrideDamage: 0 });
    if (res.outcome !== 'hit') continue;
    hits += 1;
    if (res.part === 'head') head += 1;
  }
  return Math.round((head * 1000) / hits);
}

describe('T-1407 a sleeper is struck where an awake creature is, and does not block a missile', () => {
  it('head share of 2,000 blows: a sleeper about as an awake wolf, the unconscious about doubled', () => {
    const awake = headShare('awake', 2000);
    const asleep = headShare('asleep', 2000);
    const uncon = headShare('unconscious', 2000);
    expect(Math.abs(asleep - awake)).toBeLessThan(awake * 0.35);
    expect(uncon).toBeGreaterThan(awake * 1.5);
  });

  it('a sleeping shield-bearer shot 200 times blocks none; awake it blocks some', () => {
    const blocks = (state: State): number => {
      const { w, wolf } = wolfIn(`t1407-block-${state}`, state);
      const game = w.game;
      const e = game.world.entities;
      const items = game.registry.table('items');
      const iron = game.registry.table('materials').index('iron');
      const shield = w.spawnItem(items.index('shield'), iron, w.index(32, 32, Z));
      e.add(wolf, C.Equipment, { weapon: 0, shield, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
        clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
      const shooter = w.spawnDwarf({ at: w.index(20, 32, Z) });
      const rng = game.world.rngFor('16');
      let n = 0;
      for (let i = 0; i < 200; i += 1) {
        const out = { part: null };
        const ctx = { world: game.world, registry: game.registry, rng, tick: i,
          emit: (ev: { type: string; outcome?: string }) => { if (ev.type === 'AttackResolved' && ev.outcome === 'blocked') n += 1; } };
        resolveProjectileHit(ctx as never, e, game.registry, rng, shooter, wolf, 0, 'pierce', null as never, { skipXp: true, out });
      }
      return n;
    };
    expect(blocks('asleep')).toBe(0);
    expect(blocks('awake')).toBeGreaterThan(5);
  });
});
