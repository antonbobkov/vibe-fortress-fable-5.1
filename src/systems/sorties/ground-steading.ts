/**
 * The ground of a settlement of a trading people, a Hillfolk steading or a Wildwood grove: `02-systems/27-sorties.md` § The
 * fight, *The steading*.
 *
 * A yard of 30 × 24 with a fence round it and two ways in: a longhouse that is shut all round, where those who do not fight
 * are, a store house, a barn or a house to sleep in, pens and a well. The Wildwood's fence is of living trees, and its houses
 * are on the level above, with ramps up to them. Drawn from the place's seed alone, in whole numbers.
 */

import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { POCKET_H, POCKET_LEVELS, POCKET_W } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import { OUTSIDE, clamp, type Ground } from './ground-cave';

export const YARD_W = 30;
export const YARD_H = 24;
const LEVEL = 1;
const ABOVE = 2;
/** How far before a way in a sneak gathers: out of the sight of its watch. */
const DOOR_TILES = 9;

interface Spot { readonly x: number; readonly y: number; readonly z?: number }

/** The steps of a walk over `n` things that comes to each once. */
const strideOf = (n: number): number => [7, 11, 13, 1].find((k) => k === 1 || n % k !== 0) as number;
const spread = <T>(some: readonly T[]): T[] => some.map((_, k) => some[(k * strideOf(some.length)) % some.length] as T);

