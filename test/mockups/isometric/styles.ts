/**
 * T-921: the art styles ("looks") of the isometric mock. A look draws the same scene with the same
 * camera and framing as the classic pictures and changes only how it is drawn:
 *
 * - the geometry scale it draws at (`geom`, a whole multiple of the 32 x 16 diamond) and how the
 *   picture is brought back to the classic picture's size (`finish`), so every look compares one to one;
 * - flat shading or the textured faces;
 * - a post-process over the drawn picture, which may read each pixel's surface point (`Raster.pos`):
 *   light from the fortress's own fires, a painted surface, line work and labels;
 * - the colours of the ghosts, the background, and of the lines the views draw on top.
 *
 * Every look is code: no image, palette file or brush is read from anywhere.
 */

import type { Picture } from '@app/screenshot';
import { TileFlag, TileKind } from '@core/map3d';
import { K, project, TW } from './iso';
import { bOf, gOf, hash01, mix, Raster, rgb, type Rgb, rOf } from './raster';
import { GHOST_LOOK, type GhostLook, type IsoPicture, type IsoView } from './render';
import { text } from './text';
import { has, type IsoWorld } from './world-model';

export interface PostContext {
  readonly world: IsoWorld;
  readonly view: IsoView;
  readonly pic: IsoPicture;
  /** The level whose rooms and workshops are named, where a look names them. */
  readonly labelZ: number;
}

export interface Look {
  readonly id: string;
  readonly label: string;
  /** The geometry scale drawn at, for a picture shown at `out` times the base size. */
  geom(out: number): number;
  readonly flat: boolean;
  post?(ctx: PostContext): void;
  /** The drawn (trimmed) picture at geometry `g`, brought to output scale `out`. */
  finish(r: Raster, g: number, out: number): Raster;
  readonly ghost: GhostLook;
  readonly bg: readonly [Rgb, Rgb];
  /** The colour of lines and labels a view lays over the picture. */
  readonly ink: Rgb;
  /** Reduce the written PNG to 256 colours (for size). */
  readonly quantize: boolean;
}

/** Bring a picture drawn at geometry g to output scale out (whole factors either way). */
export function resample(r: Raster, g: number, out: number): Raster {
  if (g === out) return r;
  if (out > g) return r.scaled(Math.round(out / g));
  const f = out / g;
  return r.resized(Math.max(1, Math.round(r.width * f)), Math.max(1, Math.round(r.height * f)));
}

// ---------- the classic look: the pixel art of the first pictures ----------

export const CLASSIC: Look = {
  id: 'classic',
  label: 'classic pixel art',
  geom: () => 1,
  flat: false,
  finish: resample,
  ghost: GHOST_LOOK,
  bg: [0x0e1118, 0x1c2230],
  ink: 0xffe080,
  quantize: false,
};

// ---------- lantern-lit ----------

interface Light {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly color: readonly [number, number, number];
  seen: Set<number>;
}

/** The buildings that give light, by type: reach in tiles and colour (channels above 1 are bright). */
const LIGHTS: Readonly<Record<string, { radius: number; color: readonly [number, number, number] }>> = {
  hearth: { radius: 8, color: [2.0, 1.25, 0.6] },
  forge: { radius: 6, color: [1.9, 1.0, 0.45] },
  smelter: { radius: 6, color: [1.9, 1.0, 0.45] },
  wood_furnace: { radius: 5, color: [1.8, 0.95, 0.45] },
  kiln: { radius: 5, color: [1.8, 0.95, 0.45] },
  magma_forge: { radius: 6, color: [2.0, 0.8, 0.35] },
  magma_smelter: { radius: 6, color: [2.0, 0.8, 0.35] },
  magma_kiln: { radius: 6, color: [2.0, 0.8, 0.35] },
  kitchen: { radius: 4, color: [1.5, 0.95, 0.5] },
  still: { radius: 3, color: [1.1, 0.85, 0.5] },
  candle_stand: { radius: 4, color: [1.4, 1.1, 0.65] },
  lantern: { radius: 6, color: [1.6, 1.25, 0.75] },
};

const UNDER: readonly [number, number, number] = [0.15, 0.16, 0.24];
const MOON: readonly [number, number, number] = [0.26, 0.31, 0.5];
const CUT_AMBIENT: readonly [number, number, number] = [0.34, 0.35, 0.44];

