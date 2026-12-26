/**
 * 16 § Squads, closing up: a squad on hold meets whoever comes up to one of its posts together, goes no farther than
 * that, and is back at its posts afterwards; and none of it stands and is struck while it holds a foe out of reach.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { STRIKERS_PER_TILE } from '@systems/combat/constants';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z;

/** Six on hold about (47, 37): posts x 46 to 48, y 36 and 37. */
function onHold(seed: string, weapon: [string, string] = ['axe', 'iron']) {
  const w = new TestWorld({ seed: `close-up-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dwarves = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: w.index(46 + (k % 3), 36 + Math.floor(k / 3), Z), skills: { axe: 10, dodge: 10 } }));
  for (const id of dwarves) equip(w, id, w.movement.tileOf(id), { weapon, body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
  const squadId = makeSquad(w, 'Guard', dwarves, weapon[0] === 'crossbow', w.index(47, 37, Z));
  w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  w.step(60);
  const combat = w.readers.of<CombatReader>('16');
  const foe = (x: number, y: number): EntityId => w.spawnCreature('gloam_warrior', w.index(x, y, Z), 'hostile:gloam');
  /** Steps with each foe set back on its tile and made whole, so that it stands where the test wants it. */
  const stepWith = (n: number, at: readonly (readonly [EntityId, TileIndex])[]): void => {
    const whole = at.map(([id]) => structuredClone(w.game.world.entities.get(id, C.Body)!));
    for (let k = 0; k < n; k += 1) {
      at.forEach(([id, tile], i) => {
        w.game.world.entities.add(id, C.Body, structuredClone(whole[i]!));
        w.movement.teleport(id, tile);
      });
      w.step(1);
    }
  };
  const beside = (id: EntityId, tile: TileIndex): boolean => {
    const at = w.movement.tileOf(id);
    return Math.max(Math.abs(w.map.xOf(at) - w.map.xOf(tile)), Math.abs(w.map.yOf(at) - w.map.yOf(tile))) <= 1;
  };
  const atPosts = (): boolean => dwarves.every((id) => w.movement.tileOf(id) === combat.postOf(id));
  return { w, dwarves, combat, foe, stepWith, beside, atPosts };
}

describe('a squad on hold closes up', () => {
  it('on a foe who comes up to a post, and goes back to its posts when he is gone', () => {
    const s = onHold('corner');
    expect(s.atPosts()).toBe(true);
    const tile = s.w.index(45, 35, Z);
    const foe = s.foe(45, 35);
    s.stepWith(25, [[foe, tile]]);
    // One post is beside him: four strike from it, and the others keep theirs.
    const post = s.w.index(46, 36, Z);
    expect(s.dwarves.filter((id) => s.w.movement.tileOf(id) === post).length).toBe(STRIKERS_PER_TILE);
    expect(s.dwarves.filter((id) => !s.beside(id, tile)).every((id) => s.w.movement.tileOf(id) === s.combat.postOf(id))).toBe(true);
    expect(s.dwarves.every((id) => s.combat.targetOf(id) === foe)).toBe(true);
    s.w.game.world.entities.destroy(foe);
    s.w.until(() => s.atPosts(), 60);
  }, 60_000);

  it('and leaves its posts for nobody who keeps two tiles off', () => {
    const s = onHold('two-off');
    const foe = s.foe(44, 35);
    s.stepWith(60, [[foe, s.w.index(44, 35, Z)]]);
    expect(s.dwarves.some((id) => s.combat.targetOf(id) === foe)).toBe(true);
    expect(s.atPosts()).toBe(true);
  }, 60_000);

  it('strikes the foe at arm\'s length, not the far one it held first', () => {
    const s = onHold('far-one');
    const far = s.foe(47, 27);
    const at = s.w.index(47, 27, Z);
    s.stepWith(5, [[far, at]]);
    expect(s.dwarves.every((id) => s.combat.targetOf(id) === far)).toBe(true);
    const near = s.foe(47, 35);
    s.w.until(() => !s.w.game.world.entities.alive(near), 100);
    expect(s.w.events('AttackResolved').some((e) => e['defenderId'] === near && s.dwarves.includes(e['attackerId'] as EntityId))).toBe(true);
  }, 60_000);

  it('but its shooters shoot from where they stand', () => {
    const s = onHold('shooters', ['crossbow', 'oak']);
    const foe = s.foe(45, 35);
    const posts = s.dwarves.map((id) => s.combat.postOf(id));
    s.stepWith(15, [[foe, s.w.index(45, 35, Z)]]);
    expect(s.dwarves.map((id) => s.w.movement.tileOf(id))).toEqual(posts);
  }, 60_000);
});
