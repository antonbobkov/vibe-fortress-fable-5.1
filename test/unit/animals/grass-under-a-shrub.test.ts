/**
 * `08` § Pastures and feeding, *Grazing shrubs*: the shrubs of a cavern stand on its grass, and none of them is
 * grazing. A cave ox on such a tile ate the grass, but 07 was told of a grazed shrub: the grass was never gone, so
 * one tile fed the herd for good, and the shrub, set growing again at every bite, was never ripe for gathering.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { PlantsReader } from '@systems/plants';
import { TestWorld } from '../../scenarios/test-world';

describe('grass under a shrub', () => {
  function pasture(seed: string): { w: TestWorld; patch: TileIndex; ox: EntityId } {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const world = w.game.world;
    const tiles: TileIndex[] = [];
    for (let y = 60; y < 64; y += 1) for (let x = 60; x < 64; x += 1) tiles.push(w.index(x, y, Z));
    // One tile has grass, and a patch of cavewheat stands on it.
    for (const t of tiles) world.services.terrain.setFlag(t, TileFlag.Grass, false);
    const patch = tiles[5] as TileIndex;
    world.services.terrain.setKind(patch, TileKind.Shrub, w.game.registry.table('materials').index('cavewheat_patch'));
    world.services.terrain.setFlag(patch, TileFlag.Grass, true);
    const zone = w.zone('pasture', tiles);
    const ox = w.spawnTame('cave_ox', tiles[10] as TileIndex);
    expect(world.applyCommand({ type: 'AssignPasture', animalId: ox, zoneId: zone }).ok).toBe(true);
    world.entities.add(ox, C.Tame, { ...world.entities.get(ox, C.Tame)!, condition: 80 });
    return { w, patch, ox };
  }

  it('is eaten once, and the shrub stands ripe as it was', () => {
    const { w, patch, ox } = pasture('grass-under-a-shrub');
    const { map, entities } = w.game.world;
    w.until(() => (entities.get(ox, C.Tame)?.condition ?? 100) < 80, 3000);
    w.step(60);
    expect(map.hasFlag(patch, TileFlag.Grass)).toBe(false);
    expect(map.kindAt(patch)).toBe(TileKind.Shrub);
    expect(w.readers.of<PlantsReader>('07').shrubReady(patch)).toBe(true);
    w.step(1200);
    const eaten = w.events('GrassGrazed').filter((e) => e['tile'] === patch).length + w.events('ShrubGrazed').filter((e) => e['tile'] === patch).length;
    expect(eaten).toBe(1);
  });
});
