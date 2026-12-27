/** T-1789: a missile does not pass the corner where two walls touch (22 § Line of sight), whoever draws the line. */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z, HeadlessGame } from '@app/headless';
import { TileKind, type Map3D } from '@core/map3d';
import { RngStream } from '@core/rng';
import { TileGraph } from '@core/pathfinding';
import type { TileIndex } from '@core/types';
import { blocksProjectile, bresenhamRay, lineOfSightRanged, linesOfSightFrom, stepShut } from '@systems/combat/ranged';

/** Whether a missile from `from` comes to `to`, tile by tile as 16 flies it. */
function flies(map: Map3D, from: TileIndex, to: TileIndex): boolean {
  let at = from;
  for (const next of bresenhamRay(map, from, to, 14)) {
    if (stepShut(map, at, next, from, to)) return false;
    if (next === to) return true;
    if (blocksProjectile(map, next, from, to)) return false;
    at = next;
  }
  return false;
}

/** The four answers to one question: they must be one. */
function answers(map: Map3D, graph: TileGraph, from: TileIndex, to: TileIndex): boolean[] {
  return [
    lineOfSightRanged(map, from, to, 14),
    linesOfSightFrom(map, from, map.zOf(to), 14)(map.xOf(to), map.yOf(to)),
    graph.lineOfSight(from, to),
    graph.lineOfFire(from, to),
    flies(map, from, to),
  ];
}

describe('T-1789 corners', () => {
  const ground = (): { map: Map3D; graph: TileGraph } => {
    const { map } = new HeadlessGame({ seed: 't1789', world: 'flat-test', embark: 'none' }).world;
    for (let y = 8; y < 42; y += 1) for (let x = 8; x < 42; x += 1) map.kind[map.index(x, y, Z)] = TileKind.Wall;
    return { map, graph: new TileGraph(map) };
  };
  const NO = [false, false, false, false, false];
  const YES = [true, true, true, true, true];

  it('two rooms that touch at one corner do not see each other; with one of the two walls out they do; a slit keeps its own rule', () => {
    const { map, graph } = ground();
    for (let y = 10; y < 15; y += 1) for (let x = 10; x < 15; x += 1) {
      map.kind[map.index(x, y, Z)] = TileKind.Floor;
      map.kind[map.index(x + 5, y + 5, Z)] = TileKind.Floor;
    }
    const [near, far] = [map.index(14, 14, Z), map.index(15, 15, Z)];
    const [near3, far3] = [map.index(12, 12, Z), map.index(18, 18, Z)];
    const side = map.index(15, 14, Z);
    for (const [a, b] of [[near, far], [near3, far3], [near, far3]] as const) {
      expect(answers(map, graph, a, b)).toEqual(NO);
      expect(answers(map, graph, b, a)).toEqual(NO);
    }
    map.kind[side] = TileKind.Floor;
    for (const [a, b] of [[near, far], [near3, far3]] as const) {
      expect(answers(map, graph, a, b)).toEqual(YES);
      expect(answers(map, graph, b, a)).toEqual(YES);
    }
    // A slit there is one for whoever stands beside it, and a wall for the rest.
    map.kind[side] = TileKind.Fortification;
    expect(answers(map, graph, near, far3)).toEqual(YES);
    expect(answers(map, graph, near3, far3)).toEqual(NO);
    // One cut in the corner itself, between two walls, shoots over it.
    map.kind[side] = TileKind.Wall;
    map.kind[far] = TileKind.Fortification;
    expect(answers(map, graph, near, far3)).toEqual(YES);
    expect(answers(map, graph, near3, far3)).toEqual(NO);
  });

  it('every way of drawing the line gives one answer, over broken ground', () => {
    const { map, graph } = ground();
    const rng = RngStream.forStream('t1789', 'ground');
    const kinds = [TileKind.Wall, TileKind.Tree, TileKind.Boulder, TileKind.Fortification];
    const wrong: string[] = [];
    let seen = 0;
    for (let round = 0; round < 8; round += 1) {
      for (let y = 10; y < 40; y += 1) for (let x = 10; x < 40; x += 1) map.kind[map.index(x, y, Z)] = rng.int(0, 3) === 0 ? (kinds[rng.int(0, 3)] as number) : TileKind.Floor;
      const from = map.index(rng.int(20, 30), rng.int(20, 30), Z);
      for (let y = 10; y < 40; y += 1) for (let x = 10; x < 40; x += 1) {
        const to = map.index(x, y, Z);
        if (to === from || Math.max(Math.abs(x - map.xOf(from)), Math.abs(y - map.yOf(from))) > 14) continue;
        const all = answers(map, graph, from, to);
        if (all[0] === true) seen += 1;
        if (new Set(all).size !== 1) wrong.push(`${round}: to ${x},${y}: ${all.join(' ')}`);
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(seen).toBeGreaterThan(300);
  });
});
