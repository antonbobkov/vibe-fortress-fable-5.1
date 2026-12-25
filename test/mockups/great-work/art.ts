/** The great works' pictures, mock-up code, NOT FOR MASTER: the colossus by stages, the bell and its pit, the road's gate. */
import { defineSprite, setPaint, SPRITES, type SpriteDrawContext } from '@render/sprites/registry';
import { drawBox, hash01, lit, outline, project, shade, type Face, type Raster, type Rgb } from '@render/sprites/raster';

const WOOD = 0x9a6c3e; const WOOD_D = 0x6e4a28; const ROPE = 0xc8ac74; const GOLD = 0xe8b83a; const STEEL = 0xb8c4d0;
type Shade = (f: Face, a: number, b: number, px: number, py: number) => number;

/** A pen over the 3 x 3 whose front tile (highest u and v) the sprite is set on: 0,0 is the middle. */
class Big {
  constructor(readonly r: Raster, readonly ctx: SpriteDrawContext, readonly top = Infinity) {}
  /** A box about (x, y) with its foot at z; clipped at `top`. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, c: Rgb | Shade): void {
    if (z >= this.top) return;
    const dz = Math.min(h, this.top - z);
    drawBox(this.r, this.ctx.origin, this.ctx.object, { u: x - w / 2 - 0.5, v: y - d / 2 - 0.5, z, du: w, dv: d, dz }, typeof c === 'number' ? (f, _a, _b, px, py) => lit(f, shade(c, 0.95 + 0.1 * hash01(px, py))) : (f, a, b, px, py) => lit(f, c(f, a, (b * dz) / h, px, py)));
  }
  at(x: number, y: number, z: number): { x: number; y: number } { const p = project(this.ctx.origin, this.ctx.object, x - 0.5, y - 0.5, z); return { x: Math.round(p.x), y: Math.round(p.y) }; }
  line(a: [number, number, number], b: [number, number, number], c: Rgb, wide = 1): void {
    const p = this.at(...a), q = this.at(...b);
    for (let k = 0; k < wide; k += 1) this.r.line(p.x + k, p.y, q.x + k, q.y, k === 0 ? c : shade(c, 0.75));
  }
}
const g = (v: number): Rgb => { const n = Math.round(Math.max(0, Math.min(1, v)) * 255); return (n << 16) | (n << 8) | n; };
/** Stone in courses: joints every `course` of a face `wide` by `high`, a little weather. */
const stone = (wide: number, high: number, base = 0.94): Shade => (f, a, b, px, py) => {
  const n = (hash01(px, py, 7) - 0.5) * 0.09;
  if (f === 'top') return g(base + 0.05 + n);
  const row = Math.floor(b * high); const jy = (b * high) % 1; const ax = a * wide + (row % 2) * 0.5; const jx = ax % 1;
  if (jy < 0.14 || jx < 0.07) return g(base - 0.24 + n);
  return g(base - 0.06 * hash01(row, Math.floor(ax), 3) + n);
};

type Pt = readonly [number, number];
/** The king, seen from the front, his feet at (0, 0) of the plinth's top; `cut` is the height the work has reached. */
function king(p: Big, cut = 999, boots = false): void {
  const { r, ctx } = p;
  const o = p.at(0, 0.25, 1.4);
  const q = (v: number): number => Math.round(Math.max(0.16, Math.min(1, v)) * 9) / 9;
  // The top of a work under way steps by blocks.
  const over = (x: number, up: number): boolean => up > cut + (Math.floor((x + 60) / 9) % 3) * 4 - 4;
  type Paint = (x: number, up: number, n: number) => number;
  const fill = (pts: readonly Pt[], paint: Paint, edge = 0.3, colour?: Rgb): void => {
    const lo = Math.min(...pts.map((t) => t[1])), hi = Math.max(...pts.map((t) => t[1]));
    const span = (up: number): [number, number] | null => {
      const xs: number[] = [];
      pts.forEach((s0, k) => { const s1 = pts[(k + 1) % pts.length] as Pt; const y = up + 0.5; if ((s0[1] <= y) !== (s1[1] <= y)) xs.push(s0[0] + ((y - s0[1]) / (s1[1] - s0[1])) * (s1[0] - s0[0])); });
      return xs.length < 2 ? null : [Math.round(Math.min(...xs)), Math.round(Math.max(...xs))];
    };
    for (let up = Math.floor(lo); up < hi; up += 1) {
      const at = span(up); if (at === null) continue;
      const [x0, x1] = at; const above = span(up + 1), below = span(up - 1);
      for (let x = x0; x <= x1; x += 1) {
        if (over(x, up)) continue;
        const rim = x === x0 || x === x1 || above === null || x < above[0] || x > above[1] || below === null || x < below[0] || x > below[1];
        const n = ((x - x0) / Math.max(1, x1 - x0)) * 2 - 1;
        const v = rim ? edge : q(paint(x, up, n) * (1.02 - Math.max(0, n + 0.35) * 0.34) + (hash01(x + 90, up, 5) - 0.5) * 0.07);
        r.set(o.x + x, o.y - up, colour === undefined ? g(v) : shade(colour, rim ? 0.5 : v));
      }
    }
  };
  const both = (pts: readonly Pt[], paint: Paint, edge?: number, colour?: Rgb): void => { fill(pts, paint, edge, colour); fill(pts.map(([x, y]) => [-x, y] as const), paint, edge, colour); };
  const flat = (v: number): Paint => () => v;
  // The cloak, wide behind him, with fur at the shoulders.
  if (!boots) fill([[-30, 0], [-33, 30], [-31, 66], [-20, 82], [20, 82], [31, 66], [33, 30], [30, 0]], (x) => (Math.sin(x * 0.75) > 0.35 ? 0.62 : 0.5));
  // Boots.
  both([[5, 0], [5, 13], [8, 16], [20, 16], [23, 12], [24, 0]], (_x, up) => (up > 11 ? 0.95 : up < 3 ? 0.5 : 0.72));
  if (boots) return;
  // The mail skirt in folds.
  fill([[-24, 13], [-21, 40], [21, 40], [24, 13]], (x, up) => (up < 17 ? 0.98 : up < 19 ? 0.5 : Math.abs((((x + 60) % 8) / 8) - 0.5) < 0.14 ? 0.55 : 0.8));
  // The body in mail.
  fill([[-22, 40], [-25, 62], [-22, 78], [22, 78], [25, 62], [22, 40]], (x, up) => (((x + 60) >> 1) + (up >> 1)) % 2 === 0 ? 0.86 : 0.68);
  fill([[-23, 37], [-23, 44], [23, 44], [23, 37]], (_x, up) => (up === 38 || up === 42 ? 0.9 : 0.55));
  // The axe before him: the shaft, the head on the plinth, two bearded blades.
  fill([[-2, 10], [-2, 52], [2, 52], [2, 10]], flat(0.9));
  both([[2, 5], [2, 17], [10, 20], [18, 25], [21, 12], [18, -3], [10, 3]], (x) => (Math.abs(x) > 15 ? 1.05 : Math.abs(x) === 12 ? 0.5 : 0.84));
  fill([[-4, 2], [-4, 21], [4, 21], [4, 2]], (_x, up) => (up === 8 || up === 15 ? 0.5 : 0.95));
  // The arms: round shoulders, bracers, hands on the shaft's end.
  both([[22, 74], [32, 70], [35, 60], [33, 50], [25, 47], [22, 56]], (_x, up) => (up < 54 ? 0.6 : 0.88));
  both([[33, 55], [34, 47], [24, 42], [6, 45], [5, 53], [21, 55], [27, 58]], (x) => (Math.abs(x) > 13 && Math.abs(x) < 24 ? (Math.abs(x) % 4 === 0 ? 0.55 : 0.98) : 0.84));
  fill([[-8, 44], [-9, 55], [9, 55], [8, 44]], (x, up) => ((up + (x < 0 ? 0 : 2)) % 4 === 0 ? 0.5 : 0.95));
  both([[14, 80], [24, 81], [35, 75], [36, 66], [30, 63], [20, 68]], (x, up) => (hash01(x >> 1, up >> 1, 4) > 0.5 ? 0.98 : 0.7));
  // The head: a broad face, the nose, the brows, the beard to the belt.
  fill([[-14, 78], [-16, 90], [-14, 101], [14, 101], [16, 90], [14, 78]], flat(0.9));
  fill([[-15, 87], [-18, 74], [-13, 60], [-5, 50], [0, 47], [5, 50], [13, 60], [18, 74], [15, 87], [7, 88], [0, 86], [-7, 88]], (x, up) => (Math.abs((((x + 60 + Math.round(Math.sin(up * 0.35) * 1.2)) % 5) / 5) - 0.4) < 0.15 ? 0.6 : 1.04));
  both([[1, 87], [3, 90], [11, 88], [15, 82], [8, 84]], flat(1.08));
  both([[4, 94], [4, 97], [13, 98], [14, 95]], flat(1.05));
  both([[6, 91], [6, 94], [10, 94], [10, 91]], flat(0.16), 0.16);
  fill([[-3, 86], [-4, 90], [-2, 96], [2, 96], [4, 90], [3, 86]], flat(1.05), 0.5);
  // The helm, and the gold: the crown on it, the buckle, rings in the beard.
  fill([[-16, 97], [-16, 104], [-10, 111], [0, 114], [10, 111], [16, 104], [16, 97]], (x) => (Math.abs(x) < 2 ? 1.05 : 0.85));
  const before = setPaint(ctx, 'accent');
  if (cut > 110) {
for (const x of [-15, -8, 0, 8, 15]) fill([[x - 4, 102], [x + (x < 0 ? -1 : x > 0 ? 1 : 0), x === 0 ? 119 : 114], [x + 4, 102]], flat(1), 0.55, GOLD);
    fill([[-18, 97], [-18, 105], [18, 105], [18, 97]], (_x, up) => (up < 99 || up > 102 ? 0.75 : 1.05), 0.5, GOLD);
    for (const x of [-10, 0, 10]) { r.rect(o.x + x - 1, o.y - 102, 3, 3, 0xc03028); r.set(o.x + x - 1, o.y - 102, 0xff8070); }
    for (const x of [-9, 9]) r.rect(o.x + x - 2, o.y - 62, 4, 3, GOLD);
    fill([[-5, 36], [-5, 45], [5, 45], [5, 36]], (x, up) => (Math.abs(x) < 3 && up > 38 && up < 42 ? 0.55 : 1), 0.6, GOLD);
  }
  setPaint(ctx, before);
}

function plinth(p: Big): void {
  p.box(0, 0, 0, 2.9, 2.9, 0.55, stone(6, 1.4));
  p.box(0, 0, 0.55, 2.5, 2.5, 0.85, (f, a, b, px, py) => {
    // Runes along the plinth's band.
    if (f !== 'top' && b > 0.3 && b < 0.72) { const k = Math.floor(a * 13); return g((k % 2 === 1 && hash01(k, Math.floor(b * 9), f === 'u' ? 1 : 2) > 0.42 ? 0.45 : 0.8) + (hash01(px, py) - 0.5) * 0.05); }
    return g((f === 'top' ? 0.98 : b < 0.16 ? 1 : 0.9) + (hash01(px, py, 3) - 0.5) * 0.08);
  });
}

function scaffold(p: Big, high: number, front: boolean): void {
  const before = setPaint(p.ctx, 'accent');
  const e = 1.28;
  const poles: [number, number][] = front ? [[-e, e], [0, e], [e, e], [e, -0.1]] : [[-e, -e], [0, -e], [e, -e], [-e, 0]];
  for (const [x, y] of poles) p.box(x, y, 0, 0.1, 0.1, high + 0.5, WOOD_D);
  for (const z of [1.9, high]) {
    if (front) { p.box(0, e - 0.02, z, 2.7, 0.3, 0.09, (f, a) => (f === 'top' ? ((a * 7) % 1 < 0.14 ? WOOD_D : WOOD) : WOOD_D)); p.box(e - 0.02, 0, z, 0.3, 2.4, 0.09, (f, _a, b) => (f === 'top' ? ((b * 7) % 1 < 0.14 ? WOOD_D : WOOD) : WOOD_D)); } else p.box(0, -e, z, 2.7, 0.3, 0.09, WOOD);
  }
  if (front) {
    p.line([-e, e, 0.2], [0, e, 1.9], WOOD_D); p.line([0, e, 1.9], [e, e, high], WOOD_D); p.line([e, e, 0.2], [e, -0.1, 1.9], WOOD_D);
    // A ladder against the front.
    p.line([-0.95, e + 0.2, 0], [-0.75, e + 0.05, high + 0.2], WOOD, 1); p.line([-0.68, e + 0.2, 0], [-0.48, e + 0.05, high + 0.2], WOOD, 1);
    for (let k = 1; k < high * 2.6; k += 1) { const z = k / 2.6; const t = z / high; p.line([-0.95 + t * 0.2, e + 0.2 - t * 0.15, z], [-0.68 + t * 0.2, e + 0.2 - t * 0.15, z], WOOD); }
  }
  setPaint(p.ctx, before);
}

/** The hoist over the work, a block on its rope. */
function crane(p: Big, z: number): void {
  const before = setPaint(p.ctx, 'accent');
  p.box(-0.9, -0.9, 0.2, 0.13, 0.13, z + 2.1, WOOD_D);
  p.line([-0.9, -0.9, z + 2.2], [0.75, 0.75, z + 2.9], WOOD, 3); p.line([-0.9, -0.9, z + 1.1], [0.1, 0.1, z + 2.6], WOOD_D, 2);
  p.line([0.72, 0.72, z + 2.85], [0.72, 0.72, z + 1.35], ROPE);
  setPaint(p.ctx, before);
  p.box(0.72, 0.72, z + 0.95, 0.5, 0.5, 0.42, stone(1, 1));
}

defineSprite({
  key: 'building:colossus', size: { w: 120, h: 200 }, anchor: { x: 60, y: 176 }, facings: 1, frames: { footing: 1, plinth: 1, half: 1, done: 1, boots: 1 }, tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext) {
    const a = ctx.anim;
    if (a === 'boots') { const b = new Big(r, ctx); plinth(b); king(b, 999, true); outline(r); return; }
    if (a === 'done') { const p = new Big(r, ctx); plinth(p); king(p); outline(r); return; }
    const p = new Big(r, ctx);
    if (a === 'footing') { p.box(0, 0, 0, 2.9, 2.9, 0.16, stone(6, 1, 0.8)); p.box(-0.5, -0.6, 0.16, 1.7, 1.5, 0.36, stone(4, 1)); outline(r); return; }
    if (a === 'plinth') { scaffold(p, 1.9, false); plinth(p); scaffold(p, 1.9, true); outline(r); return; }
    scaffold(p, 5, false); plinth(p);
    king(p, 58);
    scaffold(p, 5, true); crane(p, 5.2);
    outline(r);
  },
});

