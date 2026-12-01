/**
 * T-843: a blocked job's retry searches for its inputs and tool from its first stand tile that a worker
 * with its labor reaches, not from its first stand tile in index order, which may lie where no worker
 * goes (`11` § Blocked jobs). A dig whose face has an unbreached cavern's floor on its far side, no
 * worker holding a pick: a free pick laid in the hall unblocks it.
 */
import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const Z = 25;

describe('T-843 a blocked job retries from a stand tile a worker reaches', () => {
  it('a dig beside an unbreached cavern floor, no pick held, unblocks when a pick is laid in the hall', () => {
    const w = new TestWorld({ seed: 't843-cavern', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const world = w.game.world;
    // The hall at y 41, the cavern's floor at y 39, the face (40, 40) between them in a row of rock.
    w.digRoom(30, 41, Z, 13, 1);
    w.digRoom(37, 39, Z, 6, 1);
    const face = w.index(40, 40, Z);
    for (let x = 30; x <= 42; x += 1) w.discover(w.index(x, 41, Z));
    w.discover(face);
    const dwarf = w.spawnDwarf({ at: w.index(32, 41, Z), name: 'Urist' });
    for (const name of world.registry.table('labors').ids()) w.setLabor(dwarf, name, name === 'mining');
    for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(dwarf, need, 100);
    w.step(1);
    // The face's first stand tile in index order lies on the cavern's floor, which no dwarf reaches.
    expect(w.reachable(w.index(32, 41, Z), w.index(39, 39, Z))).toBe(false);
    expect(w.reachable(w.index(32, 41, Z), w.index(39, 41, Z))).toBe(true);
    expect(world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [face], priority: 5 })).toEqual({ ok: true });
    const jobs = w.readers.of<JobsReader>('11');
    const digJob = () => jobs.list().find((j) => j.target.ref === face);
    w.until(() => digJob()?.state === 'blocked', 400);
    expect(digJob()?.blockedReason).toBe('no_tool');
    // A free pick in the hall: the retry finds it from the hall's side of the face, and the dwarf digs.
    w.spawnItem('pick', 'iron', w.index(35, 41, Z));
    w.until(() => digJob()?.state !== 'blocked', 400);
    expect(digJob()?.state).not.toBe('blocked');
    w.until(() => w.map.kindAt(face) !== TileKind.Wall, 3000);
    expect(w.map.kindAt(face)).not.toBe(TileKind.Wall);
  });
});
