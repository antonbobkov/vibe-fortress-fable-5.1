/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/**
 * T-1823, mock-up code, NOT FOR MASTER: the things of a garden, drawn as the game's own are: lit boxes of the
 * things' basis and leafy masses, light from the upper left, a one-pixel dark outline round what stands.
 * A thing that runs on from tile to tile (hedge, fence, a bed's edge, a bench) has an animation for each set of
 * view sides it goes on over: `m<mask>`, 1 +u, 2 +v, 4 -u, 8 -v.
 */
import { MOCK_PEN } from '@render/sprites/art/plants';
import { defineSprite, type SpriteDrawContext } from '@render/sprites/registry';
import { drawBox, hash01, lit, litBox, OUTLINE_COLOR, outline, project, Raster, shade, type Box, type Rgb } from '@render/sprites/raster';
import { bloom, COLORS, LEAF, STEM } from './flowers';

const { mass, ell, shadow, glow } = MOCK_PEN;
const SIZE = { size: { w: 56, h: 72 }, anchor: { x: 28, y: 52 }, facings: 1 as const, tint: 'none' as const };
const MASKS = Object.fromEntries(Array.from({ length: 16 }, (_, k) => [`m${k}`, 1]));
export const PU = 1; export const PV = 2; export const MU = 4; export const MV = 8;
const maskOf = (ctx: SpriteDrawContext): number => Number(ctx.anim.slice(1)) || 0;
const at = (ctx: SpriteDrawContext, u: number, v: number, z = 0): { x: number; y: number } => { const p = project(ctx.origin, ctx.object, u, v, z); return { x: Math.round(p.x), y: Math.round(p.y) }; };

type Draw = (r: Raster, long: boolean) => void;
/** Draw a run's piece with an outline that stops where it goes on into the next tile. */
function joined(r: Raster, draw: Draw): void {
  const base = new Raster(r.width, r.height); draw(base, false);
  const all = new Raster(r.width, r.height); draw(all, true);
  const on = (q: Raster, x: number, y: number): boolean => x >= 0 && y >= 0 && x < q.width && y < q.height && q.alphaAt(x, y) > 0;
  for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) {
    if (on(base, x, y)) r.set(x, y, base.get(x, y).c);
    else if (!on(all, x, y) && (on(base, x - 1, y) || on(base, x + 1, y) || on(base, x, y - 1) || on(base, x, y + 1))) r.set(x, y, OUTLINE_COLOR);
  }
}

// ---------- the hedge, clipped ----------
const HEDGE = 0x4f8f3a;
const clip = (seed: number, tone: Rgb) => (face: 'top' | 'u' | 'v', _a: number, b: number, px: number, py: number): number => {
  const n = hash01(seed, px >> 1, py >> 1);
  const edge = face !== 'top' && b < 0.18 ? 1.12 : 1;
  return shade(lit(face, tone), (n < 0.16 ? 1.16 : n > 0.84 ? 0.8 : 1) * edge);
};
defineSprite({
  key: 'mock:hedge', ...SIZE, frames: MASKS,
  draw(r, ctx) {
    const m = maskOf(ctx); const a = 0.24; const b = 0.76; const h = 0.62;
    joined(r, (q, long) => {
      const x = long ? 0.3 : 0; const box = (o: Box): void => drawBox(q, ctx.origin, ctx.object, o, clip(41, HEDGE));
      // Back to front, so that a corner's arms meet in one top.
      if (m & MU) box({ u: -x, v: a, z: 0, du: a + x, dv: b - a, dz: h });
      if (m & MV) box({ u: a, v: -x, z: 0, du: b - a, dv: a + x, dz: h });
      box({ u: a, v: a, z: 0, du: b - a, dv: b - a, dz: h });
      if (m & PV) box({ u: a, v: b, z: 0, du: b - a, dv: 1 - b + x, dz: h });
      if (m & PU) box({ u: b, v: a, z: 0, du: 1 - b + x, dv: b - a, dz: h });
    });
  },
});

