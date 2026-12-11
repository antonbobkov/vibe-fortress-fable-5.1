/**
 * T-1067: a fallen dwarf reads as a body (23 § Graphical mode › Creatures). Laid along the floor's
 * diagonal, face up, its head (skin and hair) at one end and its boots at the other, its outline
 * closed round it.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { ART_MODULES } from '@render/iso/painter';
import { blue, green, Palette, red, type Rgb } from '@render/palette';
import { DWARF_CLOTHES, DWARF_HAIR, DWARF_SKINS } from '@render/sprites/art/creatures-humanoid';
import { SpriteAtlas } from '@render/sprites/atlas';
import { OUTLINE_COLOR, type Raster } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: SPRITES });

/** `creature:dwarf` is drawn in these looks: skin 1, hair 1, clothes 2. */
const ROLES: Record<'skin' | 'hair' | 'clothes', Rgb> = { skin: DWARF_SKINS[1] as Rgb, hair: DWARF_HAIR[1] as Rgb, clothes: DWARF_CLOTHES[2] as Rgb };

type Role = keyof typeof ROLES;

/** The role whose colour, shaded by some factor, comes nearest a pixel, and that factor. */
function roleOf(c: Rgb): { role: Role; k: number } {
  let best: { role: Role; k: number; err: number } = { role: 'clothes', k: 0, err: Infinity };
  for (const role of Object.keys(ROLES) as Role[]) {
    const r = ROLES[role];
    const dot = red(c) * red(r) + green(c) * green(r) + blue(c) * blue(r);
    const len = red(r) ** 2 + green(r) ** 2 + blue(r) ** 2;
    const k = Math.min(1.2, Math.max(0.1, dot / len));
    const err = Math.abs(red(c) - k * red(r)) + Math.abs(green(c) - k * green(r)) + Math.abs(blue(c) - k * blue(r));
    if (err < best.err) best = { role, k, err };
  }
  return best;
}

function solid(px: Raster, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < px.width && y < px.height && px.get(x, y).a >= 1;
}

function bodyPixel(px: Raster, x: number, y: number): boolean {
  return solid(px, x, y) && px.get(x, y).c !== OUTLINE_COLOR;
}

describe('T-1067 a fallen dwarf', () => {
  for (const facing of [0, 3]) {
    it(`lies with its head at one end and its boots at the other, outlined all round (facing ${facing})`, () => {
      const ref = atlas.frame(atlas.resolve('creature:dwarf'), 'lying', 0, facing);
      const px = atlas.pixels(ref);
      const hair: [number, number][] = [];
      const skin: [number, number][] = [];
      const body: [number, number][] = [];
      for (let y = 0; y < px.height; y += 1) {
        for (let x = 0; x < px.width; x += 1) {
          if (!bodyPixel(px, x, y)) continue;
          body.push([x, y]);
          const { role, k } = roleOf(px.get(x, y).c);
          // The eyes and the mouth are the skin's role drawn dark; leave them out.
          if (role === 'hair' && k >= 0.5) hair.push([x, y]);
          if (role === 'skin' && k >= 0.5) skin.push([x, y]);
        }
      }
      expect(hair.length).toBeGreaterThan(5);
      expect(skin.length).toBeGreaterThan(5);
      const hx = hair.reduce((s, [x]) => s + x, 0) / hair.length;
      const hy = hair.reduce((s, [, y]) => s + y, 0) / hair.length;
      const dist = ([x, y]: [number, number]): number => Math.hypot(x - hx, y - hy);
      // The far end from the head is a boot: the clothes' darkest shade.
      const far = body.reduce((a, b) => (dist(b) > dist(a) ? b : a));
      const end = roleOf(px.get(far[0], far[1]).c);
      expect(dist(far)).toBeGreaterThanOrEqual(10);
      expect(end.role).toBe('clothes');
      expect(end.k).toBeLessThan(0.45);
      // The skin is at the head's end: the face, and the hands flung up beside it.
      for (const p of skin) expect(dist(p)).toBeLessThan(dist(far) / 2 + 1);
      // Laid along the diagonal: the body spans more than its standing width both across and down.
      const xs = body.map(([x]) => x);
      const ys = body.map(([, y]) => y);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(12);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(8);
      // Closed: no body pixel touches an empty or see-through pixel side on.
      for (const [x, y] of body) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) expect(solid(px, x + dx, y + dy), `${x + dx},${y + dy}`).toBe(true);
    });
  }
});
