/**
 * T-1949: a haul that has waited `HAUL_WAIT_DAYS` goes before the hauls of its priority that have waited less, however near they
 * are (11 § Assignment, *A haul that has waited*), and before nothing else: not before other work, nor what the player has raised.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { JobsReader } from '@systems/jobs';
import { choose, type Candidate } from '@systems/jobs/assign';
import { HAUL_PRIORITY, HAUL_WAIT_DAYS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;
const candidate = (jobId: number, eff: number, distance: number, waited = 0): Candidate => ({ jobId, eff, distance, skill: 0, workshopWorker: false, waited });

describe('T-1949 a haul that has waited', () => {
  it('goes before the nearer hauls of its priority, the longest wait first, and the nearer of equals', () => {
    expect(choose([candidate(1, 6, 2), candidate(2, 6, 90, 1)])).toBe(2);
    expect(choose([candidate(1, 6, 5, 1), candidate(2, 6, 90, 2)])).toBe(2);
    expect(choose([candidate(1, 6, 50, 1), candidate(2, 6, 10, 1)])).toBe(2);
    // The waits are looked at among more hauls than the score is made of.
    expect(choose([...Array.from({ length: 200 }, (_, k) => candidate(k + 1, 6, 1)), candidate(999, 6, 120, 1)])).toBe(999);
  });

  it('never goes before more urgent work, however long it has waited', () => {
    expect(choose([candidate(1, 5, 60), candidate(2, 6, 0, 40)])).toBe(1);
    expect(choose([candidate(1, 1, 90), candidate(2, 6, 0, 400)])).toBe(1);
  });

  /** One hauler at home, a stockpile beside him that is never short of goods, and a pyre far off with one body to burn. */
  function hall() {
    const w = new TestWorld({ seed: 't1949-far', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.forceWeather('clear');
    const near = w.zone('stockpile', Array.from({ length: 60 }, (_, k) => w.index(10 + (k % 10), 20 + Math.floor(k / 10), Z)));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: near, filter: { categories: ['weapon'], materialClasses: 'any', minQuality: 0, maxQuality: 5, allowRot: false } } as never)).toEqual({ ok: true });
    const who = w.spawnDwarf({ at: w.index(14, 18, Z) });
    for (const name of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(who, name, name === 'hauling');
    const pyre = w.build('pyre', w.index(80, 80, Z), 'granite');
    const { registry } = w.game;
    const body = w.game.world.services.spawn.item(registry.table('items').index('corpse'), registry.table('materials').index('skull_bone'), w.index(78, 78, Z), 1);
    w.game.world.entities.add(body, C.Corpse, { species: registry.table('creatures').index('gloam_warrior'), diedTick: w.tick, wornItems: [], dwarfName: null });
    const jobs = w.readers.of<JobsReader>('11');
    const open = (): number => jobs.list().filter((j) => jobs.typeOf(j.id) === 'haul_to_stockpile' && j.data['holder'] === undefined && j.state === 'open').length;
    let n = 0;
    /** There is always a haul next to him. His wants are seen to. */
    const day = (): void => {
      for (let t = 0; t < TICKS_PER_DAY; t += 20) {
        if (open() < 4) for (let k = 0; k < 4; k += 1) { w.spawnItem('dagger', 'iron', w.index(5 + (n % 20), 16, Z)); n += 1; }
        for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(who, need, 0);
        w.step(20);
      }
    };
    return { w, who, pyre, body, jobs, day, laid: () => (w.game.world.entities.get(pyre, C.Building)?.held ?? []).includes(body) };
  }

  it('a far body is brought to its pyre within the days, with a good to carry next to the hauler all the while', () => {
    const { body, jobs, day, laid } = hall();
    day();
    expect(jobs.byKey(`haul:${body}`)?.priority).toBe(HAUL_PRIORITY);
    for (let d = 1; d < HAUL_WAIT_DAYS; d += 1) day();
    expect(laid()).toBe(false);
    for (let d = 0; d < 2 && !laid(); d += 1) day();
    expect(laid()).toBe(true);
  });
});
