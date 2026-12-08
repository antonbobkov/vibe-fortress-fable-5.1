/**
 * T-965: the world map's pictures (24 § Graphical interface › Screens outside the fortress; 23 §
 * Graphical mode › The sprite atlas). Each is a 16 × 16 picture drawn here by code in whole pixels,
 * in its own colours (`tint: 'none'`), one frame, one facing.
 *
 * The keys:
 *
 * - `world:<biome>` for every row of `biomes`: the region's ground seen from above, every pixel
 *   drawn, so that the regions of a map join into one picture. Its motifs (trees, peaks, dunes,
 *   waves) sit inside the tile, and the map mirrors every other tile by a hash of its region, so a
 *   wide forest does not read as a grid.
 * - `world:river/<class>/<edge>` for each river class (`brook`, `river`, `major`, two, four and six
 *   pixels wide) and edge (`n`, `e`, `s`, `w`): half a river, from the tile's middle to that edge's
 *   middle. A region draws the halves of its inflow and outflow edges, so the rivers of neighbouring
 *   regions meet. `world:river` is a whole river across the tile, for the legend.
 * - `world:lake`: a pond in the tile's middle, for a region with a lake (or a river that ends in one).
 * - `world:home/<civ>` for every civilization: its home, over its region's ground.
 * - `world:ruin`: a fortress's ruin, over its region's ground.
 *
 * The homes and the ruin stand: lit along their tops and left edges, shaded at 0.8 along their
 * bottoms and right ones, outlined one pixel dark. The ground is flat and has no outline.
 */

import { defineSprite } from '../registry';
import { hash01, mix, outline, shade, type Raster, type Rgb } from '../raster';

/** A world picture's side in px. */
export const WORLD_TILE_PX = 16;

/** The biomes this batch draws: every row of `biomes`. */
export const WORLD_BIOME_IDS = [
  'ocean',
  'glacier',
  'tundra',
  'taiga',
  'cold_steppe',
  'temperate_grassland',
  'temperate_forest',
  'wetland',
  'temperate_hills',
  'mountain',
  'alpine',
  'savanna',
  'desert',
  'badlands',
  'tropical_forest',
  'dark_forest',
] as const;

/** The river classes of `RiverClass`, narrowest first, and the width each is drawn. */
export const WORLD_RIVER_WIDTH: Readonly<Record<'brook' | 'river' | 'major', number>> = Object.freeze({ brook: 2, river: 4, major: 6 });

/** The four edges of a region. */
export const WORLD_EDGES = ['n', 'e', 's', 'w'] as const;

/** The civilizations whose homes this batch draws: every row of `civilizations`. */
export const WORLD_CIV_IDS = ['mountainhome', 'hillfolk', 'wildwood', 'gloam'] as const;

const T = WORLD_TILE_PX;

// ---------- colours ----------

const C = {
  white: 0xf6f8fa,
  snow: 0xeef3f8,
  snowD: 0xc6d2de,
  water: 0x3c78d8,
  waterL: 0x78b0f0,
  waterD: 0x1f4a98,
  deep: 0x1b3d78,
  deepL: 0x2a5596,
  wave: 0x6a9ee0,
  ice: 0xd2e8f6,
  iceL: 0xeef8ff,
  iceD: 0x9ec4dc,
  trunk: 0x6c4626,
  trunkD: 0x4a2e18,
  stone: 0xa09888,
  stoneL: 0xcac2b2,
  stoneD: 0x6e685a,
  gold: 0xe0aa3a,
  goldL: 0xffe08a,
  roof: 0xb4583a,
  roofD: 0x86402a,
  wall: 0xe4d4ac,
  wallD: 0xb8a67e,
  leaf: 0x5cac3c,
  leafL: 0x8ed05a,
  leafD: 0x2f6c28,
  red: 0xd83a2a,
  redL: 0xff7a5a,
  gloam: 0x3a2a3c,
  gloamL: 0x5c4660,
  ruin: 0xc070c8,
  dark: 0x2a2228,
} as const;

// ---------- the ground ----------

/** The ground's pen: every pixel of the tile, then motifs over it. */
class Ground {
  constructor(readonly r: Raster, private readonly seed: number) {}

