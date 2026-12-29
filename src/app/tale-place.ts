/**
 * The place of a tale's fight as it is shown (`02-systems/27-sorties.md` § The tale, *The place*): the small map's
 * ground with the land it lies in round it, grown over and lived in. All of it follows from the place's seed and its
 * land, so a place looks the same each time. The fight never hears of it: this is a map of the picture's own, and
 * `tale-readers.ts` lays the fight on it.
 *
 * Tiles here are the picture's, {@link LAND} further on in x and y than the small map's; levels are the same.
 */

import { FLUID_SETTLED_BIT, Map3D, TileFlag, TileKind } from '@core/map3d';
import { hashInts } from '@core/noise';
import { POCKET_H, POCKET_LEVELS, POCKET_W, type PocketInput } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import type { DressThing } from '@render/scene/dress';
import { OUTSIDE, type Ground } from '@systems/sorties/ground-cave';
import { buildGround } from './pocket';
import { dressHold } from './tale-hold-place';
import { type PlaceKit, dressOldPlace } from './tale-old-places';
import { dressSteading } from './tale-steading';

/** How much land lies round the small map on each side: whole chunks, and more than a view of it shows at the closest. */
export const LAND = 32;
const W = POCKET_W + 2 * LAND;
const H = POCKET_H + 2 * LAND;
const LEVELS = POCKET_LEVELS + 1;

interface Spot { readonly x: number; readonly y: number }

/** The ground of a camp has these besides; a cave's has none of them. */
type AnyGround = Ground & { readonly gaps?: readonly TileIndex[]; readonly beds?: readonly TileIndex[]; readonly byNight?: readonly TileIndex[] };

interface BiomeLike {
  readonly id: string;
  readonly treeDensity: number;
  readonly shrubDensity: number;
  readonly soil: readonly { readonly material: string; readonly weight: number }[];
}
interface PlantLike { readonly id: string; readonly kind: string; readonly biomes?: readonly { readonly biome: string; readonly weight: number }[] }

export interface TalePlace {
  readonly map: Map3D;
  readonly biome: string;
  /** What each tile of the small map was when the fight began: one that has changed since is shown as it is now. */
  readonly was: Uint8Array;
  readonly things: ReadonlyMap<TileIndex, readonly DressThing[]>;
  /** What burns or drifts there of itself. */
  readonly alive: ReadonlyMap<TileIndex, readonly DressThing[]>;
  readonly hill: ReadonlySet<TileIndex>;
  /** The stuff of the ground under a plant or a boulder, where it is not that of the rock beneath it. */
  readonly under: ReadonlyMap<TileIndex, number>;
  /** Where the party sets a torch down as it comes by, in its order. */
  readonly torches: readonly TileIndex[];
  /** What is lit without the party: a camp's fire, a pool of magma. */
  readonly fires: readonly { readonly tile: TileIndex; readonly strength: number; readonly reach: number }[];
}

/** The tile of the picture where a tile of the small map lies, and back; -1 for one out in the land. */
export const toPlace = (i: TileIndex): TileIndex => {
  const plane = POCKET_W * POCKET_H;
  const z = Math.floor(i / plane);
  const at = i - z * plane;
  return (z * H + Math.floor(at / POCKET_W) + LAND) * W + (at % POCKET_W) + LAND;
};
export const fromPlace = (i: TileIndex): TileIndex => {
  const x = (i % W) - LAND;
  const row = Math.floor(i / W);
  const z = Math.floor(row / H);
  const y = row - z * H - LAND;
  return x < 0 || y < 0 || x >= POCKET_W || y >= POCKET_H || z >= POCKET_LEVELS ? -1 : (z * POCKET_H + y) * POCKET_W + x;
};

const N8: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const COLD: ReadonlySet<string> = new Set(['alpine', 'cold_steppe', 'glacier', 'mountain', 'taiga', 'tundra']);
const DRY: ReadonlySet<string> = new Set(['desert', 'badlands']);
const HOT: ReadonlySet<string> = new Set(['desert', 'savanna', 'tropical_forest', 'badlands']);
const WINTER = 3;

