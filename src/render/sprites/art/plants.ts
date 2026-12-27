/**
 * T-954: the plants' own art (23 § Graphical mode › Plants; `01-architecture/graphical-mode.md`
 * § The sprite atlas). One sprite per row of the `plants` table, keyed `plant:<id>`, drawn in colour
 * (`tint: 'none'`): a plant's colours change with its season and its stage, which one multiplied
 * colour cannot do. The shared pictures by kind (`plant-kind:<kind>`) are T-941's, in `plants-base.ts`.
 *
 * Each sprite's animations are the states the plants layer picks from, one frame each:
 *
 * - trees and fungus trees: `spring-a` … `winter-b` (four seasons, two shapes by tile hash), the
 *   three seasons but winter under fresh snow (`spring-a-snow` …, a snow cap on the season's
 *   crown), `sapling`, `sapling-snow` and `stump` ({@link treeAnim}); a fungus tree has no seasons
 *   and draws them alike;
 * - crops and cave crops: `stage0` … `stage3` and `withered` ({@link cropAnim});
 * - shrubs and wild patches: `fruit` and `bare`, `winter-fruit` and `winter-bare`, and under
 *   fresh snow out of winter `snow-fruit` and `snow-bare`, the season's look with snow on it
 *   ({@link shrubAnim}); a cavern patch has no winter and no snow and draws them alike.
 *
 * The style is the classic one: masses lit from the upper left in four bands (a highlight, the top
 * at full light, the lower left at 0.8 and the lower right at 0.6), trunks and stalks as lit boxes
 * of the thing basis, a one-pixel dark outline round everything that stands, and a soft shadow on
 * the ground. Whole pixels, no smoothing, no random stream: every variation is `hash01`.
 */

import { defineSprite, type SpriteDrawContext } from '../registry';
import { drawBox, hash01, lit, litBox, mix, outline, type Point, project, type Raster, type Rgb, shade } from '../raster';

// ---------- the animations ----------

/** The seasons a tree is drawn in, in the calendar's order (`SEASON_NAMES`). */
export const PLANT_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;

/**
 * A tree's animation in a season (0 spring … 3 winter) and one of its two shapes (by tile hash);
 * `snowed` when its tile lies under snow: out of winter, the season's crown with a snow cap (the
 * winter look already has its snow).
 */
export function treeAnim(season: number, shape: number, snowed = false): string {
  const s = ((season % 4) + 4) % 4;
  return `${PLANT_SEASONS[s] as string}-${shape % 2 === 0 ? 'a' : 'b'}${snowed && s !== 3 ? '-snow' : ''}`;
}

/** A sapling's animation: under snow when its tile is snowed. */
export function saplingAnim(snowed = false): string {
  return snowed ? 'sapling-snow' : 'sapling';
}

/** A crop's animation at a growth stage (0 sprout … 3 mature), or withered. */
export function cropAnim(stage: number, withered = false): string {
  return withered ? 'withered' : `stage${Math.max(0, Math.min(3, Math.floor(stage)))}`;
}

/**
 * A shrub's animation in a season (winter or not) with or without fruit to gather; `snowed` when its
 * tile lies under snow: out of winter, the season's look with snow on it.
 */
export function shrubAnim(season: number, fruit: boolean, snowed = false): string {
  return `${season === 3 ? 'winter-' : snowed ? 'snow-' : ''}${fruit ? 'fruit' : 'bare'}`;
}

const TREE_FRAMES: Readonly<Record<string, number>> = Object.freeze({
  ...Object.fromEntries(PLANT_SEASONS.flatMap((_s, i) => [treeAnim(i, 0), treeAnim(i, 1), treeAnim(i, 0, true), treeAnim(i, 1, true)]).map((a) => [a, 1])),
  sapling: 1,
  'sapling-snow': 1,
  stump: 1,
});
const CROP_FRAMES: Readonly<Record<string, number>> = Object.freeze({ stage0: 1, stage1: 1, stage2: 1, stage3: 1, withered: 1 });
const SHRUB_FRAMES: Readonly<Record<string, number>> = Object.freeze({ fruit: 1, bare: 1, 'winter-fruit': 1, 'winter-bare': 1, 'snow-fruit': 1, 'snow-bare': 1 });

/** The frames: a tree reaches into the level above; a crop or shrub stays within its tile and a little over it. */
const TREE_SIZE = { w: 44, h: 60 } as const;
const TREE_ANCHOR = { x: 22, y: 46 } as const;
const LOW_SIZE = { w: 36, h: 44 } as const;
const LOW_ANCHOR = { x: 18, y: 30 } as const;
/** T-1281: a bramble's mound's half width in px; its canes end inside it. */
export const BRAMBLE_RX = 9;

// ---------- colours and light ----------

const SNOW: Rgb = 0xe8ecf0;
const SHADOW_ALPHA = 0.28;
/** Light levels of a mass, darkest first: the lower right (0.6), the lower left (0.8), the top (1), a highlight. */
const BANDS: readonly number[] = [0.6, 0.8, 1, 1.12];
/** The dry brown a withered crop turns. */
const WITHER: Rgb = 0x7a5a32;

type Paint = (c: Rgb) => Rgb;
const asIs: Paint = (c) => c;
const withered: Paint = (c) => mix(shade(c, 0.8), WITHER, 0.72);
const dried: Paint = (c) => mix(c, 0xb09a68, 0.55);

const clampBand = (b: number): number => (b < 0 ? 0 : b > 3 ? 3 : b);

function px(r: Raster, x: number, y: number, c: Rgb, a = 1): void {
  r.set(Math.round(x), Math.round(y), c, a);
}

// ---------- masses ----------

/** A part of a leafy mass: an ellipse, or a conifer's tier (a triangle by its apex, half width and height). */
type Shape =
  | { readonly kind: 'ell'; readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number }
  | { readonly kind: 'tri'; readonly cx: number; readonly top: number; readonly half: number; readonly h: number };

const ell = (cx: number, cy: number, rx: number, ry: number): Shape => ({ kind: 'ell', cx: Math.round(cx), cy: Math.round(cy), rx: Math.max(1, Math.round(rx)), ry: Math.max(1, Math.round(ry)) });
const tri = (cx: number, top: number, half: number, h: number): Shape => ({ kind: 'tri', cx: Math.round(cx), top: Math.round(top), half: Math.max(1, Math.round(half)), h: Math.max(2, Math.round(h)) });

/** Where a pixel lies in a shape, as (−1 … 1, −1 … 1), or null outside it; `jag` roughens the edge. */
function inShape(s: Shape, x: number, y: number, seed: number, jag: number): { lx: number; ly: number } | null {
  if (s.kind === 'ell') {
    const lx = (x - s.cx) / (s.rx + 0.5);
    const ly = (y - s.cy) / (s.ry + 0.5);
    if (lx * lx + ly * ly > 1 - jag * hash01(seed, x, y)) return null;
    return { lx, ly };
  }
  const j = y - s.top;
  if (j < 0 || j >= s.h) return null;
  const w = Math.round((s.half * (j + 1)) / s.h);
  const dx = Math.abs(x - s.cx);
  if (dx > w || (dx === w && w > 1 && hash01(seed, x, y) < jag * 2)) return null;
  return { lx: (x - s.cx) / s.half, ly: (2 * j) / (s.h - 1) - 1 };
}

function bounds(s: Shape): [number, number, number, number] {
  return s.kind === 'ell' ? [s.cx - s.rx - 1, s.cy - s.ry - 1, s.cx + s.rx + 1, s.cy + s.ry + 1] : [s.cx - s.half - 1, s.top, s.cx + s.half + 1, s.top + s.h];
}

interface MassOptions {
  /** A share of 2 × 2 leaf clusters left out (budding leaves). */
  readonly gap?: number | undefined;
  /** How ragged the edges are. */
  readonly jag?: number;
  /** A band added to every pixel (−1 darkens the whole mass one step). */
  readonly shift?: number;
}

/**
 * A leafy mass: the union of `shapes` (listed back to front) in one colour, lit as one body from the
 * upper left in four bands, each part's lower right rim a band darker so the clusters read, and the
 * leaves broken up in 2 × 2 clusters by hash.
 */