// ---------- clipped bushes: a ball on a stem in a tub, a cone ----------
defineSprite({
  key: 'mock:topiary', ...SIZE, frames: { ball: 1, cone: 1 },
  draw(r, ctx) {
    const f = at(ctx, 0.5, 0.5);
    litBox(r, ctx.origin, ctx.object, { u: 0.3, v: 0.3, z: 0, du: 0.4, dv: 0.4, dz: 0.3 }, 0x9a8f86);
    litBox(r, ctx.origin, ctx.object, { u: 0.26, v: 0.26, z: 0.3, du: 0.48, dv: 0.48, dz: 0.08 }, 0xb8aca2);
    drawBox(r, ctx.origin, ctx.object, { u: 0.32, v: 0.32, z: 0.39, du: 0.36, dv: 0.36, dz: 0 }, () => 0x4a3424);
    if (ctx.anim === 'ball') {
      r.rect(f.x - 1, f.y - 13, 2, 7, 0x6a5038);
      mass(r, [ell(f.x, f.y - 19, 7, 6)], 0x57993c, 61, { jag: 0.06 });
    } else {
      // Four clipped tiers narrowing to a tip, each lit as one body.
      for (let j = 0; j < 22; j += 1) {
        const y = f.y - 6 - j; const half = Math.max(0, Math.round(7 - j * 0.33));
        for (let i = -half; i <= half; i += 1) {
          const t = i / (half + 0.5); const n = hash01(62, (f.x + i) >> 1, y >> 1);
          const l = t < -0.4 ? 1 : t < 0.25 ? 0.92 : t < 0.65 ? 0.72 : 0.56;
          r.set(f.x + i, y, shade(0x4f9140, l * (n < 0.14 ? 1.14 : n > 0.88 ? 0.86 : 1)));
        }
      }
    }
    outline(r); shadow(r, f.x, f.y + 1, 10, 4);
  },
});

// ---------- a fence of woven withies, on a tile's edges ----------
const WITHY = 0x9a6f3e;
function fence(which: 'back' | 'front'): void {
  defineSprite({
    key: `mock:fence/${which}`, ...SIZE, frames: MASKS,
    draw(r, ctx) {
      const m = maskOf(ctx); const h = 0.42; const t = 0.05;
      const weave = (face: string, a: number, b: number): number => {
        if (face === 'top') return shade(WITHY, 1.15);
        const row = Math.floor(b * 4); const over = (Math.floor(a * 6) + row) % 2 === 0;
        return shade(lit(face as never, WITHY), over ? 1.12 : 0.74);
      };
      const run = (q: Raster, long: boolean, u0: number, v0: number, u1: number, v1: number): void => {
        const x = long ? 0.3 : 0; const alongU = u1 - u0 > v1 - v0;
        drawBox(q, ctx.origin, ctx.object, alongU ? { u: u0 - x, v: v0, z: 0.03, du: u1 - u0 + 2 * x, dv: t, dz: h } : { u: u0, v: v0 - x, z: 0.03, du: t, dv: v1 - v0 + 2 * x, dz: h }, weave);
        for (const k of [0.02, 0.5]) litBox(q, ctx.origin, ctx.object, alongU ? { u: u0 + k, v: v0 - 0.02, z: 0, du: 0.08, dv: 0.09, dz: h + 0.14 } : { u: u0 - 0.02, v: v0 + k, z: 0, du: 0.09, dv: 0.08, dz: h + 0.14 }, 0x6e4c2c);
      };
      joined(r, (q, long) => {
        if (which === 'back') { if (m & MU) run(q, long, 0.02, 0, 0.02 + t, 1); if (m & MV) run(q, long, 0, 0.02, 1, 0.02 + t); }
        else { if (m & PV) run(q, long, 0, 0.93, 1, 0.98); if (m & PU) run(q, long, 0.93, 0, 0.98, 1); }
      });
    },
  });
}
fence('back'); fence('front');