/** What grows in the dark; a cave has two of them. */
const FUNGI = ['glowcap_patch', 'dimcap_patch', 'pale_bell_patch', 'sporecloth_patch', 'sweetroot_patch'] as const;

/**
 * `biome`: the land the place lies in, when the hall still knows; `season`: of the fight; `made`: the ground they fought on, as
 * it was when the fight began, from its film.
 */
export function talePlace(input: PocketInput, registry: Registry, land: { readonly biome?: string; readonly season: number }, made: Ground = buildGround(input.ground, registry)): TalePlace {
  const ground: AnyGround = made;
  const { seed } = input.ground;
  const salt = seedFor(seed, 'places.dress');
  const rng = new RngStream(salt);
  const materials = registry.table<{ id: string }>('materials');
  const biomes = registry.table<BiomeLike>('biomes');
  const biome = land.biome !== undefined && biomes.has(land.biome) ? land.biome : ['temperate_forest', 'temperate_hills', 'temperate_grassland', 'dark_forest'][rng.int(0, 3)] as string;
  const row = biomes.byId(biome) as BiomeLike;
  const mat = (id: string): number => materials.index(id);
  const soil = mat(row.soil[0]?.material ?? 'silt');
  const trodden = mat(DRY.has(biome) ? row.soil[0]?.material ?? 'sand' : 'loam');
  const rock = ground.map.materialAt(0);

  const map = new Map3D(W, H, LEVELS);
  const things = new Map<TileIndex, DressThing[]>();
  const alive = new Map<TileIndex, DressThing[]>();
  const hill = new Set<TileIndex>();
  const grounds = new Map<TileIndex, number>();
  const chance = (what: number, x: number, y: number): number => hashInts(salt, what, x, y) % 1000;
  /** Slow change over the place, 0 to 1000, each `what` with a period of its own: its points are drawn once. */
  const nets = new Map<number, Float32Array>();
  const drift = (what: number, x: number, y: number, period: number): number => {
    const across = Math.ceil(W / period) + 2;
    let net = nets.get(what);
    if (net === undefined) {
      net = Float32Array.from({ length: across * across }, (_, k) => hashInts(salt, what, k) % 1001);
      nets.set(what, net);
    }
    const [cx, cy] = [Math.floor(x / period), Math.floor(y / period)];
    const [fx, fy] = [x / period - cx, y / period - cy];
    const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const k = cy * across + cx;
    const north = (net[k] as number) * (1 - sx) + (net[k + 1] as number) * sx;
    const south = (net[k + across] as number) * (1 - sx) + (net[k + across + 1] as number) * sx;
    return north * (1 - sy) + south * sy;
  };
  const at = (s: Spot, z: number): TileIndex => map.index(s.x, s.y, z);
  const put = (i: TileIndex, thing: DressThing, into = things): void => {
    const list = into.get(i);
    if (list === undefined) into.set(i, [thing]);
    else list.push(thing);
  };
  const spotOf = (i: TileIndex): Spot & { readonly z: number } => map.unpack(toPlace(i));

  // The small map in the middle of it.
  const was = Uint8Array.from(ground.map.kind);
  for (let i = 0; i < was.length; i += 1) {
    const j = toPlace(i);
    map.kind[j] = was[i] as number;
    map.material[j] = ground.map.materialAt(i);
    map.flags[j] = ground.map.flagsAt(i);
    map.fluid[j] = ground.map.fluid[i] as number;
  }

  // ---------- the land ----------

  const edge = spotOf(ground.edge);
  const camp = spotOf(ground.camp);
  const top = edge.z;
  const { kind } = input.ground;
  const cave = kind === 'cave';
  /** Under a hill, or on open ground. */
  const hilly = cave || kind === 'ruin' || (kind === 'lair' && input.ground.sky !== true);
  const open = (x: number, y: number): boolean => map.kindAt(map.index(x, y, top)) !== TileKind.Wall;
  /** The hill's foot by column: the small map's own, and on from there on either side. */
  const foot = new Int16Array(W);
  if (hilly) {
    for (let x = LAND; x < LAND + POCKET_W; x += 1) {
      let y = LAND;
      while (y < H - 1 && !open(x, y)) y += 1;
      foot[x] = y;
    }
    const walk = (x: number, from: number, step: number): void => {
      let y = from;
      let lean = rng.int(-1, 1);
      for (let k = x; k >= 0 && k < W; k += step) {
        if (rng.chance(180)) lean = rng.int(-1, 1);
        if (rng.chance(420)) y = Math.max(LAND + 6, Math.min(LAND + 34, y + (rng.chance(700) ? lean : rng.int(-1, 1))));
        foot[k] = y;
      }
    };
    walk(LAND - 1, foot[LAND] as number, -1);
    walk(LAND + POCKET_W, foot[LAND + POCKET_W - 1] as number, 1);
  }
  const inside = (x: number, y: number): boolean => x >= LAND && y >= LAND && x < LAND + POCKET_W && y < LAND + POCKET_H;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const under = y < (foot[x] as number);
      const mine = inside(x, y);
      for (let z = 0; z < LEVELS; z += 1) {
        const i = map.index(x, y, z);
        if (mine && z < POCKET_LEVELS) {
          // The rock is known all through: a cut hill, not a hole in the night.
          if (map.kindAt(i) === TileKind.Wall) {
            map.flags[i] = map.flagsAt(i) | TileFlag.Discovered;
            if (z < top && !under) map.material[i] = z === top - 1 && !hilly ? soil : (map.materialAt(i));
          } else if (z === top && map.hasFlag(i, TileFlag.Grass)) map.material[i] = soil;
        } else {
          const wall = z < top || (z === top && under);
          map.kind[i] = wall ? TileKind.Wall : z === top ? TileKind.Floor : TileKind.Open;
          map.material[i] = wall ? rock : soil;
          map.flags[i] = wall ? TileFlag.Discovered : z === top ? OUTSIDE | TileFlag.Grass : OUTSIDE;
        }
      }
      if (!under) continue;
      hill.add(map.index(x, y, top));
      const over = map.index(x, y, top + 1);
      map.kind[over] = TileKind.Floor;
      map.material[over] = soil;
      map.flags[over] = OUTSIDE | TileFlag.Grass;
    }
  }

  // ---------- the way there ----------

  // It comes up from the south, through the party's edge, to the mouth or the fire.
  const goal = hilly || kind === 'lair' ? spotOf(ground.way[0] ?? ground.camp) : spotOf(ground.gaps?.[0] ?? ground.goal);
  const way: Spot[] = [{ x: edge.x + rng.int(-9, 9), y: H + 2 }, { x: edge.x + rng.int(-3, 3), y: edge.y + 13 }, edge, camp, goal];
  if (kind === 'lair' && !hilly) way.push(...ground.way.slice(1).map(spotOf));
  if (!hilly) way.push(spotOf(ground.goal));
  /** The way round to a camp's small gap, where no path is. */
  const round = ground.byNight === undefined ? [] : [camp, ...ground.byNight.map(spotOf), spotOf(ground.gaps?.[1] ?? ground.goal)];
  const off = (x: number, y: number, along: readonly Spot[] = way): number => {
    let best = Infinity;
    for (let k = 1; k < along.length; k += 1) {
      const [a, b] = [along[k - 1] as Spot, along[k] as Spot];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / Math.max(1, dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, y - a.y - t * dy));
    }
    return best;
  };
  const weights = (kind: string): { readonly id: string; readonly weight: number }[] =>
    registry.table<PlantLike>('plants').ids().flatMap((id) => {
      const p = registry.table<PlantLike>('plants').byId(id) as PlantLike;
      const weight = p.kind === kind ? p.biomes?.find((b) => b.biome === biome)?.weight ?? 0 : 0;
      return weight > 0 && materials.has(id) ? [{ id, weight }] : [];
    });
  const [trees, shrubs] = [weights('tree'), weights('shrub')];
  const pick = (rows: readonly { readonly id: string; readonly weight: number }[], roll: number): string => {
    let left = roll % Math.max(1, rows.reduce((sum, r) => sum + r.weight, 0));
    for (const r of rows) {
      left -= r.weight;
      if (left < 0) return r.id;
    }
    return rows[0]?.id ?? '';
  };
  /** A plant or a boulder on a tile: the ground under it is drawn of the rock below, so without grass on it the floor's own stuff is kept for that. The rock itself stays as it is: it is seen from within the hill and from a cave. */
  const stand = (i: TileIndex, kind: TileKind, material: number): void => {
    const under = map.below(i);
    if (map.kindAt(under) === TileKind.Wall && !(map.hasFlag(i, TileFlag.Grass) && map.hasFlag(i, TileFlag.Outdoor))) grounds.set(i, map.materialAt(i));
    map.kind[i] = kind;
    map.material[i] = material;
  };
  const grow = (i: TileIndex, kind: TileKind, id: string): void => { stand(i, kind, mat(id)); };

  // A pond in the meadow, where the land has water, off to a side of the way.
  const pond = new Set<TileIndex>();
  if (biome === 'wetland' || (!DRY.has(biome) && rng.chance(550))) {
    const side = rng.int(0, 1) === 0 ? -1 : 1;
    const mid = { x: edge.x + side * rng.int(14, 19), y: LAND + rng.int(35, 44) + (hilly ? 0 : POCKET_H - 26) };
    const [rx, ry] = [rng.int(3, 5), rng.int(2, 4)];
    for (let y = mid.y - 7; y <= mid.y + 7; y += 1) {
      for (let x = mid.x - 7; x <= mid.x + 7; x += 1) {
        const d = Math.hypot((x - mid.x) / rx, (y - mid.y) / ry) + (drift(3, x, y, 3) - 500) / 1300;
        const i = map.index(x, y, top);
        if (d > 1.35 || off(x, y) < 5 || map.kindAt(i) !== TileKind.Floor || !map.hasFlag(i, TileFlag.Grass)) continue;
        if (d <= 1) {
          map.fluid[i] = (d < 0.6 ? 5 : 3) | FLUID_SETTLED_BIT;
          map.flags[i] = map.flagsAt(i) & ~TileFlag.Grass;
          pond.add(i);
        } else if (chance(4, x, y) < 330 && materials.has('reed_bed')) grow(i, TileKind.Shrub, 'reed_bed');
        else map.flags[i] = map.flagsAt(i) | TileFlag.Mud;
      }
    }
  }

  const snowy = land.season === WINTER && !HOT.has(biome);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const high = hill.has(map.index(x, y, top));
      const i = map.index(x, y, high ? top + 1 : top);
      if (map.kindAt(i) !== TileKind.Floor || !map.hasFlag(i, TileFlag.Outdoor) || pond.has(i)) continue;
      const grass = map.hasFlag(i, TileFlag.Grass);
      // The way wanders where nobody has to stand on it.
      const bend = Math.min(1, Math.max(Math.abs(y - edge.y), Math.abs(y - camp.y)) / 9) * Math.min(1, Math.abs(y - camp.y) / 5);
      const trail = high ? 20 : off(x + ((drift(50, 0, y, 9) - 500) / 90) * bend, y);
      // They come in a row and straight on, so what stands keeps off the straight way too.
      const far = high ? 20 : Math.min(trail, off(x, y), off(x, y, round) + 2.5);
      if (!high && grass && trail < 0.6 + drift(5, x, y, 3) / 850 + (chance(51, x, y) - 500) / 900) {
        // Trodden bare, with wheel mud in the low spots.
        map.flags[i] = (map.flagsAt(i) & ~TileFlag.Grass) | (!DRY.has(biome) && drift(6, x, y, 4) > 790 ? TileFlag.Mud : 0);
        map.material[i] = trodden;
        continue;
      }
      if (snowy && drift(7, x, y, 6) > (COLD.has(biome) ? 180 : 470)) map.flags[i] = map.flagsAt(i) | TileFlag.Snow;
      if (!grass) continue;
      if (DRY.has(biome)) map.flags[i] = map.flagsAt(i) & ~TileFlag.Grass;
      const wood = drift(8, x, y, 11);
      // On the hill's rim over the mouth nothing hides who comes and goes.
      const rim = high ? (foot[x] as number) - y : 9;
      const room = high ? (rim <= 1 ? 0 : 1) : Math.max(0, Math.min(1, (far - 5) / 7)) * (inside(x, y) ? 0.7 : 1);
      // A camp stands in a clearing: whoever runs from it, or after him, may come by anywhere.
      const cleared = !hilly && inside(x, y);
      const treed = cleared ? 0 : row.treeDensity * 1.9 * room * Math.max(0, wood - 260) / 500;
      const roll = chance(9, x, y);
      if (trees.length > 0 && roll < treed) grow(i, TileKind.Tree, pick(trees, hashInts(salt, 10, x, y)));
      else if (trees.length > 0 && roll < treed * 1.25 + 4 && far > 3 && !cleared) grow(i, TileKind.Sapling, pick(trees, hashInts(salt, 10, x, y)));
      else if (shrubs.length > 0 && far > 2.4 && chance(11, x, y) < 12 + row.shrubDensity * 0.5 * Math.max(0, drift(12, x, y, 7) - 400) / 600) grow(i, TileKind.Shrub, pick(shrubs, hashInts(salt, 13, x, y)));
      else if (chance(14, x, y) < (high ? 22 : inside(x, y) ? 0 : 7)) {
        stand(i, TileKind.Boulder, rock);
      }
    }
  }

  // ---------- the place itself ----------

  const torches: TileIndex[] = [];
  const fires: { tile: TileIndex; strength: number; reach: number }[] = [];
  const floor = (i: TileIndex): boolean => map.kindAt(i) === TileKind.Floor;
  const walls = (s: Spot, z: number): number => N8.filter(([dx, dy]) => map.kindAt(map.index(s.x + dx, s.y + dy, z)) === TileKind.Wall).length;
  const apart = (a: Spot, b: Spot): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const bones = (s: Spot, z: number, k: number): void => {
    const i = at(s, z);
    if (!floor(i) || things.has(i)) return;
    const which = hashInts(salt, 20, k, s.x) % 10;
    const lie = { dx: (chance(21, s.x, s.y) % 9) - 4, dy: (chance(22, s.x, s.y) % 5) - 2, facing: chance(23, s.x, s.y) % 4 };
    if (which < 4) put(i, { key: 'item:bone_pile', color: 'bone_white', ...lie, glyph: ['%', 'bone_white'] });
    else if (which < 6) put(i, { key: 'item:skull', color: 'bone_white', ...lie, glyph: ['%', 'bone_white'] });
    else put(i, { key: which < 9 ? 'skeleton:quadruped' : 'skeleton:bird', color: 'bone_white', ...lie, glyph: ['%', 'bone_white'] });
  };

  if (cave) {
    const z = top - 1;
    const den = spotOf(ground.goal);
    const [mouth, fore, door] = ground.way.map(spotOf) as unknown as [Spot, Spot, Spot];
    const floors: Spot[] = [];
    for (let y = LAND; y < LAND + POCKET_H; y += 1) for (let x = LAND; x < LAND + POCKET_W; x += 1) if (floor(map.index(x, y, z))) floors.push({ x, y });
    const beds = ground.posts.slice(0, input.holders.length).map(spotOf);
    const kept = [...beds, ...Object.values(ground.spots).flat().map(spotOf)];
    const busy = (s: Spot): boolean => kept.some((b) => apart(b, s) < 1);

    // Nothing stands on any short way from the mouth to where they lie: `detour` is how much longer the way over a tile is.
    const steps = (from: Spot): Int16Array => {
      const out = new Int16Array(W * H).fill(-1);
      const queue = [from.y * W + from.x];
      out[queue[0] as number] = 0;
      for (const here of queue) {
        for (const [dx, dy] of N8) {
          const next = here + dy * W + dx;
          if (out[next] !== -1 || map.kindAt(z * W * H + next) === TileKind.Wall) continue;
          out[next] = (out[here] as number) + 1;
          queue.push(next);
        }
      }
      return out;
    };
    const near = (s: Spot): number => Math.hypot(s.x - mouth.x, s.y - mouth.y);
    const [out, back] = [steps(floors.reduce((a, b) => (near(b) < near(a) ? b : a))), steps(den)];
    const detour = (s: Spot): number => {
      const over = (t: Spot): number => (out[t.y * W + t.x] as number) + (back[t.y * W + t.x] as number);
      return over(s) - over(den);
    };

    // Water stands in the corner furthest from where anybody goes.
    const quiet = (s: Spot): number => Math.min(9, ...[fore, door, den].map((p) => apart(p, s)), ...beds.map((b) => 3 * apart(b, s)));
    const pool: Spot[] = [];
    const from = floors.filter((s) => walls(s, z) >= 2 && !busy(s) && detour(s) > 3 && beds.every((b) => apart(b, s) > 2)).sort((a, b) => quiet(b) - quiet(a) || a.y - b.y || a.x - b.x)[0];
    if (from !== undefined && !DRY.has(biome)) {
      const most = rng.int(6, 11);
      const far = (s: Spot): number => Math.hypot(s.x - from.x, s.y - from.y) + chance(30, s.x, s.y) / 700;
      const near = floors.filter((s) => apart(s, from) <= 3 && !busy(s) && detour(s) > 1 && beds.every((b) => apart(b, s) > 1));
      for (let next: Spot | undefined = from; next !== undefined && pool.length < most;) {
        pool.push(next);
        next = near.filter((s) => !pool.includes(s) && pool.some((p) => Math.abs(p.x - s.x) + Math.abs(p.y - s.y) === 1)).sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x)[0];
      }
      if (pool.length < 4) pool.length = 0;
      pool.forEach((s, k) => { map.fluid[at(s, z)] = (k < pool.length / 2 ? 4 : 2) | FLUID_SETTLED_BIT; });
      if (pool.length > 0) put(at(from, z), { key: 'fx:veil/mist', anim: 'drift', moves: true, dy: -6, alpha: 0.7 }, alive);
    }
    const wet = (s: Spot): number => (pool.length === 0 ? 9 : Math.min(...pool.map((p) => Math.hypot(p.x - s.x, p.y - s.y))));

    const two = [FUNGI[rng.int(0, 2)] as string, FUNGI[rng.int(0, FUNGI.length - 1)] as string].filter((id) => materials.has(id));
    const giant = materials.has('tower_shroom') ? rng.int(1, 3) : 0;
    let grown = 0;
    const crawlers = input.holders.some((h) => registry.table<{ id: string; plan: string }>('creatures').byId(h.species)?.plan === 'crawler');
    for (const s of floors) {
      const i = at(s, z);
      const [w, wetness, corner] = [walls(s, z), wet(s), !busy(s) && detour(s) > 3];
      if (wetness === 0) continue;
      // Earth lies over the rock; near the water it is mud and moss, and moss along the walls.
      map.material[i] = mat('cave_loam');
      if (wetness < 1.5) map.flags[i] = map.flagsAt(i) | TileFlag.Mud;
      else if (drift(32, s.x, s.y, 4) + (wetness < 3.5 ? 200 : 0) + w * 40 + (chance(31, s.x, s.y) - 500) / 5 > 800) map.flags[i] = map.flagsAt(i) | TileFlag.Grass;
      if (!corner) continue;
      const roll = chance(33, s.x, s.y);
      if (grown < giant && w >= 4 && roll < 260) {
        grow(i, TileKind.Tree, 'tower_shroom');
        grown += 1;
      } else if (two.length > 0 && roll < (wetness < 3 ? 380 : w > 0 ? 120 : 14)) grow(i, TileKind.Shrub, two[roll % two.length] as string);
      else if (w >= 3 && roll < 330) {
        stand(i, TileKind.Boulder, rock);
      } else if (w > 0 && roll < 520) put(i, { key: `fx:wreck/${roll % 2}`, anim: 'stain', color: 'gray', flat: true });
      else if (crawlers && w >= 4) map.flags[i] = map.flagsAt(i) | TileFlag.Web;
    }

    // Where they sleep, and what they have eaten.
    beds.forEach((b, k) => { put(at(b, z), { key: 'place:nest', variant: k % 3, flat: true, glyph: ['≈', 'flax_straw'] }); });
    const round = floors.filter((s) => apart(s, den) <= 6 && !busy(s) && wet(s) > 1);
    for (let k = 0; k < 9 && round.length > 0; k += 1) bones(round[rng.int(0, round.length - 1)] as Spot, z, k);
    // One who came here before them.
    const before = floors.filter((s) => walls(s, z) >= 1 && !busy(s) && !things.has(at(s, z)) && apart(s, fore) <= 6 && wet(s) > 1);
    if (before.length > 0 && rng.chance(700)) {
      const s = before[rng.int(0, before.length - 1)] as Spot;
      const i = at(s, z);
      map.kind[i] = TileKind.Floor;
      things.set(i, [{ key: 'skeleton:humanoid', color: 'bone_white', glyph: ['%', 'bone_white'] }, { key: 'item:helm', color: 'brown', dx: 9, dy: 4 }, { key: 'item:shield', color: 'oak_brown', dx: -10, dy: 5 }]);
    }
    for (let k = 0; k < 4; k += 1) bones({ x: mouth.x + rng.int(-6, 6), y: mouth.y + rng.int(0, 5) }, top, 20 + k);
    // Stones that have come down the hill, on both sides of the mouth.
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k += 1) {
        const x = mouth.x + side * rng.int(3, 6);
        const i = map.index(x, (foot[x] as number) + rng.int(0, 1), top);
        if (!floor(i) || things.has(i)) continue;
        stand(i, TileKind.Boulder, rock);
      }
    }

    // The party's torches: at the mouth, where the passage opens, at the holders' door and among them.
    const beside = (s: Spot, on: number, reach: number): void => {
      const rows = (on === z ? floors : N8.flatMap(([dx, dy]) => [{ x: s.x + 2 * dx, y: s.y + 2 * dy }, { x: s.x + dx * 3, y: s.y + dy * 2 }]))
        .filter((t) => floor(at(t, on)) && apart(t, s) <= reach && apart(t, s) >= 1 && !things.has(at(t, on)) && !busy(t) && (on !== z || wet(t) > 0) && torches.every((o) => apart(map.unpack(o), t) > 3 || map.zOf(o) !== on));
      const best = rows.sort((a, b) => walls(b, on) - walls(a, on) || apart(a, s) - apart(b, s) || a.y - b.y || a.x - b.x)[0];
      if (best !== undefined) torches.push(at(best, on));
    };
    beside(camp, top, 3);
    beside(mouth, top, 3);
    beside(fore, z, 4);
    beside(door, z, 3);
    beside(den, z, 5);
    beside(den, z, 5);
    // The low chamber's magma lights the walls round it.
    for (let i = 0; i < POCKET_W * POCKET_H; i += 7) if (((ground.map.fluid[i] as number) & 7) > 0) fires.push({ tile: toPlace(i), strength: 0.5, reach: 4 });
  } else if (kind !== 'camp') {
    // A mound is drawn as the hill it is, green on top.
    if (kind === 'mounds') for (let i = 0; i < was.length; i += 1) if (was[i] === TileKind.Wall && map.zOf(toPlace(i)) === top) hill.add(toPlace(i));
    if (kind === 'lair' && !hilly) {
      // The crags stand two levels high, bare on top.
      for (let y = LAND; y < LAND + POCKET_H; y += 1) {
        for (let x = LAND; x < LAND + POCKET_W; x += 1) {
          if (open(x, y)) continue;
          hill.add(map.index(x, y, top));
          const over = map.index(x, y, top + 1);
          map.kind[over] = TileKind.Floor;
          map.material[over] = rock;
          map.flags[over] = OUTSIDE;
        }
      }
    }
    const kit: PlaceKit = {
      input, ground, map, rng, top, box: { x: LAND, y: LAND, w: POCKET_W, h: POCKET_H }, things, toPlace, chance, drift, bones, loam: mat('cave_loam'),
      put: (i, thing, moving) => { put(i, thing, moving === true ? alive : things); },
    };
    if (kind === 'steading' || kind === 'hold') {
      const theirs = kind === 'hold' ? dressHold(kit) : dressSteading(kit);
      torches.push(...theirs.torches);
      fires.push(...theirs.fires);
    } else torches.push(...dressOldPlace(kit));
  } else {
    const fire = spotOf(ground.goal);
    put(at(fire, top), { key: 'building:hearth', color: 'gray', moves: true, glyph: ['☼', 'ember_orange'] }, alive);
    fires.push({ tile: at(fire, top), strength: 0.9, reach: 8 });
    // Logs to sit on round the fire, and their beds in the tents.
    for (const [dx, dy] of [[-2, 0], [2, 1], [0, 2], [-1, -2]] as const) {
      const i = map.index(fire.x + dx, fire.y + dy, top);
      if (floor(i)) put(i, { key: 'pile:log', color: 'oak_brown', dy: 2, glyph: ['=', 'oak_brown'] });
    }
    (ground.beds ?? []).slice(0, Math.max(6, input.holders.length)).forEach((b, k) => {
      put(toPlace(b), { key: k % 3 === 0 ? 'building:straw_pallet' : 'building:pallet', color: k % 3 === 0 ? 'flax_straw' : 'hide_brown', facing: k % 4, flat: true, glyph: ['≈', 'flax_straw'] });
    });
    (ground.spots['hoard'] ?? []).slice(0, 4).forEach((h, k) => { put(toPlace(h), { key: k % 2 === 0 ? 'building:chest' : 'item:barrel', color: 'oak_brown', dy: k % 2 === 0 ? 0 : -3, glyph: ['■', 'oak_brown'] }); });
    (ground.spots['pen'] ?? []).forEach((p, k) => { if (k % 2 === 0) put(toPlace(p), { key: 'item:straw', color: 'flax_straw', flat: true, dx: (k % 5) * 2 - 4 }); });
    for (const c of ground.spots['cage'] ?? []) put(toPlace(c), { key: 'building:cage_building', color: 'dark_gray', glyph: ['#', 'gray'] });
    for (const g of ground.gaps ?? []) {
      const s = spotOf(g);
      for (const [dx, dy] of [[-2, 1], [2, 1], [1, -2], [1, 2]] as const) {
        const i = map.index(s.x + dx, s.y + dy, top);
        if (!floor(i) || torches.length >= 12 || things.has(i)) continue;
        put(i, { key: 'place:torch', moves: true, glyph: ['¡', 'ember_orange'] }, alive);
        fires.push({ tile: i, strength: 0.6, reach: 4 });
        break;
      }
    }
    // The wood of the stakes grew here.
    for (let k = 0; k < 26 && trees.length > 0; k += 1) {
      const s = { x: LAND + rng.int(1, POCKET_W - 2), y: LAND + rng.int(1, POCKET_H - 2) };
      const i = at(s, top);
      if (!floor(i) || !map.hasFlag(i, TileFlag.Grass) || off(s.x, s.y) < 3 || pond.has(i) || things.has(i)) continue;
      put(i, { key: `plant:${pick(trees, hashInts(salt, 40, k))}`, anim: 'stump', glyph: ['o', 'oak_brown'] });
    }
    for (let k = 0; k < 7; k += 1) bones({ x: fire.x + rng.int(-8, 8), y: fire.y + rng.int(-5, 6) }, top, k);
    // Bare ground, and worn to mud between the tents.
    for (let y = LAND; y < LAND + POCKET_H; y += 1) {
      for (let x = LAND; x < LAND + POCKET_W; x += 1) {
        const i = map.index(x, y, top);
        if (floor(i) && !map.hasFlag(i, TileFlag.Grass) && map.materialAt(i) === mat('loam') && drift(41, x, y, 4) > 610) map.flags[i] = map.flagsAt(i) | TileFlag.Mud;
      }
    }
    torches.push(at({ x: camp.x + 2, y: camp.y }, top));
  }

  return { map, biome, was, things, alive, hill, under: grounds, torches: torches.filter(floor), fires };
}
