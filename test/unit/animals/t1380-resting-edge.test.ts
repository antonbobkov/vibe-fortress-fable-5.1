/**
 * T-1380: a grazer at the ragged edge of its resting pasture (08 § Pastures and feeding, *Resting*). The food
 * probe's two sheep starved in Year 2's spring at a gap in their pasture: standing on a pasture tile, a sheep
 * set off for the pasture's grass; one step on, on a tile the pasture leaves out, it was "out" of a resting
 * pasture, so it turned for the grass outside; one step back it was "in" again. It turned at each think,
 * never got anywhere, and starved between two patches of grass. Which side a grazer is on is now where its
 * walk goes while it walks.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const H = Z - 2;
/** The corridor's row, and its ends. */
const Y = 5;
const X0 = 3;
const X1 = 15;
/** The pasture: x 3 to 8 and the tiles 10 and 12; 9 and 11 are gaps it leaves out. Its one tuft is at x 3. */
const PASTURE_X = [3, 4, 5, 6, 7, 8, 10, 12];
/** Grass outside the pasture, at the corridor's east end. */
const OUTSIDE_GRASS_X = [14, 15];

/**
 * A hall two levels down (so there is a grazing ground: after the hall), the wagon on grass far off, and a
 * corridor one tile wide walled in by blocking buildings, holding the pasture with its gaps and the grass
 * outside it.
 */
function world(seed: string): { w: TestWorld; pasture: TileIndex[]; zoneId: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const map = w.game.map;
  w.digRoom(10, 10, H, 8, 8);
  w.carve(map.index(9, 13, H), TileKind.StairsUp);
  w.carve(map.index(9, 13, H + 1), TileKind.StairsUpDown);
  w.carve(map.index(9, 13, Z), TileKind.StairsDown);
  for (let z = H; z <= Z; z += 1) for (let y = 2; y < 30; y += 1) for (let x = 2; x < 34; x += 1) w.discover(map.index(x, y, z));
  const hall: TileIndex[] = [];
  for (let y = 10; y < 18; y += 1) for (let x = 10; x < 18; x += 1) hall.push(map.index(x, y, H));
  w.build('hearth', map.index(14, 14, H), 'granite');
  w.zone('hearth_hall', hall);
  const wagon = map.index(24, 22, Z);
  w.dwarves.wagonTile = wagon;
  for (let y = 16; y < 29; y += 1) for (let x = 18; x < 31; x += 1) map.setFlag(map.index(x, y, Z), TileFlag.Grass, true);
  for (let x = X0 - 1; x <= X1 + 1; x += 1) {
    w.setBuildingBlock(map.index(x, Y - 1, Z), true);
    w.setBuildingBlock(map.index(x, Y + 1, Z), true);
  }
  w.setBuildingBlock(map.index(X0 - 1, Y, Z), true);
  w.setBuildingBlock(map.index(X1 + 1, Y, Z), true);
  for (let x = X0; x <= X1; x += 1) map.setFlag(map.index(x, Y, Z), TileFlag.Grass, false);
  for (const x of OUTSIDE_GRASS_X) map.setFlag(map.index(x, Y, Z), TileFlag.Grass, true);
  const pasture = PASTURE_X.map((x) => map.index(x, Y, Z));
  const zoneId = w.zone('pasture', pasture);
  // The pasture's ground: its one tuft, and bare soil waiting for grass (07's `bareSoil`) on the rest.
  map.setFlag(pasture[0]!, TileFlag.Grass, true);
  const bare = (w.game.world.scheduler.byId('07') as unknown as { bareSoil: TileIndex[] }).bareSoil;
  for (const tile of pasture.slice(1)) if (!bare.includes(tile)) bare.push(tile);
  bare.sort((a, b) => a - b);
  w.step(1);
  expect(w.readers.of<BuildingsReader>('14').hearthHallTiles().length > 0).toBe(true);
  expect(w.reachable(pasture[0]!, map.index(OUTSIDE_GRASS_X[0]!, Y, Z))).toBe(true);
  return { w, pasture, zoneId };
}

describe('T-1380 a grazer at a gap in its resting pasture', () => {
  it('walks over the gap to the pasture\'s grass and eats, not turning back at each step', () => {
    const { w, pasture, zoneId } = world('t1380-edge');
    const map = w.game.map;
    const sheep = w.spawnTame('sheep', map.index(12, Y, Z));
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: sheep, zoneId }).ok).toBe(true);
    expect(w.readers.of<AnimalsReader>('08').pastureRest(zoneId)).toEqual({ grass: 1, mark: 4, resting: true });
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    const set = (condition: number): void => w.game.world.entities.add(sheep, C.Tame, { ...w.game.world.entities.get(sheep, C.Tame)!, condition });
    set(90);
    let ate = false;
    for (let k = 0; k < 40 && !ate; k += 1) {
      w.step(10);
      ate = w.game.world.entities.get(sheep, C.Tame)!.condition < 90;
    }
    expect(ate, `fed (at ${map.xOf(w.game.movement.tileOf(sheep))},${Y})`).toBe(true);
    expect(map.xOf(w.game.movement.tileOf(sheep)), 'on the pasture\'s tuft: it was in').toBe(X0);
    w.step(20);
    expect(map.hasFlag(pasture[0]!, TileFlag.Grass), 'the tuft eaten').toBe(false);
  });

  it('one held out walks across the pasture to the grass outside and leaves the pasture\'s grass', () => {
    const { w, pasture, zoneId } = world('t1380-across');
    const map = w.game.map;
    // Out, west of the outside grass with the pasture's tiles between: it crosses them without eating there.
    map.setFlag(map.index(9, Y, Z), TileFlag.Grass, false);
    const sheep = w.spawnTame('sheep', map.index(9, Y, Z));
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: sheep, zoneId }).ok).toBe(true);
    // A second tuft on a pasture tile on its way.
    map.setFlag(pasture[6]!, TileFlag.Grass, true);
    expect(w.readers.of<AnimalsReader>('08').pastureRest(zoneId).resting).toBe(true);
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    w.game.world.entities.add(sheep, C.Tame, { ...w.game.world.entities.get(sheep, C.Tame)!, condition: 90 });
    let ate = false;
    for (let k = 0; k < 40 && !ate; k += 1) {
      w.step(10);
      ate = OUTSIDE_GRASS_X.some((x) => !map.hasFlag(map.index(x, Y, Z), TileFlag.Grass));
    }
    expect(ate, 'it ate the grass outside').toBe(true);
    expect(map.hasFlag(pasture[0]!, TileFlag.Grass) && map.hasFlag(pasture[6]!, TileFlag.Grass), 'the pasture\'s tufts left to regrow from').toBe(true);
  });
});
