/**
 * T-948: the gear items' art: weapons, armour, ammunition, tools, containers, clothing and the
 * furniture rows of `items.json`, as items lying on a floor, in the classic code-drawn style of 23
 * § Graphical mode (lit tops, sides at 0.8 and 0.6, a one-pixel dark outline, whole pixels), in the
 * steep basis.
 *
 * Every row of the `weapon`, `armor`, `ammo`, `tool`, `container`, `clothing` and `furniture`
 * categories is drawn under its own key, `item:<id>`; the art-items-goods batch draws the other
 * rows. The categories are drawn as the shared `item-cat:<path>` pictures (a row of the category
 * lends its drawing; furniture is a crate), so a new row is drawn as its kind until it has art of
 * its own.
 *
 * - **One facing.** An item has no facing in the world: it is drawn once, lying as it fell, and the
 *   facings to the left are its mirror.
 * - **States are animations.** `idle` is one item. A stackable row (ammunition, candles,
 *   firebrands, spikes) has `pile`, drawn for a stack of more than one; a container (barrel, bag,
 *   bin, bucket, pot, basket) has `full`, drawn while it holds something, `idle` being empty. An
 *   arrow and a bolt have `strewn`, one spent on the ground, small and thin, lying four ways.
 * - **Tints.** Every picture is neutral greys coloured by its material (`tint: 'material'`), its
 *   brightest metal or cloth in white; a haft, a grip or a strap is a darker grey of the same
 *   material. The staff and the wand name their own colour, which tints them the same way. An
 *   arrow's and a bolt's fletching and head are drawn in their own colours in every state (pale
 *   feathers, steel), on the accent layer.
 * - **Frames.** 34 px wide (the tile's diamond and its outline), `head + 26` px tall with the tile's
 *   top centre at (17, head + 13), as the furniture batch's frames.
 */

import {
  drawBox,
  grey,
  lit,
  litBox,
  outline,
  project,
  Raster,
  shade,
  type Face,
  type Rgb,
} from '../raster';
import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext } from '../registry';

// ---------- the frame ----------

/** A frame is the tile's diamond (32 × 24) with a pixel of outline round it, and `head` px above. */
const FRAME_W = 34;

function frame(head: number): Pick<SpriteDef, 'size' | 'anchor'> {
  return { size: { w: FRAME_W, h: head + 26 }, anchor: { x: FRAME_W / 2, y: head + 13 } };
}

// ---------- greys ----------

/** The greys a material-tinted picture is drawn in: white takes the material's colour exactly. */
const W = grey(255);
const L = grey(216);
const M = grey(176);
const D = grey(128);
const K = grey(84);
/** A hole, an inside or a gap: dark whatever the material. */
const X = grey(40);
/** No pixel. */
const NO = -1;

/** A light level (about 0.3 … 1) as one of the greys. */
function tone(v: number): Rgb {
  return v >= 0.93 ? W : v >= 0.8 ? L : v >= 0.64 ? M : v >= 0.47 ? D : K;
}

/** A rounded surface lit from the upper left: `nx`, `ny` from −1 to 1 across it. */
function round(nx: number, ny: number, lift = 0): Rgb {
  return tone(0.84 + lift - 0.24 * nx - 0.16 * ny);
}

/** A cylinder's side: 0.8 on its left, 0.6 on its right, a band of 0.7 between. */
function sideLight(nx: number): number {
  return nx < -0.3 ? 0.8 : nx < 0.35 ? 0.7 : 0.6;
}

// ---------- the ink ----------

/** A pixel's colour, or a function of the pixel (relative to the tile's top centre) and its place in the shape (−1 … 1). */
type Paint = number | ((x: number, y: number, nx: number, ny: number) => number);

type Pt = readonly [number, number];

function paintAt(p: Paint, x: number, y: number, nx: number, ny: number): number {
  return typeof p === 'number' ? p : p(x, y, nx, ny);
}

/** Whether a point lies inside a polygon (even-odd). */
function inside(pts: readonly Pt[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i] as Pt;
    const [xj, yj] = pts[j] as Pt;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** The row of the line things lie along: a 3:1 slope rising to the right through the tile's centre. */
function ly(x: number): number {
  return 1 + Math.round(-x / 3);
}

/**
 * Drawing in pixels relative to the tile's top centre (the floor's middle), in the frame's own
 * pixels, and in boxes of the object basis.
 */
class Ink {
  private ox = 0;
  private oy = 0;
  private readonly ax: number;
  private readonly ay: number;

  constructor(
    readonly r: Raster,
    readonly ctx: SpriteDrawContext,
  ) {
    const a = project(ctx.origin, ctx.object, 0.5, 0.5, 0);
    this.ax = Math.round(a.x);
    this.ay = Math.round(a.y);
  }

  px(x: number, y: number, c: number): void {
    if (c >= 0) this.r.set(this.ax + this.ox + x, this.ay + this.oy + y, c);
  }

  /** The pixel, relative to the tile's top centre, of a point of the object basis ((u, v) from the tile's corner). */
  pt(u: number, v: number, z: number): Pt {
    const s = project(this.ctx.origin, this.ctx.object, u, v, z);
    return [Math.round(s.x) - this.ax, Math.round(s.y) - this.ay];
  }

  /** Draw `f` moved by (dx, dy). */
  at(dx: number, dy: number, f: () => void): void {
    this.ox += dx;
    this.oy += dy;
    f();
    this.ox -= dx;
    this.oy -= dy;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Rgb): void {
    const x = this.ax + this.ox;
    const y = this.ay + this.oy;
    this.r.line(x + x0, y + y0, x + x1, y + y1, c);
  }

  rect(x0: number, y0: number, w: number, h: number, p: Paint): void {
    for (let y = y0; y < y0 + h; y += 1)
      for (let x = x0; x < x0 + w; x += 1)
        this.px(
          x,
          y,
          paintAt(
            p,
            x,
            y,
            w > 1 ? ((x - x0) / (w - 1)) * 2 - 1 : 0,
            h > 1 ? ((y - y0) / (h - 1)) * 2 - 1 : 0,
          ),
        );
  }

  /** A filled polygon, its corners on pixel corners. */
  poly(pts: readonly Pt[], p: Paint): void {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const hx = Math.max(1, (x1 - x0) / 2);
    const hy = Math.max(1, (y1 - y0) / 2);
    for (let y = Math.floor(y0); y < Math.ceil(y1); y += 1) {
      for (let x = Math.floor(x0); x < Math.ceil(x1); x += 1)
        if (inside(pts, x + 0.5, y + 0.5))
          this.px(x, y, paintAt(p, x, y, (x + 0.5 - cx) / hx, (y + 0.5 - cy) / hy));
    }
  }

  /** A filled ellipse centred on the pixel (cx, cy). */
  ellipse(cx: number, cy: number, rx: number, ry: number, p: Paint): void {
    const ex = rx + 0.5;
    const ey = ry + 0.5;
    for (let y = -ry; y <= ry; y += 1) {
      for (let x = -rx; x <= rx; x += 1)
        if ((x / ex) ** 2 + (y / ey) ** 2 <= 1)
          this.px(cx + x, cy + y, paintAt(p, cx + x, cy + y, x / ex, y / ey));
    }
  }

  /** A flat thing lying on the floor, `t` px thick: its edge below in side light, then its top. */
  slab(pts: readonly Pt[], t: number, p: Paint): void {
    const cx = pts.reduce((n, [x]) => n + x, 0) / pts.length;
    for (let k = t; k >= 1; k -= 1)
      this.poly(
        pts.map(([x, y]) => [x, y + k] as Pt),
        (x) => shade(L, x + 0.5 < cx ? 0.8 : 0.6),
      );
    this.poly(pts, p);
  }

  /** A flat round thing lying on the floor, `t` px thick. */
  disc(cx: number, cy: number, rx: number, ry: number, t: number, p: Paint): void {
    for (let k = t; k >= 1; k -= 1)
      this.ellipse(cx, cy + k, rx, ry, (x) => shade(L, x < cx ? 0.8 : 0.6));
    this.ellipse(cx, cy, rx, ry, p);
  }

  /**
   * An upright cylinder standing on the floor: its bottom ellipse centred on (cx, by), `h` px tall,
   * its side painted by `side` (`nx` across, `ny` 0 at the top to 1 at the foot), its top by `top`.
   */
  cyl(
    cx: number,
    by: number,
    rx: number,
    ry: number,
    h: number,
    side: Paint,
    top: Paint | null,
  ): void {
    const ex = rx + 0.5;
    const ey = ry + 0.5;
    for (let x = -rx; x <= rx; x += 1) {
      const foot = Math.floor(ey * Math.sqrt(Math.max(0, 1 - (x / ex) ** 2)));
      for (let y = by - h; y <= by + foot; y += 1)
        this.px(
          cx + x,
          y,
          paintAt(side, cx + x, y, x / ex, (y - (by - h)) / Math.max(1, h + foot)),
        );
    }
    if (top !== null) this.ellipse(cx, by - h, rx, ry, top);
  }

  /** A dome on the floor: its foot an ellipse round (cx, by), `h` px high, shaded round. */
  dome(
    cx: number,
    by: number,
    rx: number,
    ry: number,
    h: number,
    p: Paint = (_x, _y, nx, ny) => round(nx, ny),
  ): void {
    const ex = rx + 0.5;
    for (let y = by - h; y <= by + ry; y += 1) {
      for (let x = -rx; x <= rx; x += 1) {
        const up = y <= by ? (by - y) / (h + 0.5) : (y - by) / (ry + 0.5);
        if ((x / ex) ** 2 + up ** 2 > 1) continue;
        this.px(cx + x, y, paintAt(p, cx + x, y, x / ex, y <= by ? -up : up));
      }
    }
  }

  /** A box of the object basis, its faces lit, (u, v) from the tile's corner. */
  box(u: number, v: number, z: number, du: number, dv: number, dz: number, c: Rgb): void {
    litBox(this.r, this.origin(), this.ctx.object, { u, v, z, du, dv, dz }, c);
  }

  /** A box whose faces are painted by a shader before their light; −1 is a hole. */
  shaded(
    u: number,
    v: number,
    z: number,
    du: number,
    dv: number,
    dz: number,
    shader: (face: Face, a: number, b: number) => number,
  ): void {
    drawBox(this.r, this.origin(), this.ctx.object, { u, v, z, du, dv, dz }, (face, a, b) => {
      const c = shader(face, a, b);
      return c < 0 ? -1 : lit(face, c);
    });
  }

  private origin(): { x: number; y: number } {
    return { x: this.ctx.origin.x + this.ox, y: this.ctx.origin.y + this.oy };
  }

  /** Columns along the lying line: at each x from x0 to x1, `cols` from `dy` below the line, top to bottom. */
  seg(x0: number, x1: number, dy: number, cols: readonly number[]): void {
    for (let x = x0; x <= x1; x += 1) cols.forEach((c, i) => this.px(x, ly(x) + dy + i, c));
  }

  /** One column across the lying line. */
  col(x: number, dy: number, cols: readonly number[]): void {
    this.seg(x, x, dy, cols);
  }
}

// ---------- registering ----------

type Draw = (k: Ink, anim: string) => void;

interface GearArt {
  readonly head: number;
  readonly frames: Readonly<Record<string, number>>;
  readonly draw: Draw;
  /** The outline's opacity in an animation (1 by default): a spent shot's is faint, so the ground shows past it. */
  readonly edge?: (anim: string) => number;
  /** T-1282: a garment whose `strewn` picture is its drawing laid flat on the floor. */
  readonly lying?: true;
}

const ART = new Map<string, GearArt>();
const DEFS = new Map<string, SpriteDef>();

function defOf(key: string, art: GearArt): SpriteDef {
  return {
    key,
    ...frame(art.head),
    facings: 1,
    frames: art.frames,
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext) {
      if (ctx.anim === 'strewn' && art.lying === true) {
        laidFlat(r, ctx, art);
        outline(r);
        return;
      }
      art.draw(new Ink(r, ctx), ctx.anim);
      outline(r, undefined, art.edge?.(ctx.anim) ?? 1);
    },
  };
}

