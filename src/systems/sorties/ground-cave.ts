/**
 * The ground of a beast cave: `02-systems/27-sorties.md` § The cave.
 *
 * A hillside with a mouth in it, a passage that bends, a fore chamber and one or two more behind it, and under a volcano a
 * low chamber with a pool of magma that does not move. Drawn from the place's seed alone: the same place is the same cave on
 * every visit. Whole numbers only, so that it is the same on every machine.
 */

import { FLUID_SETTLED_BIT, FLUID_SOURCE_BIT, FLUID_TYPE_BIT, Map3D, TileFlag, TileKind } from '@core/map3d';
import { FLUID_MAX_LEVEL } from '@core/path-constants';
import { PathingCore } from '@core/pathfinding';
import { POCKET_H, POCKET_LEVELS, POCKET_W } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import type { HoldWays } from './ground-hold';

/** A way that is shut until it is dug: a fall of stone in an old hall, the side of a mound. Its tiles become floor. */
export interface Fall {
  readonly tiles: readonly TileIndex[];
  /** Where the diggers stand. */
  readonly stand: readonly TileIndex[];
  readonly work: number;
  readonly opens: 'vault' | 'room' | 'mound';
}

/** A trap of an old hall, still armed. */
export interface OldTrap {
  readonly tile: TileIndex;
  /** A building id of 14's. */
  readonly type: string;
  /** Its number among all that the ground was made with, by which a raid's marks name it. */
  readonly k: number;
}

/** A ground to fight on, and what the fight has to know of it. */
export interface Ground {
  readonly map: Map3D;
  /** The middle of the south edge, where the party comes on and goes off. */
  readonly edge: TileIndex;
  /** Where the hands and the animals wait: before the mouth, or at the edge. */
  readonly camp: TileIndex;
  /** The way in: where the party gathers before it goes on, the first outside, the last at the holders' door. */
  readonly way: readonly TileIndex[];
  /** The middle of where the holders are. */
  readonly goal: TileIndex;
  /** Where the holders lie or stand, in their order. */
  readonly posts: readonly TileIndex[];
  /** The tiles goods lie on, by the spots of `places.md` § Grounds. */
  readonly spots: Readonly<Record<string, readonly TileIndex[]>>;
  /** At a camp: the way in of a sneak, by the narrow gap; where the watch stands, the wide gap first; and the beds in the tents. */
  readonly byNight?: readonly TileIndex[];
  readonly gaps?: readonly TileIndex[];
  readonly beds?: readonly TileIndex[];
  /** At a hold: the gaps of the battlements, the nearest to the gate first; the trollkin's pen; and what of it can be opened. */
  readonly walk?: readonly TileIndex[];
  readonly pen?: readonly TileIndex[];
  readonly hold?: HoldWays;
  /** Walls that bear what is in the rock, each beside the `rock` spot of the same place in the list. */
  readonly veins: readonly TileIndex[];
  /** Ways shut until they are dug, in the order they are wanted; those an earlier raid dug are floor already. */
  readonly falls?: readonly Fall[];
  readonly traps?: readonly OldTrap[];
  /** The chamber under each mound: its middle first, where its dead lies. */
  readonly chambers?: readonly (readonly TileIndex[])[];
}

/** The hill's foot: the mouth's row, and the surface south of it. */
const MOUTH_Y = 25;
export const TOP = 2;
export const MIDDLE = 1;
export const LOW = 0;
/** Open ground, seen and lit. */
export const OUTSIDE = TileFlag.Outdoor | TileFlag.Discovered | TileFlag.Lit;
export const DARK = TileFlag.Discovered;
/** Veins in the walls of the rock's chamber. */
const VEINS = 6;
/** How far from the nearest lair the party gathers before it goes in. */
const DOOR_TILES = 7;

export interface Spot { readonly x: number; readonly y: number }
export interface Chamber extends Spot { readonly tiles: readonly Spot[] }

