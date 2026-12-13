/**
 * T-1176: in the sweep of master `2383d9c1` (measure run 49077639692) soldiers stood two days at their
 * stations under long alerts with every want below its hold mark (`three-years-p2-4` at shifts 50 and 150,
 * `three-years-p4-1` at 100; `dwarf.frozen-2d (duty/On duty)`). Since T-1128 a rested soldier of Endurance 88
 * and above reaches no want at all in two days, so no hold mark could send it. 10 § Behavior selection step 5:
 * an order holds a soldier at its post for a watch of `WATCH_HOURS` at most; relieved, it serves its wants below
 * their marks, or with none takes a drink, a meal or a seat in the hall, and comes back to a new watch.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { WATCH_HOURS } from '@systems/dwarves/constants';
import { TestWorld } from '../../scenarios/test-world';
import { watchInvariants, type Finding } from '../../scenarios/invariants';

/** A soldier stationed where it stands under the given alert, with a bed, meals and ale nearby. */
function stationed(seed: string, level: 'watchful' | 'hearth') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = w.index(20, 20, FLAT_TEST_SURFACE_Z);
  w.build('bed', w.index(27, 20, FLAT_TEST_SURFACE_Z), 'oak');
  w.zone('barracks', [at]);
  w.zone('stockpile', [w.index(25, 20, FLAT_TEST_SURFACE_Z), w.index(25, 21, FLAT_TEST_SURFACE_Z)]);
  w.spawnItem('easy_meal', 'dimcap', w.index(25, 20, FLAT_TEST_SURFACE_Z), 20);
  w.spawnItem('drink', 'ale', w.index(25, 21, FLAT_TEST_SURFACE_Z), 20);
  const id = w.spawnDwarf({ at });
  const world = w.game.world;
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Guard', leaderId: id }).ok).toBe(true);
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  expect(world.applyCommand({ type: 'SetSquadStation', squadId, tile: at }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetAlert', level }).ok).toBe(true);
  w.step(5);
  expect(combat.onDuty(id)).toBe(true);
  return { w, id, at, combat };
}

const brain = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Brain)!;
const tileOf = (w: TestWorld, id: EntityId): number => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return w.index(p.x, p.y, p.z);
};

describe('T-1176: a watch has a length', () => {
  it('a rested soldier of Endurance 90 at a station through a three-day hearth alert leaves its post each watch, and is never frozen', () => {
    const { w, id, at } = stationed('t1176-endurance-90', 'hearth');
    const e = w.game.world.entities;
    e.add(id, C.Attributes, { ...e.get(id, C.Attributes)!, end: 90 });
    for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
    const findings: Finding[] = [];
    const stop = watchInvariants(w.game, (rows) => findings.push(...rows.filter((f) => f.inv === 'dwarf.frozen-2d')));
    const start = w.tick;
    // The first relief: within the watch and the hour's look, the soldier leaves its post for a turn.
    const left = w.until(() => brain(w, id).behavior !== 'duty', (WATCH_HOURS + 1) * TICKS_PER_HOUR + 10);
    expect(left, 'relieved within its watch and an hour').toBeGreaterThanOrEqual(0);
    expect(w.tick - start, 'not before its watch is out').toBeGreaterThanOrEqual(WATCH_HOURS * TICKS_PER_HOUR - TICKS_PER_HOUR);
    expect(w.until(() => brain(w, id).behavior === 'duty' && tileOf(w, id) === at, 6 * TICKS_PER_HOUR), 'back at its post').toBeGreaterThanOrEqual(0);
    // The second watch: by its end the rest is over its want (Endurance 90 tires 1.2 an hour), and it sleeps.
    expect(w.until(() => brain(w, id).activity === 'sleep', (WATCH_HOURS + 2) * TICKS_PER_HOUR), 'relieved again to sleep').toBeGreaterThanOrEqual(0);
    expect(w.until(() => brain(w, id).behavior === 'duty' && tileOf(w, id) === at, 12 * TICKS_PER_HOUR), 'back at its post').toBeGreaterThanOrEqual(0);
    w.step(Math.max(0, start + 3 * TICKS_PER_DAY - w.tick));
    stop();
    expect(w.game.world.fortress.alert).toBe('hearth');
    expect(findings).toEqual([]);
    expect(w.events('DrankAlcohol').some((ev) => ev['id'] === id), 'its first turn was a drink').toBe(true);
  });

  it('within its watch the order still holds a want below its hold mark', () => {
    const { w, id } = stationed('t1176-holds', 'watchful');
    w.setNeed(id, 'thirst', 60);
    w.step(4 * TICKS_PER_HOUR);
    expect(brain(w, id).behavior).toBe('duty');
    expect(w.events('DrankAlcohol').some((ev) => ev['id'] === id)).toBe(false);
  });

  it('a relieved soldier serves a want below its hold mark, and its return begins a new watch', () => {
    const { w, id } = stationed('t1176-relieved-want', 'watchful');
    w.setNeed(id, 'thirst', 60);
    const e = w.game.world.entities;
    e.add(id, C.Brain, { ...brain(w, id), watchSince: w.tick - WATCH_HOURS * TICKS_PER_HOUR });
    // The hour's look relieves it.
    expect(w.until(() => w.events('DrankAlcohol').some((ev) => ev['id'] === id), 2 * TICKS_PER_HOUR)).toBeGreaterThanOrEqual(0);
    expect(w.until(() => brain(w, id).behavior === 'duty', 4 * TICKS_PER_HOUR)).toBeGreaterThanOrEqual(0);
    const b = brain(w, id);
    expect(w.tick - (b.watchSince ?? -1), 'a new watch').toBeLessThan(4 * TICKS_PER_HOUR);
    expect(b.watchLeft).toBeUndefined();
  });

  it('a soldier with a hostile in sight is not relieved: it stays at its post on its target', () => {
    const { w, id, combat } = stationed('t1176-fight', 'watchful');
    const hostile = w.spawnCreature('gloam_warrior', w.index(30, 20, FLAT_TEST_SURFACE_Z), 'hostile:gloam');
    w.step(1);
    expect(combat.targetOf(id)).toBe(hostile);
    const e = w.game.world.entities;
    const since = w.tick - WATCH_HOURS * TICKS_PER_HOUR - 1;
    e.add(id, C.Brain, { ...brain(w, id), watchSince: since });
    // An alert change makes every dwarf select again.
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(1);
    expect(brain(w, id).behavior).toBe('duty');
    expect(combat.targetOf(id)).toBe(hostile);
    expect(brain(w, id).watchSince, 'still relieved once the fight is over').toBe(since);
  });

  it('a calm alert ends the watch', () => {
    const { w, id } = stationed('t1176-calm', 'watchful');
    w.step(TICKS_PER_HOUR);
    expect(brain(w, id).watchSince).toBeDefined();
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' }).ok).toBe(true);
    w.step(2);
    expect(brain(w, id).watchSince).toBeUndefined();
  });
});
