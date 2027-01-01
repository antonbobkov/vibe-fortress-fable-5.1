/**
 * 03 § Tile transitions, `remove`: a construction built on a floor with a room dug beneath gives that floor back.
 * (The floor was gone. In two halls a wall that shut eight dwarves in was taken down again, left a hole nobody
 * could cross, and all eight died of thirst: reports/audits/2026-12-31-thirst.md.)
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { TestWorld } from '../../scenarios/test-world';

/** Two rooms, one over the other, with natural rock floors, three and two levels down. */
function twoRooms(seed: string, beneath = true) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const t = w.index(20, 20, Z - 2);
  for (let x = 16; x <= 24; x += 1) {
    w.carve(w.index(x, 20, Z - 2), TileKind.Floor);
    if (beneath) w.carve(w.index(x, 20, Z - 3), TileKind.Floor);
  }
  for (let y = 19; y <= 21; y += 1) for (let x = 15; x <= 25; x += 1) for (let z = Z - 4; z < Z; z += 1) w.discover(w.index(x, y, z));
  const material = w.map.materialAt(t);
  return { w, t, material };
}

const takeDown = (w: TestWorld, t: number): void => {
  expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: w.map.buildingAtTile(t) })).toEqual({ ok: true });
  w.until(() => w.map.designationAt(t) === 0, 2400);
  w.step(2);
};

const miner = (w: TestWorld, x: number): number => {
  w.spawnItem('pick', 'iron', w.index(x, 20, Z - 2));
  return w.spawnDwarf({ at: w.index(x, 20, Z - 2) });
};

describe('a construction taken down over a room', () => {
  it('gives back the floor of a passage, and whoever it shut in walks out', () => {
    const { w, t, material } = twoRooms('wall-over-a-room');
    miner(w, 18);
    w.build('wall', t, 'granite');
    const [here, there] = [w.index(18, 20, Z - 2), w.index(23, 20, Z - 2)];
    const { pathing } = w.readers;
    expect(pathing.reachable(here, there, 'walker')).toBe(false);
    takeDown(w, t);
    expect([w.map.kindAt(t), w.map.materialAt(t), w.map.hasFlag(t, TileFlag.Constructed), w.map.buildingAtTile(t)]).toEqual([TileKind.Floor, material, false, 0]);
    expect(pathing.reachable(here, there, 'walker')).toBe(true);
  });

  it('keeps it with the building, which is saved, and gives it back to a ram', () => {
    const { w, t, material } = twoRooms('wall-over-a-room-ram');
    const wall = w.build('wall', t, 'granite');
    expect(w.game.world.entities.get(wall, C.Building)!.settings['floor']).toBe(material);
    expect(w.game.world.services.terrain.breakConstruction?.(t)).toBe(true);
    w.step(2);
    expect([w.map.kindAt(t), w.map.materialAt(t)]).toEqual([TileKind.Floor, material]);
  });

  it('gives it back where the room was dug after the wall', () => {
    const { w, t } = twoRooms('room-under-a-wall', false);
    const below = w.map.below(t);
    const rock = w.map.materialAt(below);
    miner(w, 18);
    for (const type of ['wall', 'paved_floor'] as const) {
      const at = type === 'wall' ? t : t + 2;
      w.build(type, at, 'granite');
      w.game.world.services.terrain.setKind(w.map.below(at), TileKind.Floor, rock);
      w.step(2);
      expect(w.game.world.services.terrain.floorUnder?.(at)).toBe(rock);
    }
    takeDown(w, t);
    expect([w.map.kindAt(t), w.map.materialAt(t)]).toEqual([TileKind.Floor, rock]);
  });

  it('gives it back where a wall built under it went first', () => {
    // Play-test 76: a stair shut off with a wall on each level for a siege, and the walls taken down again from below.
    const { w, t, material } = twoRooms('wall-over-a-wall');
    miner(w, 18);
    const below = w.map.below(t);
    w.build('wall', below, 'granite');
    w.build('wall', t, 'granite');
    expect(w.game.world.services.terrain.breakConstruction?.(below)).toBe(true);
    w.step(2);
    takeDown(w, t);
    expect([w.map.kindAt(t), w.map.materialAt(t)]).toEqual([TileKind.Floor, material]);
  });

  it('still opens where it stood over open air', () => {
    const { w, t } = twoRooms('wall-over-air');
    miner(w, 18);
    w.carve(t, TileKind.Open);
    w.build('wall', t, 'granite');
    takeDown(w, t);
    expect(w.map.kindAt(t)).toBe(TileKind.Open);
  });
});
