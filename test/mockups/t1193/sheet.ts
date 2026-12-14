/**
 * The T-1193 contact sheet: a row an option (Now, A, B, C), a column a display (ASCII at 80 columns,
 * graphics at Interface size 1, graphics at 1.5 on the large-text grid). Each picture is the top of
 * the game's own 1280 x 800 screen, where the options draw, at its own pixels; the whole screens are
 * the PNGs beside the sheet. Mock-up code.
 */

import { readFileSync } from 'node:fs';
import { cropPicture, type Picture } from '@app/screenshot';
import { fontGlyphMasks } from '@render/font-masks';
import type { ScreenShot } from './screens';

interface Row {
  readonly option: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly tone: number;
}

const ROWS: readonly Row[] = [
  { option: 'now', title: 'Now', tone: 0xc8e0c0, lines: [
    'No stock on the main screen: [s] opens the Stocks panel.',
  ] },
  { option: 'A', title: 'A: a stock bar across the top of the map', tone: 0xf0c060, lines: [
    'Food, drink, wood, stone, metal bars, cloth, bolts: counts, each after its word (ASCII) or its',
    'picture and word (graphics); on the narrow grid short words / pictures alone. A click opens Stocks.',
  ] },
  { option: 'B', title: 'B: a corner box at the map\'s top right', tone: 0xf0c060, lines: [
    'The same seven, one a row: the item\'s glyph in its colour (ASCII) or picture (graphics),',
    'the word and the count. Covers the map\'s corner; a click opens Stocks.',
  ] },
  { option: 'C', title: 'C: A\'s bar, food and drink as days, low counts coloured', tone: 0xf0c060, lines: [
    'Food and drink as days left for the population; under 10 days yellow (alert), under 5 red',
    '(danger, the food hint\'s 5 days); no wood, stone or cloth left red, little yellow.',
  ] },
  { option: 'Clow', title: 'C, short of things', tone: 0xf0c060, lines: [
    'The same bar with the counts set for the picture (played-halls is well stocked):',
    'food for 3 days (red), drink for 8 (yellow), 6 logs (yellow), no cloth (red).',
  ] },
];

const COLUMNS = [
  { key: 'ascii', title: 'ASCII, 80 x 50 cells' },
  { key: 'gfx1', title: 'Graphics, Interface size 1 (80 columns)' },
  { key: 'gfx15', title: 'Graphics, Interface size 1.5 (53 columns)' },
];

/** The top of each screen the sheet shows, px. */
const CROP_H = 336;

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
  masks ??= fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), CHARS) as unknown as Uint8Array[];
  let cx = x;
  for (const ch of s) {
    const m = masks[(ch.codePointAt(0) ?? 32) - 32] ?? masks[0];
    if (m !== undefined) for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) if (m[j * 8 + i] === 1) rect(dst, cx + i * scale, y + j * scale, scale, scale, c);
    cx += 8 * scale;
  }
}

export function sheet(shots: Readonly<Record<string, ScreenShot>>): Picture {
  const PAD = 24;
  const HEAD = 96;
  const ROW_HEAD = 20 + 2 * 18 + 26;
  const COL_LABEL = 26;
  const W = 1280;
  const out = blank(PAD + 180 + COLUMNS.length * (W + PAD), HEAD + COL_LABEL + ROWS.length * (ROW_HEAD + CROP_H + PAD));
  text(out, PAD, 16, 'T-1193 mock-ups: how much food, drink, wood and other key stock is left, on the main screen', 0xf0e0a0, 3);
  text(out, PAD, 56, 'played-halls (Autumn of year 1, 15 dwarves, a Gloam raid on the map); every picture is the top of the game\'s own 1280x800 screen (the whole screens are t1193-<option>-<display>.png).', 0xb0b0b8, 2);
  COLUMNS.forEach((c, i) => text(out, PAD + 180 + i * (W + PAD), HEAD + 4, c.title, 0xe0e0e8, 2));
  ROWS.forEach((r, k) => {
    const y = HEAD + COL_LABEL + k * (ROW_HEAD + CROP_H + PAD);
    rect(out, PAD - 8, y - 6, out.width - 2 * PAD + 16, ROW_HEAD + CROP_H + 12, k % 2 === 0 ? 0x22222a : 0x1e1e26);
    text(out, PAD, y + 4, r.title, r.tone, 3);
    r.lines.forEach((line, n) => text(out, PAD + 180, y + 34 + n * 18, line, 0xd0d0d8, 2));
    COLUMNS.forEach((c, i) => {
      const x = PAD + 180 + i * (W + PAD);
      const shot = shots[`${r.option}-${c.key}`];
      if (shot !== undefined) blit(out, cropPicture(shot.picture, 0, 0, W, CROP_H), x, y + ROW_HEAD);
      frame(out, x, y + ROW_HEAD, W, CROP_H, r.option === 'now' ? 0x60606a : 0xc8a050, 2);
    });
  });
  return out;
}
