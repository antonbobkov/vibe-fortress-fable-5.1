/**
 * T-911: the three-year script raises the open job of a tile designated to dig DIG_RAISE_AFTER_DAYS
 * ago one step, to ROUTINE - 1, and no further; the tile's designation priority goes with it. The age
 * runs from the designation, so a drift's face that opens only once the face before it is dug is
 * raised as it opens. On `three-years-p4-2` the far faces of the deep drifts stood open for most of a
 * year while every miner had routine work nearer to hand (11 never ages a job).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { CombatReader, SquadWithId } from '@systems/combat';
import type { JobsReader } from '@systems/jobs';
import { DIG_RAISE_AFTER_DAYS, KIT_FIRST, ROUTINE, raiseWaitingDigs } from '../scenarios/three_years_economy';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A miner who stands in a squad on duty, so it takes no dig. */
function soldierMiner(w: TestWorld): void {
  const miner = w.spawnDwarf({ at: w.index(24, 30, Z), skills: { mining: 5 } });
  w.setLabor(miner, 'mining');
  const combat = w.readers.of<CombatReader>('16');
  if (combat.squads().length === 0) expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
  const squad = combat.squads()[0] as SquadWithId;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: [miner] }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' }).ok).toBe(true);
}

/** Time passes and the miner lives: with nobody left to dig, the job would be blocked `no_worker` (11 § Blocking and retry, *Cut off*). */
function pass(w: TestWorld, ticks: number): void {
  for (let left = ticks; left > 0; left -= 50) {
    for (const id of w.readers.entities.with(C.Labors)) for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(id, need, 0);
    w.step(Math.min(50, left));
  }
}

/**
 * A wall designated to dig at `priority`, whose only miner stands in a squad on duty: its job stays
 * open. `shut`: the wall's eight neighbours are rock, so its job waits `unreachable` until one is dug.
 */
function waitingDig(seed: string, priority: number, shut = false): { w: TestWorld; wall: number; job: () => { id: number; priority: number; state: string } | undefined } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const wall = w.index(30, 30, Z);
  w.carve(wall, TileKind.Wall);
  if (shut) for (const n of w.map.neighbors8(wall)) w.carve(n, TileKind.Wall);
  soldierMiner(w);
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority, tiles: [wall] }).ok).toBe(true);
  w.step(2);
  const jobs = w.readers.of<JobsReader>('11');
  return { w, wall, job: () => jobs.list().find((j) => jobs.typeOf(j.id) === 'dig') };
}

describe('T-911 a dig that waits is raised', () => {
  it('one step once designated DIG_RAISE_AFTER_DAYS ago, with its designation, and no further', () => {
    const { w, wall, job } = waitingDig('t911-raise', ROUTINE);
    const first = job();
    expect(first?.state).toBe('open');
    expect(first?.priority).toBe(ROUTINE);
    pass(w, DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY - 10);
    raiseWaitingDigs(w);
    w.step(1);
    expect(job()?.priority, 'not before DIG_RAISE_AFTER_DAYS').toBe(ROUTINE);
    w.step(10);
    raiseWaitingDigs(w);
    w.step(1);
    expect(job()?.id).toBe(first!.id);
    expect(job()?.priority).toBe(ROUTINE - 1);
    expect(w.map.designationPriorityAt(wall), 'the tile keeps the raise').toBe(ROUTINE - 1);
    for (let k = 0; k < 3; k += 1) {
      pass(w, DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY);
      raiseWaitingDigs(w);
    }
    w.step(1);
    expect(job()?.priority, 'never past ROUTINE - 1').toBe(ROUTINE - 1);
  });

  it('a dig already ahead of routine work is left as it is', () => {
    const { w, job } = waitingDig('t911-ahead', KIT_FIRST);
    pass(w, 2 * DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY);
    raiseWaitingDigs(w);
    w.step(1);
    expect(job()?.priority).toBe(KIT_FIRST);
  });

  it('a face shut in rock while it waits is raised as soon as it opens, not DIG_RAISE_AFTER_DAYS later', () => {
    const { w, wall, job } = waitingDig('t911-face', ROUTINE, true);
    expect(job()?.state).toBe('blocked');
    w.step(DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY);
    raiseWaitingDigs(w);
    w.step(1);
    expect(job()?.priority, 'a blocked dig is not raised').toBe(ROUTINE);
    // The face before it is dug: the wall beside it on the miner's side opens. A fresh miner, as
    // the first has gone thirsty in the empty world by now.
    w.carve(wall - 1, TileKind.Floor);
    soldierMiner(w);
    w.until(() => job()?.state === 'open', TICKS_PER_DAY);
    expect(job()?.state).toBe('open');
    raiseWaitingDigs(w);
    w.step(1);
    expect(job()?.priority).toBe(ROUTINE - 1);
  });
});
