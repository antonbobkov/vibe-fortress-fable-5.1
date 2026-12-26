/**
 * The marks of the far places (27 § Player-facing behavior; `ui-screens/menus-and-world.md` § Far places):
 * the place itself, small. Each is a 16 × 16 picture drawn here by code in whole pixels, in its own
 * colours (`tint: 'none'`), lit along its top and left edges, shaded along the others and outlined one
 * pixel dark. The far map draws them at twice the size over a region's ground, the lists in one cell.
 *
 * The keys: `icon:place/<kind>` for every row of `placeKinds`, `icon:place/unknown` for a place only
 * heard of, whose kind a mark must not give away, and `icon:place/hall`, the player's own hall.
 */

import { defineSprite } from '../registry';
import { mix, outline, Raster, shade, type Rgb } from '../raster';

/** A mark's side in px. */
export const PLACE_MARK_PX = 16;

const T = PLACE_MARK_PX;
const RED = 0xd83a2a;
const RED_L = 0xff7a5a;
const DARK = 0x1c1614;
const GOLD = 0xe0aa3a;
const GOLD_L = 0xffe08a;
const STONE = 0xa09888;
const STONE_D = 0x6e685a;
const STONE_L = 0xcac2b2;
const GLOAM = 0x5c4660;
const GLOAM_D = 0x3a2a3c;
const HIDE = 0xd8b478;
const HIDE_D = 0xa8844c;
const WOOD = 0x8a5a34;
const WOOD_L = 0xb98a58;
const WOOD_D = 0x4a2e18;
const BOLE = 0x6c4626;

type Points = readonly (readonly [number, number])[];

/** A polygon filled, its corners in px. */
function poly(r: Raster, points: Points, c: Rgb): void {
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      let hit = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
        const [xi, yi] = points[i] as readonly [number, number];
        const [xj, yj] = points[j] as readonly [number, number];
        if (yi > y + 0.5 !== yj > y + 0.5 && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) hit = !hit;
      }
      if (hit) r.set(x, y, c);
    }
  }
}

/** The part of an ellipse above the ground line `foot`. */
function dome(r: Raster, cx: number, cy: number, rx: number, ry: number, foot: number, c: Rgb): void {
  for (let y = 0; y < Math.min(T, foot); y += 1) {
    for (let x = 0; x < T; x += 1) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) r.set(x, y, c);
  }
}

/** Rows of a picture in letters, each letter a colour. */
function rows(r: Raster, x0: number, y0: number, lines: readonly string[], colours: Readonly<Record<string, Rgb>>): void {
  lines.forEach((line, y) => Array.from(line).forEach((ch, x) => {
    const c = colours[ch];
    if (c !== undefined) r.set(x0 + x, y0 + y, c);
  }));
}

/** The light from the upper left: a solid's top and left edges lighter, its bottom and right ones darker. */
function bevel(r: Raster): void {
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < T && y < T && r.alphaAt(x, y) > 0;
  const turned: (readonly [number, number, Rgb])[] = [];
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      if (!solid(x, y)) continue;
      const lit = !solid(x, y - 1) || !solid(x - 1, y);
      const dim = !solid(x, y + 1) || !solid(x + 1, y);
      if (lit !== dim) turned.push([x, y, lit ? mix(r.get(x, y).c, 0xf6f8fa, 0.24) : shade(r.get(x, y).c, 0.8)]);
    }
  }
  for (const [x, y, c] of turned) r.set(x, y, c);
}

/** A crag with a black mouth and two eyes in it. */
function cave(r: Raster): void {
  poly(r, [[1, 15], [2, 8], [5, 3], [8, 1.5], [12, 4], [14, 9], [15, 15]], 0x9a7850);
  poly(r, [[8, 1.5], [12, 4], [14, 9], [15, 15], [12, 15], [11, 8]], 0x765a3c);
  dome(r, 8, 13, 4.4, 5.4, 15, DARK);
  r.set(6, 11, GOLD_L);
  r.set(9, 11, GOLD_L);
}

