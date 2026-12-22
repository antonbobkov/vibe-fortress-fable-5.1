/**
 * T-1402: a talk's social relief (10 § Social, comfort, joy, § Titles, § Attributes; 15 § Tiers and
 * effects): 40, or 60 between friends; `THANE_SOCIAL_BONUS` more in the hearth hall while the Thane
 * stands there; `ECSTATIC_SOCIAL_BONUS` more for an Ecstatic dwarf; scaled by the partner's Charm,
 * × (150 + Charm) / 200; twice that while tipsy. An Unhappy or Miserable dwarf takes the hall errand
 * at its needs' want thresholds instead of `LEISURE_MARK`.
 */

import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, MoodTier, TileIndex } from '@core/types';
import { leisureMark } from '@systems/dwarves/activities';
import { ECSTATIC_SOCIAL_BONUS, LEISURE_MARK, THANE_SOCIAL_BONUS } from '@systems/dwarves/constants';
import { WANT } from '@systems/dwarves/needs';
import type { JobSink, JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 7;

function rect(w: TestWorld, x: number, y: number, width: number, height: number): TileIndex[] {
  const out: TileIndex[] = [];
  for (let dy = 0; dy < height; dy += 1) for (let dx = 0; dx < width; dx += 1) out.push(w.index(x + dx, y + dy, Z));
  return out;
}

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    world, registry: world.registry, rng: world.rngFor('10'), readers: world.readers,
    register: world.registrations, tick: w.tick, emit: () => {},
    terrain: world.services.terrain, jobs: world.services.jobs, spawn: world.services.spawn,
  } as TickContext;
}

interface Hall {
  readonly w: TestWorld;
  /** Two dwarves standing in the hearth hall, and a third outside it. */
  readonly a: EntityId;
  readonly b: EntityId;
  readonly outside: EntityId;
}

/** A dug chamber with a 7×7 hearth hall at x 17..23; every dwarf at Charm 50 and Fine. */
function hall(seed: string): Hall {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.digRoom(14, 14, Z, 34, 14);
  for (const tile of rect(w, 14, 14, 34, 14)) w.discover(tile);
  w.build('hearth', w.index(20, 20, Z), 'granite');
  w.zone('hearth_hall', rect(w, 17, 17, 7, 7));
  const a = w.spawnDwarf({ at: w.index(18, 18, Z) });
  const b = w.spawnDwarf({ at: w.index(19, 18, Z) });
  const outside = w.spawnDwarf({ at: w.index(40, 20, Z) });
  for (const id of [a, b, outside]) {
    setCharm(w, id, 50);
    setTier(w, id, 2);
  }
  return { w, a, b, outside };
}

function setCharm(w: TestWorld, id: EntityId, cha: number): void {
  w.game.world.entities.add(id, C.Attributes, { ...w.game.world.entities.get(id, C.Attributes)!, cha });
}

function setTier(w: TestWorld, id: EntityId, tier: MoodTier): void {
  const mood = w.game.world.entities.get(id, C.Mood) ?? { value: 55, tier: 2, thoughts: [], sulkCounterDays: 0 };
  w.game.world.entities.add(id, C.Mood, { ...mood, tier });
}

/** The social need each of `a` and `b` loses in one talk between them, from 100. */
function talk(h: Hall): [number, number] {
  const { w, a, b } = h;
  w.setNeed(a, 'social', 100);
  w.setNeed(b, 'social', 100);
  w.dwarves.activities.sparred(ctxOf(w), a, b);
  return [100 - w.dwarves.reader().need(a, 'social'), 100 - w.dwarves.reader().need(b, 'social')];
}

