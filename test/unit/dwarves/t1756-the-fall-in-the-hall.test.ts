/**
 * T-1756: a fall in a hall is seen by those who eat, sit or stand idle there (10 § Needs, joy), closes the border it
 * comes down in (14 § Rooms and quality) and is told once a day (04 § Player-facing behavior).
 */
import { describe, expect, it } from 'vitest';
import { FLUID_MAX_LEVEL } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings/reader';
import { fallWater } from '@systems/fluids/falls';
import type { FluidsReader } from '@systems/fluids/reader';
import { TestWorld } from '../../scenarios/test-world';
import { digWaterfall } from '../../scenarios/waterfall';

const Z = 29;

/** A hall of 5 × 4 at (38,41,z29), one level over the foot of a fall whose shaft comes down in a niche of its north wall. */
function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const tiles: number[] = [];
  w.digRoom(38, 41, Z, 5, 4);
  for (let y = 41; y < 45; y += 1) for (let x = 38; x < 43; x += 1) tiles.push(w.index(x, y, Z));
  const zone = w.zone('hearth_hall', tiles);
  const id = w.spawnDwarf({ at: w.index(40, 43, Z) });
  return { w, zone, id, tiles };
}

describe('T-1756 the fall in the hall', () => {
  it('is seen by one who stands idle there, once in a day; the hall is enclosed while it runs', () => {
    const { w, zone, id } = hall('t1756-hall');
    const b14 = w.readers.of<BuildingsReader>('14');
    w.step(20);
    expect(b14.room(zone)?.enclosed).toBe(true);
    // The niche: a shaft from z31 to z28, over a pit deep enough to run for the test.
    for (let z = 28; z <= 30; z += 1) w.carve(w.index(40, 40, z), TileKind.Open);
    w.step(20);
    expect(b14.roomDiagnostics(zone)?.openBorder).toEqual([w.index(40, 40, Z)]);
    digWaterfall(w, 30, 40, 31, 10, 3);
    w.digRoom(36, 37, 27, 8, 3);
    w.carve(w.index(40, 39, 28), TileKind.Open);
    w.until((v) => v.events('FallWatched').length > 0, 600);
    expect(w.events('FallWatched')[0]).toMatchObject({ id, water: 'river', doing: id % 2 === 0 ? 'stood' : 'stared' });
    expect(w.events('DwarfFeltMist')).toEqual([]);
    w.step(20);
    expect(w.readers.of<FluidsReader>('04').inFall(w.index(40, 40, Z))).toBe(true);
    expect(b14.roomDiagnostics(zone)?.openBorder).toEqual([]);
    expect(b14.room(zone)?.enclosed).toBe(true);
    const thoughts = w.readers.of<{ thoughts(id: number): readonly { id: string }[] }>('15').thoughts(id);
    expect(thoughts.map((t) => t.id)).toContain(id % 2 === 0 ? 'stood_by_the_river' : 'stared_by_the_river');
    w.step(300);
    expect(w.events('FallWatched')).toHaveLength(1);
  });

  it('a fall behind the wall is not in the hall', () => {
    const { w } = hall('t1756-wall');
    digWaterfall(w, 30, 39, 31, 10, 3);
    w.until((v) => v.events('MistProduced').length > 0, 600);
    w.step(60);
    expect(w.events('FallWatched')).toEqual([]);
  });

  it('knows its water by its source, and shut off from it by its depth', () => {
    const { w } = hall('t1756-water');
    const shaft = (x: number, top: number, source: boolean): number => {
      for (let z = top; z > top - 3; z -= 1) w.carve(w.index(x, 60, z), TileKind.Open);
      w.setFluid(w.index(x, 60, top), FLUID_MAX_LEVEL, 'water', source);
      return w.index(x, 60, top - 2);
    };
    expect(fallWater(w.map, shaft(20, 31, true))).toBe('river');
    expect(fallWater(w.map, shaft(40, 20, false))).toBe('cavern');
    expect(fallWater(w.map, shaft(50, 31, false))).toBe('river');
  });
});
