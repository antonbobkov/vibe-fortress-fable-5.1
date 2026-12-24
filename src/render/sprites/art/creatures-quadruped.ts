/**
 * The quadrupeds' art (23 § Graphical mode › Creatures, The sprite atlas).
 *
 * One four-legged rig (torso, legs, neck, head and muzzle, ears, horns, tail and coat) drawn in
 * profile at whole pixels and re-skinned for every quadruped species by a row of proportions and
 * parts. Its frames are drawn in neutral greys and take the species' colour at draw time
 * (`tint: 'species'`): the brightest pixel is white, so the colour shows exactly on the lit back,
 * and every shade is a share of it. Classic light: the back and the top of every part at 1; the
 * side that faces the viewer at 0.8 when the animal walks toward the lower right (its +v flank) and
 * at 0.6 when it walks toward the upper right (its +u flank); the end that faces the other way at
 * the other light; the underside a step darker; the far legs darker still; and a one-pixel dark
 * outline round it all, with a soft shadow under the feet.
 *
 * Two facings are drawn (the atlas mirrors them): facing 0, toward the lower right, is the front
 * drawing, its face and eye shown; facing 3, toward the upper right, is the back drawing, the body
 * foreshortened, the head farther up and turned away, the rump and the tail nearest. Each adult has
 * idle 2, walk 4, attack 3, hurt 1, lying 1 and asleep 1 frames; the young of the species that breed
 * (`creature-young:<id>`) have idle 2 and walk 4. A frame's size is its size class's, from the row's
 * `size`.
 *
 * Every shape here is drawn by this code for Deepholm; nothing is traced from or modelled on any
 * other game's art. The bear, the boar and the wolf keep the silhouettes T-921's mock gave them.
 */

import { defineSprite, type SpriteDef, type SpriteDrawContext } from '../registry';
import { grey, outline, type Raster } from '../raster';

// ---------- the species ----------

type Ears = 'point' | 'big' | 'round' | 'small' | 'long' | 'tuft' | 'droop' | 'none';
type Horns = 'none' | 'antlers' | 'palmate' | 'reindeer' | 'goat' | 'spike' | 'cattle' | 'ox' | 'yak' | 'tusk' | 'greatTusk' | 'mammoth';
type Tail = 'stub' | 'bushy' | 'brush' | 'hang' | 'thin' | 'thick' | 'horse' | 'tuft' | 'curl' | 'puff' | 'bob' | 'rat' | 'spiked';
type Coat = 'plain' | 'shaggy' | 'fleece' | 'spots' | 'patches' | 'plates' | 'bristle';
type Attack = 'bite' | 'claw' | 'butt' | 'kick';

/**
 * A species' build, in pixels for an animal of size 40 (a sheep, a deer); the rig scales it by the
 * cube root of the row's size over 40, so a mass eight times as great draws twice as long.
 */
export interface QuadrupedBuild {
  readonly id: string;
  /** The `size` the art is drawn for; its size class must be the row's (the test checks). */
  readonly size: number;
  /** Torso length and height, leg length and thickness. */
  readonly len: number;
  readonly body: number;
  readonly leg: number;
  readonly legW: number;
  /** The head's centre from the torso's front top corner: forward and up (down when negative). */
  readonly neck: readonly [number, number];
  /** Head width and height; the muzzle's length beyond the head and its height. */
  readonly head: readonly [number, number];
  readonly muzzle: readonly [number, number];
  readonly ears: Ears;
  readonly horns: Horns;
  readonly tail: Tail;
  readonly coat: Coat;
  readonly attack: Attack;
  /** A hump on the back: its place from the rear (−1) to the front (1), its width and height. */
  readonly hump?: { readonly at: number; readonly w: number; readonly h: number };
  /** A neck that dips forward before it rises (the camel's). */
  readonly swanNeck?: boolean;
  /** The mane along the neck, in a darker shade; the tail too. */
  readonly mane?: boolean;
  /** A dark stripe down the back (a dun's). */
  readonly dorsal?: boolean;
  /** A tuft of beard under the chin. */
  readonly beard?: boolean;
  /** The face's and the legs' shade, when darker than the body (a sheep's face, a fox's socks). */
  readonly face?: number;
  readonly legs?: number;
  /** Dark hooves at the foot of each leg. */
  readonly hooves?: boolean;
  /** Pale claws at the front feet. */
  readonly claws?: boolean;
  /** A dark band from the nose through the eye (the badger's). */
  readonly mask?: boolean;
  /** Teeth along the jaw, and no eye (the blind rockgnaw). */
  readonly teeth?: boolean;
  readonly blind?: boolean;
  /** Moves by hops (the rabbit). */
  readonly hops?: boolean;
  /** Drawn this much longer than its mass gives (T-1567): a great beast, larger than a tile; a rat, enough pixels to read. */
  readonly scale?: number;
}

