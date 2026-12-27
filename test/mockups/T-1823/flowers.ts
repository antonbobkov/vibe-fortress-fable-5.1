/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/**
 * T-1823, mock-up code, NOT FOR MASTER: the flowers. One bloom of each kind is a few whole pixels, lit from
 * the upper left as everything is; the three ways differ in how many stand on a tile and how large they are.
 */
import { MOCK_PEN } from '@render/sprites/art/plants';
import { defineSprite, type SpriteDrawContext } from '@render/sprites/registry';
import { hash01, outline, shade, type Raster, type Rgb } from '@render/sprites/raster';

const { mass, ell, shadow } = MOCK_PEN;
export const COLORS = ['white', 'yellow', 'blue', 'violet', 'red'] as const;
export type Color = (typeof COLORS)[number];
const PETAL: Record<Color, Rgb> = { white: 0xf2f0e4, yellow: 0xf4d040, blue: 0x6c94f0, violet: 0xb07ae0, red: 0xe04a54 };
const HEART: Record<Color, Rgb> = { white: 0xf0c030, yellow: 0xb87a18, blue: 0x3048a0, violet: 0x6a3a98, red: 0x30161c };
export const STEM = 0x4e8f3c;
export const LEAF = 0x3c7a30;
const RIM = 0x0b2410;

/** A bloom's pixels, by kind: L the lit petal, M the petal, D its shade, C its heart; the bottom row's middle is the stem's top. */
const BIG: Record<Color, readonly string[]> = {
  white: ['.LL.', 'LCCM', 'LCCM', '.MD.'],
  yellow: ['L.L.L', 'LLMMM', 'LMMMD', '.MMD.'],
  blue: ['.L.L.', 'LLMLM', '.MCM.', '.M.D.'],
  violet: ['.L.', 'LM.', 'LMD', 'LMD', 'LMD', '.MD'],
  red: ['.LLL.', 'LLMMD', 'LMCMD', '.MDD.'],
};
const SMALL: Record<Color, readonly string[]> = {
  white: ['.L.', 'LCM', '.M.'],
  yellow: ['LL', 'MD'],
  blue: ['L.M', 'LMD'],
  violet: ['.L', 'LM', 'MD', 'MD'],
  red: ['LM', 'MD'],
};

export function bloom(r: Raster, x: number, y: number, c: Color, big: boolean, tone: Rgb = PETAL[c]): void {
  const rows = (big ? BIG : SMALL)[c];
  const w = (rows[0] as string).length;
  rows.forEach((row, j) => [...row].forEach((k, i) => {
    if (k === '.') return;
    r.set(x - (w >> 1) + i, y - rows.length + 1 + j, k === 'C' ? HEART[c] : shade(tone, k === 'L' ? 1.08 : k === 'M' ? 0.9 : 0.68));
  }));
}

/** A seed head: what most flowers are by autumn. */
function seed(r: Raster, x: number, y: number): void {
  r.set(x, y, 0x9a7a40); r.set(x, y - 1, 0xd2b878); r.set(x + 1, y - 1, 0xb09050); r.set(x, y - 2, 0xe8d8a8);
}

const FLAT = { size: { w: 44, h: 44 }, anchor: { x: 22, y: 28 }, facings: 1 as const, tint: 'none' as const };
const anims = (n: number): Record<string, number> => Object.fromEntries(['full', 'late', 'thin'].map((a) => [a, n]));

for (const c of COLORS) {
  // A1: three flowers on their stems, each as large as a dwarf's hand.
  defineSprite({
    key: `mock:flower/single/${c}`, ...FLAT, frames: anims(4),
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const at = [[-7, 1], [1, -3], [6, 4], [-2, 7]] as const;
      const n = ctx.frame % 2 === 0 ? 3 : 4;
      const heads: [number, number, boolean][] = [];
      for (let k = 0; k < n; k += 1) {
        const [dx, dy] = at[(k + ctx.frame) % 4] as readonly [number, number];
        const x = 22 + dx + Math.round((hash01(ctx.frame, k, 5) - 0.5) * 3);
        const y = 28 + dy + Math.round((hash01(ctx.frame, k, 6) - 0.5) * 2);
        const h = 3 + Math.round(hash01(ctx.frame, k, 7) * 2);
        for (let j = 0; j < h; j += 1) r.set(x, y - j, j < 2 ? LEAF : STEM);
        r.set(x - 1, y - 1, STEM); r.set(x - 2, y - 2, STEM); r.set(x + 1, y, LEAF); r.set(x + 2, y - 1, LEAF);
        heads.push([x, y - h, ctx.anim === 'late' && k % 3 !== 0]);
      }
      heads.sort((a, b) => a[1] - b[1]);
      for (const [x, y, old] of heads) { if (old) seed(r, x, y); else bloom(r, x, y, c, true); }
      outline(r, RIM, 0.85);
    },
  });
  // A2: a drift's tile: many small blooms with no order of their own, past its edges, so that no tile shows.
  defineSprite({
    key: `mock:flower/drift/${c}`, ...FLAT, frames: anims(8),
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const n = ctx.anim === 'thin' ? 4 : ctx.anim === 'late' ? 8 : 9;
      const put: [number, number, number][] = [];
      for (let k = 0; k < n; k += 1) {
        const u = hash01(ctx.frame, k, 21) * 1.15 - 0.075; const v = hash01(ctx.frame, k, 22) * 1.15 - 0.075;
        put.push([22 + Math.round((u - v) * 16), 16 + Math.round((u + v) * 12), k]);
      }
      put.sort((a, b) => a[1] - b[1]);
      for (const [x, y, k] of put) {
        r.set(x - 1, y, LEAF); r.set(x, y, STEM); r.set(x + 1, y + 1, 0x1c4a1c); r.set(x, y + 1, 0x1c4a1c);
        if (ctx.anim === 'late' && k % 2 === 0) { r.set(x, y - 1, 0xb09050); r.set(x, y - 2, 0xd8c088); } else bloom(r, x, y - 1, c, false, c === 'blue' ? 0x92b4ff : c === 'red' ? 0xf4646c : undefined);
      }
    },
  });
  // A3: one clump, a low bush of leaves with its flowers over it.
  defineSprite({
    key: `mock:flower/clump/${c}`, ...FLAT, frames: anims(3),
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const s = 300 + ctx.frame * 17;
      mass(r, [ell(16, 29, 6, 4), ell(28, 29, 6, 4), ell(22, 30, 7, 4), ell(22, 26, 8, 6)], c === 'white' ? 0x4a8a44 : c === 'violet' ? 0x5a8a58 : 0x4a8a34, s, { jag: 0.3 });
      // The flowers stand apart over the whole mound, green between them.
      const pos: [number, number][] = [];
      for (let k = 0; k < 200 && pos.length < 9; k += 1) {
        const x = 11 + Math.floor(hash01(s, k, 1) * 23); const y = 18 + Math.floor(hash01(s, k, 2) * 13);
        const dx = (x - 22) / 11; const dy = (y - 25) / 7;
        if (dx * dx + dy * dy < 1 && pos.every(([px, py]) => ((px - x) / 6) ** 2 + ((py - y) / 5) ** 2 >= 1)) pos.push([x, y]);
      }
      pos.sort((a, b) => a[1] - b[1]);
      pos.forEach(([x, y], k) => { if (ctx.anim === 'late' && k % 2 === 1) seed(r, x, y + 1); else bloom(r, x, y + 1, c, true); });
      outline(r);
      shadow(r, 22, 32, 11, 3);
    },
  });
}
