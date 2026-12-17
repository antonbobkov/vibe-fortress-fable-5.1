/**
 * T-1287: a magma sea does not read as wallpaper (23 § Graphical mode › Fluids, fire and weather).
 * Its surface keeps the field periodic over a square of four tiles, so the crust runs on from tile to
 * tile, but each corner of the grid raises or sinks the crust by `ISO_MAGMA_SWELL`, a hashed bit of
 * that corner of the world: each copy of the square's piece takes one of sixteen swellings, two tiles
 * sharing a corner swell alike there, and the swelling stays on its place of the sea as the view turns.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { TileFlag, TileKind } from '@core/map3d';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CUT_SEEN } from '@render/iso/cut';
import { drawFluids } from '@render/iso/layers/fluids';
import { ART_MODULES } from '@render/iso/painter';
import { IsoProjection, type Turn } from '@render/iso/projection';
import type { LayerContext, LayerTile, SpriteOptions } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { FLUID_VARIANTS, MAGMA_VARIANTS, surfaceVariant } from '@render/sprites/art/fluids';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const W = 24;
const Z = 2;
const index = (x: number, y: number, z: number): number => x + y * W + z * W * W;

/** The magma top frame each tile of a sea of magma over the whole map shows, by its world place `x,y`, under a turn. */
function sea(turn: Turn): Map<string, { u: number; v: number; variant: number }> {
  const proj = new IsoProjection(W, W, turn);
  const out = new Map<string, { u: number; v: number; variant: number }>();
  let last: SpriteOptions | null = null;
  const ctx = {
    readers: { map: { index, kindAt: () => TileKind.Open, flagsAt: () => TileFlag.Discovered, isOutdoor: () => true } },
    scene: { fluid: () => ({ kind: 'magma', level: 7, active: false, frozen: false, mist: false, smoke: false, burning: false }), weather: null },
    atlas,
    palette,
    registry,
    projection: { inView: (u: number, v: number) => proj.inView(u, v), worldOf: (u: number, v: number) => proj.worldOf(u, v) },
    turn,
    animMs: 0,
    reducedMotion: true,
    sprite: (_t: LayerTile, key: string, _x: number, _y: number, o: SpriteOptions = {}) => {
      if (key === 'fluid:magma-top') last = o;
    },
    push: () => undefined,
    flat: () => undefined,
  } as unknown as LayerContext;
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const { u, v } = proj.viewOf(x, y);
      last = null;
      drawFluids(ctx, { x, y, z: Z, u, v, i: index(x, y, Z), mask: CUT_SEEN, sx: 0, sy: 0, steps: 0 }, 'static');
      const o = last as SpriteOptions | null;
      if (o?.variant === undefined) throw new Error(`no magma top at ${x},${y}`);
      out.set(`${x},${y}`, { u, v, variant: o.variant });
    }
  }
  return out;
}

/** The corner bits of a frame: top, +u, +v, +u+v in the view. */
const bitsOf = (variant: number): number => Math.floor(variant / FLUID_VARIANTS);

describe('T-1287 the magma sea does not repeat', () => {
  it('has sixteen swellings of each piece of the square, the piece still its view place\'s', () => {
    expect(SPRITES.get('fluid:magma-top')?.frames).toEqual({ top: MAGMA_VARIANTS });
    expect(MAGMA_VARIANTS).toBe(FLUID_VARIANTS * 16);
    const tiles = sea(0);
    const byPiece = new Map<number, Set<number>>();
    for (const t of tiles.values()) {
      expect(t.variant % FLUID_VARIANTS).toBe(surfaceVariant(t.u, t.v));
      const piece = t.variant % FLUID_VARIANTS;
      byPiece.set(piece, (byPiece.get(piece) ?? new Set()).add(t.variant));
    }
    // Each piece of a 24 × 24 sea shows up 36 times: in many swellings, not one.
    for (const [piece, seen] of byPiece) expect(seen.size, `piece ${piece}`).toBeGreaterThanOrEqual(8);
  });

  for (const turn of [0, 1, 2, 3] as const) {
    it(`swells two tiles sharing a corner alike there (turn ${turn})`, () => {
      const tiles = sea(turn);
      const byView = new Map<string, number>();
      for (const t of tiles.values()) byView.set(`${t.u},${t.v}`, bitsOf(t.variant));
      let pairs = 0;
      for (const [k, bits] of byView) {
        const [u, v] = k.split(',').map(Number) as [number, number];
        const right = byView.get(`${u + 1},${v}`);
        if (right !== undefined) {
          // The +u neighbour's top corner is this tile's +u corner, its +v corner this one's +u+v.
          expect((right & 1) !== 0).toBe((bits & 2) !== 0);
          expect((right & 4) !== 0).toBe((bits & 8) !== 0);
          pairs += 1;
        }
        const below = byView.get(`${u},${v + 1}`);
        if (below !== undefined) {
          expect((below & 1) !== 0).toBe((bits & 4) !== 0);
          expect((below & 2) !== 0).toBe((bits & 8) !== 0);
        }
      }
      expect(pairs).toBeGreaterThan(400);
    });
  }

  it('keeps each corner\'s swelling on its place of the sea as the view turns', () => {
    /** The bit of each world corner, as the tiles round it draw it. */
    const corners = (turn: Turn): Map<string, boolean> => {
      const proj = new IsoProjection(W, W, turn);
      const out = new Map<string, boolean>();
      for (const [k, t] of sea(turn)) {
        const [x, y] = k.split(',').map(Number) as [number, number];
        const bits = bitsOf(t.variant);
        for (const [n, du, dv] of [[0, 0, 0], [1, 1, 0], [2, 0, 1], [3, 1, 1]] as const) {
          // The world corner under the view corner (u + du, v + dv): the world place of the view tile's middle, moved half a tile each way.
          const c = proj.worldOfC(t.u + du, t.v + dv);
          out.set(`${Math.round(c.x)},${Math.round(c.y)}`, (bits & (1 << n)) !== 0);
        }
        void x;
        void y;
      }
      return out;
    };
    const a = corners(0);
    for (const turn of [1, 2, 3] as const) {
      const b = corners(turn);
      let same = 0;
      for (const [k, bit] of b) {
        if (!a.has(k)) continue;
        expect(bit, `${turn} ${k}`).toBe(a.get(k));
        same += 1;
      }
      expect(same).toBeGreaterThan(500);
    }
  });

  it('grows the crust where its corners are raised and thins it where they sink', () => {
    const dark = (variant: number): number => {
      const f = atlas.frame(atlas.resolve('fluid:magma-top'), 'top', variant * ISO_FRAME_MS, 0);
      const r = atlas.layerPixels(f);
      let n = 0;
      for (let i = 0; i < f.w * f.h; i += 1) if ((r.data[i * 4 + 3] as number) === 255 && (r.data[i * 4] as number) < 200) n += 1;
      return n;
    };
    for (let piece = 0; piece < FLUID_VARIANTS; piece += 1) {
      const sunk = dark(piece);
      const raised = dark(piece + 15 * FLUID_VARIANTS);
      expect(raised, `piece ${piece}`).toBeGreaterThan(sunk);
    }
  });
});
