/**
 * T-1958: a maple and a birch grew up before the two doors of the house over the stairs, and the 72 dwarves below died of
 * thirst. A sapling now waits where a tree would shut a way (07 § Trees), and ice that would shut a ford is a floor (04).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function world(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = (x: number, y: number, z = Z): TileIndex => w.index(x, y, z);
  const wood = w.game.registry.table('materials').index('maple');
  const wall = (x0: number, y0: number, x1: number, y1: number, but: readonly string[] = []): void => {
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (!but.includes(`${x},${y}`)) w.carve(at(x, y), TileKind.Wall);
  };
  /** A sapling that was old enough long ago. */
  const sapling = (x: number, y: number): TileIndex => {
    w.map.setKind(at(x, y), TileKind.Sapling, wood);
    w.plants.saplings.set(at(x, y), -100 * 1000 * TICKS_PER_DAY);
    return at(x, y);
  };
  const kinds = (...tiles: TileIndex[]): string[] => tiles.map((t) => TileKind[w.map.kindAt(t)] as string);
  return { w, at, wall, sapling, kinds };
}

describe('T-1958 a tree does not shut a way', () => {
  it('a sapling before the only door stays one, also while the door is locked; beside it, and with a second way out, one grows', () => {
    const f = world('t1958-door');
    // A house of one room with a door to the north, and one of the same with a door and a way round inside the look.
    f.wall(30, 30, 34, 34, ['31,31', '32,31', '33,31', '31,32', '32,32', '33,32', '31,33', '32,33', '33,33', '32,30']);
    const door = f.w.build('door', f.at(32, 30), 'oak');
    f.wall(40, 30, 44, 34, ['41,31', '42,31', '43,31', '41,32', '42,32', '43,32', '41,33', '42,33', '43,33', '42,30']);
    const shut = f.w.build('door', f.at(42, 30), 'oak');
    expect(f.w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: shut, mode: 'locked' })).toMatchObject({ ok: true });
    f.w.step(1);
    const before = f.sapling(32, 29);
    const locked = f.sapling(42, 29);
    const beside = f.sapling(35, 28);
    const open = f.sapling(50, 50);
    f.w.step(TICKS_PER_DAY + 60);
    expect(f.kinds(before, locked, beside, open)).toEqual(['Sapling', 'Sapling', 'Tree', 'Tree']);
    expect(f.w.reachable(f.at(32, 32), f.at(20, 20))).toBe(true);
    // The door is taken away with the house's north wall: nothing is shut by it any more.
    (f.w.game.world.scheduler.byId('14') as unknown as { buildings: { remove(id: number): void } }).buildings.remove(door);
    for (const x of [30, 31, 33, 34]) f.w.carve(f.at(x, 30), TileKind.Floor);
    f.w.step(TICKS_PER_DAY + 60);
    expect(f.kinds(before, locked)).toEqual(['Tree', 'Sapling']);
  });

  it('of two saplings that leave one gap between them, one grows; a gap in a wall with no door is kept too', () => {
    const f = world('t1958-gap');
    // A wall across, with a gap of three tiles: two of its saplings may grow on the same day, and the last way stays.
    f.wall(0, 40, 95, 40, ['50,40', '51,40', '52,40', '70,40']);
    const row = [f.sapling(50, 40), f.sapling(51, 40), f.sapling(52, 40)];
    const gap = f.sapling(70, 40);
    f.w.step(TICKS_PER_DAY + 60);
    expect(f.kinds(...row).filter((k) => k === 'Tree')).toHaveLength(2);
    expect(f.kinds(gap)).toEqual(['Sapling']);
    expect(f.w.reachable(f.at(60, 30), f.at(60, 50))).toBe(true);
  });

  it('a ford that freezes is ice to walk on, and the pool beside it a wall of ice', () => {
    const f = world('t1958-ice');
    f.wall(0, 40, 95, 40, ['50,40']);
    const ford = f.at(50, 40);
    const pool = [f.at(70, 60), f.at(71, 60), f.at(70, 61), f.at(71, 61)];
    for (const t of [ford, ...pool]) {
      f.w.setFluid(t, 3);
      f.w.forceTemperature(t, -10);
    }
    // Once the cold has come, before the water has run off.
    for (const t of [ford, ...pool]) f.w.fluids.freezer.note(t);
    f.w.fluids.freezer.pending = true;
    f.w.step(10);
    expect([ford, ...pool].map((t) => f.w.fluids.sim.isFrozen(t))).toEqual([true, true, true, true, true]);
    expect(f.kinds(ford, ...pool)).toEqual(['Floor', 'Wall', 'Wall', 'Wall', 'Wall']);
    f.w.step(20);
    expect(f.w.reachable(f.at(60, 30), f.at(60, 50))).toBe(true);
  });
});