const key = (x: number, y: number): number => y * POCKET_W + x;
export const clamp = (n: number, least: number, most: number): number => Math.max(least, Math.min(most, n));
export const apart = (a: Spot, b: Spot): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** A hollow of about `rx` by `ry` about a middle, its walls worn: noise smoothed twice, and what hangs together with the middle. */
export function hollow(rng: RngStream, at: Spot, rx: number, ry: number, last = MOUTH_Y - 3): Chamber {
  const reach = Math.max(rx, ry) + 2;
  const within = (x: number, y: number): boolean => x >= 2 && x < POCKET_W - 2 && y >= 2 && y <= last;
  /** Thousandths of the way to the rim, squared. */
  const out = (x: number, y: number): number => Math.floor((1000 * (x - at.x) ** 2) / (rx * rx) + (1000 * (y - at.y) ** 2) / (ry * ry));
  let open = new Set<number>();
  for (let y = at.y - reach; y <= at.y + reach; y += 1) {
    for (let x = at.x - reach; x <= at.x + reach; x += 1) {
      const worn = rng.chance(600);
      const d = out(x, y);
      if (within(x, y) && (d <= 550 || (d <= 1350 && worn))) open.add(key(x, y));
    }
  }
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Set<number>();
    for (let y = at.y - reach; y <= at.y + reach; y += 1) {
      for (let x = at.x - reach; x <= at.x + reach; x += 1) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (open.has(key(x + dx, y + dy))) n += 1;
        if (within(x, y) && n >= 5) next.add(key(x, y));
      }
    }
    open = next;
  }
  const tiles: Spot[] = [];
  const seen = new Set<number>([key(at.x, at.y)]);
  const queue: Spot[] = [{ x: at.x, y: at.y }];
  for (let k = 0; k < queue.length; k += 1) {
    const t = queue[k] as Spot;
    tiles.push(t);
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const n = key(t.x + dx, t.y + dy);
      if (!open.has(n) || seen.has(n)) continue;
      seen.add(n);
      queue.push({ x: t.x + dx, y: t.y + dy });
    }
  }
  return { ...at, tiles: tiles.sort((a, b) => a.y - b.y || a.x - b.x) };
}

/** A passage three wide from one place to another by way of its bends. */
export function passage(rng: RngStream, from: Spot, to: Spot): Spot[] {
  const bend = { x: clamp((from.x + to.x) >> 1, 4, POCKET_W - 5) + rng.int(-2, 2), y: clamp(((from.y + to.y) >> 1) + rng.int(-3, 3), 3, MOUTH_Y - 1) };
  const out: Spot[] = [];
  let at = { ...from };
  for (const goal of [bend, to]) {
    while (at.x !== goal.x || at.y !== goal.y) {
      const dx = Math.sign(goal.x - at.x);
      const dy = Math.sign(goal.y - at.y);
      // One side at a time, the longer way more often: a passage that wanders rather than a ruled line.
      const wide = Math.abs(goal.x - at.x);
      const tall = Math.abs(goal.y - at.y);
      const across = dy === 0 || (dx !== 0 && rng.int(1, wide + tall) <= wide);
      at = across ? { x: at.x + dx, y: at.y } : { x: at.x, y: at.y + dy };
      for (let y = -1; y <= 1; y += 1) for (let x = -1; x <= 1; x += 1) out.push({ x: at.x + x, y: at.y + y });
    }
  }
  return out;
}

