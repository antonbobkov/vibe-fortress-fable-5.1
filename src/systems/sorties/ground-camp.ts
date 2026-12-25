/**
 * The ground of a camp, bandits' or goblins': `02-systems/27-sorties.md` § The fight, *The camp*.
 *
 * One level of open ground and a ring of stakes on it with two gaps, one in the south and one in a side. Inside are a fire,
 * a tent for the hoard, a pen, a cage and four to six tents to sleep in. Drawn from the place's seed alone, in whole numbers.
 */

import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { POCKET_H, POCKET_LEVELS, POCKET_W } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import { OUTSIDE, type Ground } from './ground-cave';

const LEVEL = 1;
const RING_W = 20;
const RING_H = 16;
const TENT = 3;
/** How far before a gap a sneak gathers: out of the sight of its watch. */
const DOOR_TILES = 9;

interface Spot { readonly x: number; readonly y: number }

const apart = (a: Spot, b: Spot): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const clamp = (n: number, least: number, most: number): number => Math.max(least, Math.min(most, n));

export function campGround(ground: { readonly seed: string }, registry: Registry): Ground {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  const materials = registry.table<{ id: string }>('materials');
  const [loam, pine, leather, stone] = ['loam', 'pine', 'leather', 'granite'].map((m) => materials.index(m)) as [number, number, number, number];
  map.kind.fill(TileKind.Wall);
  map.material.fill(stone);
  const last = POCKET_H - 1;
  for (let y = 0; y <= last; y += 1) {
    for (let x = 0; x < POCKET_W; x += 1) {
      const i = map.index(x, y, LEVEL);
      map.kind[i] = TileKind.Floor;
      map.material[i] = loam;
      map.flags[i] = OUTSIDE | TileFlag.Grass;
      const above = map.index(x, y, LEVEL + 1);
      map.kind[above] = TileKind.Open;
      map.flags[above] = OUTSIDE;
    }
  }
  const at = (s: Spot): TileIndex => map.index(s.x, s.y, LEVEL);
  const put = (x: number, y: number, kind: TileKind, material: number): void => {
    const i = map.index(x, y, LEVEL);
    map.kind[i] = kind;
    map.material[i] = material;
    map.flags[i] = kind === TileKind.Wall ? TileFlag.Discovered | TileFlag.Constructed : OUTSIDE;
  };

  // The ring, trodden bare inside.
  const hand = rng.int(0, 1) === 0 ? 1 : -1;
  const middle = 24 + rng.int(-3, 3);
  const x0 = middle - (RING_W >> 1);
  const x1 = x0 + RING_W - 1;
  const y0 = 9 + rng.int(0, 2);
  const y1 = y0 + RING_H - 1;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const rim = x === x0 || x === x1 || y === y0 || y === y1;
      put(x, y, rim ? TileKind.Wall : TileKind.Floor, rim ? pine : loam);
    }
  }
  // Two gaps and no gate: one three wide and one of a single tile.
  const wideSouth = rng.int(0, 1) === 0;
  const south = { x: rng.int(x0 + 4, x1 - 4), y: y1 };
  const side = { x: hand > 0 ? x1 : x0, y: y0 + rng.int(6, 8) };
  for (let k = wideSouth ? -1 : 0; k <= (wideSouth ? 1 : 0); k += 1) put(south.x + k, south.y, TileKind.Floor, loam);
  for (let k = wideSouth ? 0 : -1; k <= (wideSouth ? 0 : 1); k += 1) put(side.x, side.y + k, TileKind.Floor, loam);

  const fire = { x: middle, y: y0 + 7 };
  map.setFlag(at(fire), TileFlag.Ash, true);

  /** A tent is a wall of hide at its back and hide on the ground before it, open to the fire. */
  const tent = (x: number, y: number, back: number): Spot[] => {
    const under: Spot[] = [];
    for (let dy = 0; dy < TENT; dy += 1) {
      for (let dx = 0; dx < TENT; dx += 1) {
        put(x + dx, y + dy, dy === back ? TileKind.Wall : TileKind.Floor, leather);
        if (dy !== back) under.push({ x: x + dx, y: y + dy });
      }
    }
    return under;
  };
  const hoard = tent(middle - hand * 6 - 1, fire.y - 1, 0);

  // The pen in the northern corner away from the side gap: a fence with a way out to the south.
  const penX = hand > 0 ? x0 + 1 : x1 - 5;
  for (let y = y0 + 1; y <= y0 + 4; y += 1) {
    for (let x = penX; x <= penX + 4; x += 1) {
      const fence = (y === y0 + 4 && x !== penX + 2) || x === (hand > 0 ? penX + 4 : penX);
      if (fence) put(x, y, TileKind.Wall, pine);
    }
  }
  const pen: Spot[] = [];
  for (let y = y0 + 1; y <= y0 + 3; y += 1) for (let x = penX + (hand > 0 ? 0 : 1); x <= penX + (hand > 0 ? 3 : 4); x += 1) pen.push({ x, y });
  const cage = { x: middle + hand * 4, y: fire.y - 2 };

  // The tents: along the northern side past the pen, and the southern one clear of the gap.
  const slots: { readonly x: number; readonly y: number; readonly back: number }[] = [];
  for (let k = 0; k < 4; k += 1) {
    const x = hand > 0 ? x1 - 4 - 4 * k : x0 + 2 + 4 * k;
    if (hand > 0 ? x > penX + 5 : x + TENT < penX) slots.push({ x, y: y0 + 1, back: 0 });
    const low = x0 + 2 + 4 * k;
    if (low + TENT <= south.x - 1 || low > south.x + 1) slots.push({ x: low, y: y1 - 3, back: 2 });
  }
  const tents = rng.int(4, 6);
  while (slots.length > tents) slots.splice(rng.int(0, slots.length - 1), 1);
  const under = slots.map((s) => tent(s.x, s.y, s.back));
  // One in each tent, and then the next in each.
  const beds = Array.from({ length: TENT * (TENT - 1) }, (_, k) => under.flatMap((t) => t[(k * 2 + (k >= 3 ? 1 : 0)) % t.length] ?? [])).flat();

  const free = (s: Spot): boolean => map.kind[at(s)] === TileKind.Floor;
  const around: Spot[] = [];
  for (let y = fire.y - 3; y <= fire.y + 3; y += 1) {
    for (let x = fire.x - 4; x <= fire.x + 4; x += 1) if (apart({ x, y }, fire) >= 2 && free({ x, y }) && apart({ x, y }, cage) > 0) around.push({ x, y });
  }
  const stride = [7, 11, 13, 1].find((n) => n === 1 || around.length % n !== 0) as number;
  const posts = around.map((_, k) => around[(k * stride) % around.length] as Spot);

  const beyond = (gap: Spot): readonly Spot[] => gap === south
    ? [{ x: clamp(south.x, 8, 39), y: y1 + 15 }, { x: south.x, y: y1 + DOOR_TILES }]
    : [{ x: clamp(side.x + hand * 7, 2, POCKET_W - 3), y: y1 + 8 }, { x: clamp(side.x + hand * DOOR_TILES, 2, POCKET_W - 3), y: side.y }];
  const [wide, narrow] = wideSouth ? [south, side] : [side, south];
  // Fallen stones outside, off the ways.
  const ways = [...beyond(south), ...beyond(side)];
  for (let k = 0; k < 8; k += 1) {
    const s = { x: rng.int(2, POCKET_W - 3), y: rng.int(4, last - 8) };
    const clear = s.x < x0 - 2 || s.x > x1 + 2 || s.y < y0 - 2 || s.y > y1 + 2;
    if (clear && Math.abs(s.x - south.x) > 2 && Math.abs(s.y - side.y) > 2 && ways.every((w) => apart(w, s) > 1)) put(s.x, s.y, TileKind.Boulder, stone);
  }
  return {
    map,
    edge: map.index(24, last, LEVEL),
    camp: map.index(24, last - 3, LEVEL),
    way: beyond(wide).map(at),
    byNight: beyond(narrow).map(at),
    goal: at(fire),
    posts: posts.map(at),
    gaps: [at(wide), at(narrow)],
    beds: beds.map(at),
    spots: { hoard: hoard.map(at), fire: around.filter((s) => apart(s, fire) === 2).map(at), pen: pen.map(at), cage: [at(cage)] },
    veins: [],
  };
}