function solidAt(w: IsoWorld, x: number, y: number, z: number): boolean {
  return w.inBounds(x, y, z) && w.kind(x, y, z) === TileKind.Wall;
}

/** The tiles of a light's level its light reaches: a line from it to the tile's centre crosses no wall. */
function seenFrom(w: IsoWorld, l: Light): Set<number> {
  const out = new Set<number>();
  const R = l.radius;
  for (let ty = l.y - R; ty <= l.y + R; ty += 1) {
    for (let tx = l.x - R; tx <= l.x + R; tx += 1) {
      if (!w.inBounds(tx, ty, l.z)) continue;
      const dx = tx - l.x, dy = ty - l.y;
      const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 3);
      let open = true;
      for (let k = 1; k < n && open; k += 1) {
        const sx = Math.floor(l.x + 0.5 + (dx * k) / n), sy = Math.floor(l.y + 0.5 + (dy * k) / n);
        if ((sx === tx && sy === ty) || (sx === l.x && sy === l.y)) continue;
        if (solidAt(w, sx, sy, l.z)) open = false;
      }
      if (open) out.add(ty * w.w + tx);
    }
  }
  return out;
}

/**
 * Night and the dark below: each pixel's own colour times the light that reaches its surface. The
 * light is moonlight outdoors, a faint glow underground and on the cut faces, and the fortress's
 * fires and lamps: hearths, forges, furnaces, kitchens, candles and lanterns, each reaching the
 * tiles of its level that no wall hides from it, fading with distance. Each light gets a soft halo.
 */
function lanternLight(ctx: PostContext): void {
  const { world: w, view, pic } = ctx;
  const r = pic.raster;
  const pos = r.pos;
  if (pos === null) return;
  const lights: Light[] = [];
  for (let z = view.zMin; z <= view.zMax; z += 1) {
    for (let y = view.y0; y <= view.y1; y += 1) {
      for (let x = view.x0; x <= view.x1; x += 1) {
        const b = w.building(x, y, z);
        if (b === null || b.state !== 'built' || b.dx !== Math.floor(b.w / 2) || b.dy !== Math.floor(b.h / 2)) continue;
        const kind = LIGHTS[b.typeId];
        if (kind === undefined) continue;
        const l: Light = { x, y, z, radius: kind.radius, color: kind.color, seen: new Set() };
        l.seen = seenFrom(w, l);
        lights.push(l);
      }
    }
  }
  const at = lights.map((l) => {
    const [u, v] = pic.viewOf(l.x, l.y);
    return { u: u + 0.5, v: v + 0.5, z: l.z + 0.6 };
  });
  const d = r.data;
  for (let i = 0; i < r.width * r.height; i += 1) {
    if ((d[i * 4 + 3] as number) === 0) continue;
    const u = pos[i * 4] as number, v = pos[i * 4 + 1] as number, z = pos[i * 4 + 2] as number;
    let L: [number, number, number];
    if (Number.isNaN(u)) {
      L = [...MOON];
    } else {
      const cu = Math.floor(u), cv = Math.floor(v), cz = Math.floor(z);
      const [x, y] = pic.worldOf(cu, cv);
      const cut = cz > view.zMax || !pic.inBox(cu, cv, Math.min(cz, view.zMax));
      const outdoor = w.inBounds(x, y, cz) && (has(w.flags(x, y, cz), TileFlag.Outdoor) || cz >= w.surfaceZ(x, y));
      L = [...(cut ? CUT_AMBIENT : outdoor ? MOON : UNDER)];
      if (!cut) {
        for (let k = 0; k < lights.length; k += 1) {
          const l = lights[k] as Light;
          if (l.z !== cz || !l.seen.has(y * w.w + x)) continue;
          const p = at[k] as { u: number; v: number; z: number };
          const dist = Math.hypot(u - p.u, v - p.v, (z - p.z) * 1.2);
          const f = Math.max(0, 1 - dist / l.radius);
          if (f <= 0) continue;
          const flicker = 0.92 + hash01(l.x, l.y, Math.floor(dist * 3)) * 0.08;
          for (let c = 0; c < 3; c += 1) L[c] = (L[c] as number) + (l.color[c] as number) * f * f * flicker;
        }
      }
    }
    const tone = (a: number, l: number): number => 255 * (1 - Math.exp(-(a / 255) * l * 1.6));
    d[i * 4] = tone(d[i * 4] as number, L[0]);
    d[i * 4 + 1] = tone(d[i * 4 + 1] as number, L[1]);
    d[i * 4 + 2] = tone(d[i * 4 + 2] as number, L[2]);
  }
  // Halos: the warm air round each light, added over the picture, where the light itself is seen
  // (its floor is what the picture shows at its place, not rock cut above it).
  for (let k = 0; k < lights.length; k += 1) {
    const l = lights[k] as Light;
    const p = at[k] as { u: number; v: number; z: number };
    const s = project(pic.proj, p.u, p.v, p.z - 0.3);
    const foot = project(pic.proj, p.u, p.v, l.z);
    const fx = Math.round(foot.x), fy = Math.round(foot.y);
    if (fx < 0 || fy < 0 || fx >= r.width || fy >= r.height) continue;
    const fi = (fy * r.width + fx) * 4;
    const seenZ = Math.floor(pos[fi + 2] as number);
    if (Number.isNaN(seenZ) || seenZ !== l.z || Math.abs((pos[fi] as number) - p.u) > 1.6 || Math.abs((pos[fi + 1] as number) - p.v) > 1.6) continue;
    const rad = Math.round(l.radius * TW * 0.22);
    for (let dy = -rad; dy <= rad; dy += 1) {
      for (let dx = -rad * 2; dx <= rad * 2; dx += 1) {
        const px = Math.round(s.x) + dx, py = Math.round(s.y) + dy;
        if (px < 0 || py < 0 || px >= r.width || py >= r.height) continue;
        const f = 1 - Math.sqrt((dx * dx) / 4 + dy * dy) / rad;
        if (f <= 0) continue;
        const j = (py * r.width + px) * 4;
        const add = f * f * 0.55;
        d[j] = (d[j] as number) + 255 * add * Math.min(1, (l.color[0] as number) / 2);
        d[j + 1] = (d[j + 1] as number) + 255 * add * Math.min(1, (l.color[1] as number) / 2);
        d[j + 2] = (d[j + 2] as number) + 255 * add * Math.min(1, (l.color[2] as number) / 2);
        d[j + 3] = Math.max(d[j + 3] as number, 255 * Math.min(1, add * 1.5));
      }
    }
  }
}

