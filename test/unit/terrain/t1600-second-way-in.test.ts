/**
 * T-1600, T-1766 (`03` § Discovery): a cavern is open where a walk from the hall comes to its own ground. A shelf up its
 * wall is a sight and no way in; the way in is told at the dug tile, wherever it is dug; a wall across it shuts the cavern
 * again, which the reader says and no line does; and a pick that opens it once more is told once more.
 */
import { describe, expect, it } from 'vitest';
import { CAVERN_1_Z_MIN, TICKS_PER_HOUR } from '@core/constants';
import { C } from '@core/components';
import type { TerrainReader } from '@systems/terrain';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';
import { cavernRoom } from './cavern-room';

/** The level of the first cavern's ground, and of a gallery dug to it. */
const Z = CAVERN_1_Z_MIN - 1;

function hall(): { w: TestWorld; terrain: TerrainReader; dig: (x: number, y: number, z?: number) => void } {
  const w = new TestWorld({ seed: 't1600', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const floor = (x: number, y: number, z: number): TileIndex => { const i = w.index(x, y, z); w.carve(i, TileKind.Floor); w.discover(i); return i; };
  // The gallery at the depth of the ground, and a stair to a second one two levels higher.
  for (let x = 20; x <= 24; x += 1) { floor(x, 10, Z); floor(x, 10, Z + 2); }
  w.carve(w.index(20, 10, Z), TileKind.StairsUp);
  w.carve(w.index(20, 10, Z + 1), TileKind.StairsUpDown);
  w.carve(w.index(20, 10, Z + 2), TileKind.StairsDown);
  // The cavern: its ground west of the gallery behind a wall at x 19, and past the upper gallery's east end a shelf of four tiles.
  cavernRoom(w, 1, 12, 18, 8, 13);
  for (let x = 26; x <= 29; x += 1) w.carve(w.index(x, 10, Z + 2), TileKind.Floor);
  w.step(1);
  const miner = w.spawnDwarf({ at: w.index(22, 10, Z), skills: { mining: 10 } });
  const pick = w.spawnItem('pick', 'iron', w.index(22, 10, Z));
  w.game.world.services.items!.attachToCarrier(pick, miner);
  w.game.world.entities.add(miner, C.Worker, { ...w.game.world.entities.get(miner, C.Worker)!, toolId: pick });
  w.setLabor(miner, 'mining');
  return {
    w, terrain: w.readers.of<TerrainReader>('03'),
    dig: (x, y, z = Z) => {
      const tile = w.index(x, y, z);
      expect(w.game.world.applyCommand({ type: 'Designate', tiles: [tile], kind: 'dig' })).toMatchObject({ ok: true });
      w.until(() => w.map.kindAt(tile) === TileKind.Floor, 5_000);
      w.step(2);
    },
  };
}

describe('T-1766 a cavern open and shut', () => {
  it('is not open at a shelf, and is told open at the tile that lets a walker onto its ground', () => {
    const { w, terrain, dig } = hall();
    dig(25, 10, Z + 2);
    expect(w.events('CavernBreached')).toMatchObject([{ cavern: 1, open: false }]);
    w.step(2 * TICKS_PER_HOUR);
    expect(w.events('CavernOpened')).toEqual([]);
    expect(terrain.cavernOpen(1)).toBe(false);
    expect(terrain.cavernEntered(1)).toBe(false);
    dig(19, 10);
    expect(w.events('CavernOpened')).toMatchObject([{ cavern: 1, tile: w.index(19, 10, Z) }]);
    expect(terrain.cavernWay(1)).toBe(w.index(19, 10, Z));
    // The way made wider is no news.
    dig(19, 11);
    w.step(2 * TICKS_PER_HOUR);
    expect(w.events('CavernOpened')).toHaveLength(1);
    expect(w.events('CavernBreached')).toHaveLength(1);
  });

  it('is shut by a wall across the way, says who is cut off, and is told again when a pick opens it', () => {
    const { w, terrain, dig } = hall();
    dig(19, 10);
    expect(w.events('CavernBreached')).toMatchObject([{ cavern: 1, open: true }]);
    expect(terrain.cavernOpen(1)).toBe(true);
    // Two more of the hall, so that the one who goes out is not most of it.
    w.spawnDwarf({ at: w.index(23, 10, Z) });
    w.spawnDwarf({ at: w.index(24, 10, Z) });
    const out = w.spawnDwarf({ at: w.index(14, 10, Z) });
    w.carve(w.index(19, 10, Z), TileKind.Wall);
    w.step(1);
    w.step(1);
    expect(terrain.cavernOpen(1)).toBe(false);
    expect(terrain.cavernEntered(1)).toBe(true);
    expect(terrain.cavernStranded(1)).toEqual([out]);
    w.step(2 * TICKS_PER_HOUR);
    expect(w.events('CavernOpened')).toEqual([]);
    // Across the corner past the wall nobody steps: still shut.
    dig(19, 9);
    expect(terrain.cavernOpen(1)).toBe(false);
    dig(20, 9);
    expect(w.events('CavernOpened')).toMatchObject([{ cavern: 1, tile: w.index(20, 9, Z) }]);
    expect(terrain.cavernStranded(1)).toEqual([]);
  });

  it('plays the same whether a screen asks after it or not', () => {
    const play = (asked: boolean): string => {
      const { w, terrain, dig } = hall();
      const apart = w.index(40, 40, Z);
      w.carve(apart, TileKind.Floor);
      dig(19, 10);
      w.until(() => w.tick % TICKS_PER_HOUR === 0, 2 * TICKS_PER_HOUR);
      if (asked) expect(terrain.cavernOpen(1)).toBe(true);
      // The whole hall is elsewhere before the hourly look: what the screen was told a moment ago no longer holds.
      for (const id of w.game.world.entities.with(C.Skills)) w.game.world.services.movement!.teleport(id, apart);
      w.step(1);
      return w.hash();
    };
    expect(play(true)).toBe(play(false));
  });
});
