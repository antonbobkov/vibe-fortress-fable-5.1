/**
 * T-1140: a dwarf walking to bed is awake (10 § Sleeping). 10 gives a dwarf the `sleep` activity
 * when it sets out for its bed, and 16's to-hit read that activity alone, so a dwarf crossing the
 * fortress to bed was struck at +40 as if asleep in it, and could neither parry nor block. Asleep
 * is lying where it sleeps: the sleep errand, on its target tile, with no path (core's
 * `liesAsleep`), the one rule for 16's to-hit, 22's crowd, 23's picture and the panels' words.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { liesAsleep, liesDown } from '@core/movement';
import type { EntityId, TileIndex } from '@core/types';
import { isAsleep, resolveMelee } from '@systems/combat/melee';
import type { PanelContext } from '@ui/panels/context';
import { activityLabel } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const NOON = 12 * TICKS_PER_HOUR;

/** A tired dwarf ten tiles from a free bed, ticked until it sets out for it. */
function bedtime(seed: string): { w: TestWorld; dwarf: EntityId; bed: TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick: NOON });
  const bed = w.index(30, 20, Z);
  w.build('bed', bed, 'oak');
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Knud Ironhand' });
  w.setNeed(dwarf, 'rest', 95);
  for (let t = 0; t < 400 && w.game.world.entities.get(dwarf, C.Brain)?.activity !== 'sleep'; t += 1) w.step(1);
  expect(w.game.world.entities.get(dwarf, C.Brain)?.activity).toBe('sleep');
  return { w, dwarf, bed };
}

function tileOf(w: TestWorld, id: EntityId): TileIndex {
  const p = w.game.world.entities.get(id, C.Position);
  if (p === undefined) throw new Error('no position');
  return w.index(p.x, p.y, p.z);
}

function label(w: TestWorld, id: EntityId): string {
  return activityLabel({ readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext, id);
}

/** Hits of `n` blows struck at `defender`, by a dwarf with no weapon, gaining no experience. */
function hitsOn(w: TestWorld, defender: EntityId, n: number): number {
  const game = w.game;
  const attacker = game.world.services.spawn.creature(game.registry.table('creatures').index('dwarf'), w.index(5, 5, Z), 'fortress');
  const cooldown = new Map<EntityId, number>();
  let hits = 0;
  for (let i = 0; i < n; i += 1) {
    const res = resolveMelee({ world: game.world, registry: game.registry, rng: game.world.rngFor('16'), tick: i, emit: () => {} } as never,
      attacker, defender, cooldown, { skipXp: true, overrideDamage: 0 });
    if (res.outcome === 'hit') hits += 1;
  }
  game.world.entities.destroy(attacker);
  return hits;
}

describe('T-1140 a dwarf walking to bed is awake', () => {
  it('is awake on every tick of the walk, and asleep once it lies on its bed', () => {
    const { w, dwarf, bed } = bedtime('t1140-walk');
    const entities = w.game.world.entities;
    const map = w.game.world.map;
    let walked = 0;
    for (let t = 0; t < 600 && tileOf(w, dwarf) !== bed; t += 1) {
      expect(liesAsleep(entities, map, dwarf), `tick ${t}`).toBe(false);
      expect(isAsleep(entities, map, dwarf), `tick ${t}`).toBe(false);
      // It stands in the crowd of the tiles it crosses (22 § Crowding).
      expect(liesDown(entities, map, dwarf), `tick ${t}`).toBe(false);
      expect(label(w, dwarf)).toBe('Going to bed');
      walked += 1;
      w.step(1);
    }
    expect(walked).toBeGreaterThan(5);
    w.step(2);
    expect(tileOf(w, dwarf)).toBe(bed);
    expect(liesAsleep(entities, map, dwarf)).toBe(true);
    expect(isAsleep(entities, map, dwarf)).toBe(true);
    expect(liesDown(entities, map, dwarf)).toBe(true);
    expect(label(w, dwarf)).toBe('Sleeping');
  });

  it('is struck as awake on its way to bed, and at +40 asleep in it (16 § Melee resolution)', () => {
    const { w, dwarf, bed } = bedtime('t1140-melee');
    w.step(3);
    expect(tileOf(w, dwarf)).not.toBe(bed);
    expect(liesAsleep(w.game.world.entities, w.game.world.map, dwarf)).toBe(false);
    const walking = hitsOn(w, dwarf, 1000);
    w.until((x) => tileOf(x, dwarf) === bed, 600);
    w.step(2);
    expect(liesAsleep(w.game.world.entities, w.game.world.map, dwarf)).toBe(true);
    const sleeping = hitsOn(w, dwarf, 1000);
    // Asleep: +40 to hit, and it neither parries nor blocks (it holds nothing to, either way).
    expect(sleeping - walking).toBeGreaterThan(300);
    expect(walking).toBeLessThan(700);
  });
});