/** The 27 quadruped species of `creatures.json`, alphabetical. */
export const QUADRUPED_BUILDS: readonly QuadrupedBuild[] = [
  { id: 'badger', size: 15, len: 13, body: 5, leg: 2, legW: 2, neck: [1, -1], head: [4, 4], muzzle: [3, 2], ears: 'round', horns: 'none', tail: 'stub', coat: 'plain', attack: 'bite', mask: true, claws: true, legs: 0.45 },
  { id: 'bear', size: 130, len: 11, body: 5.5, leg: 3, legW: 2, neck: [1.5, -0.5], head: [4, 4], muzzle: [2.5, 2], ears: 'round', horns: 'none', tail: 'stub', coat: 'plain', attack: 'claw', hump: { at: 0.45, w: 5, h: 1.5 }, claws: true },
  { id: 'boar', size: 60, len: 10, body: 5, leg: 2.5, legW: 1.5, neck: [1, -0.5], head: [4, 4], muzzle: [3, 2.5], ears: 'point', horns: 'tusk', tail: 'tuft', coat: 'bristle', attack: 'butt', hooves: true },
  { id: 'camel', size: 110, len: 9, body: 4.5, leg: 6, legW: 1, neck: [3.5, 4.5], head: [3, 2.5], muzzle: [2, 1.5], ears: 'small', horns: 'none', tail: 'tuft', coat: 'plain', attack: 'kick', hump: { at: 0, w: 5, h: 2.5 }, swanNeck: true },
  { id: 'cat', size: 6, len: 11, body: 4.5, leg: 3.5, legW: 1, neck: [1, 1.5], head: [4, 4], muzzle: [1, 1.5], ears: 'point', horns: 'none', tail: 'thin', coat: 'plain', attack: 'claw' },
  { id: 'cave_ox', size: 100, len: 11, body: 6, leg: 3.5, legW: 2, neck: [1, 0], head: [3.5, 3.5], muzzle: [2, 2], ears: 'small', horns: 'ox', tail: 'tuft', coat: 'shaggy', attack: 'butt', hump: { at: 0.5, w: 4, h: 1 }, hooves: true },
  { id: 'cow', size: 90, len: 11, body: 5.5, leg: 4, legW: 1.5, neck: [1, 0.5], head: [3, 3.5], muzzle: [2, 2], ears: 'small', horns: 'cattle', tail: 'tuft', coat: 'patches', attack: 'kick', hooves: true },
  { id: 'deer', size: 40, len: 9, body: 4, leg: 6, legW: 1, neck: [2, 4], head: [3, 3], muzzle: [2, 1.5], ears: 'point', horns: 'antlers', tail: 'puff', coat: 'plain', attack: 'kick', hooves: true },
  { id: 'dog', size: 20, len: 10, body: 4.5, leg: 4, legW: 1, neck: [1.5, 2.5], head: [4, 3.5], muzzle: [2.5, 2], ears: 'point', horns: 'none', tail: 'thin', coat: 'plain', attack: 'bite' },
  { id: 'elk', size: 110, len: 10, body: 5, leg: 6, legW: 1.5, neck: [2, 4], head: [3, 3], muzzle: [2.5, 2], ears: 'point', horns: 'palmate', tail: 'puff', coat: 'plain', attack: 'butt', mane: true, hooves: true },
  { id: 'fox', size: 12, len: 11, body: 4, leg: 3.5, legW: 1, neck: [1.5, 2], head: [4, 3.5], muzzle: [3, 1.5], ears: 'big', horns: 'none', tail: 'brush', coat: 'plain', attack: 'bite', legs: 0.35 },
  { id: 'goat', size: 35, len: 9, body: 4.5, leg: 4.5, legW: 1, neck: [1.5, 3], head: [3, 3], muzzle: [2, 1.5], ears: 'droop', horns: 'goat', tail: 'puff', coat: 'plain', attack: 'butt', beard: true, hooves: true },
  { id: 'horse', size: 110, len: 11, body: 5, leg: 6.5, legW: 1.5, neck: [3, 5], head: [3, 3], muzzle: [3, 2], ears: 'point', horns: 'none', tail: 'horse', coat: 'plain', attack: 'kick', mane: true, hooves: true },
  { id: 'lynx', size: 25, len: 10, body: 4.5, leg: 4.5, legW: 1, neck: [1, 2], head: [4, 4], muzzle: [1.5, 2], ears: 'tuft', horns: 'none', tail: 'bob', coat: 'spots', attack: 'bite' },
  { id: 'mammoth', size: 220, len: 11, body: 7, leg: 4.5, legW: 2.5, neck: [1, 1], head: [5, 5], muzzle: [1, 3], ears: 'small', horns: 'mammoth', tail: 'stub', coat: 'shaggy', attack: 'butt', hump: { at: 0.6, w: 5, h: 2 } },
  { id: 'mole_hound', size: 30, len: 12, body: 4.5, leg: 3, legW: 1.5, neck: [1.5, 1], head: [4, 3], muzzle: [4, 1.5], ears: 'small', horns: 'none', tail: 'rat', coat: 'plain', attack: 'bite', claws: true },
  { id: 'mountain_goat', size: 40, len: 9, body: 5, leg: 4, legW: 1.5, neck: [1.5, 3], head: [3, 3.5], muzzle: [2, 1.5], ears: 'small', horns: 'spike', tail: 'puff', coat: 'shaggy', attack: 'butt', beard: true, hooves: true },
  { id: 'mule', size: 90, len: 10, body: 5, leg: 5.5, legW: 1.5, neck: [2.5, 4], head: [3, 3], muzzle: [3, 2], ears: 'long', horns: 'none', tail: 'tuft', coat: 'plain', attack: 'kick', mane: true, hooves: true },
  { id: 'pig', size: 55, len: 10, body: 6, leg: 2, legW: 1.5, neck: [0.5, 0], head: [4, 4], muzzle: [2, 2], ears: 'droop', horns: 'none', tail: 'curl', coat: 'plain', attack: 'bite', hooves: true },
  { id: 'rabbit', size: 8, len: 8, body: 5, leg: 2, legW: 1.5, neck: [0.5, 2.5], head: [4, 3.5], muzzle: [1, 1.5], ears: 'long', horns: 'none', tail: 'puff', coat: 'plain', attack: 'bite', hops: true },
  { id: 'reindeer', size: 70, len: 9.5, body: 5, leg: 5, legW: 1.5, neck: [2, 3.5], head: [3, 3], muzzle: [2.5, 1.5], ears: 'small', horns: 'reindeer', tail: 'puff', coat: 'plain', attack: 'butt', hooves: true },
  { id: 'rockgnaw', size: 120, len: 11, body: 6, leg: 3, legW: 2.5, neck: [1, -1.5], head: [5, 4], muzzle: [3, 3], ears: 'none', horns: 'none', tail: 'spiked', coat: 'plates', attack: 'bite', hump: { at: 0.3, w: 6, h: 1.5 }, teeth: true, blind: true, claws: true },
  { id: 'sheep', size: 40, len: 9, body: 5.5, leg: 3, legW: 1, neck: [1, 1.5], head: [3, 3], muzzle: [1.5, 2], ears: 'droop', horns: 'none', tail: 'puff', coat: 'fleece', attack: 'butt', face: 0.4, legs: 0.4 },
  { id: 'snow_leopard', size: 45, len: 11, body: 4, leg: 3.5, legW: 1.5, neck: [1, 1.5], head: [4, 3.5], muzzle: [1.5, 2], ears: 'round', horns: 'none', tail: 'thick', coat: 'spots', attack: 'claw' },
  { id: 'wild_horse', size: 110, len: 10.5, body: 5.5, leg: 5.5, legW: 1.5, neck: [2.5, 4], head: [3, 3], muzzle: [3, 2], ears: 'point', horns: 'none', tail: 'horse', coat: 'plain', attack: 'kick', mane: true, dorsal: true, hooves: true, legs: 0.5 },
  { id: 'wolf', size: 35, len: 11, body: 4.5, leg: 5, legW: 1, neck: [2, 2.5], head: [4, 3.5], muzzle: [3, 1.5], ears: 'point', horns: 'none', tail: 'bushy', coat: 'plain', attack: 'bite' },
  { id: 'yak', size: 120, len: 11, body: 6, leg: 3, legW: 2, neck: [1, -0.5], head: [3.5, 3.5], muzzle: [1.5, 2], ears: 'small', horns: 'yak', tail: 'hang', coat: 'shaggy', attack: 'butt', hump: { at: 0.45, w: 5, h: 1.5 }, hooves: true },
  // T-1567.
  { id: 'iron_boar', size: 200, scale: 1.5, len: 10, body: 6, leg: 2.6, legW: 2, neck: [0.6, -0.8], head: [4.6, 4.4], muzzle: [3, 2.6], ears: 'point', horns: 'greatTusk', tail: 'tuft', coat: 'plates', attack: 'butt', hump: { at: 0.4, w: 6, h: 1.6 }, hooves: true, legs: 0.6 },
  { id: 'iron_boar-mass', size: 200, len: 10, body: 6, leg: 2.6, legW: 2, neck: [0.6, -0.8], head: [4.6, 4.4], muzzle: [3, 2.6], ears: 'point', horns: 'greatTusk', tail: 'tuft', coat: 'plates', attack: 'butt', hump: { at: 0.4, w: 6, h: 1.6 }, hooves: true, legs: 0.6 },
  { id: 'iron_boar-tower', size: 200, scale: 2, len: 10, body: 6, leg: 2.6, legW: 2, neck: [0.6, -0.8], head: [4.6, 4.4], muzzle: [3, 2.6], ears: 'point', horns: 'greatTusk', tail: 'tuft', coat: 'plates', attack: 'butt', hump: { at: 0.4, w: 6, h: 1.6 }, hooves: true, legs: 0.6 },
  { id: 'iron_boar-bristle', size: 200, scale: 1.5, len: 11, body: 5.4, leg: 3, legW: 1.6, neck: [1, -0.5], head: [4.2, 4], muzzle: [3, 2.4], ears: 'point', horns: 'greatTusk', tail: 'tuft', coat: 'bristle', attack: 'butt', hooves: true },
  { id: 'black_hound', size: 155, scale: 1.3, len: 12, body: 4.5, leg: 6, legW: 1.2, neck: [2.4, 2.6], head: [4.2, 3.6], muzzle: [3.4, 1.8], ears: 'point', horns: 'none', tail: 'thin', coat: 'shaggy', attack: 'bite', teeth: true },
  { id: 'rat', size: 2, scale: 1.65, len: 9, body: 4, leg: 1.4, legW: 1, neck: [0.8, -0.4], head: [3.6, 3.2], muzzle: [2.4, 1.4], ears: 'round', horns: 'none', tail: 'rat', coat: 'plain', attack: 'bite' },
];