// ---------- beds: dug earth in an edge of planks or of stone ----------
const SOIL = 0x5a3a24;
defineSprite({
  key: 'mock:soil', size: { w: 32, h: 24 }, anchor: { x: 16, y: 12 }, facings: 1, frames: { idle: 2 }, tint: 'none',
  draw(r, ctx) {
    drawBox(r, ctx.origin, ctx.basis, { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 0 }, (_f, _a, b, px, py) => {
      const furrow = (b * 3) % 1; const n = hash01(ctx.frame, px >> 1, py);
      return shade(SOIL, (furrow < 0.3 ? 0.72 : furrow < 0.62 ? 1.12 : 0.95) * (n < 0.12 ? 1.2 : n > 0.9 ? 0.8 : 1));
    });
  },
});
for (const [kind, tone] of [['plank', 0x9a6a3a], ['stone', 0xa8a29c]] as const) for (const which of ['back', 'front'] as const) {
  defineSprite({
    key: `mock:edge/${kind}/${which}`, ...SIZE, frames: MASKS,
    draw(r, ctx) {
      const m = maskOf(ctx); const h = 0.16; const t = 0.1;
      joined(r, (q, long) => {
        const x = long ? 0.3 : 0;
        const box = (o: Box, alongU: boolean): void => drawBox(q, ctx.origin, ctx.object, o, (face, a) => {
          const seam = kind === 'stone' && ((face === 'top' ? (alongU ? a : -1) : a) * 3) % 1 > 0.82; const n = hash01(Math.floor(a * 3), alongU ? 1 : 2, 7);
          return shade(lit(face, tone), seam ? 0.7 : 0.94 + n * 0.12);
        });
        if (which === 'back') { if (m & MU) box({ u: 0, v: -x, z: 0, du: t, dv: 1 + 2 * x, dz: h }, false); if (m & MV) box({ u: -x, v: 0, z: 0, du: 1 + 2 * x, dv: t, dz: h }, true); }
        else { if (m & PV) box({ u: -x, v: 1 - t, z: 0, du: 1 + 2 * x, dv: t, dz: h }, true); if (m & PU) box({ u: 1 - t, v: -x, z: 0, du: t, dv: 1 + 2 * x, dz: h }, false); }
      });
    },
  });
}

/** The nine places of a tile's bed, back to front. */
const NINE = [0.2, 0.5, 0.8].flatMap((u) => [0.2, 0.5, 0.8].map((v) => [u, v] as const)).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
for (const c of COLORS) defineSprite({
  // A garden's flowers stand close, in their rows, as large as A1's.
  key: `mock:bedded/${c}`, ...SIZE, frames: { full: 3 },
  draw(r, ctx) {
    NINE.forEach(([u, v], k) => {
      const p = at(ctx, u, v); const x = p.x + Math.round((hash01(ctx.frame, k, 1) - 0.5) * 2); const h = 4 + Math.round(hash01(ctx.frame, k, 2));
      for (let j = 0; j < h; j += 1) r.set(x, p.y - j, j < 2 ? LEAF : STEM);
      r.set(x - 1, p.y, LEAF); r.set(x - 1, p.y - 1, STEM); r.set(x - 2, p.y - 1, STEM); r.set(x + 1, p.y, LEAF); r.set(x + 1, p.y - 1, LEAF); r.set(x + 2, p.y - 1, LEAF);
      bloom(r, x, p.y - h, c, true);
    });
    outline(r, 0x0b2410, 0.9);
  },
});
// Lavender: grey-green mounds with violet spikes, a row for the bees. Leeks: blue-green fans.
defineSprite({
  key: 'mock:lavender', ...SIZE, frames: { full: 2 },
  draw(r, ctx) {
    for (const [u, v] of [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]] as const) {
      const p = at(ctx, u, v); mass(r, [ell(p.x, p.y - 3, 5, 3)], 0x7f9a80, 71 + ctx.frame, { jag: 0.25 });
      for (let k = -2; k <= 2; k += 1) { const h = 7 + (k & 1) + Math.round(hash01(ctx.frame, k + 5, u * 10) * 2); const x = p.x + k * 2; r.set(x, p.y - h + 3, 0x7f9a80); r.set(x, p.y - h + 2, 0x7d55b8); r.set(x, p.y - h + 1, 0x9a6ed4); r.set(x, p.y - h, 0xc09af0); }
    }
    outline(r, 0x14181c, 0.9);
  },
});
defineSprite({
  key: 'mock:leek', ...SIZE, frames: { full: 2 },
  draw(r, ctx) {
    // Five to a tile, each a white shank and two pairs of broad leaves folding outward.
    for (const [u, v] of [[0.2, 0.2], [0.72, 0.24], [0.46, 0.5], [0.24, 0.76], [0.78, 0.78]] as const) {
      const p = at(ctx, u, v); const g = 0x5c9c70; const x = p.x + Math.round(hash01(ctx.frame, u * 9) - 0.5);
      r.rect(x, p.y - 1, 2, 2, 0xe4ead2); r.rect(x, p.y - 5, 1, 4, shade(g, 1.15)); r.rect(x + 1, p.y - 5, 1, 4, shade(g, 0.8));
      for (const [d, l] of [[-1, 1.18], [1, 0.72]] as const) { const e = d < 0 ? x - 1 : x + 2; r.set(e, p.y - 4, shade(g, l)); r.rect(e + (d < 0 ? -1 : 0), p.y - 6, 2, 2, shade(g, l)); r.set(e + 2 * d, p.y - 5, shade(g, l * 0.95)); r.set(e + d, p.y - 7, shade(g, l)); }
      r.set(x, p.y - 6, shade(g, 1.2)); r.set(x + 1, p.y - 7, shade(g, 1.1));
    }
    outline(r, 0x0b2410, 0.9);
  },
});
// Beans on poles: three poles tied at the top, leaves up them, red flowers.
defineSprite({
  key: 'mock:beans', ...SIZE, frames: { full: 2 },
  draw(r, ctx) {
    const top = at(ctx, 0.5, 0.5, 1.55); const feet = [at(ctx, 0.22, 0.4), at(ctx, 0.78, 0.4), at(ctx, 0.5, 0.82)];
    for (const f of feet) {
      const dx = (f.x - top.x) * -0.12; r.line(f.x, f.y, Math.round(top.x + dx), top.y - 2, 0xb89462);
      for (let t = 0.02; t < 0.82; t += 0.13) {
        const x = Math.round(f.x + (top.x - f.x) * t); const y = Math.round(f.y + (top.y - f.y) * t); const s = Math.floor(t * 100) + f.x;
        const g = shade(0x5aa03e, hash01(s, 1) < 0.5 ? 1.1 : 0.78);
        r.rect(x - 2, y - 1, 2, 2, g); r.rect(x + 1, y, 2, 2, shade(g, 0.8)); r.set(x - 1, y - 2, shade(g, 1.15));
        if (hash01(s, 2) < 0.42) { r.set(x + 1, y - 1, 0xf05848); r.set(x + 2, y - 1, 0xb83038); }
      }
    }
    outline(r); shadow(r, at(ctx, 0.5, 0.55).x, at(ctx, 0.5, 0.55).y, 9, 4);
  },
});

