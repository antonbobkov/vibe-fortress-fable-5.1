/**
 * T-NEW soldier takes unreachable target (found by T-1205's test): 16 § Squads' perception step took the
 * nearest hostile in sight with no test of whether the soldier could come at it, and skipped positioning
 * while one was in perception, so a melee soldier walking to its station stopped where it first saw an
 * archer on an island across a trench, and took it again each `TARGET_LOSE_TICKS` for as long as it lived.
 * Now a soldier takes only a hostile it can come at: walk to it, or strike it from where it stands with a
 * ranged attack whose range takes it in and a clear line of fire. Otherwise positioning holds it at its post.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';
import { equip } from '../../scenarios/wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z;
const ARCHER_X = 28;

/**
 * A soldier spawned at (`fromX`, 20) on a squad stationed at (`postX`, 20) under a hearth alert, and a gloam
 * archer with a bow and no arrows at (28, 20): with `trench`, on an island cut off by a trench three levels
 * deep (in sight, out of a walker's reach). `kit` arms the soldier with a launcher and its ammunition.
 */
function field(seed: string, opts: { trench: boolean; fromX: number; postX: number; kit?: [string, string, string, string] }) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  if (opts.trench) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        for (let dz = 0; dz <= 2; dz += 1) w.carve(w.index(ARCHER_X + dx, 20 + dy, Z - dz), TileKind.Open);
      }
    }
    w.step(1); // the connectivity labels see the trench from the end of the tick
  }
  const archerAt = w.index(ARCHER_X, 20, Z);
  const archer = w.spawnCreature('gloam_archer', archerAt, 'hostile:gloam');
  const bow = w.spawnItem('bow', 'oak', archerAt);
  w.game.world.services.items!.attachToCarrier(bow, archer);
  w.game.world.entities.add(archer, C.Equipment, {
    weapon: bow, shield: 0, quiver: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 },
  });
  const from = w.index(opts.fromX, 20, Z);
  const post = w.index(opts.postX, 20, Z);
  const id = w.spawnDwarf({ at: from, skills: { crossbow: 8, sling: 8 } });
  for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
  if (opts.kit !== undefined) {
    const [weapon, wMat, ammo, aMat] = opts.kit;
    equip(w, id, from, { weapon: [weapon, wMat] });
    const quiver = w.spawnItem(ammo, aMat, from, 40, 1);
    w.items.attachToCarrier(quiver, id);
    w.items.setOwner(quiver, id);
    const e = w.game.world.entities;
    e.add(id, C.Equipment, { ...e.get(id, C.Equipment)!, quiver });
  }
  const world = w.game.world;
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Guard', leaderId: id }).ok).toBe(true);
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  expect(world.applyCommand({ type: 'SetSquadStation', squadId, tile: post }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  w.step(2);
  expect(combat.onDuty(id)).toBe(true);
  expect(w.reachable(post, archerAt), 'the archer is (out of) a walker\'s reach').toBe(!opts.trench);
  return { w, id, archer, post, combat };
}

const tileOf = (w: TestWorld, id: EntityId): number => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return w.index(p.x, p.y, p.z);
};

describe('T-NEW: a soldier takes only a hostile it can come at as its target', () => {
  it('a melee soldier walking to its post past an archer across a trench goes on to its post and holds it, with no target', () => {
    // From (6, 20) the archer comes into perception at x 14, six tiles short of the post.
    const { w, id, archer, post, combat } = field('soldier-target-trench', { trench: true, fromX: 6, postX: 20 });
    expect(w.until(() => tileOf(w, id) === post, 1500), 'reaches its post').toBeGreaterThanOrEqual(0);
    // Hold it past several `TARGET_LOSE_TICKS`, with the archer alive and in sight throughout.
    for (let i = 0; i < 8; i += 1) {
      w.step(100);
      expect(tileOf(w, id), 'holds its post').toBe(post);
      expect(combat.targetOf(id), 'takes no target it cannot come at').toBe(0);
    }
    expect(w.game.world.entities.alive(archer)).toBe(true);
  });

  it('with no trench the same soldier takes the archer as its target and goes for it', () => {
    const { w, id, archer, combat } = field('soldier-target-open', { trench: false, fromX: 6, postX: 20 });
    expect(w.until(() => combat.targetOf(id) === archer, 1500), 'takes the archer').toBeGreaterThanOrEqual(0);
    const p = w.game.world.entities.get(id, C.Position)!;
    expect(p.x, 'where it first sees it, short of its post').toBeLessThan(20);
    expect(w.until(() => {
      const q = w.game.world.entities.get(id, C.Position);
      return q !== undefined && Math.max(Math.abs(q.x - ARCHER_X), Math.abs(q.y - 20)) <= 1;
    }, 600), 'closes on the archer past its post').toBeGreaterThanOrEqual(0);
  });

  it('a marksdwarf at its post takes the archer across the trench, in its crossbow\'s range and line of fire', () => {
    const { w, id, archer, combat } = field('soldier-target-crossbow', { trench: true, fromX: 20, postX: 20, kit: ['crossbow', 'oak', 'bolt', 'iron'] });
    expect(w.until(() => combat.targetOf(id) === archer, 60), 'takes the archer').toBeGreaterThanOrEqual(0);
    expect(w.until(() => w.events('ProjectileFired').some((e) => e['shooterId'] === id && e['targetId'] === archer), 200), 'and shoots it').toBeGreaterThanOrEqual(0);
  });

  it('a slinger at its post ten tiles from the archer across the trench, beyond its sling\'s range of 8, takes no target and holds its post', () => {
    const { w, id, post, combat } = field('soldier-target-sling', { trench: true, fromX: 18, postX: 18, kit: ['sling', 'leather', 'sling_stone', 'granite'] });
    for (let i = 0; i < 6; i += 1) {
      w.step(100);
      expect(combat.targetOf(id)).toBe(0);
      expect(tileOf(w, id)).toBe(post);
    }
  });
});