function mass(r: Raster, shapes: readonly Shape[], leaf: Rgb, seed: number, o: MassOptions = {}): void {
  if (shapes.length === 0) return;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of shapes) {
    const [a, b, c, d] = bounds(s);
    x0 = Math.min(x0, a);
    y0 = Math.min(y0, b);
    x1 = Math.max(x1, c);
    y1 = Math.max(y1, d);
  }
  const gcx = (x0 + x1) / 2;
  const gcy = (y0 + y1) / 2;
  const hw = Math.max(1, (x1 - x0) / 2);
  const hh = Math.max(1, (y1 - y0) / 2);
  const jag = o.jag ?? 0.22;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      let hit: { lx: number; ly: number } | null = null;
      for (let k = shapes.length - 1; k >= 0 && hit === null; k -= 1) hit = inShape(shapes[k] as Shape, x, y, seed + k * 17, jag);
      if (hit === null) continue;
      if (o.gap !== undefined && hash01(seed, x >> 1, y >> 1, 3) < o.gap) continue;
      const t = ((y - gcy) / hh) * 0.85 + ((x - gcx) / hw) * 0.45;
      let band = t < -0.5 ? 3 : t < 0.1 ? 2 : t < 0.55 ? 1 : 0;
      const lt = hit.ly * 0.85 + hit.lx * 0.45;
      if (lt > 0.62) band -= 1;
      else if (lt < -0.72) band += 1;
      const n = hash01(seed, x >> 1, y >> 1, 5);
      if (n < 0.1) band += 1;
      else if (n > 0.9) band -= 1;
      r.set(x, y, shade(leaf, BANDS[clampBand(band + (o.shift ?? 0))] as number));
    }
  }
}

/**
 * Snow on the upper edges drawn so far: the first drawn pixel of each run from above, on a share of
 * them by hash (all on a mass; a dusting on twigs), and by hash the one under it.
 */
function snowOn(r: Raster, seed: number, deep = 0.5, share = 1): void {
  const tops: [number, number][] = [];
  for (let x = 0; x < r.width; x += 1) {
    let above = 0;
    for (let y = 0; y < r.height; y += 1) {
      const a = r.alphaAt(x, y);
      if (a > 0 && above === 0) tops.push([x, y]);
      above = a;
    }
  }
  for (const [x, y] of tops) {
    if (share < 1 && hash01(seed, x, y, 9) >= share) continue;
    r.set(x, y, SNOW);
    if (r.alphaAt(x, y + 1) > 0 && hash01(seed, x, y) < deep) r.set(x, y + 1, shade(SNOW, 0.86));
  }
}

/**
 * A cap of fresh snow on the upper edges drawn so far (a tree, sapling or shrub on a snowed tile out
 * of winter): on the first drawn pixel of each run from above and up to `depth − 1` under it (one
 * fewer on a share of columns by hash, so its lower edge is lumpy), bright on top and shaded under.
 */
function snowCap(r: Raster, seed: number, depth: number): void {
  const tops: [number, number][] = [];
  for (let x = 0; x < r.width; x += 1) {
    let above = 0;
    for (let y = 0; y < r.height; y += 1) {
      const a = r.alphaAt(x, y);
      if (a > 0 && above === 0) tops.push([x, y]);
      above = a;
    }
  }
  for (const [x, y] of tops) {
    const d = depth - (hash01(seed, x, y, 13) < 0.35 ? 1 : 0);
    for (let k = 0; k < d && r.alphaAt(x, y + k) > 0; k += 1) r.set(x, y + k, k === 0 ? SNOW : shade(SNOW, k === d - 1 ? 0.84 : 0.94));
  }
}

/** A soft shadow on the ground under a plant, only where nothing is drawn. */
function shadow(r: Raster, x: number, y: number, rx: number, ry: number): void {
  for (let dy = -ry; dy <= ry; dy += 1) {
    for (let dx = -rx; dx <= rx; dx += 1) {
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue;
      if (r.alphaAt(x + dx, y + dy) === 0) r.set(x + dx, y + dy, 0x000000, SHADOW_ALPHA);
    }
  }
}

/** A few leaves fallen round a foot (autumn), drawn after the outline. */
function fallen(r: Raster, x: number, y: number, c: Rgb, seed: number): void {
  for (let k = 0; k < 7; k += 1) {
    const dx = Math.round((hash01(seed, k, 1) - 0.5) * 22);
    const dy = Math.round((hash01(seed, k, 2) - 0.5) * 9);
    if (r.alphaAt(x + dx, y + dy) === 0) r.set(x + dx, y + dy, shade(c, 0.8 + hash01(seed, k, 3) * 0.3));
  }
}

/** A trunk or stalk: a lit box of the thing basis standing on the tile's centre, `w` wide and `h` tall (thing units). */
function trunk(r: Raster, ctx: SpriteDrawContext, w: number, h: number, c: Rgb, at: { u: number; v: number } = { u: 0.5, v: 0.5 }): void {
  litBox(r, ctx.origin, ctx.object, { u: at.u - w / 2, v: at.v - w / 2, z: 0, du: w, dv: w, dz: h }, c);
}

/** A line of bark: lit on the left of the trunk, shaded on the right. */
function limb(r: Raster, x0: number, y0: number, x1: number, y1: number, bark: Rgb): void {
  r.line(x0, y0, x1, y1, x1 < x0 ? lit('v', bark) : lit('u', bark));
}

/**
 * Bare winter branches from a trunk's top: limbs rising in a fan (none flatter than 36° from the
 * level), each forking halfway and at its end, the twigs a little lighter than the bark.
 */
function branches(r: Raster, x: number, top: number, spread: number, reach: number, bark: Rgb, seed: number, count = 6): void {
  const twig = shade(bark, 1.2);
  for (let k = 0; k < count; k += 1) {
    const a = -Math.PI * (0.8 - (0.6 * k) / Math.max(1, count - 1)) + (hash01(seed, k) - 0.5) * 0.2;
    const len = reach * (0.75 + hash01(seed, k, 1) * 0.35);
    const sy = top + 1 + Math.round(hash01(seed, k, 2) * 3);
    const at = (t: number): [number, number] => [x + Math.cos(a) * len * t * spread, sy + Math.sin(a) * len * t];
    const [mx, my] = at(0.5);
    const [ex, ey] = at(1);
    limb(r, x, sy, ex, ey, bark);
    const forks: readonly (readonly [number, number, number, number])[] = [
      [mx, my, a < -Math.PI / 2 ? 0.55 : -0.55, 0.45],
      [ex, ey, -0.4, 0.3],
      [ex, ey, 0.4, 0.3],
    ];
    for (const [fx, fy, turn, l] of forks) {
      const tl = len * l;
      limb(r, fx, fy, fx + Math.cos(a + turn) * tl * spread, fy + Math.sin(a + turn) * tl, twig);
    }
  }
}

// ---------- trees ----------

type TreeForm = 'broad' | 'ash' | 'birch' | 'willow' | 'pine' | 'yew' | 'fern' | 'shroom';

interface TreeArt {
  readonly id: string;
  readonly form: TreeForm;
  readonly bark: Rgb;
  /** Spring, summer and autumn leaves. */
  readonly leaves: readonly [Rgb, Rgb, Rgb];
  /** Keeps its leaves in winter (under snow). */
  readonly evergreen: boolean;
  /** Trunk width and visible height in thing units, and the crown's half width and height in px. */
  readonly trunk: readonly [number, number];
  readonly crown: readonly [number, number];
  /** Something of its own: blossom, berries, glints. */
  readonly accent?: Rgb;
}

const TREES: readonly TreeArt[] = [
  { id: 'ash', form: 'ash', bark: 0x8a8478, leaves: [0x9cbc6a, 0x7a9a5a, 0xcab84e], evergreen: false, trunk: [0.14, 0.95], crown: [8, 6] },
  { id: 'birch', form: 'birch', bark: 0xe6e0c8, leaves: [0xa8c860, 0x76a84a, 0xe2c23c], evergreen: false, trunk: [0.1, 1.4], crown: [5, 4], accent: 0x2a2420 },
  { id: 'ironwood', form: 'broad', bark: 0x4a3a2c, leaves: [0x4e6a58, 0x3a5048, 0x8a4a2a], evergreen: false, trunk: [0.2, 0.7], crown: [10, 7], accent: 0x9aa8b0 },
  { id: 'maple', form: 'broad', bark: 0x5e4a3a, leaves: [0x80b048, 0x4e8a34, 0xc9602a], evergreen: false, trunk: [0.15, 0.85], crown: [9, 9], accent: 0xe0a040 },
  { id: 'oak', form: 'broad', bark: 0x5a4632, leaves: [0x6e9e3a, 0x3e7a2a, 0xa0662a], evergreen: false, trunk: [0.18, 0.8], crown: [11, 8] },
  { id: 'pine', form: 'pine', bark: 0x5a4030, leaves: [0x3c7a40, 0x2f6b3a, 0x2c6436], evergreen: true, trunk: [0.12, 0.4], crown: [9, 9], accent: 0x6aa84e },
  { id: 'willow', form: 'willow', bark: 0x5a4a38, leaves: [0xa8cc80, 0x7fa86b, 0xc8b860], evergreen: false, trunk: [0.16, 0.75], crown: [11, 6], accent: 0xb8a048 },
  { id: 'yew', form: 'yew', bark: 0xa0522d, leaves: [0x3a6a36, 0x2e5a2e, 0x2a522a], evergreen: true, trunk: [0.16, 0.4], crown: [9, 8], accent: 0xd02828 },
  { id: 'stalk_fern', form: 'fern', bark: 0x5a6a50, leaves: [0x4e8c7a, 0x4e8c7a, 0x4e8c7a], evergreen: true, trunk: [0.12, 1.3], crown: [12, 6], accent: 0x8ad0b8 },
  { id: 'tower_shroom', form: 'shroom', bark: 0xd8d0c0, leaves: [0xb8b0c0, 0xb8b0c0, 0xb8b0c0], evergreen: true, trunk: [0.24, 1.6], crown: [13, 6], accent: 0x6a6070 },
  { id: 'lanternwood', form: 'shroom', bark: 0xf0d8a0, leaves: [0xffc850, 0xffc850, 0xffc850], evergreen: true, trunk: [0.2, 1.9], crown: [12, 8], accent: 0xfff0b0 },
];

