/**
 * T-940: the items layer's shared pictures (23 § Graphical mode › Items, The sprite atlas): the
 * generic heap `item:generic`, the last art an item's chain tries before its glyph and the small
 * heap the layer draws behind the top item of a tile with several, and the generic pile
 * `pile:generic`, drawn for a stack of more than one of a row with no pile of its own; and the mark
 * `mark:items`, which the items layer draws over a building whose tile holds items.
 *
 * Both are lumps of neutral greys coloured by the material at draw time (`tint: 'material'`), lit
 * from the upper left as the tile faces are, with the one-pixel dark outline of the item art. One
 * facing and one frame: an item lies as it fell. The frame is the item batches' (34 px wide,
 * `head + 26` tall, the tile's top centre at (17, head + 13)).
 */

import { GENERIC_ITEM_KEY, GENERIC_PILE_KEY } from '../keys';
import { grey, outline, type Raster, type Rgb } from '../raster';
import { defineSprite } from '../registry';

/** The shared keys this file draws (`keys.ts` names them: the chains end in them). */
export const GENERIC_HEAP_KEY = GENERIC_ITEM_KEY;
export { GENERIC_PILE_KEY };
/** The mark of the items a building covers: a small outlined diamond at the tile's front corner, in the top item's colour. */
export const ITEMS_MARK_KEY = 'mark:items';

const FRAME_W = 34;

/** The greys, brightest first: white takes the material's colour exactly. */
const SHADES: readonly Rgb[] = [grey(255), grey(216), grey(176), grey(128), grey(84)];

/** One lump: its foot's centre (px from the tile's top centre), its half width and depth, and its height. */
interface Lump {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly h: number;
}

/** The light the lumps are shaded by: from the upper left and above, as the faces' 1, 0.8 and 0.6. */
const LIGHT = (() => {
  const v = [-0.45, -0.55, 0.7];
  const n = Math.hypot(...v);
  return v.map((c) => c / n) as [number, number, number];
})();

/**
 * Draw lumps back to front, each a squashed dome: an ellipse `rx` wide and `ry + h / 2` tall whose
 * foot sits at its centre's depth, shaded by its dome's normal in five greys.
 */
function lumps(r: Raster, ax: number, ay: number, all: readonly Lump[]): void {
  const order = all.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  for (const l of order) {
    const cx = ax + l.x;
    const cy = ay + l.y - l.h / 2;
    const ry = l.ry + l.h / 2;
    for (let py = Math.floor(cy - ry); py <= Math.ceil(cy + ry); py += 1) {
      for (let px = Math.floor(cx - l.rx); px <= Math.ceil(cx + l.rx); px += 1) {
        const nx = (px + 0.5 - cx) / l.rx;
        const ny = (py + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1) continue;
        const nz = Math.sqrt(1 - d2);
        const light = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
        const at = light > 0.85 ? 0 : light > 0.62 ? 1 : light > 0.38 ? 2 : light > 0.12 ? 3 : 4;
        r.set(px, py, SHADES[at] as Rgb);
      }
    }
  }
}

/** A small heap: three lumps of something. */
const HEAP: readonly Lump[] = [
  { x: -3, y: 1, rx: 3.5, ry: 2.5, h: 3 },
  { x: 3, y: 1.5, rx: 3, ry: 2, h: 2 },
  { x: 0, y: -1.5, rx: 3, ry: 2, h: 3 },
];

/** A pile: a mound of five lumps, three at its foot and two on them. */
const PILE: readonly Lump[] = [
  { x: -5, y: 1.5, rx: 3.5, ry: 2.5, h: 3 },
  { x: 1, y: 3, rx: 3.5, ry: 2.5, h: 3 },
  { x: 5, y: 0, rx: 3.5, ry: 2.5, h: 3 },
  { x: -2, y: -1, rx: 3.5, ry: 2.5, h: 6 },
  { x: 2.5, y: 0.5, rx: 3, ry: 2, h: 8 },
];

/** A sprite of lumps whose tallest reaches `head` px above the tile's top centre. */
function define(key: string, head: number, all: readonly Lump[]): void {
  defineSprite({
    key,
    size: { w: FRAME_W, h: head + 26 },
    anchor: { x: FRAME_W / 2, y: head + 13 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r) {
      lumps(r, FRAME_W / 2, head + 13, all);
      outline(r);
    },
  });
}

define(GENERIC_HEAP_KEY, 5, HEAP);
define(GENERIC_PILE_KEY, 10, PILE);

/**
 * The items' mark: a diamond 8 px wide and 6 high, lit from the upper left (white and a lighter
 * grey, so the top item's colour shows), in the one-pixel dark outline, 10 × 8 px in all, its middle
 * 6 px below the tile's top centre: at the tile's front corner, inside the tile's diamond.
 */
defineSprite({
  key: ITEMS_MARK_KEY,
  size: { w: 12, h: 16 },
  anchor: { x: 6, y: 3 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r) {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 12; x += 1) {
        const dx = (x + 0.5 - 6) / 4;
        const dy = (y + 0.5 - 9) / 3;
        if (Math.abs(dx) + Math.abs(dy) >= 1) continue;
        r.set(x, y, dx + dy < 0 ? (SHADES[0] as Rgb) : (SHADES[1] as Rgb));
      }
    }
    outline(r);
  },
});
