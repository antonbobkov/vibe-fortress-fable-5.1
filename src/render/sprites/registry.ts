/**
 * The sprite registry (`01-architecture/graphical-mode.md` § The sprite atlas).
 *
 * An art module describes each of its sprites as a `SpriteDef` and registers it with
 * `defineSprite` when it is imported; the atlas draws every registered frame once at startup. A key
 * is registered once: a second definition of the same key throws, so two art batches cannot fight
 * over a sprite.
 */

import { parseKey, type SpriteKey } from './keys';
import type { Point, Raster, SpriteBasis } from './raster';

/**
 * What the pixels of a frame are, and so how they are coloured at draw time (23 § Graphical mode ›
 * The sprite atlas, Materials): `tinted` takes the sprite's tint (its material's or species'
 * colour) and the tile's light; `accent` keeps its own colour and takes only the light (cloth,
 * paint, straw on a material-tinted thing); `glow` keeps its own colour and is not darkened by the
 * night (fire, embers, magma, glowing runes and panes).
 */
export type SpritePaint = 'tinted' | 'accent' | 'glow';

/** What a frame is drawn with. */
export interface SpriteDrawContext {
  /** The drawn facing: 0 faces +u (toward the lower right); 3 faces −v (toward the upper right). */
  readonly facing: number;
  readonly anim: string;
  readonly frame: number;
  /** The terrain basis: a level `−cy` px tall. */
  readonly basis: SpriteBasis;
  /** The basis of things standing on a tile, whose unit of height is a thing's true height. */
  readonly object: SpriteBasis;
  /** The screen point, in the frame, of the tile's corner (u = v = z = 0): the origin of its boxes. */
  readonly origin: Point;
  /**
   * Set what the pixels drawn from now on are (`tinted` when a frame starts) and answer what they
   * were. The atlas keeps an `accent` and a `glow` layer of a frame apart from its tinted pixels
   * and draws them over it; a pixel drawn opaque in one layer covers the layers above it. Absent
   * when a frame is drawn outside the atlas (a portrait, a test): then every pixel is drawn as one
   * picture, as the atlas's `pixels` shows a frame.
   */
  readonly paint?: (paint: SpritePaint) => SpritePaint;
}

/** Set a drawing's paint when it can be set; answers the paint it was (`tinted` when it cannot be set). */
export function setPaint(ctx: SpriteDrawContext, paint: SpritePaint): SpritePaint {
  return ctx.paint === undefined ? 'tinted' : ctx.paint(paint);
}

export interface SpriteDef {
  readonly key: SpriteKey;
  /** The frame's size in px at scale 1. */
  readonly size: { readonly w: number; readonly h: number };
  /** The tile's top centre within the frame. */
  readonly anchor: { readonly x: number; readonly y: number };
  /**
   * 1: one drawing, facing right, mirrored for the facings to the left; 2: a front and a back
   * drawing, each mirrored. A drawing whose faces are lit by side (`FACE_LIGHT`) keeps the light on
   * the screen's left: with two drawings its mirror is drawn again with the side lights swapped;
   * with one (a symmetric thing) it is shown as drawn in every facing.
   */
  readonly facings: 1 | 2;
  /** Animation name -> frame count (`'idle': 2`, `'walk': 4`). */
  readonly frames: Readonly<Record<string, number>>;
  /** Neutral greys coloured at draw time by a material's or a species' colour, or drawn in colour. */
  readonly tint: 'material' | 'species' | 'none';
  draw(r: Raster, ctx: SpriteDrawContext): void;
}

/** The four facings, as view directions: +u, +v, −u, −v. */
export const FACINGS = 4;

/**
 * The drawing a facing is made from and whether it is mirrored. Facing 0 (+u, the lower right) is
 * the front drawing and facing 1 (+v, the lower left) its mirror; with two drawn facings, facing 3
 * (−v, the upper right) is the back drawing and facing 2 (−u, the upper left) its mirror; with one,
 * the facings to the left (1 and 2) mirror the one drawing.
 */
export function drawnFacing(facings: 1 | 2, facing: number): { drawn: number; flip: boolean } {
  const f = ((facing % FACINGS) + FACINGS) % FACINGS;
  if (facings === 1) return { drawn: 0, flip: f === 1 || f === 2 };
  if (f === 0 || f === 1) return { drawn: 0, flip: f === 1 };
  return { drawn: 3, flip: f === 2 };
}

/** The facings a def is drawn in. */
export function drawnFacings(facings: 1 | 2): readonly number[] {
  return facings === 1 ? [0] : [0, 3];
}

function validate(def: SpriteDef): void {
  parseKey(def.key);
  const { w, h } = def.size;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) throw new RangeError(`sprite ${def.key}: bad size ${w} x ${h}`);
  if (def.facings !== 1 && def.facings !== 2) throw new RangeError(`sprite ${def.key}: facings must be 1 or 2`);
  const anims = Object.keys(def.frames);
  if (anims.length === 0) throw new RangeError(`sprite ${def.key}: no animation`);
  for (const a of anims) {
    const n = def.frames[a] as number;
    if (!Number.isInteger(n) || n < 1) throw new RangeError(`sprite ${def.key}: animation ${a} has ${n} frames`);
  }
}

/** A set of sprite definitions by key. */
export class SpriteRegistry {
  private readonly defs = new Map<SpriteKey, SpriteDef>();

  /** Register a sprite; a key already registered throws. */
  define(def: SpriteDef): void {
    validate(def);
    if (this.defs.has(def.key)) throw new Error(`sprite ${def.key}: defined twice`);
    this.defs.set(def.key, def);
  }

  get(key: SpriteKey): SpriteDef | undefined {
    return this.defs.get(key);
  }

  has(key: SpriteKey): boolean {
    return this.defs.has(key);
  }

  /** Every definition, sorted by key, so the atlas packs in the same order every time. */
  all(): SpriteDef[] {
    return Array.from(this.defs.values()).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }

  get size(): number {
    return this.defs.size;
  }
}

/** The game's sprites: the art modules register here when they are imported. */
export const SPRITES = new SpriteRegistry();

/** Register a sprite with the game's sprites; an art module calls this at import. */
export function defineSprite(def: SpriteDef): void {
  SPRITES.define(def);
}
