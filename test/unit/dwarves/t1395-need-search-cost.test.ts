/**
 * T-1395: 10's searches for a need's source cost less and choose what they chose. The drink search passes over the
 * chunks the dwarf reaches no tile of and judges each stand once; the breadth-first searches read the walker graph
 * through `pathing.searchEdges`, the same steps as `pathing.edges` in the same order.
 */
import { describe, expect, it } from 'vitest';
import { FLUID_WADE_LEVEL } from '@core/constants';
import { FluidType, Map3D, TileFlag, TileKind } from '@core/map3d';
import { PathingCore, type MoverOptions, type PathingCoreReader } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { MovementClass, TileIndex } from '@core/types';
import { water } from '@systems/dwarves/activities';
import { DRINK_SEARCH_LEVELS, DRINK_SEARCH_RADIUS } from '@systems/dwarves/constants';
import { Z_DISTANCE_WEIGHT } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

/** The drink search tile by tile through the map's accessors, as T-416's reference, over `levels` levels. */
function reference(ctx: TickContext, from: TileIndex, levels: number): TileIndex {
  const m = ctx.world.map;
  const reachable = (a: TileIndex, b: TileIndex): boolean => ctx.readers.pathing.passable(b, 'walker') && ctx.readers.pathing.reachable(a, b, 'walker');
  const fx = m.xOf(from), fy = m.yOf(from), fz = m.zOf(from);
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  const dzs = [0];
  for (let s = 1; s <= levels; s += 1) dzs.push(-s, s);
  for (const dz of dzs) {
    const near = dz < 0 ? Math.abs(dz) - 1 : Math.abs(dz);
    if ((Math.abs(dz) - 1) * Z_DISTANCE_WEIGHT > bestDistance) break;
    const z = fz + dz;
    if (z < 0 || z >= m.d) continue;
    for (let dy = -DRINK_SEARCH_RADIUS; dy <= DRINK_SEARCH_RADIUS; dy += 1) {
      const wy = fy + dy;
      if (wy < 0 || wy >= m.h) continue;
      for (let dx = -DRINK_SEARCH_RADIUS; dx <= DRINK_SEARCH_RADIUS; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) - 1 + near * Z_DISTANCE_WEIGHT > bestDistance) continue;
        const wx = fx + dx;
        if (wx < 0 || wx >= m.w) continue;
        const wt = m.index(wx, wy, z);
        if (m.fluidLevelAt(wt) < 1 || m.fluidTypeAt(wt) !== FluidType.Water || m.fluidFrozenAt(wt)) continue;
        const over = z + 1 < m.d ? m.index(wx, wy, z + 1) : -1;
        const fromAbove = over >= 0 && m.kindAt(over) === TileKind.Open && m.fluidLevelAt(over) === 0;
        for (const sz of fromAbove ? [z, z + 1] : [z]) {
          for (let sy = wy - 1; sy <= wy + 1; sy += 1) {
            if (sy < 0 || sy >= m.h) continue;
            for (let sx = wx - 1; sx <= wx + 1; sx += 1) {
              if (sx < 0 || sx >= m.w || (sx === wx && sy === wy)) continue;
              const st = m.index(sx, sy, sz);
              const d = Math.max(Math.abs(sx - fx), Math.abs(sy - fy)) + Math.abs(sz - fz) * Z_DISTANCE_WEIGHT;
              if (m.fluidLevelAt(st) >= FLUID_WADE_LEVEL || !reachable(from, st)) continue;
              if (d < bestDistance || (d === bestDistance && (best < 0 || st < best))) { best = st; bestDistance = d; }
            }
          }
        }
      }
    }
  }
  return best;
}

/**
 * Two lakes sealed in the rock 12 and 20 levels down (no way to them); with `brook`, a brook one level down drunk from
 * its bank and a magma pool; with `cellar`, a cellar 14 levels down reached by a stair, with a pool of its own.
 */