  px(x: number, y: number, c: Rgb): void {
    if (x < 0 || y < 0 || x >= T || y >= T) return;
    this.r.set(x, y, c);
  }

  /** The whole tile in a base colour, a share of its pixels lighter and another darker, by a hash. */
  fill(base: Rgb, light: Rgb, dark: Rgb, lightShare = 0.12, darkShare = 0.12): void {
    for (let y = 0; y < T; y += 1) {
      for (let x = 0; x < T; x += 1) {
        const h = hash01(this.seed, x, y);
        this.r.set(x, y, h < lightShare ? light : h > 1 - darkShare ? dark : base);
      }
    }
  }

  /** A hash of the tile's seed and a number, in [0, 1). */
  rnd(n: number): number {
    return hash01(this.seed, 977, n);
  }

  /** Every pixel whose centre passes a test. */
  each(test: (x: number, y: number) => boolean, c: Rgb | ((x: number, y: number) => Rgb)): void {
    for (let y = 0; y < T; y += 1) {
      for (let x = 0; x < T; x += 1) {
        if (test(x + 0.5, y + 0.5)) this.r.set(x, y, typeof c === 'number' ? c : c(x + 0.5, y + 0.5));
      }
    }
  }

  /** A grass tuft: a small `v` with its foot at (x, y). */
  tuft(x: number, y: number, c: Rgb, light: Rgb): void {
    this.px(x, y, c);
    this.px(x - 1, y - 1, c);
    this.px(x + 1, y - 1, light);
  }

  /** A conifer, its foot at (x, y), `h` px tall: a stack of widening rows, lit on the left. */
  conifer(x: number, y: number, h: number, c: Rgb, light: Rgb, dark: Rgb): void {
    this.px(x, y, C.trunkD);
    for (let k = 1; k < h; k += 1) {
      const row = y - k;
      // Widest just over the trunk, a row narrower every second row up: the tiers of a spruce.
      const half = Math.max(0, Math.floor((h - k) / 2) - (k % 2 === 0 && k > 1 ? 1 : 0));
      for (let dx = -half; dx <= half; dx += 1) this.px(x + dx, row, dx < 0 ? light : dx > 0 ? dark : c);
    }
    this.px(x, y - h, c);
  }

  /** A round tree, its canopy a disc of radius `rad` over (x, y), lit at the upper left. */
  roundTree(x: number, y: number, rad: number, c: Rgb, light: Rgb, dark: Rgb): void {
    this.px(x, y + rad, C.trunk);
    this.px(x, y + rad + 1, C.trunkD);
    this.each((px, py) => (px - x - 0.5) ** 2 + (py - y - 0.5) ** 2 <= rad * rad + 0.5, (px, py) => {
      const t = (px - x - 0.5 + (py - y - 0.5)) / rad;
      return t < -0.7 ? light : t > 0.6 ? dark : c;
    });
  }

  /** A peak with its top at (x, y) and its foot `h` px below, `w` px either side: lit left, shaded right, snow above `snow` px. */
  peak(x: number, y: number, w: number, h: number, rock: Rgb, light: Rgb, dark: Rgb, snow: number): void {
    for (let k = 0; k <= h; k += 1) {
      const half = Math.round((k * w) / h);
      for (let dx = -half; dx <= half; dx += 1) {
        const snowy = k < snow && Math.abs(dx) <= half - (k === snow - 1 ? 1 : 0);
        const c = snowy ? (dx <= 0 ? C.snow : C.snowD) : dx < 0 ? light : dx > 0 ? dark : rock;
        this.px(x + dx, y + k, c);
      }
    }
  }
}

/** The ground of a biome. */
type BiomeArt = (g: Ground) => void;

