/**
 * T-842: cover behind a fortification (16 § Ranged resolution, Cover).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z, HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import { FORTIFICATION_COVER_PERCENT } from '@systems/combat/constants';
import { behindFortification, fireRanged } from '@systems/combat/ranged';

const z = FLAT_TEST_SURFACE_Z;

describe('T-842 cover behind a fortification', () => {
  it('a target beside a fortification on the ray, the shooter not beside it, is behind it', () => {
    const game = new HeadlessGame({ seed: 't842-cover-geom', world: 'flat-test', embark: 'none' });
    const map = game.world.map;
    const at = (x: number, y: number): number => map.index(x, y, z);
    map.kind[at(20, 10)] = TileKind.Fortification;
    // The archer outside shoots in at the marksdwarf behind the slit.
    expect(behindFortification(map, at(12, 10), at(21, 10))).toBe(true);
    // The marksdwarf shoots out: its target stands in the open.
    expect(behindFortification(map, at(21, 10), at(12, 10))).toBe(false);
    // Two creatures at the same slit, one either side, have no cover from each other.
    expect(behindFortification(map, at(19, 10), at(21, 10))).toBe(false);
    // A ray that passes no fortification, and one on another level, give none.
    expect(behindFortification(map, at(12, 14), at(21, 14))).toBe(false);
    expect(behindFortification(map, map.index(12, 10, z + 1), at(21, 10))).toBe(false);
  });

  it(`a shot in through the slit hits at ${FORTIFICATION_COVER_PERCENT}% of its chance`, () => {
    const hitRate = (fort: boolean): number => {
      const game = new HeadlessGame({ seed: `t842-cover-${fort}`, world: 'flat-test', embark: 'none' });
      const registry = game.registry;
      const map = game.world.map;
      if (fort) map.kind[map.index(19, 10, z)] = TileKind.Fortification;
      const shooterTile = map.index(14, 10, z);
      const shooter = game.world.services.spawn.creature(registry.table('creatures').index('dwarf'), shooterTile, 'fortress');
      const target = game.world.services.spawn.creature(registry.table('creatures').index('gloam_warrior'), map.index(20, 10, z), 'hostile:gloam');
      const n = registry.table('skills').size + 1;
      const level = new Uint8Array(n);
      level[registry.table('skills').index('crossbow')] = 20;
      game.world.entities.add(shooter, C.Skills, { level, xp: new Uint16Array(n), lastRaised: 0 });
      const iron = registry.table('materials').index('iron');
      const crossbow = game.world.services.spawn.item(registry.table('items').index('crossbow'), iron, shooterTile);
      game.world.entities.add(shooter, C.Equipment, {
        weapon: crossbow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
        clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0,
      });
      const ctx = { world: game.world, registry, rng: game.world.rngFor('16'), tick: 1, emit: (_e: GameEvent) => undefined, readers: game.world.readers, register: {} as never };
      let hits = 0;
      const shots = 400;
      for (let k = 0; k < shots; k++) {
        const bolts = game.world.services.spawn.item(registry.table('items').index('bolt'), iron, shooterTile, 1);
        game.world.entities.add(shooter, C.Equipment, { ...game.world.entities.get(shooter, C.Equipment)!, quiver: bolts });
        expect(fireRanged(ctx as never, shooter, target, new Map())).toBe(true);
        for (const p of game.world.entities.with(C.Projectile)) {
          hits += game.world.entities.get(p, C.Projectile)!.hitRoll;
          game.world.entities.destroy(p);
        }
      }
      return hits / shots;
    };
    const open = hitRate(false);
    const covered = hitRate(true);
    expect(open).toBeGreaterThan(0.75);
    expect(covered).toBeGreaterThan(open * FORTIFICATION_COVER_PERCENT / 100 - 0.08);
    expect(covered).toBeLessThan(open * FORTIFICATION_COVER_PERCENT / 100 + 0.08);
  });
});
