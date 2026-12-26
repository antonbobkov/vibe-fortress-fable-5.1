/**
 * The ground of a goblin hold: `02-systems/27-sorties.md` § The fight, *The hold*.
 *
 * A wall of stone without and logs within, a walk on top of it behind battlements, and one gate of ironwood. Inside: a
 * yard with a fire, a roofed hall with a cellar under it, three huts, cages, a pen for the trollkin, stairs of earth up to
 * the walk, and a little door in the north for those who have had enough. Drawn from the place's seed alone, in whole numbers.
 */

import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { POCKET_H, POCKET_LEVELS, POCKET_W } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import { DARK, LOW, MIDDLE, OUTSIDE, TOP, clamp, type Ground, type Spot } from './ground-cave';

const YARD = MIDDLE;
const WALK = TOP;
const WALL_W = 30;
const WALL_H = 26;
/** Farther than a bow on the walk reaches: where a storm gathers. */
const BOWSHOT = 15;
const HALL_W = 14;
const HALL_H = 9;

/** What of a hold can be opened, and where one goes over. */
export interface HoldWays {
  /** The gate: its tiles, those of the walk over it, where they stand who hew at it and where its watch stands behind it. */
  readonly gate: { readonly tiles: readonly TileIndex[]; readonly over: readonly TileIndex[]; readonly stand: readonly TileIndex[]; readonly inside: TileIndex };
  /** Where a rope is thrown: the wall's outer tile, the battlement over it, the ground before it, and the top. */
  readonly rope: { readonly tile: TileIndex; readonly over: TileIndex; readonly foot: TileIndex; readonly top: TileIndex };
  /** The bars of the trollkin's pen, and the little door in the north. */
  readonly bars: readonly TileIndex[];
  readonly postern: readonly TileIndex[];
  /** The way round on the wall, in order, and the gaps of its battlements. */
  readonly round: readonly TileIndex[];
  readonly gaps: readonly TileIndex[];
}