const BIOMES: Readonly<Record<(typeof WORLD_BIOME_IDS)[number], BiomeArt>> = {
  ocean: (g) => {
    g.fill(C.deep, C.deepL, 0x173468, 0.18, 0.1);
    // Wave crests: short light strokes, staggered.
    for (const [x, y] of [[2, 3], [9, 2], [5, 8], [12, 7], [1, 12], [9, 13]] as const) {
      g.px(x, y, C.wave);
      g.px(x + 1, y - 1, C.wave);
      g.px(x + 2, y - 1, C.wave);
      g.px(x + 3, y, C.wave);
    }
  },
  glacier: (g) => {
    g.fill(C.ice, C.iceL, 0xbcd8ea, 0.2, 0.12);
    // Crevasses: thin blue cracks.
    for (const [x0, y0, x1, y1] of [[1, 4, 6, 6], [6, 6, 8, 5], [9, 11, 14, 13], [3, 12, 5, 14]] as const) {
      g.r.line(x0, y0, x1, y1, C.iceD);
    }
    g.px(11, 3, C.iceD);
    g.px(12, 3, C.iceD);
  },
  tundra: (g) => {
    g.fill(0xa2ab9c, 0xbcc4b4, 0x86907e, 0.16, 0.16);
    // Lichen and a few stones.
    for (const [x, y] of [[3, 4], [11, 2], [7, 10], [13, 12], [2, 13]] as const) {
      g.px(x, y, 0x8c9a62);
      g.px(x + 1, y, 0x7a884e);
    }
    for (const [x, y] of [[9, 6], [4, 9], [14, 8]] as const) {
      g.px(x, y, C.stoneL);
      g.px(x, y + 1, C.stoneD);
    }
  },
  taiga: (g) => {
    g.fill(0x4e664a, 0x5e7858, 0x3e5238, 0.14, 0.14);
    for (const [x, y, h] of [[3, 7, 6], [11, 5, 5], [7, 14, 6], [14, 13, 5], [1, 15, 4]] as const) g.conifer(x, y, h, 0x2f6b3a, 0x3f8a4c, 0x1f4a28);
  },
  cold_steppe: (g) => {
    g.fill(0xa49c42, 0xbcb45c, 0x8a8432, 0.14, 0.14);
    for (const [x, y] of [[3, 4], [11, 3], [7, 9], [14, 11], [2, 13], [10, 14]] as const) g.tuft(x, y, 0x7c762c, 0xc8c070);
  },
  temperate_grassland: (g) => {
    g.fill(0x3e9a38, 0x58b048, 0x2e7e2c, 0.14, 0.14);
    for (const [x, y] of [[3, 4], [11, 3], [7, 9], [14, 11], [2, 13], [10, 14]] as const) g.tuft(x, y, 0x26702a, 0x72c862);
    g.px(6, 3, 0xf0e070);
    g.px(12, 8, 0xf0f0f0);
  },
  temperate_forest: (g) => {
    g.fill(0x2e5a26, 0x3a6a30, 0x24481e, 0.12, 0.12);
    for (const [x, y, r] of [[4, 4, 3], [11, 3, 2.6], [8, 10, 3], [14, 11, 2.4], [2, 12, 2.4]] as const) g.roundTree(x, y, r, 0x3a8a34, 0x64b44a, 0x245a22);
  },
  wetland: (g) => {
    g.fill(0x3a7a6a, 0x4a8c78, 0x2e6858, 0.14, 0.14);
    // Pools of standing water and reeds.
    g.each((x, y) => ((x - 5) / 3.6) ** 2 + ((y - 5) / 2.2) ** 2 <= 1, (_x, y) => (y < 4.5 ? 0x5a90a8 : 0x2c5a7a));
    g.each((x, y) => ((x - 12) / 2.8) ** 2 + ((y - 12) / 1.8) ** 2 <= 1, (_x, y) => (y < 11.5 ? 0x5a90a8 : 0x2c5a7a));
    for (const [x, y] of [[10, 5], [12, 6], [3, 12], [6, 14], [14, 2]] as const) {
      g.px(x, y, 0x6a8a3a);
      g.px(x, y - 1, 0x86a84a);
      g.px(x, y - 2, 0x9c7a4a);
    }
  },
  temperate_hills: (g) => {
    g.fill(0x7a8a3a, 0x8c9c48, 0x687830, 0.12, 0.12);
    // Two rounded humps, lit on their upper left.
    for (const [cx, cy, rx, ry] of [[5, 7, 4.6, 3.4], [12, 13, 4.2, 3.2]] as const) {
      g.each((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && y <= cy + 0.5, (x, y) => (x - cx + (y - cy) * 1.4 < -1.5 ? 0xa4b45a : x - cx > 1.2 ? 0x5e6c2c : 0x8a9a46));
      g.r.line(Math.round(cx - rx) + 1, Math.round(cy) + 1, Math.round(cx + rx) - 1, Math.round(cy) + 1, 0x56642a);
    }
  },
  mountain: (g) => {
    g.fill(0x7a786e, 0x8c8a80, 0x646258, 0.14, 0.14);
    g.peak(8, 1, 7, 13, 0x8c8c8c, 0xb0b0ac, 0x5c5c5a, 3);
    g.peak(3, 9, 3, 5, 0x8c8c8c, 0xa8a8a4, 0x5c5c5a, 0);
    g.peak(13, 10, 3, 4, 0x8c8c8c, 0xa8a8a4, 0x5c5c5a, 0);
  },
  alpine: (g) => {
    g.fill(0xc4c8ce, 0xdde1e6, 0xa8adb4, 0.16, 0.12);
    g.peak(8, 1, 7, 13, 0x9a9ea6, 0xbfc3ca, 0x707680, 7);
    g.peak(3, 9, 3, 5, 0x9a9ea6, 0xbfc3ca, 0x707680, 3);
    g.peak(13, 10, 3, 4, 0x9a9ea6, 0xbfc3ca, 0x707680, 2);
  },
  savanna: (g) => {
    g.fill(0xd2b25a, 0xe2c472, 0xb89a44, 0.14, 0.14);
    for (const [x, y] of [[3, 4], [13, 3], [2, 12], [9, 14], [14, 11]] as const) g.tuft(x, y, 0xa8883a, 0xecd488);
    // An acacia: a thin trunk under a flat crown.
    g.r.line(8, 11, 8, 6, C.trunk);
    g.px(7, 7, C.trunk);
    g.px(9, 8, C.trunk);
    g.r.rect(4, 4, 9, 2, 0x5a7a2a);
    g.r.rect(5, 3, 7, 1, 0x7a9a3a);
    g.r.rect(5, 6, 7, 1, 0x3e5a1e);
  },
  desert: (g) => {
    g.fill(0xdcc474, 0xe8d48e, 0xccb260, 0.14, 0.12);
    // Dunes: arcs lit on their windward side, shaded behind the crest.
    for (const [x0, y0] of [[1, 5], [7, 11]] as const) {
      for (let k = 0; k < 8; k += 1) {
        const y = y0 - Math.round(Math.sin((k / 7) * Math.PI) * 2);
        g.px(x0 + k, y, 0xf2e0a2);
        g.px(x0 + k, y + 1, 0xbca050);
      }
    }
  },
  badlands: (g) => {
    g.fill(0xa05030, 0xb4643c, 0x884028, 0.1, 0.1);
    // Striped strata and a small mesa.
    for (const y of [3, 9, 14]) for (let x = 0; x < T; x += 1) if (hash01(31, x, y) > 0.2) g.px(x, y, 0xc06a40);
    for (const y of [5, 11]) for (let x = 0; x < T; x += 1) if (hash01(37, x, y) > 0.3) g.px(x, y, 0x7a3a24);
    g.r.rect(9, 6, 5, 3, 0xc87648);
    g.r.rect(9, 6, 5, 1, 0xe09464);
    g.r.rect(13, 6, 1, 3, 0x86422a);
    g.r.rect(9, 9, 5, 1, 0x6a3020);
  },
  tropical_forest: (g) => {
    g.fill(0x1a5a30, 0x247040, 0x124424, 0.12, 0.12);
    for (const [x, y, r] of [[3, 3, 3], [10, 2, 2.6], [13, 8, 3], [6, 9, 3.2], [2, 13, 2.6], [11, 14, 2.6]] as const) g.roundTree(x, y, r, 0x1e8a44, 0x46b45a, 0x146a32);
  },
  dark_forest: (g) => {
    g.fill(0x1a2e1c, 0x243a24, 0x121e12, 0.12, 0.14);
    for (const [x, y, h] of [[3, 8, 7], [10, 6, 6], [7, 15, 7], [14, 14, 6]] as const) g.conifer(x, y, h, 0x1e3a1e, 0x2c4e2a, 0x0f2410);
    // The Gloam's shadow: a faint violet among the trees.
    g.px(12, 10, 0x4a3458);
    g.px(5, 11, 0x4a3458);
  },
};

// ---------- the rivers and the lake ----------

/** Half a river from the tile's middle to an edge, `w` px wide, with darker banks and a lighter middle. */
function riverHalf(r: Raster, edge: (typeof WORLD_EDGES)[number], w: number): void {
  const lo = T / 2 - w / 2;
  const hi = T / 2 + w / 2;
  // Along the river's axis: from the edge to the middle, overlapping the middle by half the width.
  const along = (a: number, b: number): void => {
    for (let t = a; t < b; t += 1) {
      for (let s = lo; s < hi; s += 1) {
        const bank = s === lo || s === hi - 1;
        const mid = w >= 4 && (s === T / 2 - 1 || s === T / 2) ? C.waterL : C.water;
        const c = bank && w > 2 ? C.waterD : mid;
        if (edge === 'n' || edge === 's') r.set(s, t, c);
        else r.set(t, s, c);
      }
    }
  };
  if (edge === 'n' || edge === 'w') along(0, hi);
  else along(lo, T);
}

function lake(r: Raster): void {
  const cx = T / 2;
  const cy = T / 2;
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      const d = ((x + 0.5 - cx) / 5.5) ** 2 + ((y + 0.5 - cy) / 4.2) ** 2;
      if (d > 1) continue;
      r.set(x, y, d > 0.7 ? C.waterD : y + 0.5 < cy - 1 ? C.waterL : C.water);
    }
  }
}