function waters(brook: boolean, cellar: boolean): TestWorld {
  const w = new TestWorld({ seed: 't1395-waters', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 10; y <= 14 && brook; y += 1) {
    const cut = w.index(56, y, Z);
    w.carve(cut, TileKind.Open);
    w.map.setFlag(cut, TileFlag.Outdoor, true);
    w.carve(w.index(56, y, Z - 1), TileKind.Floor);
    w.setFluid(w.index(56, y, Z - 1), 7, 'water', true);
  }
  if (brook) w.setFluid(w.index(44, 44, Z), 4, 'magma', false);
  for (const z of [Z - 12, Z - 20]) {
    for (let y = 30; y <= 50; y += 1) for (let x = 20; x <= 50; x += 1) {
      w.carve(w.index(x, y, z), TileKind.Floor);
      w.setFluid(w.index(x, y, z), x < 35 ? 7 : 2, 'water', false);
    }
  }
  w.step(1);
  if (!cellar) return w;
  // The cellar: a stair from the surface at (8, 8) down 14 levels to a room with a pool at its end.
  w.carve(w.index(8, 8, Z), TileKind.StairsDown);
  for (let z = Z - 1; z > Z - 14; z -= 1) w.carve(w.index(8, 8, z), TileKind.StairsUpDown);
  w.carve(w.index(8, 8, Z - 14), TileKind.StairsUp);
  for (let x = 9; x <= 14; x += 1) w.carve(w.index(x, 8, Z - 14), TileKind.Floor);
  w.setFluid(w.index(14, 8, Z - 14), 2, 'water', false);
  w.step(1);
  return w;
}

/** `ctx` whose pathing reader counts the reachability questions asked of it. */
function counting(w: TestWorld): { ctx: TickContext; asked: () => number } {
  const pathing = w.readers.pathing;
  let asked = 0;
  const counted: PathingCoreReader = { ...pathing, reachable: (a, b, cls) => { asked += 1; return pathing.reachable(a, b, cls); } };
  const readers = Object.create(w.readers, { pathing: { value: counted } }) as typeof w.readers;
  const ctx = { world: w.game.world, readers, registry: w.game.registry, tick: w.tick } as unknown as TickContext;
  return { ctx, asked: () => asked };
}

describe('T-1395 the drink search', () => {
  for (const brook of [true, false]) {
    it(`chooses what the tile-by-tile search chooses, near and wide, and the wide search after a near one that found none${brook ? ', with a brook' : ''}`, () => {
      const w = waters(brook, true);
      const { ctx } = counting(w);
      const allowed = (): boolean => true;
      let compared = 0;
      let found = 0;
      let deep = 0;
      const starts: TileIndex[] = [];
      for (let y = 2; y < w.map.h - 2; y += 9) for (let x = 2; x < w.map.w - 2; x += 9) starts.push(w.index(x, y, Z));
      for (let x = 9; x <= 13; x += 2) starts.push(w.index(x, 8, Z - 14));
      for (const from of starts) {
        if (!w.readers.pathing.passable(from, 'walker')) continue;
        const near = reference(ctx, from, DRINK_SEARCH_LEVELS);
        expect(water(ctx, from, allowed), `near from ${from}`).toBe(near);
        const wide = reference(ctx, from, w.map.d);
        expect(water(ctx, from, allowed, w.map.d), `wide from ${from}`).toBe(wide);
        if (near < 0) {
          expect(water(ctx, from, allowed, w.map.d, DRINK_SEARCH_LEVELS), `wide after near from ${from}`).toBe(wide);
          if (wide >= 0) deep += 1;
        }
        compared += 1;
        if (near >= 0) found += 1;
      }
      expect(compared).toBeGreaterThan(40);
      if (brook) expect(found).toBeGreaterThan(40);
      else {
        // The cellar's pool, 14 levels below the surface, is found from there only by the wide search.
        expect(deep).toBeGreaterThan(40);
        expect(w.map.zOf(water(ctx, w.index(8, 8, Z), allowed, w.map.d, DRINK_SEARCH_LEVELS))).toBe(Z - 14);
      }
    });
  }

  it('asks no stand of the sealed lakes whether it is reachable: their chunks hold no tile the dwarf reaches', () => {
    const w = waters(false, false);
    const { ctx, asked } = counting(w);
    // From the surface over the lakes: the wide search finds nothing.
    const from = w.index(35, 40, Z);
    expect(reference(ctx, from, w.map.d)).toBe(-1);
    const before = asked();
    expect(water(ctx, from, () => true, w.map.d)).toBe(-1);
    // One question: whether the dwarf's own tile has a label. A lake's thousands of stands are not asked.
    expect(asked() - before).toBe(1);
  });
});

/** A two-level scatter of floor, walls, trees, boulders, doors and shut buildings, with stairs and a ramp between. */
function scatter(seed: number): { core: PathingCore; map: Map3D } {
  let s = seed;
  const rnd = (): number => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 0x1_0000_0000;
  };
  const W = 36;
  const H = 36;
  const map = new Map3D(W, H, 3);
  map.kind.fill(TileKind.Wall);
  const doors = new Set<TileIndex>();
  const shut = new Set<TileIndex>();
  for (const z of [0, 1]) {
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = map.index(x, y, z);
        const roll = rnd();
        map.setKind(i, roll < 0.18 ? TileKind.Wall : roll < 0.22 ? TileKind.Tree : roll < 0.24 ? TileKind.Boulder : TileKind.Floor, 1);
        if (roll > 0.95) map.setFlag(i, TileFlag.Restricted, true);
        else if (roll > 0.92) doors.add(i);
        else if (roll > 0.9) shut.add(i);
      }
    }
  }
  for (let k = 0; k < 8; k += 1) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    map.setKind(map.index(x, y, 0), TileKind.StairsUp, 1);
    map.setKind(map.index(x, y, 1), TileKind.StairsDown, 1);
  }
  map.setKind(map.index(10, 10, 0), TileKind.Ramp, 1);
  map.setKind(map.index(11, 10, 0), TileKind.Wall, 1);
  map.setKind(map.index(11, 10, 1), TileKind.Floor, 1);
  const core = new PathingCore(map, {
    doorAt: (i) => doors.has(i),
    blocksMovementAt: (i, cls, faction) => shut.has(i) || (doors.has(i) && (cls === 'large' || faction !== 'fortress')),
  });
  return { core, map };
}