/** The quadrupeds that breed (a `breeding` block in their row): their young are drawn too. */
export const QUADRUPED_YOUNG: readonly string[] = ['camel', 'cat', 'cow', 'dog', 'goat', 'horse', 'pig', 'reindeer', 'sheep', 'yak'];

/** The young's size, as a share of the adult's linear size. */
const YOUNG_SCALE = 0.6;

/** An adult's animations and their frames (`ASSETS.md` § Assumptions). */
export const ADULT_FRAMES: Readonly<Record<string, number>> = Object.freeze({ idle: 2, walk: 4, attack: 3, hurt: 1, lying: 1, asleep: 1 });

/** A young animal's: idle and walk only. */
export const YOUNG_FRAMES: Readonly<Record<string, number>> = Object.freeze({ idle: 2, walk: 4 });

// ---------- size classes and frames ----------

/** A size class: its upper bound on `size`, its frame and the tile's top centre in it. */
export interface QuadrupedClass {
  readonly name: 'tiny' | 'small' | 'medium' | 'large' | 'huge';
  readonly maxSize: number;
  readonly w: number;
  readonly h: number;
  readonly anchor: { readonly x: number; readonly y: number };
}

export const QUADRUPED_CLASSES: readonly QuadrupedClass[] = [
  { name: 'tiny', maxSize: 10, w: 24, h: 20, anchor: { x: 12, y: 16 } },
  { name: 'small', maxSize: 30, w: 34, h: 26, anchor: { x: 17, y: 22 } },
  { name: 'medium', maxSize: 70, w: 38, h: 34, anchor: { x: 19, y: 30 } },
  { name: 'large', maxSize: 150, w: 48, h: 40, anchor: { x: 24, y: 36 } },
  { name: 'huge', maxSize: Infinity, w: 60, h: 48, anchor: { x: 30, y: 44 } },
];

/** T-1567: the frame of a great beast, drawn larger than a tile. */
export const GREAT_FRAME: QuadrupedClass = { name: 'huge', maxSize: Infinity, w: 104, h: 84, anchor: { x: 52, y: 74 } };

/** The size class of a row's `size`. */
export function quadrupedClass(size: number): QuadrupedClass {
  return QUADRUPED_CLASSES.find((c) => size <= c.maxSize) as QuadrupedClass;
}

/** The size a young animal is drawn as: a share of the adult's linear size, so its cube of the mass. */
export function youngSize(size: number): number {
  return size * YOUNG_SCALE ** 3;
}

// ---------- the pixel sheet ----------

/** Greys as light levels: 1 is white, the species' colour exactly. */
const DARK = 0.12;
const EYE = 0.08;
const NOSE = 0.22;
const HOOF = 0.25;

/** A frame's pixels as light levels (−1 empty) while the rig lays its parts. */
class Sheet {
  readonly v: Float32Array;

  constructor(readonly w: number, readonly h: number) {
    this.v = new Float32Array(w * h).fill(-1);
  }

  set(x: number, y: number, light: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.v[y * this.w + x] = light;
  }

  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && (this.v[y * this.w + x] as number) >= 0;
  }

  get(x: number, y: number): number {
    return this.has(x, y) ? (this.v[y * this.w + x] as number) : -1;
  }

  mask(): Mask {
    return new Mask(this.w, this.h);
  }
}

/** A part's pixels before they are lit. */
class Mask {
  readonly m: Uint8Array;

  constructor(readonly w: number, readonly h: number) {
    this.m = new Uint8Array(w * h);
  }

