/**
 * T-911: the three-year script raises a dig that has stood open for DIG_RAISE_AFTER_DAYS one step, to
 * ROUTINE - 1, and no further; the tile's designation priority goes with it, and a dig no longer open
 * is forgotten. On `three-years-p4-2` the far faces of the deep drifts stood open for most of a year
 * while every miner had routine work nearer to hand (11 never ages a job).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { CombatReader, SquadWithId } from '@systems/combat';
import type { JobsReader } from '@systems/jobs';
import { DIG_RAISE_AFTER_DAYS, KIT_FIRST, ROUTINE, raiseWaitingDigs, type EconomyState } from '../scenarios/three_years_economy';
import type { FortressState } from '../scenarios/three_years_fortress';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function fortress(): FortressState {
  return { economy: { phases: new Set<string>(), specialists: {} } as unknown as EconomyState } as unknown as FortressState;
}

/** A wall designated to dig at `priority`, whose only miner stands in a squad on duty: its job stays open. */
function waitingDig(seed: string, priority: number): { w: TestWorld; wall: number; job: () => { id: number; priority: number } | undefined } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const wall = w.index(30, 30, Z);
  w.carve(wall, TileKind.Wall);
  const miner = w.spawnDwarf({ at: w.index(24, 30, Z), skills: { mining: 5 } });
  w.setLabor(miner, 'mining');
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
  const squad = w.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: [miner] }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' }).ok).toBe(true);
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority, tiles: [wall] }).ok).toBe(true);
  w.step(2);
  const jobs = w.readers.of<JobsReader>('11');
  return { w, wall, job: () => jobs.list('open').find((j) => jobs.typeOf(j.id) === 'dig') };
}

describe('T-911 a dig that waits is raised', () => {
  it('one step after DIG_RAISE_AFTER_DAYS, with its designation, and no further', () => {
    const { w, wall, job } = waitingDig('t911-raise', ROUTINE);
    const state = fortress();
    const first = job();
    expect(first?.priority).toBe(ROUTINE);
    raiseWaitingDigs(w, state);
    w.step(DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY - 10);
    raiseWaitingDigs(w, state);
    expect(job()?.priority, 'not before DIG_RAISE_AFTER_DAYS').toBe(ROUTINE);
    w.step(10);
    raiseWaitingDigs(w, state);
    w.step(1);
    expect(job()?.id).toBe(first!.id);
    expect(job()?.priority).toBe(ROUTINE - 1);
    expect(w.map.designationPriorityAt(wall), 'the tile keeps the raise').toBe(ROUTINE - 1);
    for (let k = 0; k < 3; k += 1) {
      w.step(DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY);
      raiseWaitingDigs(w, state);
    }
    w.step(1);
    expect(job()?.priority, 'never past ROUTINE - 1').toBe(ROUTINE - 1);
  });

  it('a dig already ahead of routine work is left as it is', () => {
    const { w, job } = waitingDig('t911-ahead', KIT_FIRST);
    const state = fortress();
    raiseWaitingDigs(w, state);
    w.step(2 * DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY);
    raiseWaitingDigs(w, state);
    w.step(1);
    expect(job()?.priority).toBe(KIT_FIRST);
  });

  it('a dig no longer open is forgotten', () => {
    const { w, job } = waitingDig('t911-forget', ROUTINE);
    const state = fortress();
    raiseWaitingDigs(w, state);
    const first = job()!.id;
    expect([...state.economy.digsWaiting!.keys()]).toEqual([first]);
    expect(w.game.world.applyCommand({ type: 'CancelJob', jobId: first }).ok).toBe(true);
    w.step(1);
    raiseWaitingDigs(w, state);
    expect(state.economy.digsWaiting!.has(first)).toBe(false);
  });
});
