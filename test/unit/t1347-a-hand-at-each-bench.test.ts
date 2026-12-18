/**
 * T-1347: in `three-years-p2-5` at shift 100 the only dwarves holding cooking and crafts were the
 * two immigrants posted at the gate watch, and the mason's first order, a memorial slab (crafts),
 * stood open for the rest of the run with the stone blocks behind it: the hearth was never built and
 * the fortress kept no hearth hall. The three-year script now gives the labor of a workshop job that
 * has waited RAISE_AFTER_DAYS daily looks, while every holder stands at a post, to the unposted dwarf
 * with the fewest labors, as a player does.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { CombatReader } from '@systems/combat';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { RAISE_AFTER_DAYS, ROUTINE, keepAHandAtEachBench, type EconomyState } from '../scenarios/three_years_economy';
import type { FortressState } from '../scenarios/three_years_fortress';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function fortress(): FortressState {
  return { economy: { phases: new Set<string>(), specialists: {} } as unknown as EconomyState } as unknown as FortressState;
}

/**
 * A carpenter's workshop with a barrel order whose only carpenter stands in a squad of the given mode,
 * a dwarf with every labor but carpentry, and one with hauling alone.
 */
function waitingBench(seed: string, mode: 'active' | 'train'): { w: TestWorld; posted: number; many: number; few: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ws = w.build('carpenter', w.index(20, 20, Z), 'granite');
  const posted = w.spawnDwarf({ at: w.index(14, 14, Z) });
  const many = w.spawnDwarf({ at: w.index(15, 14, Z) });
  const few = w.spawnDwarf({ at: w.index(16, 14, Z) });
  w.setLabor(posted, 'carpentry');
  w.setLabor(many, 'carpentry', false);
  for (const row of w.game.registry.table<{ id: string }>('labors').rows.slice(1)) w.setLabor(few, row.id, row.id === 'hauling');
  w.spawnItem('log', 'oak', w.index(24, 20, Z), 4);
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'North Watch' }).ok).toBe(true);
  const squad = w.readers.of<CombatReader>('16').squads()[0]!;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: [posted] }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode }).ok).toBe(true);
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: ws, order: { recipeId: 'make_barrel', mode: 'once', remaining: 1, priority: ROUTINE } }).ok).toBe(true);
  w.step(2);
  return { w, posted, many, few };
}

/** The daily looks over `days` days. */
function look(w: TestWorld, state: FortressState, days: number): void {
  for (let d = 0; d < days; d += 1) {
    keepAHandAtEachBench(w, state);
    w.step(TICKS_PER_DAY);
  }
}

describe('T-1347 a workshop job whose labor only the gate watch holds gets a hand', () => {
  it('after RAISE_AFTER_DAYS, to the unposted dwarf with the fewest labors, who makes the barrel', () => {
    const { w, posted, many, few } = waitingBench('t1347-hand', 'active');
    const jobs = w.readers.of<JobsReader>('11');
    const state = fortress();
    look(w, state, RAISE_AFTER_DAYS);
    expect(jobs.list('open').some((j) => jobs.typeOf(j.id) === 'craft'), 'the posted carpenter leaves the job open').toBe(true);
    expect([posted, many, few].filter((id) => jobs.laborEnabled(id, 'carpentry')), 'not before RAISE_AFTER_DAYS').toEqual([posted]);
    look(w, state, 1);
    expect([posted, many, few].filter((id) => jobs.laborEnabled(id, 'carpentry'))).toEqual([posted, few]);
    const barrels = (): number => w.readers.of<ItemsReader>('13').count('barrel');
    w.until(() => barrels() > 0, 4 * TICKS_PER_DAY);
    expect(barrels(), 'the new carpenter makes the barrel').toBe(1);
  });

  it('leaves a training squad its labors: its members are back at work when it stands down', () => {
    const { w, posted, many, few } = waitingBench('t1347-train', 'train');
    const jobs = w.readers.of<JobsReader>('11');
    look(w, fortress(), 2 * RAISE_AFTER_DAYS);
    expect([posted, many, few].filter((id) => jobs.laborEnabled(id, 'carpentry'))).toEqual([posted]);
  });
});