export const LANTERN: Look = {
  id: 'lantern',
  label: 'lantern-lit',
  geom: (out) => out,
  flat: false,
  post: lanternLight,
  finish: resample,
  ghost: { fill: 0xffd8a0, fillAlpha: 0.1, edge: 0xffc070, edgeAlpha: 0.4, shaft: 0xffa040 },
  bg: [0x06080e, 0x06080e],
  ink: 0xffb050,
  quantize: true,
};

// ---------- painterly ----------

/** Smooth value noise in [0, 1). */
function noise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash01(x0, y0, seed), b = hash01(x0 + 1, y0, seed), c = hash01(x0, y0 + 1, seed), e = hash01(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy;
}

/**
 * A painted picture: warm colours, each pixel the calmest of the four quadrants round it (a
 * Kuwahara filter, which flattens texture into strokes and keeps edges), strokes of brush grain
 * along the diagonal, and soft edges against the canvas.
 */
function paint(src: Raster): Raster {
  const w = src.width, h = src.height;
  const R = new Float32Array(w * h), G = new Float32Array(w * h), B = new Float32Array(w * h), A = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const a = src.data[i * 4 + 3] as number;
    if (a < 128) continue;
    A[i] = 1;
    // Warm grade: lift the reds and the mids, a little more saturation.
    let r = src.data[i * 4] as number, g = src.data[i * 4 + 1] as number, b = src.data[i * 4 + 2] as number;
    const l = (r + g + b) / 3;
    r = l + (r - l) * 1.18 + 10;
    g = l + (g - l) * 1.18 + 3;
    b = l + (b - l) * 1.18 - 8;
    R[i] = r;
    G[i] = g;
    B[i] = b;
  }
  const out = new Raster(w, h);
  const rad = 6;
  // Integral images, a tile at a time, so each quadrant's mean and variance cost four lookups.
  const T = 256;
  for (let ty = 0; ty < h; ty += T) {
    for (let tx = 0; tx < w; tx += T) {
      const x0 = Math.max(0, tx - rad), y0 = Math.max(0, ty - rad);
      const x1 = Math.min(w, tx + T + rad), y1 = Math.min(h, ty + T + rad);
      const iw = x1 - x0 + 1, ih = y1 - y0 + 1;
      const S = Array.from({ length: 6 }, () => new Float64Array(iw * ih));
      for (let y = 1; y < ih; y += 1) {
        const rs = [0, 0, 0, 0, 0, 0];
        for (let x = 1; x < iw; x += 1) {
          const m = (y0 + y - 1) * w + (x0 + x - 1);
          if (A[m] === 1) {
            const r = R[m] as number, g = G[m] as number, b = B[m] as number;
            const l = r * 0.3 + g * 0.59 + b * 0.11;
            rs[0] = (rs[0] as number) + 1; rs[1] = (rs[1] as number) + r; rs[2] = (rs[2] as number) + g;
            rs[3] = (rs[3] as number) + b; rs[4] = (rs[4] as number) + l; rs[5] = (rs[5] as number) + l * l;
          }
          for (let c = 0; c < 6; c += 1) {
            const arr = S[c] as Float64Array;
            arr[y * iw + x] = (arr[(y - 1) * iw + x] as number) + (rs[c] as number);
          }
        }
      }
      const sum = (c: number, ax: number, ay: number, bx: number, by: number): number => {
        // Inclusive pixel rectangle [ax, bx] x [ay, by] in image coordinates.
        const arr = S[c] as Float64Array;
        const X0 = ax - x0, Y0 = ay - y0, X1 = bx - x0 + 1, Y1 = by - y0 + 1;
        return (arr[Y1 * iw + X1] as number) - (arr[Y0 * iw + X1] as number) - (arr[Y1 * iw + X0] as number) + (arr[Y0 * iw + X0] as number);
      };
      for (let y = ty; y < Math.min(h, ty + T); y += 1) {
        for (let x = tx; x < Math.min(w, tx + T); x += 1) {
          const i = y * w + x;
          if (A[i] === 0) continue;
          let best = Infinity, br = 0, bg = 0, bb = 0;
          for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
            const ax = Math.max(x0, Math.min(x, x + qx * rad)), bx = Math.min(x1 - 1, Math.max(x, x + qx * rad));
            const ay = Math.max(y0, Math.min(y, y + qy * rad)), by = Math.min(y1 - 1, Math.max(y, y + qy * rad));
            const n = sum(0, ax, ay, bx, by);
            if (n === 0) continue;
            const ml = sum(4, ax, ay, bx, by) / n;
            const v = sum(5, ax, ay, bx, by) / n - ml * ml;
            if (v < best) { best = v; br = sum(1, ax, ay, bx, by) / n; bg = sum(2, ax, ay, bx, by) / n; bb = sum(3, ax, ay, bx, by) / n; }
          }
          // Brush grain: strokes along the diagonal, some lighter, some darker; a warm light from the upper left.
          const grain = 0.9 + noise((x + y) / 18, (x - y) / 3, 7) * 0.2 + (hash01(x, y, 11) - 0.5) * 0.04;
          const light = 1.06 - ((x / w) + (y / h)) * 0.08;
          const j = i * 4;
          out.data[j] = Math.max(0, Math.min(255, br * grain * light + 4));
          out.data[j + 1] = Math.max(0, Math.min(255, bg * grain * light));
          out.data[j + 2] = Math.max(0, Math.min(255, bb * grain * light - 4));
          out.data[j + 3] = 255;
        }
      }
    }
  }
  // Soft edges against the canvas: the outermost pixels half covered, with a little ragged bleed.
  const soft = new Raster(w, h);
  soft.data.set(out.data);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      let n = 0;
      for (const m of [i - 1, i + 1, i - w, i + w]) if ((out.data[m * 4 + 3] as number) > 0) n += 1;
      if (A[i] === 1 && n < 4) soft.data[i * 4 + 3] = 150 + hash01(x, y, 3) * 80;
    }
  }
  return soft;
}

