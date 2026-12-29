/**
 * T-1845: a haul to a building that holds items is worked from a tile beside it. A dwarf shut in there was given it again
 * and again (64 times in a day), found no way to the thing, and left it blocked while others could have brought it.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobBoard } from '@systems/jobs';
import { BLOCKED_RETRY_TICKS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

/**
 * A candle stand at (20, 20), whose hauls are worked from beside the tile (20, 21), a dwarf walled in at that tile's corner,
 * at (21, 22), and candles out to the east.
 */
function scene(seed: string, others: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  w.build('candle_stand', w.index(20, 20, Z), 'iron');
  for (const [x, y] of [[20, 22], [20, 23], [21, 23], [22, 23], [22, 22], [22, 21], [21, 21]] as const) w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
  const hauler = (x: number, y: number): EntityId => {
    const id = w.spawnDwarf({ at: w.index(x, y, Z) });
    for (const labor of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(id, labor, labor === 'hauling');
    return id;
  };
  const shut = hauler(21, 22);
  const free = Array.from({ length: others }, (_, k) => hauler(44 + k, 20));
  w.step(2);
  const candles = w.spawnItem('candle', 'tallow', w.index(40, 20, Z), 5);
  const board = w.game.world.services.jobs as JobBoard;
  const job = () => board.byKey(`haul:${candles}`);
  return { w, board, shut, free, candles, job };
}

describe('T-1845 a dwarf shut in beside the holder', () => {
  it('leaves the haul to one who can walk to the thing, who takes it the first time', () => {
    const { w, board, shut, free, candles, job } = scene('t1845', 1);
    const label = (id: EntityId): number => w.pathing.reader().labelOf(w.movement.tileOf(id), 'walker');
    expect(label(shut)).not.toBe(label(free[0]!));
    w.until(() => job() !== undefined, 200);
    expect(job()?.data['holder']).toBeGreaterThan(0);
    expect(board.standTiles(job()!)).toContain(w.movement.tileOf(shut));
    const id = job()!.id;
    w.until(() => w.game.world.entities.get(candles, C.Item)?.containerId !== 0 || w.events('JobCompleted').some((e) => e['jobId'] === id), 1500);
    expect(w.events('JobCompleted').filter((e) => e['jobId'] === id)).toMatchObject([{ workerId: free[0] }]);
    expect(w.events('JobBlocked').filter((e) => e['jobId'] === id)).toEqual([]);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
  });

  it('with nobody else it waits, blocked for want of the thing, and opens once for the first who can', () => {
    const { w, shut, candles, job } = scene('t1845-alone', 0);
    w.until(() => job()?.state === 'blocked', 400);
    expect(job()?.blockedReason).toBe('missing_input');
    const blocked = (): number => w.events('JobBlocked').filter((e) => e['target'] === candles).length;
    const before = blocked();
    w.step(BLOCKED_RETRY_TICKS * 4);
    expect(blocked()).toBe(before);
    const comer = w.spawnDwarf({ at: w.index(44, 20, Z) });
    w.setLabor(comer, 'hauling', true);
    w.until(() => job()?.workerId === comer, BLOCKED_RETRY_TICKS + 200);
    expect(job()?.workerId).toBe(comer);
    expect(w.game.world.entities.get(shut, C.Worker)?.jobId ?? 0).toBe(0);
    expect(blocked()).toBe(before);
  });

  it('nor does work at a locked door go again and again to the one behind it, when what it wants lies on the other side', () => {
    const w = new TestWorld({ seed: 't1845-door', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const granite = w.game.registry.table('materials').index('granite');
    for (let x = 18; x <= 22; x += 1) for (let y = 16; y <= 20; y += 1) if ((x === 18 || x === 22 || y === 16 || y === 20) && !(x === 20 && y === 20)) w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
    const door = w.build('door', w.index(20, 20, Z), 'oak');
    const lever = w.build('lever', w.index(30, 30, Z), 'iron');
    const shut = w.spawnDwarf({ at: w.index(20, 18, Z) });
    const free = w.spawnDwarf({ at: w.index(60, 40, Z) });
    for (const id of [shut, free]) for (const labor of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(id, labor, labor === 'mechanics');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' })).toEqual({ ok: true });
    w.step(2);
    w.spawnItem('mechanism', 'iron', w.index(62, 40, Z));
    const board = w.game.world.services.jobs as JobBoard;
    // The free one lies senseless: the one behind the door is the only one who asks for work.
    w.game.world.entities.add(free, C.Body, { ...w.game.world.entities.get(free, C.Body)!, conscious: false });
    expect(w.game.world.applyCommand({ type: 'LinkMechanism', sourceId: lever, targetId: door } as never)).toEqual({ ok: true });
    const blocked = (): number => w.events('JobBlocked').filter((e) => e['jobType'] === 'link_mechanism').length;
    const job = () => [...board.jobs.values()].find((j) => board.typeId(j) === 'link_mechanism');
    w.step(BLOCKED_RETRY_TICKS * 6);
    expect(job()?.workerId).toBe(0);
    expect(blocked()).toBeLessThanOrEqual(1);
    w.game.world.entities.add(free, C.Body, { ...w.game.world.entities.get(free, C.Body)!, conscious: true });
    w.until(() => job()?.workerId === free, BLOCKED_RETRY_TICKS * 2);
    expect(job()?.workerId).toBe(free);
    expect(blocked()).toBeLessThanOrEqual(1);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
  });
});
