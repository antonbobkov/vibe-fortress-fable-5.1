/**
 * T-885: solid rock shields powder from a fire (03 § Blasting, the hazards). A fire reaches powder
 * within `POWDER_FIRE_RADIUS` only through air: on its level by a walk of at most that many steps
 * over tiles that are not wall or boulder; a level above or below only through an opening (open air
 * or a stair leading down, over a tile that is not solid) on the upper level within that reach of
 * both. On `three-years-p4-4` a siege's powder porter loitering in a tunnel a level over the hearth
 * hall, two tiles from the hearth with rock between, went off and blew the gate's stair shaft open.
 */
import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { fireTiles, nearFire } from '@systems/terrain';
import { TestWorld } from '../../scenarios/test-world';

const Z = 25;

function hearthHall(seed: string): { w: TestWorld; fires: TileIndex[]; granite: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  w.digRoom(30, 30, Z, 9, 5);
  for (let z = Z - 1; z <= Z + 1; z += 1) for (let y = 26; y <= 38; y += 1) for (let x = 26; x <= 42; x += 1) w.discover(w.index(x, y, z));
  w.buildUnchecked('hearth', w.index(34, 32, Z), 'granite');
  return { w, fires: fireTiles(w.game.world.readers), granite };
}

describe('T-885 solid rock shields powder from a fire', () => {
  it('a keg in a tunnel a level over the hearth, two tiles off with rock between, does not go off', () => {
    const { w, granite } = hearthHall('t885-keg-over-hearth');
    const tunnel = w.index(36, 32, Z + 1);
    for (let x = 36; x <= 40; x += 1) w.carve(w.index(x, 32, Z + 1), TileKind.Floor, granite);
    const keg = w.spawnItem('powder_keg', 'blasting_powder', tunnel);
    w.step(20);
    expect(w.events('Blasted')).toHaveLength(0);
    expect(w.game.world.entities.alive(keg)).toBe(true);
  });

  it('the same keg goes off once a channel beside it opens onto the hall', () => {
    const { w, granite } = hearthHall('t885-keg-channel');
    const tunnel = w.index(36, 32, Z + 1);
    for (let x = 36; x <= 40; x += 1) w.carve(w.index(x, 32, Z + 1), TileKind.Floor, granite);
    w.carve(w.index(36, 31, Z + 1), TileKind.Open, granite);
    const keg = w.spawnItem('powder_keg', 'blasting_powder', tunnel);
    w.step(20);
    expect(w.events('Blasted').some((e) => e['cause'] === 'fire')).toBe(true);
    expect(w.game.world.entities.alive(keg)).toBe(false);
  });

  it('a level apart: only through an opening within reach of both; a stair leading down is one', () => {
    const { w, fires, granite } = hearthHall('t885-levels');
    const above = (x: number, y: number): TileIndex => w.index(x, y, Z + 1);
    // Rock over the hall: nothing a level up reaches the hearth (34,32), nor below the hall.
    w.carve(above(36, 32), TileKind.Floor, granite);
    expect(nearFire(w.map, above(36, 32), fires)).toBe(false);
    expect(nearFire(w.map, above(34, 32), fires)).toBe(false);
    expect(nearFire(w.map, w.index(34, 32, Z - 1), fires)).toBe(false);
    // A stair down over the hall floor, beside the hearth: powder carried onto it goes off.
    w.carve(above(35, 33), TileKind.StairsDown, granite);
    expect(nearFire(w.map, above(35, 33), fires)).toBe(true);
    // And the tunnel's floor beside it, within reach of the stair and of the hearth.
    expect(nearFire(w.map, above(36, 32), fires)).toBe(true);
    // A tile three off the hearth is out of reach, opening or not.
    w.carve(above(37, 32), TileKind.Floor, granite);
    expect(nearFire(w.map, above(37, 32), fires)).toBe(false);
  });

  it('on its level: a wall between shields it; a way round within the reach does not', () => {
    const { w, fires, granite } = hearthHall('t885-wall');
    // A wall across the hall at x 35, from y 30 to 34: the hearth at (34,32) is two tiles from (36,32).
    for (let y = 30; y <= 34; y += 1) w.carve(w.index(35, y, Z), TileKind.Wall, granite);
    expect(nearFire(w.map, w.index(36, 32, Z), fires)).toBe(false);
    expect(nearFire(w.map, w.index(36, 31, Z), fires)).toBe(false);
    // A gap in the wall beside the line: the walk goes through it in two steps.
    w.carve(w.index(35, 31, Z), TileKind.Floor, granite);
    expect(nearFire(w.map, w.index(36, 32, Z), fires)).toBe(true);
    expect(nearFire(w.map, w.index(36, 30, Z), fires)).toBe(true);
    // The tile beside the fire is reached whatever stands round it.
    expect(nearFire(w.map, w.index(33, 32, Z), fires)).toBe(true);
  });
});