/** Thing units to pixels. */
const unitPx = (ctx: SpriteDrawContext, h: number): number => Math.round(-ctx.object.cy * h);

function foot(ctx: SpriteDrawContext): Point {
  const p = project(ctx.origin, ctx.object, 0.5, 0.5, 0);
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

/** The parts of a broadleaf crown about its centre: a core and five lobes round it, back to front. */
function broadShapes(x: number, cy: number, rx: number, ry: number, seed: number): Shape[] {
  const lobes: Shape[] = [];
  for (let k = 0; k < 5; k += 1) {
    const a = ((k + hash01(seed, k) * 0.6) / 5) * Math.PI * 2;
    const d = 0.42 + hash01(seed, k, 2) * 0.22;
    lobes.push(ell(x + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, rx * 0.58, ry * 0.62));
  }
  lobes.sort((a, b) => (a.kind === 'ell' && b.kind === 'ell' ? a.cy - b.cy : 0));
  return [ell(x, cy, rx * 0.85, ry * 0.85), ...lobes];
}

function pineShapes(x: number, base: number, half: number, tiers: number): Shape[] {
  const out: Shape[] = [];
  for (let t = 0; t < tiers; t += 1) {
    const h = 9 - t;
    const hw = half - t * (half / (tiers + 1));
    out.push(tri(x, base - h - t * 5, hw, h));
  }
  return out;
}

function drawTree(r: Raster, ctx: SpriteDrawContext, art: TreeArt, index: number): void {
  const f = foot(ctx);
  const seed = index * 131 + 7;
  if (ctx.anim === 'sapling' || ctx.anim === 'sapling-snow') return sapling(r, ctx, art, f, seed, ctx.anim === 'sapling-snow');
  if (ctx.anim === 'stump') return stump(r, ctx, art, f, seed);
  const [season, shapeName, under] = ctx.anim.split('-') as [string, string, string | undefined];
  const snowed = under === 'snow';
  const s = Math.max(0, PLANT_SEASONS.indexOf(season as (typeof PLANT_SEASONS)[number]));
  const b = shapeName === 'b' ? 1 : 0;
  const sd = seed + b * 977;
  const fungus = art.form === 'fern' || art.form === 'shroom';
  const winter = s === 3 && !fungus;
  const bare = winter && !art.evergreen;
  const leaf = fungus ? art.leaves[1] : s === 3 ? shade(art.leaves[1], 0.86) : art.leaves[Math.min(2, s)] as Rgb;
  const fresh = s === 0 && !fungus;
  const [tw, th] = art.trunk;
  const [crx, cry] = art.crown;
  const trunkTop = f.y - unitPx(ctx, th);

  switch (art.form) {
    case 'broad': {
      const rx = crx - b;
      const ry = cry + b;
      trunk(r, ctx, tw, th, art.bark);
      const cy = trunkTop - ry + 3 - b;
      if (bare) branches(r, f.x, trunkTop, 0.95, ry + 5, art.bark, sd, 7);
      else {
        mass(r, broadShapes(f.x, cy, rx, ry, sd), leaf, sd);
        if (art.id === 'ironwood' && s !== 2) sprinkle(r, f.x, cy, rx, ry, art.accent as Rgb, sd, 0.05);
        if (art.id === 'maple' && s === 2) sprinkle(r, f.x, cy, rx, ry, art.accent as Rgb, sd, 0.12);
      }
      break;
    }
    case 'ash': {
      trunk(r, ctx, tw, th, art.bark);
      if (bare) branches(r, f.x, trunkTop - 2, 1, crx + 6, art.bark, sd, 6);
      else {
        const tiers = 3 + b;
        const shapes: Shape[] = [];
        for (let k = 0; k < tiers; k += 1) shapes.push(ell(f.x + (hash01(sd, k) - 0.5) * 4, trunkTop - 2 - k * (b === 1 ? 5 : 6), crx - k * (b === 1 ? 1.5 : 1.2), cry - k * 0.6));
        mass(r, shapes.reverse(), leaf, sd);
      }
      break;
    }
    case 'birch': {
      trunk(r, ctx, tw, th + b * 0.15, art.bark);
      const top = f.y - unitPx(ctx, th + b * 0.15);
      for (let y = top + 1; y < f.y - 1; y += 1) if (hash01(sd, y) < 0.28) for (let dx = -1; dx <= 0; dx += 1) px(r, f.x + dx + (hash01(sd, y, 2) < 0.5 ? 0 : 1), y, art.accent as Rgb);
      if (bare) branches(r, f.x, top + 4, 0.8, 10, 0x6a4a4a, sd, 6);
      else {
        const shapes: Shape[] = [];
        for (let k = 0; k < 5; k += 1) {
          const side = k % 2 === 0 ? -1 : 1;
          shapes.push(ell(f.x + side * (2 + hash01(sd, k) * 3) + (b === 1 ? 2 : 0), top + 13 - k * 4, crx - (k > 2 ? 1 : 0), cry));
        }
        mass(r, shapes.reverse(), leaf, sd, { jag: 0.3 });
      }
      break;
    }
    case 'willow': {
      trunk(r, ctx, tw, th, art.bark);
      const cy = trunkTop - cry + 2;
      const rx = crx + b;
      const strand = bare ? art.accent as Rgb : leaf;
      if (bare) branches(r, f.x, trunkTop, 1.3, cry + 4, art.bark, sd, 5);
      else mass(r, [ell(f.x - 2, cy - 2, rx * 0.7, cry * 0.8), ell(f.x + 3, cy, rx * 0.7, cry * 0.8), ell(f.x, cy + 1, rx, cry)], leaf, sd);
      // Hanging strands, over the crown's front.
      for (let i = -rx + 1; i <= rx - 1; i += bare ? 3 : 2) {
        const len = (bare ? 5 : 7) + Math.floor(hash01(sd, i) * (bare ? 6 : 9));
        const y0 = cy + Math.round(cry * 0.3 * (1 - Math.abs(i) / rx)) - (bare ? 3 : 0);
        for (let j = 0; j < len; j += 1) {
          px(r, f.x + i + (j > len * 0.7 ? Math.sign(i) : 0), y0 + j, shade(strand, i < 0 ? 0.95 : 0.75 - (j % 3) * 0.04));
        }
      }
      break;
    }
    case 'pine': {
      trunk(r, ctx, tw, th + 0.2, art.bark);
      const tiers = 4 + b;
      mass(r, pineShapes(f.x, trunkTop + 3, crx - b, tiers), leaf, sd, { jag: 0.12 });
      break;
    }
    case 'yew': {
      trunk(r, ctx, tw, th, art.bark);
      const base = trunkTop + 2;
      mass(r, [ell(f.x, base - 6, crx + b, 7), ell(f.x - 1, base - 12 - b, crx - 2, 6), ell(f.x, base - 17 - b * 2, 4, 4)], leaf, sd, { jag: 0.18 });
      if (s === 2) sprinkle(r, f.x, base - 9, crx, 9, art.accent as Rgb, sd, 0.06);
      break;
    }
    case 'fern':
      fern(r, ctx, art, f, sd, b);
      break;
    case 'shroom':
      towerShroom(r, ctx, art, f, sd, b);
      break;
  }
  if (fresh) sprinkle(r, f.x, trunkTop - 14, 16, 22, art.form === 'pine' ? (art.accent as Rgb) : shade(art.leaves[0], 1.3), sd + 1, 0.06);
  if (winter) snowOn(r, sd, bare ? 0 : 0.55, bare ? 0.3 : 1);
  else if (snowed) snowCap(r, sd, 3);
  outline(r);
  shadow(r, f.x, f.y, art.form === 'birch' ? 5 : 8, 3);
  if (s === 2 && !fungus && !art.evergreen) fallen(r, f.x, f.y, art.leaves[2], sd);
  if (art.form === 'shroom') glowSpores(r, f, sd);
}

/** Single pixels of an accent colour over a mass already drawn, by hash. */
function sprinkle(r: Raster, cx: number, cy: number, rx: number, ry: number, c: Rgb, seed: number, share: number): void {
  for (let y = cy - ry - 1; y <= cy + ry + 1; y += 1) {
    for (let x = cx - rx - 2; x <= cx + rx + 2; x += 1) {
      if (r.alphaAt(x, y) === 0 || hash01(seed, x, y, 11) >= share) continue;
      r.set(x, y, c);
      if (r.alphaAt(x + 1, y) > 0) r.set(x + 1, y, shade(c, 0.7));
    }
  }
}

function fern(r: Raster, ctx: SpriteDrawContext, art: TreeArt, f: Point, seed: number, b: number): void {
  const [tw, th] = art.trunk;
  trunk(r, ctx, tw, th + b * 0.2, art.bark);
  const top = f.y - unitPx(ctx, th + b * 0.2);
  // Fronds radiate round the crown, seen from above: each rises, then arches over and droops; the
  // ones behind are drawn first. Leaflets on both sides of each rib; lit on the left, shaded right.
  const fronds = 9 + b;
  const order = Array.from({ length: fronds }, (_v, k) => (k / fronds) * Math.PI * 2 + hash01(seed, k) * 0.4).sort((p, q) => Math.sin(p) - Math.sin(q));
  for (const [k, a] of order.entries()) {
    const len = 11 + Math.round(hash01(seed, k, 1) * 4) + b;
    const dx = Math.cos(a);
    const dy = Math.sin(a) * 0.55;
    const light = dx < -0.3 ? 1.05 : dx > 0.3 ? 0.72 : 0.88;
    const c = shade(art.leaves[1], light * (dy > 0.2 ? 1 : 0.9));
    let x = f.x;
    let y = top;
    for (let t = 0; t < len; t += 1) {
      x = f.x + dx * t * 1.1;
      y = top + dy * t - (t * 0.95 - t * t * 0.085);
      px(r, x, y, c);
      if (t > 1 && t < len - 1) {
        const leaflet = t % 2 === 0 ? shade(c, 1.12) : shade(c, 0.86);
        if (Math.abs(dx) > 0.5) {
          px(r, x, y - 1, leaflet);
          px(r, x, y + 1, shade(leaflet, 0.85));
        } else {
          px(r, x - 1, y, leaflet);
          px(r, x + 1, y, shade(leaflet, 0.85));
        }
      }
    }
    px(r, x, y + 1, art.accent as Rgb);
  }
}

function towerShroom(r: Raster, ctx: SpriteDrawContext, art: TreeArt, f: Point, seed: number, b: number): void {
  const [tw, th] = art.trunk;
  const cap = art.leaves[1];
  if (b === 1) {
    // A second, smaller one leaning beside it.
    trunk(r, ctx, 0.14, 0.8, art.bark, { u: 0.75, v: 0.3 });
    const p = project(ctx.origin, ctx.object, 0.75, 0.3, 0.8);
    capOf(r, Math.round(p.x), Math.round(p.y) - 1, 6, 3, cap, art.accent as Rgb, seed + 5);
  }
  trunk(r, ctx, tw, th - b * 0.15, art.bark);
  // The swollen foot of the stalk.
  mass(r, [ell(f.x, f.y - 2, 5, 2)], art.bark, seed + 3, { jag: 0.1 });
  const top = f.y - unitPx(ctx, th - b * 0.15);
  // A ring on the stalk.
  for (let dx = -3; dx <= 2; dx += 1) px(r, f.x + dx, top + 9, shade(art.bark, dx < 0 ? 0.95 : 0.75));
  capOf(r, f.x, top, art.crown[0] - b, art.crown[1], cap, art.accent as Rgb, seed);
}

/** A mushroom cap whose stalk meets it at (x, y): a dome with its gills showing dark under the rim, pale spots on it. */
function capOf(r: Raster, x: number, y: number, rx: number, ry: number, c: Rgb, gills: Rgb, seed: number): void {
  for (let dx = -rx + 1; dx <= rx - 1; dx += 1) px(r, x + dx, y + 1, shade(gills, dx < 0 ? 1 : 0.8));
  mass(r, [ell(x, y - ry + 1, rx, ry)], c, seed, { jag: 0.1 });
  for (let k = 0; k < Math.max(2, rx >> 1); k += 1) {
    const sx = x + Math.round((hash01(seed, k, 1) - 0.5) * rx * 1.4);
    const sy = y - ry + 1 + Math.round((hash01(seed, k, 2) - 0.6) * ry);
    if (r.alphaAt(sx, sy) > 0) r.set(sx, sy, shade(c, 1.25));
  }
}

/** A few pale spores drifting round a fungus tree, drawn after its outline. */
function glowSpores(r: Raster, f: Point, seed: number): void {
  for (let k = 0; k < 4; k += 1) {
    const x = f.x + Math.round((hash01(seed, k, 7) - 0.5) * 30);
    const y = f.y - 10 - Math.round(hash01(seed, k, 8) * 24);
    if (r.alphaAt(x, y) === 0) r.set(x, y, 0xe0d8f0, 0.7);
  }
}

function sapling(r: Raster, ctx: SpriteDrawContext, art: TreeArt, f: Point, seed: number, snowed: boolean): void {
  const leaf = art.leaves[1];
  if (art.form === 'shroom') {
    for (let j = 0; j < 4; j += 1) px(r, f.x, f.y - j, art.bark);
    capOf(r, f.x, f.y - 5, 3, 2, leaf, art.accent as Rgb, seed);
  } else if (art.form === 'fern') {
    for (let k = -1; k <= 1; k += 1) for (let t = 0; t < 5; t += 1) px(r, f.x + k * t * 0.8, f.y - t + (k !== 0 && t > 3 ? 1 : 0), shade(leaf, k < 0 ? 1 : 0.8));
  } else {
    const h = art.form === 'birch' ? 8 : 6;
    for (let j = 0; j < h; j += 1) px(r, f.x, f.y - j, art.form === 'birch' ? art.bark : shade(art.bark, 1.2));
    if (art.form === 'pine' || art.form === 'yew') mass(r, [tri(f.x, f.y - h - 2, 3, 6)], leaf, seed, { jag: 0 });
    else {
      mass(r, [ell(f.x - 2, f.y - h, 2, 1), ell(f.x + 2, f.y - h + 1, 2, 1), ell(f.x, f.y - h - 1, 2, 2)], leaf, seed, { jag: 0.1 });
      void ctx;
    }
  }
  if (snowed) snowCap(r, seed, 2);
  outline(r);
  shadow(r, f.x, f.y, 3, 1);
}

function stump(r: Raster, ctx: SpriteDrawContext, art: TreeArt, f: Point, seed: number): void {
  const fungus = art.form === 'fern' || art.form === 'shroom';
  const w = fungus ? 0.22 : Math.max(0.22, art.trunk[0] + 0.08);
  const h = 0.22;
  const wood = fungus ? 0xe8e0d0 : art.form === 'birch' ? 0xd8c8a0 : mix(art.bark, 0xd8b880, 0.6);
  const box = { u: 0.5 - w / 2, v: 0.5 - w / 2, z: 0, du: w, dv: w, dz: h };
  // Roots flaring at the foot, behind and beside it.
  for (const [du, dv] of [[-0.12, 0.05], [0.05, -0.12], [0.14, 0.02], [0.02, 0.14]] as const) {
    const p = project(ctx.origin, ctx.object, 0.5 + du, 0.5 + dv, 0);
    px(r, p.x, p.y - 1, lit('v', art.bark));
    px(r, p.x + (du > 0 ? -1 : 1), p.y - 1, lit('u', art.bark));
  }
  drawBox(r, ctx.origin, ctx.object, box, (face, a, bb) => {
    if (face !== 'top') return lit(face, art.bark);
    const d = Math.hypot(a - 0.5, bb - 0.5);
    return Math.floor(d * 7) % 2 === 1 ? shade(wood, 0.82) : wood;
  });
  // A split by hash on some stumps' tops.
  if (hash01(seed, 3) < 0.5) {
    const p = project(ctx.origin, ctx.object, 0.5, 0.5, h);
    px(r, p.x, p.y, shade(wood, 0.6));
    px(r, p.x + 1, p.y - 1, shade(wood, 0.6));
  }
  outline(r);
  shadow(r, f.x, f.y, 5, 2);
}

TREES.forEach((art, index) => {
  defineSprite({ key: `plant:${art.id}`, size: TREE_SIZE, anchor: TREE_ANCHOR, facings: 1, frames: TREE_FRAMES, tint: 'none', draw: (r, ctx) => drawTree(r, ctx, art, index) });
});

// ---------- crops ----------

/** One plant of a crop drawn with its foot at (x, y). */
type PlantDraw = (r: Raster, x: number, y: number, st: number, k: Paint, seed: number, wilt: boolean) => void;

/** Where on its tile a crop's plants stand: in rows of 4 × 4, a 3 × 3 grid, or 2 × 2 wide apart. */
type Layout = 'rows' | 'grid' | 'wide';

const LAYOUTS: Readonly<Record<Layout, readonly number[]>> = {
  rows: [0.14, 0.38, 0.62, 0.86],
  grid: [0.2, 0.5, 0.8],
  wide: [0.3, 0.72],
};

/** A stalk `h` px tall; wilting, its top third leans over. */
function stalk(r: Raster, x: number, y: number, h: number, c: Rgb, wilt: boolean, lean = 1): void {
  for (let j = 0; j < h; j += 1) px(r, x + (wilt && j > (h * 2) / 3 ? lean : 0), y - j, c);
}

/** A grain: two stalks, heads from stage 2, ripe and nodding at stage 3. */
function grain(green: Rgb, head: Rgb, ripe: Rgb, tall: number, nod: boolean): PlantDraw {
  return (r, x, y, st, k, seed, wilt) => {
    const h = wilt ? 6 : ([2, 5, 8, 10][st] as number) + tall;
    for (const dx of [0, 2]) {
      const sx = x + dx - 1;
      const sy = y + (dx === 2 ? 1 : 0);
      const hh = h - (hash01(seed, dx) < 0.5 ? 1 : 0);
      const stem = st === 3 ? k(mix(green, ripe, 0.6)) : k(green);
      stalk(r, sx, sy, hh, stem, wilt);
      if (st >= 2 || wilt) {
        const hc = k(st === 3 ? ripe : head);
        const lean = (st === 3 && nod) || wilt ? 1 : 0;
        for (let j = hh - 3; j < hh; j += 1) px(r, sx + (j > hh - 2 ? lean : 0), sy - j, hc);
        px(r, sx + lean + 1, sy - hh + (nod ? 2 : 0), shade(hc, 0.85));
        if (nod && st === 3) px(r, sx + 2, sy - hh + 3, shade(hc, 0.75));
      } else if (st === 1) px(r, sx + 1, sy - 2, shade(k(green), 1.15));
    }
  };
}

/** A low leafy plant: a rosette of `rx` by `ry` at each stage, with `extra` on top of it. */
function leafy(leaf: Rgb, sizes: readonly (readonly [number, number])[], extra?: (r: Raster, x: number, y: number, st: number, k: Paint, seed: number) => void): PlantDraw {
  return (r, x, y, st, k, seed, wilt) => {
    if (st === 0 && !wilt) {
      px(r, x - 1, y - 1, k(shade(leaf, 1.1)));
      px(r, x + 1, y - 1, k(leaf));
      px(r, x, y, k(shade(leaf, 0.8)));
      return;
    }
    const [rx, ry] = sizes[wilt ? 1 : st] as readonly [number, number];
    mass(r, [ell(x, y - ry, rx, ry)], k(leaf), seed, { jag: 0.3, shift: wilt ? -1 : 0 });
    if (extra !== undefined && !wilt) extra(r, x, y, st, k, seed);
  };
}

/** Blobs of fruit of `rad` on and round a plant. */
function fruits(r: Raster, x: number, y: number, c: Rgb, n: number, spread: number, seed: number): void {
  for (let i = 0; i < n; i += 1) {
    const fx = x + Math.round((hash01(seed, i, 1) - 0.5) * spread * 2);
    const fy = y - Math.round(hash01(seed, i, 2) * spread);
    px(r, fx, fy, c);
    px(r, fx + 1, fy, shade(c, 0.75));
    px(r, fx, fy - 1, shade(c, 1.2));
  }
}

const cabbage = leafy(0x5aa040, [[1, 1], [2, 1], [3, 2], [4, 2]], (r, x, y, st, k, seed) => {
  if (st === 3) mass(r, [ell(x, y - 3, 3, 2)], k(0xb0e090), seed + 1, { jag: 0 });
  else if (st === 2) mass(r, [ell(x, y - 2, 1, 1)], k(0x98d070), seed + 1, { jag: 0 });
});

const strawberry = leafy(0x3e8a34, [[1, 1], [2, 1], [3, 1], [3, 2]], (r, x, y, st, k, seed) => {
  if (st === 2) fruits(r, x, y - 1, k(0xf0f0e8), 2, 2, seed);
  if (st === 3) fruits(r, x, y - 1, k(0xc81e3c), 3, 2, seed);
});

const turnip = leafy(0x4e8a3a, [[1, 1], [1, 2], [2, 3], [2, 3]], (r, x, y, st, k) => {
  if (st !== 3) return;
  for (let dx = -2; dx <= 2; dx += 1) {
    px(r, x + dx, y, k(dx < 1 ? 0xe8e0f0 : 0xc8c0d8));
    px(r, x + dx, y + 1, k(dx < 1 ? 0xb07ac8 : 0x8a5aa0));
  }
});

const sweetroot = leafy(0x6a8a3a, [[1, 1], [2, 1], [2, 2], [3, 2]], (r, x, y, st, k, seed) => {
  if (st >= 2) for (let j = 0; j < 2; j += 1) px(r, x + j - 1, y - 2 - j, k(0xd0a050));
  if (st === 3) {
    for (let dx = -2; dx <= 2; dx += 1) px(r, x + dx, y + 1, k(shade(0xc8783c, dx < 1 ? 1.1 : 0.8)));
    px(r, x + 1, y - 4 - Math.round(hash01(seed) * 1), k(0xe8a050));
  }
});

const nettle: PlantDraw = (r, x, y, st, k, seed, wilt) => {
  const leaf = k(0x4f7a3a);
  const h = wilt ? 5 : ([2, 4, 7, 9][st] as number);
  stalk(r, x, y, h, shade(leaf, 0.8), wilt);
  for (let j = 1; j < h; j += 2) {
    px(r, x - 1, y - j, shade(leaf, 1.05));
    px(r, x + 1, y - j + (wilt ? 1 : 0), shade(leaf, 0.75));
  }
  if (st === 3 && !wilt) for (let j = 2; j < h - 1; j += 3) px(r, x - 2 + (hash01(seed, j) < 0.5 ? 0 : 4), y - j + 1, k(0xa8c078));
};

const flax: PlantDraw = (r, x, y, st, k, seed, wilt) => {
  const h = wilt ? 6 : ([2, 5, 8, 9][st] as number);
  const stem = k(st === 3 ? 0xc8b46a : 0x6a9a4a);
  stalk(r, x, y, h, stem, wilt);
  stalk(r, x + 2, y + 1, h - 1, shade(stem, 0.85), wilt);
  if (wilt) return;
  if (st === 2) {
    px(r, x, y - h, k(0x6a8ae0));
    px(r, x + 2, y - h + 1, k(0x8aa4f0));
    if (hash01(seed, 4) < 0.6) px(r, x - 1, y - h + 1, k(0x5a78c8));
  } else if (st === 3) {
    px(r, x, y - h, k(0xd8b048));
    px(r, x + 2, y - h + 1, k(0xc8a040));
  }
};

const wyrmtongue: PlantDraw = (r, x, y, st, k, seed, wilt) => {
  const stem = k(0x7a3a28);
  const h = wilt ? 4 : ([2, 4, 6, 7][st] as number);
  // Forked leaves like tongues, lit on the left.
  for (const side of [-1, 1]) {
    for (let t = 0; t < h - 1; t += 1) px(r, x + side * Math.floor(t / 2), y - t, shade(k(0x6a7a3a), side < 0 ? 1 : 0.75));
    px(r, x + side * Math.floor(h / 2), y - h + 1, k(0xc2452d));
  }
  stalk(r, x, y, h, stem, wilt);
  if (st === 3 && !wilt) {
    const fl = [0xc2452d, 0xe06a2a, 0xf0a040, 0xf8e070] as const;
    for (let j = 0; j < 4; j += 1) px(r, x + (j === 3 && hash01(seed) < 0.5 ? 1 : 0), y - h - j, k(fl[j] as Rgb));
    px(r, x - 1, y - h - 1, k(0xa83a24));
  }
};

const hops: PlantDraw = (r, x, y, st, k, seed, wilt) => {
  const leaf = k(0x6ab04c);
  if (st === 0 && !wilt) {
    px(r, x, y, leaf);
    px(r, x - 1, y - 1, shade(leaf, 1.1));
    return;
  }
  // A thin pole for the bine, the bine winding round it with a leaf at every turn.
  const pole = 13;
  for (let j = 0; j < pole; j += 1) px(r, x, y - j, j === pole - 1 ? 0xb89a6a : 0xa08458);
  const reach = wilt ? 6 : ([0, 6, 12, 12][st] as number);
  for (let j = 0; j < reach; j += 1) {
    const side = Math.floor(j / 2) % 2 === 0 ? -1 : 1;
    px(r, x + side, y - j, shade(leaf, side < 0 ? 1 : 0.78));
    if (j % 2 === 1 && st >= 2) {
      px(r, x + side * 2, y - j, shade(leaf, side < 0 ? 1.1 : 0.7));
      px(r, x + side * 2, y - j + 1, shade(leaf, side < 0 ? 0.9 : 0.62));
    }
  }
  if (st === 3 && !wilt) {
    for (let j = 2; j < reach; j += 3) {
      const cx = x + (hash01(seed, j) < 0.5 ? -2 : 2);
      px(r, cx, y - j, k(0xd8f090));
      px(r, cx, y - j + 1, k(0xa8c870));
    }
  }
};

const pumpkin: PlantDraw = (r, x, y, st, k, seed, wilt) => {
  const green = k(0x4a8a2a);
  const light = k(0x6aaa3a);
  if (st === 0 && !wilt) {
    px(r, x, y, green);
    px(r, x - 1, y - 1, light);
    px(r, x + 1, y - 1, light);
    return;
  }
  for (let i = -3; i <= 3; i += 1) for (let j = -1; j <= 0; j += 1) if (Math.abs(i) + Math.abs(j) < 4) px(r, x + i, y + j - 1, (i + j) % 2 === 0 ? green : light);
  if (st >= 2 || wilt) for (let i = 0; i < 6; i += 1) px(r, x - 3 + i, y + 1 - (i % 2), k(0x3a6a20));
  if (st >= 2 && !wilt) {
    const c = k(st === 3 ? 0xe07820 : 0x7aa040);
    const rad = st === 3 ? 2 : 1;
    for (let j = -rad; j <= rad; j += 1) for (let i = -rad - 1; i <= rad + 1; i += 1) if ((i * i) / ((rad + 1) * (rad + 1)) + (j * j) / (rad * rad) <= 1) px(r, x + 2 + i, y + j - 1, shade(c, i < 0 ? 1.08 : i % 2 === 0 ? 0.9 : 0.75));
    px(r, x + 2, y - rad - 2, k(0x3a6a20));
    void seed;
  }
};

/** A small mushroom cluster: dimcaps and glowcaps. */
function mushrooms(cap: Rgb, stem: Rgb): PlantDraw {
  return (r, x, y, st, k, seed, wilt) => {
    if (st === 0 && !wilt) {
      px(r, x, y, k(stem));
      px(r, x, y - 1, k(cap));
      return;
    }
    const sizes = wilt ? [[2, 2]] : st === 1 ? [[1, 2]] : st === 2 ? [[2, 3], [1, 2]] : [[3, 4], [2, 3], [1, 2]];
    sizes.forEach(([rad, h], i) => {
      const mx = x + (i === 1 ? 3 : i === 2 ? -3 : 0);
      const my = y + (i === 0 ? 0 : 1);
      for (let j = 0; j < (h as number); j += 1) px(r, mx, my - j, k(stem));
      const top = my - (h as number);
      const c = k(cap);
      for (let i2 = -(rad as number); i2 <= (rad as number); i2 += 1) px(r, mx + i2, top, shade(c, i2 < 0 ? 1 : i2 === 0 ? 0.9 : 0.7));
      for (let i2 = -(rad as number) + 1; i2 <= (rad as number) - 1; i2 += 1) px(r, mx + i2, top - 1, shade(c, i2 <= 0 ? 1.15 : 0.9));
      if ((rad as number) >= 2 && hash01(seed, i) < 0.7) px(r, mx - 1, top - 1, shade(c, 1.4));
      if (wilt) px(r, mx + (rad as number), top + 1, shade(c, 0.6));
    });
  };
}

const paleBell: PlantDraw = (r, x, y, st, k, seed, wilt) => {
  const stem = k(0x8a9a8a);
  const bell = k(0xe6e6fa);
  const h = wilt ? 4 : ([2, 4, 6, 7][st] as number);
  for (let j = 0; j < h; j += 1) px(r, x + (j === h - 1 ? 1 : 0), y - j, stem);
  if (st < 2 && !wilt) return;
  const bells = wilt ? 1 : st === 2 ? 1 : 2;
  for (let i = 0; i < bells; i += 1) {
    const bx = x + 2 - i * 4;
    const by = y - h + 2 + i;
    px(r, bx, by - 1, stem);
    if (st === 2 && !wilt) {
      px(r, bx, by, shade(bell, 0.85));
      continue;
    }
    for (let dx = -1; dx <= 1; dx += 1) px(r, bx + dx, by, shade(bell, dx < 0 ? 1 : dx === 0 ? 0.9 : 0.72));
    for (let dx = -1; dx <= 1; dx += 1) px(r, bx + dx, by + 1, shade(bell, dx < 0 ? 0.88 : 0.7));
    if (!wilt) px(r, bx, by + 2, k(0xf8f0a0));
  }
  void seed;
};

const sporecloth: PlantDraw = (r, x, y, st, k, seed, wilt) => {
  const c = k(0x9a6acc);
  if (st === 0 && !wilt) {
    px(r, x, y, c);
    px(r, x + 2, y + 1, shade(c, 0.8));
    return;
  }
  const [rx, ry] = wilt ? [2, 1] : ([[0, 0], [2, 1], [3, 2], [3, 3]][st] as [number, number]);
  mass(r, [ell(x, y - ry, rx, ry)], c, seed, { jag: 0.35, shift: wilt ? -1 : 0 });
  if (st >= 2 && !wilt) for (let i = 0; i < st + 1; i += 1) px(r, x - rx + Math.round(hash01(seed, i) * rx * 2), y - ry * 2 - 1 - Math.round(hash01(seed, i, 1) * 2), k(0xd8c0f0));
};

interface CropArt {
  readonly id: string;
  readonly layout: Layout;
  readonly draw: PlantDraw;
}

const CROPS: readonly CropArt[] = [
  { id: 'barley', layout: 'rows', draw: grain(0x4a8a2a, 0x9ac050, 0xe8c050, 0, true) },
  { id: 'rye', layout: 'rows', draw: grain(0x4a7a52, 0x8aa868, 0xc8a85a, 2, false) },
  { id: 'cavewheat', layout: 'rows', draw: grain(0x8a9078, 0xb8b8a0, 0xe0d8b8, 0, true) },
  { id: 'flax', layout: 'rows', draw: flax },
  { id: 'cabbage', layout: 'wide', draw: cabbage },
  { id: 'pumpkin', layout: 'wide', draw: pumpkin },
  { id: 'hops', layout: 'wide', draw: hops },
  { id: 'nettle', layout: 'grid', draw: nettle },
  { id: 'strawberry', layout: 'grid', draw: strawberry },
  { id: 'turnip', layout: 'grid', draw: turnip },
  { id: 'wyrmtongue', layout: 'grid', draw: wyrmtongue },
  { id: 'dimcap', layout: 'grid', draw: mushrooms(0x7a5aa0, 0xc8c0b0) },
  { id: 'glowcap', layout: 'grid', draw: mushrooms(0x5ad8e0, 0xb8d8d8) },
  { id: 'pale_bell', layout: 'grid', draw: paleBell },
  { id: 'sporecloth', layout: 'grid', draw: sporecloth },
  { id: 'sweetroot', layout: 'grid', draw: sweetroot },
];

const GLOW: Rgb = 0x60f0ff;

/** A soft light round a glowing thing at (x, y), drawn after the outline. */
function glow(r: Raster, x: number, y: number, rad: number, strength: number): void {
  for (let dy = -rad; dy <= rad; dy += 1) {
    for (let dx = -rad * 2; dx <= rad * 2; dx += 1) {
      const d = Math.sqrt((dx * dx) / 4 + dy * dy) / rad;
      if (d < 1 && r.alphaAt(x + dx, y + dy) === 0) r.set(x + dx, y + dy, GLOW, strength * (1 - d));
    }
  }
}

/** The plants of a crop or a patch at their spots, back to front. */
function spots(ctx: SpriteDrawContext, layout: Layout | 'clump', seed: number): Point[] {
  const out: { u: number; v: number }[] = [];
  if (layout === 'clump') {
    const n = 5;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + hash01(seed, i) * 0.8;
      const d = i === 0 ? 0 : 0.16 + hash01(seed, i, 1) * 0.12;
      out.push({ u: 0.5 + Math.cos(a) * d, v: 0.5 + Math.sin(a) * d });
    }
  } else {
    const at = LAYOUTS[layout];
    for (const u of at) for (const v of at) out.push({ u: u + (hash01(seed, u * 100, v * 100) - 0.5) * 0.06, v });
  }
  out.sort((a, b) => a.u + a.v - (b.u + b.v) || a.u - b.u);
  return out.map((s) => {
    const p = project(ctx.origin, ctx.basis, s.u, s.v, 0);
    return { x: Math.round(p.x), y: Math.round(p.y) };
  });
}

