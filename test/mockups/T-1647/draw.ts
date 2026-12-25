/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1647, mock-up code, NOT FOR MASTER: pixels, words with a rim, and rows of a panel. */
import type { Raster } from '@render/sprites/raster';
import { button, label, separator, wrapHang } from '@ui/widgets';

export const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** What a mock screen draws on: the game's canvas, its letters, its pictures. */
export class Brush {
  constructor(readonly ctx: any, readonly game: any) {}
  raster(r: Raster, x: number, y: number, f = 1, shade = 1): void {
    const w = r.width * f, h = r.height * f; const c = this.game.createCanvas(w, h); const k = c.getContext('2d'); const im = k.createImageData(w, h);
    for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) {
      const q = r.get(Math.floor(xx / f), Math.floor(yy / f)); const o = (yy * w + xx) * 4;
      im.data[o] = ((q.c >> 16) & 255) * shade; im.data[o + 1] = ((q.c >> 8) & 255) * shade; im.data[o + 2] = (q.c & 255) * shade; im.data[o + 3] = Math.round(q.a <= 1 ? q.a * 255 : q.a);
    }
    k.putImageData(im, 0, 0); this.ctx.drawImage(c, 0, 0, w, h, x, y, w, h);
  }
  box(x: number, y: number, w: number, h: number, c: number, alpha = 1): void { this.ctx.globalAlpha = alpha; this.ctx.fillStyle = css(c); this.ctx.fillRect(x, y, w, h); this.ctx.globalAlpha = 1; }
  frame(x: number, y: number, w: number, h: number, t: number, c: number): void { this.box(x, y, w, t, c); this.box(x, y + h - t, w, t, c); this.box(x, y, t, h, c); this.box(x + w - t, y, t, h, c); }
  /** Words in the game's letters, at the interface's size, with a rim. */
  text(s: string, x: number, y: number, c: number, rim: number | null = 0x000000): void {
    const a = this.game.atlas.lettering(); const cell = a.cellPx; const g = this.game.glyphs;
    const go = (col: number, dx: number, dy: number): void => { const sheet = a.sheet(col); Array.from(s).forEach((ch, k) => { if (ch !== ' ') this.ctx.drawImage(sheet, a.sourceX(g.index(ch)), 0, cell, cell, x + k * cell + dx, y + dy, cell, cell); }); };
    if (rim !== null) for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1], [-2, -1], [2, -1], [-2, 1], [2, 1]] as const) go(rim, dx, dy);
    go(c, 0, 0);
  }
  width(s: string): number { return Array.from(s).length * this.game.atlas.cellPx; }
}

export type Tone = 'text' | 'dim' | 'key' | 'value' | 'good' | 'bad' | 'alert' | 'gold';
export const tone = (s: any, t: Tone): number => (t === 'gold' ? s.color('artifact_gold') : s.theme[t]);
/** Rows of words, wrapped; `>` splits what stands at the right end. Returns the row after. */
export function say(s: any, col: number, row: number, cols: number, text: string, t: Tone = 'text', o: { indent?: number; hang?: number; right?: string; rightTone?: Tone } = {}): number {
  const ind = o.indent ?? 0; const right = o.right ?? ''; const wide = cols - ind;
  const lines = wrapHang(text, right === '' ? wide : wide - right.length - 1, o.hang ?? 0);
  lines.forEach((l, k) => label(s, col + ind, row + k, l, { fg: tone(s, t), keys: false }));
  if (right !== '') label(s, col + cols - right.length, row, right, { fg: tone(s, o.rightTone ?? 'dim'), keys: false });
  return row + lines.length;
}
export function rule(s: any, col: number, row: number, cols: number, title?: string): number { separator(s, col, row, cols, title); return row + 1; }
export function keys(s: any, col: number, row: number, list: readonly (readonly [string, string])[], gap = 2): number { let c = col; for (const [k, w] of list) c += button(s, c, row, k, w, () => {}) + gap; return c; }
export function icon(s: any, sprite: string, col: number, row: number, cols = 1, rows = 1, faded = false): void { if (s.mode === 'graphics') s.mark({ kind: 'icon', rect: { col, row, cols, rows }, sprite, ...(faded ? { faded: true } : {}) }); }
/** A picture in graphics, a coloured glyph in glyph mode, one cell. */
export function sign(s: any, sprite: string, glyph: string, colour: string, col: number, row: number): void { s.put(col, row, s.glyphs.index(glyph), s.color(colour), s.theme.black); if (s.mode === 'graphics') icon(s, sprite, col, row); }
export function pick(s: any, col: number, row: number, cols: number, rows = 1): void { if (s.mode === 'graphics') s.mark({ kind: 'row', rect: { col, row, cols, rows }, selected: true, marked: false }); else s.invert({ col, row, cols, rows }); }