export function caveGround(ground: { readonly seed: string; readonly rock?: string; readonly volcano?: boolean }, registry: Registry): Ground {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  const materials = registry.table<{ id: string }>('materials');
  const rock = materials.has(ground.rock ?? '') ? materials.index(ground.rock as string) : materials.index('granite');
  const soil = materials.index('loam');
  map.material.fill(rock);
  map.kind.fill(TileKind.Wall);
  const set = (x: number, y: number, z: number, kind: TileKind, flags: number): TileIndex => {
    const i = map.index(x, y, z);
    map.kind[i] = kind;
    map.flags[i] = flags;
    return i;
  };
  const last = POCKET_H - 1;
  const hand = rng.int(0, 1) === 0 ? 1 : -1;
  const mouth = 24 + rng.int(-4, 4);

  // The hillside: its foot wanders, but for the mouth.
  let foot = MOUTH_Y;
  for (let x = 0; x < POCKET_W; x += 1) {
    foot = clamp(foot + rng.int(-1, 1), MOUTH_Y - 3, MOUTH_Y + 3);
    const from = Math.abs(x - mouth) <= 3 ? MOUTH_Y + 1 : foot;
    for (let y = from; y <= last; y += 1) map.material[set(x, y, TOP, TileKind.Floor, OUTSIDE | TileFlag.Grass)] = soil;
  }
  for (let k = 0; k < 9; k += 1) {
    const x = rng.int(2, POCKET_W - 3);
    const y = rng.int(MOUTH_Y + 5, last - 4);
    // Fallen rocks, off the way between the edge and the mouth.
    if (Math.abs(x - mouth) > 5 && Math.abs(x - 24) > 5) map.material[set(x, y, TOP, TileKind.Boulder, OUTSIDE)] = rock;
  }

  // The chambers: the fore chamber, one behind it on the hand's side, and now and then one on the other.
  const fore = hollow(rng, { x: clamp(mouth + hand * rng.int(1, 4), 10, 37), y: 17 + rng.int(-1, 1) }, 5, 4);
  const behind = hollow(rng, { x: clamp(mouth + hand * rng.int(14, 17), 8, 39), y: rng.int(8, 11) }, 6, 5);
  const third = rng.int(0, 1) === 1;
  const other = hollow(rng, { x: clamp(mouth - hand * rng.int(14, 17), 8, 39), y: rng.int(8, 11) }, 5, 4);
  const denOther = third && rng.int(0, 2) === 0;
  const den = denOther ? other : behind;
  // The rock's chamber is the one that lies deepest: the den, or past it the third.
  const deep = third && rng.int(0, 1) === 1 ? (denOther ? behind : other) : den;

  const cut = (tiles: readonly Spot[]): void => {
    for (const t of tiles) if (t.x > 0 && t.x < POCKET_W - 1 && t.y > 0 && t.y < MOUTH_Y) set(t.x, t.y, MIDDLE, TileKind.Floor, DARK);
  };
  for (const c of third ? [fore, behind, other] : [fore, behind]) cut(c.tiles);
  cut(passage(rng, { x: mouth, y: MOUTH_Y }, fore));
  const inner = passage(rng, fore, behind);
  cut(inner);
  const far = passage(rng, fore, other);
  if (third) cut(far);
  for (let x = mouth - 1; x <= mouth + 1; x += 1) {
    set(x, MOUTH_Y - 1, MIDDLE, TileKind.Floor, DARK);
    set(x, MOUTH_Y, MIDDLE, TileKind.Ramp, DARK);
    set(x, MOUTH_Y, TOP, TileKind.Open, OUTSIDE);
    map.material[set(x, MOUTH_Y + 1, TOP, TileKind.Floor, OUTSIDE)] = rock;
  }

  const tile = (s: Spot, z = MIDDLE): TileIndex => map.index(s.x, s.y, z);
  // The holders lie about its middle, and the heap behind them, away from the door.
  const lairs = den.tiles.filter((t) => apart(t, den) <= 3 && map.kind[tile(t)] === TileKind.Floor);
  const heap = den.tiles.slice().sort((a, b) => apart(b, fore) - apart(a, fore) || a.y - b.y || a.x - b.x).filter((t) => apart(t, den) >= 2 && apart(t, den) <= 4).slice(0, 5);
  const posts: Spot[] = [];
  // Spread over them, the middle first: a step that has no factor of their number comes to each once.
  const stride = [7, 11, 13, 1].find((n) => n === 1 || lairs.length % n !== 0) as number;
  for (let k = 0; k < lairs.length; k += 1) posts.push(lairs[(k * stride + (lairs.length >> 1)) % lairs.length] as Spot);

  // The holders' door: the first of the way to them from which one of them is within a stone's throw.
  const path = denOther ? far : inner;
  const door = path.filter((_, k) => k % 9 === 4).find((t) => posts.some((l) => apart(l, t) <= DOOR_TILES)) ?? (path[path.length - 5] as Spot);

  // A low chamber under the deepest, where the mountain is warm.
  const pool: TileIndex[] = [];
  if (ground.volcano === true) {
    const low = hollow(rng, { x: deep.x, y: deep.y }, 6, 4);
    for (const t of low.tiles) set(t.x, t.y, LOW, TileKind.Floor, DARK);
    // The way down leans on the low chamber's wall, with the chamber's own floor over that wall.
    const leans = (t: Spot): boolean => ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).some(([dx, dy]) =>
      map.kind[map.index(t.x + dx, t.y + dy, LOW)] === TileKind.Wall && map.kind[map.index(t.x + dx, t.y + dy, MIDDLE)] === TileKind.Floor);
    const down = low.tiles.filter((t) => leans(t) && !heap.some((h) => apart(h, t) < 1) && !posts.slice(0, 9).some((l) => apart(l, t) < 1)).sort((a, b) => hand * (a.x - b.x) || a.y - b.y);
    const open = (t: Spot, way: boolean): void => {
      set(t.x, t.y, LOW, way ? TileKind.Ramp : TileKind.Floor, DARK);
      set(t.x, t.y, MIDDLE, way ? TileKind.Open : TileKind.Floor, DARK);
    };
    // Its hole may not cut a corner of the chamber off, the way down least of all.
    const whole = (t: Spot): boolean => {
      open(t, true);
      const { connectivity } = new PathingCore(map);
      if ([map.index(t.x, t.y, LOW), ...deep.tiles.map((d) => tile(d)).filter((i) => map.kind[i] === TileKind.Floor)].every((i) => connectivity.reachable(tile(fore), i, 'walker'))) return true;
      open(t, false);
      return false;
    };
    const way = down.find(whole) ?? down[0] ?? (low.tiles[0] as Spot);
    open(way, true);
    const magma = low.tiles.filter((t) => apart(t, way) >= 6);
    for (const t of magma) map.fluid[tile(t, LOW)] = FLUID_MAX_LEVEL | FLUID_TYPE_BIT | FLUID_SETTLED_BIT | FLUID_SOURCE_BIT;
    for (const t of low.tiles) {
      const near = Math.min(...magma.map((m) => apart(m, t)), POCKET_W);
      if (near <= 3) map.setFlag(tile(t, LOW), TileFlag.Lit, true);
      if (near >= 1 && near <= 2 && apart(t, way) >= 2) pool.push(tile(t, LOW));
    }
    if (pool.length === 0) pool.push(tile(low.tiles[low.tiles.length >> 1] as Spot, LOW));
  }

  // What the rock bears shows in the walls of the deepest chamber.
  const middle = (t: Spot): boolean => map.kind[tile(t)] === TileKind.Floor;
  const beside: { readonly wall: TileIndex; readonly stand: TileIndex }[] = [];
  for (const t of deep.tiles) {
    if (!middle(t)) continue;
    const wall = ([[0, -1], [1, 0], [-1, 0], [0, 1]] as const).map(([dx, dy]) => map.index(t.x + dx, t.y + dy, MIDDLE)).find((i) => map.kind[i] === TileKind.Wall);
    if (wall !== undefined && !beside.some((b) => b.wall === wall)) beside.push({ wall, stand: tile(t) });
  }
  const step = Math.max(1, Math.floor(beside.length / VEINS));
  const veins = beside.filter((_, k) => k % step === 0).slice(0, VEINS);

  return {
    map,
    edge: map.index(24, last, TOP),
    camp: map.index(mouth, MOUTH_Y + 6, TOP),
    way: [map.index(mouth, MOUTH_Y + 2, TOP), tile(fore), tile(door)],
    goal: tile(den),
    posts: posts.map((t) => tile(t)).filter((i) => map.kind[i] === TileKind.Floor),
    spots: {
      heap: heap.length > 0 ? heap.map((t) => tile(t)) : [tile(den)],
      rock: veins.map((v) => v.stand),
      pool: pool.length > 0 ? pool : [tile(deep)],
    },
    veins: veins.map((v) => v.wall),
  };
}