  set(x: number, y: number): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.m[y * this.w + x] = 1;
  }

  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.m[y * this.w + x] === 1;
  }

  clear(x: number, y: number): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.m[y * this.w + x] = 0;
  }

  /** A rectangle, inclusive, its corners rounded by `r` px. */
  box(x0: number, y0: number, x1: number, y1: number, r = 0): void {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = x < x0 + r ? x0 + r - x : x > x1 - r ? x - (x1 - r) : 0;
        const dy = y < y0 + r ? y0 + r - y : y > y1 - r ? y - (y1 - r) : 0;
        if (dx * dx + dy * dy > r * r + r * 0.8) continue;
        this.set(x, y);
      }
    }
  }

  /** An ellipse round a pixel-centre point. */
  ellipse(cx: number, cy: number, rx: number, ry: number): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const a = (x - cx) / Math.max(rx, 0.5);
        const b = (y - cy) / Math.max(ry, 0.5);
        if (a * a + b * b <= 1.05) this.set(x, y);
      }
    }
  }

  /** A line of square pixels `w` wide (Bresenham, the brush to the right and below). */
  line(x0: number, y0: number, x1: number, y1: number, w = 1): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      for (let j = 0; j < w; j += 1) for (let i = 0; i < w; i += 1) this.set(x0 + i, y0 + j);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** A polyline through points. */
  path(points: readonly (readonly [number, number])[], w = 1): void {
    for (let k = 1; k < points.length; k += 1) {
      const a = points[k - 1] as readonly [number, number];
      const b = points[k] as readonly [number, number];
      this.line(a[0], a[1], b[0], b[1], w);
    }
    const p = points[0];
    if (points.length === 1 && p !== undefined) this.line(p[0], p[1], p[0], p[1], w);
  }
}

/** How a part is lit. */
interface Light {
  /** The flank's light, the side toward the viewer. */
  readonly flank: number;
  /** How many rows of the top are the lit back (0: none). */
  readonly band: number;
  /** The light of the end that faces along the walk (+1, the head's end) or back (−1), and how deep it is. */
  readonly end?: { readonly side: 1 | -1; readonly light: number; readonly depth: number } | undefined;
  /** The whole part's shade (a dark face, dark legs). */
  readonly tone?: number;
}

/** Lay a part: its top rows lit at 1, its end at its light, its underside a step darker, the rest its flank. */
function lay(s: Sheet, m: Mask, l: Light): void {
  const tone = l.tone ?? 1;
  for (let y = 0; y < m.h; y += 1) {
    for (let x = 0; x < m.w; x += 1) {
      if (!m.has(x, y)) continue;
      let light = l.flank;
      let top = false;
      for (let k = 1; k <= l.band; k += 1) if (!m.has(x, y - k)) top = true;
      let end = false;
      if (l.end !== undefined) for (let k = 1; k <= l.end.depth; k += 1) if (!m.has(x + l.end.side * k, y)) end = true;
      if (top) light = 1;
      else if (end && l.end !== undefined) light = l.end.light;
      else if (!m.has(x, y + 1)) light = l.flank * 0.8;
      s.set(x, y, light * tone);
    }
  }
}

// ---------- poses ----------

interface LegPose {
  /** The foot's offset along the walk. */
  readonly dx: number;
  /** How far the foot is lifted. */
  readonly lift: number;
}

interface Pose {
  readonly kind: 'stand' | 'lying' | 'asleep';
  readonly body: readonly [number, number];
  readonly head: readonly [number, number];
  /** Front near, front far, hind near, hind far. */
  readonly legs: readonly [LegPose, LegPose, LegPose, LegPose];
  readonly mouth: boolean;
  readonly eyeShut: boolean;
  readonly tail: number;
  /** The near front leg raised and reaching forward (a swipe). */
  readonly swipe: boolean;
}

const STILL: LegPose = { dx: 0, lift: 0 };

function poseOf(b: QuadrupedBuild, anim: string, frame: number, legH: number): Pose {
  const base: Pose = { kind: 'stand', body: [0, 0], head: [0, 0], legs: [STILL, STILL, STILL, STILL], mouth: false, eyeShut: false, tail: 0, swipe: false };
  const a = Math.max(1, Math.round(legH * 0.4));
  switch (anim) {
    case 'idle':
      return frame === 1 ? { ...base, head: [0, 1], tail: 1 } : base;
    case 'walk': {
      if (b.hops === true) {
        const hop: readonly Pose[] = [
          { ...base, body: [0, 1], legs: [{ dx: 1, lift: 0 }, { dx: 1, lift: 0 }, { dx: -1, lift: 0 }, { dx: -1, lift: 0 }] },
          { ...base, body: [1, -2], head: [0, -1], legs: [{ dx: 2, lift: 0 }, { dx: 2, lift: 0 }, { dx: -2, lift: 0 }, { dx: -2, lift: 0 }], tail: 1 },
          { ...base, body: [1, -1], legs: [{ dx: 1, lift: 0 }, { dx: 1, lift: 0 }, { dx: -1, lift: 1 }, { dx: -1, lift: 1 }] },
          base,
        ];
        return hop[frame % 4] as Pose;
      }
      const swing = [0, a, 0, -a][frame % 4] as number;
      const bob = frame % 2 === 1 && legH >= 3 ? 1 : 0;
      const liftA = frame === 0 ? 1 : 0;
      const liftB = frame === 2 ? 1 : 0;
      return {
        ...base,
        body: [0, bob],
        head: [0, bob],
        legs: [{ dx: swing, lift: liftA }, { dx: -swing, lift: liftB }, { dx: -swing, lift: liftB }, { dx: swing, lift: liftA }],
        tail: frame % 2,
      };
    }
    case 'attack': {
      if (frame === 0) {
        if (b.attack === 'kick') return { ...base, head: [0, 1], legs: [{ dx: 1, lift: 0 }, { dx: 1, lift: 0 }, STILL, STILL] };
        return { ...base, body: [-1, 0], head: [-1, -1], legs: [{ dx: 1, lift: 0 }, STILL, { dx: -1, lift: 0 }, STILL] };
      }
      if (frame === 1) {
        switch (b.attack) {
          case 'bite':
            return { ...base, body: [1, 0], head: [2, 1], mouth: true, legs: [{ dx: a, lift: 0 }, { dx: 1, lift: 0 }, { dx: -1, lift: 0 }, STILL] };
          case 'butt':
            return { ...base, body: [1, 0], head: [2, 2], legs: [{ dx: a, lift: 0 }, { dx: 1, lift: 0 }, { dx: -a, lift: 0 }, { dx: -1, lift: 0 }] };
          case 'claw':
            return { ...base, body: [0, -1], head: [1, -1], mouth: true, swipe: true, legs: [STILL, { dx: 1, lift: 0 }, { dx: -1, lift: 0 }, STILL] };
          case 'kick':
            return { ...base, body: [1, 0], head: [1, 2], legs: [{ dx: 1, lift: 0 }, { dx: 1, lift: 0 }, { dx: -a - 2, lift: 2 }, { dx: -a - 1, lift: 2 }], tail: 1 };
        }
      }
      return { ...base, head: [1, 0], legs: [{ dx: 1, lift: 0 }, STILL, STILL, STILL] };
    }
    case 'hurt':
      return { ...base, body: [-1, 0], head: [-1, -1], mouth: true, eyeShut: true, tail: -1, legs: [{ dx: 1, lift: 0 }, STILL, { dx: -1, lift: 0 }, STILL] };
    case 'lying':
      return { ...base, kind: 'lying', eyeShut: true };
    case 'asleep':
      return { ...base, kind: 'asleep', eyeShut: true };
    default:
      return base;
  }
}