/** The bell in its frame, on 2 x 2; set on the front tile. */
defineSprite({
  key: 'building:great_bell', size: { w: 100, h: 150 }, anchor: { x: 50, y: 122 }, facings: 1, frames: { idle: 1, pour: 1 }, tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext) {
    const p = new Big(r, ctx);
    if (ctx.anim === 'pour') {
      // The casting pit, the clay mould in it, the runnel of bronze.
      p.box(0, 0, 0, 2.2, 2.2, 0.3, (f, a, b, px, py) => (f === 'top' && a > 0.12 && a < 0.88 && b > 0.12 && b < 0.88 ? shade(0x4a3020, 0.7 + 0.5 * hash01(px, py)) : shade(0x8a8078, 0.8 + 0.3 * hash01(px >> 1, py >> 1))));
      const c = p.at(0, 0, 0.3);
      for (let y = 0; y < 34; y += 1) { const w = Math.round(9 + 11 * (y / 34) ** 1.6); for (let x = -w; x <= w; x += 1) { const l = 1 - Math.abs(x / w + 0.35) * 0.45; r.set(c.x + x, c.y - 30 + y + Math.round(Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) * 4), shade(0x9a6a48, l * (0.85 + 0.2 * hash01(x + 50, y)))); } }
      for (const y of [6, 16, 26]) { const w = Math.round(9 + 11 * (y / 34) ** 1.6); for (let x = -w; x <= w; x += 1) r.set(c.x + x, c.y - 30 + y + Math.round(Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) * 4), 0x4a4a52); }
      outline(r);
      const before = setPaint(ctx, 'glow');
      for (let k = 0; k < 26; k += 1) for (let j = 0; j < 3; j += 1) r.set(c.x + 4 + k, c.y - 32 - Math.round(k * 0.55) + j, j === 1 ? 0xffe890 : 0xff9a28);
      for (let x = -5; x <= 5; x += 1) for (let y = 0; y < 3; y += 1) r.set(c.x + x, c.y - 31 + y, y === 1 ? 0xffe890 : 0xff9a28);
      setPaint(ctx, before);
      // The crucible it runs from, on its post.
      const k0 = { x: c.x + 32, y: c.y - 48 };
      for (let y = 0; y < 11; y += 1) for (let x = -7; x <= 7; x += 1) if (Math.abs(x) <= 7 - (y > 7 ? y - 7 : 0)) r.set(k0.x + x, k0.y + y, shade(0x5a5a64, 1.2 - Math.abs(x + 3) * 0.07));
      r.line(k0.x + 6, k0.y + 10, k0.x + 6, k0.y + 44, WOOD_D); r.line(k0.x + 7, k0.y + 10, k0.x + 7, k0.y + 44, WOOD);
      setPaint(ctx, 'glow'); for (let x = -5; x <= 5; x += 1) r.set(k0.x + x, k0.y, 0xffc850); setPaint(ctx, before);
      return;
    }
    // The frame: a stone sill, two pairs of posts, a beam.
    p.box(0, 0, 0, 2.3, 1.7, 0.22, (f, a, b, px, py) => shade(0x8c8680, 0.86 + 0.2 * hash01(px, py) - (f !== 'top' && (a * 5) % 1 < 0.08 ? 0.25 : 0)));
    p.box(-1.0, 0, 0.22, 0.24, 0.34, 4.2, WOOD_D);
    const c = p.at(0, 0, 3.75);
    const H = 38;
    for (let y = 0; y < H; y += 1) {
      const t = y / (H - 1);
      const w = t < 0.12 ? 7 + t * 45 : 12.4 + 3 * t + 10 * Math.max(0, t - 0.62) ** 1.25 * 1.9;
      const band = (y > 6 && y < 9) || (y > 26 && y < 29) || y > H - 4;
      for (let x = -Math.round(w); x <= Math.round(w); x += 1) {
        const n = x / w; const sag = Math.round(Math.sqrt(Math.max(0, 1 - n * n)) * 3.4);
        let l = 0.95 - Math.abs(n + 0.4) * 0.55; if (Math.abs(n + 0.45) < 0.09) l = 1.35; if (band) l *= 1.16;
        const rune = y > 14 && y < 22 && Math.abs(n) < 0.8 && hash01(Math.floor((x + 40) / 3), Math.floor(y / 2), 9) > 0.55 && (x + 40) % 3 !== 0;
        r.set(c.x + x, c.y + y + sag, shade(rune ? 0x7a4a1c : 0xd08a3c, Math.min(1.3, l)));
      }
    }
    // The clapper.
    r.rect(c.x - 2, c.y + H + 2, 5, 5, 0x4a3420);
    p.box(1.0, 0, 0.22, 0.24, 0.34, 4.2, WOOD_D);
    p.box(0, 0, 4.42, 2.7, 0.4, 0.4, (f, _a, b) => (f === 'top' ? WOOD : b < 0.2 || b > 0.8 ? WOOD_D : WOOD));
    p.box(0, 0, 4.0, 0.3, 0.44, 0.9, STEEL);
    p.line([1.1, 0.3, 4.3], [1.1, 0.5, 1.2], ROPE);
    outline(r);
  },
});