/** T-1282: the turn (radians), the scale and the foreshortening of a garment laid on the floor. */
const LYING_TURN = -0.32;
const LYING_SCALE = 0.86;
const LYING_SQUASH = 0.55;

/**
 * T-1282: a garment lying on the ground (its `strewn` picture): its picture as it is drawn upright,
 * laid on the floor's plane (turned a little, foreshortened, smaller), with a pixel of its cloth's
 * side under its lowest edge, so it lies low and never reads as a pale figure standing on its tile.
 */
function laidFlat(r: Raster, ctx: SpriteDrawContext, art: GearArt): void {
  const up = new Raster(r.width, r.height);
  art.draw(new Ink(up, ctx), 'idle');
  const a = project(ctx.origin, ctx.object, 0.5, 0.5, 0);
  const ax = Math.round(a.x);
  const ay = Math.round(a.y) + 1;
  const cs = Math.cos(LYING_TURN);
  const sn = Math.sin(LYING_TURN);
  const drawn: [number, number][] = [];
  for (let dy = -10; dy <= 10; dy += 1) {
    for (let dx = -16; dx <= 16; dx += 1) {
      const ux = dx / LYING_SCALE;
      const uy = dy / (LYING_SCALE * LYING_SQUASH);
      const p = up.get(ax + Math.round(ux * cs + uy * sn), ay - 1 + Math.round(-ux * sn + uy * cs));
      if (p.a <= 0) continue;
      r.set(ax + dx, ay + dy, p.c, p.a);
      drawn.push([ax + dx, ay + dy]);
    }
  }
  for (const [x, y] of drawn) if (r.alphaAt(x, y + 1) === 0) r.set(x, y + 1, shade(L, x < ax ? 0.8 : 0.6));
}

/** One row's picture; `pile` or `full` adds that state. */
function item(id: string, head: number, draw: Draw, state?: 'pile' | 'full'): void {
  ART.set(id, { head, frames: state === undefined ? { idle: 1 } : { idle: 1, [state]: 1 }, draw });
}

// ---------- weapons: blades ----------

/** A wrapped grip along the line, two rows. */
function grip(k: Ink, x0: number, x1: number): void {
  for (let x = x0; x <= x1; x += 1) k.col(x, 0, [x % 2 === 0 ? M : D, K]);
}

/** A haft along the line: lit above, shaded below. */
function haft(k: Ink, x0: number, x1: number, cols: readonly number[] = [M, D]): void {
  k.seg(x0, x1, 0, cols);
}

item('short_sword', 4, (k) => {
  k.seg(-11, -10, 0, [L, M, D]);
  grip(k, -9, -6);
  k.col(-5, -3, [W, L, L, L, M, D, D]);
  k.col(-4, -2, [M, D, NO, NO, NO, K]);
  k.seg(-4, 8, 0, [W, L, M]);
  k.seg(9, 10, 0, [W, M]);
  k.col(11, 0, [L]);
});

item('dagger', 2, (k) => {
  k.col(-6, 0, [L, D]);
  grip(k, -5, -3);
  k.col(-2, -2, [W, L, L, M, D, D]);
  k.seg(-1, 3, 0, [W, M]);
  k.col(4, 0, [W, M]);
  k.col(5, 0, [L]);
});

item('training_sword', 4, (k) => {
  k.seg(-11, -10, 0, [M, D]);
  grip(k, -9, -6);
  k.col(-5, -2, [L, L, M, M, D, D]);
  k.seg(-4, 8, -1, [W, L, M, D]);
  // The grain: a darker streak along the wood.
  for (let x = -3; x <= 7; x += 3) k.col(x, 0, [D]);
  k.seg(9, 10, 0, [L, M]);
});

// ---------- weapons: hafted ----------

/**
 * An axe's bit across the haft from column `x0`: a column of `heights[i]` px above the haft
 * (`up`) or below it, its edge the far end, bright when `edge`.
 */
function bit(
  k: Ink,
  x0: number,
  heights: readonly number[],
  dir: 'up' | 'down',
  edge: boolean,
): void {
  heights.forEach((h, i) => {
    const cols: number[] = [];
    for (let j = 0; j < h; j += 1)
      cols.push(j === 0 ? (edge ? W : L) : j === 1 ? L : j < h - 1 ? M : D);
    if (dir === 'up') k.col(x0 + i, -h, cols);
    else
      k.col(
        x0 + i,
        2,
        cols.reverse().map((c) => (c === W || c === L ? c : shade(c, 0.85))),
      );
  });
}

item('axe', 8, (k) => {
  haft(k, -11, 4);
  bit(k, 2, [3, 5, 6, 7, 7, 6], 'up', true);
  k.col(4, 2, [D, K]);
  k.col(5, 2, [D, K]);
});

item('training_axe', 8, (k) => {
  haft(k, -11, 4, [W, M]);
  bit(k, 2, [3, 5, 5, 5, 5, 4], 'up', false);
  k.col(4, 2, [D, K]);
  k.col(5, 2, [D, K]);
});

item('great_axe', 10, (k) => {
  haft(k, -13, 10);
  bit(k, 4, [3, 5, 7, 8, 8, 7], 'up', true);
  bit(k, 4, [3, 5, 7, 8, 8, 7], 'down', true);
  k.col(11, 0, [L, D]);
});

item('pick', 8, (k) => {
  haft(k, -11, 5);
  // A curved head across the haft, its two points bent back.
  k.col(3, -6, [L]);
  k.col(3, 6, [M]);
  k.col(4, -6, [W, L]);
  k.col(4, 5, [M, D]);
  k.col(5, -5, [W, L, L, M, M, D, D, D, D, K]);
  k.col(6, -4, [L, M, M, M, D, D, D, K]);
  k.col(7, 0, [D, K]);
});