// ---------- the rig ----------

/** The drawing's lights: the front drawing faces the viewer with its +v flank, the back one with its +u flank. */
interface Lights {
  readonly front: boolean;
  readonly flank: number;
  readonly far: number;
}

const FRONT_LIGHTS: Lights = { front: true, flank: 0.8, far: 0.52 };
const BACK_LIGHTS: Lights = { front: false, flank: 0.6, far: 0.42 };

/** Round a scaled length, never below `min`. */
const px = (v: number, s: number, min = 1): number => Math.max(min, Math.round(v * s));

/**
 * Draw one frame of a build into a raster: the parts back to front, the details, then the outline
 * and the shadow.
 */
export function drawQuadruped(r: Raster, b: QuadrupedBuild, young: boolean, ctx: Pick<SpriteDrawContext, 'facing' | 'anim' | 'frame'>, anchor: { readonly x: number; readonly y: number }): void {
  const lights = ctx.facing === 3 ? BACK_LIGHTS : FRONT_LIGHTS;
  const s = Math.cbrt((young ? youngSize(b.size) : b.size) / 40) * (b.scale ?? 1);
  const sheet = new Sheet(r.width, r.height);
  const G = anchor.y;

  // Proportions: a young animal has a bigger head and longer legs for its size, and no horns yet.
  const headK = young ? 1.3 : 1;
  const legK = young ? 1.15 : 1;
  const foreshorten = lights.front ? 1 : 0.8;
  const L = px(b.len * foreshorten, s, 5);
  const H = px(b.body, s, 3);
  const legH0 = px(b.leg * legK, s, 1);
  const legW = Math.max(1, Math.round(b.legW * Math.min(s, 1.3)));
  const hw = px(b.head[0] * headK * (lights.front ? 1 : 0.9), s, 3);
  const hh = px(b.head[1] * headK, s, 2);
  const mlen = Math.max(lights.front ? 1 : 0, Math.round(b.muzzle[0] * s * (young ? 0.8 : 1)) - (lights.front ? 0 : 1));
  const mh = Math.min(hh, px(b.muzzle[1], s, 1));
  const pose = poseOf(b, ctx.anim, ctx.frame, legH0);

  // The torso: centred so the whole animal sits over the tile's centre.
  const reach = (b.neck[0] * s + hw / 2 + mlen - 1.5 * s) / 2;
  // Lying down, the head lies forward along the ground: the body moves back to keep it centred.
  const settle = pose.kind === 'stand' ? 0 : Math.ceil(hw / 2);
  const x0 = anchor.x - Math.floor(L / 2) - Math.round(reach) + pose.body[0] - settle;
  const x1 = x0 + L - 1;
  const lying = pose.kind !== 'stand';
  const legH = lying ? 0 : legH0;
  const bottom = (pose.kind === 'lying' ? G - 1 : pose.kind === 'asleep' ? G : G - legH) + (lying ? 0 : pose.body[1]);
  const Hd = pose.kind === 'lying' ? Math.max(2, H - 1) : H;
  const top = bottom - Hd + 1;

  // The head's place.
  let hx = x1 + Math.round(b.neck[0] * s) + pose.head[0];
  let hy = top - Math.round(b.neck[1] * s) + pose.head[1] + (lights.front ? 0 : -1);
  if (pose.kind === 'asleep') {
    hx = x1 + Math.ceil(hw / 2);
    hy = G - Math.floor(hh / 2);
  } else if (pose.kind === 'lying') {
    hx = x1 + Math.ceil(hw / 2) + 1;
    hy = G - Math.floor((hh - 1) / 2);
  }
  const hx0 = hx - Math.floor(hw / 2);
  const hy0 = hy - Math.floor(hh / 2);
  const hx1 = hx0 + hw - 1;
  const hy1 = hy0 + hh - 1;

  const legTone = b.legs ?? 1;
  const faceTone = b.face ?? 1;
  const nearLight: Light = { flank: lights.flank, band: 0, tone: legTone };
  const farLight: Light = { flank: lights.far, band: 0, tone: legTone };
  const bodyLight: Light = {
    flank: lights.flank,
    band: pose.kind === 'lying' ? 0 : Math.max(1, Math.round(Hd * 0.3)),
    end: lights.front ? { side: 1, light: 0.6, depth: s >= 1 ? 2 : 1 } : { side: -1, light: 0.8, depth: s >= 1 ? 2 : 1 },
  };

  // The legs: hips just inside the torso, feet on the ground.
  const inset = Math.max(1, Math.round(L * 0.12));
  const gap = legW + (s >= 1.2 ? 1 : 1);
  const hips: readonly (readonly [number, boolean])[] = [
    [x1 - inset - legW + 1, false],
    [x1 - inset - legW + 1 + gap, true],
    [x0 + inset, false],
    [x0 + inset + gap, true],
  ];
  const legMask = (k: number): Mask => {
    const m = sheet.mask();
    const [hipX, far] = hips[k] as readonly [number, boolean];
    const lp = pose.legs[k] as LegPose;
    if (pose.kind === 'asleep') {
      // Tucked: only the front paws show, laid forward on the ground.
      if (k <= 1) m.line(hipX, G, hipX + 1 + (far ? 1 : 0), G, 1);
      return m;
    }
    if (pose.kind === 'lying') {
      // On its side: the legs stick out stiffly, forward and toward the viewer.
      const reachX = Math.max(2, Math.round(legH0 * 0.8)) - (far ? 1 : 0);
      m.line(hipX, bottom - (far ? 1 : 0), hipX + reachX, G + 2 - Math.min(legW, 2), Math.min(legW, 2));
      return m;
    }
    if (k === 0 && pose.swipe) {
      // The near foreleg raised and reaching forward.
      m.line(hipX, bottom - 1, hipX + Math.max(2, legH0 - 1), bottom - Math.max(1, Math.round(legH0 / 2)), legW);
      return m;
    }
    const footY = G - lp.lift;
    for (let y = bottom; y <= footY; y += 1) {
      const t = footY === bottom ? 1 : (y - bottom) / (footY - bottom);
      const x = hipX + Math.round(lp.dx * t);
      for (let i = 0; i < legW; i += 1) m.set(x + i, y);
    }
    return m;
  };
  const legDetails = (k: number): void => {
    if (pose.kind !== 'stand' || (k === 0 && pose.swipe)) return;
    const [hipX] = hips[k] as readonly [number, boolean];
    const lp = pose.legs[k] as LegPose;
    const footY = G - lp.lift;
    const fx = hipX + lp.dx;
    if (b.hooves === true && legH >= 2) for (let i = 0; i < legW; i += 1) sheet.set(fx + i, footY, HOOF);
    if (b.claws === true && k <= 1 && lights.front) sheet.set(fx + legW, footY, 1);
  };

  // The neck and head masks.
  const neckMask = sheet.mask();
  const nw = Math.max(1, Math.round(Hd * (b.swanNeck === true ? 0.35 : 0.55)));
  if (pose.kind === 'stand') {
    const nx = x1 - nw;
    const ny = top + Math.floor(Hd / 4);
    if (b.swanNeck === true) neckMask.path([[nx, ny + 1], [x1 + Math.round(1.5 * s), top], [hx - 1, hy0 + 1], [hx - 1, hy]], nw + 1);
    else neckMask.path([[nx, ny], [hx - Math.floor(nw / 2) - 1, hy - Math.floor(nw / 2)]], nw + 1);
  } else {
    neckMask.line(x1 - 1, top + 1, hx0, hy0 + 1, Math.max(1, nw));
  }
  const headMask = sheet.mask();
  headMask.box(hx0, hy0, hx1, hy1, hw >= 4 && hh >= 4 ? 1 : 0);
  if (mlen > 0) headMask.box(hx1, hy1 - mh + 1 + (pose.mouth ? 0 : 0), hx1 + mlen, hy1, mh >= 2 ? 1 : 0);
  if (pose.mouth && mlen > 0) {
    // The jaw dropped a pixel.
    for (let x = hx1; x <= hx1 + mlen; x += 1) headMask.set(x, hy1 + 1);
  }
  const headLight: Light = { flank: lights.flank, band: 1, end: lights.front ? { side: 1, light: 0.6, depth: 1 } : undefined, tone: faceTone };

  const torso = sheet.mask();
  torso.box(x0, top, x1, bottom, Math.min(2, Math.floor(Hd / 2)));
  if (b.hump !== undefined && !young) {
    const cx = (x0 + x1) / 2 + (b.hump.at * L) / 2;
    torso.ellipse(cx, top + 0.5, (b.hump.w * s * foreshorten) / 2, b.hump.h * s);
  } else if (b.hump !== undefined && young) {
    torso.ellipse((x0 + x1) / 2 + (b.hump.at * L) / 2, top + 0.5, (b.hump.w * s) / 3, (b.hump.h * s) / 2);
  }
  if (b.coat === 'fleece') {
    for (let x = x0; x <= x1; x += 2) torso.ellipse(x + 0.5, top + 0.5, 1, 1);
    torso.ellipse(x0, (top + bottom) / 2, 1.2, (Hd - 1) / 2);
    torso.ellipse(x1, (top + bottom) / 2, 1.2, (Hd - 1) / 2);
  }
  if (b.coat === 'shaggy' && pose.kind === 'stand') {
    // A fringe hanging below the belly.
    const fringe = Math.max(1, Math.round(s * (b.id === 'yak' ? 2.2 : 1.2)));
    for (let x = x0 + 1; x <= x1 - 1; x += 1) {
      const n = ((x - x0) * 7) % 3 === 0 ? fringe - 1 : fringe;
      for (let k = 1; k <= n; k += 1) torso.set(x, bottom + k);
    }
  }

  // Back to front: the far legs; in the back drawing, the neck and head (they lie beyond the torso);
  // the torso; the near legs; in the front drawing, the neck and head; the tail nearest in the back.
  if (pose.kind !== 'lying') {
    lay(sheet, legMask(1), farLight);
    lay(sheet, legMask(3), farLight);
    legDetails(1);
    legDetails(3);
  }
  const drawHead = (): void => {
    lay(sheet, neckMask, { flank: lights.flank, band: 1, tone: 1 });
    if (b.mane === true && pose.kind === 'stand') {
      for (let y = 0; y < sheet.h; y += 1) {
        for (let x = 0; x < sheet.w; x += 1) {
          if (neckMask.has(x, y) && !neckMask.has(x, y - 1) && !headMask.has(x, y)) {
            sheet.set(x, y, 0.3);
            if (s >= 1.2) sheet.set(x - 1, y, 0.3);
          }
        }
      }
    }
    lay(sheet, headMask, headLight);
    ears();
    horns();
    face();
  };
  const ears = (): void => {
    const m = sheet.mask();
    const ex = hx0 + Math.max(0, Math.floor(hw * 0.25));
    const ey = hy0 - 1;
    const tall = Math.max(1, Math.round(s * 1.6));
    if (pose.kind === 'lying') return;
    switch (b.ears) {
      case 'point':
        m.line(ex, ey, ex, ey - tall + 1);
        if (s >= 1.1) m.set(ex + 1, ey);
        break;
      case 'big':
        m.line(ex, ey, ex, ey - tall);
        m.line(ex + 1, ey, ex + 1, ey - tall + 1);
        break;
      case 'tuft':
        m.line(ex, ey, ex, ey - tall + 1);
        break;
      case 'round':
        m.set(ex, ey);
        if (s >= 1.2) m.set(ex + 1, ey);
        break;
      case 'small':
        m.set(ex - 1, ey + 1);
        if (s >= 1.2) m.set(ex - 2, ey + 1);
        break;
      case 'long': {
        const n = Math.max(2, Math.round((b.id === 'rabbit' ? 4.5 : 2.2) * Math.max(s, 0.9)));
        m.line(ex, ey, ex - 1, ey - n + 1);
        if (b.id === 'rabbit' && pose.kind === 'stand') m.line(ex + 1, ey, ex, ey - n + 2);
        break;
      }
      case 'droop':
        m.line(hx0, hy0 + 1, hx0 - 1, hy0 + Math.max(2, Math.round(2 * s)));
        break;
      case 'none':
        break;
    }
    lay(sheet, m, { flank: lights.flank * faceTone, band: 1 });
    if (b.ears === 'tuft') sheet.set(ex, ey - tall, DARK);
  };
  const horns = (): void => {
    if (young || b.horns === 'none') return;
    const m = sheet.mask();
    const k = (v: number): number => Math.round(v * Math.max(s, 0.8));
    const bx = hx0 + Math.floor(hw / 2);
    const by = hy0 - 1;
    let light = 1;
    let w = 1;
    switch (b.horns) {
      case 'antlers':
        m.path([[bx, by], [bx - k(1), by - k(2)], [bx - k(1), by - k(4)]]);
        m.path([[bx - k(1), by - k(2)], [bx + k(1), by - k(3)]]);
        break;
      case 'palmate':
        m.path([[bx, by], [bx - k(1), by - k(2)]]);
        m.path([[bx - k(4), by - k(3)], [bx + k(1), by - k(3)]], 1);
        m.path([[bx - k(4), by - k(4)], [bx - k(1), by - k(4)]]);
        for (const t of [-4, -2, 0, 1]) m.set(bx + k(t), by - k(4) - 1);
        break;
      case 'reindeer':
        m.path([[bx, by], [bx - k(2), by - k(2)], [bx - k(2), by - k(4)], [bx - k(1), by - k(6)], [bx + k(1), by - k(6)]]);
        m.path([[bx - k(2), by - k(3)], [bx - k(3), by - k(4)]]);
        m.path([[bx, by - 1], [bx + k(1), by - k(1) - 1]]);
        break;
      case 'goat':
        m.path([[bx, by], [bx - k(1), by - k(2)], [bx - k(3), by - k(2)], [bx - k(4), by]]);
        light = 0.75;
        break;
      case 'spike':
        m.path([[bx, by], [bx - k(1), by - k(2)]]);
        light = DARK / 0.8;
        break;
      case 'cattle':
        m.path([[bx, by], [bx + k(1), by - k(1)]]);
        break;
      case 'ox':
        m.path([[bx - 1, by], [bx + k(1), by - k(1)], [bx + k(3), by - k(1)], [bx + k(4), by - k(2)]]);
        break;
      case 'yak':
        m.path([[bx, by], [bx - k(1), by - k(1)], [bx - k(1), by - k(2)], [bx, by - k(3)]]);
        break;
      case 'tusk': {
        if (mlen <= 0 || !lights.front) return;
        const tx = hx1 + Math.max(0, mlen - 1);
        m.path([[tx, hy1], [tx, hy1 - k(1)], [tx - 1, hy1 - k(2)]]);
        break;
      }
      case 'greatTusk': {
        // T-1567: two pairs, the lower swept up past the snout.
        if (mlen <= 0 || !lights.front) return;
        const tx = hx1 + Math.max(0, mlen - k(1));
        m.path([[tx - k(1), hy1], [tx + k(1), hy1 + 1], [tx + k(2), hy1 - k(1)], [tx + k(2), hy1 - k(3)]], s >= 1.6 ? 2 : 1);
        m.path([[tx - k(2), hy1 - 1], [tx - k(2), hy1 - k(2) - 1]], s >= 1.6 ? 2 : 1);
        break;
      }
      case 'mammoth': {
        // The trunk hangs from the face; the tusks sweep forward and up.
        const t = sheet.mask();
        const tx = hx1 + mlen;
        const low = pose.kind === 'stand' ? Math.min(G - 2, hy1 + k(5)) : G - 1;
        if (pose.kind === 'stand') t.path([[tx, hy1 - 1], [tx + 1, hy1 + k(2)], [tx + 1, low - 1], [tx + 2, low]], 2);
        else t.path([[tx, hy1 - 2], [tx + k(2), hy1 - 2], [tx + k(3), low]], 2);
        lay(sheet, t, { flank: lights.flank, band: 0, end: lights.front ? { side: 1, light: 0.6, depth: 1 } : undefined });
        w = s >= 1.6 ? 2 : 1;
        if (pose.kind === 'stand') m.path([[hx1 - 1, hy1], [hx1 + k(2), hy1 + k(3)], [hx1 + k(4), hy1 + k(3)], [hx1 + k(6), hy1 + k(1)]], w);
        else m.path([[hx1 - 1, hy1 - 2], [hx1 + k(4), hy1 - 2], [hx1 + k(5), hy1 - k(1) - 2]], w);
        break;
      }
    }
    for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.has(x, y)) sheet.set(x, y, Math.min(1, light * (m.has(x, y - 1) ? 0.85 : 1)));
  };
  const face = (): void => {
    if (!lights.front) return;
    const ex = hx0 + Math.max(1, Math.round(hw * 0.55));
    const ey = hy0 + Math.max(0, Math.round((hh - 1) * 0.3));
    if (b.mask === true) for (let x = hx0; x <= hx1 + mlen; x += 1) sheet.set(x, ey, DARK + 0.1);
    if (b.blind !== true) {
      if (pose.eyeShut) {
        sheet.set(ex, ey, DARK);
        sheet.set(ex - 1, ey, DARK);
      } else sheet.set(ex, ey, EYE);
    }
    if (mlen > 0) sheet.set(hx1 + mlen, hy1 - mh + 1, NOSE * faceTone);
    if (pose.mouth && mlen > 0) for (let x = hx1; x <= hx1 + mlen; x += 1) sheet.set(x, hy1, DARK);
    if (b.teeth === true && mlen > 1) {
      for (let x = hx1; x < hx1 + mlen; x += 2) sheet.set(x, pose.mouth ? hy1 + 1 : hy1, 1);
      sheet.set(hx1 + mlen, hy1 - 1, 1);
    }
    if (b.beard === true && pose.kind === 'stand') {
      sheet.set(hx1, hy1 + 1, DARK + 0.2);
      sheet.set(hx1, hy1 + 2, DARK + 0.2);
    }
  };
  const tail = (): void => {
    const m = sheet.mask();
    const tx = x0 - 1;
    const ty = top + 1;
    const k = (v: number): number => Math.round(v * Math.max(s, 0.7) * (young ? 0.6 : 1));
    const sw = pose.tail;
    let tone = 1;
    let w = 1;
    const ground = pose.kind !== 'stand';
    switch (b.tail) {
      case 'stub':
        m.set(tx, ty);
        break;
      case 'bob':
        m.path([[tx, ty], [tx - k(1), ty - 1]]);
        break;
      case 'puff':
        m.ellipse(tx, ty, Math.max(1, 0.8 * s), Math.max(1, 0.8 * s));
        break;
      case 'bushy':
        w = s >= 0.9 ? 2 : 1;
        if (ground) m.path([[tx, ty + 1], [tx - k(5), G - 1]], w);
        else m.path([[tx, ty], [tx - k(2), ty + k(2) + sw], [tx - k(3), ty + k(5) + sw]], w);
        break;
      case 'brush':
        w = 2;
        if (ground) m.path([[tx, ty + 1], [tx - k(6), G - 1]], w);
        else m.path([[tx, ty], [tx - k(3), ty + k(1) + sw], [tx - k(6), ty + k(1) + sw]], w);
        break;
      case 'hang':
        w = 2;
        if (ground) m.path([[tx, ty + 1], [tx - k(5), G - 1]], w);
        else m.path([[tx, ty], [tx - k(1) - sw, ty + k(2)], [tx - k(1) - sw, ty + k(5)]], w);
        break;
      case 'thin':
        if (ground) m.path([[tx, ty + 1], [tx - k(4), G]]);
        else m.path([[tx, ty], [tx - k(1), ty - k(1)], [tx - k(2) - sw, ty - k(3)]]);
        break;
      case 'thick':
        w = 2;
        if (ground) m.path([[tx, ty + 1], [tx - k(7), G - 1]], w);
        else m.path([[tx, ty], [tx - k(2), ty + k(3)], [tx - k(5), ty + k(4)], [tx - k(7), ty + k(2) + sw]], w);
        break;
      case 'horse':
        w = s >= 1.2 ? 2 : 1;
        tone = b.mane === true ? 0.3 : 1;
        if (ground) m.path([[tx, ty], [tx - k(5), G - 1]], w);
        else m.path([[tx, ty], [tx - k(1) - sw, ty + k(2)], [tx - k(1) - sw, ty + k(6)]], w);
        break;
      case 'tuft':
        if (ground) m.path([[tx, ty + 1], [tx - k(4), G]]);
        else m.path([[tx, ty], [tx - sw, ty + k(4)]]);
        break;
      case 'curl':
        m.path([[tx, ty], [tx - 1, ty - 1], [tx - 2, ty], [tx - 1, ty + 1]]);
        break;
      case 'rat':
        if (ground) m.path([[tx, ty + 1], [tx - k(3), G]]);
        else m.path([[tx, ty + 1], [tx - k(3), ty + 1 + sw], [tx - k(5), ty + k(2) + sw]]);
        break;
      case 'spiked':
        w = 2;
        m.path([[tx, ty], [tx - k(3), ty + k(2) + sw], [tx - k(4), ty + k(4)]], w);
        break;
    }
    lay(sheet, m, { flank: lights.flank, band: 1, tone });
    if (b.tail === 'tuft' && !ground) {
      sheet.set(tx - sw, ty + k(4) + 1, 0.3);
      sheet.set(tx - sw - 1, ty + k(4) + 1, 0.3);
    }
    if (b.tail === 'bob') sheet.set(tx - k(1), ty - 1, DARK);
    if (b.tail === 'thick') {
      for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.has(x, y) && (x + y) % 3 === 0) sheet.set(x, y, 0.4);
    }
  };

  if (!lights.front && pose.kind === 'stand') drawHead();
  lay(sheet, torso, bodyLight);
  // The coat's marks on the torso.
  for (let y = top; y <= bottom + 3; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!torso.has(x, y)) continue;
      const u = x - x0;
      const v = y - top;
      if (b.coat === 'spots' && v >= 1 && u % 3 === 1 && (v + Math.floor(u / 3)) % 2 === 0 && torso.has(x, y + 1)) sheet.set(x, y, 0.4 * (b.id === 'lynx' ? 1.4 : 1));
      if (b.coat === 'patches' && ((u - L * 0.3) ** 2 / (L * 0.04 + 1) + (v - Hd * 0.6) ** 2 / 3 < 1 || (u - L * 0.75) ** 2 / 3 + (v - 1) ** 2 / 2 < 1)) sheet.set(x, y, (sheet.get(x, y) as number) * 0.55);
      if (b.coat === 'fleece' && (x * 3 + y * 5) % 7 === 0 && torso.has(x, y - 1)) sheet.set(x, y, (sheet.get(x, y) as number) * 0.82);
      if (b.coat === 'shaggy' && y > bottom) sheet.set(x, y, lights.flank * 0.75);
      if (b.dorsal === true && v === 0 && pose.kind === 'stand') sheet.set(x, y, 0.45);
    }
  }
  if (b.coat === 'bristle') for (let x = x0 + 1; x <= x1 - 1; x += 2) if (x >= (x0 + x1) / 2 - 1) sheet.set(x, top - 1, DARK + 0.1);
  if (b.coat === 'plates') {
    for (let x = x0 + 1; x <= x1 - 1; x += 3) {
      const m = sheet.mask();
      let ty = top;
      while (torso.has(x, ty - 1)) ty -= 1;
      m.set(x, ty - 1);
      m.set(x + 1, ty - 1);
      if (s >= 1.2) m.set(x, ty - 2);
      lay(sheet, m, { flank: 0.7, band: 1 });
    }
  }
  if (pose.kind !== 'lying') {
    lay(sheet, legMask(0), nearLight);
    lay(sheet, legMask(2), nearLight);
    legDetails(0);
    legDetails(2);
  } else {
    for (const k of [1, 3, 0, 2]) lay(sheet, legMask(k), k % 2 === 1 ? farLight : nearLight);
  }
  if (lights.front || pose.kind !== 'stand') drawHead();
  tail();

  // Into the raster: the greys, the outline, the shadow under the feet.
  for (let y = 0; y < sheet.h; y += 1) {
    for (let x = 0; x < sheet.w; x += 1) {
      const v = sheet.get(x, y);
      if (v >= 0) r.set(x, y, grey(Math.round(255 * Math.min(1, v))));
    }
  }
  outline(r);
  const sx = Math.round((x0 + x1) / 2 + (lights.front ? s : 0));
  const rx = L / 2 + 1;
  for (let y = G; y <= G + 1; y += 1) {
    for (let x = Math.floor(sx - rx); x <= Math.ceil(sx + rx); x += 1) {
      const a = (x - sx) / rx;
      const c = (y - G - 0.5) / 1.2;
      if (a * a + c * c <= 1 && r.alphaAt(x, y) === 0) r.set(x, y, 0x000000, 0.28);
    }
  }
}

// ---------- registration ----------

/** A sprite of a build: the adult's or the young's, at its size class's frame. */
export function quadrupedSprite(b: QuadrupedBuild, young: boolean): SpriteDef {
  const cls = b.size > 150 && (b.scale ?? 1) > 1 ? GREAT_FRAME : quadrupedClass(young ? youngSize(b.size) : b.size);
  return {
    key: young ? `creature-young:${b.id}` : `creature:${b.id}`,
    size: { w: cls.w, h: cls.h },
    anchor: cls.anchor,
    facings: 2,
    frames: young ? YOUNG_FRAMES : ADULT_FRAMES,
    tint: 'species',
    draw(r, ctx) {
      drawQuadruped(r, b, young, ctx, cls.anchor);
    },
  };
}

/** Every sprite of this batch: each adult, then each young. */
export const QUADRUPED_SPRITES: readonly SpriteDef[] = [
  ...QUADRUPED_BUILDS.map((b) => quadrupedSprite(b, false)),
  ...QUADRUPED_YOUNG.map((id) => quadrupedSprite(QUADRUPED_BUILDS.find((b) => b.id === id) as QuadrupedBuild, true)),
];

for (const def of QUADRUPED_SPRITES) defineSprite(def);