function drawCrop(r: Raster, ctx: SpriteDrawContext, art: CropArt, index: number): void {
  const wilt = ctx.anim === 'withered';
  const st = wilt ? 2 : Math.max(0, Math.min(3, Number(ctx.anim.slice(5)) || 0));
  const seed = 5000 + index * 71;
  spots(ctx, art.layout, seed).forEach((p, i) => art.draw(r, p.x, p.y, st, wilt ? withered : asIs, seed + i * 13, wilt));
  // Thin stalks in rows read better bare; leafy plants take the outline, sprouts half of it.
  const edge = (art.layout === 'rows' ? 0 : art.layout === 'grid' ? 0.55 : 1) * (st === 0 && !wilt ? 0.5 : 1);
  if (edge > 0) outline(r, undefined, edge);
  if (art.id === 'glowcap' && !wilt && st >= 2) for (const p of spots(ctx, art.layout, seed)) glow(r, p.x, p.y - 3, st === 3 ? 4 : 3, 0.22);
}

CROPS.forEach((art, index) => {
  defineSprite({ key: `plant:${art.id}`, size: LOW_SIZE, anchor: LOW_ANCHOR, facings: 1, frames: CROP_FRAMES, tint: 'none', draw: (r, ctx) => drawCrop(r, ctx, art, index) });
});

