/**
 * The map-widget mock-ups' comparison sheet (T-1162): the fortress screen of `reference-fortress`
 * with the Build panel open and a carpenter's workshop armed, on a 1920 x 1080 and a 1280 x 800
 * window, as it is now and in three options for the camera bar, the level gauge and the minimap.
 * Every picture is the game's own: "Now" and B are whole screens the game drew (B by the server
 * `run.mjs` starts with the boxes docked under the panel); A and C are the game's screen with the
 * boxes off, with the game's own boxes cut from "Now" laid over it.
 */

import { readFileSync } from 'node:fs';
import { cropPicture, type Picture } from '@app/screenshot';
import type { Rect } from '@render/cellbuffer';
import { fontGlyphMasks } from '@render/font-masks';
import { screen, type ScreenShot } from './screens';

export { screen } from './screens';

export const WINDOWS: readonly (readonly [number, number])[] = [[1920, 1080], [1280, 800]];

/** Down to the surface (z 27), Build, Workshops, Carpenter's workshop, armed. */
export const KEYS: readonly string[] = ['<', '<', '<', '<', '<', 'b', 'w', 'ArrowDown', 'ArrowDown', 'Enter'];

export interface Shot {
  readonly picture: Picture;
  /** What the label under the option says about this window. */
  readonly note: string;
}

export interface OptionShots {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly shots: readonly Shot[];
}

// ---------- pictures ----------

