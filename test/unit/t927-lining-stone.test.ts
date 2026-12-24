import { describe, expect, it } from 'vitest';
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { liningStone } from '../scenarios/three_years_fortress';

/**
 * T-927: the three-year script built the soil lining's walls of any material (`materialChoice: 0`),
 * so a builder took the nearest log, and a goblin powder charge at a gate door lit those walls a level
 * down (03 § Blasting: every burnable tile in the blast's shape and the ring of 1 around it) and they
 * burnt to floors, gaps for a sapper. The lining's walls are now of the stone most found near the
 * wall (`liningStone`), never of logs; of any material only when no stone is in reach.
 */

const Z = 32;

describe('T-927 the soil lining is walled of stone', () => {
  it('chooses the stone most found near the wall, flux aside, and the wall is built of it though a log lies nearer', () => {
    const w = new TestWorld({ seed: 't927-lining', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const materials = w.game.registry.table('materials');
    const wall = w.index(40, 20, Z);
    expect(liningStone(w, wall), 'no stone in reach: any material').toBe(0);
    const log = w.spawnItem('log', 'oak', w.index(41, 20, Z));
    w.spawnItem('raw_stone', 'limestone', w.index(42, 20, Z), 5);
    w.spawnItem('raw_stone', 'granite', w.index(48, 20, Z));
    w.spawnItem('raw_stone', 'granite', w.index(48, 21, Z));
    w.spawnItem('raw_stone', 'basalt', w.index(49, 21, Z));
    w.step(1);
    // Limestone is a flux stone, kept for the smelter; granite is the most found.
    expect(liningStone(w, wall)).toBe(materials.index('granite'));

    w.spawnDwarf({ at: w.index(40, 22, Z) });
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: wall, orientation: 0, materialChoice: liningStone(w, wall) } as never).ok).toBe(true);
    const id = w.readers.of<BuildingsReader>('14').at(wall);
    w.until((x) => x.events('BuildingCompleted').some((e) => e['id'] === id), 4000);
    expect(w.map.kindAt(wall)).toBe(TileKind.Wall);
    expect(w.map.hasFlag(wall, TileFlag.Constructed)).toBe(true);
    expect(w.map.materialAt(wall), 'a stone wall, which a blast does not light').toBe(materials.index('granite'));
    expect(w.game.world.entities.alive(log), 'the nearer log is left').toBe(true);
  }, 60_000);
});