item('warhammer', 8, (k) => {
  haft(k, -11, 9);
  // A square face above the haft, a beak below.
  for (let x = 4; x <= 8; x += 1)
    k.col(x, -5, x === 4 ? [W, L, L, L, L] : x === 8 ? [L, D, D, D, D] : [W, M, M, M, M]);
  k.col(5, 2, [M, M, D, D]);
  k.col(6, 2, [M, D, D, K, K]);
  k.col(7, 2, [D, K]);
  k.col(10, 0, [L]);
});

item('maul', 8, (k) => {
  haft(k, -12, 4);
  // A great block, its top lit and its two sides shaded.
  const head: Pt[] = [
    [4, -7],
    [9, -9],
    [12, -7],
    [12, 3],
    [7, 5],
    [4, 3],
  ];
  k.poly(head, (x, y) =>
    y < -6 + Math.abs(x - 8) * 0.4 - 0.5 && y < -5 ? W : x < 8 ? lit('v', W) : lit('u', W),
  );
  k.line(8, -5, 8, 4, M);
});

item('mace', 6, (k) => {
  haft(k, -10, 5);
  grip(k, -10, -7);
  // A flanged ball.
  k.ellipse(8, ly(8) + 0, 3, 3, (_x, _y, nx, ny) => round(nx, ny, 0.05));
  for (const [dx, dy] of [
    [0, -4],
    [4, 0],
    [0, 4],
    [-3, -3],
    [3, -3],
    [3, 3],
  ] as const)
    k.px(8 + dx, ly(8) + dy, dy < 0 ? L : M);
});

item('club', 6, (k) => {
  k.seg(-10, -6, 0, [M, D]);
  k.seg(-5, 0, -1, [L, M, D]);
  k.seg(1, 6, -1, [L, L, M, D]);
  k.seg(7, 9, -2, [W, L, M, M, D]);
  k.col(10, -1, [M, D, D]);
  // Knots.
  k.px(3, ly(3) + 1, K);
  k.px(7, ly(7), D);
  k.px(9, ly(9) + 1, K);
});

item('spear', 4, (k) => {
  haft(k, -13, 7);
  k.col(8, 0, [L, M]);
  k.col(9, -1, [W, L, M, D]);
  k.col(10, -1, [W, L, M, D]);
  k.col(11, 0, [W, M]);
  k.col(12, 0, [W, M]);
  k.col(13, 0, [L]);
});

item('pike', 4, (k) => {
  haft(k, -15, 9);
  k.col(10, 0, [L, M]);
  k.seg(11, 13, 0, [W, M]);
  k.col(14, 0, [W]);
  k.col(15, 0, [L]);
});

item('training_spear', 4, (k) => {
  haft(k, -14, 8, [L, M]);
  // A padded knob, bound.
  k.ellipse(11, ly(11) + 0, 2, 2, (x, _y, nx, ny) => (x === 10 ? D : round(nx, ny)));
});

// ---------- weapons: ranged and magic ----------

/** A bow lying along the line, its stave bowed up by `bend` px, from x0 to x1. */
function bow(k: Ink, x0: number, x1: number, bend: number, recurve: boolean): void {
  // The string along the line.
  for (let x = x0 + 1; x < x1; x += 1) k.px(x, ly(x) + 1, M);
  for (let x = x0; x <= x1; x += 1) {
    const t = (x - x0) / (x1 - x0);
    let off = Math.round(bend * Math.sin(Math.PI * t));
    if (recurve && (t < 0.12 || t > 0.88)) off = -1;
    const y = ly(x) + 1 - off;
    k.px(x, y - 1, W);
    k.px(x, y, M);
  }
  // The grip.
  const mid = Math.round((x0 + x1) / 2);
  const y = ly(mid) + 1 - bend;
  k.px(mid - 1, y, D);
  k.px(mid, y, K);
  k.px(mid + 1, y, D);
}

item('bow', 6, (k) => bow(k, -11, 11, 5, false));

item('horn_bow', 6, (k) => {
  bow(k, -9, 9, 4, true);
  k.px(-10, ly(-10), L);
  k.px(10, ly(10), L);
});

item('crossbow', 8, (k) => {
  // The stock.
  k.seg(-10, 6, 0, [L, M, D]);
  k.col(-5, 3, [D, K]);
  // The prod across the front, bowed forward, and its string.
  for (let j = -7; j <= 7; j += 1) {
    const x = 4 + Math.round(1.5 * (1 - (j / 7) ** 2));
    k.px(x, ly(4) + 1 + j, Math.abs(j) < 2 ? M : W);
    k.px(x + 1, ly(4) + 1 + j, D);
  }
  k.line(4, ly(4) - 6, -1, ly(-1) + 1, M);
  k.line(4, ly(4) + 8, -1, ly(-1) + 1, M);
});

item('sling', 4, (k) => {
  // Two cords from a finger loop to the pouch.
  k.line(-10, ly(-10), 3, ly(3) - 1, D);
  k.line(-10, ly(-10) + 1, 3, ly(3) + 2, D);
  k.ellipse(-11, ly(-11), 1, 1, M);
  k.px(-11, ly(-11), X);
  k.ellipse(6, ly(6) + 1, 3, 2, (_x, _y, nx, ny) => round(nx, ny));
});

item('staff', 8, (k) => {
  haft(k, -13, 7, [M, D]);
  k.seg(-13, -12, 0, [L, M]);
  // A crystal held in prongs.
  k.col(7, -2, [D, NO, NO, NO, D]);
  k.col(8, -3, [M, NO, NO, NO, NO, M]);
  k.col(9, -2, [L, W, W, L]);
  k.col(10, -3, [W, W, L, L, M, D]);
  k.col(11, -2, [L, L, M, D]);
  k.col(12, -1, [M]);
});

item('wand', 4, (k) => {
  k.seg(-6, 4, 0, [L, D]);
  k.col(-6, 0, [M, K]);
  // A star at the tip.
  const y = ly(6) + 0;
  k.px(6, y, W);
  k.px(5, y, L);
  k.px(7, y, L);
  k.px(6, y - 1, L);
  k.px(6, y + 1, L);
});

// ---------- ammunition ----------

/** A spent shot lying alone on the ground (`strewn`) points one of these ways, head first (screen px, the floor's 3:4 squash in them); the tile picks one. */
const SHOT_WAYS: readonly Pt[] = [
  [3, -1],
  [-3, -1],
  [3, 1.6],
  [-2.4, 1.6],
];

/** A shot's fletching: pale feathers in their own colour, which read on grass, rock and blood alike; and its steel head. */
const FEATHER = 0xe8e2d4;
const FEATHER_SHADE = 0xb4ac9c;
const STEEL = 0xd0d4d8;
const STEEL_SHADE = 0x8c9298;

/** The outline of a spent shot: faint, so a stain or the grass under it shows past it. */
const SHOT_EDGE = 0.35;

/**
 * A spent arrow or bolt lying on the floor along `way`: a one-pixel shaft in its material `half` px
 * each side of the tile's middle, and in their own colours its steel head with a barb each side and
 * its fletching, two vanes either side of the tail in {@link FEATHER} over `vanes` px. Every pixel is
 * sampled along the one axis, so the shaft never steps off its line.
 */
function shot(k: Ink, way: Pt, half: number, vanes: number, shaft: Rgb, nock: Rgb): void {
  const n = Math.hypot(way[0], way[1]);
  const dx = way[0] / n;
  const dy = way[1] / n;
  const along = (s: number, side = 0): Pt => [Math.floor(dx * s - dy * side + 0.5), Math.floor(1 + dy * s + dx * side + 0.5)];
  for (let s = -half; s <= half - 2; s += 0.25) {
    const [x, y] = along(s);
    k.px(x, y, s < -half + 0.75 ? nock : shaft);
  }
  const was = setPaint(k.ctx, 'accent');
  for (let s = half - 1.75; s <= half; s += 0.25) {
    const [x, y] = along(s);
    k.px(x, y, STEEL);
  }
  for (const side of [1, -1]) {
    const [x, y] = along(half - 2, side);
    k.px(x, y, STEEL_SHADE);
  }
  for (let s = -half + 1; s <= -half + vanes; s += 0.5) {
    for (const side of [1, -1]) {
      const [x, y] = along(s, side);
      // The vane on the upper side catches the light.
      k.px(x, y, side * dx <= 0 ? FEATHER : FEATHER_SHADE);
    }
  }
  setPaint(k.ctx, was);
}

/** The bright face of a shot's steel head as its icon shows it. */
const STEEL_LIGHT = 0xeceef0;

/**
 * An arrow as its icon shows it, and in a bundle: a bold shaft in its material, and in their own
 * colours (the accent layer, as `strewn` has them) its pale fletching and its steel head, so an
 * oak arrow is not a brown club.
 */
