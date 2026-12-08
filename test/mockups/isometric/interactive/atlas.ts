/**
 * T-921 interactive demo: the sprite bank. Every sprite is drawn once by the mock's own classic
 * drawing code (the renderer over a one-tile synthetic world, or the sprite functions directly),
 * cropped, and packed into one RGBA atlas the browser only blits. Each sprite keeps its anchor: the
 * offset of its top-left pixel from the screen point of its tile's corner (u, v, z) at floor height.
 */

import { deflateSync } from 'node:zlib';
import { TileKind } from '@core/map3d';
import type { Projection } from '../iso';
import { Raster, type Rgb } from '../raster';
import { renderIso } from '../render';
import type { IsoWorld, MatClass } from '../world-model';

export interface Sprite {
  readonly r: Raster;
  /** Offset of the sprite's top-left from its tile's corner at floor height. */
  readonly ax: number;
  readonly ay: number;
}

/** A synthetic tile for drawing one sprite with the renderer. */
export interface SynthCell {
  readonly kind: TileKind;
  readonly flags?: number;
  readonly color?: Rgb;
  readonly cls?: MatClass;
  readonly fluid?: { level: number; magma: boolean; frozen: boolean };
}

/** A small world of a few given tiles (everything else open air), for the renderer to draw one tile of. */
export function synthWorld(cells: ReadonlyMap<string, SynthCell>, palette: (id: string) => Rgb): IsoWorld {
  const at = (x: number, y: number, z: number): SynthCell | undefined => cells.get(`${x},${y},${z}`);
  return {
    w: 16, h: 16, d: 4, tick: 0,
    inBounds: (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < 16 && y < 16 && z < 4,
    kind: (x, y, z) => at(x, y, z)?.kind ?? TileKind.Open,
    flags: (x, y, z) => at(x, y, z)?.flags ?? 0,
    color: (x, y, z) => at(x, y, z)?.color ?? 0x808080,
    matClass: (x, y, z) => at(x, y, z)?.cls ?? 'stone',
    plant: () => ({ color: 0x5f9a3a, conifer: false }),
    fluid: (x, y, z) => at(x, y, z)?.fluid ?? { level: 0, magma: false, frozen: false },
    building: () => null,
    items: () => [],
    creatures: () => [],
    zone: () => null,
    crop: () => null,
    surfaceZ: () => 3,
    palette,
  };
}

export class SpriteBank {
  readonly sprites: Sprite[] = [];
  private readonly byKey = new Map<string, number>();

  has(key: string): number | undefined {
    return this.byKey.get(key);
  }

  /** A sprite drawn by `draw` into a scratch raster whose tile corner (u = v = z = 0) is at (64, 120). */
  draw(key: string, draw: (r: Raster, p: Projection) => void): number {
    const known = this.byKey.get(key);
    if (known !== undefined) return known;
    const r = new Raster(128, 176);
    draw(r, { ox: 64, oy: 120, zRef: 0, k: 1 });
    return this.add(key, r, 64, 120);
  }

  /** A sprite of tile (1, 1, 1) of a synthetic world, drawn by the renderer alone in its box. */
  tile(key: string, cells: ReadonlyMap<string, SynthCell>, palette: (id: string) => Rgb, x = 1): number {
    const known = this.byKey.get(key);
    if (known !== undefined) return known;
    const pic = renderIso(synthWorld(cells, palette), { x0: x, y0: 1, x1: x, y1: 1, zMin: 1, zMax: 1, pad: 40 });
    const corner = pic.screenOf(x, 1, 1);
    return this.add(key, pic.raster, Math.round(corner.x), Math.round(corner.y));
  }

  private add(key: string, r: Raster, cx: number, cy: number): number {
    const b = r.bounds();
    const id = this.sprites.length;
    this.sprites.push({ r: r.crop(b.x, b.y, b.w, b.h), ax: b.x - cx, ay: b.y - cy });
    this.byKey.set(key, id);
    return id;
  }

  /** Shelf-pack every sprite into one atlas; returns it and each sprite's [x, y, w, h, ax, ay]. */
  pack(width = 2048): { atlas: Raster; rects: number[][] } {
    const order = this.sprites.map((_s, i) => i).sort((a, b) => (this.sprites[b]?.r.height ?? 0) - (this.sprites[a]?.r.height ?? 0) || a - b);
    const rects: number[][] = new Array<number[]>(this.sprites.length);
    let x = 0, y = 0, shelf = 0;
    for (const i of order) {
      const s = this.sprites[i] as Sprite;
      if (x + s.r.width + 1 > width) { x = 0; y += shelf + 1; shelf = 0; }
      rects[i] = [x, y, s.r.width, s.r.height, s.ax, s.ay];
      x += s.r.width + 1;
      shelf = Math.max(shelf, s.r.height);
    }
    const atlas = new Raster(width, y + shelf + 1);
    this.sprites.forEach((s, i) => {
      const [rx, ry] = rects[i] as number[];
      for (let j = 0; j < s.r.height; j += 1) {
        const from = j * s.r.width * 4;
        atlas.data.set(s.r.data.subarray(from, from + s.r.width * 4), (((ry as number) + j) * width + (rx as number)) * 4);
      }
    });
    return { atlas, rects };
  }
}

/** An RGBA PNG (colour type 6) of a raster: the atlas keeps its transparency. */
export function encodeRgbaPng(r: Raster): Uint8Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  const crc = (bytes: Uint8Array): number => {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) c = (table[(c ^ (bytes[i] as number)) & 0xff] as number) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    for (let k = 0; k < 4; k += 1) out[4 + k] = type.charCodeAt(k);
    out.set(data, 8);
    view.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const stride = r.width * 4;
  const raw = new Uint8Array(r.height * (stride + 1));
  for (let y = 0; y < r.height; y += 1) {
    // Filter 1 (sub): runs of one colour and empty space deflate well.
    raw[y * (stride + 1)] = 1;
    for (let x = 0; x < stride; x += 1) {
      const v = r.data[y * stride + x] as number;
      const left = x >= 4 ? (r.data[y * stride + x - 4] as number) : 0;
      raw[y * (stride + 1) + 1 + x] = (v - left) & 0xff;
    }
  }
  const ihdr = new Uint8Array(13);
  const h = new DataView(ihdr.buffer);
  h.setUint32(0, r.width);
  h.setUint32(4, r.height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