describe('T-1402: talk relief', () => {
  it('a plain talk relieves 40, a talk between friends 60, and a tipsy dwarf twice its share', () => {
    const h = hall('t1402-plain');
    expect(talk(h)).toEqual([40, 40]);
    const rel = (id: EntityId, friend: EntityId): void =>
      h.w.game.world.entities.add(id, C.Relationships, { ...h.w.game.world.entities.get(id, C.Relationships)!, friends: [friend] });
    rel(h.a, h.b);
    rel(h.b, h.a);
    expect(talk(h)).toEqual([60, 60]);
    h.w.dwarves.activities.tipsyUntil.set(h.a, h.w.tick + 100);
    expect(talk(h)).toEqual([100, 60]);
  });

  it('a talk in the hearth hall while the Thane stands there relieves THANE_SOCIAL_BONUS more, for both', () => {
    const h = hall('t1402-thane');
    expect(h.w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: h.outside, title: 'thane' }).ok).toBe(true);
    // The Thane is outside the hall: no bonus.
    expect(talk(h)).toEqual([40, 40]);
    // The Thane in the hall: the bonus for both talkers.
    h.w.game.world.services.movement!.teleport(h.outside, h.w.index(22, 22, Z));
    expect(THANE_SOCIAL_BONUS).toBe(20);
    expect(talk(h)).toEqual([40 + THANE_SOCIAL_BONUS, 40 + THANE_SOCIAL_BONUS]);
    // A talk outside the hall gets none, the Thane in the hall or not.
    h.w.game.world.services.movement!.teleport(h.a, h.w.index(40, 20, Z));
    h.w.game.world.services.movement!.teleport(h.b, h.w.index(41, 20, Z));
    expect(talk(h)).toEqual([40, 40]);
  });

  it('a Thane who is one of the talkers, in the hall, counts', () => {
    const h = hall('t1402-thane-talks');
    expect(h.w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: h.a, title: 'thane' }).ok).toBe(true);
    expect(talk(h)).toEqual([60, 60]);
  });

  it('an Ecstatic dwarf is relieved ECSTATIC_SOCIAL_BONUS more; its partner is not', () => {
    const h = hall('t1402-ecstatic');
    setTier(h.w, h.a, 4);
    expect(ECSTATIC_SOCIAL_BONUS).toBe(10);
    expect(talk(h)).toEqual([40 + ECSTATIC_SOCIAL_BONUS, 40]);
    setTier(h.w, h.a, 3);
    expect(talk(h)).toEqual([40, 40]);
  });

  it('the partner\'s Charm scales the relief: × (150 + Charm) / 200, rounded down', () => {
    const h = hall('t1402-charm');
    setCharm(h.w, h.b, 25);
    setCharm(h.w, h.a, 75);
    // a talks with b (Charm 25): 40 × 175 / 200 = 35; b with a (Charm 75): 40 × 225 / 200 = 45.
    expect(talk(h)).toEqual([35, 45]);
    setCharm(h.w, h.b, 100);
    expect(talk(h)).toEqual([50, 45]);
  });
});

describe('T-1402: an Unhappy dwarf idles at the hearth sooner', () => {
  it('the hall errand\'s mark is the want threshold for Unhappy and Miserable, LEISURE_MARK otherwise', () => {
    const h = hall('t1402-unhappy-mark');
    const ctx = ctxOf(h.w);
    for (const tier of [0, 1] as const) {
      setTier(h.w, h.a, tier);
      for (const need of ['social', 'comfort', 'joy'] as const) expect(leisureMark(ctx, h.a, need)).toBe(WANT[need]);
    }
    for (const tier of [2, 3, 4] as const) {
      setTier(h.w, h.a, tier);
      for (const need of ['social', 'comfort', 'joy'] as const) expect(leisureMark(ctx, h.a, need)).toBe(LEISURE_MARK);
    }
  });

  it('an Unhappy dwarf with joy over its want takes a hall errand before work; a Fine one goes to work', () => {
    // The hall of T-197's test (wants-in-passing): a hearth with a table and two chairs on the surface.
    const SZ = FLAT_TEST_SURFACE_Z;
    for (const [tier, hallErrand] of [[1, true], [2, false]] as const) {
      const w = new TestWorld({ seed: `t1402-unhappy-${tier}`, world: 'flat-test', embark: 'none' });
      w.build('hearth', w.index(20, 20, SZ), 'granite');
      w.build('table', w.index(19, 19, SZ), 'oak');
      w.build('chair', w.index(18, 19, SZ), 'oak');
      w.build('chair', w.index(20, 19, SZ), 'oak');
      const id = w.spawnDwarf({ at: w.index(14, 19, SZ) });
      for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose'] as const) w.setNeed(id, need, 0);
      w.setNeed(id, 'joy', WANT.joy + 5);
      w.game.world.applyCommand({ type: 'SetLabor', dwarfId: id, labor: 'mining', on: true });
      w.spawnItem('pick', 'copper', w.index(14, 19, SZ));
      const wall = w.index(12, 19, SZ);
      w.game.world.services.terrain.setKind(wall, TileKind.Wall, w.game.registry.table('materials').index('granite'));
      let created = false;
      w.game.world.registrations.jobProducer({ id: 't1402-dig', produce(_ctx: unknown, sink: JobSink): void {
        if (created) return;
        created = true;
        sink.create('t1402-dig', { type: 'dig', target: { kind: 'tile', ref: wall }, workTile: 'adjacent', priority: 5 });
      } });
      // 15 recomputes the tier as it ticks: hold its answer for this dwarf.
      const morale = w.readers.of<{ tier(id: EntityId): MoodTier }>('15');
      const real = morale.tier.bind(morale);
      const spy = vi.spyOn(morale, 'tier').mockImplementation((who) => (who === id ? tier : real(who)));
      const jobs = w.readers.of<JobsReader>('11');
      let errand = false;
      try {
        for (let t = 0; t < 20 && !errand && jobs.byKey('t1402-dig')?.workerId !== id; t += 1) {
          w.step(1);
          errand = w.dwarves.activities.plans.get(id)?.hall === true;
        }
      } finally {
        spy.mockRestore();
      }
      expect(errand).toBe(hallErrand);
      if (!hallErrand) expect(jobs.byKey('t1402-dig')?.workerId).toBe(id);
    }
  });
});
