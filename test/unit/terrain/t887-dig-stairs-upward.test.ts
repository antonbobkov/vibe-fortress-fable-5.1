/**
 * T-887: a stairwell is carved from the bottom up as it is from the top down. A stair that leads
 * down (down or up/down stairs), designated directly over a stair that leads up, is also carved by a
 * miner standing on that stair below, reaching up (03 § Digging as a job; the terrain producer's
 * `extraStandTiles`). So a fortress shut under rock digs a new way up: up/down stairs through the
 * rock, and down stairs in the floor of the level it breaks into. A stairwell dug from the top has no
 * stair below the tile being carved, and its stand tiles are as they were.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { Designation, TileKind } from '@core/map3d';
import type { Command } from '@core/commands';
import type { EntityId, TileIndex } from '@core/types';
import type { Job, JobsReader } from '@systems/jobs';
import { jobKey, type TerrainSystem } from '@systems/terrain';
import { batchReach } from '@ui/panels/designate';
import { TestWorld } from '../../scenarios/test-world';

/** A hall four levels down with an up stair in it, rock above, and a room shut in the rock three levels over the hall. */
function shutHall(seed: string): { w: TestWorld; column: (z: number) => TileIndex; hall: TileIndex; room: TileIndex; hallZ: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const hallZ = Z - 6;
  const column = (z: number): TileIndex => w.index(24, 24, z);
  w.digRoom(20, 22, hallZ, 6, 5);
  w.digRoom(22, 22, hallZ + 3, 4, 4);
  w.carve(column(hallZ), TileKind.StairsUp);
  for (let z = hallZ - 1; z <= hallZ + 4; z += 1) {
    for (let y = 18; y <= 30; y += 1) for (let x = 16; x <= 30; x += 1) w.discover(w.index(x, y, z));
  }
  w.pathing.connectivity.rebuildDirty();
  const hall = w.index(21, 24, hallZ), room = w.index(23, 23, hallZ + 3);
  return { w, column, hall, room, hallZ };
}

function miner(w: TestWorld, at: TileIndex): EntityId {
  const id = w.spawnDwarf({ at, skills: { mining: 5 } });
  w.setLabor(id, 'mining');
  const pick = w.spawnItem('pick', 'iron', at);
  w.game.world.services.items!.attachToCarrier(pick, id);
  w.game.world.entities.add(id, C.Worker, { ...w.game.world.entities.get(id, C.Worker)!, toolId: pick });
  return id;
}

function extraStands(w: TestWorld, kind: Designation, tile: TileIndex): readonly TileIndex[] {
  const producer = (w.game.world.scheduler.byId('03') as TerrainSystem).producer!;
  return producer.extraStandTiles({ key: jobKey(kind, tile), target: { kind: 'tile', ref: tile }, data: { designation: kind } } as unknown as Job);
}

describe('T-887 a stairwell is carved from the bottom up', () => {
  it('up/down stairs through two levels of rock and down stairs in the floor above, each from the stair below: the hall joins the room', () => {
    const { w, column, hall, room, hallZ } = shutHall('t887-bottom-up');
    miner(w, hall);
    expect(w.reachable(hall, room)).toBe(false);
    // The stairs tool's column: up/down stairs in the rock, down stairs in the room's floor.
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'stairs_updown', tiles: [column(hallZ + 1), column(hallZ + 2)], priority: 1 } as never).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'stairs_down', tiles: [column(hallZ + 3)], priority: 1 } as never).ok).toBe(true);
    // Only the lowest stands on a stair yet; the others wait for theirs.
    expect(extraStands(w, Designation.StairsUpDown, column(hallZ + 1))).toEqual([column(hallZ)]);
    expect(extraStands(w, Designation.StairsUpDown, column(hallZ + 2))).toEqual([]);
    w.until((t) => t.map.kindAt(column(hallZ + 3)) === TileKind.StairsDown, 6000);
    expect(w.map.kindAt(column(hallZ + 1))).toBe(TileKind.StairsUpDown);
    expect(w.map.kindAt(column(hallZ + 2))).toBe(TileKind.StairsUpDown);
    expect(w.map.kindAt(column(hallZ + 3))).toBe(TileKind.StairsDown);
    w.pathing.connectivity.rebuildDirty();
    expect(w.reachable(hall, room)).toBe(true);
    const jobs = w.readers.of<JobsReader>('11');
    for (const z of [1, 2]) expect(jobs.byKey(jobKey(Designation.StairsUpDown, column(hallZ + z)))).toBeUndefined();
  });

  it('the designation reach of 24 works the same column through in thought: nothing is out of reach', () => {
    const { w, column, hall, hallZ } = shutHall('t887-reach');
    miner(w, hall);
    const pathing = w.readers.pathing;
    const home = pathing.labelOf(hall, 'walker');
    const probe = {
      reached: (i: TileIndex) => pathing.labelOf(i, 'walker') === home,
      passable: (i: TileIndex) => pathing.passable(i, 'walker'),
      cornerBlocks: (i: TileIndex) => pathing.cornerBlocks(i, 'walker'),
    };
    const batch = [
      { type: 'Designate', kind: 'stairs_updown', tiles: [column(hallZ + 1), column(hallZ + 2)] },
      { type: 'Designate', kind: 'stairs_down', tiles: [column(hallZ + 3)] },
    ] as unknown as Command[];
    expect(batchReach(w.readers.map, probe, batch)).toEqual({ unreachable: [], total: 3 });
    // Up stairs lead nowhere down, so a column of them over the hall's stair is still out of reach.
    const ups = [{ type: 'Designate', kind: 'stairs_up', tiles: [column(hallZ + 1)] }] as unknown as Command[];
    expect(batchReach(w.readers.map, probe, ups).unreachable).toEqual([column(hallZ + 1)]);
  });

  it('a stairwell dug from the top has no stair below the tile being carved: its stand tiles are as before', () => {
    const { w, column, hallZ } = shutHall('t887-top-down');
    // A shaft from the room down: down stairs in the room's floor, up/down stairs in the rock under it.
    w.carve(column(hallZ + 3), TileKind.StairsDown);
    expect(extraStands(w, Designation.StairsUpDown, column(hallZ + 2))).toEqual([column(hallZ + 3)]);
    // The tile under it is rock, not a stair: no stand below.
    w.carve(column(hallZ), TileKind.Floor);
    expect(extraStands(w, Designation.StairsUpDown, column(hallZ + 1))).toEqual([]);
    expect(extraStands(w, Designation.StairsDown, w.index(23, 23, hallZ + 3))).toEqual([]);
    // Up stairs are carved only from beside or from above, whatever lies below.
    w.carve(column(hallZ), TileKind.StairsUpDown);
    expect(extraStands(w, Designation.StairsUp, column(hallZ + 1))).toEqual([]);
  });
});