function arrow(k: Ink): void {
  k.col(-11, 0, [D]);
  k.seg(-10, 7, 0, [W]);
  const was = setPaint(k.ctx, 'accent');
  k.seg(-10, -7, -2, [FEATHER, FEATHER]);
  k.seg(-10, -7, 1, [FEATHER, FEATHER_SHADE]);
  k.col(8, -1, [STEEL, STEEL_LIGHT, STEEL_SHADE]);
  k.col(9, 0, [STEEL_LIGHT]);
  k.col(10, 0, [STEEL]);
  setPaint(k.ctx, was);
}

/**
 * Ammunition: `idle` is one shot drawn bold, as its icon shows it; `pile` a bundle of them; and
 * `strewn` one spent on the ground, a thin shot with pale fletching lying one of {@link SHOT_WAYS}.
 */
function ammo(id: string, one: (k: Ink) => void, bundle: (k: Ink) => void, half: number, vanes: number, shaft: Rgb, nock: Rgb): void {
  ART.set(id, {
    head: 6,
    frames: { idle: 1, strewn: SHOT_WAYS.length, pile: 1 },
    draw: (k, anim) => {
      if (anim === 'pile') return bundle(k);
      if (anim === 'strewn') return shot(k, SHOT_WAYS[k.ctx.frame % SHOT_WAYS.length] as Pt, half, vanes, shaft, nock);
      return one(k);
    },
    edge: (anim) => (anim === 'strewn' ? SHOT_EDGE : 1),
  });
}

ammo(
  'arrow',
  arrow,
  (k) => {
    for (const [dx, dy] of [
      [-1, -4],
      [1, -2],
      [-2, 0],
      [0, 2],
    ] as const)
      k.at(dx, dy, () => arrow(k));
    // The bundle's cord.
    for (let y = -4; y <= 4; y += 1) k.px(-1, ly(-1) + y, K);
  },
  6,
  3,
  M,
  D,
);

/** A bolt as its icon shows it, and in a bundle: as {@link arrow}, its short vanes pale and its head steel. */
function bolt(k: Ink): void {
  k.seg(-7, 4, 0, [W, M]);
  const was = setPaint(k.ctx, 'accent');
  k.seg(-7, -5, -1, [FEATHER]);
  k.seg(-7, -5, 2, [FEATHER_SHADE]);
  k.col(5, -1, [STEEL, STEEL_LIGHT, STEEL_SHADE, STEEL_SHADE]);
  k.col(6, 0, [STEEL_LIGHT, STEEL_SHADE]);
  k.col(7, 0, [STEEL]);
  setPaint(k.ctx, was);
}

ammo(
  'bolt',
  bolt,
  (k) => {
    for (const [dx, dy] of [
      [0, -4],
      [1, -1],
      [-1, 2],
    ] as const)
      k.at(dx, dy, () => bolt(k));
    for (let y = -4; y <= 5; y += 1) k.px(-2, ly(-2) + y, K);
  },
  4.5,
  2.5,
  L,
  K,
);

function pebble(k: Ink, x: number, y: number, rx: number): void {
  k.ellipse(x, y, rx, Math.max(1, rx - 1), (_x, _y, nx, ny) => round(nx, ny, 0.05));
}

item(
  'sling_stone',
  4,
  (k, anim) => {
    if (anim !== 'pile') return pebble(k, 0, 1, 3);
    for (const [x, y] of [
      [-3, -3],
      [3, -3],
      [-6, 1],
      [0, 0],
      [6, 1],
      [-3, 4],
      [3, 4],
    ] as const)
      pebble(k, x, y, 3);
  },
  'pile',
);

// ---------- tools ----------

function candle(k: Ink): void {
  k.seg(-5, 4, 0, [W, L, M]);
  k.col(-5, 0, [L, M, D]);
  k.col(5, 1, [K]);
  k.col(6, 0, [X]);
  k.px(-1, ly(-1) + 3, L);
}

item(
  'candle',
  4,
  (k, anim) => {
    if (anim !== 'pile') return candle(k);
    for (const [dx, dy] of [
      [0, -4],
      [-1, -1],
      [1, 2],
    ] as const)
      k.at(dx, dy, () => candle(k));
    for (let y = -4; y <= 5; y += 1) k.px(0, ly(0) + y, D);
  },
  'pile',
);

function firebrand(k: Ink): void {
  k.seg(-9, 3, 0, [W, M]);
  k.col(-9, 0, [M, D]);
  // The wrapped head, charred at the tip.
  k.seg(4, 7, -1, [L, M, M, D]);
  k.col(5, -1, [D, K, K, K]);
  k.col(7, -1, [D, K, K, K]);
  k.col(8, -1, [K, X, X, K]);
}

item(
  'firebrand',
  6,
  (k, anim) => {
    if (anim !== 'pile') return firebrand(k);
    k.at(0, -3, () => firebrand(k));
    k.at(-2, 1, () => firebrand(k));
    k.at(1, 4, () => firebrand(k));
  },
  'pile',
);

item('crutch', 8, (k) => {
  haft(k, -12, 4);
  k.seg(-12, -11, 0, [K, K]);
  // The fork and its pad.
  k.line(4, ly(4) - 1, 9, ly(9) - 4, L);
  k.line(4, ly(4) + 1, 9, ly(9) + 4, M);
  k.col(10, -6, [W, L, L, L, M, M, M, D, D, D, K]);
  k.col(11, -6, [L, M, M, M, D, D, D, K, K, K, K]);
  // The hand peg.
  k.col(-1, -2, [L, M]);
});

item('fishing_rod', 6, (k) => {
  k.seg(-14, -9, 0, [M, D]);
  k.seg(-8, 2, 0, [W]);
  k.seg(3, 12, 0, [L]);
  // The line, coiled, and its hook.
  k.line(12, ly(12), 9, 5, D);
  k.ellipse(5, 5, 4, 2, (x, y) => (Math.abs(x - 5) === 4 || Math.abs(y - 5) === 2 ? D : NO));
  k.px(1, 6, M);
  k.px(1, 7, L);
  k.px(2, 8, L);
});

item('quiver', 8, (k) => {
  // A strap above.
  k.line(-6, -5, 1, -8, D);
  // The case, lying, its mouth to the right.
  k.seg(-7, 3, -2, [L, L, M, M, D, K]);
  k.col(-8, -1, [M, D, D, K]);
  k.col(4, -2, [W, X, X, X, X, M]);
  // Fletchings out of the mouth.
  for (const dy of [-2, 0, 2]) {
    k.px(5, ly(5) + dy, M);
    k.px(6, ly(6) + dy - 1, W);
    k.px(7, ly(7) + dy - 1, L);
    k.px(6, ly(6) + dy + 1, L);
  }
});

// ---------- containers ----------

/** Rough contents heaped in a container's mouth: lumps lit from the upper left. */
const HEAP: Paint = (x, y, nx, ny) =>
  (((x * 7 + y * 3) % 5) + 5) % 5 === 0
    ? M
    : (((x + y * 2) % 7) + 7) % 7 === 0
      ? D
      : round(nx * 0.6, ny * 0.6, 0.12);

// A barrel stands a little lower than a dwarf's shoulder (the play-test of 2026-12-10 found the
// first one, 14 px of staves and a mouth 15 px wide, a head taller than the dwarves beside it).
item(
  'barrel',
  10,
  (k, anim) => {
    const rx = 6;
    const ry = 4;
    const h = 7;
    k.cyl(
      0,
      4,
      rx,
      ry,
      h,
      (x, y, nx) => {
        const band = y - (4 - h);
        const hoop = band === 1 || band === 2 || band === h - 2 || band === h - 1;
        const stave = (x + 8) % 3 === 0;
        return shade(hoop ? D : stave ? M : W, sideLight(nx));
      },
      null,
    );
    k.ellipse(0, 4 - h, rx, ry, (_x, _y, nx, ny) =>
      nx * nx + ny * ny > 0.6 ? (nx + ny < 0 ? W : L) : NO,
    );
    if (anim === 'full') k.ellipse(0, 4 - h, rx - 2, ry - 2, HEAP);
    else k.ellipse(0, 4 - h, rx - 2, ry - 2, (_x, y) => (y < 4 - h - 1 ? K : X));
  },
  'full',
);

item(
  'bag',
  12,
  (k, anim) => {
    if (anim === 'full') {
      // A sack standing full, tied at the neck, its mouth splayed.
      k.dome(0, 3, 7, 3, 9, (_x, _y, nx, ny) => round(nx, ny, 0.04));
      k.rect(-2, -8, 4, 2, (_x, _y, nx) => (nx < 0 ? M : D));
      k.rect(-3, -7, 6, 1, K);
      k.poly(
        [
          [-4, -12],
          [4, -12],
          [2, -8],
          [-2, -8],
        ],
        (x) => (x < 0 ? L : M),
      );
      k.line(-4, -3, -2, 4, M);
      k.line(3, -4, 4, 2, D);
      return;
    }
    // An empty sack lying flat, folded once.
    k.slab(
      [
        [-9, -3],
        [6, -6],
        [9, 1],
        [-6, 5],
      ],
      1,
      (_x, y, nx) => (y === Math.round(-1 + nx * 1.5) ? M : tone(0.9 - 0.1 * nx)),
    );
    k.line(7, -5, 11, -7, D);
  },
  'full',
);