/** The road's gate, across three tiles of v: two carved posts and a lintel; set on its front (highest v) tile. */
defineSprite({
  key: 'building:road_gate', size: { w: 130, h: 150 }, anchor: { x: 44, y: 118 }, facings: 1, frames: { idle: 1 }, tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext) {
    const p = new Big(r, ctx);
    const post = (y: number): void => {
      p.box(1, y, 0, 0.95, 0.9, 0.5, stone(2, 1));
      p.box(1, y, 0.5, 0.75, 0.7, 2.5, (f, a, b, px, py) => (f !== 'top' && Math.abs(a - 0.5) < 0.24 && (b * 8) % 1 < 0.62 && hash01(Math.floor(a * 9), Math.floor(b * 16)) > 0.4 ? g(0.5) : g(0.9 + (hash01(px, py) - 0.5) * 0.08)));
      p.box(1, y, 3.0, 0.98, 0.95, 0.36, stone(2, 1, 1));
    };
    post(-1.9); post(1.9);
    p.box(1, 0, 3.36, 0.8, 5.0, 0.95, (f, a, b, px, py) => (f === 'u' && b > 0.25 && b < 0.78 && Math.floor(a * 30) % 2 === 1 && hash01(Math.floor(a * 30), Math.floor(b * 7)) > 0.35 ? g(0.42) : g(0.92 + (hash01(px, py) - 0.5) * 0.08)));
    p.box(1, 0, 4.31, 0.9, 2.4, 0.4, stone(4, 1, 1));
    p.box(1, 0, 4.7, 0.6, 1.0, 0.6, stone(2, 1, 1));
    outline(r);
  },
});

/** The stages as pictures of their own for the pages, in granite's colour whatever the panel. */
const GRANITE: Rgb = 0xb4b0a8;
const col = SPRITES.get('building:colossus');
if (col !== undefined) for (const [k, anim] of ['footing', 'plinth', 'half', 'done'].entries()) {
  defineSprite({
    key: `icon:work/colossus_${k + 1}`, size: { w: 120, h: 200 }, anchor: { x: 60, y: 176 }, facings: 1, frames: { idle: 1 }, tint: 'none',
    draw(r: Raster, ctx: SpriteDrawContext) {
      const { paint: _p, ...plain } = ctx;
      col.draw(r, { ...plain, anim });
      for (let y = 0; y < 200; y += 1) for (let x = 0; x < 120; x += 1) { const { c, a } = r.get(x, y); if (a > 0 && ((c >> 16) & 255) === ((c >> 8) & 255) && ((c >> 8) & 255) === (c & 255)) r.set(x, y, shade(GRANITE, (c & 255) / 255)); }
    },
  });
}