// ---------- a bench, long: it runs on along u or along v ----------
for (const along of ['u', 'v'] as const) for (const [kind, tone, foot] of [['wood', 0xa9753f, 0x8d8780], ['stone', 0xb9b2aa, 0x8f8983]] as const) defineSprite({
  key: `mock:bench/${kind}/${along}`, ...SIZE, frames: MASKS,
  draw(r, ctx) {
    const m = maskOf(ctx); const less = along === 'u' ? (m & MU) !== 0 : (m & MV) !== 0; const more = along === 'u' ? (m & PU) !== 0 : (m & PV) !== 0;
    const box = (q: Raster, a: number, b: number, c: number, d: number, z: number, dz: number, col: Rgb, board = false): void => drawBox(q, ctx.origin, ctx.object, along === 'u' ? { u: a, v: c, z, du: b - a, dv: d - c, dz } : { u: c, v: a, z, du: d - c, dv: b - a, dz },
      (face, fa, fb) => shade(lit(face, col), board && face === 'top' && Math.abs((along === 'u' ? fb : fa) - 0.5) < 0.09 ? 0.72 : 1));
    joined(r, (q, long) => {
      const x = long ? 0.3 : 0; const a = less ? -x : 0.08; const b = more ? 1 + x : 0.92;
      if (!less) box(q, 0.14, 0.32, 0.36, 0.66, 0, 0.24, foot);
      if (!more) box(q, 0.68, 0.86, 0.36, 0.66, 0, 0.24, foot);
      if (less && more) box(q, 0.42, 0.58, 0.36, 0.66, 0, 0.24, foot);
      box(q, a, b, 0.3, 0.72, 0.24, 0.09, tone, true);
    });
  },
});