/** A hide tent and its fire. */
function bandits(r: Raster): void {
  poly(r, [[1, 14], [5.5, 3], [10, 14]], HIDE);
  poly(r, [[5.5, 3], [10, 14], [7, 14]], HIDE_D);
  poly(r, [[4, 14], [5.5, 8], [7, 14]], DARK);
  r.rect(5, 1, 1, 3, BOLE);
  rows(r, 10, 8, [' y  ', ' yo ', 'oyo ', 'ooro', 'brrb'], { y: GOLD_L, o: 0xff9a2a, r: RED, b: BOLE });
}

/** A dark tent under a red flag, behind stakes. */
function camp(r: Raster): void {
  poly(r, [[3, 10], [8, 3], [13, 10]], GLOAM);
  poly(r, [[8, 3], [13, 10], [10, 10]], GLOAM_D);
  r.rect(8, 0, 1, 4, WOOD_D);
  r.rect(9, 0, 4, 1, RED_L);
  r.rect(9, 1, 3, 1, RED);
  r.rect(9, 2, 2, 1, RED);
  for (const x of [1, 4, 7, 10, 13]) {
    r.rect(x, 9, 2, 6, WOOD);
    r.set(x, 8, WOOD_L);
    r.rect(x + 1, 10, 1, 5, 0x5c3a20);
  }
  for (const x of [3, 6, 9, 12]) r.rect(x, 11, 1, 2, WOOD_D);
}

/** Two towers and a gate. */
function hold(r: Raster): void {
  r.rect(1, 3, 4, 12, GLOAM);
  r.rect(11, 3, 4, 12, GLOAM);
  r.rect(5, 7, 6, 8, GLOAM_D);
  for (const x of [1, 4, 11, 14]) r.rect(x, 1, 1, 2, GLOAM);
  r.rect(5, 6, 1, 1, GLOAM_D);
  r.rect(7, 6, 2, 1, GLOAM_D);
  r.rect(10, 6, 1, 1, GLOAM_D);
  r.rect(6, 10, 4, 5, DARK);
  for (const x of [6, 8]) r.rect(x, 10, 1, 5, WOOD);
  for (const x of [2, 12]) {
    r.rect(x, 5, 2, 2, RED);
    r.set(x, 5, RED_L);
  }
}

/** Broken pillars on a heap, a few lights over them. */
function oldHall(r: Raster): void {
  r.rect(2, 4, 3, 10, STONE);
  r.rect(2, 4, 3, 1, STONE_L);
  r.rect(11, 7, 3, 7, STONE);
  r.rect(7, 10, 2, 4, STONE_D);
  poly(r, [[1, 14], [15, 14], [14, 12], [10, 13], [6, 12], [2, 13]], STONE_D);
  r.set(5, 6, STONE);
  r.set(10, 8, STONE);
  for (const [x, y] of [[6, 7], [8, 5], [4, 2]] as const) r.set(x, y, 0xc070c8);
}

/** A green mound with a stone door, and the stone that stands by it. */
function barrow(r: Raster): void {
  dome(r, 7.5, 14, 7, 9, 15, 0x4f9a3c);
  dome(r, 10, 14, 4.4, 7, 15, 0x3a7a30);
  r.rect(5, 9, 5, 1, STONE_L);
  r.rect(5, 10, 1, 5, STONE);
  r.rect(9, 10, 1, 5, STONE_D);
  r.rect(6, 10, 3, 5, DARK);
  r.rect(12, 2, 2, 7, STONE);
  r.set(12, 2, STONE_L);
}