// ---------- shrubs and wild patches ----------

interface ShrubState {
  readonly fruit: boolean;
  readonly winter: boolean;
}

type ShrubDraw = (r: Raster, ctx: SpriteDrawContext, f: Point, s: ShrubState, seed: number) => void;

/** A bush of `leaf`, round or spread, with fruit of `berry` when it has some. */
function bush(leaf: Rgb, berry: Rgb, opts: { evergreen?: boolean; twigs?: Rgb; rx?: number; ry?: number; berries?: number; big?: boolean } = {}): ShrubDraw {
  return (r, _ctx, f, s, seed) => {
    const rx = opts.rx ?? 8;
    const ry = opts.ry ?? 5;
    const cy = f.y - ry - 1;
    if (s.winter && opts.evergreen !== true) {
      // A dome of bare twigs from the root.
      branches(r, f.x, f.y - 2, 1.35, ry * 1.4 + 2, opts.twigs ?? 0x5a4636, seed, 7);
    } else {
      mass(r, [ell(f.x - 3, cy + 1, rx * 0.6, ry * 0.8), ell(f.x + 3, cy + 1, rx * 0.6, ry * 0.8), ell(f.x, cy, rx, ry)], s.winter ? shade(leaf, 0.85) : leaf, seed, { jag: 0.3 });
    }
    if (s.fruit) {
      const n = opts.berries ?? 6;
      for (let i = 0; i < n; i += 1) {
        const bx = f.x + Math.round((hash01(seed, i, 1) - 0.5) * rx * 1.6);
        const by = cy + Math.round((hash01(seed, i, 2) - 0.45) * ry * 1.4);
        const c = s.winter && opts.evergreen !== true ? shade(berry, 0.7) : berry;
        px(r, bx, by, shade(c, 1.15));
        px(r, bx + 1, by, c);
        if (opts.big === true) {
          px(r, bx, by + 1, shade(c, 0.85));
          px(r, bx + 1, by + 1, shade(c, 0.65));
        }
      }
    }
  };
}

