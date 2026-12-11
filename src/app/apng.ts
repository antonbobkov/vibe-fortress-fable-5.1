/**
 * Animated PNGs of pictures (`tooling.md` § Clips): the clip recorder's file format.
 *
 * An APNG is a PNG whose first frame is its `IDAT` and whose later frames follow in `fdAT` chunks,
 * each behind an `fcTL` that places it and gives its delay. Kept small:
 *
 * - every frame after the first stores only the rectangle of pixels that changed from the frame
 *   before, at its `fcTL` offsets, with dispose op none, so the canvas keeps the rest; a frame
 *   with nothing changed is not stored, the frame before it shown longer. A frame is blended as
 *   source, except when the palette has a spare entry: then that entry is clear, the pixels of the
 *   rectangle that did not change are written clear and the frame is blended over, so only what
 *   moved costs bytes;
 * - indexed colour (`PLTE`) when the whole clip has at most 256 colours, else 8-bit RGB; a clip
 *   with more may first be brought down to 256 by {@link quantize} (median cut over the clip's
 *   colours, each colour to its nearest), which the recorder does by default;
 * - each frame's rows filtered (the smaller of no filter and the per-row filter of least sum) and
 *   deflated as the caller's deflate does it (Node's `zlib.deflateSync` at level 9).
 *
 * Nothing here touches the file system.
 */

import { chunk, type Deflate, type Picture } from './screenshot';

/** How an APNG plays. */
export interface ApngOptions {
  /** Frames a second. */
  readonly fps: number;
  /** Times it plays; 0 loops forever (the default). */
  readonly plays?: number;
  /**
   * With a palette of 255 colours or fewer, a later frame's unchanged pixels are written as a clear
   * palette entry and the frame blended over (default true); false blends every frame as source.
   */
  readonly clearUnchanged?: boolean;
}

/** What an encoding came to: the file, and the frames and colours it holds. */
export interface ApngResult {
  readonly bytes: Uint8Array;
  /** Frames stored (frames identical to the one before are folded into its delay). */
  readonly frames: number;
  /** Distinct colours over the clip, or 257 when past the palette's 256. */
  readonly colors: number;
  readonly indexed: boolean;
}

const SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function rgbAt(rgb: Uint8Array, p: number): number {
  return ((rgb[p * 3] as number) << 16) | ((rgb[p * 3 + 1] as number) << 8) | (rgb[p * 3 + 2] as number);
}

/** A box of the median cut: colours with their pixel counts. */
interface Box {
  readonly colors: { c: number; n: number }[];
}

function channel(c: number, k: number): number {
  return (c >> (16 - 8 * k)) & 0xff;
}