export function steadingGround(ground: { readonly seed: string; readonly people?: string }, registry: Registry): Ground {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  const materials = registry.table<{ id: string }>('materials');
  const grove = ground.people === 'wildwood';
  const [loam, stone] = [materials.index('loam'), materials.index('granite')];
  const wood = materials.index(grove ? 'oak' : 'pine');
  map.kind.fill(TileKind.Wall);
  map.material.fill(stone);
  const last = POCKET_H - 1;
  const set = (x: number, y: number, z: number, kind: TileKind, material: number, flags: number): void => {
    const i = map.index(x, y, z);
    map.kind[i] = kind;
    map.material[i] = material;
    map.flags[i] = flags;
  };
  for (let y = 0; y <= last; y += 1) {
    for (let x = 0; x < POCKET_W; x += 1) {
      set(x, y, LEVEL, TileKind.Floor, loam, OUTSIDE | TileFlag.Grass);
      set(x, y, ABOVE, TileKind.Open, loam, OUTSIDE);
    }
  }

  const hand = rng.int(0, 1) === 0 ? 1 : -1;
  const x0 = 9 + rng.int(-2, 2);
  const y0 = 6 + rng.int(0, 1);
  /** A tile of the yard, counted from its northern corner on the side of the houses to sleep in. */
  const at = (u: number, v: number, z = LEVEL): Spot => ({ x: hand > 0 ? x0 + u : x0 + YARD_W - 1 - u, y: y0 + v, z });
  const tile = ({ x, y, z }: Spot): TileIndex => map.index(x, y, z ?? LEVEL);
  const put = (s: Spot, kind: TileKind, material: number): void => {
    const solid = kind === TileKind.Wall;
    set(s.x, s.y, s.z ?? LEVEL, kind, material, solid ? TileFlag.Discovered | TileFlag.Constructed : OUTSIDE);
  };
  const box = (u0: number, v0: number, u1: number, v1: number, z = LEVEL): Spot[] => {
    const out: Spot[] = [];
    for (let v = v0; v <= v1; v += 1) for (let u = u0; u <= u1; u += 1) out.push(at(u, v, z));
    return out;
  };
  /** Four walls and a floor of boards; what is within. */
  const house = (u0: number, v0: number, u1: number, v1: number, z = LEVEL): Spot[] => {
    for (const s of box(u0, v0, u1, v1, z)) put(s, TileKind.Wall, wood);
    const within = box(u0 + 1, v0 + 1, u1 - 1, v1 - 1, z);
    for (const s of within) put(s, TileKind.Floor, wood);
    return within;
  };

  // The fence, with a gate for wagons in the south and a wicket in the side.
  const gate = at(12 + rng.int(0, 4), YARD_H - 1);
  const wicket = at(0, 18 + rng.int(0, 2));
  for (const s of box(0, 0, YARD_W - 1, YARD_H - 1)) {
    const rim = s.x === x0 || s.x === x0 + YARD_W - 1 || s.y === y0 || s.y === y0 + YARD_H - 1;
    if (rim) put(s, grove ? TileKind.Tree : TileKind.Wall, wood);
    // The Hillfolk have trodden theirs bare; the Wildwood walks round the grass.
    else if (!grove) put(s, TileKind.Floor, loam);
  }
  for (const s of [{ ...gate, x: gate.x - 1 }, gate, { ...gate, x: gate.x + 1 }, wicket]) put(s, TileKind.Floor, loam);

  const well = at(15, 13);
  put(well, TileKind.Boulder, stone);
  const pens = box(20, 18, 28, 22);
  for (const s of [...box(19, 17, 28, 17), ...box(19, 18, 19, 22)]) put(s, TileKind.Wall, wood);
  for (const v of [19, 20]) put(at(19, v), TileKind.Floor, loam);

  let [folk, store, beds]: Spot[][] = [[], [], []];
  if (!grove) {
    folk = house(8, 2, 22, 7);
    store = house(21, 10, 27, 14);
    put(at(21, 12), TileKind.Floor, wood);
    beds = house(2, 9, 9, 15);
    for (const v of [11, 12, 13]) put(at(9, v), TileKind.Floor, wood);
  } else {
    // Boards from tree to tree, a parapet on their rim, and the houses on them.
    const boards = [...box(6, 1, 24, 8, ABOVE), ...box(1, 6, 10, 16, ABOVE), ...box(20, 6, 28, 15, ABOVE)];
    for (const s of boards) put(s, TileKind.Floor, wood);
    const onBoards = (u: number, v: number): boolean => map.kindAt(tile(at(u, v, ABOVE))) !== TileKind.Open;
    const stairs = [{ u: 11, v: 12, foot: 10 }, { u: 19, v: 12, foot: 20 }];
    // Where the boards end over the yard, two tiles of rail and one without.
    const rail: Spot[] = [];
    for (let v = 8; v <= 16; v += 1) {
      for (let u = 2; u <= 27; u += 1) {
        const ends = onBoards(u, v) && !(onBoards(u, v + 1) && onBoards(u - 1, v) && onBoards(u + 1, v));
        if (ends && (u + v) % 3 !== 0 && !stairs.some((s) => s.foot === u && (v === s.v || v === s.v - 1))) rail.push(at(u, v, ABOVE));
      }
    }
    for (const s of rail) put(s, TileKind.Fortification, wood);
    folk = house(9, 2, 21, 6, ABOVE);
    store = house(22, 9, 27, 13, ABOVE);
    put(at(22, 12, ABOVE), TileKind.Floor, wood);
    beds = house(2, 9, 7, 14, ABOVE);
    for (const v of [11, 12]) put(at(7, v, ABOVE), TileKind.Floor, wood);
    // The trees they stand on, and a way up on either side of the yard.
    for (const [u, v] of [[6, 2], [15, 4], [24, 2], [3, 8], [3, 15], [9, 15], [27, 8], [27, 14], [21, 14], [21, 7], [9, 7]] as const) put(at(u, v), TileKind.Tree, wood);
    for (const { u, v, foot } of stairs) {
      for (const dv of [-1, 0]) {
        // The high side of the ramp: a wall of logs under the boards.
        put(at(foot, v + dv), TileKind.Wall, wood);
        put(at(u, v + dv), TileKind.Ramp, wood);
      }
    }
  }

  const free = (s: Spot): boolean => map.kindAt(tile(s)) === TileKind.Floor;
  const goal = at(15, 15);
  const far = (a: Spot, b: Spot): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  // By day they are about the yard and along the fence. The Wildwood's are too: from the boards nobody can shoot at what is under them.
  const yard = box(2, 9, 27, 21).filter((s) => free(s) && far(s, well) >= 2 && !pens.some((p) => far(p, s) === 0) && !beds.some((p) => far(p, s) === 0) && !store.some((p) => far(p, s) === 0) && (far(s, goal) <= 4 || s.y >= y0 + 19));

  const side = hand > 0 ? -1 : 1;
  const beyond = (gap: Spot): readonly Spot[] => (gap === gate
    ? [{ x: clamp(gate.x, 8, 39), y: gate.y + 14 }, { x: gate.x, y: gate.y + DOOR_TILES }]
    : [{ x: clamp(wicket.x + side * 6, 2, POCKET_W - 3), y: gate.y + 6 }, { x: clamp(wicket.x + side * DOOR_TILES, 2, POCKET_W - 3), y: wicket.y }]);
  const ways = [...beyond(gate), ...beyond(wicket)];
  for (let k = 0; k < 7; k += 1) {
    const s = { x: rng.int(2, POCKET_W - 3), y: rng.int(3, last - 8) };
    const clear = s.x < x0 - 2 || s.x > x0 + YARD_W + 1 || s.y < y0 - 2 || s.y > y0 + YARD_H + 1;
    if (clear && Math.abs(s.x - gate.x) > 2 && Math.abs(s.y - wicket.y) > 2 && ways.every((w) => far(w, s) > 1)) set(s.x, s.y, LEVEL, TileKind.Boulder, stone, OUTSIDE);
  }
  const tiles = (some: readonly Spot[]): TileIndex[] => some.map(tile);
  return {
    map,
    edge: map.index(24, last, LEVEL),
    camp: map.index(24, last - 3, LEVEL),
    way: tiles(beyond(gate)),
    byNight: tiles(beyond(wicket)),
    goal: tile(goal),
    posts: tiles(spread(yard)),
    gaps: [tile(gate), tile(wicket)],
    beds: tiles(spread(beds.slice(1))),
    spots: { store: tiles(spread(store)), pens: tiles(spread(pens)), folk: tiles(spread(folk)), well: [tile(well)], cage: tiles(beds.slice(0, 1)) },
    veins: [],
  };
}
