/**
 * T-NEW frozen soldiers: since T-1128 slowed the needs, an order under an alert held a soldier's want-level
 * hunger, thirst and rest until they were critical, 30 to 60 hours on, and a shelter with no free bed held a
 * civilian's rest as long. In the twenty-seed sweep of master `e17ffb14` soldiers stood at their posts, and
 * civilians in their halls, for two days and more (`dwarf.frozen-2d`, 25 of 80 seed-shifts). 10 § Behavior
 * selection: an order holds a want back, and a shelter a tired dwarf's rest, only to its hold mark, halfway
 * from the want threshold to the critical one (`HOLD_MARK_SHARE`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { contentRegistry } from '@content/loader';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { pastHoldMark } from '@systems/dwarves/needs';
import { TestWorld } from '../../scenarios/test-world';
import { watchInvariants, type Finding } from '../../scenarios/invariants';
import { HALL_Z } from '../../scenarios/three_years_fortress';

/** A soldier of a squad in `off` mode stationed where it stands, a watchful alert, a bed and meals nearby. */
function stationed(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = w.index(20, 20, FLAT_TEST_SURFACE_Z);
  w.build('bed', w.index(27, 20, FLAT_TEST_SURFACE_Z), 'oak');
  w.zone('barracks', [at]);
  w.zone('stockpile', [w.index(25, 20, FLAT_TEST_SURFACE_Z)]);
  w.spawnItem('easy_meal', 'dimcap', w.index(25, 20, FLAT_TEST_SURFACE_Z), 20);
  w.spawnItem('drink', 'ale', w.index(25, 21, FLAT_TEST_SURFACE_Z), 20);
  const id = w.spawnDwarf({ at });
  const world = w.game.world;
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Guard', leaderId: id }).ok).toBe(true);
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  expect(world.applyCommand({ type: 'SetSquadStation', squadId, tile: at }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetAlert', level: 'watchful' }).ok).toBe(true);
  w.step(5);
  expect(combat.onDuty(id)).toBe(true);
  return { w, id, combat };
}

const brain = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Brain)!;

describe('the hold mark: duty holds a want only halfway to critical', () => {
  it('marks hunger and thirst at 67.5 and rest at 75', () => {
    const needs = { hunger: 0, thirst: 0, rest: 0, social: 0, comfort: 0, purpose: 0, joy: 0 };
    expect(pastHoldMark({ ...needs, hunger: 67 }, 'hunger')).toBe(false);
    expect(pastHoldMark({ ...needs, hunger: 67.5 }, 'hunger')).toBe(true);
    expect(pastHoldMark({ ...needs, thirst: 67.5 }, 'thirst')).toBe(true);
    expect(pastHoldMark({ ...needs, rest: 74.9 }, 'rest')).toBe(false);
    expect(pastHoldMark({ ...needs, rest: 75 }, 'rest')).toBe(true);
    expect(pastHoldMark({ ...needs, social: 100 }, 'social')).toBe(false);
  });

  it('a station under a watchful alert holds hunger below the mark; past it the soldier eats within the hour', () => {
    const { w, id } = stationed('hold-mark-hunger');
    w.setNeed(id, 'hunger', 60);
    w.step(100);
    expect(brain(w, id).behavior).toBe('duty');
    expect(w.events('MealEaten').some((e) => e['id'] === id)).toBe(false);
    // No threshold is crossed here: the hour's look at a need past its mark sends it.
    w.setNeed(id, 'hunger', 68);
    expect(w.until(() => w.events('MealEaten').some((e) => e['id'] === id), 300)).toBeGreaterThanOrEqual(0);
    w.until(() => brain(w, id).behavior === 'duty', 300);
    expect(brain(w, id).behavior, 'back at its post').toBe('duty');
  });

  it('a station under a watchful alert holds rest below the mark; past it the soldier goes to bed', () => {
    const { w, id } = stationed('hold-mark-rest');
    w.setNeed(id, 'rest', 70);
    w.step(100);
    expect(brain(w, id).behavior).toBe('duty');
    w.setNeed(id, 'rest', 76);
    expect(w.until(() => brain(w, id).activity === 'sleep', 120)).toBeGreaterThanOrEqual(0);
  });

  it('a hostile in sight still holds a want past the mark', () => {
    const { w, id, combat } = stationed('hold-mark-sight');
    const hostile = w.spawnCreature('gloam_warrior', w.index(30, 20, FLAT_TEST_SURFACE_Z), 'hostile:gloam');
    w.step(1);
    expect(combat.targetOf(id)).toBe(hostile);
    w.setNeed(id, 'hunger', 70);
    w.step(1);
    expect(brain(w, id).behavior).toBe('duty');
    expect(combat.targetOf(id)).toBe(hostile);
  });
});

describe('three-years-p2-5 at shift 0: Ylva Marbleshield at her post through a four-day alert', () => {
  // On master e17ffb14 (sweep run 49019148827, traced in measure run 49037762391) the soldier, Endurance 73,
  // came to her post from a sleep with hunger about 17, thirst 33 and rest 0, and stood there from tick 146114
  // to the two-day check at 148800: rest 1.54 an hour and thirst 0.8 left every need short of critical.
  it('serves a want before two days at the post, and the invariant finds no frozen dwarf', () => {
    const { w, id } = stationed('hold-mark-p2-5');
    const e = w.game.world.entities;
    e.add(id, C.Attributes, { ...e.get(id, C.Attributes)!, end: 73 });
    w.setNeed(id, 'hunger', 17);
    w.setNeed(id, 'thirst', 33);
    w.setNeed(id, 'rest', 0);
    const findings: Finding[] = [];
    const stop = watchInvariants(w.game, (rows) => findings.push(...rows.filter((f) => f.inv === 'dwarf.frozen-2d')));
    const left = w.until(() => brain(w, id).behavior !== 'duty', 2 * TICKS_PER_DAY);
    w.step(Math.max(0, 3 * TICKS_PER_DAY - w.tick));
    stop();
    expect(left, 'left its post for a need within two days').toBeGreaterThanOrEqual(0);
    expect(findings).toEqual([]);
  });
});

const sx = 46;
const sy = 46;

/** A hearth hall with no bed, no way out and nothing to eat or drink, and a rested dwarf in it, under the hearth alert. */
function shelter(seed: string): { w: TestWorld; id: EntityId } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.digRoom(sx, sy, HALL_Z, 8, 6);
  for (let y = sy - 2; y <= sy + 8; y += 1) for (let x = sx - 2; x <= sx + 10; x += 1) w.discover(w.index(x, y, HALL_Z));
  w.build('hearth', w.index(sx + 4, sy + 2, HALL_Z));
  const tiles: number[] = [];
  for (let y = sy; y < sy + 6; y += 1) for (let x = sx; x < sx + 8; x += 1) tiles.push(w.index(x, y, HALL_Z));
  w.zone('hearth_hall', tiles);
  const id = w.spawnDwarf({ at: w.index(sx + 1, sy + 1, HALL_Z) });
  for (const need of ['hunger', 'thirst', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
  w.setNeed(id, 'rest', 0);
  expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  w.step(5);
  expect(brain(w, id).behavior).toBe('retreat');
  return { w, id };
}

describe('the hold mark: a shelter with no free bed holds rest only halfway to critical', () => {
  it('below the mark the dwarf waits awake; past it, it sleeps on the shelter floor within the hour', () => {
    const { w, id } = shelter('hold-mark-shelter');
    w.setNeed(id, 'rest', 70);
    w.step(100);
    expect(brain(w, id).behavior).toBe('retreat');
    w.setNeed(id, 'rest', 76);
    expect(w.until(() => brain(w, id).activity === 'sleep', 120)).toBeGreaterThanOrEqual(0);
    w.until(() => w.events('Slept').some((e) => e['id'] === id), 1200);
    const slept = w.events('Slept').find((e) => e['id'] === id);
    expect(slept?.['onFloor']).toBe(true);
    const p = w.game.world.entities.get(id, C.Position)!;
    expect(p.z).toBe(HALL_Z);
    expect(p.x >= sx && p.x < sx + 8 && p.y >= sy && p.y < sy + 6, 'in the hall').toBe(true);
  });
});