item(
  'bin',
  8,
  (k, anim) => {
    // An open box of planks.
    k.shaded(0.18, 0.2, 0, 0.64, 0.6, 0.55, (face, a, b) => {
      if (face === 'top') return NO;
      const plank = Math.floor(b * 4);
      return face === 'u'
        ? Math.floor(a * 12) % 4 === 0
          ? D
          : plank % 2 === 0
            ? W
            : L
        : Math.floor(a * 12) % 4 === 0
          ? D
          : plank % 2 === 0
            ? W
            : L;
    });
    // The inside and the rim.
    const rim = [
      k.pt(0.18, 0.2, 0.55),
      k.pt(0.82, 0.2, 0.55),
      k.pt(0.82, 0.8, 0.55),
      k.pt(0.18, 0.8, 0.55),
    ];
    k.poly(rim, anim === 'full' ? HEAP : (_x, _y, nx, ny) => (nx + ny < -0.5 ? K : X));
    for (let i = 0; i < 4; i += 1) {
      const p = rim[i] as Pt;
      const q = rim[(i + 1) % 4] as Pt;
      k.line(p[0], p[1], q[0], q[1], i < 2 ? L : W);
    }
    if (anim === 'full') k.dome(0, -8, 6, 2, 3, HEAP);
  },
  'full',
);

item(
  'bucket',
  10,
  (k, anim) => {
    const h = 7;
    k.cyl(
      0,
      3,
      6,
      4,
      h,
      (_x, y, nx) => {
        const band = y - (3 - h);
        return shade(band === 1 || band === h - 1 ? D : W, sideLight(nx));
      },
      null,
    );
    k.ellipse(0, 3 - h, 6, 4, (_x, _y, nx, ny) =>
      nx * nx + ny * ny > 0.5 ? (nx + ny < 0 ? W : L) : NO,
    );
    k.ellipse(0, 3 - h, 4, 2, anim === 'full' ? (_x, _y, nx) => (nx < -0.3 ? W : L) : X);
    // The handle, raised, and its ears.
    for (let x = -6; x <= 6; x += 1)
      k.px(
        x,
        3 - h - 1 - Math.round(6 * Math.sqrt(Math.max(0, 1 - (x / 6.5) ** 2))),
        x < 0 ? L : M,
      );
    k.px(-6, 3 - h - 1, D);
    k.px(6, 3 - h - 1, D);
  },
  'full',
);

item(
  'pot',
  10,
  (k, anim) => {
    // A round belly and a narrow neck.
    k.ellipse(0, -1, 6, 5, (_x, _y, nx, ny) => round(nx, ny));
    k.cyl(0, -6, 3, 1, 2, (_x, _y, nx) => shade(L, sideLight(nx)), null);
    k.ellipse(0, -8, 3, 1, (_x, _y, nx) => (Math.abs(nx) > 0.6 ? W : NO));
    if (anim === 'full') {
      // Stopped with a lid.
      k.dome(0, -8, 3, 1, 2, (_x, _y, nx, ny) => round(nx, ny, -0.05));
      k.px(0, -11, L);
    } else k.ellipse(0, -8, 2, 0, X);
  },
  'full',
);

item(
  'basket',
  10,
  (k, anim) => {
    // Woven: a checker of withies.
    k.cyl(0, 3, 7, 5, 6, (x, y, nx) => shade((x + y) % 2 === 0 ? W : M, sideLight(nx)), null);
    k.ellipse(0, -3, 7, 5, (_x, _y, nx, ny) =>
      nx * nx + ny * ny > 0.62 ? (nx + ny < 0 ? W : L) : NO,
    );
    k.ellipse(0, -3, 5, 3, anim === 'full' ? HEAP : (x, y) => ((x + y) % 3 === 0 ? K : X));
    // The handle, arched over.
    for (let x = -6; x <= 6; x += 1)
      k.px(x, -4 - Math.round(7 * Math.sqrt(Math.max(0, 1 - (x / 6.5) ** 2))), x < 0 ? L : M);
  },
  'full',
);

// ---------- armour: heads ----------

item('helm', 8, (k) => {
  k.dome(0, 2, 6, 3, 7, (x, _y, nx, ny) => (x === 0 && ny < -0.3 ? W : round(nx, ny, 0.02)));
  // The brow band, the eyes either side of the nasal.
  for (let x = -6; x <= 6; x += 1) {
    const y = 2 + Math.round(3.2 * Math.sqrt(1 - (x / 6.5) ** 2));
    k.px(x, y - 2, x < 0 ? L : M);
    k.px(x, y - 1, x < 0 ? M : D);
  }
  k.rect(-3, 2, 2, 1, X);
  k.rect(2, 2, 2, 1, X);
  k.rect(0, 1, 1, 6, (_x, y) => (y < 5 ? W : L));
  k.px(-4, -2, D);
  k.px(4, -2, K);
});

item('cap', 4, (k) => {
  k.dome(0, 2, 5, 3, 5, (_x, _y, nx, ny) => round(nx, ny, -0.06));
  // Seams and the ear flaps.
  k.line(0, -3, 0, 4, D);
  k.line(-3, -2, -4, 3, D);
  k.line(3, -2, 4, 3, K);
  k.rect(-6, 2, 1, 3, M);
  k.rect(6, 2, 1, 3, D);
});

item('circlet', 4, (k) => {
  // A thin ring lying, its jewel raised in front.
  for (let t = 0; t < 64; t += 1) {
    const a = (t / 64) * Math.PI * 2;
    const x = Math.round(Math.cos(a) * 6.3);
    const y = Math.round(Math.sin(a) * 4.2);
    k.px(x, y + 1, Math.sin(a) < -0.2 ? M : Math.cos(a) < 0 ? W : L);
  }
  k.px(0, 4, W);
  k.px(-1, 5, L);
  k.px(1, 5, M);
  k.px(0, 6, D);
  k.px(0, 3, L);
});

// ---------- armour: bodies ----------

/** A shirt laid flat: body, short or long sleeves. */
const SHIRT: Pt[] = [
  [-5, -7],
  [-2, -7],
  [-1, -6],
  [1, -6],
  [2, -7],
  [5, -7],
  [9, -4],
  [8, -1],
  [5, -3],
  [5, 6],
  [-5, 6],
  [-5, -3],
  [-8, -1],
  [-9, -4],
];

const LONG_SLEEVES: Pt[] = [
  [-5, -7],
  [-2, -7],
  [0, -5],
  [2, -7],
  [5, -7],
  [10, -3],
  [10, 1],
  [7, 1],
  [5, -2],
  [5, 7],
  [-5, 7],
  [-5, -2],
  [-7, 1],
  [-10, 1],
  [-10, -3],
];

/** The neck's opening of a shirt laid flat. */
function neck(k: Ink, y: number): void {
  k.rect(-1, y, 2, 1, X);
  k.px(-2, y, K);
  k.px(1, y, K);
}

item('mail_shirt', 4, (k) => {
  k.slab(SHIRT, 1, (x, y, nx) => {
    if (y === 5) return D;
    const ring = (x + y) % 2 === 0;
    return ring ? tone(0.98 - 0.18 * nx) : tone(0.66 - 0.12 * nx);
  });
  neck(k, -6);
});

item('scale_shirt', 4, (k) => {
  k.slab(SHIRT, 1, (x, y, nx) => {
    if (y === 5) return D;
    const row = Math.floor((y + 8) / 2);
    const sx = (((x + (row % 2) * 2 + 12) % 4) + 4) % 4;
    if ((y + 8) % 2 === 1) return sx === 0 ? K : tone(0.74 - 0.12 * nx);
    return sx === 1 || sx === 2 ? tone(0.98 - 0.12 * nx) : tone(0.8 - 0.12 * nx);
  });
  neck(k, -6);
});

item('breastplate', 4, (k) => {
  const plate: Pt[] = [
    [-5, -7],
    [-1, -5],
    [1, -5],
    [5, -7],
    [7, -6],
    [5, -3],
    [6, 1],
    [5, 5],
    [0, 6],
    [-5, 5],
    [-6, 1],
    [-5, -3],
    [-7, -6],
  ];
  k.slab(plate, 2, (x, y, nx, ny) =>
    x === 0 && y > -5 ? W : x === -1 && y > -5 ? L : round(nx * 1.2, ny * 0.6, 0.02),
  );
  // The rolled rims at the arms and the waist.
  k.line(-6, -6, -5, -3, D);
  k.line(6, -6, 5, -3, K);
  k.line(-4, 5, 4, 5, D);
});