export const PAINTERLY: Look = {
  id: 'painterly',
  label: 'painterly',
  geom: () => 2,
  flat: false,
  finish: (r, g, out) => resample(paint(r), g, out),
  ghost: { fill: 0xfff4dc, fillAlpha: 0.3, edge: 0xfff0d0, edgeAlpha: 0.7, shaft: 0xffc860 },
  bg: [0x3a3028, 0x3a3028],
  ink: 0xffd890,
  quantize: true,
};

// ---------- retro 16 colours ----------

/** Sixteen colours: black, the six hues at half and full strength, two greys, white, and brown. */
const SIXTEEN: readonly Rgb[] = [
  0x000000, 0x0000aa, 0x00aa00, 0x00aaaa, 0xaa0000, 0xaa00aa, 0xaa5500, 0xaaaaaa,
  0x555555, 0x5555ff, 0x55ff55, 0x55ffff, 0xff5555, 0xff55ff, 0xffff55, 0xffffff,
];
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** A 3 x 3 box blur of the colours (not the coverage), so texture becomes tone before dithering. */
function blur(src: Raster): Raster {
  const out = new Raster(src.width, src.height);
  out.data.set(src.data);
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      if (src.get(x, y).a === 0) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
        const p = src.get(x + i, y + j);
        if (p.a < 0.5) continue;
        r += rOf(p.c); g += gOf(p.c); b += bOf(p.c); n += 1;
      }
      if (n === 0) continue;
      const at = (y * src.width + x) * 4;
      out.data[at] = r / n * 0.5 + (src.data[at] as number) * 0.5;
      out.data[at + 1] = g / n * 0.5 + (src.data[at + 1] as number) * 0.5;
      out.data[at + 2] = b / n * 0.5 + (src.data[at + 2] as number) * 0.5;
    }
  }
  return out;
}