// ---------- the homes and the ruin ----------

/** Every pixel of a polygon (pixel centres inside it, even-odd). */
function poly(r: Raster, points: readonly (readonly [number, number])[], c: Rgb): void {
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      let hit = false;
      const px = x + 0.5;
      const py = y + 0.5;
      for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
        const [xi, yi] = points[i] as readonly [number, number];
        const [xj, yj] = points[j] as readonly [number, number];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
      }
      if (hit) r.set(x, y, c);
    }
  }
}

/** The classic light: a pixel open above or to the left lit, one open below or to the right shaded at 0.8. */
function bevel(r: Raster): void {
  const solid = (x: number, y: number): boolean => r.alphaAt(x, y) > 0;
  const changes: [number, number, Rgb][] = [];
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      if (!solid(x, y)) continue;
      const lit = !solid(x, y - 1) || !solid(x - 1, y);
      const dim = !solid(x, y + 1) || !solid(x + 1, y);
      if (lit === dim) continue;
      const c = r.get(x, y).c;
      changes.push([x, y, lit ? mix(c, C.white, 0.22) : shade(c, 0.8)]);
    }
  }
  for (const [x, y, c] of changes) r.set(x, y, c);
}

type Standing = (r: Raster) => void;

const HOMES: Readonly<Record<(typeof WORLD_CIV_IDS)[number], Standing>> = {
  // The dwarves' hall: a gate of gold-lit stone cut into a peak.
  mountainhome: (r) => {
    poly(r, [[1, 14], [8, 2], [15, 14]], 0x8a8a8a);
    poly(r, [[5, 9], [8, 2], [11, 9]], 0x9c9c9c);
    poly(r, [[6.5, 4.8], [8, 2], [9.5, 4.8]], C.snow);
    r.rect(5, 9, 6, 5, C.stone);
    r.rect(6, 10, 4, 4, C.dark);
    r.rect(7, 10, 2, 1, C.goldL);
    r.rect(6, 11, 1, 3, C.gold);
    r.rect(9, 11, 1, 3, C.gold);
  },
  // The Hillfolk: two houses, gabled.
  hillfolk: (r) => {
    poly(r, [[1, 8], [5, 3.5], [9, 8]], C.roof);
    r.rect(2, 8, 6, 5, C.wall);
    r.rect(4, 10, 2, 3, C.trunk);
    poly(r, [[7, 10], [11, 5.5], [15, 10]], C.roofD);
    r.rect(8, 10, 6, 4, C.wallD);
    r.rect(10, 11, 2, 1, C.goldL);
  },
  // The Wildwood: a great tree with a lit door in its trunk.
  wildwood: (r) => {
    for (let y = 0; y < T; y += 1) {
      for (let x = 0; x < T; x += 1) {
        const d = ((x + 0.5 - 8) / 6.5) ** 2 + ((y + 0.5 - 6) / 5) ** 2;
        if (d <= 1) r.set(x, y, x + y < 11 ? C.leafL : x + y > 17 ? C.leafD : C.leaf);
      }
    }
    r.rect(6, 9, 4, 6, C.trunk);
    r.rect(5, 14, 6, 1, C.trunkD);
    r.rect(7, 11, 2, 3, C.goldL);
  },
  // The Gloam: a jagged dark tower with a red eye.
  gloam: (r) => {
    poly(r, [[4, 15], [5, 5], [3.5, 3], [6.5, 4], [8, 0.5], [9.5, 4], [12.5, 3], [11, 5], [12, 15]], C.gloam);
    r.rect(6, 6, 4, 1, C.gloamL);
    r.rect(7, 8, 2, 2, C.red);
    r.set(7, 8, C.redL);
    r.rect(7, 12, 2, 3, C.dark);
  },
};