item('gambeson', 4, (k) => {
  k.slab(LONG_SLEEVES, 2, (x, y, nx) => {
    if (x === 0 && y > -5) return D;
    const quilt = (((x + y) % 4) + 4) % 4 === 0 || (((x - y) % 4) + 4) % 4 === 0;
    return quilt ? tone(0.66 - 0.1 * nx) : tone(0.92 - 0.12 * nx);
  });
});

item('leather_jerkin', 4, (k) => {
  const vest: Pt[] = [
    [-5, -7],
    [-2, -7],
    [-1, -4],
    [1, -4],
    [2, -7],
    [5, -7],
    [6, -4],
    [5, -2],
    [6, 6],
    [-6, 6],
    [-5, -2],
    [-6, -4],
  ];
  k.slab(vest, 1, (x, y, nx) => (y === 5 ? D : x === 0 ? K : tone(0.86 - 0.16 * nx)));
  // The lacing.
  for (let y = -3; y <= 4; y += 2) {
    k.px(-1, y, W);
    k.px(1, y + 1, L);
  }
});

item('rune_robe', 6, (k) => {
  const robe: Pt[] = [
    [-4, -9],
    [-1, -8],
    [1, -8],
    [4, -9],
    [9, -5],
    [9, -2],
    [6, -3],
    [8, 7],
    [-8, 7],
    [-6, -3],
    [-9, -2],
    [-9, -5],
  ];
  k.slab(robe, 1, (x, y, nx) => {
    // A hem of runes and a band down the front.
    if (y === 5) return x % 3 === 0 ? W : D;
    if (y === 6) return D;
    if (x === 0 || x === -1) return (y + 9) % 3 === 0 ? W : M;
    return tone(0.84 - 0.14 * nx);
  });
  // The hood, fallen back.
  k.ellipse(0, -8, 3, 1, (_x, _y, nx) => (nx < 0 ? L : M));
  k.px(0, -8, K);
});

// ---------- armour: limbs ----------

item('bracers', 4, (k) => {
  for (const [dx, dy] of [
    [-4, -3],
    [3, 2],
  ] as const) {
    k.at(dx, dy, () => {
      k.seg(-4, 4, -2, [L, W, L, M, M, D]);
      k.col(-5, -1, [M, D, D, K]);
      k.col(5, -1, [L, M, M, D]);
      // Straps.
      k.col(-2, -2, [D, D, K, K, K, K]);
      k.col(2, -2, [D, D, K, K, K, K]);
    });
  }
});

/** One gauntlet laid flat, fingers down, its thumb to the inside. */
function gauntlet(k: Ink, flip: boolean): void {
  const s = flip ? -1 : 1;
  // The flared cuff, in plates.
  k.poly(
    [
      [-4, -8],
      [4, -8],
      [3, -3],
      [-3, -3],
    ],
    (_x, y) => (y === -8 ? W : y % 2 === 0 ? L : M),
  );
  // The back of the hand.
  k.rect(-3, -3, 6, 4, (_x, _y, nx, ny) => round(nx, ny, 0.04));
  // The fingers, jointed, with dark between them.
  for (const x of [-3, -1, 1])
    k.rect(x + (flip ? 1 : 0), 1, 1, 4, (_x, y) => (y % 2 === 0 ? W : M));
  for (const x of [-2, 0]) k.rect(x + (flip ? 1 : 0), 1, 1, 3, X);
  // The thumb.
  k.rect(s * 3 + (flip ? -1 : 0), -2, 2, 3, (_x, y) => (y === -2 ? L : M));
}

item('gauntlets', 6, (k) => {
  k.at(-5, -1, () => gauntlet(k, false));
  k.at(5, 1, () => gauntlet(k, true));
});

item('greaves', 4, (k) => {
  for (const dx of [-4, 4]) {
    k.at(dx, 0, () => {
      k.slab(
        [
          [-3, -7],
          [2, -7],
          [3, -3],
          [2, 6],
          [-2, 6],
          [-3, -3],
        ],
        1,
        (_x, y, nx) => (y === -6 ? W : y === 4 ? D : tone(0.94 - 0.3 * (nx + 1) * 0.5)),
      );
      k.rect(-2, -2, 4, 1, K);
    });
  }
});

item('leggings', 4, (k) => {
  const legs: Pt[] = [
    [-5, -7],
    [5, -7],
    [6, 7],
    [2, 7],
    [0, -1],
    [-2, 7],
    [-6, 7],
  ];
  k.slab(legs, 1, (x, y, nx) =>
    y === -7 ? W : y === -6 ? D : y === 2 && (x < -2 || x > 2) ? M : tone(0.82 - 0.14 * nx),
  );
  // Lacing at the hips.
  k.px(-4, -5, W);
  k.px(-4, -3, W);
  k.px(4, -5, L);
  k.px(4, -3, L);
});

item('trousers', 4, (k) => {
  const legs: Pt[] = [
    [-5, -7],
    [5, -7],
    [7, 7],
    [2, 7],
    [0, 0],
    [-2, 7],
    [-7, 7],
  ];
  k.slab(legs, 1, (x, y, nx) =>
    y === -7
      ? L
      : y === -6
        ? D
        : x === -4 && y > -4
          ? M
          : x === 4 && y > -4
            ? D
            : tone(0.94 - 0.14 * nx),
  );
});

item('scale_skirt', 4, (k) => {
  const skirt: Pt[] = [
    [-5, -5],
    [5, -5],
    [8, 6],
    [-8, 6],
  ];
  k.slab(skirt, 1, (x, y, nx) => {
    if (y <= -4) return y === -5 ? L : D;
    const row = Math.floor((y + 8) / 2);
    const sx = (((x + (row % 2) * 2 + 12) % 4) + 4) % 4;
    if ((y + 8) % 2 === 1) return sx === 0 ? K : tone(0.74 - 0.12 * nx);
    return sx === 1 || sx === 2 ? tone(0.98 - 0.12 * nx) : tone(0.8 - 0.12 * nx);
  });
});

// ---------- armour and clothing: feet ----------

/** A boot standing in profile, toe to the right: `shaft` px tall. */
function boot(k: Ink, shaft: number, plate: boolean, cuff: boolean): void {
  k.rect(-2, -shaft, 4, shaft - 1, (x, y) => (plate && (y + shaft) % 3 === 2 ? D : x < 0 ? L : M));
  k.poly(
    [
      [-2, -3],
      [2, -3],
      [5, -2],
      [6, -1],
      [6, 1],
      [-2, 1],
    ],
    (x, y) => (plate && x > 1 && x % 2 === 0 ? W : y < -1 ? L : M),
  );
  k.rect(-2, 1, 8, 1, K);
  if (cuff) k.rect(-3, -shaft, 6, 2, (x) => (x < 0 ? W : L));
}

item('leather_boots', 8, (k) => {
  k.at(-6, -2, () => boot(k, 9, false, true));
  k.at(1, 2, () => boot(k, 9, false, true));
});

item('metal_boots', 8, (k) => {
  k.at(-6, -2, () => boot(k, 9, true, false));
  k.at(1, 2, () => boot(k, 9, true, false));
});

item('boots', 4, (k) => {
  for (const [dx, dy] of [
    [-6, -2],
    [1, 2],
  ] as const) {
    k.at(dx, dy, () => {
      boot(k, 6, false, false);
      // A soft top, turned over.
      k.rect(-3, -6, 5, 2, (x, y) => (y === -6 ? (x < 0 ? W : L) : D));
    });
  }
});

// ---------- shields ----------

item('shield', 4, (k) => {
  k.disc(0, 1, 10, 7, 2, (x, _y, nx, ny) => {
    const r2 = nx * nx + ny * ny;
    if (r2 > 0.8) return r2 > 0.92 ? D : M;
    if (x % 4 === 0) return M;
    return tone(0.92 - 0.12 * nx - 0.08 * ny);
  });
  k.dome(0, 1, 3, 2, 2, (_x, _y, nx, ny) => round(nx, ny, 0.12));
});

item('buckler', 4, (k) => {
  k.disc(0, 1, 6, 4, 1, (_x, _y, nx, ny) => {
    const r2 = nx * nx + ny * ny;
    return r2 > 0.75 ? L : r2 > 0.45 ? D : round(nx, ny);
  });
  k.dome(0, 1, 3, 2, 3, (_x, _y, nx, ny) => round(nx, ny, 0.14));
});

// ---------- clothing: bodies ----------

item('tunic', 4, (k) => {
  k.slab(LONG_SLEEVES, 1, (_x, y, nx) => (y === 2 ? D : y === 6 ? M : tone(0.92 - 0.12 * nx)));
  neck(k, -6);
});

