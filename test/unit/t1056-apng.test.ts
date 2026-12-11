/**
 * T-1056: the clip recorder's APNG encoder (`src/app/apng.ts`, `tooling.md` § Clips). A small
 * three-frame clip is encoded and decoded again here, chunk by chunk: the chunk order and CRCs, the
 * sequence numbers, each later frame's changed rectangle, its blend op, and the pictures a player
 * composes from them, which must be the frames given.
 */

import { deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { changedRect, encodeApng, filterRows, quantize } from '@app/apng';
import { crc32, type Picture } from '@app/screenshot';

interface Chunk {
  readonly type: string;
  readonly data: Uint8Array;
  readonly crcOk: boolean;
}

function chunks(bytes: Uint8Array): Chunk[] {
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Chunk[] = [];
  let p = 8;
  while (p < bytes.length) {
    const len = view.getUint32(p);
    const type = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    const data = bytes.subarray(p + 8, p + 8 + len);
    out.push({ type, data, crcOk: view.getUint32(p + 8 + len) === crc32(bytes.subarray(p + 4, p + 8 + len)) });
    p += 12 + len;
  }
  expect(p).toBe(bytes.length);
  return out;
}

function unfilter(raw: Uint8Array, w: number, h: number, bpp: number): Uint8Array {
  const stride = w * bpp;
  const out = new Uint8Array(w * h * bpp);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)] as number;
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? (out[y * stride + i - bpp] as number) : 0;
      const b = y > 0 ? (out[(y - 1) * stride + i] as number) : 0;
      const c = y > 0 && i >= bpp ? (out[(y - 1) * stride + i - bpp] as number) : 0;
      const p = a + b - c;
      const pr = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const x = raw[y * (stride + 1) + 1 + i] as number;
      out[y * stride + i] = (x + (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pr)) & 0xff;
    }
  }
  return out;
}

/** The frames a player shows: each frame's rectangle written onto the canvas, as source or over. */
function play(bytes: Uint8Array): { frames: Picture[]; delays: [number, number][]; rects: number[][]; blends: number[]; seqs: number[]; types: string[] } {
  const cs = chunks(bytes);
  for (const c of cs) expect(c.crcOk, `${c.type} CRC`).toBe(true);
  const ihdr = new DataView(cs[0]!.data.buffer, cs[0]!.data.byteOffset);
  const width = ihdr.getUint32(0);
  const height = ihdr.getUint32(4);
  const colorType = cs[0]!.data[9];
  const plte = cs.find((c) => c.type === 'PLTE')?.data;
  const trns = cs.find((c) => c.type === 'tRNS')?.data;
  const bpp = colorType === 3 ? 1 : 3;
  const canvas = new Uint8Array(width * height * 3);
  const frames: Picture[] = [];
  const delays: [number, number][] = [];
  const rects: number[][] = [];
  const blends: number[] = [];
  const seqs: number[] = [];
  let ctl: DataView | null = null;
  const draw = (zdata: Uint8Array): void => {
    const c = ctl as DataView;
    const [w, h, x0, y0] = [c.getUint32(4), c.getUint32(8), c.getUint32(12), c.getUint32(16)];
    const blend = c.getUint8(25);
    const px = unfilter(new Uint8Array(inflateSync(zdata)), w, h, bpp);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const q = ((y0 + y) * width + x0 + x) * 3;
        if (bpp === 3) canvas.set(px.subarray((y * w + x) * 3, (y * w + x) * 3 + 3), q);
        else {
          const k = px[y * w + x] as number;
          const alpha = trns?.[k] ?? 255;
          if (blend === 1 && alpha === 0) continue;
          expect(alpha).toBe(255);
          canvas.set(plte!.subarray(k * 3, k * 3 + 3), q);
        }
      }
    }
    frames.push({ width, height, rgb: canvas.slice() });
  };
  for (const c of cs) {
    if (c.type === 'fcTL') {
      ctl = new DataView(c.data.buffer, c.data.byteOffset, c.data.byteLength);
      seqs.push(ctl.getUint32(0));
      rects.push([ctl.getUint32(4), ctl.getUint32(8), ctl.getUint32(12), ctl.getUint32(16)]);
      delays.push([ctl.getUint16(20), ctl.getUint16(22)]);
      expect(ctl.getUint8(24), 'dispose op none').toBe(0);
      blends.push(ctl.getUint8(25));
    } else if (c.type === 'IDAT') draw(c.data);
    else if (c.type === 'fdAT') {
      seqs.push(new DataView(c.data.buffer, c.data.byteOffset).getUint32(0));
      draw(c.data.subarray(4));
    }
  }
  return { frames, delays, rects, blends, seqs, types: cs.map((c) => c.type) };
}

