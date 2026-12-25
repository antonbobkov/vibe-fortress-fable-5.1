/**
 * The ground of a great beast's lair: `02-systems/27-sorties.md` § The fight, *The lair*.
 *
 * One great chamber at the end of a passage that bends, for a beast that lies under rock; for one that lies under the sky a
 * ring of crags and trees on open ground with one way in. The beast lies in the middle, and behind it all it has carried
 * home. Drawn from the place's seed alone, in whole numbers.
 */

import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { POCKET_H, POCKET_LEVELS, POCKET_W } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import { DARK, MIDDLE, OUTSIDE, TOP, apart, clamp, hollow, passage, type Ground, type Spot } from './ground-cave';

const MOUTH_Y = 29;
/** How near a tile of the heap is to the beast: whoever takes from it stands beside its sleep. */
const HEAP_NEAR = 2;
const HEAP_FAR = 5;

export function lairGround(ground: { readonly seed: string; readonly rock?: string; readonly sky?: boolean }, registry: Registry): Ground {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  const materials = registry.table<{ id: string }>('materials');
  const rock = materials.has(ground.rock ?? '') ? materials.index(ground.rock as string) : materials.index('granite');
  const soil = materials.index('loam');
  map.material.fill(rock);
  map.kind.fill(TileKind.Wall);
  const set = (x: number, y: number, z: number, kind: TileKind, flags: number, material = rock): TileIndex => {
    const i = map.index(x, y, z);
    map.kind[i] = kind;
    map.flags[i] = flags;
    map.material[i] = material;
    return i;
  };
  const last = POCKET_H - 1;
  const mouth = 24 + rng.int(-4, 4);
  const hand = rng.int(0, 1) === 0 ? 1 : -1;
  const den: Spot = { x: clamp(mouth + hand * rng.int(2, 8), 12, 35), y: 13 + rng.int(-1, 1) };
  const chamber = hollow(rng, den, 8, 7, MOUTH_Y - 6);
  const sky = ground.sky === true;
  const z = sky ? TOP : MIDDLE;
  const tile = (s: Spot, on = z): TileIndex => map.index(s.x, s.y, on);

  // The hillside, or the open ground round the crags.
  let foot = MOUTH_Y;
  const rim = new Set(chamber.tiles.map((t) => tile(t)));
  for (let x = 0; x < POCKET_W; x += 1) {
    foot = clamp(foot + rng.int(-1, 1), MOUTH_Y - 2, MOUTH_Y + 3);
    const from = sky ? 0 : Math.abs(x - mouth) <= 3 ? MOUTH_Y + 1 : foot;
    for (let y = from; y <= last; y += 1) set(x, y, TOP, TileKind.Floor, OUTSIDE | TileFlag.Grass, soil);
  }
  const way = passage(rng, { x: mouth, y: MOUTH_Y }, den);
  if (sky) {
    // Crags all round it, two deep, and one gap where the way goes in.
    const inside = new Set([...way.map((t) => tile(t)), ...rim]);
    for (let y = 1; y < MOUTH_Y; y += 1) {
      for (let x = 1; x < POCKET_W - 1; x += 1) {
        if (inside.has(tile({ x, y }))) continue;
        const near = chamber.tiles.some((t) => apart(t, { x, y }) <= 2);
        if (near) set(x, y, TOP, TileKind.Wall, TileFlag.Discovered);
      }
    }
    for (const t of chamber.tiles) set(t.x, t.y, TOP, TileKind.Floor, OUTSIDE, soil);
  } else {
    for (const t of [...chamber.tiles, ...way]) if (t.x > 0 && t.x < POCKET_W - 1 && t.y > 0 && t.y < MOUTH_Y) set(t.x, t.y, MIDDLE, TileKind.Floor, DARK);
    for (let x = mouth - 1; x <= mouth + 1; x += 1) {
      set(x, MOUTH_Y - 1, MIDDLE, TileKind.Floor, DARK);
      set(x, MOUTH_Y, MIDDLE, TileKind.Ramp, DARK);
      set(x, MOUTH_Y, TOP, TileKind.Open, OUTSIDE);
      set(x, MOUTH_Y + 1, TOP, TileKind.Floor, OUTSIDE);
    }
  }

  const path = way.filter((_, k) => k % 9 === 4);
  const door = path.find((t) => apart(t, den) <= 9) ?? den;
  const heap = chamber.tiles.filter((t) => apart(t, den) >= HEAP_NEAR && apart(t, den) <= HEAP_FAR && t.y <= den.y).sort((a, b) => apart(b, door) - apart(a, door) || a.y - b.y || a.x - b.x).slice(0, 6);
  return {
    map,
    edge: map.index(24, last, TOP),
    camp: map.index(mouth, MOUTH_Y + 7, TOP),
    way: [map.index(mouth, MOUTH_Y + 3, TOP), tile(door)],
    goal: tile(den),
    posts: [tile(den)],
    spots: { heap: heap.length > 0 ? heap.map((t) => tile(t)) : [tile(den)], beast: [tile(den)] },
    veins: [],
  };
}
