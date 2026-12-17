// Play-test 21 look mock-ups (not for master): the options' source patches, applied as Vite loads
// the game's art files and each switched at draw time by `globalThis.__look` (screens.ts sets it
// per picture; every picture is a new game, so its atlas is drawn again with that picture's
// switches). Nothing here changes the game on disk.
//
// T-1281 brambles   bramble 'A'  five canes of uneven reach rooted in the mound, arching across its
//                                 top and back down onto it (they cross: a tangle), none reaching the
//                                 ground beside it
//                   bramble 'B'  A, with pale thorn tips, berries in clusters along the canes, and
//                                 a low mound of dull leaves kept through winter
// T-1282 clothes    clothes 'A'  a tunic or trousers lying flat: the garment laid on the floor
//                                 (foreshortened, turned a little), about half as tall, a shadow under it
//                   clothes 'B'  folded: a small folded square with its fold lines and a collar or
//                                 a waistband
// T-1284 doors      door 'A'     the shut leaf set back in its frame, a step darker, as upright
//                                 boards with a ring pull (no cabinet panels)
//                   door 'B'     A, and no dark outline, so the door sits in the wall line as the
//                                 walls do
// T-1285 bars       bars 'A'     a bright rim on the ingot's front top edges and a glint, kept out of
//                                 the metal's tint (the accent layer)
//                   bars 'B'     A, with darker sides, a longer ingot, and a stack drawn as three
//                                 ingots lying the same way, two and one on them

const G = '(globalThis as unknown as { __look?: Record<string, any> }).__look';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`look mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

function plants(code) {
  const f = 'plants.ts';
  let c = swap(code, "  { id: 'bramble', draw: bramble, snow: TWIG_SNOW },",
    `  { id: 'bramble', draw: (r, ctx, f, s, seed) => (${G}?.bramble === 'A' || ${G}?.bramble === 'B' ? __bramble(${G}?.bramble) : bramble)(r, ctx, f, s, seed), snow: TWIG_SNOW },`, f);
  c += `
