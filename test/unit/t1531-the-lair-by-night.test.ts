/**
 * T-1531: a haul from beside a hostile is not taken up again after a sleep, nor while the hostile is away from its
 * home, nor by the dwarf it has just driven off (11 § Assignment step 1, § Job steps' interruptions).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Brain } from '@core/components';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { FLED_AVOID_TICKS } from '@systems/dwarves/constants';
import type { JobsSystem } from '@systems/jobs';
import type { Job } from '@systems/jobs/state';
import { TestWorld } from '../scenarios/test-world';

const board = (w: TestWorld): JobsSystem['board'] => (w.game.world.scheduler.byId('11') as JobsSystem).board;
const brain = (w: TestWorld, id: EntityId, change: Partial<Brain>): void => {
  w.game.world.entities.add(id, C.Brain, { ...(w.game.world.entities.get(id, C.Brain) as Brain), ...change });
};

/** A dead dwarf that rose at (20,40), a helm beside that place, a dwarf at home and its haul of the helm. */
function lair(seed: string): { w: TestWorld; dead: EntityId; dwarf: EntityId; job: Job } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const rose = w.index(20, 40, Z);
  const dead = w.spawnCreature('restless_dead', rose, 'hostile:dead');
  w.game.world.entities.add(dead, C.Hostile, { partyId: 0, role: 'raider', behaviorState: 'wander', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, rose });
  const dwarf = w.spawnDwarf({ at: w.index(60, 40, Z) });
  const helm = w.spawnItem('helm', 'iron', w.index(21, 41, Z));
  w.step(1);
  const b = board(w);
  const job = b.jobs.get(b.create('t1531', { type: 'haul_to_stockpile', target: { kind: 'entity', ref: helm }, workTile: w.index(62, 44, Z), inputs: [{ filter: { itemId: helm }, count: 1 }] }))!;
  return { w, dead, dwarf, job };
}

describe('T-1531 a haul from a lair', () => {
  it('held through a sleep is given back when the hostile it remembers stands by the item', () => {
    const { w, dead, dwarf, job } = lair('t1531-sleep');
    const b = board(w);
    expect(b.claim(dwarf, job)).toBe(true);
    job.data['threatHostile'] = dead;
    job.data['awaySince'] = w.tick - 100;
    brain(w, dwarf, { behavior: 'work', activity: 'Haul' });
    w.step(1);
    expect(job).toMatchObject({ state: 'blocked', blockedReason: 'threatened', workerId: 0 });
    expect(b.workerOf(dwarf).jobId).not.toBe(job.id);
  });

  it('is threatened while the hostile is away from its home after somebody', () => {
    const { w, dead, dwarf, job } = lair('t1531-home');
    w.movement.teleport(dead, w.index(20, 70, Z));
    job.data['threatHostile'] = dead;
    expect(board(w).threatHolds(job)).toBe(true);
    expect(board(w).claim(dwarf, job)).toBe(false);
    expect(job).toMatchObject({ state: 'blocked', blockedReason: 'threatened' });
  });

  it('is not for the dwarf the hostile has just driven off, until it forgets it', () => {
    const { w, dead, dwarf, job } = lair('t1531-fled');
    const b = board(w);
    expect(b.beginsByFoe(job, dwarf)).toBe(false);
    brain(w, dwarf, { fledFrom: dead, fledTick: w.tick });
    const reader = w.readers.of<DwarvesReader>('10');
    expect([reader.avoidedThreat(dwarf), reader.fledFrom(dwarf), b.beginsByFoe(job, dwarf)]).toEqual([0, dead, true]);
    brain(w, dwarf, { fledTick: w.tick - FLED_AVOID_TICKS });
    expect([reader.fledFrom(dwarf), b.beginsByFoe(job, dwarf)]).toEqual([0, false]);
  });

  it('a flight writes down who it was from', () => {
    const { w, dead, dwarf } = lair('t1531-flight');
    w.movement.teleport(dead, w.index(55, 40, Z));
    w.until(() => w.game.world.entities.get(dwarf, C.Brain)?.behavior === 'flee', 100);
    expect(w.game.world.entities.get(dwarf, C.Brain)).toMatchObject({ fledFrom: dead });
  });
});
