/**
 * T-921: captions and labels on the mock's pictures, in the game's own bundled 8 × 8 font
 * (`src/assets/unscii-8.ttf`, read by `fontGlyphMasks` as the screenshots read it).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fontGlyphMasks } from '@render/font-masks';
import { Raster, type Rgb } from './raster';

const CHARS = Array.from({ length: 95 }, (_, k) => String.fromCharCode(32 + k));
let masks: Uint8Array[] | null = null;

function glyphs(): Uint8Array[] {
  masks ??= fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), CHARS);
  return masks;
}

/** Write `text` with its top left at (x, y), each font pixel `scale` pixels, with a dark shadow. */
export function text(r: Raster, x: number, y: number, s: string, c: Rgb, scale = 1, shadow = true): number {
  const g = glyphs();
  let cx = x;
  for (const ch of s) {
    const mask = g[(ch.codePointAt(0) ?? 32) - 32] ?? g[0];
    if (mask !== undefined) {
      for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) {
        if (mask[j * 8 + i] !== 1) continue;
        if (shadow) r.rect(cx + i * scale + 1, y + j * scale + 1, scale, scale, 0x000000, 0.8);
        r.rect(cx + i * scale, y + j * scale, scale, scale, c);
      }
    }
    cx += 8 * scale;
  }
  return cx - x;
}

/** A picture with a title band above it and notes below it. */
export function framed(picture: Raster, title: string, notes: readonly string[], scale = 2, tag = ''): Raster {
  const band = 16 * scale;
  const line = 10 * scale;
  const ns0 = Math.max(1, scale - 1);
  const width = Math.max(picture.width, (title.length + 4) * 8 * scale, ...notes.map((n) => (n.length + 4) * 8 * ns0));
  // The style's name goes in the title band where it fits, else on a line of its own below.
  const tagInBand = tag !== '' && (title.length + 2) * 8 * scale + (tag.length + 2) * 8 * ns0 <= width;
  if (tag !== '' && !tagInBand) notes = [...notes, tag];
  const out = new Raster(width, band + picture.height + notes.length * line + 12 * scale);
  out.rect(0, 0, width, band, 0x1c2230);
  out.rect(0, band - 1, width, 1, 0x5a6a80);
  text(out, 8 * scale, 4 * scale, title, 0xf0e6c8, scale);
  if (tagInBand) text(out, width - (tag.length + 1) * 8 * Math.max(1, scale - 1), 6 * scale, tag, 0x9fb0c8, Math.max(1, scale - 1));
  out.draw(picture, Math.floor((width - picture.width) / 2), band);
  const ns = Math.max(1, scale - 1);
  let y = band + picture.height + 4 * scale;
  for (const n of notes) {
    text(out, 8 * scale, y, n, 0xc8d0dc, ns);
    y += line;
  }
  return out;
}