item('cloak', 4, (k) => {
  k.disc(0, 1, 11, 7, 2, (x, y, nx, ny) => {
    // Folds and a clasp.
    if (Math.abs(x - Math.round(ny * 3)) === 4 || Math.abs(x + Math.round(ny * 3)) === 4) return D;
    if (y === -6) return L;
    return tone(0.9 - 0.14 * nx - 0.06 * ny);
  });
  k.rect(-1, -5, 2, 2, (x) => (x < 0 ? W : L));
});

// ---------- furniture ----------

item('anvil', 6, (k) => {
  // The face and its horn, lit from above.
  k.poly(
    [
      [-8, -9],
      [3, -9],
      [10, -7],
      [3, -6],
      [-8, -6],
    ],
    (x) => (x > 3 ? L : W),
  );
  k.rect(-8, -6, 11, 2, (x) => (x < -2 ? L : M));
  k.line(4, -6, 9, -7, D);
  // The waist and the feet.
  k.rect(-5, -4, 6, 4, (x) => (x < -2 ? M : D));
  k.poly(
    [
      [-8, 0],
      [4, 0],
      [5, 3],
      [-9, 3],
    ],
    (x) => (x < -2 ? M : D),
  );
});

item('archery_target', 4, (k) => {
  k.disc(0, 1, 9, 7, 2, (_x, _y, nx, ny) => {
    const r = Math.sqrt(nx * nx + ny * ny);
    const ring = Math.floor(r * 4);
    return ring === 0 ? D : ring % 2 === 1 ? W : M;
  });
});

item('armor_stand', 16, (k) => {
  k.box(0.3, 0.45, 0, 0.4, 0.1, 0.06, M);
  k.box(0.45, 0.3, 0, 0.1, 0.4, 0.06, M);
  k.box(0.46, 0.46, 0.06, 0.08, 0.08, 1.0, L);
  k.box(0.44, 0.22, 0.9, 0.12, 0.56, 0.08, W);
  k.box(0.45, 0.45, 1.06, 0.1, 0.1, 0.12, L);
});

item('bed', 8, (k) => {
  k.box(0.14, 0.26, 0, 0.72, 0.48, 0.22, D);
  k.box(0.14, 0.26, 0.22, 0.1, 0.48, 0.3, M);
  // The blanket and the pillow.
  k.shaded(0.36, 0.28, 0.22, 0.48, 0.44, 0.08, (face, a) =>
    face === 'top' && Math.floor(a * 6) % 3 === 0 ? L : W,
  );
  k.box(0.25, 0.32, 0.22, 0.1, 0.36, 0.07, W);
});

item('stone_bed', 6, (k) => {
  k.shaded(0.14, 0.26, 0, 0.72, 0.48, 0.3, (face, _a, b) =>
    face !== 'top' && b > 0.45 && b < 0.55 ? M : L,
  );
  k.box(0.14, 0.3, 0.3, 0.16, 0.4, 0.1, W);
});

item('bedding', 4, (k) => {
  k.shaded(0.22, 0.26, 0, 0.56, 0.48, 0.1, (face, a) =>
    face === 'top' ? (Math.floor(a * 8) % 4 === 0 ? M : L) : M,
  );
  k.shaded(0.26, 0.3, 0.1, 0.48, 0.4, 0.1, (face, a) =>
    face === 'top' ? (Math.floor(a * 8) % 4 === 0 ? L : W) : L,
  );
});

item('pillow', 4, (k) => {
  k.disc(0, 1, 7, 4, 2, (_x, _y, nx, ny) => round(nx * 0.8, ny * 0.8, 0.06));
  k.line(-5, 1, 5, 1, M);
  for (const [x, y] of [
    [-7, 1],
    [7, 1],
  ] as const)
    k.px(x, y, D);
});

item('beehive', 10, (k) => {
  k.dome(0, 3, 6, 3, 11, (_x, y, nx, ny) =>
    y % 2 === 0 ? round(nx, ny, -0.06) : round(nx, ny, -0.2),
  );
  // The way in.
  k.rect(-1, 2, 3, 2, X);
});

item('cabinet', 16, (k) => {
  k.shaded(0.3, 0.24, 0, 0.36, 0.52, 1.0, (face, a, b) => {
    if (face === 'u' && (Math.abs(a - 0.5) < 0.06 || b < 0.06)) return M;
    if (face === 'u' && b > 0.42 && b < 0.52 && Math.abs(a - 0.5) < 0.2) return K;
    return face === 'top' ? W : L;
  });
});

item('cage', 12, (k) => {
  k.box(0.26, 0.26, 0, 0.48, 0.48, 0.06, D);
  k.shaded(0.28, 0.28, 0.06, 0.44, 0.44, 0.62, (face, a) =>
    face === 'top' ? NO : Math.floor(a * 7) % 2 === 0 ? W : X,
  );
  k.box(0.26, 0.26, 0.68, 0.48, 0.48, 0.06, M);
  k.box(0.46, 0.46, 0.74, 0.08, 0.08, 0.05, W);
});

item('chain', 4, (k) => {
  // A coil of links lying, one end trailing off.
  for (let t = 0; t < 14; t += 1) {
    const a = (t / 14) * Math.PI * 2;
    const x = Math.round(Math.cos(a) * 7);
    const y = Math.round(Math.sin(a) * 4) + 1;
    if (t % 2 === 0) k.ellipse(x, y, 1, 0, Math.sin(a) < 0 ? L : W);
    else k.px(x, y, M);
  }
  for (let i = 0; i < 3; i += 1)
    k.ellipse(8 + i * 2, 5 + i, i % 2 === 0 ? 1 : 0, i % 2 === 0 ? 0 : 1, L);
});

item('rope', 4, (k) => {
  // A coil: three turns lying, the twist showing, and the end trailing.
  k.ellipse(0, 1, 9, 6, X);
  for (const [rx, ry] of [
    [9, 6],
    [6, 4],
    [3, 2],
  ] as const) {
    for (let t = 0; t < 72; t += 1) {
      const a = (t / 72) * Math.PI * 2;
      const x = Math.round(Math.cos(a) * (rx - 0.5));
      const y = 1 + Math.round(Math.sin(a) * (ry - 0.5));
      k.px(x, y, (x + y) % 3 === 0 ? M : Math.sin(a) < 0 ? W : L);
    }
  }
  k.px(0, 1, X);
  k.line(8, 4, 12, 7, L);
  k.px(12, 8, M);
});

item('chair', 12, (k) => {
  for (const [u, v] of [
    [0.32, 0.32],
    [0.62, 0.32],
    [0.32, 0.62],
    [0.62, 0.62],
  ] as const)
    k.box(u, v, 0, 0.06, 0.06, 0.36, M);
  k.box(0.3, 0.3, 0.36, 0.4, 0.4, 0.06, W);
  k.box(0.3, 0.3, 0.42, 0.06, 0.4, 0.5, L);
});

item('chest', 8, (k) => {
  k.shaded(0.18, 0.3, 0, 0.64, 0.4, 0.28, (face, a) =>
    face !== 'top' && (Math.abs(a - 0.18) < 0.05 || Math.abs(a - 0.82) < 0.05) ? D : L,
  );
  k.shaded(0.16, 0.28, 0.28, 0.68, 0.44, 0.12, (_face, a) =>
    Math.abs(a - 0.18) < 0.05 || Math.abs(a - 0.82) < 0.05 ? M : W,
  );
  // The lock, on the front.
  const [lx, lyy] = k.pt(0.84, 0.5, 0.3);
  k.rect(lx - 1, lyy, 2, 2, K);
});

item('coffin', 6, (k) => {
  k.shaded(0.12, 0.3, 0, 0.76, 0.4, 0.2, (face, a) =>
    face === 'top' ? NO : a < 0.3 && face === 'v' ? L : M,
  );
  // The lid: wide at the shoulders, narrow at the feet, bevelled.
  const at = (u: number, v: number): Pt => k.pt(u, v, 0.2);
  k.poly(
    [at(0.12, 0.36), at(0.34, 0.3), at(0.88, 0.36), at(0.88, 0.64), at(0.34, 0.7), at(0.12, 0.64)],
    M,
  );
  k.poly(
    [at(0.16, 0.4), at(0.35, 0.35), at(0.83, 0.4), at(0.83, 0.6), at(0.35, 0.65), at(0.16, 0.6)],
    (_x, _y, nx, ny) => (nx + ny < 0 ? W : L),
  );
});

item('door', 4, (k) => {
  k.shaded(0.12, 0.28, 0, 0.76, 0.44, 0.08, (face, a, b) => {
    if (face !== 'top') return M;
    if (Math.abs(a - 0.22) < 0.04 || Math.abs(a - 0.78) < 0.04) return K;
    return Math.floor(b * 5) % 2 === 0 ? W : L;
  });
  const [hx, hy] = k.pt(0.5, 0.66, 0.08);
  k.ellipse(hx, hy, 1, 1, (x, y) => (x === hx && y === hy ? NO : K));
});

