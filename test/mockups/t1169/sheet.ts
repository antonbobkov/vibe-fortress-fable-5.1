/**
 * The T-1169 mock-ups' comparison sheet: `played-halls`' carpenter's workshop (five orders) in
 * graphics mode on a 1280 x 800 window, at Interface size 1 (top row) and 1.5 (bottom row); a column
 * a picture: Add order before `Enter`, then what `Enter` (or `[o] its orders`) lands on now and in
 * options A, B and C. Every picture is a whole screen the game drew (`run.mjs`).
 */

import { readFileSync } from 'node:fs';
import type { Picture } from '@app/screenshot';
import { fontGlyphMasks } from '@render/font-masks';
import type { ScreenShot } from './screens';

interface Column {
  /** The shot's key in `run.mjs`: `<option>-<id>`, the zoom added. */
  readonly shot: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly tone: number;
}

const COLUMNS: readonly Column[] = [
  { shot: 'now-add-order', title: 'Before: Add order', tone: 0xc8e0c0, lines: [
    '[n] at the workshop, then down to Buckler.',
    'Recipe cards: the output\'s picture, the inputs\' under it.',
    'Enter adds "x1 Buckler" and closes it...',
  ] },
  { shot: 'now-enter', title: 'Now: Enter lands on the Orders list', tone: 0xc8e0c0, lines: [
    '...and the sidebar becomes the Orders panel: one text',
    'row an order, a 1-cell picture before each. [o] its',
    'orders lands here too. The owner\'s "graphics to text".',
  ] },
  { shot: 'A-enter', title: 'A: Enter goes back to the Workshop', tone: 0xf0c060, lines: [
    'As Esc does. The recipe cards stay; the Orders rows show',
    '"+N more", then the newest orders, the new one lit.',
    '[o] its orders still opens the text list (Now).',
  ] },
  { shot: 'B-enter', title: 'B: the Orders list as cards', tone: 0xf0c060, lines: [
    'Enter lands on the Orders list as now, the new order',
    'selected; each order a card like a recipe\'s. Brass:',
    'queued or running; grey: stocked; red edge: waiting.',
  ] },
  { shot: 'C-its-orders', title: 'C: both (here [o] its orders)', tone: 0xf0c060, lines: [
    'Enter: back to the Workshop, exactly as A (column A).',
    '[o] its orders, and o from the map: the cards of B,',
    'so no path from a workshop shows the text list.',
  ] },
];

function blank(w: number, h: number, c = 0x1a1a20): Picture {
  const rgb = new Uint8Array(w * h * 3);
  for (let k = 0; k < w * h; k += 1) { rgb[k * 3] = (c >> 16) & 255; rgb[k * 3 + 1] = (c >> 8) & 255; rgb[k * 3 + 2] = c & 255; }
  return { width: w, height: h, rgb };
}
function blit(dst: Picture, src: Picture, x: number, y: number): void {
  for (let row = 0; row < src.height; row += 1) {
    const dy = y + row;
    if (dy < 0 || dy >= dst.height) continue;
    for (let col = 0; col < src.width; col += 1) {
      const dx = x + col;
      if (dx < 0 || dx >= dst.width) continue;
      dst.rgb.set(src.rgb.subarray((row * src.width + col) * 3, (row * src.width + col) * 3 + 3), (dy * dst.width + dx) * 3);
    }
  }
}
function rect(dst: Picture, x: number, y: number, w: number, h: number, c: number): void {
  for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) {
    if (xx < 0 || yy < 0 || xx >= dst.width || yy >= dst.height) continue;
    const at = (yy * dst.width + xx) * 3;
    dst.rgb[at] = (c >> 16) & 255; dst.rgb[at + 1] = (c >> 8) & 255; dst.rgb[at + 2] = c & 255;
  }
}
function frame(dst: Picture, x: number, y: number, w: number, h: number, c: number, t = 1): void {
  rect(dst, x - t, y - t, w + 2 * t, t, c); rect(dst, x - t, y + h, w + 2 * t, t, c);
  rect(dst, x - t, y - t, t, h + 2 * t, c); rect(dst, x + w, y - t, t, h + 2 * t, c);
}

const CHARS = Array.from({ length: 95 }, (_, k) => String.fromCharCode(32 + k));
let masks: Uint8Array[] | null = null;
function text(dst: Picture, x: number, y: number, s: string, c: number, scale = 1): void {
  masks ??= fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), CHARS);
  let cx = x;
  for (const ch of s) {
    const m = masks[(ch.codePointAt(0) ?? 32) - 32] ?? masks[0];
    if (m !== undefined) for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) if (m[j * 8 + i] === 1) rect(dst, cx + i * scale, y + j * scale, scale, scale, c);
    cx += 8 * scale;
  }
}

/** The sheet: a column a picture, a row an Interface size, each labelled. */
export function sheet(shots: Readonly<Record<string, ScreenShot>>, zooms: readonly number[]): Picture {
  const PAD = 24;
  const HEAD = 88;
  const COL_HEAD = 20 + 3 * 18 + 12;
  const ROW_LABEL = 28;
  const W = 1280;
  const H = 800;
  const out = blank(PAD + COLUMNS.length * (W + PAD), HEAD + COL_HEAD + zooms.length * (ROW_LABEL + H + PAD));
  text(out, PAD, 16, 'T-1169 mock-ups: where Enter in Add order lands, and how the Orders list looks (graphics mode)', 0xf0e0a0, 3);
  text(out, PAD, 52, 'played-halls, its Carpenter\'s workshop #1 with five orders; [n], down to Buckler, Enter. Every picture is the game\'s own 1280x800 screen; top row Interface size 1, bottom row 1.5.', 0xb0b0b8, 2);
  COLUMNS.forEach((c, i) => {
    const x = PAD + i * (W + PAD);
    rect(out, x - 8, HEAD, W + 16, COL_HEAD + zooms.length * (ROW_LABEL + H + PAD) - 8, i % 2 === 0 ? 0x22222a : 0x1e1e26);
    text(out, x, HEAD + 8, c.title, c.tone, 2);
    c.lines.forEach((line, n) => text(out, x, HEAD + 34 + n * 18, line, 0xd0d0d8, 2));
    zooms.forEach((zoom, r) => {
      const y = HEAD + COL_HEAD + r * (ROW_LABEL + H + PAD);
      const shot = shots[`${c.shot}-${zoom}`];
      text(out, x, y + 4, `Interface size ${zoom}${shot === undefined ? '' : ` - ${shot.panel ?? 'no'} panel`}`, 0xe0e0e8, 2);
      if (shot !== undefined) blit(out, shot.picture, x, y + ROW_LABEL);
      frame(out, x, y + ROW_LABEL, W, H, c.shot.startsWith('now') ? 0x60606a : 0xc8a050, 2);
    });
  });
  return out;
}