/**
 * T-1281: a bramble is a low thorny mound with five canes of uneven reach rooted in it, arching
 * across its top and back down onto it, so they cross in a tangle and none reaches the ground
 * beside it (canes splayed to the ground on both sides read as a spider's legs); their tips pale,
 * the berries in clusters along them. In winter the canes stand over a low mound of dull leaves.
 */
const bramble: ShrubDraw = (r, ctx, f, s, seed) => {
  const cane = s.winter ? 0x7a4458 : 0x6a6a34;
  const rx = BRAMBLE_RX;
  if (!s.winter) bush(0x3a6a2e, 0, { rx, ry: 5 })(r, ctx, f, { fruit: false, winter: false }, seed);
  else mass(r, [ell(f.x - 2, f.y - 3, 5, 3), ell(f.x + 3, f.y - 3, 5, 3), ell(f.x, f.y - 4, 7, 3)], 0x584048, seed, { jag: 0.45 });
  const along: Point[] = [];
  [-6, -3, 0, 3, 6].forEach((b0, k) => {
    const bx = f.x + b0 + Math.round((hash01(seed, k, 8) - 0.5) * 2);
    const by = f.y - (s.winter ? 2 : 5);
    const rise = (s.winter ? 7 : 8) + Math.round(hash01(seed, k, 1) * 2);
    // Each cane leans toward the middle, and ends inside the mound.
    const side = b0 < 0 ? 1 : b0 > 0 ? -1 : hash01(seed, k, 3) < 0.5 ? -1 : 1;
    const reach = Math.min(rx - 1 - side * (bx - f.x), 6 + Math.round(hash01(seed, k) * 4));
    const steps = 3 * (rise + reach);
    let lx = NaN;
    let ly = NaN;
    for (let t = 0; t <= steps; t += 1) {
      const q = t / steps;
      const x = Math.round(bx + side * reach * q);
      const y = Math.round(by - rise * Math.sin((Math.PI * q) / 1.15));
      if (x === lx && y === ly) continue;
      lx = x;
      ly = y;
      px(r, x, y, q > 0.86 ? 0xb89060 : shade(cane, side > 0 ? 1.05 : 0.75));
      if (Math.round(q * 12) % 3 === 1 && q > 0.15 && q < 0.9) px(r, x, y - 1, 0xf0e4c0);
      along.push({ x, y });
    }
  });
  if (s.fruit) {
    for (let i = 0; i < 6; i += 1) {
      const at = along[Math.floor(hash01(seed, i, 4) * along.length)] as Point;
      const c = i % 3 === 0 ? 0x401828 : s.winter ? 0x80202a : 0xc81e3c;
      px(r, at.x, at.y + 1, c);
      px(r, at.x + 1, at.y + 1, shade(c, 0.75));
      px(r, at.x, at.y + 2, shade(c, 0.8));
      px(r, at.x, at.y, shade(c, 1.3));
    }
  }
};

