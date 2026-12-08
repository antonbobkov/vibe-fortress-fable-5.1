/**
 * The glyph fallback (23 § Graphical mode › Fallback): a sprite for any glyph, so a content row
 * with no art shows at once.
 *
 * The glyph's font mask (`render/font-masks.ts`, or the browser atlas's `glyphMasks()`) stands
 * upright at 1× on a small dark plinth diamond, with a one-pixel dark outline round the glyph and
 * round the whole. The glyph is drawn in white, the neutral of tinting, so tinting the frame by the
 * row's colour (or by its material's) draws the glyph in exactly that colour while the plinth stays
 * dark.
 */

import type { GlyphMask } from '../atlas';
import { ATLAS_FONT_DESIGN_PX } from '../constants';
import { drawBox, grey, lit, OUTLINE_COLOR, outline, type Point, Raster, type SpriteBasis, STEEP_TILE_BASIS, tileOrigin } from './raster';

/** The frame of a glyph sprite and the tile's top centre within it. */
export const GLYPH_SPRITE_SIZE: Readonly<{ w: number; h: number }> = Object.freeze({ w: 20, h: 20 });
export const GLYPH_SPRITE_ANCHOR: Readonly<Point> = Object.freeze({ x: 10, y: 12 });

/** The plinth: the middle half of the tile, a fifth of a level tall, in a dark grey. */
const PLINTH_FROM = 0.25;
const PLINTH_TO = 0.75;
const PLINTH_HEIGHT = 0.2;
const PLINTH_GREY = 0x30;

/** Where the glyph's bottom row stands, and its left column, given the plinth's top centre. */
export function glyphPlacement(anchor: Point, b: SpriteBasis = STEEP_TILE_BASIS): { x: number; y: number } {
  const design = ATLAS_FONT_DESIGN_PX;
  const top = Math.round(anchor.y + PLINTH_HEIGHT * b.cy);
  return { x: Math.round(anchor.x - design / 2), y: top - design };
}

/**
 * Draw the glyph sprite of `mask` into `r` with the tile's top centre at `anchor`: the plinth, a
 * dark outline round the glyph's pixels, the glyph in white, and an outline round all.
 */
export function drawGlyphSprite(r: Raster, mask: GlyphMask, anchor: Point = GLYPH_SPRITE_ANCHOR, b: SpriteBasis = STEEP_TILE_BASIS): void {
  const origin = tileOrigin(anchor, b);
  const plinth = PLINTH_TO - PLINTH_FROM;
  drawBox(r, origin, b, { u: PLINTH_FROM, v: PLINTH_FROM, z: 0, du: plinth, dv: plinth, dz: PLINTH_HEIGHT }, (face) => lit(face, grey(PLINTH_GREY)));
  const design = ATLAS_FONT_DESIGN_PX;
  const at = glyphPlacement(anchor, b);
  const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < design && j < design && mask[j * design + i] === 1;
  for (let j = -1; j <= design; j += 1) {
    for (let i = -1; i <= design; i += 1) {
      if (on(i, j)) continue;
      if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) r.set(at.x + i, at.y + j, OUTLINE_COLOR);
    }
  }
  const glyph = grey(255);
  for (let j = 0; j < design; j += 1) for (let i = 0; i < design; i += 1) if (on(i, j)) r.set(at.x + i, at.y + j, glyph);
  outline(r);
}

/** A new frame holding the glyph sprite of `mask`. */
export function glyphSprite(mask: GlyphMask): Raster {
  const r = new Raster(GLYPH_SPRITE_SIZE.w, GLYPH_SPRITE_SIZE.h);
  drawGlyphSprite(r, mask);
  return r;
}
