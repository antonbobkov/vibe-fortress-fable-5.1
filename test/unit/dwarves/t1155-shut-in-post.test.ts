/**
 * T-1155: in `three-years-p2-1` at shift 50 (master `3f31337a`, traced in measure runs 49037764809 and
 * 49075604219) Lida Hearthgate was stationed on the gatehouse stair under a hearth alert, and the alert locked
 * the gate's doors above and below her: she stood at a critical thirst for twenty hours with 950 drinks in
 * the fortress and none she could reach. The drink search missed nothing (10 § Eating and drinking): a locked
 * door blocks everyone (19 § Hearth alert retreat), so a soldier shut in at its post goes without, and past
 * its hold mark it looks again each hour, so it drinks as soon as a door opens (10 § Behavior selection step 5).
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { contentRegistry } from '@content/loader';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z } from '../../scenarios/three_years_fortress';

const sx = 46;
const sy = 46;

/**
 * A corridor with a gatehouse tile between two locked doors, a soldier stationed in it under the hearth
 * alert, and ale and a meal at the corridor's far end.
 */
function gatehouse(seed: string): { w: TestWorld; id: EntityId; inner: EntityId } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.digRoom(sx, sy, HALL_Z, 12, 1);
  for (let y = sy - 1; y <= sy + 1; y += 1) for (let x = sx - 1; x <= sx + 12; x += 1) w.discover(w.index(x, y, HALL_Z));
  const outer = w.build('door', w.index(sx + 2, sy, HALL_Z), 'granite');
  const inner = w.build('door', w.index(sx + 4, sy, HALL_Z), 'granite');
  w.spawnItem('drink', 'ale', w.index(sx + 10, sy, HALL_Z), 20);
  const post = w.index(sx + 3, sy, HALL_Z);
  const id = w.spawnDwarf({ at: post });
  for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
  const world = w.game.world;
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Gate', leaderId: id }).ok).toBe(true);
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  expect(world.applyCommand({ type: 'SetSquadStation', squadId, tile: post }).ok).toBe(true);
  for (const door of [outer, inner]) expect(world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  w.step(20);
  expect(combat.onDuty(id)).toBe(true);
  return { w, id, inner };
}

const brain = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Brain)!;
const drank = (w: TestWorld, id: EntityId): boolean => w.events('DrankAlcohol').some((e) => e['id'] === id);

describe('T-1155: a soldier shut in at its post by locked doors', () => {
  it('goes without at a critical thirst, at its post, and drinks once a door opens', () => {
    const { w, id, inner } = gatehouse('t1155-shut-in');
    w.setNeed(id, 'thirst', 90);
    w.step(6 * TICKS_PER_HOUR);
    expect(drank(w, id), 'no drink behind the locked door').toBe(false);
    expect(brain(w, id).behavior, 'stands its post').toBe('duty');
    const p = w.game.world.entities.get(id, C.Position)!;
    expect(p.x).toBe(sx + 3);
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: inner, mode: 'open' }).ok).toBe(true);
    // The hour's look past the mark finds the ale, the walk is five tiles and the drink takes its time.
    expect(w.until(() => drank(w, id), 4 * TICKS_PER_HOUR), 'drinks once it can reach the ale').toBeGreaterThanOrEqual(0);
    w.until(() => w.game.world.entities.get(id, C.Position)!.x === sx + 3, 2 * TICKS_PER_HOUR);
    expect(brain(w, id).behavior, 'back at its post').toBe('duty');
    expect(w.game.world.entities.get(id, C.Position)!.x).toBe(sx + 3);
  });

  it('past its rest hold mark it sleeps on the floor at its post', () => {
    const { w, id } = gatehouse('t1155-shut-in-rest');
    w.setNeed(id, 'rest', 76);
    expect(w.until(() => w.events('Slept').some((e) => e['id'] === id), 16 * TICKS_PER_HOUR)).toBeGreaterThanOrEqual(0);
    const slept = w.events('Slept').find((e) => e['id'] === id);
    expect(slept?.['onFloor']).toBe(true);
    expect(w.game.world.entities.get(id, C.Position)!.x).toBe(sx + 3);
  });
});
