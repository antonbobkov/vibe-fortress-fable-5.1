/**
 * T-1846: the bandage a bleeding dwarf waits for lay past the raiders. The job was blocked `threatened`, opened at the next
 * look (a bandage was to be had, clear of the one foe it remembered), was claimed, found no way round, and was blocked
 * again: thirty times in a day, while whoever could have brought it was not asked.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Motion } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobBoard } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const TOP = FLAT_TEST_SURFACE_Z;
const ROOM = TOP - 1;

/** T-1556's scene: a dwarf bleeds in a room under a stair, bandages lie up in a pen whose one gap the raiders stand by. */
function scene(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, ROOM, 14, 8);
  for (let x = 20; x < 34; x += 1) for (let y = 20; y < 28; y += 1) { w.discover(w.index(x, y, ROOM)); w.map.setFlag(w.index(x, y, ROOM), TileFlag.Outdoor, false); }
  w.carve(w.index(20, 20, ROOM), TileKind.StairsUp);
  w.carve(w.index(20, 20, TOP), TileKind.StairsDown);
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 50; x <= 80; x += 1) for (let y = 10; y <= 30; y += 1) if ((x === 50 && y !== 20) || x === 80 || y === 10 || y === 30) w.carve(w.index(x, y, TOP), TileKind.Wall, granite);
  w.spawnItem('bandage', 'flax_cloth', w.index(74, 20, TOP), 5);
  w.step(5);
  const patient = w.spawnDwarf({ at: w.index(22, 21, ROOM) });
  const carers = Array.from({ length: 3 }, (_, k) => w.spawnDwarf({ at: w.index(27 + k, 23, ROOM) }));
  const entities = w.game.world.entities;
  const party = entities.create('party');
  const raiders = Array.from({ length: 4 }, (_, k) => {
    const id = w.spawnCreature('gloam_warrior', w.index(48, 17 + k * 2, TOP), 'hostile:gloam');
    entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'approach', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    entities.add(id, C.Motion, { ...(entities.get(id, C.Motion) as Motion), speed: 0 });
    return id;
  });
  w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 18 });
  w.step(1);
  const board = w.game.world.services.jobs as JobBoard;
  /** Claims that failed for the foe, by whom. */
  const failed: EntityId[] = [];
  const unclaim = board.unclaim.bind(board);
  board.unclaim = (job, reason, ...rest) => { if (reason === 'threatened') failed.push(job.workerId); unclaim(job, reason, ...rest); };
  const watch = (ticks: number, until: () => boolean = () => false): void => {
    for (let t = 0; t < ticks && !until(); t += 1) {
      // It bleeds on, and lives: this is about who goes where.
      const body = entities.get(patient, C.Body);
      if (body !== undefined) { body.blood = Math.floor(body.maxBlood * 0.3); body.conscious = false; }
      w.step(1);
    }
  };
  const treatedBy = (): unknown => w.allEvents().find((e) => e.type === 'TreatmentDone' && e['patientId'] === patient && e['kind'] === 'stop_bleeding')?.['medicId'];
  const job = () => board.byKey(`stop_bleeding:${patient}`);
  return { w, carers, raiders, failed, watch, treatedBy, job };
}

describe('T-1846 a bandage past the foe', () => {
  it('one is turned back, and then the job waits, not taken up again while the raiders stand there', () => {
    const { w, raiders, failed, watch, treatedBy, job } = scene('t1846');
    watch(400);
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'threatened' });
    const before = failed.length;
    expect(before).toBeLessThanOrEqual(2);
    watch(1200);
    expect(failed.length).toBe(before);
    expect(treatedBy()).toBeUndefined();
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    // The way is clear: it opens within a look, and the bandage is on.
    for (const id of raiders) w.game.world.entities.destroy(id);
    watch(1500, () => treatedBy() !== undefined);
    expect(treatedBy()).toBeGreaterThan(0);
  });

  it('it opens to the one who stands where a way leads to a bandage, and he takes it', () => {
    const { w, carers, failed, watch, treatedBy, job } = scene('t1846-other');
    watch(400);
    expect(job()?.blockedReason).toBe('threatened');
    // One behind the pen's back wall is the nearest to the bandages, and has only the way past the raiders; one in the pen lies farther off.
    const behind = w.spawnDwarf({ at: w.index(82, 20, TOP) });
    const penned = w.spawnDwarf({ at: w.index(60, 27, TOP) });
    for (const id of [behind, penned]) w.setLabor(id, 'medicine', true);
    const before = failed.length;
    watch(60, () => job()?.workerId !== 0);
    expect(job()?.workerId).toBe(penned);
    expect(carers).not.toContain(penned);
    expect(failed.length).toBe(before);
    expect(treatedBy()).toBeUndefined();
  });
});