/**
 * The best mix of two of the sixteen colours for a colour (a little more saturated first): the pair
 * and the share of the second whose blend comes nearest, with a penalty on pairs far apart, so a
 * tone dithers between near neighbours. Memoised by 5 bits a channel.
 */
const pairs = new Map<number, { a: Rgb; b: Rgb; t: number }>();
function pairFor(c: Rgb): { a: Rgb; b: Rgb; t: number } {
  const key = ((rOf(c) >> 3) << 10) | ((gOf(c) >> 3) << 5) | (bOf(c) >> 3);
  const hit = pairs.get(key);
  if (hit !== undefined) return hit;
  const l = (rOf(c) + gOf(c) + bOf(c)) / 3;
  const r = l + (rOf(c) - l) * 1.3, g = l + (gOf(c) - l) * 1.3, b = l + (bOf(c) - l) * 1.3;
  const dist = (x: number, y: number, z: number): number => 2 * x * x + 4 * y * y + 3 * z * z;
  let best = { a: 0, b: 0, t: 0 }, bd = Infinity;
  for (let i = 0; i < SIXTEEN.length; i += 1) {
    for (let j = i; j < SIXTEEN.length; j += 1) {
      const A = SIXTEEN[i] as Rgb, B = SIXTEEN[j] as Rgb;
      for (let k = 0; k <= 8; k += 1) {
        const t = k / 8;
        const mr = rOf(A) + (rOf(B) - rOf(A)) * t, mg = gOf(A) + (gOf(B) - gOf(A)) * t, mb = bOf(A) + (bOf(B) - bOf(A)) * t;
        const e = dist(mr - r, mg - g, mb - b) + 0.12 * t * (1 - t) * dist(rOf(A) - rOf(B), gOf(A) - gOf(B), bOf(A) - bOf(B));
        if (e < bd) { bd = e; best = { a: A, b: B, t }; }
      }
    }
  }
  pairs.set(key, best);
  return best;
}

/** Ordered dithering to the sixteen colours, each pixel between its colour's best pair; empty stays empty. */
function dither16(src: Raster): Raster {
  const out = new Raster(src.width, src.height);
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      const p = src.get(x, y);
      if (p.a < 0.5) continue;
      const { a, b, t } = pairFor(p.c);
      const threshold = ((BAYER4[(y % 4) * 4 + (x % 4)] as number) + 0.5) / 16;
      out.set(x, y, t > threshold ? b : a);
    }
  }
  return out;
}

export const RETRO: Look = {
  id: 'retro16',
  label: 'retro 16 colours',
  geom: () => 1,
  flat: false,
  // Chunky pixels: the picture at half the base size, smoothed, dithered, each pixel shown 2 x 2 at
  // the base size (4 x 4 in the pictures shown at 2x), so a tile is 16 chunky pixels wide in all.
  finish: (r, _g, out) => dither16(blur(r.resized(Math.round(r.width / 2), Math.round(r.height / 2)))).scaled(2 * out),
  ghost: { fill: 0x55ffff, fillAlpha: 0.3, edge: 0x55ffff, edgeAlpha: 0.9, shaft: 0xffff55 },
  bg: [0x000000, 0x000000],
  ink: 0xffff55,
  quantize: false,
};

