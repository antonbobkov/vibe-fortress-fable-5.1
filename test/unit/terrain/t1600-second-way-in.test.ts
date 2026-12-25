/**
 * T-1600: a cavern seen past rock and not open is told open wherever a dig first lets a walker in
 * (`03` § Discovery), once, at the dug tile, and not for a dig that opens only the fortress's own rock.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { TerrainReader } from '@systems/terrain';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

/** A level of cavern 1's band (03 § Caverns). */
const Z = 19;

function hall(): { w: TestWorld; dig: (x: number, y: number) => void } {
  const w = new TestWorld({ seed: 't1600', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 20; x <= 24; x += 1) w.discover(carve(w, x, 10));
  // One pocket of the cavern touches the first dig at a corner; the other lies past the hall's west wall.
  carve(w, 25, 12);
  carve(w, 26, 12);
  for (let x = 16; x <= 18; x += 1) carve(w, x, 10);
  w.step(1);
  const miner = w.spawnDwarf({ at: w.index(22, 10, Z), skills: { mining: 10 } });
  const pick = w.spawnItem('pick', 'iron', w.index(22, 10, Z));
  w.game.world.services.items!.attachToCarrier(pick, miner);
  w.game.world.entities.add(miner, C.Worker, { ...w.game.world.entities.get(miner, C.Worker)!, toolId: pick });
  w.setLabor(miner, 'mining');
  return {
    w,
    dig: (x, y) => {
      const tile = w.index(x, y, Z);
      expect(w.game.world.applyCommand({ type: 'Designate', tiles: [tile], kind: 'dig' })).toMatchObject({ ok: true });
      w.until(() => w.map.kindAt(tile) === TileKind.Floor, 5_000);
      w.step(2);
    },
  };
}

function carve(w: TestWorld, x: number, y: number): TileIndex {
  const i = w.index(x, y, Z);
  w.carve(i, TileKind.Floor);
  return i;
}

describe('T-1600 a second way into a cavern already seen', () => {
  it('says once that the cavern is open, at the tile dug', () => {
    const { w, dig } = hall();
    const terrain = w.readers.of<TerrainReader>('03');
    dig(24, 11);
    expect(w.events('CavernBreached')).toMatchObject([{ cavern: 1, open: false }]);
    // A dig in the hall's own rock, in the cavern's band: still not open.
    dig(22, 9);
    expect(w.events('CavernOpened')).toEqual([]);
    expect(terrain.cavernOpen(1)).toBe(false);
    dig(19, 10);
    expect(w.events('CavernOpened')).toMatchObject([{ cavern: 1, tile: w.index(19, 10, Z) }]);
    expect(terrain.cavernOpen(1)).toBe(true);
    // The way made wider, and the first corner dug open too, are no news.
    dig(18, 9);
    dig(24, 12);
    expect(w.events('CavernOpened')).toHaveLength(1);
    expect(w.events('CavernBreached')).toHaveLength(1);
  });
});