export function holdGround(ground: { readonly seed: string; readonly rock?: string }, registry: Registry): Ground & { readonly hold: HoldWays } {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  const materials = registry.table<{ id: string }>('materials');
  const [loam, pine, ironwood, stone] = ['loam', 'pine', 'ironwood', materials.has(ground.rock ?? '') ? ground.rock as string : 'granite'].map((m) => materials.index(m)) as [number, number, number, number];
  map.material.fill(stone);
  map.kind.fill(TileKind.Wall);
  const at = (s: Spot, z = YARD): TileIndex => map.index(s.x, s.y, z);
  const set = (x: number, y: number, z: number, kind: TileKind, flags: number, material: number): TileIndex => {
    const i = map.index(x, y, z);
    map.kind[i] = kind;
    map.flags[i] = flags;
    map.material[i] = material;
    return i;
  };
  const last = POCKET_H - 1;
  for (let y = 0; y <= last; y += 1) {
    for (let x = 0; x < POCKET_W; x += 1) {
      set(x, y, YARD, TileKind.Floor, OUTSIDE | TileFlag.Grass, loam);
      set(x, y, WALK, TileKind.Open, OUTSIDE, loam);
    }
  }
  const BUILT = TileFlag.Discovered | TileFlag.Constructed;

  // ---------- the wall and its walk ----------
  /** Which side the gate, or the pen, is on; the rope goes over the other. */
  const hand = rng.int(0, 1) === 0 ? 1 : -1;
  const x0 = (POCKET_W - WALL_W) / 2 + rng.int(-1, 1);
  const x1 = x0 + WALL_W - 1;
  const y0 = 3 + rng.int(0, 1);
  const y1 = y0 + WALL_H - 1;
  const [ix0, ix1, iy0, iy1] = [x0 + 2, x1 - 2, y0 + 2, y1 - 2];
  const middle = (x0 + x1 + 1) >> 1;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const deep = Math.min(x - x0, x1 - x, y - y0, y1 - y);
      if (deep >= 2) {
        set(x, y, YARD, TileKind.Floor, OUTSIDE, loam);
        continue;
      }
      set(x, y, YARD, TileKind.Wall, BUILT, deep === 0 ? stone : pine);
      // Battlements: a merlon, a gap to shoot from, a merlon.
      const merlon = deep === 0 && ((x + y) % 2 === 0 || ((x === x0 || x === x1) && (y === y0 || y === y1)));
      set(x, y, WALK, merlon ? TileKind.Fortification : TileKind.Floor, OUTSIDE | TileFlag.Constructed, deep === 0 ? stone : pine);
    }
  }
  const round: Spot[] = [];
  for (let x = x0 + 1; x < x1; x += 1) round.push({ x, y: y0 + 1 });
  for (let y = y0 + 2; y < y1; y += 1) round.push({ x: x1 - 1, y });
  for (let x = x1 - 2; x > x0; x -= 1) round.push({ x, y: y1 - 1 });
  for (let y = y1 - 2; y > y0 + 1; y -= 1) round.push({ x: x0 + 1, y });

  /** A stair of earth up the inside of the wall. */
  const stair = (x: number, y: number): void => { set(x, y, YARD, TileKind.Ramp, OUTSIDE, loam); };

  // ---------- the gate ----------
  const south = rng.int(0, 2) > 0;
  const gx = middle + rng.int(-2, 1);
  const gy = iy0 + 13;
  const across = [-1, 0, 1];
  const tilesOf = (row: number): Spot[] => across.map((k) => (south ? { x: gx + k, y: y1 - row } : { x: hand > 0 ? x1 - row : x0 + row, y: gy + k }));
  const doors = [...tilesOf(0), ...tilesOf(1)];
  for (const s of doors) set(s.x, s.y, YARD, TileKind.Wall, BUILT, ironwood);
  // They wait well back from it: a keg has been heard of.
  const gateIn = tilesOf(7)[1] as Spot;
  if (south) {
    stair(gx - 5, iy1);
    stair(gx + 5, iy1);
  } else {
    stair(hand > 0 ? ix1 : ix0, gy - 5);
    stair(hand > 0 ? ix1 : ix0, gy + 5);
  }

  // ---------- the rope ----------
  const ropeX = hand > 0 ? x0 : x1;
  const ropeY = iy0 + 12 + rng.int(-1, 1);
  stair(hand > 0 ? ix0 : ix1, ropeY + 2);

  // ---------- the hall ----------
  const box = (x: number, y: number, w: number, h: number): Spot[] => {
    const inside: Spot[] = [];
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        const rim = dx === 0 || dy === 0 || dx === w - 1 || dy === h - 1;
        set(x + dx, y + dy, YARD, rim ? TileKind.Wall : TileKind.Floor, rim ? BUILT : DARK, rim ? pine : loam);
        set(x + dx, y + dy, WALK, TileKind.Floor, OUTSIDE | TileFlag.Constructed, pine);
        if (!rim) inside.push({ x: x + dx, y: y + dy });
      }
    }
    return inside;
  };
  const [hx, hy] = [middle - (HALL_W >> 1), iy0];
  const hall = box(hx, hy, HALL_W, HALL_H);
  const door = { x: middle - 1, y: hy + HALL_H - 1 };
  for (const x of [door.x, door.x + 1]) set(x, door.y, YARD, TileKind.Floor, DARK, loam);
  // Down through the floor at its far end, where the captain can see it from his bench.
  const down = { x: middle - 1 + rng.int(0, 1), y: hy + 2 };
  const cellar: Spot[] = [];
  for (let y = down.y + 1; y <= hy + 7; y += 1) for (let x = middle - 6; x <= middle + 5; x += 1) { set(x, y, LOW, TileKind.Floor, DARK, stone); if (y > down.y + 1) cellar.push({ x, y }); }
  set(down.x, down.y, LOW, TileKind.Ramp, DARK, stone);
  set(down.x, down.y, YARD, TileKind.Open, DARK, stone);

  // ---------- huts, pen, cages ----------
  /** A hut of three by three within, its door to the yard. */
  const hut = (x: number, y: number, doorNorth: boolean): Spot[] => {
    const inside = box(x, y, 5, 5);
    set(x + 2, doorNorth ? y : y + 4, YARD, TileKind.Floor, DARK, loam);
    return inside;
  };
  const from = (k: number, w = 1): number => (hand > 0 ? ix0 + k : ix1 - k - w + 1);
  const huts = [hut(from(1, 5), iy0 + 4, false), hut(from(1, 5), iy1 - 4, true), hut(from(20, 5), iy1 - 4, true)];

  const penX = from(20, 6);
  const pen: Spot[] = [];
  const bars: Spot[] = [];
  for (let y = iy0; y <= iy0 + 5; y += 1) {
    for (let x = penX; x < penX + 6; x += 1) {
      const side = x === (hand > 0 ? penX : penX + 5);
      if (y < iy0 + 5 && !side) { pen.push({ x, y }); continue; }
      set(x, y, YARD, TileKind.Wall, BUILT, pine);
      if (y === iy0 + 5 && !side && Math.abs(x - penX - 2.5) < 1) bars.push({ x, y });
    }
  }
  const cages = [2, 4, 6].map((k) => ({ x: from(k), y: iy0 + 10 }));
  const yard = [0, 1, 2, 3].map((k) => ({ x: from(18 + (k >> 1)), y: iy0 + 11 + (k % 2) }));
  const postern = [0, 1].map((k) => ({ x: from(2), y: y0 + k }));

  // ---------- where they are ----------
  const fire = { x: middle, y: iy0 + 13 };
  map.setFlag(at(fire), TileFlag.Ash, true);
  const free = (s: Spot): boolean => map.kind[at(s)] === TileKind.Floor;
  const apart = (a: Spot, b: Spot): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const about: Spot[] = [];
  for (let y = fire.y - 3; y <= fire.y + 3; y += 1) {
    for (let x = fire.x - 5; x <= fire.x + 5; x += 1) if (apart({ x, y }, fire) >= 2 && free({ x, y })) about.push({ x, y });
  }
  const seats = hall.filter((s) => free(s) && apart(s, down) > 1);
  const some = (of: readonly Spot[], k: number): Spot => of[(k * ([7, 11, 13, 1].find((n) => n === 1 || of.length % n !== 0) as number)) % of.length] as Spot;
  // The captain before his door, his second in the hall; then one by the fire for each one at table.
  const posts = [{ x: middle, y: door.y + 2 }, some(seats, 0), ...Array.from({ length: 40 }, (_, k) => (k % 2 === 0 ? some(about, k >> 1) : some(seats, (k >> 1) + 1)))];
  // The captains' beds are at the back of the hall; the rest lie along its walls and in the huts.
  const [hallTop, hallLow] = [hy + 1, hy + HALL_H - 2];
  const benches = hall.filter((s) => (s.x === hx + 1 || s.x === hx + HALL_W - 2 || s.y === hallLow) && apart(s, door) > 2 && apart(s, { x: door.x + 1, y: door.y }) > 2 && s.y > hallTop);
  const inHuts = Array.from({ length: 9 }, (_, k) => huts.flatMap((h) => h[(k * 2) % 9] as Spot)).flat();
  const beds = [{ x: hx + 1, y: hallTop }, { x: hx + HALL_W - 2, y: hallTop }, ...Array.from({ length: 27 }, (_, k) => [inHuts[k] as Spot, ...(k < benches.length ? [benches[k] as Spot] : [])]).flat()];

  const gate = tilesOf(0)[1] as Spot;
  const gaps: Spot[] = [];
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (map.kind[at({ x, y }, WALK)] === TileKind.Floor && Math.min(x - x0, x1 - x, y - y0, y1 - y) === 0) gaps.push({ x, y });
  gaps.sort((a, b) => apart(a, gate) - apart(b, gate) || a.y - b.y || a.x - b.x);
  const ropeInner = { x: hand > 0 ? x0 + 1 : x1 - 1, y: ropeY };
  // A stair may be stood on, and is no post.
  const ropeIn = { x: hand > 0 ? ix0 + 1 : ix1 - 1, y: ropeY + 2 };

  // ---------- the ways to it ----------
  const gather = { x: clamp(24 + rng.int(-2, 2), 4, POCKET_W - 5), y: Math.min(last - 2, y1 + BOWSHOT) };
  const foot = { x: ropeX - hand, y: ropeY };
  const aside = { x: clamp(ropeX - hand * 7, 1, POCKET_W - 2), y: Math.min(last - 4, y1 + 9) };
  const ways = [gather, foot, aside, ...tilesOf(-9)];
  for (let k = 0; k < 9; k += 1) {
    const s = { x: rng.int(1, POCKET_W - 2), y: rng.int(1, last - 6) };
    const clear = s.x < x0 - 2 || s.x > x1 + 2 || s.y > y1 + 3;
    if (!clear || ways.some((w) => apart(w, s) <= 2) || Math.abs(s.x - gx) <= 3 || (!south && Math.abs(s.y - gy) <= 4)) continue;
    set(s.x, s.y, YARD, TileKind.Boulder, OUTSIDE, stone);
  }

  return {
    map,
    edge: map.index(24, last, YARD),
    camp: map.index(24, last - 1, YARD),
    way: [at(gather)],
    byNight: [at(aside), at(foot)],
    goal: at(fire),
    posts: posts.map((s) => at(s)),
    gaps: [at(gateIn), at(ropeIn)],
    beds: beds.map((s) => at(s)),
    walk: gaps.map((s) => at(s, WALK)),
    pen: Array.from({ length: pen.length }, (_, k) => at(some(pen, k + 3))),
    spots: { cellar: cellar.map((s) => at(s, LOW)), yard: yard.map((s) => at(s)), cages: cages.map((s) => at(s)), cage: cages.map((s) => at(s)) },
    veins: [],
    hold: {
      gate: { tiles: doors.map((s) => at(s)), over: doors.map((s) => at(s, WALK)), stand: tilesOf(-1).map((s) => at(s)), inside: at(gateIn) },
      rope: { tile: at({ x: ropeX, y: ropeY }), over: at({ x: ropeX, y: ropeY }, WALK), foot: at(foot), top: at(ropeInner, WALK) },
      bars: bars.map((s) => at(s)),
      postern: postern.map((s) => at(s)),
      round: round.map((s) => at(s, WALK)),
      gaps: gaps.map((s) => at(s, WALK)),
    },
  };
}
