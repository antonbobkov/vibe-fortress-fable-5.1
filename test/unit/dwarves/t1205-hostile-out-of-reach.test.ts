/**
 * T-1205: in T-1178's first sweep (run 49163876447, `three-years-p2-3` at shift 0) Ottar Grimmantle stood two
 * days at his post (`dwarf.frozen-2d (duty/On duty)`) with thirst 72 and rest 88, past both hold marks, while
 * a siege's gloam archers stayed in sight and out of his reach. 10 § Behavior selection step 5: a hostile in
 * sight holds a soldier's wants until critical only while the soldier is engaged (it can come at the hostile:
 * walk to it, or strike it from where it stands). One it cannot come at holds them as an order does, to their
 * hold marks and for one watch; the soldier then serves them from targets outside that hostile's reach.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import type { ItemsReader } from '@systems/items';
import { WATCH_HOURS } from '@systems/dwarves/constants';
import { TestWorld } from '../../scenarios/test-world';
import { watchInvariants, type Finding } from '../../scenarios/invariants';

const Z = FLAT_TEST_SURFACE_Z;

/**
 * A soldier stationed at (20, 20) under the given alert, and a gloam archer with a bow and no arrows on an
 * island at (28, 20) cut off by a trench three levels deep: in the soldier's sight, out of its reach.
 * `far` puts a bed, meals and ale at x 6..8, beyond the archer's reach; `near` puts ale at (17, 22), in it.
 */
function underArcher(seed: string, opts: { far: boolean; near: boolean; level?: 'watchful' | 'hearth' }) {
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
  const at = w.index(20, 20, Z);
  let nearAle: EntityId = 0;
  if (opts.far) {
    w.build('bed', w.index(6, 20, Z), 'oak');
    w.zone('stockpile', [w.index(8, 20, Z), w.index(8, 21, Z)]);
    w.spawnItem('easy_meal', 'dimcap', w.index(8, 20, Z), 20);
    w.spawnItem('drink', 'ale', w.index(8, 21, Z), 20);
  }
  if (opts.near) {
    w.zone('stockpile', [w.index(17, 22, Z)]);
    nearAle = w.spawnItem('drink', 'ale', w.index(17, 22, Z), 20);
  }
  w.zone('barracks', [at]);
  const id = w.spawnDwarf({ at });
  const world = w.game.world;
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Guard', leaderId: id }).ok).toBe(true);
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  expect(world.applyCommand({ type: 'SetSquadStation', squadId, tile: at }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetAlert', level: opts.level ?? 'hearth' }).ok).toBe(true);
  w.step(5);
  expect(combat.onDuty(id)).toBe(true);
  expect(w.reachable(at, archerAt), 'the archer is out of the soldier\'s reach').toBe(false);
  return { w, id, at, archer, nearAle };
}

const brain = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Brain)!;
const drank = (w: TestWorld, id: EntityId): boolean => w.events('DrankAlcohol').some((ev) => ev['id'] === id);
const count = (w: TestWorld, item: EntityId): number => w.readers.of<ItemsReader>('13').get(item)?.count ?? 0;

describe('T-1205: a hostile out of reach holds a soldier only as an order does', () => {
  it('a rested soldier of Endurance 90 under an archer in sight and out of reach through a three-day alert is relieved each watch, and is never frozen', () => {
    const { w, id, archer, nearAle } = underArcher('t1205-three-days', { far: true, near: true });
    const e = w.game.world.entities;
    e.add(id, C.Attributes, { ...e.get(id, C.Attributes)!, end: 90 });
    for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
    const findings: Finding[] = [];
    const stop = watchInvariants(w.game, (rows) => findings.push(...rows.filter((f) => f.inv === 'dwarf.frozen-2d')));
    const start = w.tick;
    const left = w.until(() => brain(w, id).behavior !== 'duty', (WATCH_HOURS + 1) * TICKS_PER_HOUR + 10);
    expect(left, 'relieved within its watch and an hour').toBeGreaterThanOrEqual(0);
    expect(w.tick - start, 'not before its watch is out').toBeGreaterThanOrEqual(WATCH_HOURS * TICKS_PER_HOUR - TICKS_PER_HOUR);
    // Back on duty (16 holds it where it sees the archer again, a target it cannot reach: not at its post).
    expect(w.until(() => brain(w, id).behavior === 'duty', 8 * TICKS_PER_HOUR), 'back on duty').toBeGreaterThanOrEqual(0);
    w.step(Math.max(0, start + 3 * TICKS_PER_DAY - w.tick));
    stop();
    expect(w.game.world.fortress.alert).toBe('hearth');
    expect(e.alive(archer), 'the archer is still there').toBe(true);
    expect(findings).toEqual([]);
    expect(drank(w, id), 'it drank on a turn').toBe(true);
    expect(count(w, nearAle), 'never from the ale in the archer\'s reach').toBe(20);
  });

  it('past its hold mark it leaves its post within the hour for ale outside the archer\'s reach, and returns', () => {
    const { w, id, nearAle } = underArcher('t1205-past-mark', { far: true, near: true });
    w.setNeed(id, 'thirst', 72);
    expect(w.until(() => drank(w, id), 2 * TICKS_PER_HOUR + 100), 'a drink within the hour\'s look').toBeGreaterThanOrEqual(0);
    expect(count(w, nearAle)).toBe(20);
    expect(w.until(() => brain(w, id).behavior === 'duty', 4 * TICKS_PER_HOUR), 'back on duty').toBeGreaterThanOrEqual(0);
    expect(brain(w, id).watchLeft, 'a new watch').toBeUndefined();
  });

  it('below its hold mark, within its watch, the archer in sight still holds it', () => {
    const { w, id } = underArcher('t1205-below-mark', { far: true, near: false, level: 'watchful' });
    w.setNeed(id, 'thirst', 60);
    w.step(4 * TICKS_PER_HOUR);
    expect(brain(w, id).behavior).toBe('duty');
    expect(drank(w, id)).toBe(false);
  });

  it('with nothing to drink outside the archer\'s reach it stays at its post', () => {
    const { w, id, nearAle } = underArcher('t1205-only-near', { far: false, near: true });
    w.setNeed(id, 'thirst', 72);
    w.step(3 * TICKS_PER_HOUR);
    expect(brain(w, id).behavior).toBe('duty');
    expect(count(w, nearAle)).toBe(20);
  });

  it('a hostile it can come at still holds a want past its hold mark: an engaged soldier stays', () => {
    const { w, id } = underArcher('t1205-engaged', { far: true, near: false, level: 'watchful' });
    const warrior = w.spawnCreature('gloam_warrior', w.index(20, 30, Z), 'hostile:gloam');
    w.setNeed(id, 'thirst', 72);
    // An alert change makes every dwarf select again.
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(2);
    expect(w.game.world.entities.alive(warrior)).toBe(true);
    expect(brain(w, id).behavior).toBe('duty');
    expect(drank(w, id)).toBe(false);
  });
});
