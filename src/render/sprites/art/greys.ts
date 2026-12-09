/**
 * The shared pictures' helper (23 § Graphical mode › The sprite atlas, Fallback): a picture of the
 * fallback chain (`body:<plan>`, `plant-kind:<kind>`) is one species' drawing turned to greys, so
 * the row that falls back to it takes its own colour as the tint. Defines no sprite of its own.
 */

import type { Raster } from '../raster';
import type { SpriteDef, SpriteDrawContext } from '../registry';

/**
 * Where a picture's upper quartile of luminance is lifted to, of white: about where the rigs drawn
 * in greys for a tint (the dog's) have theirs, so a dark drawing in colour (a robed hexer) is not a
 * shadow of its row's colour once tinted.
 */
const GREY_UPPER_QUARTILE = 0.8;

/**
 * A frame drawn in colour turned to greys by luminance, its coverage kept, lifted so that its
 * upper quartile stands at {@link GREY_UPPER_QUARTILE} of white (the brightest, a glint or a
 * glowing rune, clamped to white): the tint then reads as the row's colour, not a shade of it.
 */
export function toGreys(r: Raster): void {
  const d = r.data;
  const n = r.width * r.height;
  const lum = new Float32Array(n);
  const seen: number[] = [];
  for (let p = 0; p < n; p += 1) {
    if ((d[p * 4 + 3] as number) === 0) continue;
    const l = 0.299 * (d[p * 4] as number) + 0.587 * (d[p * 4 + 1] as number) + 0.114 * (d[p * 4 + 2] as number);
    lum[p] = l;
    seen.push(l);
  }
  seen.sort((x, y) => x - y);
  const quartile = seen.length === 0 ? 0 : (seen[Math.min(seen.length - 1, Math.floor(seen.length * 0.75))] as number);
  const gain = quartile > 0 ? (255 * GREY_UPPER_QUARTILE) / quartile : 1;
  for (let p = 0; p < n; p += 1) {
    if ((d[p * 4 + 3] as number) === 0) continue;
    const g = Math.min(255, Math.round((lum[p] as number) * gain));
    d[p * 4] = g;
    d[p * 4 + 1] = g;
    d[p * 4 + 2] = g;
  }
}

/**
 * `drawn` under another key, in greys tinted by the species' (the row's) colour: a drawing already
 * in greys (`tint: 'species'`) as it is, one drawn in colour turned to greys. Its accent and glow
 * are drawn into the one picture (no paint), so the whole of it takes the row's colour.
 */
export function greyed(drawn: SpriteDef, key: string): SpriteDef {
  return {
    key,
    size: drawn.size,
    anchor: drawn.anchor,
    facings: drawn.facings,
    frames: drawn.frames,
    tint: 'species',
    draw(r: Raster, ctx: SpriteDrawContext) {
      const { paint: _paint, ...plain } = ctx;
      drawn.draw(r, plain);
      if (drawn.tint !== 'species') toGreys(r);
    },
  };
}