// ---------- flat low-poly ----------

/** A pixel lies on a line: it differs from a neighbour in colour, in depth, or is the silhouette's edge. */
function edgeMap(r: Raster, colourStep: number, depthStep: number): Uint8Array {
  const w = r.width, h = r.height, d = r.data, pos = r.pos;
  const edge = new Uint8Array(w * h);
  const differs = (i: number, j: number): boolean => {
    const ai = d[i * 4 + 3] as number, aj = d[j * 4 + 3] as number;
    if ((ai === 0) !== (aj === 0)) return true;
    if (ai === 0) return false;
    const dc = Math.abs((d[i * 4] as number) - (d[j * 4] as number)) + Math.abs((d[i * 4 + 1] as number) - (d[j * 4 + 1] as number)) + Math.abs((d[i * 4 + 2] as number) - (d[j * 4 + 2] as number));
    if (dc > colourStep) return true;
    if (pos === null) return false;
    const du = Math.abs((pos[i * 4] as number) - (pos[j * 4] as number));
    const dv = Math.abs((pos[i * 4 + 1] as number) - (pos[j * 4 + 1] as number));
    const dz = Math.abs((pos[i * 4 + 2] as number) - (pos[j * 4 + 2] as number));
    return du + dv + dz > depthStep;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (x + 1 < w && differs(i, i + 1)) { edge[i] = 1; edge[i + 1] = 1; }
      if (y + 1 < h && differs(i, i + w)) { edge[i] = 1; edge[i + w] = 1; }
    }
  }
  return edge;
}

/** Flat faces in muted pastels with a thin dark line round every face. */
function flatLines(ctx: PostContext): void {
  const r = ctx.pic.raster;
  const edge = edgeMap(r, 24, 0.45);
  const d = r.data;
  for (let i = 0; i < r.width * r.height; i += 1) {
    if ((d[i * 4 + 3] as number) === 0) continue;
    let c = rgb(d[i * 4] as number, d[i * 4 + 1] as number, d[i * 4 + 2] as number);
    const l = (rOf(c) + gOf(c) + bOf(c)) / 3;
    c = mix(c, rgb(l, l, l), 0.3);
    c = mix(c, 0xfff6ea, 0.2);
    if (edge[i] === 1) c = mix(c, 0x2c3038, 0.72);
    d[i * 4] = rOf(c);
    d[i * 4 + 1] = gOf(c);
    d[i * 4 + 2] = bOf(c);
    d[i * 4 + 3] = 255;
  }
}

export const FLAT: Look = {
  id: 'lowpoly',
  label: 'flat low-poly',
  geom: (out) => out * 2,
  flat: true,
  post: flatLines,
  finish: resample,
  ghost: { fill: 0x8fb4d4, fillAlpha: 0.28, edge: 0x4a78a8, edgeAlpha: 0.8, shaft: 0xe0843a },
  bg: [0xdde4ea, 0xdde4ea],
  ink: 0xd0702a,
  quantize: true,
};

// ---------- blueprint ----------

const NAVY = 0x173a66;