function blank(w: number, h: number, c = 0x1a1a20): Picture {
  const rgb = new Uint8Array(w * h * 3);
  for (let k = 0; k < w * h; k += 1) { rgb[k * 3] = (c >> 16) & 255; rgb[k * 3 + 1] = (c >> 8) & 255; rgb[k * 3 + 2] = c & 255; }
  return { width: w, height: h, rgb };
}
function copy(p: Picture): Picture {
  return { width: p.width, height: p.height, rgb: p.rgb.slice() };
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
/** `src` laid over `dst` at (x, y), `alpha` of it showing. */
function blend(dst: Picture, src: Picture, x: number, y: number, alpha: number): void {
  for (let row = 0; row < src.height; row += 1) for (let col = 0; col < src.width; col += 1) {
    const dx = x + col; const dy = y + row;
    if (dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height) continue;
    const at = (dy * dst.width + dx) * 3; const from = (row * src.width + col) * 3;
    for (let i = 0; i < 3; i += 1) dst.rgb[at + i] = Math.round(dst.rgb[at + i]! * (1 - alpha) + src.rgb[from + i]! * alpha);
  }
}
function rect(dst: Picture, x: number, y: number, w: number, h: number, c: number): void {
  for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) {
    if (xx < 0 || yy < 0 || xx >= dst.width || yy >= dst.height) continue;
    const at = (yy * dst.width + xx) * 3;
    dst.rgb[at] = (c >> 16) & 255; dst.rgb[at + 1] = (c >> 8) & 255; dst.rgb[at + 2] = c & 255;
  }
}
function frame(dst: Picture, x: number, y: number, w: number, h: number, c: number): void {
  rect(dst, x - 1, y - 1, w + 2, 1, c); rect(dst, x - 1, y + h, w + 2, 1, c);
  rect(dst, x - 1, y - 1, 1, h + 2, c); rect(dst, x + w, y - 1, 1, h + 2, c);
}
/** A picture shrunk to `w x h` by averaging. */
function shrink(src: Picture, w: number, h: number): Picture {
  const out = blank(w, h, 0);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const x0 = Math.floor((x * src.width) / w); const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * src.width) / w));
    const y0 = Math.floor((y * src.height) / h); const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * src.height) / h));
    const sum = [0, 0, 0]; let n = 0;
    for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) {
      for (let i = 0; i < 3; i += 1) sum[i]! += src.rgb[(yy * src.width + xx) * 3 + i]!;
      n += 1;
    }
    for (let i = 0; i < 3; i += 1) out.rgb[(y * w + x) * 3 + i] = Math.round(sum[i]! / n);
  }
  return out;
}
/** A cell rect's pixels. */
function cells(p: Picture, r: Rect, cellPx: number): Picture {
  return cropPicture(p, r.col * cellPx, r.row * cellPx, r.cols * cellPx, r.rows * cellPx);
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

// ---------- the options ----------

function boxesOf(s: ScreenShot): Rect[] {
  const l = s.layout;
  return l === null ? [] : [l.box, l.gauge, ...(l.camera === null ? [] : [l.camera.box])];
}
function coverOf(rects: readonly Rect[], map: Rect): number {
  return rects.reduce((n, r) => n + r.cols * r.rows, 0) / (map.cols * map.rows);
}
function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

/** The fold-out button: the zoom-in button's plate, its icon wiped, with the minimap shrunk onto it. */
function mapButton(s: ScreenShot): Picture {
  const l = s.layout;
  if (l === null || l.camera === null) throw new Error('mock-up: the game drew no boxes');
  const k = s.cellPx;
  const b = cells(s.picture, l.camera.zoomIn, k);
  const mid = (Math.floor(k / 2) * b.width + 4) * 3;
  const fill = (b.rgb[mid]! << 16) | (b.rgb[mid + 1]! << 8) | b.rgb[mid + 2]!;
  rect(b, k + 1, 3, k - 2, k - 6, fill);
  const h = k - 6;
  const thumb = shrink(cells(s.picture, l.picture, k), h, h);
  const x = Math.floor((b.width - h) / 2);
  frame(b, x, 3, h, h, 0xc8a050);
  blit(b, thumb, x, 3);
  return b;
}

/**
 * A: while a tool is armed, the gauge and the minimap fold away; the camera bar drops into the map
 * view's corner with a fifth button in its middle that folds them out again.
 */
function folded(now: ScreenShot, bare: ScreenShot): Shot {
  const l = now.layout;
  if (l === null || l.camera === null) throw new Error('mock-up: the game drew no boxes');
  const p = copy(bare.picture);
  const k = now.cellPx;
  const m = now.map;
  const bar = l.camera.box;
  const col = m.col + m.cols - 1 - bar.cols;
  const row = m.row + m.rows - 1 - bar.rows;
  blit(p, cells(now.picture, bar, k), col * k, row * k);
  const gapFrom = l.camera.turnRight.col + l.camera.turnRight.cols;
  const at = gapFrom + Math.floor((l.camera.zoomOut.col - gapFrom - l.camera.zoomIn.cols) / 2) - bar.col;
  blit(p, mapButton(now), (col + at) * k, (row + 1) * k);
  const cover = coverOf([{ col, row, cols: bar.cols, rows: bar.rows }], m);
  return { picture: p, note: `the bar covers ${pct(cover)} of the map view, at its corner` };
}

/** B: the game's screen drawn with the boxes docked under the panel. */
function docked(s: ScreenShot): Shot {
  const l = s.layout;
  if (l === null) throw new Error('mock-up: the game drew no boxes');
  const top = (l.camera === null ? l.box.row : l.camera.box.row) - 1;
  const rows = s.map.row + s.map.rows - top;
  return { picture: s.picture, note: `the map view is clear; the panel is ${rows * s.cellPx} px (${rows} rows) shorter` };
}

/** C: the boxes at a third of their strength over the game's screen with the boxes off. */
function seeThrough(now: ScreenShot, under: ScreenShot): Shot {
  const p = copy(under.picture);
  const k = now.cellPx;
  for (const r of boxesOf(now)) blend(p, cells(now.picture, r, k), r.col * k, r.row * k, 0.35);
  return { picture: p, note: `the boxes still cover ${pct(coverOf(boxesOf(now), now.map))}, but a press there places on the map` };
}

/** The options' pictures for both windows. `b` holds B's screens, drawn by `run.mjs`'s docking server. */
export async function options(b: readonly ScreenShot[]): Promise<OptionShots[]> {
  const now: Shot[] = [];
  const a: Shot[] = [];
  const c: Shot[] = [];
  for (const [width, height] of WINDOWS) {
    const withBoxes = await screen({ width, height, zoom: 1, minimap: true, keys: KEYS });
    const bare = await screen({ width, height, zoom: 1, minimap: false, keys: KEYS });
    now.push({ picture: withBoxes.picture, note: `the boxes cover ${pct(coverOf(boxesOf(withBoxes), withBoxes.map))} of the map view, in its middle-bottom` });
    a.push(folded(withBoxes, bare));
    c.push(seeThrough(withBoxes, bare));
  }
  return [
    { id: 'now', title: 'Now: the boxes follow the map view\'s edge to the middle of the screen', lines: ['Camera bar, level gauge and minimap as the game draws them today, with Build open and a carpenter\'s workshop armed (its ghost at the cursor).', 'A press on them is theirs: the minimap moves the view, the gauge steps the level, though the player meant the map.'], shots: now },
    { id: 'A', title: 'A: while a tool is armed, the gauge and minimap fold into a button on the camera bar', lines: ['Armed (a designation, a building, a zone): the camera bar drops to the map view\'s corner; the button in its middle (the minimap in small) folds them out until clicked again.', 'Nothing armed: as Now. The level stays on the status row (z 27). Laid out from the game\'s own boxes over the game\'s screen with the boxes off.'], shots: a },
    { id: 'B', title: 'B: the boxes dock at the window\'s bottom right, under the panel', lines: ['They stay where they are with no panel open; a panel ends above them (20 rows shorter) and its list scrolls sooner. The map view keeps none of them, armed or not.', 'Drawn by the game with only where the boxes and the panel go changed. The camera buttons in a column beside the gauge would give the panel 4 of those rows back.'], shots: b.map(docked) },
    { id: 'C', title: 'C: while a tool is armed, the boxes fade and a press goes through them to the map', lines: ['Armed: the boxes at a third of their strength, the map seen through them; a press there places or sets a corner, as on open map. Unarmed: as Now.', 'The work file\'s C (a press on them does nothing and says why) would leave the first corner unplaceable there. Laid out from the game\'s own boxes over its screen.'], shots: c },
  ];
}

/** The sheet: a row an option, the two windows side by side, each labelled. */
export function sheet(rows: readonly OptionShots[]): Picture {
  const PAD = 16;
  const LABEL = 16;
  const HEAD = 64;
  const ROW_HEAD = 28 + 14 * 2 + 8;
  const W = PAD + WINDOWS.reduce((n, [w]) => n + w + PAD, 0);
  const rowH = ROW_HEAD + LABEL + Math.max(...WINDOWS.map(([, h]) => h)) + PAD;
  const out = blank(W, HEAD + rows.length * rowH);
  text(out, PAD, 14, 'T-1162 mock-ups: the camera bar, level gauge and minimap with a tool panel open (graphics mode, Interface size 1)', 0xf0e0a0, 2);
  text(out, PAD, 40, 'reference-fortress at the surface, Build open, a carpenter\'s workshop armed. Each picture is a 1920x1080 or 1280x800 window. Clicks meant for the map land on the boxes in Now.', 0xb0b0b8);
  for (const [n, o] of rows.entries()) {
    const y0 = HEAD + n * rowH;
    rect(out, 0, y0, W, rowH, n % 2 === 0 ? 0x22222a : 0x1c1c24);
    text(out, PAD, y0 + 8, o.title, o.id === 'now' ? 0xc8e0c0 : 0xf0c060, 2);
    for (const [i, line] of o.lines.entries()) text(out, PAD, y0 + 32 + i * 14, line, 0xb0b0b8);
    let x = PAD;
    for (const [i, [w, h]] of WINDOWS.entries()) {
      const shot = o.shots[i]!;
      const y = y0 + ROW_HEAD;
      text(out, x, y, `${w}x${h}: ${shot.note}`, 0xe0e0e8);
      blit(out, shot.picture, x, y + LABEL);
      frame(out, x, y + LABEL, shot.picture.width, shot.picture.height, 0x50505a);
      x += w + PAD;
    }
  }
  return out;
}
