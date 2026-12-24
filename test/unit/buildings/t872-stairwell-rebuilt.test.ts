/**
 * T-872: a stairwell whose upper levels a blast opened is built again. A cube standing on the level
 * below the surface (a goblin charge in a sapper's tunnel beside a gatehouse's stair) opens the
 * stair's top and leaves its lowest level a stair down (03 § Blasting). Nothing could be placed on
 * that open top: a floor there holds a building, which no stair is carved under, and a down stair
 * wanted a floor over open space. A down or up/down stair now goes on an open tile over a stair
 * (14 § Constructions), and the stair under it is re-carved to lead both ways, its miner standing
 * on the stair built over it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { BuildingsReader } from '@systems/buildings';
import { onRuleHolds } from '@systems/buildings/constructions';
import type { TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../../scenarios/test-world';

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

describe('T-872 a stairwell a blast opened is built again', () => {
  it('a down stair goes on the open top over the stair the blast left, and the stair under it is re-carved', () => {
    const w = new TestWorld({ seed: 't872-stairwell', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const granite = w.game.registry.table('materials').index('granite');
    // The gatehouse's stair: down from the surface, up/down below it, up into a hall two levels down.
    const top = w.index(24, 24, Z), mid = w.index(24, 24, Z - 1), foot = w.index(24, 24, Z - 2);
    w.digRoom(20, 22, Z - 2, 5, 5);
    w.carve(top, TileKind.StairsDown, granite);
    w.carve(mid, TileKind.StairsUpDown, granite);
    w.carve(foot, TileKind.StairsUp, granite);
    // A sapper's tunnel beside the shaft, one level under the surface.
    const tunnel = w.index(25, 24, Z - 1);
    w.carve(tunnel, TileKind.Floor, granite);
    for (let z = Z - 2; z <= Z + 1; z += 1) {
      for (let y = 20; y <= 28; y += 1) for (let x = 18; x <= 28; x += 1) w.discover(w.index(x, y, z));
    }
    const outside = w.index(21, 24, Z), hall = w.index(21, 23, Z - 2);
    w.pathing.connectivity.rebuildDirty();
    expect(w.reachable(outside, hall)).toBe(true);

    // A goblin charge of one keg in the tunnel: a 3×3×3 cube standing on its level.
    const terrain = w.game.world.scheduler.byId('03') as TerrainSystem;
    terrain.core.blast({ centre: tunnel, shape: { kind: 'cube' }, strength: 1, cause: 'hostile', byId: 0 }, ctxOf(w));
    w.step(1);
    expect(w.map.kindAt(top)).toBe(TileKind.Open);
    expect(w.map.kindAt(mid)).toBe(TileKind.StairsDown);
    w.pathing.connectivity.rebuildDirty();
    expect(w.reachable(outside, hall)).toBe(false);

    // The open top takes a down stair (and an up/down one); an open tile over no stair does not.
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.ghost('stairs_down', top, 0).reason).toBeNull();
    expect(buildings.ghost('stairs_updown', top, 0).reason).toBeNull();
    expect(onRuleHolds(w.map, 'floor_over_open', w.index(23, 24, Z))).toBe(false);
    expect(onRuleHolds(w.map, 'floor_over_open', w.index(24, 24, Z + 1))).toBe(false);

    // A player floors the pit beside it and builds the stair; a miner re-carves the stair below,
    // standing on the stair built over it.
    w.build('floor', w.index(23, 24, Z), 'granite');
    w.build('floor', w.index(22, 24, Z), 'granite');
    w.build('stairs_down', top, 'granite');
    expect(w.map.kindAt(top)).toBe(TileKind.StairsDown);
    const miner = w.spawnDwarf({ at: outside, skills: { mining: 5 } });
    w.setLabor(miner, 'mining');
    const pick = w.spawnItem('pick', 'iron', outside);
    w.game.world.services.items!.attachToCarrier(pick, miner);
    w.game.world.entities.add(miner, C.Worker, { ...w.game.world.entities.get(miner, C.Worker)!, toolId: pick });
    w.pathing.connectivity.rebuildDirty();
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'stairs_updown', tiles: [mid], priority: 1 } as never).ok).toBe(true);
    w.until((t) => t.map.kindAt(mid) === TileKind.StairsUpDown, 6000);
    w.pathing.connectivity.rebuildDirty();
    expect(w.reachable(outside, hall)).toBe(true);
  });
});
