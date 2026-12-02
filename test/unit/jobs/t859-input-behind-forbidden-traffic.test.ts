/**
 * T-859: an input that a worker reaches only through forbidden tiles is not found. The connectivity
 * labels know the terrain only (22), so a room whose one doorway is forbidden shares the label of the
 * fortress outside it. A job whose stand tiles lie outside and whose input lies in such a room (a haul
 * to a stockpile, a burial in a coffin) was claimed, its fetch walk failed, its item was passed by once,
 * and the retry's search found the item again, every BLOCKED_RETRY_TICKS for the rest of the run
 * (three-years-p2-3 at shift 150, the gate gallery shut by the kennel's forbidden corner). The input
 * search of the claim and of the retry passes by an item in another pocket of the forbidden set (T-530)
 * from the search's origin, so the job waits `missing_input` until the player lifts the traffic.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { ItemsReader } from '@systems/items';
import type { JobBoard } from '@systems/jobs';
import { BLOCKED_RETRY_TICKS } from '@systems/jobs/constants';
import { checkInvariants, sampleInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

/** A 5 × 5 room inside walls from (37, 20) to (43, 26), its one doorway at (40, 20) forbidden. */
function forbiddenRoom(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 37; x <= 43; x += 1) {
    for (let y = 20; y <= 26; y += 1) {
      const edge = x === 37 || x === 43 || y === 20 || y === 26;
      if (edge && !(x === 40 && y === 20)) world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
    }
  }
  const doorway = w.index(40, 20, Z);
  expect(world.applyCommand({ type: 'SetTraffic', tiles: [doorway], mode: 'forbidden' }).ok).toBe(true);
  const board = world.services.jobs as JobBoard;
  return { w, board, doorway };
}

describe('T-859 an input behind forbidden traffic', () => {
  it('leaves a haul from a room behind a forbidden doorway unclaimed, waiting for its input, and hauls it once the doorway is open', () => {
    const { w, board, doorway } = forbiddenRoom('t859-forbidden-haul');
    const world = w.game.world;
    const block = w.spawnItem('stone_block', 'granite', w.index(40, 23, Z));
    const pile = w.zone('stockpile', [w.index(40, 10, Z)]);
    expect(world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'stone' }).ok).toBe(true);
    w.spawnDwarf({ at: w.index(42, 8, Z) });
    w.step(1);
    const stopSampling = sampleInvariants(w.game);
    w.step(6 * TICKS_PER_HOUR);
    const job = board.byKey(`haul:${block}`);
    expect(job).toBeDefined();
    // The labels join the dwarf to the block; only the forbidden doorway keeps it out.
    expect(w.reachable(w.index(42, 8, Z), w.index(40, 23, Z))).toBe(true);
    expect(board.pocketOf(w.index(40, 23, Z))).not.toBe(board.pocketOf(w.index(40, 10, Z)));
    // Never claimed: no fetch walk that fails, no item passed by and found again.
    expect(w.events('JobClaimed').filter((e) => e['jobId'] === job!.id)).toEqual([]);
    const held = board.jobs.get(job!.id)!;
    expect(held.state).toBe('blocked');
    expect(held.blockedReason).toBe('missing_input');
    expect(board.unfoundInput(held)).toBe(0);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    // It waits for the player, through every retry, and is no T-176 fault.
    w.step(8 * BLOCKED_RETRY_TICKS);
    expect(w.events('JobClaimed').filter((e) => e['jobId'] === job!.id)).toEqual([]);
    expect(checkInvariants(w.game).filter((f) => f.inv.startsWith('job.unreachable'))).toEqual([]);
    stopSampling();
    // The doorway is normal again: the next retry finds the block and it is hauled.
    expect(world.applyCommand({ type: 'SetTraffic', tiles: [doorway], mode: 'normal' }).ok).toBe(true);
    w.until(() => w.events('JobCompleted').some((e) => e['jobId'] === job!.id), 2 * BLOCKED_RETRY_TICKS + 6 * TICKS_PER_HOUR);
    expect(w.readers.of<ItemsReader>('13').tileOf(block)).toBe(w.index(40, 10, Z));
  });

  it('leaves a burial of a corpse in such a room unclaimed until the doorway is open', () => {
    const { w, board, doorway } = forbiddenRoom('t859-forbidden-bury');
    const world = w.game.world;
    const dead = w.spawnDwarf({ at: w.index(40, 23, Z) });
    w.spawnDwarf({ at: w.index(42, 8, Z) });
    w.step(1);
    const hp = world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
    world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === dead), 60);
    const corpse = w.events('CorpseCreated').find((e) => e['creatureId'] === dead)!['id'] as number;
    w.build('coffin', w.index(40, 12, Z), 'granite');
    w.step(6 * TICKS_PER_HOUR);
    const job = board.byKey(`bury:${corpse}`);
    expect(job).toBeDefined();
    expect(w.events('JobClaimed').filter((e) => e['jobId'] === job!.id)).toEqual([]);
    expect(board.jobs.get(job!.id)!.blockedReason).toBe('missing_input');
    expect(world.applyCommand({ type: 'SetTraffic', tiles: [doorway], mode: 'normal' }).ok).toBe(true);
    w.until(() => w.events('Buried').some((e) => e['dwarfId'] === dead), 2 * BLOCKED_RETRY_TICKS + 6 * TICKS_PER_HOUR);
  });
});