const cactus: ShrubDraw = (r, ctx, f, s, seed) => {
  const c = 0x5e8c4a;
  const rx = 5;
  const ry = 6;
  const cy = f.y - ry - 1;
  for (let dy = -ry; dy <= ry; dy += 1) {
    for (let dx = -rx; dx <= rx; dx += 1) {
      if ((dx * dx) / ((rx + 0.5) * (rx + 0.5)) + (dy * dy) / ((ry + 0.5) * (ry + 0.5)) > 1) continue;
      const base = dx < -1 ? 1 : dx <= 1 ? 0.9 : dx < 4 ? 0.75 : 0.6;
      const rib = (dx + 10) % 2 === 0 ? 1 : 0.84;
      r.set(f.x + dx, cy + dy, shade(c, base * rib * (dy < -ry + 2 ? 1.12 : 1)));
    }
  }
  for (let k = 0; k < 7; k += 1) {
    const sx = f.x + Math.round((hash01(seed, k) - 0.5) * rx * 2);
    const sy = cy + Math.round((hash01(seed, k, 1) - 0.5) * ry * 1.6);
    if (r.alphaAt(sx, sy) > 0) r.set(sx, sy, 0xe8e0c0);
  }
  if (s.fruit) {
    for (const dx of [-2, 0, 2]) {
      px(r, f.x + dx, cy - ry, 0xe05a8a);
      px(r, f.x + dx, cy - ry - 1, 0xf080a8);
    }
  }
  void ctx;
};

