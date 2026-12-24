/**
 * T-1224: on `three-years-p2-4` (master 2f158d4c, shift 0) two marksdwarves held the gallery beside the gate
 * through a four-day raid alert. From tick 276600 to 278250 both had shot their last bolt and still held
 * the ram's trollkin as their target: 16 lets a soldier hold a target with a launcher in hand, with or
 * without ammunition. 10 § Behavior selection step 5 counted that as a fight, so it held their wants until
 * they were critical and never relieved them at the end of a watch. A soldier comes at a hostile from range
 * only with a shot to hand: out of bolts, with the hostile across a gap, it is in no fight, and the hostile
 * in sight holds its wants only as one out of reach does, to their hold marks.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';
import { equip } from '../../scenarios/wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z;

/**
 * A marksdwarf with an iron crossbow stationed at (20, 20) under the hearth alert, a goblin archer on an
 * island at (28, 20) cut off by a trench three levels deep (in the crossbow's range and line of fire, out
 * of a walker's reach), and ale on a stockpile at (8, 21), beyond the archer's reach. `bolts` puts that
 * many bolts in its quiver; 0 leaves it empty.
 */
function marksdwarf(seed: string, bolts: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      for (let dz = 0; dz <= 2; dz += 1) w.carve(w.index(28 + dx, 20 + dy, Z - dz), TileKind.Open);
    }
  }
  const archerAt = w.index(28, 20, Z);
  const archer = w.spawnCreature('gloam_archer', archerAt, 'hostile:gloam');
  const bow = w.spawnItem('bow', 'oak', archerAt);
  w.game.world.services.items!.attachToCarrier(bow, archer);
  w.game.world.entities.add(archer, C.Equipment, {
    weapon: bow, shield: 0, quiver: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 },
  });
  w.zone('stockpile', [w.index(8, 21, Z)]);
  w.spawnItem('drink', 'ale', w.index(8, 21, Z), 20);
  const at = w.index(20, 20, Z);
  const id = w.spawnDwarf({ at, skills: { crossbow: 10 } });
  for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
  equip(w, id, at, { weapon: ['crossbow', 'iron'] });
  if (bolts > 0) {
    const quiver = w.spawnItem('bolt', 'iron', at, bolts, 1);
    w.items.attachToCarrier(quiver, id);
    w.items.setOwner(quiver, id);
    const e = w.game.world.entities;
    e.add(id, C.Equipment, { ...e.get(id, C.Equipment)!, quiver });
  }
  const world = w.game.world;
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Bolts', leaderId: id }).ok).toBe(true);
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  expect(world.applyCommand({ type: 'SetSquadStation', squadId, tile: at }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  w.step(5);
  expect(combat.onDuty(id)).toBe(true);
  expect(w.reachable(at, archerAt), 'the archer is out of a walker\'s reach').toBe(false);
  expect(w.readers.pathing.lineOfFire(at, archerAt), 'and in the crossbow\'s line of fire').toBe(true);
  return { w, id, archer, combat };
}

const drank = (w: TestWorld, id: EntityId): boolean => w.events('DrankAlcohol').some((ev) => ev['id'] === id);

describe('T-1224: a marksdwarf out of bolts is in no fight', () => {
  it('with an empty quiver, the archer it holds as its target does not keep it from ale past its hold mark', () => {
    const { w, id, archer, combat } = marksdwarf('t1224-empty', 0);
    w.setNeed(id, 'thirst', 72);
    expect(w.until(() => drank(w, id), 2 * TICKS_PER_HOUR + 100), 'a drink within the hour\'s look').toBeGreaterThanOrEqual(0);
    expect(w.game.world.entities.alive(archer)).toBe(true);
    expect(combat.onDuty(id)).toBe(true);
  });

  it('with bolts in its quiver, the archer in its shot holds it at its post past its hold mark while the archer lives', () => {
    const { w, id, archer } = marksdwarf('t1224-bolts', 40);
    w.setNeed(id, 'thirst', 72);
    const e = w.game.world.entities;
    let held = 0;
    while (e.alive(archer) && held < 2 * TICKS_PER_HOUR) {
      expect(e.get(id, C.Brain)!.behavior, 'engaged: it stays and shoots').toBe('duty');
      w.step(1);
      held += 1;
    }
    expect(held, 'a fight of some ticks').toBeGreaterThan(20);
    expect(drank(w, id)).toBe(false);
  });
});