// ---------- below: pale mushrooms, moss, the pool's rim ----------
defineSprite({
  key: 'mock:shroom', ...SIZE, frames: { tall: 3, low: 3 }, 
  draw(r, ctx) {
    const s = 80 + ctx.frame * 7; const tall = ctx.anim === 'tall';
    const spots: [number, number, number, number][] = tall ? [[0.36, 0.3, 17, 6], [0.74, 0.42, 12, 5], [0.42, 0.76, 8, 4]] : [[0.3, 0.34, 6, 3], [0.66, 0.26, 4, 3], [0.7, 0.7, 7, 4], [0.32, 0.74, 4, 2]];
    for (const [u, v, h0, w] of spots) {
      const p = at(ctx, u, v); const h = h0 + Math.round((hash01(s, u * 10) - 0.5) * 3);
      for (let j = 0; j < h; j += 1) { r.set(p.x - 1, p.y - j, 0xf0e8dc); r.set(p.x, p.y - j, 0xd8cec4); if (tall && w > 4) r.set(p.x + 1, p.y - j, 0xa89e98); }
      // The cap: a dome, lit from the upper left, its gills dark under the rim.
      const cy = p.y - h; const hh = Math.max(2, Math.round(w * 0.75));
      for (let j = 0; j <= hh; j += 1) { const half = Math.round(w * Math.sqrt(1 - (j / (hh + 0.6)) ** 2)); for (let i = -half; i <= half; i += 1) { const t = i / w + (1 - j / hh) * 0.55; r.set(p.x + i, cy - j, t < -0.25 ? 0xfffaf0 : t < 0.35 ? 0xeee2dc : t < 0.8 ? 0xcbbcc0 : 0xa394a0); } }
      for (let i = -w + 1; i < w; i += 1) r.set(p.x + i, cy + 1, 0x8a7a88);
      if (w > 3) { r.set(p.x - 2, cy - hh + 1, 0xbfe8e0); r.set(p.x + 1, cy - 2, 0xbfe8e0); }
    }
    outline(r); for (const [u, v] of spots) { const p = at(ctx, u, v); shadow(r, p.x, p.y, 5, 2); }
    if (tall) glow(r, at(ctx, 0.36, 0.3).x, at(ctx, 0.36, 0.3).y - 18, 9, 0.12);
  },
});
defineSprite({
  key: 'mock:cushion', ...SIZE, frames: { idle: 3 },
  draw(r, ctx) {
    const f = at(ctx, 0.5, 0.5); const s = 90 + ctx.frame * 5;
    mass(r, [ell(f.x - 5, f.y - 2, 5, 3), ell(f.x + 5, f.y, 6, 4), ell(f.x - 1, f.y + 2, 5, 3)], 0x3f9474, s, { jag: 0.2 });
    for (let k = 0; k < 7; k += 1) { const x = f.x - 8 + Math.round(hash01(s, k, 1) * 16); const y = f.y - 5 + Math.round(hash01(s, k, 2) * 6); if (r.alphaAt(x, y) > 0) { r.set(x, y - 1, 0xe8dca0); r.set(x, y, 0x8ab890); } }
    outline(r); shadow(r, f.x, f.y + 2, 11, 4);
  },
});
defineSprite({
  key: 'mock:rim', ...SIZE, frames: MASKS,
  draw(r, ctx) {
    // Set stones along the sides where the ground ends at the water, uneven, mossed here and there.
    const m = maskOf(ctx); const put = (u: number, v: number, k: number): void => { const w = 0.2 + hash01(k, 3) * 0.08; const h = 0.12 + hash01(k, 4) * 0.12; litBox(r, ctx.origin, ctx.object, { u: u - w / 2, v: v - w / 2, z: 0, du: w, dv: w, dz: h }, hash01(k, 5) < 0.3 ? 0x5f9a82 : shade(0x9b98a0, 0.9 + hash01(k, 6) * 0.2)); };
    const stones: [number, number, number][] = [];
    for (let k = 0; k < 4; k += 1) { const t = 0.12 + k * 0.25; if (m & PU) stones.push([0.88, t, k]); if (m & PV) stones.push([t, 0.88, k + 10]); if (m & MU) stones.push([0.12, t, k + 20]); if (m & MV) stones.push([t, 0.12, k + 30]); }
    stones.sort((a, b) => a[0] + a[1] - b[0] - b[1]); for (const [u, v, k] of stones) put(u, v, k);
    outline(r);
  },
});