const reeds: ShrubDraw = (r, _ctx, f, s, seed) => {
  const green = s.winter ? 0xb8a068 : 0x9aa65a;
  for (let k = 0; k < 11; k += 1) {
    const bx = f.x - 8 + Math.round(k * 1.6 + hash01(seed, k) * 1.2);
    const by = f.y + Math.round((hash01(seed, k, 1) - 0.4) * 4);
    const h = 8 + Math.round(hash01(seed, k, 2) * 6);
    const lean = (bx - f.x) / 10;
    for (let j = 0; j < h; j += 1) px(r, bx + Math.round(lean * j * 0.3), by - j, shade(green, k % 2 === 0 ? 1 : 0.78));
    if (s.fruit && k % 3 === 1) {
      const hx = bx + Math.round(lean * (h - 3) * 0.3);
      for (let j = 2; j < 5; j += 1) {
        px(r, hx, by - h + j, 0x6a4024);
        px(r, hx + 1, by - h + j, 0x4a2c18);
      }
      px(r, hx, by - h + 1, shade(green, 0.9));
    }
  }
};

const lichenRock: ShrubDraw = (r, ctx, f, s, seed) => {
  const rock = 0x8a8680;
  litBox(r, ctx.origin, ctx.object, { u: 0.3, v: 0.32, z: 0, du: 0.42, dv: 0.36, dz: 0.3 }, rock);
  litBox(r, ctx.origin, ctx.object, { u: 0.55, v: 0.6, z: 0, du: 0.2, dv: 0.18, dz: 0.16 }, shade(rock, 0.92));
  const share = s.fruit ? 0.5 : 0.18;
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      if (r.alphaAt(x, y) === 0 || hash01(seed, x >> 1, y >> 1) >= share) continue;
      const c = hash01(seed, x, y, 3) < 0.3 ? 0xe0a458 : 0xc08448;
      r.set(x, y, shade(c, x < f.x ? 1 : 0.8));
    }
  }
};

const saltCrust: ShrubDraw = (r, ctx, _f, s, seed) => {
  const salt = 0xeceae2;
  const n = s.fruit ? 7 : 4;
  const crystals: { u: number; v: number; d: number; h: number }[] = [];
  for (let i = 0; i < n; i += 1) {
    crystals.push({ u: 0.2 + hash01(seed, i) * 0.55, v: 0.2 + hash01(seed, i, 1) * 0.55, d: 0.08 + hash01(seed, i, 2) * 0.08, h: s.fruit ? 0.15 + hash01(seed, i, 3) * 0.35 : 0.06 });
  }
  crystals.sort((a, b) => a.u + a.v - (b.u + b.v));
  for (const c of crystals) litBox(r, ctx.origin, ctx.object, { u: c.u, v: c.v, z: 0, du: c.d, dv: c.d, dz: c.h }, salt);
};

/** A clump of a crop's plants, wild: mature with fruit, younger without. */
function wildClump(draw: PlantDraw, outdoor: boolean): ShrubDraw {
  return (r, ctx, _f, s, seed) => {
    const k = s.winter && outdoor ? dried : asIs;
    spots(ctx, 'clump', seed).forEach((p, i) => draw(r, p.x, p.y, s.fruit ? 3 : 1, k, seed + i * 13, false));
  };
}

const cropDraw = (id: string): PlantDraw => (CROPS.find((c) => c.id === id) as CropArt).draw;

/** The share of twigs' and stalks' upper edges that take snow. */
const TWIG_SNOW = 0.3;

interface ShrubArt {
  readonly id: string;
  readonly draw: ShrubDraw;
  /** Grows in the dark of the caverns: no winter. */
  readonly cavern?: boolean;
  /** Takes snow in winter and on a snowed tile: on every upper edge of a mass (1), or a dusting of twigs and stalks (a share). */
  readonly snow?: number;
  readonly glow?: boolean;
}

const SHRUBS: readonly ShrubArt[] = [
  { id: 'barrel_cactus', draw: cactus, snow: 1 },
  { id: 'bramble', draw: bramble, snow: TWIG_SNOW },
  { id: 'brightleaf', draw: bush(0x40b040, 0x66ff66, { evergreen: true, rx: 7, ry: 5, berries: 9 }), snow: 1 },
  { id: 'frostberry', draw: bush(0x4e7a6a, 0x8ac6ff, { evergreen: true, big: true }), snow: 1 },
  { id: 'nutbush', draw: bush(0x5a8a3a, 0x8b6b3b, { twigs: 0x6a5038, rx: 9, ry: 6, big: true, berries: 5 }), snow: TWIG_SNOW },
  { id: 'sunfruit', draw: bush(0x4a8a3a, 0xffd23c, { twigs: 0x5a4a30, big: true, berries: 5 }), snow: TWIG_SNOW },
  { id: 'reed_bed', draw: reeds, snow: TWIG_SNOW },
  { id: 'rock_lichen', draw: lichenRock, snow: 1 },
  { id: 'salt_crust', draw: saltCrust },
  { id: 'wild_barley', draw: wildClump(cropDraw('barley'), true), snow: TWIG_SNOW },
  { id: 'wild_flax', draw: wildClump(cropDraw('flax'), true), snow: TWIG_SNOW },
  { id: 'wild_nettle', draw: wildClump(cropDraw('nettle'), true), snow: TWIG_SNOW },
  { id: 'wild_rye', draw: wildClump(cropDraw('rye'), true), snow: TWIG_SNOW },
  { id: 'wild_strawberry', draw: wildClump(cropDraw('strawberry'), true), snow: TWIG_SNOW },
  { id: 'wild_wyrmtongue', draw: wildClump(cropDraw('wyrmtongue'), true), snow: TWIG_SNOW },
  { id: 'cavewheat_patch', draw: wildClump(cropDraw('cavewheat'), false), cavern: true },
  { id: 'dimcap_patch', draw: wildClump(cropDraw('dimcap'), false), cavern: true },
  { id: 'glowcap_patch', draw: wildClump(cropDraw('glowcap'), false), cavern: true, glow: true },
  { id: 'pale_bell_patch', draw: wildClump(cropDraw('pale_bell'), false), cavern: true },
  { id: 'sporecloth_patch', draw: wildClump(cropDraw('sporecloth'), false), cavern: true },
  { id: 'sweetroot_patch', draw: wildClump(cropDraw('sweetroot'), false), cavern: true },
];

function drawShrub(r: Raster, ctx: SpriteDrawContext, art: ShrubArt, index: number): void {
  const winter = ctx.anim.startsWith('winter-') && art.cavern !== true;
  const snowed = ctx.anim.startsWith('snow-') && art.cavern !== true;
  const s: ShrubState = { fruit: ctx.anim.endsWith('fruit'), winter };
  const f = foot(ctx);
  const seed = 9000 + index * 53;
  art.draw(r, ctx, f, s, seed);
  if (winter && art.snow !== undefined) snowOn(r, seed, art.snow === 1 ? 0.4 : 0, art.snow);
  else if (snowed && art.snow !== undefined) {
    if (art.snow === 1) snowCap(r, seed, 2);
    else snowOn(r, seed, 0.6, Math.min(1, art.snow * 2));
  }
  outline(r);
  shadow(r, f.x, f.y, 7, 2);
  if (art.glow === true) for (const p of spots(ctx, 'clump', seed)) glow(r, p.x, p.y - 3, s.fruit ? 4 : 3, 0.2);
}

SHRUBS.forEach((art, index) => {
  defineSprite({ key: `plant:${art.id}`, size: LOW_SIZE, anchor: LOW_ANCHOR, facings: 1, frames: SHRUB_FRAMES, tint: 'none', draw: (r, ctx) => drawShrub(r, ctx, art, index) });
});

/** T-1823, MOCK-UP, NOT FOR MASTER: the pen the mock-ups draw with. */
export const MOCK_PEN = { mass, ell, tri, px, foot, shadow, spots, glow, snowOn, cropDraw, asIs, unitPx };
