/**
 * The T-1200 mock-ups' contact sheet: a column an option (Now, A to D), a row a scene the game drew
 * (`run.mjs`). Mock-up code.
 */

import { readFileSync } from 'node:fs';
import type { Picture } from '@app/screenshot';
import { fontGlyphMasks } from '@render/font-masks';

export interface Column {
  readonly key: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly tone: number;
}

export interface Row {
  readonly key: string;
  readonly title: string;
}

/** A strip of cells (a pose's frames), each labelled under it. */
export interface Strip {
  readonly label: string;
  readonly cells: readonly { readonly picture: Picture; readonly label: string }[];
}

export function blank(w: number, h: number, c = 0x1a1a20): Picture {
  const rgb = new Uint8Array(w * h * 3);
  for (let k = 0; k < w * h; k += 1) {
    rgb[k * 3] = (c >> 16) & 255;
    rgb[k * 3 + 1] = (c >> 8) & 255;
    rgb[k * 3 + 2] = c & 255;
  }
  return { width: w, height: h, rgb };
}

export function blit(dst: Picture, src: Picture, x: number, y: number): void {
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

/** A part of a picture. */
export function crop(src: Picture, x: number, y: number, w: number, h: number): Picture {
  const out = blank(w, h, 0);
  blit(out, src, -x, -y);
  return out;
}

function rect(dst: Picture, x: number, y: number, w: number, h: number, c: number): void {
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) {
      if (xx < 0 || yy < 0 || xx >= dst.width || yy >= dst.height) continue;
      const at = (yy * dst.width + xx) * 3;
      dst.rgb[at] = (c >> 16) & 255;
      dst.rgb[at + 1] = (c >> 8) & 255;
      dst.rgb[at + 2] = c & 255;
    }
  }
}

function frame(dst: Picture, x: number, y: number, w: number, h: number, c: number, t = 1): void {
  rect(dst, x - t, y - t, w + 2 * t, t, c);
  rect(dst, x - t, y + h, w + 2 * t, t, c);
  rect(dst, x - t, y - t, t, h + 2 * t, c);
  rect(dst, x + w, y - t, t, h + 2 * t, c);
}

const CHARS = Array.from({ length: 95 }, (_, k) => String.fromCharCode(32 + k));
let masks: Uint8Array[] | null = null;

export function text(dst: Picture, x: number, y: number, s: string, c: number, scale = 1): void {
  masks ??= fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), CHARS);
  let cx = x;
  for (const ch of s) {
    const m = masks[(ch.codePointAt(0) ?? 32) - 32] ?? masks[0];
    if (m !== undefined) for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) if (m[j * 8 + i] === 1) rect(dst, cx + i * scale, y + j * scale, scale, scale, c);
    cx += 8 * scale;
  }
}

/**
 * The sheet: a header, a column an option with its title and notes, a row a scene (`shots` by
 * `<column>-<row>`, all the same size), then the strips across the sheet.
 */
export function sheet(title: string, sub: readonly string[], columns: readonly Column[], rows: readonly Row[], shots: Readonly<Record<string, Picture>>, strips: readonly Strip[], cellW: number, cellH: number): Picture {
  const PAD = 24;
  const first = Object.values(shots)[0];
  const W = first?.width ?? 640;
  const H = first?.height ?? 400;
  const HEAD = 28 + 20 * sub.length + 16;
  const COL_HEAD = 24 + 18 * Math.max(...columns.map((c) => c.lines.length)) + 10;
  const ROW_LABEL = 24;
  const STRIP_H = 20 + cellH + 16;
  const out = blank(PAD + columns.length * (W + PAD), HEAD + COL_HEAD + rows.length * (ROW_LABEL + H + PAD) + strips.length * STRIP_H + PAD);
  text(out, PAD, 12, title, 0xf0e0a0, 2);
  sub.forEach((line, n) => text(out, PAD, 40 + n * 20, line, 0xb0b0b8, 2));
  columns.forEach((c, i) => {
    const x = PAD + i * (W + PAD);
    rect(out, x - 8, HEAD, W + 16, COL_HEAD + rows.length * (ROW_LABEL + H + PAD) - 8, i % 2 === 0 ? 0x22222a : 0x1e1e26);
    text(out, x, HEAD + 6, c.title, c.tone, 2);
    c.lines.forEach((line, n) => text(out, x, HEAD + 28 + n * 18, line, 0xd0d0d8, 2));
    rows.forEach((r, k) => {
      const y = HEAD + COL_HEAD + k * (ROW_LABEL + H + PAD);
      text(out, x, y + 4, r.title, 0xe0e0e8, 2);
      const shot = shots[`${c.key}-${r.key}`];
      if (shot !== undefined) blit(out, shot, x, y + ROW_LABEL);
      else text(out, x + 16, y + ROW_LABEL + H / 2, '(as Now)', 0x808088, 2);
      frame(out, x, y + ROW_LABEL, W, H, c.key === 'now' ? 0x60606a : 0xc8a050, 2);
    });
  });
  strips.forEach((st, k) => {
    const y = HEAD + COL_HEAD + rows.length * (ROW_LABEL + H + PAD) + k * STRIP_H;
    text(out, PAD, y, st.label, 0xe0e0e8, 2);
    st.cells.forEach((cell, n) => {
      const cx = PAD + n * (cellW + 4);
      blit(out, cell.picture, cx, y + 20);
      text(out, cx + 4, y + 20 + cellH + 2, cell.label, 0xf0f0f0, 1);
    });
  });
  return out;
}

/** A picture scaled up `k` times, each pixel a block. */
export function scaleUp(src: Picture, k: number): Picture {
  const out = blank(src.width * k, src.height * k, 0);
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      const from = (Math.floor(y / k) * src.width + Math.floor(x / k)) * 3;
      out.rgb.set(src.rgb.subarray(from, from + 3), (y * out.width + x) * 3);
    }
  }
  return out;
}

/** Strips alone, one under another (to look at them without the sheet). */
export function stripSheet(strips: readonly Strip[], cellW: number, cellH: number): Picture {
  const n = Math.max(1, ...strips.map((s) => s.cells.length));
  const STRIP_H = 20 + cellH + 16;
  const out = blank(16 + n * (cellW + 4), 8 + strips.length * STRIP_H);
  strips.forEach((st, k) => {
    const y = 8 + k * STRIP_H;
    text(out, 8, y, st.label, 0xe0e0e8, 2);
    st.cells.forEach((cell, m) => {
      const cx = 8 + m * (cellW + 4);
      blit(out, cell.picture, cx, y + 20);
      text(out, cx + 4, y + 20 + cellH + 2, cell.label, 0xf0f0f0, 1);
    });
  });
  return out;
}