/** A ruin: broken pillars of a hall over rubble, in the ruin mark's violet light. */
const RUIN: Standing = (r) => {
  r.rect(2, 4, 3, 10, C.stone);
  r.rect(2, 4, 3, 1, C.stoneL);
  r.rect(11, 7, 3, 7, C.stone);
  r.rect(7, 10, 2, 4, C.stoneD);
  poly(r, [[1, 14], [15, 14], [14, 12], [10, 13], [6, 12], [2, 13]], C.stoneD);
  r.set(5, 6, C.stone);
  r.set(10, 8, C.stone);
  r.rect(6, 7, 1, 1, C.ruin);
  r.rect(8, 5, 1, 1, C.ruin);
  r.rect(4, 2, 1, 1, C.ruin);
};

function standing(r: Raster, art: Standing): void {
  art(r);
  bevel(r);
  outline(r);
}

// ---------- registration ----------

function define(key: string, draw: (r: Raster) => void): void {
  defineSprite({
    key,
    size: { w: T, h: T },
    anchor: { x: T / 2, y: T / 2 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'none',
    draw,
  });
}

/** A biome's key: `world:<biome>`. */
export function worldBiomeKey(biome: string): string {
  return `world:${biome}`;
}

/** Half a river's key: `world:river/<class>/<edge>`. */
export function worldRiverKey(riverClass: string, edge: string): string {
  return `world:river/${riverClass}/${edge}`;
}

/** A civilization's home's key: `world:home/<civ>`. */
export function worldHomeKey(civ: string): string {
  return `world:home/${civ}`;
}

export const WORLD_LAKE_KEY = 'world:lake';
export const WORLD_RUIN_KEY = 'world:ruin';
/** The legend's river: a whole river across the tile. */
export const WORLD_RIVER_KEY = 'world:river';

WORLD_BIOME_IDS.forEach((biome, k) => define(worldBiomeKey(biome), (r) => BIOMES[biome](new Ground(r, 101 + k * 17))));
for (const [cls, w] of Object.entries(WORLD_RIVER_WIDTH)) {
  for (const edge of WORLD_EDGES) define(worldRiverKey(cls, edge), (r) => riverHalf(r, edge, w));
}
define(WORLD_RIVER_KEY, (r) => {
  riverHalf(r, 'w', WORLD_RIVER_WIDTH.river);
  riverHalf(r, 'e', WORLD_RIVER_WIDTH.river);
});
define(WORLD_LAKE_KEY, lake);
for (const civ of WORLD_CIV_IDS) define(worldHomeKey(civ), (r) => standing(r, HOMES[civ]));
define(WORLD_RUIN_KEY, (r) => standing(r, RUIN));
