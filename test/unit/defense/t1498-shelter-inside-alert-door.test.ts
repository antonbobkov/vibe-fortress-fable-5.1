/**
 * Play-test 32: eight dwarves stood on one tile on the cavern side of a locked cavern door for a Hearth
 * alert's four days. An archer had come down the stair and shot into the hall from end to end, and the
 * search for a tile "behind a door" (19 § Hearth alert retreat, step 2) led every dwarf out through the
 * `lock_on_alert` cavern door, which then locked behind them. A shelter is never farther out from the
 * hearth than the dwarf, counted in the alert's doors, and a hall with no tile for a dwarf sends it to a
 * room beside it, each to a tile of its own.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DefenseReader } from '@systems/defense';
import { retreatTile } from '@systems/defense/retreat';
import { TestWorld } from '../../scenarios/test-world';

const z = FLAT_TEST_SURFACE_Z;

/**
 * Indoors, west to east: the hearth hall (x 21 to 27, y 20 to 26); an open way at (28, 23) into a side
 * room (x 29 to 31); and south of the hall a `lock_on_alert` door at (24, 27) to a cavern (y 28 to 34).
 */
function fort(seed: string): { w: TestWorld; hall: TileIndex[]; inCavern: (t: TileIndex) => boolean; inSide: (t: TileIndex) => boolean } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  const terrain = w.game.world.services.terrain;
  const open = (x: number, y: number): boolean => (x >= 21 && x <= 27 && y >= 20 && y <= 26) || (x === 28 && y === 23) ||
    (x >= 29 && x <= 31 && y >= 20 && y <= 26) || (x === 24 && y === 27) || (x >= 21 && x <= 31 && y >= 28 && y <= 34);
  for (let y = 19; y <= 35; y += 1) for (let x = 20; x <= 32; x += 1) {
    if (!open(x, y)) terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
    terrain.setFlag(w.index(x, y, z), TileFlag.Outdoor, false);
  }
  w.build('hearth', w.index(24, 22, z), 'granite');
  const door = w.build('door', w.index(24, 27, z), 'oak');
  expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  const hall: TileIndex[] = [];
  for (let y = 20; y <= 26; y += 1) for (let x = 21; x <= 27; x += 1) hall.push(w.index(x, y, z));
  expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'hearth_hall', tiles: hall }).ok).toBe(true);
  w.step(2);
  return { w, hall, inCavern: (t) => w.map.yOf(t) >= 28, inSide: (t) => w.map.xOf(t) >= 28 && w.map.yOf(t) <= 26 };
}

describe('play-test 32: a hall under fire and its lock-on-alert cavern door', () => {
  it('counts the alert doors between the hearth and a tile', () => {
    const { w } = fort('shelter-layers');
    const layers = w.readers.of<BuildingsReader>('14').alertLayers();
    expect(layers?.get(w.index(26, 25, z))).toBe(0);
    expect(layers?.get(w.index(30, 21, z))).toBe(0);
    expect(layers?.get(w.index(24, 28, z)), 'just past the door').toBe(1);
  });

  it('shelters the dwarves of a hall shot into from end to end in the room beside it, a tile each, not past the cavern door', () => {
    const { w, hall, inCavern, inSide } = fort('shelter-hall-shot');
    const ids = [[24, 26], [23, 26], [25, 26], [24, 25]].map(([x, y]) => w.spawnDwarf({ at: w.index(x as number, y as number, z) }));
    w.step(1);
    const ctx = { world: w.game.world, readers: w.readers } as never;
    const shot = new Set(hall);
    const given: TileIndex[] = [];
    for (const id of ids) given.push(retreatTile(ctx, id, -1, (t) => shot.has(t), (t) => given.includes(t)));
    expect(given.filter(inCavern), 'past the alert door').toEqual([]);
    expect(given.every(inSide)).toBe(true);
    expect(new Set(given).size, 'a tile each').toBe(ids.length);
  });

  it('a dwarf caught in the cavern still comes in, and with no fire the hall shelters all', () => {
    const { w, hall, inCavern } = fort('shelter-from-cavern');
    const out = w.spawnDwarf({ at: w.index(24, 31, z) });
    const inside = w.spawnDwarf({ at: w.index(24, 26, z) });
    w.step(1);
    const ctx = { world: w.game.world, readers: w.readers } as never;
    const shot = new Set(hall);
    expect(inCavern(retreatTile(ctx, out, -1, (t) => shot.has(t)))).toBe(false);
    const defense = w.readers.of<DefenseReader>('19');
    expect(hall).toContain(defense.retreatTile(out));
    expect(hall).toContain(defense.retreatTile(inside));
  });

  it('a lingerer holds no hall tile: the dwarf that stands with it shelters where it is', () => {
    const { w } = fort('shelter-lingerer');
    const at = w.readers.of<BuildingsReader>('14').hearthHallTiles()[5] as TileIndex;
    const id = w.spawnDwarf({ at });
    w.spawnCreature('lingerer', at, 'fortress');
    expect(retreatTile({ world: w.game.world, readers: w.readers } as never, id)).toBe(at);
  });

  it('goes through the shelters of the others once an ask, however many tiles it tests, and gives a tile of its own', () => {
    const { w, hall, inSide } = fort('shelter-one-pass');
    const ids = Array.from({ length: 12 }, (_, k) => w.spawnDwarf({ at: w.index(21 + (k % 6), 24 + Math.floor(k / 6), z) }));
    w.step(1);
    w.game.world.fortress.alert = 'hearth';
    const system = w.game.world.scheduler.byId('19') as unknown as { retreats: Map<number, TileIndex>; fireSet: Set<TileIndex> };
    system.fireSet = new Set(hall);
    let passes = 0;
    class Counted extends Map<number, TileIndex> {
      override [Symbol.iterator](): MapIterator<[number, TileIndex]> { passes += 1; return super[Symbol.iterator](); }
    }
    system.retreats = new Counted();
    const defense = w.readers.of<DefenseReader>('19');
    const given = ids.map((id) => defense.retreatTile(id));
    expect(given.every(inSide)).toBe(true);
    expect(new Set(given).size).toBe(ids.length);
    expect(passes).toBeLessThanOrEqual(ids.length);
  });
});