function boxRange(b: Box): { axis: number; range: number } {
  let axis = 0;
  let range = -1;
  for (let k = 0; k < 3; k += 1) {
    let lo = 255;
    let hi = 0;
    for (const { c } of b.colors) {
      const v = channel(c, k);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (hi - lo > range) {
      range = hi - lo;
      axis = k;
    }
  }
  return { axis, range };
}

/**
 * Frames brought down to at most `max` colours over the whole clip: a median cut of the clip's
 * colours weighted by their pixels (the box split next is the one of the largest channel range
 * times the square root of its pixels, so a rare but distinct colour, a spell's or a raider's
 * ring, keeps a box of its own), each box's colour its pixel-weighted mean, and every colour drawn
 * as the nearest of them. Frames with `max` colours or fewer come back as they are.
 */
export function quantize(frames: readonly Picture[], max = 256): Picture[] {
  const counts = new Map<number, number>();
  for (const f of frames) {
    for (let p = 0; p < f.width * f.height; p += 1) {
      const c = rgbAt(f.rgb, p);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
  }
  if (counts.size <= max) return [...frames];
  const boxes: Box[] = [{ colors: [...counts].map(([c, n]) => ({ c, n })) }];
  while (boxes.length < max) {
    let best = -1;
    let bestScore = 0;
    for (const [k, b] of boxes.entries()) {
      if (b.colors.length < 2) continue;
      const pixels = b.colors.reduce((s, e) => s + e.n, 0);
      const score = boxRange(b).range * Math.sqrt(pixels);
      if (score > bestScore) {
        bestScore = score;
        best = k;
      }
    }
    if (best < 0) break;
    const box = boxes[best] as Box;
    const { axis } = boxRange(box);
    const sorted = [...box.colors].sort((a, b) => channel(a.c, axis) - channel(b.c, axis) || a.c - b.c);
    const half = sorted.reduce((s, e) => s + e.n, 0) / 2;
    let acc = 0;
    let cut = 1;
    for (let k = 0; k < sorted.length - 1; k += 1) {
      acc += (sorted[k] as { n: number }).n;
      cut = k + 1;
      if (acc >= half) break;
    }
    boxes.splice(best, 1, { colors: sorted.slice(0, cut) }, { colors: sorted.slice(cut) });
  }
  const palette = boxes.map((b) => {
    let n = 0;
    const sum = [0, 0, 0];
    for (const e of b.colors) {
      n += e.n;
      for (let k = 0; k < 3; k += 1) sum[k] = (sum[k] as number) + channel(e.c, k) * e.n;
    }
    return sum.map((v) => Math.round(v / n));
  });
  const nearest = new Map<number, number>();
  for (const c of counts.keys()) {
    let best = 0;
    let bestD = Infinity;
    for (const [k, q] of palette.entries()) {
      const d = (channel(c, 0) - (q[0] as number)) ** 2 + (channel(c, 1) - (q[1] as number)) ** 2 + (channel(c, 2) - (q[2] as number)) ** 2;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    const q = palette[best] as number[];
    nearest.set(c, ((q[0] as number) << 16) | ((q[1] as number) << 8) | (q[2] as number));
  }
  return frames.map((f) => {
    const rgb = new Uint8Array(f.rgb.length);
    for (let p = 0; p < f.width * f.height; p += 1) {
      const q = nearest.get(rgbAt(f.rgb, p)) as number;
      rgb[p * 3] = (q >> 16) & 0xff;
      rgb[p * 3 + 1] = (q >> 8) & 0xff;
      rgb[p * 3 + 2] = q & 0xff;
    }
    return { width: f.width, height: f.height, rgb };
  });
}

/** The rectangle of pixels where two pictures of one size differ, or null when they do not. */
export function changedRect(a: Picture, b: Picture): { x: number; y: number; w: number; h: number } | null {
  const { width, height } = a;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 3;
      if (a.rgb[p] === b.rgb[p] && a.rgb[p + 1] === b.rgb[p + 1] && a.rgb[p + 2] === b.rgb[p + 2]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Rows of `bpp`-byte pixels, `stride` bytes each, filtered: filter 0 on every row, or each row's filter of least absolute sum. */
export function filterRows(rows: Uint8Array, height: number, stride: number, bpp: number, adaptive: boolean): Uint8Array {
  const out = new Uint8Array(height * (stride + 1));
  const trial = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const line = rows.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? rows.subarray((y - 1) * stride, y * stride) : null;
    const at = y * (stride + 1);
    if (!adaptive) {
      out.set(line, at + 1);
      continue;
    }
    let bestSum = Infinity;
    for (let f = 0; f < 5; f += 1) {
      let sum = 0;
      for (let i = 0; i < stride; i += 1) {
        const x = line[i] as number;
        const a = i >= bpp ? (line[i - bpp] as number) : 0;
        const b = prev === null ? 0 : (prev[i] as number);
        const c = prev === null || i < bpp ? 0 : (prev[i - bpp] as number);
        const v = (f === 0 ? x : f === 1 ? x - a : f === 2 ? x - b : f === 3 ? x - ((a + b) >> 1) : x - paeth(a, b, c)) & 0xff;
        trial[i] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) {
        bestSum = sum;
        out[at] = f;
        out.set(trial, at + 1);
      }
    }
  }
  return out;
}

/**
 * A rectangle of a picture as raw rows: palette indices, or RGB. With `prev` and a `clear` index,
 * a pixel the same as `prev`'s is written as the clear index (the frame is blended over).
 */
function rawRows(picture: Picture, rect: { x: number; y: number; w: number; h: number }, index: Map<number, number> | null, prev: Picture | null = null, clear = -1): Uint8Array {
  const bpp = index === null ? 3 : 1;
  const out = new Uint8Array(rect.w * rect.h * bpp);
  for (let row = 0; row < rect.h; row += 1) {
    for (let col = 0; col < rect.w; col += 1) {
      const p = (rect.y + row) * picture.width + rect.x + col;
      const q = row * rect.w + col;
      if (index === null) out.set(picture.rgb.subarray(p * 3, p * 3 + 3), q * 3);
      else if (prev !== null && clear >= 0 && rgbAt(prev.rgb, p) === rgbAt(picture.rgb, p)) out[q] = clear;
      else out[q] = index.get(rgbAt(picture.rgb, p)) as number;
    }
  }
  return out;
}

/** The smaller of the two filterings, deflated. */
function compressed(rows: Uint8Array, w: number, h: number, bpp: number, deflate: Deflate): Uint8Array {
  const plain = deflate(filterRows(rows, h, w * bpp, bpp, false));
  const filtered = deflate(filterRows(rows, h, w * bpp, bpp, true));
  return filtered.length < plain.length ? filtered : plain;
}

function u32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
}

/** The frame control: sequence, size, offsets, delay (`num / den` s), dispose none, blend source or over. */
function fcTL(seq: number, rect: { x: number; y: number; w: number; h: number }, delayNum: number, delayDen: number, over: boolean): Uint8Array {
  const d = new Uint8Array(26);
  const v = new DataView(d.buffer);
  v.setUint32(0, seq);
  v.setUint32(4, rect.w);
  v.setUint32(8, rect.h);
  v.setUint32(12, rect.x);
  v.setUint32(16, rect.y);
  v.setUint16(20, delayNum);
  v.setUint16(22, delayDen);
  d[24] = 0; // APNG_DISPOSE_OP_NONE
  d[25] = over ? 1 : 0; // APNG_BLEND_OP_OVER or APNG_BLEND_OP_SOURCE
  return chunk('fcTL', d);
}

/**
 * An APNG of frames of one size, played at `fps`. A frame identical to the one before it is folded
 * into that frame's delay; each later frame stores only its changed rectangle.
 */
export function encodeApng(frames: readonly Picture[], options: ApngOptions, deflate: Deflate): ApngResult {
  const first = frames[0];
  if (first === undefined) throw new Error('encodeApng: no frames');
  const { width, height } = first;
  for (const f of frames) if (f.width !== width || f.height !== height) throw new Error('encodeApng: frames of different sizes');

  // The palette over the whole clip, if it fits.
  const colors = new Map<number, number>();
  for (const f of frames) {
    for (let p = 0; p < width * height && colors.size <= 256; p += 1) {
      const c = rgbAt(f.rgb, p);
      if (!colors.has(c)) colors.set(c, colors.size);
    }
    if (colors.size > 256) break;
  }
  const indexed = colors.size <= 256;
  const index = indexed ? colors : null;
  // A palette with room for one more keeps its last entry clear: a later frame writes its unchanged
  // pixels so and is blended over the canvas, which deflates to next to nothing.
  const clear = indexed && colors.size < 256 && options.clearUnchanged !== false ? colors.size : -1;
  const bpp = indexed ? 1 : 3;

  // The frames stored: the first whole, each later one as its changed rectangle, with its length in frames.
  const stored: { rect: { x: number; y: number; w: number; h: number }; picture: Picture; prev: Picture | null; length: number }[] = [
    { rect: { x: 0, y: 0, w: width, h: height }, picture: first, prev: null, length: 1 },
  ];
  for (let k = 1; k < frames.length; k += 1) {
    const prev = frames[k - 1] as Picture;
    const rect = changedRect(prev, frames[k] as Picture);
    if (rect === null) (stored.at(-1) as { length: number }).length += 1;
    else stored.push({ rect, picture: frames[k] as Picture, prev, length: 1 });
  }

  // A frame's delay as a fraction: `length / fps` seconds, in thousandths when fps is not whole.
  const wholeFps = Number.isInteger(options.fps) && options.fps <= 0xffff;
  const delay = (length: number): [number, number] => (wholeFps ? [length, options.fps] : [Math.round((length * 1000) / options.fps), 1000]);

  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = indexed ? 3 : 2;
  const parts: Uint8Array[] = [SIGNATURE, chunk('IHDR', ihdr)];
  const actl = new Uint8Array(8);
  new DataView(actl.buffer).setUint32(0, stored.length);
  new DataView(actl.buffer).setUint32(4, options.plays ?? 0);
  parts.push(chunk('acTL', actl));
  if (indexed) {
    const plte = new Uint8Array((colors.size + (clear >= 0 ? 1 : 0)) * 3);
    for (const [c, k] of colors) {
      plte[k * 3] = (c >> 16) & 0xff;
      plte[k * 3 + 1] = (c >> 8) & 0xff;
      plte[k * 3 + 2] = c & 0xff;
    }
    parts.push(chunk('PLTE', plte));
    if (clear >= 0) {
      const trns = new Uint8Array(clear + 1).fill(255);
      trns[clear] = 0;
      parts.push(chunk('tRNS', trns));
    }
  }
  let seq = 0;
  for (const [k, s] of stored.entries()) {
    const [num, den] = delay(s.length);
    const over = clear >= 0 && s.prev !== null;
    parts.push(fcTL(seq, s.rect, num, den, over));
    seq += 1;
    const data = compressed(rawRows(s.picture, s.rect, index, over ? s.prev : null, clear), s.rect.w, s.rect.h, bpp, deflate);
    if (k === 0) parts.push(chunk('IDAT', data));
    else {
      const fd = new Uint8Array(4 + data.length);
      fd.set(u32(seq), 0);
      fd.set(data, 4);
      parts.push(chunk('fdAT', fd));
      seq += 1;
    }
  }
  parts.push(chunk('IEND', new Uint8Array(0)));
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  return { bytes, frames: stored.length, colors: indexed ? colors.size : 257, indexed };
}