/** The names of rooms and workshops on a level, placed at their middles, never overlapping. */
function labels(ctx: PostContext, ink: Rgb, back: Rgb): void {
  const { world: w, view, pic, labelZ: z } = ctx;
  const r = pic.raster;
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const put = (name: string, x: number, y: number, z0: number): void => {
    const s = pic.screenOf(x, y, z0);
    const scale = Math.max(1, K);
    const tw = name.length * 8 * scale, th = 8 * scale;
    const box = { x: Math.round(s.x - tw / 2) - 2 * scale, y: Math.round(s.y - th / 2) - 2 * scale, w: tw + 4 * scale, h: th + 4 * scale };
    if (box.x < 0 || box.y < 0 || box.x + box.w > r.width || box.y + box.h > r.height) return;
    if (placed.some((b) => b.x < box.x + box.w && box.x < b.x + b.w && b.y < box.y + box.h && box.y < b.y + b.h)) return;
    placed.push(box);
    r.rect(box.x, box.y, box.w, box.h, back, 0.82);
    r.line(box.x, box.y, box.x + box.w - 1, box.y, ink, 0.7);
    r.line(box.x, box.y + box.h - 1, box.x + box.w - 1, box.y + box.h - 1, ink, 0.7);
    text(r, box.x + 2 * scale, box.y + 2 * scale, name, ink, scale, false);
  };
  // Workshops and the hearth, the well, the depot: at their middle tile.
  for (let y = view.y0; y <= view.y1; y += 1) for (let x = view.x0; x <= view.x1; x += 1) {
    const b = w.building(x, y, z);
    if (b === null || b.state !== 'built') continue;
    const named = b.category === 'workshop' || ['hearth', 'well', 'trade_depot', 'wagon'].includes(b.typeId);
    if (!named || b.dx !== Math.floor(b.w / 2) || b.dy !== Math.floor(b.h / 2)) continue;
    put(b.typeId.replace(/_/g, ' ').toUpperCase(), x + 0.5, y + 0.5, z + 1);
  }
  // Rooms and stockpiles: each joined patch of a zone of three tiles or more, at its middle.
  const seen = new Set<number>();
  for (let y = view.y0; y <= view.y1; y += 1) for (let x = view.x0; x <= view.x1; x += 1) {
    const type = w.zone(x, y, z);
    if (type === null || seen.has(y * w.w + x)) continue;
    const stack = [[x, y] as const];
    seen.add(y * w.w + x);
    let n = 0, sx = 0, sy = 0;
    while (stack.length > 0) {
      const [cx, cy] = stack.pop() as readonly [number, number];
      n += 1; sx += cx; sy += cy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < view.x0 || ny < view.y0 || nx > view.x1 || ny > view.y1 || seen.has(ny * w.w + nx) || w.zone(nx, ny, z) !== type) continue;
        seen.add(ny * w.w + nx);
        stack.push([nx, ny]);
      }
    }
    if (n >= 3) put(type.replace(/_/g, ' ').toUpperCase(), sx / n + 0.5, sy / n + 0.5, z);
  }
}

/**
 * A blueprint: the picture redrawn as white line work on navy. Tops are plain, the two side faces
 * hatched each its own way, cut faces cross-hatched; a line wherever colour or depth changes; and
 * the rooms and workshops of the level named.
 */
function blueprint(ctx: PostContext): void {
  const { view, pic } = ctx;
  const r = pic.raster;
  const pos = r.pos;
  const edge = edgeMap(r, 30, 0.45);
  const d = r.data;
  const ink = 0xe8f2ff;
  const step = Math.max(1, K);
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      const i = y * r.width + x;
      if ((d[i * 4 + 3] as number) === 0) continue;
      let c: Rgb = 0x24528a;
      let hatch = 0;
      if (pos !== null && !Number.isNaN(pos[i * 4] as number)) {
        const u = pos[i * 4] as number, v = pos[i * 4 + 1] as number, z = pos[i * 4 + 2] as number, face = pos[i * 4 + 3] as number;
        const cu = Math.floor(u), cv = Math.floor(v), cz = Math.floor(z);
        const cut = cz > view.zMax || !pic.inBox(cu, cv, Math.min(cz, view.zMax));
        const sx = Math.floor(x / step), sy = Math.floor(y / step);
        if (cut) {
          c = 0x1a3f6e;
          hatch = (sx + sy) % 5 === 0 || (sx - sy + 1000) % 5 === 0 ? 0.42 : 0;
        } else if (face === 1) {
          c = 0x1e4677;
          hatch = (sx - sy + 1000) % 4 === 0 ? 0.5 : 0;
        } else if (face === 2) {
          c = 0x204c80;
          hatch = (sx + sy) % 6 === 0 ? 0.4 : 0;
        }
      }
      let col = hatch > 0 ? mix(c, 0x9cc0ea, hatch) : c;
      if (edge[i] === 1) col = ink;
      d[i * 4] = rOf(col);
      d[i * 4 + 1] = gOf(col);
      d[i * 4 + 2] = bOf(col);
      d[i * 4 + 3] = 255;
    }
  }
  labels(ctx, 0xfff3c0, NAVY);
}

