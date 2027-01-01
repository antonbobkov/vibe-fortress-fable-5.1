import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

/**
 * T-1935: in play-test 74 two hunters drove a herd to and fro, and the log wrote "The aurochs are running"
 * 29 times in half a day (08 § Habits, herd_response).
 */
const Z = 32;
const SPOTS = [[30, 20], [31, 21], [32, 20], [31, 19]] as const;

function field(seed: string): { w: TestWorld; oxen: EntityId[]; by: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.until((t) => t.readers.calendar.hour === 12, 2 * TICKS_PER_DAY);
  const oxen = SPOTS.map(([x, y]) => w.spawnCreature('aurochs', w.index(x, y, Z), 'wild'));
  return { w, oxen, by: w.spawnCreature('marmot', w.index(5, 5, Z), 'wild') };
}
/** The herd is put back together and one of it struck from one side. */
function run(w: TestWorld, oxen: readonly EntityId[], by: EntityId, from: number): void {
  w.until(() => !w.animals.herds.has(oxen[0]!), 600);
  oxen.forEach((ox, k) => w.movement.teleport(ox, w.index(SPOTS[k]![0], SPOTS[k]![1], Z)));
  w.movement.teleport(by, w.index(from, 20, Z));
  const ctx = (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('08'));
  w.animals.handle({ type: 'AttackResolved', targetId: oxen[0]!, defenderId: oxen[0]!, attackerId: by, outcome: 'hit', amount: 1 } as never, ctx);
  w.step(2);
}
const told = (w: TestWorld): unknown[] => w.events('HerdMoved').map((e) => e['told']);

describe('T-1935 a herd that runs to and fro is told of once', () => {
  it('once within a day whichever way it turns, and again two days later', () => {
    const { w, oxen, by } = field('t1935');
    // A dwarf near by: every run used to be told of.
    const near = w.spawnDwarf({ at: w.index(31, 32, Z) });
    for (const from of [25, 37, 25]) { w.movement.teleport(near, w.index(31, 32, Z)); run(w, oxen, by, from); }
    expect(w.events('HerdMoved').map((e) => e['to'])).toEqual(['e', 'w', 'e']);
    expect(told(w)).toEqual(['run', 'none', 'none']);
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
    w.step(2 * TICKS_PER_DAY);
    // By then the first have gone their ways: another herd of them.
    const next = SPOTS.map(([x, y]) => w.spawnCreature('aurochs', w.index(x, y, Z), 'wild'));
    run(w, next, w.spawnCreature('marmot', w.index(5, 5, Z), 'wild'), 25);
    expect(told(w)).toEqual(['run', 'none', 'none', 'run']);
  }, 60_000);

  it('not at all while a dwarf hunts one of them', () => {
    const { w, oxen } = field('t1935-hunt');
    const hunter = w.spawnDwarf({ at: w.index(21, 20, Z), skills: { crossbow: 20, hunting: 20 } });
    const crossbow = w.spawnItem('crossbow', 'iron', w.index(21, 20, Z));
    const bolts = w.spawnItem('bolt', 'iron', w.index(21, 20, Z), 20);
    w.game.world.entities.add(hunter, C.Equipment, { weapon: crossbow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
      clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: bolts });
    expect(w.game.world.applyCommand({ type: 'SetHuntable', species: 'aurochs', on: true })).toEqual({ ok: true });
    w.until(() => w.events('HerdMoved').length > 0, TICKS_PER_DAY);
    expect(oxen.some((ox) => w.game.world.entities.alive(ox))).toBe(true);
    expect(new Set(told(w))).toEqual(new Set(['none']));
  }, 60_000);
});