function picture(w: number, h: number, paint: (x: number, y: number) => [number, number, number]): Picture {
  const rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) rgb.set(paint(x, y), (y * w + x) * 3);
  return { width: w, height: h, rgb };
}

const deflate = (d: Uint8Array): Uint8Array => deflateSync(d, { level: 9 });

/** Three frames of a 12×8 field: a 2×2 block moving right one pixel, then two pixels down. */
function threeFrames(colours: (x: number, y: number) => [number, number, number]): Picture[] {
  const at = [[3, 2], [4, 2], [4, 4]] as const;
  return at.map(([bx, by]) => picture(12, 8, (x, y) => (x >= bx && x < bx + 2 && y >= by && y < by + 2 ? [250, 40, 30] : colours(x, y))));
}

describe('T-1056 the APNG encoder', () => {
  it('round-trips a three-frame palette clip: chunks, CRCs, sequence, changed rectangles, blends', () => {
    const frames = threeFrames((x, y) => ((x + y) % 2 === 0 ? [20, 90, 30] : [30, 110, 40]));
    const apng = encodeApng(frames, { fps: 10 }, deflate);
    expect(apng.indexed).toBe(true);
    expect(apng.frames).toBe(3);
    const got = play(apng.bytes);
    expect(got.types).toEqual(['IHDR', 'acTL', 'PLTE', 'tRNS', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'fcTL', 'fdAT', 'IEND']);
    expect(got.seqs).toEqual([0, 1, 2, 3, 4]);
    expect(got.rects).toEqual([[12, 8, 0, 0], [3, 2, 3, 2], [2, 4, 4, 2]]);
    expect(got.blends).toEqual([0, 1, 1]);
    expect(got.delays).toEqual([[1, 10], [1, 10], [1, 10]]);
    expect(got.frames.map((f) => [...f.rgb])).toEqual(frames.map((f) => [...f.rgb]));
  });

  it('round-trips an RGB clip of more than 256 colours, every frame as source', () => {
    const many = picture(32, 16, (x, y) => [x * 8, y * 16, (x * y) & 0xff]);
    const big = [many, picture(32, 16, (x, y) => (x === 5 && y === 6 ? [1, 2, 3] : [x * 8, y * 16, (x * y) & 0xff])), many];
    const apng = encodeApng(big, { fps: 12 }, deflate);
    expect(apng.indexed).toBe(false);
    const got = play(apng.bytes);
    expect(got.types).toEqual(['IHDR', 'acTL', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'fcTL', 'fdAT', 'IEND']);
    expect(got.rects.slice(1)).toEqual([[1, 1, 5, 6], [1, 1, 5, 6]]);
    expect(got.blends).toEqual([0, 0, 0]);
    expect(got.frames.map((f) => [...f.rgb])).toEqual(big.map((f) => [...f.rgb]));
  });

  it('folds a frame like the one before into its delay', () => {
    const [a, b] = threeFrames(() => [10, 10, 10]);
    const got = play(encodeApng([a!, a!, a!, b!], { fps: 8 }, deflate).bytes);
    expect(got.delays).toEqual([[3, 8], [1, 8]]);
    expect(changedRect(a!, a!)).toBeNull();
  });

  it('filters rows reversibly, and brings a clip down to a palette by a median cut', () => {
    const rows = new Uint8Array(Array.from({ length: 4 * 9 }, (_, k) => (k * 37 + (k >> 3) * 11) & 0xff));
    for (const bpp of [1, 3]) expect([...unfilter(filterRows(rows, 4, 9, bpp, true), 9 / bpp, 4, bpp)]).toEqual([...rows]);
    const many = picture(32, 16, (x, y) => [x * 8, y * 16, 128]);
    const [q] = quantize([many], 16);
    const set = new Set<number>();
    for (let p = 0; p < 32 * 16; p += 1) set.add((q!.rgb[p * 3]! << 16) | (q!.rgb[p * 3 + 1]! << 8) | q!.rgb[p * 3 + 2]!);
    expect(set.size).toBeLessThanOrEqual(16);
    expect(quantize([many], 1024)[0]).toBe(many);
  });
});