/** Lay a drafting grid on the empty paper round the drawing. */
function grid(r: Raster): Raster {
  const step = 16;
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      if (r.get(x, y).a > 0) continue;
      if (x % (step * 5) === 0 || y % (step * 5) === 0) r.set(x, y, 0xa8c8f0, 0.22);
      else if (x % step === 0 || y % step === 0) r.set(x, y, 0xa8c8f0, 0.1);
    }
  }
  return r;
}

export const BLUEPRINT: Look = {
  id: 'blueprint',
  label: 'blueprint',
  geom: (out) => out,
  flat: true,
  post: blueprint,
  finish: (r, g, out) => grid(resample(r, g, out)),
  ghost: { fill: 0xe8f2ff, fillAlpha: 0.06, edge: 0xe8f2ff, edgeAlpha: 0.6, shaft: 0xfff3c0 },
  bg: [NAVY, NAVY],
  ink: 0xfff3c0,
  quantize: true,
};

export const LOOKS: readonly Look[] = [CLASSIC, LANTERN, PAINTERLY, RETRO, FLAT, BLUEPRINT];

// ---------- size ----------

/**
 * At most 256 colours, by median cut over the picture's colours (5 bits a channel), so the PNG is
 * written indexed and stays small.
 */
export function quantize(pic: Picture): Picture {
  const counts = new Map<number, number>();
  const { rgb: px } = pic;
  for (let i = 0; i < px.length; i += 3) {
    const k = (((px[i] as number) >> 3) << 10) | (((px[i + 1] as number) >> 3) << 5) | ((px[i + 2] as number) >> 3);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  if (counts.size <= 256) return pic;
  type Entry = { r: number; g: number; b: number; n: number };
  const all: Entry[] = [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([k, n]) => ({ r: (k >> 10) & 31, g: (k >> 5) & 31, b: k & 31, n }));
  let boxes: Entry[][] = [all];
  while (boxes.length < 256) {
    // Split the box with the widest range that has more than one colour.
    let pick = -1, width = -1, axis: 'r' | 'g' | 'b' = 'r';
    for (let k = 0; k < boxes.length; k += 1) {
      const b = boxes[k] as Entry[];
      if (b.length < 2) continue;
      for (const ax of ['r', 'g', 'b'] as const) {
        let lo = 99, hi = -1;
        for (const e of b) { lo = Math.min(lo, e[ax]); hi = Math.max(hi, e[ax]); }
        if (hi - lo > width) { width = hi - lo; pick = k; axis = ax; }
      }
    }
    if (pick < 0) break;
    const b = (boxes[pick] as Entry[]).slice().sort((p, q) => p[axis] - q[axis]);
    const total = b.reduce((s, e) => s + e.n, 0);
    let acc = 0, cut = 1;
    for (let k = 0; k < b.length - 1; k += 1) {
      acc += b[k]?.n ?? 0;
      if (acc >= total / 2) { cut = k + 1; break; }
    }
    boxes = [...boxes.slice(0, pick), b.slice(0, cut), b.slice(cut), ...boxes.slice(pick + 1)];
  }
  const palette = boxes.map((b) => {
    const n = b.reduce((s, e) => s + e.n, 0);
    return rgb(b.reduce((s, e) => s + e.r * e.n, 0) / n * 8.2, b.reduce((s, e) => s + e.g * e.n, 0) / n * 8.2, b.reduce((s, e) => s + e.b * e.n, 0) / n * 8.2);
  });
  const lut = new Map<number, Rgb>();
  const nearest = (k: number): Rgb => {
    const hit = lut.get(k);
    if (hit !== undefined) return hit;
    const r = ((k >> 10) & 31) * 8.2, g = ((k >> 5) & 31) * 8.2, b = (k & 31) * 8.2;
    let best = 0, bd = Infinity;
    for (const c of palette) {
      const d = (rOf(c) - r) ** 2 + (gOf(c) - g) ** 2 + (bOf(c) - b) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    lut.set(k, best);
    return best;
  };
  const out = new Uint8Array(px.length);
  for (let i = 0; i < px.length; i += 3) {
    const c = nearest((((px[i] as number) >> 3) << 10) | (((px[i + 1] as number) >> 3) << 5) | ((px[i + 2] as number) >> 3));
    out[i] = rOf(c);
    out[i + 1] = gOf(c);
    out[i + 2] = bOf(c);
  }
  return { width: pic.width, height: pic.height, rgb: out };
}
