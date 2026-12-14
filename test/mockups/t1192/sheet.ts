/**
 * The T-1192 contact sheet: a column an option (Now, A, B, C), a row a display (ASCII at 80 columns,
 * graphics at Interface size 1, graphics at 1.5 on the large-text grid). Each picture is the right
 * part of the game's own 1280 x 800 screen, the farm plot's panel with this season's crop list open,
 * at its own pixels; the whole screens are the PNGs beside the sheet. Mock-up code.
 */

import { readFileSync } from 'node:fs';
import { cropPicture, type Picture } from '@app/screenshot';
import { fontGlyphMasks } from '@render/font-masks';
import type { ScreenShot } from './screens';

interface Column {
  readonly option: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly tone: number;
}

const COLUMNS: readonly Column[] = [
  { option: 'now', title: 'Now', tone: 0xc8e0c0, lines: [
    'Every crop the plot\'s light allows, A to Z;',
    'nothing says which will not grow.',
  ] },
  { option: 'A', title: 'A: dim, with the reason', tone: 0xf0c060, lines: [
    'Every crop in its place; one that cannot',
    'grow is dim, a short reason after it.',
  ] },
  { option: 'B', title: 'B: growable first', tone: 0xf0c060, lines: [
    'The crops that can grow, a rule, then',
    'the rest, dim, each with a short reason.',
  ] },
  { option: 'C', title: 'C: a mark, the reason below', tone: 0xf0c060, lines: [
    'A red x after a crop that cannot grow;',
    'the lit one\'s whole reason on row 3.',
  ] },
];

const ROWS = [
  { key: 'ascii', title: 'ASCII, 80 x 50' },
  { key: 'gfx1', title: 'Graphics, size 1' },
  { key: 'gfx15', title: 'Graphics, size 1.5' },
];

/** The right part of each screen the sheet shows, px. */
const CROP_X = 1280 - 720;
const CROP_W = 720;
const CROP_H = 600;
/** Under each picture: status row 3, the hover line, from the screen's left edge. */
const HOVER_H = 24;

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
  const COL_HEAD = 30 + 2 * 18 + 16;
  const ROW_LABEL = 28;
  const plot = Object.values(shots)[0]?.plot ?? '';
  const out = blank(PAD + COLUMNS.length * (CROP_W + PAD), HEAD + COL_HEAD + ROWS.length * (ROW_LABEL + CROP_H + 30 + HOVER_H + PAD));
  const seasonName = ['spring', 'summer', 'autumn', 'winter'][Object.values(shots)[0]?.season ?? 0];
  text(out, PAD, 16, 'T-1192 mock-ups: the farm plot panel marks crops that cannot grow there', 0xf0e0a0, 3);
  text(out, PAD, 56, `played-halls, Autumn of year 1, ${plot}; the ${seasonName} row's list open, the first crop that cannot grow highlighted.`, 0xb0b0b8, 2);
  COLUMNS.forEach((c, i) => {
    const x = PAD + i * (CROP_W + PAD);
    rect(out, x - 8, HEAD, CROP_W + 16, out.height - HEAD - 8, i % 2 === 0 ? 0x22222a : 0x1e1e26);
    text(out, x, HEAD + 8, c.title, c.tone, 3);
    c.lines.forEach((line, n) => text(out, x, HEAD + 40 + n * 18, line, 0xd0d0d8, 2));
    ROWS.forEach((r, k) => {
      const y = HEAD + COL_HEAD + k * (ROW_LABEL + CROP_H + 30 + HOVER_H + PAD);
      text(out, x, y + 4, r.title, 0xe0e0e8, 2);
      const shot = shots[`${c.option}-${r.key}`];
      if (shot !== undefined) blit(out, cropPicture(shot.picture, CROP_X, 0, CROP_W, CROP_H), x, y + ROW_LABEL);
      frame(out, x, y + ROW_LABEL, CROP_W, CROP_H, c.option === 'now' ? 0x60606a : 0xc8a050, 2);
      // The hover line (status row 3), the screen's last row, from its left edge.
      text(out, x, y + ROW_LABEL + CROP_H + 8, 'status row 3 (hover line), left part:', 0x9090a0, 2);
      if (shot !== undefined) blit(out, cropPicture(shot.picture, 0, shot.picture.height - shot.cellPx, CROP_W, shot.cellPx), x, y + ROW_LABEL + CROP_H + 26);
      frame(out, x, y + ROW_LABEL + CROP_H + 26, CROP_W, HOVER_H, 0x60606a, 1);
    });
  });
  return out;
}