function stepsOf(search: (i: TileIndex, fn: (to: TileIndex) => void) => void, i: TileIndex): TileIndex[] {
  const out: TileIndex[] = [];
  search(i, (to) => out.push(to));
  return out;
}

describe('T-1395 pathing.searchEdges', () => {
  it('tells the far tiles of `edges` in its order for every tile, class and mover, the map\'s edges included', () => {
    for (const seed of [1, 2, 3]) {
      const { core, map } = scatter(seed);
      const reader = core.reader();
      const cases: [MovementClass, MoverOptions | undefined][] = [['walker', { faction: 'fortress' }], ['walker', { faction: 'goblin' }], ['large', undefined]];
      for (const [cls, mover] of cases) {
        const search = reader.searchEdges(cls, mover);
        for (let i = 0; i < map.tileCount; i += 1) {
          expect(stepsOf(search, i), `tile ${i}`).toEqual(reader.edges(i, cls, mover).map(([to]) => to));
        }
      }
    }
  });

  it('two searches begun one inside the other each answer for their own class and mover', () => {
    const { core, map } = scatter(4);
    const reader = core.reader();
    const fortress = reader.searchEdges('walker', { faction: 'fortress' });
    const goblin = reader.searchEdges('walker', { faction: 'goblin' });
    let differs = 0;
    for (let i = 0; i < map.tileCount; i += 1) {
      const a = stepsOf(fortress, i);
      const b = stepsOf(goblin, i);
      expect(a).toEqual(reader.edges(i, 'walker', { faction: 'fortress' }).map(([to]) => to));
      expect(b).toEqual(reader.edges(i, 'walker', { faction: 'goblin' }).map(([to]) => to));
      if (a.length !== b.length) differs += 1;
    }
    // The doors shut to the goblin make the two graphs differ, so a memo shared between them would show.
    expect(differs).toBeGreaterThan(10);
  });
});

describe('T-1395 pathing.chunkReaches', () => {
  it('is true for a chunk exactly when one of its tiles is reachable', () => {
    const { core, map } = scatter(5);
    const reader = core.reader();
    const starts = [map.index(3, 3, 0), map.index(20, 20, 1), map.index(33, 2, 0)].filter((i) => reader.passable(i, 'walker'));
    expect(starts.length).toBeGreaterThan(0);
    for (const from of starts) {
      const some = new Uint8Array(map.chunkCount);
      for (let i = 0; i < map.tileCount; i += 1) if (reader.reachable(from, i, 'walker')) some[map.chunkOf(i)] = 1;
      for (let c = 0; c < map.chunkCount; c += 1) expect(reader.chunkReaches(from, c, 'walker'), `chunk ${c}`).toBe(some[c] === 1);
    }
    // From a wall no chunk is reached.
    const wall = map.index(0, 0, 2);
    for (let c = 0; c < map.chunkCount; c += 1) expect(reader.chunkReaches(wall, c, 'walker')).toBe(false);
  });
});
