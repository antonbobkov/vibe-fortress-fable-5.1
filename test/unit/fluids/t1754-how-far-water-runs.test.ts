/**
 * T-1754: what Help says of water, dug with the rules themselves: along its level it stops some twenty to thirty tiles
 * in; with full water above it, it runs to the end; it rises to one level below its source; and a film of
 * one at a shaft's edge goes down it.
 */
import { describe, expect, it } from 'vitest';
import { FLUID_MAX_LEVEL } from '@core/constants';
import { TileKind } from '@core/map3d';
import { carve, harness } from './harness';

const TOP = 8;

/** A sea `depth` levels deep, its far side springs, and a tunnel of `length` tiles east of it, `below` levels under its surface. */
function sea(depth: number, below: number, length: number) {
  const h = harness(`t1754-${depth}-${below}`, 90, 16, 12);
  for (let z = TOP - depth + 1; z <= TOP; z += 1) carve(h.map, 7, 5, z, 6, 5, z === TOP - depth + 1 ? TileKind.Floor : TileKind.Open);
  for (let z = TOP - depth + 1; z <= TOP; z += 1) for (let x = 7; x <= 12; x += 1) for (let y = 5; y <= 9; y += 1) h.sim.pour(h.map.index(x, y, z), FLUID_MAX_LEVEL, false, x === 7);
  const tunnel = carve(h.map, 13, 7, TOP - below, length, 1);
  return { ...h, tunnel };
}

describe('T-1754 how far water runs', () => {
  it('along the level of the sea it stops some twenty to thirty tiles in', () => {
    const { sim, tunnel, steps } = sea(1, 0, 50);
    sim.opened(tunnel);
    steps(2000);
    const wet = tunnel.filter((t) => sim.level(t) > 0).length;
    expect(wet).toBeGreaterThanOrEqual(20);
    expect(wet).toBeLessThanOrEqual(36);
    expect(sim.activeCount()).toBe(0);
  });

  it('one level lower it fills to its end, and up a shaft rises to one level below the sea', () => {
    const near = sea(2, 1, 60);
    near.sim.opened(near.tunnel);
    near.steps(1500);
    expect(near.tunnel.every((t) => near.sim.level(t) === FLUID_MAX_LEVEL)).toBe(true);
    const deep = sea(3, 2, 60);
    const shaft = [TOP - 1, TOP].map((z) => carve(deep.map, 72, 7, z, 1, 1, TileKind.Open)[0] as number);
    deep.sim.opened([...deep.tunnel, ...shaft]);
    deep.steps(1500);
    expect(shaft.map((t) => deep.sim.level(t))).toEqual([FLUID_MAX_LEVEL, 0]);
  });

  it('a film of one goes down an open shaft beside it, and lies still where there is a floor', () => {
    const h = harness('t1754-film', 12, 12, 6);
    const [film] = carve(h.map, 3, 3, 4, 1, 1) as [number];
    const [edge] = carve(h.map, 4, 3, 4, 1, 1, TileKind.Open) as [number];
    const [foot] = carve(h.map, 4, 3, 3, 1, 1) as [number];
    const [dry] = carve(h.map, 2, 3, 4, 1, 1) as [number];
    h.sim.pour(film, 1);
    h.steps(4);
    expect([film, edge, foot, dry].map((t) => h.sim.level(t))).toEqual([0, 0, 1, 0]);
  });
});
