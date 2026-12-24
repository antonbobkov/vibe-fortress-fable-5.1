/** T-1561: a dwarf finishes a building that shuts its tiles from the side that keeps the way home. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';

/**
 * A walled tomb 3 wide and 4 deep, open at the north side's middle, a hearth north of it, and `dwarves` at its deep
 * end with what `type` is made of. `type` is planned on every tile of the second row; stepped until all stand.
 */
function tomb(type: string, item: string, dwarves: number): { w: TestWorld; out: boolean[] } {
  const w = new TestWorld({ seed: `t1561-${type}-${dwarves}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 39; y <= 44; y += 1) for (let x = 39; x <= 43; x += 1) {
    if ((x === 39 || x === 43 || y === 39 || y === 44) && !(x === 41 && y === 39)) w.carve(w.index(x, y, Z), TileKind.Wall);
  }
  w.build('hearth', w.index(41, 34, Z), 'granite');
  const ids = Array.from({ length: dwarves }, (_, k) => w.spawnDwarf({ at: w.index(40 + k, 43, Z) }));
  const sites = [40, 41, 42].map((x) => {
    w.spawnItem(item, 'granite', w.index(x, 42, Z));
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: type, origin: w.index(x, 41, Z), orientation: 0, materialChoice: 0 }).ok).toBe(true);
    return (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
  });
  const buildings = w.readers.of<BuildingsReader>('14');
  w.until(() => sites.every((id) => buildings.get(id)?.state === 'built'), 6000);
  w.step(1);
  const door = w.index(41, 39, Z);
  return { w, out: ids.map((id) => w.readers.pathing.reachable(w.game.movement.tileOf(id), door, 'walker')) };
}

describe('T-1561 a builder does not shut itself in', () => {
  it.each([['coffin', 'coffin'], ['statue', 'statue'], ['wall', 'stone_block']])('a row of %s across a tomb is finished from its door side', (type, item) => {
    expect(tomb(type, item, 1).out).toEqual([true]);
  });

  it('two dwarves at the last two coffins of a row both end outside', () => {
    expect(tomb('coffin', 'coffin', 2).out).toEqual([true, true]);
  });
});