item('hatch', 4, (k) => {
  k.shaded(0.2, 0.2, 0, 0.6, 0.6, 0.08, (face, a) =>
    face !== 'top' ? M : Math.floor(a * 6) % 2 === 0 ? W : L,
  );
  k.ellipse(0, 0, 2, 1, (x, y) => (x === 0 && y === 0 ? NO : D));
});

item('floodgate', 4, (k) => {
  k.shaded(0.14, 0.24, 0, 0.72, 0.52, 0.12, (face, a, b) => {
    if (face !== 'top') return M;
    if (Math.abs(a - b) < 0.07 || Math.abs(a + b - 1) < 0.07) return D;
    if (a < 0.08 || a > 0.92 || b < 0.1 || b > 0.9) return L;
    return W;
  });
});

item('memorial_slab', 4, (k) => {
  k.shaded(0.2, 0.3, 0, 0.6, 0.4, 0.12, (face, a, b) => {
    if (face !== 'top') return M;
    // Carved lines of writing.
    const line = Math.floor(b * 7);
    if (a > 0.15 && a < 0.85 && line % 2 === 1 && line < 6 && Math.floor(a * 14) % 3 !== 2)
      return D;
    return W;
  });
});

item('statue', 20, (k) => {
  k.box(0.28, 0.28, 0, 0.44, 0.44, 0.16, M);
  // A figure on the plinth: a robe, broad shoulders, a head and a long beard.
  k.poly(
    [
      [-5, -3],
      [-6, -12],
      [-4, -14],
      [4, -14],
      [6, -12],
      [5, -3],
    ],
    (_x, _y, nx) => tone(0.9 - 0.26 * nx),
  );
  k.rect(-1, -15, 3, 1, D);
  k.ellipse(0, -18, 3, 3, (_x, _y, nx, ny) => round(nx, ny, 0.06));
  k.rect(-2, -19, 2, 1, K);
  k.rect(1, -19, 2, 1, K);
  k.poly(
    [
      [-3, -17],
      [4, -17],
      [2, -7],
      [-1, -7],
    ],
    (x, y) => ((x + y) % 3 === 0 ? L : W),
  );
  k.rect(-6, -12, 1, 7, M);
  k.rect(5, -12, 1, 7, D);
});

item('table', 12, (k) => {
  for (const [u, v] of [
    [0.24, 0.24],
    [0.7, 0.24],
    [0.24, 0.7],
    [0.7, 0.7],
  ] as const)
    k.box(u, v, 0, 0.06, 0.06, 0.6, M);
  k.shaded(0.2, 0.2, 0.6, 0.6, 0.6, 0.08, (face, a) =>
    face === 'top' && Math.floor(a * 6) % 2 === 1 ? L : W,
  );
});

item('lantern', 12, (k) => {
  // A base, four glass panes in a frame, a cap and a ring.
  k.ellipse(0, 1, 4, 2, (x) => (x < 0 ? M : D));
  k.rect(-3, -9, 7, 10, (x, y) =>
    x === -3 || x === 0 || x === 3 || y === -9 || y === 0 ? (x < 0 ? M : D) : x < 0 ? W : L,
  );
  k.poly(
    [
      [-4, -10],
      [5, -10],
      [2, -13],
      [-1, -13],
    ],
    (x) => (x < 0 ? L : M),
  );
  k.rect(0, -15, 1, 2, D);
  k.px(-1, -16, D);
  k.px(1, -16, D);
  k.px(0, -17, D);
});

item('mechanism', 4, (k) => {
  const gear = (cx: number, cy: number, rx: number, ry: number): void => {
    for (let t = 0; t < 10; t += 1) {
      const a = (t / 10) * Math.PI * 2;
      k.px(
        cx + Math.round(Math.cos(a) * (rx + 1)),
        cy + Math.round(Math.sin(a) * (ry + 1)),
        Math.sin(a) < 0 ? L : M,
      );
    }
    k.disc(cx, cy, rx, ry, 1, (_x, _y, nx, ny) =>
      nx * nx + ny * ny < 0.12 ? X : round(nx * 0.7, ny * 0.7, 0.06),
    );
  };
  gear(-3, -1, 5, 3);
  gear(5, 3, 3, 2);
});

item('nest_box', 6, (k) => {
  k.shaded(0.26, 0.26, 0, 0.48, 0.48, 0.3, (face, _a, b) =>
    face === 'top' ? NO : b < 0.2 ? W : L,
  );
  // Straw inside, poking over the rim.
  k.ellipse(0, k.pt(0.5, 0.5, 0.3)[1], 6, 4, (x, y) =>
    (x * 3 + y * 5) % 4 === 0 ? D : (x + y) % 3 === 0 ? W : M,
  );
});

item('weapon_rack', 14, (k) => {
  k.box(0.42, 0.18, 0, 0.12, 0.08, 0.9, L);
  k.box(0.42, 0.74, 0, 0.12, 0.08, 0.9, L);
  k.box(0.4, 0.14, 0, 0.16, 0.72, 0.06, M);
  k.shaded(0.44, 0.18, 0.66, 0.08, 0.64, 0.08, (face, a) =>
    face === 'top' && Math.floor(a * 8) % 2 === 1 ? D : W,
  );
  k.box(0.44, 0.18, 0.3, 0.08, 0.64, 0.06, M);
});

item(
  'spike',
  4,
  (k, anim) => {
    const spike = (): void => {
      // A socket and a long square point.
      k.col(-8, -1, [L, M, D, K]);
      k.col(-7, -1, [M, D, D, K]);
      k.seg(-6, 0, 0, [W, L, M]);
      k.seg(1, 6, 0, [W, M]);
      k.seg(7, 9, 0, [L]);
    };
    if (anim !== 'pile') return spike();
    k.at(0, -4, spike);
    k.at(-2, 0, spike);
    k.at(1, 4, spike);
  },
  'pile',
);

// ---------- the crate: furniture as a kind ----------

/** A crate of slats: what a furniture item with no art of its own is drawn as. */
const CRATE: GearArt = {
  head: 8,
  frames: { idle: 1 },
  draw: (k) =>
    k.shaded(0.24, 0.24, 0, 0.52, 0.52, 0.5, (face, a, b) => {
      if (a < 0.08 || a > 0.92 || b < 0.08 || b > 0.92) return M;
      if (Math.abs(a - b) < 0.07) return D;
      return face === 'top' ? W : L;
    }),
};

// ---------- the rows and categories ----------

/** The `item-cat:` pictures: the category path and the row that lends its drawing (`null`: the crate). */
export const GEAR_CATEGORIES: Readonly<Record<string, string | null>> = Object.freeze({
  weapon: 'short_sword',
  'weapon/melee': 'short_sword',
  'weapon/ranged': 'bow',
  armor: 'mail_shirt',
  'armor/head': 'helm',
  'armor/body': 'mail_shirt',
  'armor/arms': 'gauntlets',
  'armor/legs': 'greaves',
  'armor/feet': 'metal_boots',
  'armor/shield': 'shield',
  ammo: 'arrow',
  tool: 'pick',
  container: 'bin',
  clothing: 'tunic',
  'clothing/body': 'tunic',
  furniture: null,
});

/** The top-level categories of `items.json` this batch draws every row of. */
export const GEAR_TOP_CATEGORIES: readonly string[] = Object.freeze([
  'weapon',
  'armor',
  'ammo',
  'tool',
  'container',
  'clothing',
  'furniture',
]);

/**
 * T-1282: the garments drawn upright as worn (shirts, tunics, robes, jerkins, breastplates, trousers,
 * leggings, greaves, skirts), which lie flat on the ground: each has a `strewn` picture, its drawing
 * laid on the floor, which the items layer draws for one lying alone; `idle` stays the upright
 * picture the interface's icons show.
 */
export const GEAR_LYING: readonly string[] = Object.freeze([
  'breastplate',
  'gambeson',
  'greaves',
  'leather_jerkin',
  'leggings',
  'mail_shirt',
  'rune_robe',
  'scale_shirt',
  'scale_skirt',
  'trousers',
  'tunic',
]);
for (const id of GEAR_LYING) {
  const art = ART.get(id) as GearArt;
  ART.set(id, { ...art, frames: { ...art.frames, strewn: 1 }, lying: true });
}

/** Every row this batch draws, sorted. */
export const GEAR_ITEM_IDS: readonly string[] = Object.freeze(Array.from(ART.keys()).sort());

for (const id of GEAR_ITEM_IDS) {
  const def = defOf(`item:${id}`, ART.get(id) as GearArt);
  DEFS.set(id, def);
  defineSprite(def);
}

for (const [path, id] of Object.entries(GEAR_CATEGORIES)) {
  const art = id === null ? CRATE : (ART.get(id) as GearArt);
  const own = id === null ? null : (DEFS.get(id) as SpriteDef);
  // A category's picture is its row's, frame for frame: the same drawing under the category's key.
  defineSprite(own === null ? defOf(`item-cat:${path}`, art) : { ...own, key: `item-cat:${path}` });
}