/** A great horned skull. */
function lair(r: Raster): void {
  rows(r, 1, 1, [
    'h            h', 'hh          hh', ' hh wwwwww hh ', '  hwwwwwwwwh  ', '   wwwwwwwg   ', '  wwwwwwwwwg  ', '  wkkwwwkkwg  ',
    '  wkrkwkrkwg  ', '  wwkwwwkwwg  ', '   wwwkwwwg   ', '    wwwwwg    ', '    wkwkwg    ', '    w w w     ',
  ], { h: 0xb8a078, w: 0xece4d0, g: 0xb4a88c, k: DARK, r: 0x58c8e8 });
}

/** A red-roofed house behind a fence. */
function settlement(r: Raster): void {
  poly(r, [[1, 8], [4, 3], [12, 3], [15, 8]], 0xb4583a);
  poly(r, [[9, 8], [12, 3], [15, 8]], 0x86402a);
  r.rect(3, 8, 10, 5, 0xe4d4ac);
  r.rect(7, 9, 2, 4, BOLE);
  r.set(5, 10, GOLD_L);
  r.set(10, 10, GOLD_L);
  for (const x of [1, 4, 11, 14]) r.rect(x, 12, 1, 3, WOOD);
  r.rect(1, 13, 5, 1, WOOD);
  r.rect(10, 13, 5, 1, WOOD);
}

/** A house among the boughs of two great trees. */
function grove(r: Raster): void {
  r.rect(3, 7, 2, 9, BOLE);
  r.rect(11, 7, 2, 9, BOLE);
  dome(r, 4, 7, 4, 6, 8, 0x3a7a30);
  dome(r, 12, 7, 4, 6, 8, 0x4f9a3c);
  r.rect(2, 11, 12, 1, WOOD);
  r.rect(6, 7, 5, 4, 0xe4d4ac);
  poly(r, [[5, 7], [8, 3], [12, 7]], 0x2f8f9a);
  r.rect(8, 8, 1, 3, BOLE);
  r.set(6, 8, GOLD_L);
}

/** A question mark. */
function unknown(r: Raster): void {
  rows(r, 3, 1, ['  xxxxx  ', ' xxxxxxx ', ' xx   xx ', '      xx ', '     xxx ', '    xxx  ', '   xxx   ', '   xx    ', '   xx    ', '         ', '   xx    ', '   xx    '], { x: 0xd8d4cc });
}

/** A lit door in a mountain. */
function hall(r: Raster): void {
  poly(r, [[0, 15], [8, 1], [16, 15]], 0x8c949e);
  poly(r, [[8, 1], [16, 15], [10, 15]], 0x646c78);
  r.rect(4, 7, 8, 8, STONE_L);
  r.rect(5, 8, 6, 7, GOLD);
  r.rect(6, 9, 4, 6, 0x3a2410);
  r.rect(7, 9, 2, 1, GOLD_L);
  r.rect(7, 11, 2, 4, 0xffb347);
}

const MARKS: Readonly<Record<string, { draw(r: Raster): void; flat?: true }>> = {
  beast_cave: { draw: cave },
  bandit_camp: { draw: bandits },
  goblin_camp: { draw: camp },
  goblin_hold: { draw: hold },
  old_hall: { draw: oldHall },
  barrow_field: { draw: barrow },
  beast_lair: { draw: lair, flat: true },
  settlement: { draw: settlement },
  grove: { draw: grove },
  unknown: { draw: unknown, flat: true },
  hall: { draw: hall },
};

/** The marks drawn here: every kind of place, the unknown one and the hall. */
export const PLACE_MARK_IDS: readonly string[] = Object.keys(MARKS);

for (const [id, mark] of Object.entries(MARKS)) {
  defineSprite({
    key: `icon:place/${id}`,
    size: { w: T, h: T },
    anchor: { x: T / 2, y: T / 2 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'none',
    draw: (out) => {
      const r = new Raster(T, T);
      mark.draw(r);
      if (mark.flat !== true) bevel(r);
      outline(r);
      out.draw(r, 0, 0);
    },
  });
}
