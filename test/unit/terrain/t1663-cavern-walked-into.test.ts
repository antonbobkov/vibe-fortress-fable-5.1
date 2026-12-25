/**
 * T-1663 (`03` § Discovery): a cavern first seen over a lake is open once a walker comes to any ground of it, though the
 * lake's bed is never walked on and the ground lies a level under the band; and a room dug in the band opens nothing.
 */
import { describe, expect, it } from 'vitest';
import { CAVERN_2_Z_MAX, CAVERN_2_Z_MIN, TICKS_PER_HOUR } from '@core/constants';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { TerrainReader } from '@systems/terrain';
import { TestWorld } from '../../scenarios/test-world';

const TOP = CAVERN_2_Z_MAX;
const GROUND = CAVERN_2_Z_MIN - 1;

describe('T-1663 a cavern that dwarves walk about in', () => {
  it('is told open once, where the stair comes down, and not for a room in the band', () => {
    const w = new TestWorld({ seed: 't1663', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const floor = (i: TileIndex): void => { w.carve(i, TileKind.Floor); w.discover(i); };
    // The cavern: air over the band, ground one level under it, and a lake's bed one level lower at x 30 to 34.
    for (let x = 30; x <= 44; x += 1) for (let y = 10; y <= 16; y += 1) {
      for (let z = CAVERN_2_Z_MIN; z <= TOP; z += 1) w.carve(w.index(x, y, z), TileKind.Open);
      if (x > 34) w.carve(w.index(x, y, GROUND), TileKind.Floor);
      else {
        w.carve(w.index(x, y, GROUND), TileKind.Open);
        w.carve(w.index(x, y, GROUND - 1), TileKind.Floor);
        w.setFluid(w.index(x, y, GROUND - 1), 7);
      }
    }
    // The hall's gallery on the level over it, and a shaft down past the cavern's east wall that does not meet it yet.
    for (let x = 26; x <= 46; x += 1) floor(w.index(x, 18, TOP + 1));
    floor(w.index(32, 17, TOP + 1));
    w.carve(w.index(46, 18, TOP + 1), TileKind.StairsDown);
    for (let z = GROUND + 1; z <= TOP; z += 1) w.carve(w.index(46, 18, z), TileKind.StairsUpDown);
    w.carve(w.index(46, 18, GROUND), TileKind.StairsUp);
    // A room of our own in the band.
    for (let x = 48; x <= 52; x += 1) floor(w.index(x, 18, TOP - 1));
    w.carve(w.index(47, 18, TOP - 1), TileKind.Floor);
    w.step(1);
    const at = w.index(32, 18, TOP + 1);
    const miner = w.spawnDwarf({ at, skills: { mining: 10 } });
    const pick = w.spawnItem('pick', 'iron', at);
    w.game.world.services.items!.attachToCarrier(pick, miner);
    w.game.world.entities.add(miner, C.Worker, { ...w.game.world.entities.get(miner, C.Worker)!, toolId: pick });
    w.setLabor(miner, 'mining');
    const glimpse = w.index(32, 16, TOP + 1);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [glimpse], kind: 'dig' })).toMatchObject({ ok: true });
    w.until(() => w.events('CavernBreached').length > 0, 5000);
    expect(w.events('CavernBreached')).toMatchObject([{ cavern: 2, open: false }]);
    w.step(3 * TICKS_PER_HOUR);
    const terrain = w.readers.of<TerrainReader>('03');
    expect(w.events('CavernOpened')).toEqual([]);
    expect(terrain.cavernOpen(2)).toBe(false);
    // The last rock between the stair's foot and the cavern's ground is gone, by whatever hand.
    w.carve(w.index(45, 17, GROUND), TileKind.Floor);
    w.carve(w.index(45, 18, GROUND), TileKind.Floor);
    w.carve(w.index(45, 16, GROUND), TileKind.Floor);
    w.step(2 * TICKS_PER_HOUR);
    expect(w.events('CavernOpened')).toEqual([expect.objectContaining({ cavern: 2 })]);
    expect(w.map.unpack(w.events('CavernOpened')[0]!['tile'] as number)).toMatchObject({ x: 44, y: 16, z: GROUND });
    expect(terrain.cavernOpen(2)).toBe(true);
    w.step(3 * TICKS_PER_HOUR);
    expect(w.events('CavernOpened')).toHaveLength(1);
  });
});
