/**
 * T-883: a civilian outside a gate the alert has locked found, by 19's door-counting search, the halls
 * beneath its feet: the search steps between face neighbours, down through the open ground's floor into
 * a dug room, and on through a door there. Nothing a walker could reach, but it was the dwarf's shelter
 * tile: the dwarf stood outside the locked gate "Retreating" toward it for a day, neither sheltered nor
 * counted among those with no shelter, until the raid came. A tile the search finds is a shelter only
 * when a walker reaches it (19 § Hearth alert retreat, step 2).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { TestWorld } from '../../scenarios/test-world';

const z = FLAT_TEST_SURFACE_Z;

/**
 * A wall across the map at y = 20 with a door locked by hand at (40, 20), a walled indoor room north of
 * it, and south of it, under the open ground, a cellar with a door across it at (40, 23) and no stair:
 * its north half lies under rock (y 21 to 23), so the search comes to it only through that door. One
 * dwarf stands on the open ground over the cellar's south half.
 */
function shutOut(seed: string): { w: TestWorld; id: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  const terrain = w.game.world.services.terrain;
  for (let x = 0; x < w.map.w; x += 1) if (x !== 40) terrain.setKind(w.index(x, 20, z), TileKind.Wall, granite);
  for (let x = 33; x <= 47; x += 1) terrain.setKind(w.index(x, 13, z), TileKind.Wall, granite);
  for (let y = 14; y < 20; y += 1) {
    terrain.setKind(w.index(33, y, z), TileKind.Wall, granite);
    terrain.setKind(w.index(47, y, z), TileKind.Wall, granite);
    for (let x = 34; x < 47; x += 1) terrain.setFlag(w.index(x, y, z), TileFlag.Outdoor, false);
  }
  const gate = w.build('door', w.index(40, 20, z), 'oak');
  expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: gate, mode: 'locked' }).ok).toBe(true);
  for (let y = 21; y <= 28; y += 1) for (let x = 36; x <= 44; x += 1) w.discover(w.index(x, y, z - 1));
  for (let y = 22; y <= 27; y += 1) for (let x = 38; x <= 42; x += 1) terrain.setKind(w.index(x, y, z - 1), TileKind.Floor, granite);
  for (let x = 37; x <= 43; x += 1) {
    terrain.setKind(w.index(x, 23, z - 1), TileKind.Wall, granite);
    for (const y of [21, 22, 23]) terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
  }
  terrain.setKind(w.index(40, 23, z - 1), TileKind.Floor, granite);
  w.build('door', w.index(40, 23, z - 1), 'oak');
  const id = w.spawnDwarf({ at: w.index(40, 25, z), name: 'Liv Outside' });
  for (const n of ['thirst', 'hunger', 'rest'] as const) w.setNeed(id, n, 0);
  return { w, id };
}

describe('T-883 a shelter the search finds is one a walker reaches', () => {
  it('outside a locked gate over a cellar behind a door: no shelter, so it works as with none instead of standing at the gate', () => {
    const { w, id } = shutOut('t883-cellar');
    w.step(2);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(1);
    expect(w.readers.of<{ retreatTile(id: EntityId): number }>('19').retreatTile(id), 'the cellar is no shelter').toBe(-1);
    w.step(100);
    expect(w.readers.of<DwarvesReader>('10').unsheltered(), 'counted with those with no shelter').toEqual([id]);
    expect(w.game.world.entities.get(id, C.Brain)?.behavior).not.toBe('retreat');
  });

  it('with a stair down into the cellar, it shelters there behind the door', () => {
    const { w, id } = shutOut('t883-cellar-stair');
    w.carve(w.index(40, 27, z), TileKind.StairsDown);
    w.carve(w.index(40, 27, z - 1), TileKind.StairsUp);
    w.step(2);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(1);
    const tile = w.readers.of<{ retreatTile(id: EntityId): number }>('19').retreatTile(id);
    expect(tile).toBeGreaterThanOrEqual(0);
    expect([w.map.zOf(tile) - z, w.map.yOf(tile) < 23], 'in the cellar, north of its door').toEqual([-1, true]);
    expect(w.readers.of<DwarvesReader>('10').unsheltered()).toEqual([]);
  });
});
