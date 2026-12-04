/**
 * T-885: a stairwell a blast opened across two levels, with nothing left to stand on beside it, is
 * built again from below. A great charge (5×5×3) set off one level above a hall, two tiles beside
 * the gate's stair, leaves the shaft's level of the charge a stair down (03 § Blasting: the lowest
 * level keeps its way down) and opens the two levels above it, and every tile beside them. A down
 * or up/down stair goes on an open tile over a stair (14 § Constructions), and its builder may
 * stand on the stair under it, reaching up: so the shaft is built again level by level from the
 * halls, the stair under each re-carved to lead both ways.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { BLAST_GREAT_KEGS } from '@systems/terrain/constants';
import type { TerrainSystem } from '@systems/terrain';
import { C } from '@core/components';
import { TestWorld } from '../../scenarios/test-world';

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

/** The gate's stair from the surface (Z) to a hall four levels down, a tunnel beside it a level over the hall, then the great charge in the tunnel. */
function blownShaft(seed: string): { w: TestWorld; column: (z: number) => TileIndex; hall: TileIndex; outside: TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  const column = (z: number): TileIndex => w.index(24, 24, z);
  const hallZ = Z - 4;
  w.digRoom(18, 22, hallZ, 6, 5);
  w.carve(column(Z), TileKind.StairsDown, granite);
  for (let z = Z - 1; z > hallZ; z -= 1) w.carve(column(z), TileKind.StairsUpDown, granite);
  w.carve(column(hallZ), TileKind.StairsUp, granite);
  const loiter = w.index(26, 24, hallZ + 1);
  w.carve(w.index(25, 24, hallZ + 1), TileKind.Floor, granite);
  w.carve(loiter, TileKind.Floor, granite);
  for (let z = hallZ - 1; z <= Z + 1; z += 1) {
    for (let y = 18; y <= 30; y += 1) for (let x = 14; x <= 32; x += 1) w.discover(w.index(x, y, z));
  }
  const outside = w.index(21, 24, Z), hall = w.index(20, 24, hallZ);
  w.pathing.connectivity.rebuildDirty();
  expect(w.reachable(outside, hall)).toBe(true);
  const terrain = w.game.world.scheduler.byId('03') as TerrainSystem;
  terrain.core.blast({ centre: loiter, shape: { kind: 'cube' }, strength: BLAST_GREAT_KEGS, cause: 'fire', byId: 0 }, ctxOf(w));
  w.step(1);
  w.pathing.connectivity.rebuildDirty();
  return { w, column, hall, outside };
}

function builder(w: TestWorld, at: TileIndex): EntityId {
  const id = w.spawnDwarf({ at, skills: { building: 5, mining: 5 } });
  w.setLabor(id, 'construction');
  w.setLabor(id, 'mining');
  const pick = w.spawnItem('pick', 'iron', at);
  w.game.world.services.items!.attachToCarrier(pick, id);
  w.game.world.entities.add(id, C.Worker, { ...w.game.world.entities.get(id, C.Worker)!, toolId: pick });
  return id;
}

describe('T-885 a stairwell blown open across two levels is built again from below', () => {
  it('the blast leaves the shaft a stair down under two open levels, with no floor beside them', () => {
    const { w, column, hall, outside } = blownShaft('t885-blown');
    const hallZ = Z - 4;
    expect(w.map.kindAt(column(hallZ + 1))).toBe(TileKind.StairsDown);
    expect(w.map.kindAt(column(hallZ + 2))).toBe(TileKind.Open);
    expect(w.map.kindAt(column(hallZ + 3))).toBe(TileKind.Open);
    expect(w.map.kindAt(column(Z))).toBe(TileKind.StairsDown);
    expect(w.reachable(outside, hall)).toBe(false);
    for (const n of w.map.neighbors8(column(hallZ + 2))) expect(w.readers.pathing.passable(n, 'walker')).toBe(false);
  });

  it('a stair over the stair below is built by a dwarf standing on that stair, and the shaft joins the halls to the gate again', () => {
    const { w, column, hall, outside } = blownShaft('t885-rebuilt');
    const hallZ = Z - 4;
    const buildings = w.readers.of<BuildingsReader>('14');
    builder(w, hall);
    w.spawnItem('stone_block', 'granite', w.index(19, 23, hallZ), 4);

    // The level over the stair down: placed, and built from the stair under it.
    const lower = column(hallZ + 2);
    expect(buildings.ghost('stairs_updown', lower, 0).reason).toBeNull();
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'stairs_updown', origin: lower, orientation: 0, materialChoice: 0 } as never).ok).toBe(true);
    w.until((t) => t.map.kindAt(lower) === TileKind.StairsUpDown, 4000);
    expect(w.map.kindAt(lower)).toBe(TileKind.StairsUpDown);

    // The stair down under it is re-carved to lead both ways; then the next level is built from it.
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'stairs_updown', tiles: [column(hallZ + 1)], priority: 1 } as never).ok).toBe(true);
    w.until((t) => t.map.kindAt(column(hallZ + 1)) === TileKind.StairsUpDown, 4000);
    expect(w.map.kindAt(column(hallZ + 1))).toBe(TileKind.StairsUpDown);
    w.pathing.connectivity.rebuildDirty();
    const upper = column(hallZ + 3);
    expect(buildings.ghost('stairs_updown', upper, 0).reason).toBeNull();
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'stairs_updown', origin: upper, orientation: 0, materialChoice: 0 } as never).ok).toBe(true);
    w.until((t) => t.map.kindAt(upper) === TileKind.StairsUpDown, 4000);
    expect(w.map.kindAt(upper)).toBe(TileKind.StairsUpDown);
    w.pathing.connectivity.rebuildDirty();
    expect(w.reachable(hall, outside)).toBe(true);
  });
});