// ---------- look mock-up: brambles ----------
function __bramble(mode: 'A' | 'B'): ShrubDraw {
  return (r, ctx, f, s, seed) => {
    const cane = s.winter ? 0x7a4458 : 0x6a6a34;
    const rx = 9;
    const ry = 5;
    if (!s.winter) bush(0x3a6a2e, 0, { rx, ry })(r, ctx, f, { fruit: false, winter: false }, seed);
    else if (mode === 'B') mass(r, [ell(f.x - 2, f.y - 3, 5, 3), ell(f.x + 3, f.y - 3, 5, 3), ell(f.x, f.y - 4, 7, 3)], 0x584048, seed, { jag: 0.45 });
    // Canes rooted inside the mound, arching across its top and back down onto it: they cross, a tangle.
    const bases = [-6, -3, 0, 3, 6];
    const pts: [number, number][] = [];
    bases.forEach((b0, k) => {
      const bx = f.x + b0 + Math.round((hash01(seed, k, 8) - 0.5) * 2);
      const by = f.y - (s.winter ? 2 : 5);
      const rise = (s.winter ? 7 : 8) + Math.round(hash01(seed, k, 1) * 2);
      const side = b0 < 0 ? 1 : b0 > 0 ? -1 : hash01(seed, k, 3) < 0.5 ? -1 : 1;
      const reach = Math.min(rx - 1 - side * (bx - f.x), 6 + Math.round(hash01(seed, k) * 4));
      const steps = 3 * (rise + reach);
      let lx = NaN;
      let ly = NaN;
      for (let t = 0; t <= steps; t += 1) {
        const q = t / steps;
        const x = Math.round(bx + side * reach * q);
        const y = Math.round(by - rise * Math.sin((Math.PI * q) / 1.15));
        if (x === lx && y === ly) continue;
        lx = x;
        ly = y;
        const tip = q > 0.86;
        px(r, x, y, mode === 'B' && tip ? 0xb89060 : shade(cane, side > 0 ? 1.05 : 0.75));
        if (Math.round(q * 12) % 3 === 1 && q > 0.15 && q < 0.9) px(r, x, y - 1, mode === 'B' ? 0xf0e4c0 : 0xd8c8a0);
        pts.push([x, y]);
      }
    });
    if (s.fruit) {
      if (mode === 'B') {
        for (let i = 0; i < 6; i += 1) {
          const [bx, by] = pts[Math.floor(hash01(seed, i, 4) * pts.length)] as [number, number];
          const c = i % 3 === 0 ? 0x401828 : s.winter ? 0x80202a : 0xc81e3c;
          px(r, bx, by + 1, c);
          px(r, bx + 1, by + 1, shade(c, 0.75));
          px(r, bx, by + 2, shade(c, 0.8));
          px(r, bx, by, shade(c, 1.3));
        }
      } else {
        for (let i = 0; i < 6; i += 1) {
          const bx = f.x + Math.round((hash01(seed, i, 4) - 0.5) * 12);
          const by = f.y - 4 - Math.round(hash01(seed, i, 5) * 6);
          const c = i % 3 === 0 ? 0x401828 : s.winter ? 0x80202a : 0xc81e3c;
          px(r, bx, by, c);
          px(r, bx + 1, by, shade(c, 0.75));
          px(r, bx, by - 1, shade(c, 1.25));
        }
      }
    }
  };
}
`;
  return c;
}

function gear(code) {
  const f = 'items-gear.ts';
  let c = swap(code, "import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext } from '../registry';",
    "import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext } from '../registry';\nimport { Raster as __Raster } from '../raster';", f);
  c = swap(c, `    draw(r: Raster, ctx: SpriteDrawContext) {
      art.draw(new Ink(r, ctx), ctx.anim);`, `    draw(r: Raster, ctx: SpriteDrawContext) {
      const __m = ${G}?.clothes;
      const __kind = art === ART.get('tunic') ? 'tunic' : art === ART.get('trousers') ? 'trousers' : null;
      if ((__m === 'A' || __m === 'B') && __kind !== null) {
        if (__m === 'A') __flat(r, ctx, art);
        else __folded(new Ink(r, ctx), __kind);
        outline(r);
        return;
      }
      art.draw(new Ink(r, ctx), ctx.anim);`, f);
  c += `
// ---------- look mock-up: clothes on the ground ----------
/** The garment drawn as it is, then laid on the floor: turned a little, foreshortened, smaller; a shadow under it. */
function __flat(r: Raster, ctx: SpriteDrawContext, art: GearArt): void {
  const tmp = new __Raster(r.width, r.height);
  art.draw(new Ink(tmp, ctx), 'idle');
  const a = project(ctx.origin, ctx.object, 0.5, 0.5, 0);
  const ax = Math.round(a.x);
  const ay = Math.round(a.y) + 1;
  const th = -0.32;
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  const s = 0.86;
  const q = 0.55;
  const drawn: [number, number][] = [];
  for (let dy = -10; dy <= 10; dy += 1) {
    for (let dx = -16; dx <= 16; dx += 1) {
      const ux = dx / s;
      const uy = dy / (s * q);
      const sx = Math.round(ux * cs + uy * sn);
      const sy = Math.round(-ux * sn + uy * cs);
      const p = tmp.get(ax + sx, ay - 1 + sy);
      if (p.a <= 0) continue;
      r.set(ax + dx, ay + dy, p.c, p.a);
      drawn.push([ax + dx, ay + dy]);
    }
  }
  // Its edge: a pixel of the cloth's side under each lowest pixel.
  for (const [x, y] of drawn) if (r.alphaAt(x, y + 1) === 0) r.set(x, y + 1, shade(L, x < ax ? 0.8 : 0.6));
}

/** A folded garment: a small square of cloth, two layers, its folds and a collar or a waistband. */
function __folded(k: Ink, kind: 'tunic' | 'trousers'): void {
  const z = 0.05;
  const u0 = 0.3, u1 = 0.7, v0 = 0.33, v1 = 0.67;
  const quad = [k.pt(u0, v0, z), k.pt(u1, v0, z), k.pt(u1, v1, z), k.pt(u0, v1, z)];
  k.slab(quad, 2, (_x, _y, nx) => tone(0.92 - 0.1 * nx));
  const line = (a: Pt, b: Pt, c: number): void => k.line(a[0], a[1], b[0], b[1], c);
  if (kind === 'tunic') {
    // The sleeves folded behind: two fold lines; the collar at the far edge.
    line(k.pt(0.42, v0 + 0.04, z), k.pt(0.42, v1, z), D);
    line(k.pt(0.58, v0 + 0.04, z), k.pt(0.58, v1, z), D);
    const n = k.pt(0.5, v0 + 0.02, z);
    k.px(n[0], n[1], X);
    k.px(n[0] - 1, n[1], K);
    k.px(n[0] + 1, n[1], K);
    k.px(n[0], n[1] + 1, K);
  } else {
    // The waistband and the crease between the legs.
    line(k.pt(u0 + 0.02, v0 + 0.06, z), k.pt(u1, v0 + 0.06, z), D);
    line(k.pt(0.5, v0 + 0.08, z), k.pt(0.5, v1, z), M);
  }
}
`;
  return c;
}

function furniture(code) {
  const f = 'furniture.ts';
  let c = swap(code, `  if (open) doorLeaf(p, 0.46, 0.1, 0.48, 0.08, 0.94, false);
  else doorLeaf(p, 0.45, 0.08, 0.1, 0.84, 0.94, p.ctx.anim === 'locked');`, `  const __d = ${G}?.door === 'A' || ${G}?.door === 'B';
  if (open) (__d ? __doorLeaf : doorLeaf)(p, 0.46, 0.1, 0.48, 0.08, 0.94, false);
  else (__d ? __doorLeaf : doorLeaf)(p, 0.45, 0.08, 0.1, 0.84, 0.94, p.ctx.anim === 'locked');
  if (__d && !open) __doorIron(p, 0.55, 0.08, 0.84, 0.94);`, f);
  c = swap(c, '      p.finish(spec.outlined ?? true);', `      p.finish(id === 'door' && ${G}?.door === 'B' ? false : (spec.outlined ?? true));`, f);
  c += `
// ---------- look mock-up: doors ----------
/** A door's shut leaf set back in its frame: a step darker, upright boards (a seam every fourth of its width), no panels. */
function __doorLeaf(p: Pen, u: number, v: number, du: number, dv: number, dz: number, locked: boolean): void {
  p.shaded(u, v, 0, du, dv, dz, (side, a, b) => {
    if (side === 'top') return L;
    if (side !== 'front' && side !== 'back') return M;
    if (locked && b > 0.42 && b < 0.54) return LOCK_RED;
    if (a < 0.05 || a > 0.95 || b < 0.04) return K;
    return (a * 4) % 1 < 0.1 ? K : D;
  });
}

/** A ring pull on the leaf's front, in iron (an accent). */
function __doorIron(p: Pen, u: number, v: number, dv: number, dz: number): void {
  const IRON = 0x2a2a30;
  const SHINE = 0xb0b0bc;
  p.in('accent', () => {
    const c = p.at(u, v + dv * 0.85, 0.42 * dz);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, 1], [0, 2]]) p.r.set(c.x + dx, c.y + dy, IRON);
    p.r.set(c.x - 1, c.y - 1, SHINE);
    p.r.set(c.x, c.y - 2, SHINE);
  });
}
`;
  return c;
}

function goods(code) {
  const f = 'items-goods.ts';
  let c = swap(code, "import { defineSprite, type SpriteDef, type SpriteDrawContext } from '../registry';",
    "import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext } from '../registry';", f);
  c = swap(c, '  const colour = new Int32Array(w * h);', '  const colour = new Int32Array(w * h);\n  const __nz = new Float64Array(w * h);\n  const __ny = new Float64Array(w * h);', f);
  c = swap(c, '        colour[i] = shade(s.shader(s.toLocal(hx, hy, hz), n), lightOf(n));', '        colour[i] = shade(s.shader(s.toLocal(hx, hy, hz), n), lightOf(n));\n        __nz[i] = n.z;\n        __ny[i] = n.y;', f);
  c = swap(c, '  for (const { t, d } of scene.decals) {', `  if (__metal) {
    // The ingot's front top edges catch the light: a pale rim and a glint, in their own colour.
    const was = setPaint(ctx, 'accent');
    const first = new Map<number, [number, number]>();
    for (let py = 0; py < h - 1; py += 1) {
      for (let px = 0; px < w; px += 1) {
        const i = py * w + px;
        const id = ids[i] as number;
        if (id < 0 || edge[i] === 1 || (__nz[i] as number) < 0.8) continue;
        const j = i + w;
        if ((ids[j] as number) !== id || (__nz[j] as number) > 0.5 || (__ny[j] as number) < 0.5) continue;
        r.set(px, py, 0xeef0f2);
        const f0 = first.get(id);
        if (f0 === undefined || px < f0[0]) first.set(id, [px, py]);
      }
    }
    for (const [gx, gy] of first.values()) {
      r.set(gx + 1, gy, 0xffffff);
      r.set(gx + 1, gy - 1, 0xffffff, 0.6);
    }
    setPaint(ctx, was);
  }
  for (const { t, d } of scene.decals) {`, f);
  c = swap(c, `    draw(r, ctx) {
      const scene = new Scene();`, `    draw(r, ctx) {
      __metal = (${G}?.bars === 'A' || ${G}?.bars === 'B') && (key === 'item:bar' || key === 'pile:bar' || key === 'item-cat:bar');
      const scene = new Scene();`, f);
  c = swap(c, `      k.add(pIngot(0, 0, 0, 0.4, 0.18, 0.1, 0.22), (p, n) => (n.z > 0.8 && Math.abs(p.x) < 0.06 && Math.abs(p.y) < 0.025 ? L : W));`,
    `      if (${G}?.bars === 'B') k.add(pIngot(0, 0, 0, 0.44, 0.2, 0.11, 0.2), (_p, n) => (n.z > 0.8 ? W : M));
      else k.add(pIngot(0, 0, 0, 0.4, 0.18, 0.1, 0.22), (p, n) => (n.z > 0.8 && Math.abs(p.x) < 0.06 && Math.abs(p.y) < 0.025 ? L : W));`, f);
  c = swap(c, "  bar: courses('bar', [[[0, -0.2], [0, 0], [0, 0.2]], [[-0.09, 0], [0.09, 0]], [[0, 0]]], 0.1),",
    "  bar: __barPile(courses('bar', [[[0, -0.2], [0, 0], [0, 0.2]], [[-0.09, 0], [0.09, 0]], [[0, 0]]], 0.1), { head: 8, draw: (k) => { for (const [y, z] of [[-0.11, 0], [0.11, 0], [0, 0.11]] as const) place((ROWS['bar'] as Row).draw, k, 0, y, z, 0); } }),", f);
  c += `
// ---------- look mock-up: bars ----------
let __metal = false;
function __barPile(now: Pile, b: Pile): Pile {
  return { head: Math.max(now.head, b.head), draw: (k) => (${G}?.bars === 'B' ? b : now).draw(k) };
}
`;
  return c;
}

const FILES = [
  ['src/render/sprites/art/plants.ts', plants],
  ['src/render/sprites/art/items-gear.ts', gear],
  ['src/render/sprites/art/furniture.ts', furniture],
  ['src/render/sprites/art/items-goods.ts', goods],
];

export const plugins = [{
  name: 'look-things-mockups',
  enforce: 'pre',
  transform(code, id) {
    if (process.env.NOPATCH) return null;
    const p = id.replace(/\\/g, '/').split('?')[0];
    for (const [file, fn] of FILES) if (p.endsWith(file)) return fn(code);
    return null;
  },
}];
