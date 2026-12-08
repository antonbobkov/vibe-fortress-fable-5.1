/**
 * T-921 interactive demo: the sprite bank. Every sprite is drawn once by the mock's own classic
 * drawing code (the renderer over a one-tile synthetic world, or the sprite functions directly),
 * cropped, and packed into one RGBA atlas the browser only blits. Each sprite keeps its anchor: the
 * offset of its top-left pixel from the screen point of its tile's corner (u, v, z) at floor height.
 */

import { deflateSync } from 'node:zlib';
import { TileKind } from '@core/map3d';
import { type Basis, type Projection, setBasis, setGeometry } from '../iso';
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
    plant: () => ({ color: 0x5f9a3a, conifer: false, id: '' }),
    fluid: (x, y, z) => at(x, y, z)?.fluid ?? { level: 0, magma: false, frozen: false },
    building: () => null,
    items: () => [],
    creatures: () => [],
    zone: () => null,
    crop: () => null,
    cropSpecies: () => null,
    surfaceZ: () => 3,
    palette,
  };
}

/**
 * A projection the demo draws in: its terrain basis (blocks, floors, ramps, stairs, doors; null for
 * the classic isometric) and the basis its things are drawn with (furniture, items, plants and
 * creatures), whose height is the true height at that pitch, so they stand up and are not squashed
 * even where a level is drawn short.
 */
export interface DemoProjection {
  readonly id: string;
  readonly label: string;
  readonly terrain: Basis | null;
  readonly object: Basis | null;
}

/**
 * Sprites by concept: each concept (a block, a floor, a tree, a creature) is drawn once in each
 * projection; its id indexes them all. `draw` and `tile` set the projection while they draw.
 */
export class SpriteBank {
  readonly sprites: Sprite[][] = [];
  private readonly byKey = new Map<string, number>();

  constructor(readonly projections: readonly DemoProjection[]) {}

  get size(): number {
    return this.sprites.length;
  }

  /**
   * A sprite drawn by `draw` into a scratch raster whose tile corner (u = v = z = 0) is at (80, 140),
   * with the things' basis, or the terrain's when `terrain` (a door, which must match its wall).
   */
  draw(key: string, draw: (r: Raster, p: Projection) => void, terrain = false): number {
    const known = this.byKey.get(key);
    if (known !== undefined) return known;
    const set = this.projections.map((proj) => {
      const b = terrain ? proj.terrain : proj.object;
      setBasis(b);
      const r = new Raster(160, 200);
      const p: Projection = b === null ? { ox: 80, oy: 140, zRef: 0, k: 1 } : { ox: 80, oy: 140, zRef: 0, k: 1, b };
      draw(r, p);
      return crop(r, 80, 140);
    });
    setGeometry(1);
    return this.add(key, set);
  }

  /** A sprite of tile (x, 1, 1) of a synthetic world, drawn by the renderer alone in its box. */
  tile(key: string, cells: ReadonlyMap<string, SynthCell>, palette: (id: string) => Rgb, x = 1): number {
    const known = this.byKey.get(key);
    if (known !== undefined) return known;
    const set = this.projections.map((proj) => {
      setBasis(proj.terrain);
      const pic = renderIso(synthWorld(cells, palette), { x0: x, y0: 1, x1: x, y1: 1, zMin: 1, zMax: 1, pad: 40 });
      const corner = pic.screenOf(x, 1, 1);
      return crop(pic.raster, Math.round(corner.x), Math.round(corner.y));
    });
    setGeometry(1);
    return this.add(key, set);
  }

  private add(key: string, set: Sprite[]): number {
    const id = this.sprites.length;
    this.sprites.push(set);
    this.byKey.set(key, id);
    return id;
  }

  /** Shelf-pack every sprite into one atlas; returns it and, per concept, [x, y, w, h, ax, ay] for each projection in turn. */
  pack(width = 2048): { atlas: Raster; rects: number[][] } {
    const flat: { s: Sprite; c: number; k: number }[] = [];
    this.sprites.forEach((set, c) => set.forEach((s, k) => flat.push({ s, c, k })));
    flat.sort((a, b) => b.s.r.height - a.s.r.height || a.c - b.c || a.k - b.k);
    const rects: number[][] = this.sprites.map(() => new Array<number>(6 * this.projections.length).fill(0));
    let x = 0, y = 0, shelf = 0;
    const placed: { s: Sprite; x: number; y: number }[] = [];
    for (const f of flat) {
      if (x + f.s.r.width + 1 > width) { x = 0; y += shelf + 1; shelf = 0; }
      const rect = rects[f.c] as number[];
      rect.splice(f.k * 6, 6, x, y, f.s.r.width, f.s.r.height, f.s.ax, f.s.ay);
      placed.push({ s: f.s, x, y });
      x += f.s.r.width + 1;
      shelf = Math.max(shelf, f.s.r.height);
    }
    const atlas = new Raster(width, y + shelf + 1);
    for (const { s, x: rx, y: ry } of placed) {
      for (let j = 0; j < s.r.height; j += 1) {
        const from = j * s.r.width * 4;
        atlas.data.set(s.r.data.subarray(from, from + s.r.width * 4), ((ry + j) * width + rx) * 4);
      }
    }
    return { atlas, rects };
  }
}

/** A sprite cropped to what was drawn, anchored at (cx, cy). */
function crop(r: Raster, cx: number, cy: number): Sprite {
  const b = r.bounds();
  return { r: r.crop(b.x, b.y, b.w, b.h), ax: b.x - cx, ay: b.y - cy };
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

