/**
 * T-956: the interface's icons (24 § Graphical interface; 23 § Graphical mode › The sprite atlas;
 * `01-architecture/graphical-mode.md` § The sprite atlas). Every icon is a 16 × 16 picture drawn
 * here by code in whole pixels, in the classic style: each solid part lit along its top and left
 * edges and shaded at 0.8 along its bottom and right ones, and the whole picture outlined one pixel
 * dark. An icon carries its own colours (`tint: 'none'`): a sword is steel and a flame is fire
 * whatever cell it stands in.
 *
 * The keys (`icon:<group>/<id>`), each one frame (`idle`), one facing:
 *
 * - `icon:status/weather/<state>` for every row of `weatherStates`, and `icon:status/weather/night`
 *   (the moon of a clear night); `icon:status/<population|spirit|patients|hostiles|caravan|speed|paused>`.
 * - `icon:log/<danger|alert|mood|trade|hint|note>`: a log line's kind (the strip and the feed).
 * - `icon:activity/<caged|down|shut_in|idle|duty|other>` and `icon:need/<hunger|thirst|sleep|social|comfort|joy>`:
 *   the Units list's activity icons.
 * - `icon:labor/<labor>` for every row of `labors`, and `icon:job/<build|craft|deconstruct|inspired_work>`
 *   for the job types that have no labor.
 * - `icon:skill/<skill>` for every row of `skills`; `icon:zone/<zone type>` for every row of `zoneTypes`.
 * - `icon:tool/<id>`: the Designate panel's tools, and `build`, `zone`, `cancel`, `select`.
 * - `icon:overlay/<id>`: every overlay of the overlay list.
 * - `icon:panel/<id>`: the fortress's panels, for their tabs.
 * - `icon:tab/<creatures|keys|legend|start>`: the tabs no panel stands for (the Units panel's All,
 *   Help's Keys, Legend and Start).
 * - `icon:ui/lock`: the lock over a recipe that cannot be made.
 * - `icon:key/shift` ({@link SHIFT_SIGN_ROWS}): the Shift sign a key cap draws for its `S-`.
 * - `icon:camera/<turn_left|turn_right|zoom_out|zoom_in>` ({@link CAMERA_SIGN_ROWS}): the camera bar's
 *   buttons over the minimap, a curved arrow back to the left or the right and a lens with a minus
 *   or a plus.
 * - `icon:legend/tint` and `icon:legend/ring` ({@link LEGEND_ICONS}): Help › Legend's overlay tint and
 *   creature ring, the two icons tinted by their cell (`tint: 'material'`).
 * - `icon:slot/<hand|shield|head|body|arms|legs|feet>` ({@link SLOT_ICONS}): the paper doll's empty
 *   slots, a faint outline of what goes there (a glove, a shield, a helm, a shirt, a bracer,
 *   trousers, a boot) in the dim stone colour, with no light and no dark outline.
 *
 * A labor and its skill, or a tool and its labor, show the same picture (mining's pick is the dig
 * tool's), so a picture means one thing wherever it stands.
 */

import { defineSprite } from '../registry';
import { mix, outline, type Raster, type Rgb, shade } from '../raster';

/** An icon's side in px. */
export const ICON_PX = 16;

// ---------- colours ----------

const C = {
  white: 0xf6f2e8,
  bone: 0xe8e0cc,
  steelL: 0xdfe3ea,
  steel: 0xaab0bc,
  steelD: 0x767c88,
  steelDD: 0x4c515c,
  woodL: 0xd49a5e,
  wood: 0xa06c3c,
  woodD: 0x6c4626,
  goldL: 0xffe08a,
  gold: 0xe0aa3a,
  goldD: 0x9c6e1e,
  redL: 0xff8a66,
  red: 0xd83a2a,
  redD: 0x8c1e16,
  orange: 0xffa63a,
  orangeD: 0xc0661a,
  flame: 0xfff4a0,
  greenL: 0xa6e070,
  green: 0x5cac3c,
  greenD: 0x2f6c28,
  blueL: 0xb4e0ff,
  blue: 0x5c9ce6,
  blueD: 0x2c5cac,
  violetL: 0xd8b0ff,
  violet: 0x9c62d8,
  violetD: 0x5c3494,
  skin: 0xf4c898,
  skinD: 0xc48c62,
  hair: 0x9a5a2a,
  stoneL: 0xd2cabc,
  stone: 0xa09888,
  stoneD: 0x6e685a,
  clothL: 0xeee0c0,
  cloth: 0xc4ae86,
  clothD: 0x8a7656,
  clay: 0xc0703e,
  brick: 0xb4583a,
  leather: 0xb07a4a,
  ice: 0xe4f8ff,
  gem: 0x5ad0e0,
  dark: 0x2a2228,
} as const;

// ---------- the pen ----------

/** Pixel drawing on an icon's raster: rectangles, lines, discs, polygons, all in whole pixels. */
class Pen {
  constructor(readonly r: Raster) {}

  px(x: number, y: number, c: Rgb): void {
    this.r.set(x, y, c);
  }

  rect(x: number, y: number, w: number, h: number, c: Rgb): void {
    this.r.rect(x, y, w, h, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Rgb): void {
    this.r.line(x0, y0, x1, y1, c);
  }

  /** Clear a pixel (a hole: a saw's grip, a ring's middle). */
  clear(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.r.width || y >= this.r.height) return;
    this.r.data[(y * this.r.width + x) * 4 + 3] = 0;
  }

  /** Every pixel whose centre passes a test. */
  each(test: (x: number, y: number) => boolean, c: Rgb | ((x: number, y: number) => Rgb)): void {
    for (let y = 0; y < this.r.height; y += 1) {
      for (let x = 0; x < this.r.width; x += 1) {
        if (test(x + 0.5, y + 0.5)) this.r.set(x, y, typeof c === 'number' ? c : c(x + 0.5, y + 0.5));
      }
    }
  }

  /** A filled ellipse (a disc when `ry` is left out). */
  disc(cx: number, cy: number, rx: number, c: Rgb, ry = rx): void {
    this.each((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c);
  }

  /** A disc lit at its upper left and shaded at its lower right; `clip` keeps a part of it. */
  ball(cx: number, cy: number, rad: number, c: Rgb, clip: (x: number, y: number) => boolean = () => true): void {
    this.each((x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad && clip(x, y), (x, y) => {
      const t = (x - cx + (y - cy)) / rad;
      return t < -0.6 ? mix(c, C.white, 0.35) : t > 0.55 ? shade(c, 0.7) : c;
    });
  }

  /** A ring between two radii. */
  ring(cx: number, cy: number, outer: number, inner: number, c: Rgb, clip: (x: number, y: number) => boolean = () => true): void {
    this.each((x, y) => {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      return d <= outer * outer && d > inner * inner && clip(x, y);
    }, c);
  }

  /** A filled polygon (pixel centres inside it, even-odd). */
  poly(points: readonly (readonly [number, number])[], c: Rgb): void {
    this.each((x, y) => inside(points, x, y), c);
  }
}

function inside(points: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i] as readonly [number, number];
    const [xj, yj] = points[j] as readonly [number, number];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * The classic light on a drawn picture: a pixel with nothing above it or to its left is lit, one
 * with nothing below it or to its right is shaded at 0.8 (a pixel with both keeps its colour).
 */
function bevel(r: Raster): void {
  const w = r.width;
  const h = r.height;
  const solid = (x: number, y: number): boolean => r.alphaAt(x, y) > 0;
  const changes: [number, number, Rgb][] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!solid(x, y)) continue;
      const lit = !solid(x, y - 1) || !solid(x - 1, y);
      const dim = !solid(x, y + 1) || !solid(x + 1, y);
      if (lit === dim) continue;
      const c = r.get(x, y).c;
      changes.push([x, y, lit ? mix(c, C.white, 0.22) : shade(c, 0.8)]);
    }
  }
  for (const [x, y, c] of changes) r.set(x, y, c);
}

// ---------- motifs ----------

type Motif = (p: Pen) => void;

/** A tool's wooden handle, two pixels thick, from the lower left up to (x1, y1) at 45°. */
function handle(p: Pen, x1: number, y1: number): void {
  const x0 = x1 - (14 - y1);
  p.line(x0, 14, x1, y1, C.woodL);
  p.line(x0 + 1, 14, x1 + 1, y1, C.woodD);
}

const pick: Motif = (p) => {
  handle(p, 10, 6);
  p.line(5, 1, 14, 10, C.steel);
  p.line(6, 1, 14, 9, C.steelL);
  p.px(4, 2, C.steelD);
  p.px(13, 11, C.steelD);
};

const axe: Motif = (p) => {
  handle(p, 11, 5);
  p.poly([[8.5, 8.5], [12.5, 4.5], [9, 0.5], [3, 6]], C.steel);
  p.line(4, 6, 9, 1, C.steelL);
};

const hammer: Motif = (p) => {
  handle(p, 9, 7);
  p.poly([[8.7, 1.9], [14.1, 7.3], [11.3, 10.1], [5.9, 4.7]], C.steelD);
  p.line(9, 2, 13, 6, C.steel);
};

const mace: Motif = (p) => {
  handle(p, 8, 8);
  p.ball(10.5, 5.5, 3.4, C.steel);
  for (const [x, y] of [[10, 1], [14, 5], [6, 5], [10, 9], [13, 2], [7, 2], [13, 8]] as const) p.px(x, y, C.steelD);
};

const sword: Motif = (p) => {
  p.line(5, 9, 12, 2, C.steelL);
  p.line(6, 10, 13, 3, C.steel);
  p.px(13, 2, C.steelL);
  p.line(3, 7, 8, 12, C.gold);
  p.line(4, 11, 3, 12, C.woodD);
  p.line(4, 10, 2, 12, C.woodD);
  p.px(2, 13, C.goldL);
  p.px(1, 13, C.gold);
};

const dagger: Motif = (p) => {
  p.line(7, 8, 11, 4, C.steelL);
  p.line(8, 9, 12, 5, C.steel);
  p.px(12, 4, C.steelL);
  p.line(5, 6, 10, 11, C.gold);
  p.line(6, 10, 4, 12, C.woodD);
  p.line(7, 10, 5, 12, C.wood);
  p.px(3, 13, C.goldL);
};

const spear: Motif = (p) => {
  p.line(1, 14, 10, 5, C.wood);
  p.line(2, 14, 10, 6, C.woodD);
  p.poly([[14.8, 0.2], [13.5, 5], [10.5, 7.5], [8.5, 5.5], [11, 2.5]], C.steel);
  p.line(10, 5, 14, 1, C.steelL);
  p.px(9, 7, C.goldD);
};

const bow = (arrow: boolean): Motif => (p) => {
  for (let y = 1; y <= 14; y += 1) {
    const x = 10 - Math.round(6 * Math.sin((Math.PI * (y - 1)) / 13));
    p.px(x, y, C.wood);
    p.px(x + 1, y, C.woodD);
  }
  p.line(10, 2, 10, 13, C.clothL);
  if (arrow) {
    p.line(2, 7, 13, 7, C.woodL);
    p.px(14, 7, C.steelL);
    p.px(13, 6, C.steel);
    p.px(13, 8, C.steel);
    p.px(2, 6, C.red);
    p.px(2, 8, C.red);
    p.px(3, 6, C.red);
    p.px(3, 8, C.red);
  }
};

const crossbow: Motif = (p) => {
  p.rect(7, 4, 2, 11, C.wood);
  for (let x = 1; x <= 14; x += 1) {
    const y = 7 - Math.round(3.5 * Math.sin((Math.PI * (x - 1)) / 13));
    p.px(x, y, C.steel);
    p.px(x, y + 1, C.steelD);
  }
  p.line(1, 8, 14, 8, C.clothL);
  p.rect(7, 1, 2, 3, C.steelL);
  p.px(9, 11, C.steelDD);
};

const sling: Motif = (p) => {
  p.line(3, 1, 7, 9, C.clothD);
  p.line(12, 1, 10, 9, C.clothD);
  p.px(2, 1, C.cloth);
  p.px(12, 0 + 1, C.cloth);
  p.poly([[5, 9], [12, 9], [11, 12.5], [6, 12.5]], C.leather);
  p.ball(8.5, 8.5, 1.8, C.stone);
};

const shield: Motif = (p) => {
  p.poly([[2, 1.5], [14, 1.5], [14, 7.5], [8, 14.8], [2, 7.5]], C.steel);
  p.poly([[3, 2.5], [13, 2.5], [13, 7.2], [8, 13.4], [3, 7.2]], C.blue);
  p.rect(7, 3, 2, 9, C.gold);
  p.rect(3, 6, 10, 2, C.gold);
};

const fist: Motif = (p) => {
  p.rect(3, 4, 10, 8, C.skin);
  for (let i = 0; i < 4; i += 1) p.ball(4.8 + 2.5 * i, 4.5, 1.5, C.skin);
  for (const x of [5, 8, 10]) p.line(x, 3, x, 6, C.skinD);
  p.poly([[2.5, 8], [9, 7.5], [9.5, 10], [3, 11]], C.skinD);
  p.line(3, 8, 8, 8, C.skin);
  p.rect(4, 12, 7, 2, C.blue);
};

const dodge: Motif = (p) => {
  for (let a = 200; a <= 340; a += 4) {
    const x = Math.round(8.5 + 5.5 * Math.cos((a * Math.PI) / 180));
    const y = Math.round(10 + 5.5 * Math.sin((a * Math.PI) / 180));
    p.px(x, y, C.blueL);
    p.px(x, y + 1, C.blue);
  }
  p.poly([[11.5, 5], [15, 5.5], [13.5, 9]], C.blueL);
  p.line(1, 12, 4, 12, C.steel);
  p.line(2, 14, 5, 14, C.steel);
};

const breastplate: Motif = (p) => {
  p.poly([[2.5, 2], [6, 2], [8, 4.5], [10, 2], [13.5, 2], [13.5, 9], [11.5, 14], [4.5, 14], [2.5, 9]], C.steel);
  p.line(8, 6, 8, 13, C.steelD);
  p.line(4, 10, 12, 10, C.steelD);
};

const helm: Motif = (p) => {
  p.ball(8, 9, 6, C.steel, (_x, y) => y <= 9.5);
  p.rect(2, 9, 12, 2, C.steelD);
  p.rect(7, 9, 2, 5, C.steelD);
  p.line(4, 4, 6, 2, C.steelL);
  p.px(8, 2, C.gold);
};

const anvil = (accent: 'none' | 'rune' | 'blade'): Motif => (p) => {
  p.poly([[0.5, 5.5], [14.5, 5.5], [14.5, 8.5], [11.5, 8.5], [10.5, 10.5], [12.5, 12.5], [12.5, 14.5], [3.5, 14.5], [3.5, 12.5], [5.5, 10.5], [4.5, 8.5], [2.5, 7.5], [0.5, 6.5]], C.steelD);
  p.line(1, 5, 14, 5, C.steel);
  if (accent === 'rune') {
    p.line(8, 1, 8, 4, C.violetL);
    p.line(8, 2, 10, 1, C.violetL);
    p.line(8, 3, 10, 2, C.violetL);
    p.px(6, 2, C.violet);
    p.px(11, 4, C.violet);
  } else if (accent === 'blade') {
    p.line(3, 3, 12, 3, C.steelL);
    p.line(3, 4, 12, 4, C.steel);
    p.px(13, 3, C.steelL);
    p.rect(1, 2, 1, 4, C.gold);
    p.px(0, 3, C.woodD);
  }
};

const ingot = (base: Rgb, light: Rgb): Motif => (p) => {
  p.poly([[3.5, 5.5], [12.5, 5.5], [14.5, 11.5], [1.5, 11.5]], base);
  p.poly([[3.5, 5.5], [12.5, 5.5], [13.2, 7.5], [2.8, 7.5]], light);
};

const flask: Motif = (p) => {
  p.rect(6, 2, 4, 5, C.blueL);
  p.rect(6, 1, 4, 1, C.woodL);
  p.disc(8, 10.5, 5, C.blueL, 4.2);
  p.each((x, y) => ((x - 8) / 5) ** 2 + ((y - 10.5) / 4.2) ** 2 <= 1 && y > 10, C.green);
  p.px(5, 9, C.white);
  p.px(6, 8, C.white);
};

const paw: Motif = (p) => {
  p.ball(8, 10.5, 3.6, C.wood);
  p.ball(3.5, 6.5, 1.7, C.wood);
  p.ball(6.5, 3.5, 1.7, C.wood);
  p.ball(10, 3.5, 1.7, C.wood);
  p.ball(13, 6.5, 1.7, C.wood);
};

const crook: Motif = (p) => {
  p.rect(5, 5, 2, 10, C.wood);
  for (const [x, y] of [[5, 4], [5, 3], [6, 2], [7, 1], [8, 1], [9, 1], [10, 2], [11, 3], [11, 4], [11, 5], [10, 6]] as const) {
    p.px(x, y, C.woodL);
    p.px(x + 1, y + 1, C.woodD);
  }
  p.rect(5, 9, 2, 1, C.red);
};

const runestone: Motif = (p) => {
  p.poly([[4, 1.5], [11, 1.5], [13.5, 5], [12.5, 14.5], [2.5, 14.5], [2.5, 5]], C.stone);
  p.line(7, 4, 7, 12, C.violetL);
  p.line(7, 5, 10, 7, C.violetL);
  p.line(7, 8, 10, 10, C.violetL);
  p.px(8, 4, C.violet);
};

const barrel: Motif = (p) => {
  p.poly([[4, 1.5], [12, 1.5], [13.5, 5], [13.5, 11], [12, 14.5], [4, 14.5], [2.5, 11], [2.5, 5]], C.wood);
  p.line(6, 2, 6, 13, C.woodD);
  p.line(10, 2, 10, 13, C.woodD);
  p.line(3, 4, 12, 4, C.steelD);
  p.line(3, 11, 12, 11, C.steelD);
};

const cleaver: Motif = (p) => {
  p.rect(6, 3, 8, 7, C.steel);
  p.line(6, 9, 13, 9, C.steelL);
  p.clear(12, 4);
  p.rect(1, 5, 5, 2, C.wood);
};

const saw: Motif = (p) => {
  p.poly([[5.5, 3.5], [14.5, 7.5], [14.5, 10.5], [5.5, 10.5]], C.steel);
  for (let x = 6; x <= 14; x += 2) p.px(x, 11, C.steelD);
  p.poly([[1, 3], [6, 3], [6, 11.5], [1, 11.5]], C.wood);
  p.clear(3, 5);
  p.clear(4, 5);
  p.clear(3, 6);
  p.clear(4, 6);
  p.clear(3, 7);
  p.clear(4, 7);
};

const broom: Motif = (p) => {
  p.line(13, 1, 7, 7, C.wood);
  p.line(14, 1, 8, 7, C.woodD);
  p.poly([[6, 6.5], [9.5, 10], [5, 14.8], [1, 11]], C.gold);
  p.line(4, 12, 7, 9, C.goldD);
  p.line(3, 11, 6, 8, C.goldD);
  p.line(6, 7, 8, 9, C.red);
};

const bricks: Motif = (p) => {
  p.rect(1, 3, 14, 11, C.brick);
  for (const y of [5, 8, 11]) p.line(1, y, 14, y, C.stoneL);
  for (let row = 0; row < 4; row += 1) {
    const y0 = 3 + row * 3;
    const off = row % 2 === 0 ? 4 : 1;
    for (let x = off; x < 15; x += 6) p.line(x, y0, x, Math.min(y0 + 1, 13), C.stoneL);
  }
};

const pot: Motif = (p) => {
  p.ball(8, 8.5, 5.8, C.steelDD, (_x, y) => y >= 7);
  p.rect(2, 6, 12, 2, C.steelD);
  p.rect(3, 6, 10, 1, C.orange);
  p.px(4, 14, C.steelDD);
  p.px(11, 14, C.steelDD);
  for (const [x, y] of [[5, 4], [6, 3], [5, 2], [9, 4], [10, 3], [9, 2], [10, 1]] as const) p.px(x, y, C.clothL);
};

const ring: Motif = (p) => {
  p.ring(8, 9.5, 4.8, 2.6, C.gold);
  p.ball(8, 4, 2.2, C.red);
};

/** A work of inspiration: the ring of a craft, and a spark over it where the stone was. */
const inspired: Motif = (p) => {
  p.ring(8, 10.5, 4.2, 2.2, C.gold);
  p.line(8, 0, 8, 6, C.goldL);
  p.line(5, 3, 11, 3, C.goldL);
  p.ball(8, 3, 1.6, C.goldL);
};

const wheat: Motif = (p) => {
  p.line(7, 8, 7, 14, C.goldD);
  p.line(8, 10, 11, 6, C.goldD);
  p.px(6, 11, C.green);
  p.px(5, 12, C.green);
  for (const [cx, cy] of [[7, 2], [7, 4], [7, 6], [11, 4]] as const) {
    p.px(cx - 1, cy, C.gold);
    p.px(cx + 1, cy, C.gold);
    p.px(cx, cy - 1, C.goldL);
    p.px(cx, cy, C.goldL);
    p.px(cx - 1, cy + 1, C.gold);
    p.px(cx + 1, cy + 1, C.gold);
  }
};

const fish: Motif = (p) => {
  p.disc(7, 8, 5.5, 0x7aa6c8, 3.5);
  p.each((x, y) => ((x - 7) / 5.5) ** 2 + ((y - 8) / 3.5) ** 2 <= 1 && y > 9, 0xc8dce8);
  p.poly([[11.5, 8], [15, 4.5], [15, 11.5]], 0x5a86a8);
  p.px(4, 7, C.dark);
  p.line(6, 4, 8, 4, 0x5a86a8);
};

const gem: Motif = (p) => {
  p.poly([[4, 2.5], [12, 2.5], [14.5, 6], [8, 14.5], [1.5, 6]], C.gem);
  p.line(2, 6, 14, 6, mix(C.gem, C.white, 0.5));
  p.line(6, 3, 5, 6, shade(C.gem, 0.75));
  p.line(10, 3, 11, 6, shade(C.gem, 0.75));
  p.line(5, 7, 8, 13, shade(C.gem, 0.75));
  p.line(11, 7, 8, 13, shade(C.gem, 0.75));
};

const crate: Motif = (p) => {
  p.rect(2, 3, 12, 11, C.wood);
  p.line(2, 7, 13, 7, C.woodD);
  p.line(2, 10, 13, 10, C.woodD);
  p.line(3, 4, 12, 12, C.woodL);
  for (const [x, y] of [[3, 4], [12, 4], [3, 12], [12, 12]] as const) p.px(x, y, C.steelD);
};

const wheelbarrow: Motif = (p) => {
  p.poly([[2, 4.5], [13, 4.5], [11, 10], [4, 10]], C.wood);
  p.line(3, 5, 12, 5, C.woodL);
  p.line(11, 9, 14, 13, C.woodD);
  p.ring(5, 12, 2.3, 0.8, C.steelDD);
  p.line(9, 10, 9, 13, C.woodD);
};

const leaf: Motif = (p) => {
  p.poly([[3, 12.5], [3.5, 7], [7, 3.5], [14, 1.5], [12, 8], [8.5, 11.8]], C.green);
  p.line(3, 12, 12, 3, C.greenD);
  p.line(2, 13, 3, 12, C.greenD);
  p.px(1, 14, C.greenD);
};

const hide: Motif = (p) => {
  p.poly([[2.5, 2], [6, 4], [10, 4], [13.5, 2], [12, 7.5], [13.5, 14], [9.5, 11.5], [6.5, 11.5], [2.5, 14], [4, 7.5]], C.leather);
  p.line(8, 5, 8, 10, shade(C.leather, 0.8));
};

const block: Motif = (p) => {
  p.poly([[2.5, 5.5], [5.5, 2.5], [13.5, 2.5], [10.5, 5.5]], C.stoneL);
  p.rect(3, 6, 8, 8, C.stone);
  p.poly([[10.5, 5.5], [13.5, 2.5], [13.5, 10.5], [10.5, 13.5]], C.stoneD);
  p.px(10, 6, C.stone);
};

const gear: Motif = (p) => {
  p.each((x, y) => {
    const dx = x - 8;
    const dy = y - 8;
    const d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    return d > 1.9 && (d <= 4.8 || (d <= 6.8 && Math.cos(8 * a) > 0.25));
  }, (x, y) => {
    const t = (x - 8 + (y - 8)) / 6;
    return t < -0.5 ? C.steelL : t > 0.5 ? C.steelD : C.steel;
  });
};

const cross = (backing: boolean): Motif => (p) => {
  if (backing) p.disc(8, 8, 7, C.white);
  p.rect(6, 2, 4, 12, C.red);
  p.rect(2, 6, 12, 4, C.red);
};

const spool = (thread: Rgb): Motif => (p) => {
  p.rect(3, 2, 10, 2, C.wood);
  p.rect(3, 12, 10, 2, C.wood);
  p.rect(4, 4, 8, 8, thread);
  for (const y of [5, 7, 9]) p.line(4, y, 11, y + 1, shade(thread, 0.75));
  p.line(12, 9, 14, 13, thread);
};

const shirt: Motif = (p) => {
  p.poly([[5, 1.5], [11, 1.5], [14.5, 5], [12.5, 7.5], [11.5, 6.5], [11.5, 14.5], [4.5, 14.5], [4.5, 6.5], [3.5, 7.5], [1.5, 5]], 0x6a9a5a);
  p.px(7, 2, 0x3e6a34);
  p.px(8, 2, 0x3e6a34);
  p.px(8, 3, 0x3e6a34);
  p.line(5, 10, 10, 10, C.woodD);
};

const coins: Motif = (p) => {
  for (let i = 0; i < 4; i += 1) {
    p.rect(2, 12 - 2 * i, 8, 2, C.gold);
    p.line(2, 12 - 2 * i, 9, 12 - 2 * i, C.goldL);
  }
  p.ball(11, 5.5, 3.4, C.gold);
  p.line(11, 4, 11, 7, C.goldD);
};

const chisel: Motif = (p) => {
  handle(p, 6, 10);
  p.line(7, 9, 12, 4, C.steelL);
  p.line(8, 9, 12, 5, C.steel);
  p.px(13, 3, C.steelL);
  p.px(13, 1, C.stone);
  p.px(11, 1, C.stone);
  p.px(14, 6, C.stone);
};

const goblet: Motif = (p) => {
  p.poly([[2.5, 1.5], [13.5, 1.5], [11.5, 6.5], [9, 8], [9, 11], [12, 13], [12, 14.5], [4, 14.5], [4, 13], [7, 11], [7, 8], [4.5, 6.5]], C.gold);
  p.px(8, 4, C.red);
  p.line(3, 2, 12, 2, C.goldD);
};

const jar: Motif = (p) => {
  p.rect(5, 1, 6, 1, C.clay);
  p.rect(6, 2, 4, 2, C.clay);
  p.ball(8, 9.5, 5.3, C.clay);
  p.line(4, 9, 12, 9, C.cloth);
};

const target: Motif = (p) => {
  p.disc(8, 8, 6.6, C.red);
  p.disc(8, 8, 5, C.white);
  p.disc(8, 8, 3.4, C.red);
  p.disc(8, 8, 1.8, C.gold);
};

const crossedSwords: Motif = (p) => {
  p.line(2, 2, 10, 10, C.steelL);
  p.line(3, 2, 11, 10, C.steel);
  p.line(13, 2, 5, 10, C.steelL);
  p.line(12, 2, 4, 10, C.steel);
  p.line(9, 12, 13, 8, C.gold);
  p.line(3, 8, 7, 12, C.gold);
  p.line(12, 11, 13, 12, C.woodD);
  p.line(4, 11, 3, 12, C.woodD);
  p.px(14, 13, C.goldL);
  p.px(2, 13, C.goldL);
};

const bed: Motif = (p) => {
  p.rect(1, 4, 2, 11, C.wood);
  p.rect(1, 10, 14, 2, C.wood);
  p.rect(13, 8, 2, 7, C.wood);
  p.rect(3, 8, 10, 2, C.clothL);
  p.rect(7, 7, 6, 3, C.blue);
  p.rect(3, 6, 4, 2, C.white);
};

const heap = (base: Rgb, bits: Rgb): Motif => (p) => {
  p.poly([[1.5, 13.5], [3.5, 8.5], [7, 5.5], [10.5, 6.5], [13.5, 10], [14.5, 13.5]], base);
  for (const [x, y] of [[6, 8], [9, 9], [4, 11], [11, 11], [8, 12]] as const) p.px(x, y, bits);
};

const dining: Motif = (p) => {
  p.rect(1, 8, 14, 2, C.wood);
  p.rect(2, 10, 2, 5, C.woodD);
  p.rect(12, 10, 2, 5, C.woodD);
  p.rect(9, 3, 3, 5, C.wood);
  p.px(12, 4, C.wood);
  p.px(13, 5, C.wood);
  p.px(12, 6, C.wood);
  p.rect(9, 2, 3, 1, C.white);
  p.rect(2, 7, 5, 1, C.white);
  p.ball(4.5, 6, 1.5, C.red);
};

const farmPlot: Motif = (p) => {
  p.rect(1, 10, 14, 4, C.woodD);
  p.line(1, 12, 14, 12, shade(C.woodD, 0.7));
  for (const x of [3, 8, 12]) {
    p.line(x, 6, x, 9, C.green);
    p.px(x - 1, 6, C.greenL);
    p.px(x + 1, 7, C.greenL);
    p.px(x - 1, 8, C.green);
  }
};

const basket: Motif = (p) => {
  p.ring(8, 7.5, 5.5, 4.2, C.wood, (_x, y) => y < 7.5);
  p.ball(6, 6.5, 1.6, C.red);
  p.ball(9.5, 6, 1.6, C.violet);
  p.poly([[1.5, 7], [14.5, 7], [12.5, 14.5], [3.5, 14.5]], C.woodL);
  for (const y of [9, 11, 13]) p.line(3, y, 12, y, C.wood);
};

const flameShape = (p: Pen, dy: number): void => {
  p.poly([[8, 0.5 + dy], [11.5, 4.5 + dy], [13.5, 9 + dy], [12, 13 + dy], [8, 14.5 + dy], [4, 13 + dy], [2.5, 9 + dy], [4.5, 5.5 + dy], [6, 7.5 + dy]], C.orange);
  p.poly([[8.5, 5 + dy], [10.5, 9 + dy], [10.5, 12 + dy], [8, 13.5 + dy], [5.5, 12 + dy], [5.5, 10 + dy]], C.goldL);
  p.ball(8, 11.5 + dy, 1.5, C.flame);
};

const flame: Motif = (p) => flameShape(p, 0);

const hearth: Motif = (p) => {
  p.rect(1, 12, 14, 3, C.stone);
  p.line(4, 12, 4, 14, C.stoneD);
  p.line(10, 12, 10, 14, C.stoneD);
  p.line(3, 11, 12, 11, C.woodD);
  p.poly([[8, 1], [11, 5], [12.5, 9], [11, 11.5], [5, 11.5], [3.5, 9], [5, 6], [6.5, 7]], C.orange);
  p.poly([[8, 5], [10, 8.5], [9.5, 11], [6.5, 11], [6, 9]], C.goldL);
};

const speech: Motif = (p) => {
  p.disc(6, 5.5, 5, C.white, 3.8);
  p.px(3, 9, C.white);
  p.px(2, 10, C.white);
  p.disc(10.5, 10.5, 4.2, C.goldL, 3.2);
  p.px(13, 13, C.goldL);
  p.px(14, 14, C.goldL);
  for (const x of [4, 6, 8]) p.px(x, 5, C.steelD);
};

const fence: Motif = (p) => {
  for (const x of [2, 7, 12]) p.rect(x, 3, 2, 11, C.wood);
  p.rect(1, 5, 14, 2, C.woodL);
  p.rect(1, 9, 14, 2, C.woodL);
  for (const x of [1, 5, 9, 14]) p.px(x, 14, C.green);
};

const candle: Motif = (p) => {
  p.rect(6, 7, 4, 6, C.clothL);
  p.rect(4, 13, 8, 2, C.gold);
  p.px(8, 6, C.dark);
  p.poly([[8, 1], [9.5, 4], [8.5, 5.8], [7.5, 5.8], [6.5, 4]], C.orange);
  p.px(8, 4, C.flame);
  p.px(8, 5, C.flame);
  p.px(4, 3, C.violetL);
  p.px(12, 3, C.violetL);
  p.px(3, 7, C.violet);
  p.px(13, 7, C.violet);
};

const coffin: Motif = (p) => {
  p.poly([[5, 0.5], [11, 0.5], [13.5, 4.5], [11, 14.8], [5, 14.8], [2.5, 4.5]], C.woodD);
  p.rect(7, 3, 2, 8, C.woodL);
  p.rect(5, 5, 6, 2, C.woodL);
};

const stairs: Motif = (p) => {
  p.rect(1, 11, 14, 3, C.stone);
  p.rect(5, 8, 10, 3, C.stone);
  p.rect(9, 5, 6, 3, C.stone);
  p.rect(12, 2, 3, 3, C.stone);
  for (const [x, y, w] of [[1, 11, 4], [5, 8, 4], [9, 5, 3], [12, 2, 3]] as const) p.line(x, y, x + w - 1, y, C.stoneL);
};

const ramp: Motif = (p) => {
  p.poly([[1, 14.5], [14.5, 1.5], [14.5, 14.5]], C.stone);
  p.line(2, 13, 14, 2, C.stoneL);
};

const channel: Motif = (p) => {
  p.rect(1, 8, 5, 6, C.stone);
  p.rect(10, 8, 5, 6, C.stone);
  p.line(1, 8, 5, 8, C.stoneL);
  p.line(10, 8, 14, 8, C.stoneL);
  p.rect(6, 13, 4, 1, C.stoneD);
  p.rect(7, 1, 2, 6, C.blue);
  p.poly([[4, 6.5], [12, 6.5], [8, 11.5]], C.blue);
};

const smooth: Motif = (p) => {
  block(p);
  p.px(13, 12, C.white);
  p.px(12, 13, C.flame);
  p.px(14, 13, C.flame);
  p.px(13, 14, C.flame);
  p.px(1, 2, C.white);
};

const redX = (p: Pen): void => {
  p.line(3, 3, 12, 12, C.red);
  p.line(4, 3, 13, 12, C.red);
  p.line(12, 3, 3, 12, C.red);
  p.line(13, 3, 4, 12, C.red);
};

const remove: Motif = (p) => {
  block(p);
  redX(p);
};

const deconstruct: Motif = (p) => {
  bricks(p);
  redX(p);
};

const cancel: Motif = (p) => redX(p);

const sickle: Motif = (p) => {
  p.ring(8.5, 7, 5.6, 3.9, C.steel, (x, y) => y < 8.5 || x > 11);
  p.ring(8.5, 7, 5.6, 4.9, C.steelL, (_x, y) => y < 6);
  p.rect(2, 8, 2, 7, C.wood);
};

const footprints: Motif = (p) => {
  p.disc(5, 10, 2, C.woodD, 3);
  p.disc(5, 14, 1.4, C.woodD, 1);
  p.disc(11, 4, 2, C.woodD, 3);
  p.disc(11, 8, 1.4, C.woodD, 1);
};

const iceBlock: Motif = (p) => {
  p.poly([[2.5, 5.5], [5.5, 2.5], [13.5, 2.5], [10.5, 5.5]], C.ice);
  p.rect(3, 6, 8, 8, C.blueL);
  p.poly([[10.5, 5.5], [13.5, 2.5], [13.5, 10.5], [10.5, 13.5]], C.blue);
  p.line(4, 12, 8, 8, C.white);
  p.px(9, 7, C.white);
};

const keg: Motif = (p) => {
  p.poly([[3, 4.5], [10, 4.5], [11.5, 7], [11.5, 12], [10, 14.5], [3, 14.5], [1.5, 12], [1.5, 7]], C.woodD);
  p.line(2, 7, 11, 7, C.steelDD);
  p.line(2, 12, 11, 12, C.steelDD);
  p.rect(4, 9, 5, 2, C.red);
  p.line(7, 4, 10, 1, C.cloth);
  p.px(11, 1, C.flame);
  p.px(12, 0 + 1, C.orange);
  p.px(11, 2, C.orange);
  p.px(13, 2, C.goldL);
};

const dashed = (p: Pen, c: Rgb): void => {
  for (let i = 0; i < 12; i += 1) {
    if (Math.floor(i / 2) % 2 !== 0) continue;
    p.px(2 + i, 2, c);
    p.px(13 - i, 13, c);
    p.px(2, 13 - i, c);
    p.px(13, 2 + i, c);
  }
};

const zoneRect: Motif = (p) => {
  p.rect(4, 4, 8, 8, mix(C.gold, C.dark, 0.55));
  dashed(p, C.goldL);
};

const select: Motif = (p) => {
  dashed(p, C.white);
  const arrow = ['W......', 'WW.....', 'WWW....', 'WWWW...', 'WWWWW..', 'WWW....', 'W.WW...'];
  arrow.forEach((row, j) => Array.from(row).forEach((ch, i) => { if (ch === 'W') p.px(7 + i, 7 + j, C.white); }));
};

const digit: Motif = (p) => {
  p.rect(3, 1, 10, 14, C.steelDD);
  p.rect(7, 3, 2, 9, C.goldL);
  p.px(6, 4, C.goldL);
  p.px(5, 5, C.goldL);
  p.rect(5, 11, 6, 2, C.goldL);
};

const droplet: Motif = (p) => {
  p.ball(8, 10, 4.6, C.blue);
  p.poly([[8, 0.5], [12.2, 8.5], [3.8, 8.5]], C.blue);
  p.px(6, 8, C.blueL);
  p.px(6, 9, C.blueL);
};

const thermometer: Motif = (p) => {
  p.rect(6, 1, 4, 10, C.white);
  p.ball(8, 12, 2.8, C.red);
  p.rect(7, 5, 2, 6, C.red);
  for (const y of [3, 5, 7]) p.px(10, y, C.steelD);
};

const lantern: Motif = (p) => {
  p.ring(8, 3.5, 3, 1.8, C.steelDD, (_x, y) => y < 3.5);
  p.rect(4, 4, 8, 2, C.steelDD);
  p.rect(4, 6, 8, 7, C.steelD);
  p.rect(5, 6, 6, 7, C.orange);
  p.rect(6, 7, 4, 5, C.goldL);
  p.px(7, 9, C.flame);
  p.px(8, 9, C.flame);
  p.rect(3, 13, 10, 2, C.steelDD);
};

const nodes: Motif = (p) => {
  p.line(3, 11, 8, 4, C.blueL);
  p.line(8, 4, 13, 11, C.blueL);
  p.line(3, 11, 13, 11, C.blueL);
  p.line(8, 4, 8, 9, C.blueL);
  for (const [x, y] of [[3, 11], [8, 4], [13, 11], [8, 9]] as const) p.ball(x + 0.5, y + 0.5, 1.9, C.blue);
};

const grid: Motif = (p) => {
  for (const v of [1, 5, 9, 13]) {
    p.line(v, 1, v, 13, C.blueL);
    p.line(1, v, 13, v, C.blueL);
  }
};

const barChart: Motif = (p) => {
  p.rect(2, 9, 3, 5, C.green);
  p.rect(6, 5, 3, 9, C.gold);
  p.rect(10, 2, 3, 12, C.red);
  p.line(1, 14, 14, 14, C.steel);
};

const head = (p: Pen, cx: number, cy: number, cap: Rgb, beard: Rgb): void => {
  p.ball(cx, cy, 3.6, C.skin);
  p.poly([[cx - 3.8, cy + 0.8], [cx + 3.8, cy + 0.8], [cx + 3.2, cy + 4.5], [cx, cy + 7.8], [cx - 3.2, cy + 4.5]], beard);
  p.ball(cx, cy - 1.2, 3.8, cap, (_x, y) => y < cy - 1.5);
  p.px(Math.floor(cx) - 2, Math.floor(cy) - 1, C.dark);
  p.px(Math.floor(cx) + 1, Math.floor(cy) - 1, C.dark);
  p.px(Math.floor(cx) - 1, Math.floor(cy), C.skinD);
  p.px(Math.floor(cx), Math.floor(cy), C.skinD);
};

const dwarf: Motif = (p) => head(p, 8, 6.5, C.red, C.hair);

const dwarves: Motif = (p) => {
  head(p, 10.5, 5, C.blue, shade(C.hair, 0.7));
  head(p, 5.5, 7.5, C.red, C.hair);
};

/** A dwarf beside a beast: every creature, the Units panel's All tab. */
const creatures: Motif = (p) => {
  // The beast first, behind the dwarf: a body on four legs, its head and ear raised at the right.
  p.disc(11.5, 11, 3.4, C.wood, 2.2);
  for (const x of [9, 10.5, 12.5, 14]) p.rect(Math.floor(x), 12, 1, 3, C.woodD);
  p.ball(13.5, 8.2, 2, C.wood);
  p.px(13, 5, C.woodD);
  p.px(14, 6, C.wood);
  p.px(15, 9, C.woodD);
  head(p, 5, 5.5, C.red, C.hair);
};

/** A key cap with a key's letter on its face: Help's Keys tab. */
const keyCap: Motif = (p) => {
  p.rect(2, 3, 12, 11, C.steelD);
  p.rect(3, 2, 10, 9, C.steelL);
  p.line(6, 4, 6, 8, C.dark);
  p.line(7, 6, 9, 4, C.dark);
  p.line(7, 6, 9, 8, C.dark);
};

/** A glyph on its plinth, as a sprite with no art is drawn: Help's Legend tab. */
const plinthGlyph: Motif = (p) => {
  p.rect(2, 12, 12, 3, C.stone);
  p.rect(3, 11, 10, 1, C.stoneL);
  p.ring(8, 6, 4.2, 2.6, C.gold);
  p.rect(7, 5, 2, 2, C.gold);
  p.rect(9, 7, 3, 1, C.gold);
};

/** An open door with light beyond it: Help's Start tab. */
const openDoor: Motif = (p) => {
  p.rect(3, 1, 10, 14, C.stoneD);
  p.rect(5, 3, 6, 12, C.goldL);
  p.poly([[5, 3], [8.5, 4.5], [8.5, 15], [5, 15]], C.wood);
  p.px(7, 9, C.gold);
};

const scroll: Motif = (p) => {
  p.rect(3, 3, 10, 9, C.clothL);
  p.rect(2, 1, 12, 2, C.cloth);
  p.rect(2, 12, 12, 2, C.cloth);
  for (const y of [5, 7, 9]) p.line(5, y, 10, y, C.clothD);
};

const face = (c: Rgb): Motif => (p) => {
  p.ball(8, 8, 6.5, c);
  p.rect(5, 5, 2, 2, C.dark);
  p.rect(9, 5, 2, 2, C.dark);
  p.px(4, 9, C.dark);
  p.line(5, 10, 10, 10, C.dark);
  p.px(11, 9, C.dark);
};

const skull = (bone: Rgb): Motif => (p) => {
  p.ball(8, 6.5, 5.6, bone);
  p.rect(5, 10, 6, 4, bone);
  p.rect(4, 6, 3, 3, C.dark);
  p.rect(9, 6, 3, 3, C.dark);
  p.px(8, 10, C.dark);
  for (const x of [6, 8, 10]) p.px(x, 13, C.dark);
};

const calendar: Motif = (p) => {
  p.rect(2, 3, 12, 11, C.white);
  p.rect(2, 3, 12, 3, C.red);
  p.px(5, 2, C.steelDD);
  p.px(10, 2, C.steelDD);
  for (let y = 7; y <= 12; y += 2) for (let x = 4; x <= 12; x += 2) p.px(x, y, C.steelD);
};

const banner = (c: Rgb): Motif => (p) => {
  p.rect(2, 1, 2, 14, C.wood);
  p.poly([[4, 2], [14, 2], [11.5, 5.5], [14, 9], [4, 9]], c);
  p.px(7, 5, C.goldL);
  p.px(8, 5, C.goldL);
  p.px(7, 6, C.goldL);
  p.px(8, 6, C.goldL);
};

const question: Motif = (p) => {
  p.ball(8, 8, 6.5, C.blue);
  for (const [x, y] of [[6, 4], [7, 3], [8, 3], [9, 3], [10, 4], [10, 5], [9, 6], [8, 7], [8, 8], [8, 11]] as const) p.px(x, y, C.white);
};

const layers: Motif = (p) => {
  const tones = [C.blueD, C.blue, C.blueL];
  for (let i = 0; i < 3; i += 1) {
    const y = 8 - 3 * i;
    p.poly([[8, y - 0.5], [14.5, y + 2.7], [8, y + 5.5], [1.5, y + 2.7]], tones[i] as Rgb);
  }
};

const eye: Motif = (p) => {
  p.disc(8, 8, 6.5, C.white, 4);
  p.ball(8, 8, 2.8, C.blue);
  p.rect(7, 7, 2, 2, C.dark);
};

const sun = (core: Rgb, rays: Rgb): Motif => (p) => {
  p.ball(8, 8, 3.8, core);
  for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const) {
    const far = dx !== 0 && dy !== 0 ? 5 : 6;
    p.px(8 + dx * far - (dx < 0 ? 1 : 0), 8 + dy * far - (dy < 0 ? 1 : 0), rays);
    p.px(8 + dx * (far - 1) - (dx < 0 ? 1 : 0), 8 + dy * (far - 1) - (dy < 0 ? 1 : 0), rays);
  }
};

const cloudShape = (p: Pen, c: Rgb, dy: number): void => {
  p.ball(5, 9 + dy, 3, c);
  p.ball(9, 7 + dy, 4, c);
  p.ball(12, 10 + dy, 2.6, c);
  p.rect(4, 10 + dy, 9, 3, c);
};

const cloud: Motif = (p) => cloudShape(p, C.steelL, 0);

const rain: Motif = (p) => {
  cloudShape(p, C.steel, -3);
  for (const [x, y] of [[4, 12], [8, 13], [12, 12]] as const) {
    p.px(x, y, C.blue);
    p.px(x - 1, y + 1, C.blue);
  }
};

const storm: Motif = (p) => {
  cloudShape(p, C.steelD, -3);
  p.poly([[9, 7], [6, 11], [8, 11], [6, 15], [11, 9.5], [9, 9.5], [10.5, 7]], C.goldL);
};

const snow: Motif = (p) => {
  cloudShape(p, C.steelL, -3);
  for (const [x, y] of [[4, 12], [8, 13], [12, 12]] as const) {
    p.px(x, y, C.white);
    p.px(x - 1, y, C.blueL);
    p.px(x + 1, y, C.blueL);
    p.px(x, y - 1, C.blueL);
    p.px(x, y + 1, C.blueL);
  }
};

const fog: Motif = (p) => {
  for (const [y, x0, x1] of [[3, 2, 11], [6, 4, 14], [9, 1, 12], [12, 4, 13]] as const) {
    p.line(x0, y, x1, y, C.steelL);
    p.line(x0 + 1, y + 1, x1 - 1, y + 1, C.steel);
  }
};

const heatwave: Motif = (p) => {
  sun(C.orange, C.red)(p);
  p.line(3, 13, 5, 13, C.red);
  p.line(7, 14, 9, 14, C.red);
  p.line(11, 13, 13, 13, C.red);
};

const snowflake: Motif = (p) => {
  p.line(8, 1, 8, 14, C.blueL);
  p.line(2, 8, 14, 8, C.blueL);
  p.line(3, 3, 13, 13, C.blue);
  p.line(13, 3, 3, 13, C.blue);
  for (const [x, y] of [[7, 2], [9, 2], [7, 13], [9, 13], [2, 7], [2, 9], [13, 7], [13, 9]] as const) p.px(x, y, C.white);
};

const moon: Motif = (p) => {
  p.each((x, y) => (x - 7) ** 2 + (y - 8) ** 2 <= 36 && (x - 10) ** 2 + (y - 6) ** 2 > 22, C.goldL);
  p.px(12, 11, C.white);
  p.px(13, 3, C.white);
};

const cart: Motif = (p) => {
  p.ring(7.5, 7, 6, 4.8, C.clothL, (_x, y) => y < 6);
  p.rect(2, 6, 12, 5, C.wood);
  p.line(2, 8, 13, 8, C.woodD);
  p.ring(4.5, 12.5, 2.3, 0.8, C.steelDD);
  p.ring(11.5, 12.5, 2.3, 0.8, C.steelDD);
};

const speedArrows: Motif = (p) => {
  p.poly([[2, 3], [8.5, 8], [2, 13]], C.goldL);
  p.poly([[8, 3], [14.5, 8], [8, 13]], C.gold);
};

const pause: Motif = (p) => {
  p.rect(3, 3, 4, 10, C.goldL);
  p.rect(9, 3, 4, 10, C.goldL);
};

const warning: Motif = (p) => {
  p.poly([[8, 0.5], [15, 14.5], [1, 14.5]], C.gold);
  p.rect(7, 5, 2, 5, C.dark);
  p.rect(7, 11, 2, 2, C.dark);
};

const heart: Motif = (p) => {
  p.disc(5.2, 5.8, 3.4, C.violet);
  p.disc(10.8, 5.8, 3.4, C.violet);
  p.poly([[1.8, 6.5], [14.2, 6.5], [8, 14]], C.violet);
  p.px(4, 4, C.violetL);
  p.px(5, 4, C.violetL);
};

const bulb: Motif = (p) => {
  p.ball(8, 6, 4.6, C.goldL);
  p.rect(6, 10, 4, 2, C.goldL);
  p.rect(6, 12, 4, 2, C.steel);
  p.line(6, 13, 9, 12, C.steelD);
  p.px(7, 4, C.white);
};

const cage: Motif = (p) => {
  p.rect(2, 2, 12, 2, C.steelD);
  p.rect(2, 12, 12, 2, C.steelD);
  for (const x of [3, 6, 9, 12]) p.line(x, 4, x, 11, C.steel);
  p.ring(8, 2, 2, 1, C.steelD, (_x, y) => y < 2);
};

const down: Motif = (p) => {
  p.rect(5, 9, 8, 4, C.blue);
  p.ball(3, 10.5, 2.2, C.skin);
  p.rect(13, 10, 2, 3, C.woodD);
  p.px(9, 4, C.goldL);
  p.px(11, 2, C.goldL);
  p.px(7, 2, C.goldL);
};

const shutIn: Motif = (p) => {
  p.rect(2, 1, 9, 14, C.wood);
  for (const x of [4, 7]) p.line(x, 2, x, 13, C.woodD);
  p.ring(11, 7, 2.2, 1.1, C.steelL, (_x, y) => y < 7.5);
  p.rect(8, 8, 6, 5, C.gold);
  p.px(10, 10, C.dark);
  p.px(11, 10, C.dark);
};

const hourglass: Motif = (p) => {
  p.rect(2, 1, 12, 2, C.wood);
  p.rect(2, 13, 12, 2, C.wood);
  p.poly([[3, 3], [13, 3], [8.6, 8], [13, 13], [3, 13], [7.4, 8]], C.blueL);
  p.poly([[5, 4], [11, 4], [8, 7]], C.gold);
  p.poly([[8, 10], [11.5, 12.8], [4.5, 12.8]], C.gold);
};

const ellipsis: Motif = (p) => {
  p.disc(8, 7.5, 7, C.steelL, 5);
  p.px(4, 12, C.steelL);
  p.px(3, 13, C.steelL);
  for (const x of [4, 7, 10]) p.rect(x, 7, 2, 2, C.steelDD);
};

const drumstick: Motif = (p) => {
  p.line(3, 13, 8, 8, C.bone);
  p.line(4, 13, 9, 8, C.bone);
  p.ball(2.5, 12.5, 1.4, C.bone);
  p.ball(3.5, 13.8, 1.4, C.bone);
  p.ball(10, 6, 4.2, 0xb05a2a);
};

const mug: Motif = (p) => {
  p.rect(3, 4, 8, 11, C.wood);
  p.line(3, 6, 10, 6, C.steelD);
  p.line(3, 12, 10, 12, C.steelD);
  p.ring(11.5, 9, 3, 1.6, C.woodD, (x) => x > 11);
  p.ball(4.5, 3.5, 1.8, C.white);
  p.ball(7.5, 3, 2, C.white);
  p.ball(10, 3.8, 1.5, C.white);
};

const sleepZ: Motif = (p) => {
  const big = ['UUUUUUU', 'UUUUUUU', '....UU.', '...UU..', '..UU...', '.UU....', 'UUUUUUU', 'UUUUUUU'];
  big.forEach((row, j) => Array.from(row).forEach((ch, i) => { if (ch === 'U') p.px(1 + i, 6 + j, C.blueL); }));
  const small = ['UUUU', '..UU', '.UU.', 'UU..', 'UUUU'];
  small.forEach((row, j) => Array.from(row).forEach((ch, i) => { if (ch === 'U') p.px(10 + i, 1 + j, C.blue); }));
};

const chair: Motif = (p) => {
  p.rect(4, 1, 8, 8, C.red);
  p.rect(2, 9, 12, 3, C.redD);
  p.rect(1, 6, 3, 6, C.red);
  p.rect(12, 6, 3, 6, C.red);
  p.rect(2, 12, 2, 3, C.woodD);
  p.rect(12, 12, 2, 3, C.woodD);
  p.line(5, 3, 10, 3, C.redL);
};

const star: Motif = (p) => {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 7 : 2.9;
    pts.push([8 + rad * Math.cos(a), 8.6 + rad * Math.sin(a)]);
  }
  p.poly(pts, C.goldL);
};

const padlock: Motif = (p) => {
  p.ring(8, 6.5, 4.2, 2.4, C.steel, (_x, y) => y < 7.5);
  p.rect(3, 7, 10, 8, C.gold);
  p.rect(7, 9, 2, 2, C.dark);
  p.px(8, 11, C.dark);
  p.px(7, 12, C.dark);
};

// ---------- the keys ----------

export const WEATHER_STATE_IDS = ['clear', 'overcast', 'rain', 'storm', 'snow', 'fog', 'heatwave', 'cold_snap'] as const;
export const LABOR_IDS = ['alchemy', 'animal_care', 'animal_training', 'attunement', 'brewing', 'butchery', 'carpentry', 'cleaning', 'construction', 'cooking', 'crafts', 'farming', 'fishing', 'gem_cutting', 'hauling', 'herbalism', 'hunting', 'leather', 'masonry', 'mechanics', 'medicine', 'mining', 'smelting', 'smithing', 'textiles', 'trading', 'woodcutting'] as const;
export const SKILL_IDS = ['alchemy', 'animal_care', 'animal_training', 'armor_use', 'armorsmithing', 'axe', 'bow', 'brewing', 'building', 'butchery', 'carpentry', 'clothesmaking', 'cooking', 'crafting', 'crossbow', 'dagger', 'dodge', 'engraving', 'farming', 'fishing', 'gem_cutting', 'hammer', 'herbalism', 'hunting', 'leatherworking', 'mace', 'masonry', 'mechanics', 'medicine', 'metalcrafting', 'mining', 'pick', 'pottery', 'runecraft', 'runesmithing', 'shield', 'sling', 'smelting', 'spear', 'sword', 'tanning', 'trading', 'unarmed', 'weaponsmithing', 'weaving', 'woodcutting'] as const;
export const ZONE_TYPE_IDS = ['archery_range', 'barracks', 'bedroom', 'compost', 'dining_hall', 'dump', 'farm_plot', 'fishing', 'gather', 'hearth_hall', 'hospital', 'meeting_area', 'pasture', 'sanctum', 'stockpile', 'tomb'] as const;

const smelting = ingot(C.orange, C.goldL);
const textiles = spool(C.blue);

const LABOR: Readonly<Record<(typeof LABOR_IDS)[number], Motif>> = {
  alchemy: flask, animal_care: paw, animal_training: crook, attunement: runestone, brewing: barrel, butchery: cleaver,
  carpentry: saw, cleaning: broom, construction: bricks, cooking: pot, crafts: ring, farming: wheat, fishing: fish,
  gem_cutting: gem, hauling: wheelbarrow, herbalism: leaf, hunting: bow(true), leather: hide, masonry: block,
  mechanics: gear, medicine: cross(false), mining: pick, smelting, smithing: anvil('none'), textiles, trading: coins,
  woodcutting: axe,
};

const SKILL: Readonly<Record<(typeof SKILL_IDS)[number], Motif>> = {
  alchemy: flask, animal_care: paw, animal_training: crook, armor_use: breastplate, armorsmithing: helm, axe, bow: bow(true),
  brewing: barrel, building: bricks, butchery: cleaver, carpentry: saw, clothesmaking: shirt, cooking: pot, crafting: ring,
  crossbow, dagger, dodge, engraving: chisel, farming: wheat, fishing: fish, gem_cutting: gem, hammer, herbalism: leaf,
  hunting: bow(true), leatherworking: hide, mace, masonry: block, mechanics: gear, medicine: cross(false),
  metalcrafting: goblet, mining: pick, pick, pottery: jar, runecraft: runestone, runesmithing: anvil('rune'), shield,
  sling, smelting, spear, sword, tanning: hide, trading: coins, unarmed: fist, weaponsmithing: anvil('blade'),
  weaving: textiles, woodcutting: axe,
};

const ZONE: Readonly<Record<(typeof ZONE_TYPE_IDS)[number], Motif>> = {
  archery_range: target, barracks: crossedSwords, bedroom: bed, compost: heap(C.woodD, C.green), dining_hall: dining,
  dump: heap(C.stoneD, C.clay), farm_plot: farmPlot, fishing: fish, gather: basket, hearth_hall: hearth,
  hospital: cross(false), meeting_area: speech, pasture: fence, sanctum: candle, stockpile: crate, tomb: coffin,
};

/** Every icon by key. */
export const UI_ICONS: Readonly<Record<string, Motif>> = Object.freeze({
  ...Object.fromEntries(WEATHER_STATE_IDS.map((id) => [`icon:status/weather/${id}`, {
    clear: sun(C.gold, C.goldL), overcast: cloud, rain, storm, snow, fog, heatwave, cold_snap: snowflake,
  }[id]])),
  'icon:status/weather/night': moon,
  'icon:status/population': dwarf,
  'icon:status/spirit': face(C.gold),
  'icon:status/patients': cross(true),
  'icon:status/hostiles': crossedSwords,
  'icon:status/caravan': cart,
  'icon:status/speed': speedArrows,
  'icon:status/paused': pause,

  'icon:log/danger': skull(C.bone),
  'icon:log/alert': warning,
  'icon:log/mood': heart,
  'icon:log/trade': coins,
  'icon:log/hint': bulb,
  'icon:log/note': scroll,

  'icon:activity/caged': cage,
  'icon:activity/down': down,
  'icon:activity/shut_in': shutIn,
  'icon:activity/idle': hourglass,
  'icon:activity/duty': shield,
  'icon:activity/other': ellipsis,
  'icon:need/hunger': drumstick,
  'icon:need/thirst': mug,
  'icon:need/sleep': sleepZ,
  'icon:need/social': speech,
  'icon:need/comfort': chair,
  'icon:need/joy': star,

  ...Object.fromEntries(LABOR_IDS.map((id) => [`icon:labor/${id}`, LABOR[id]])),
  'icon:job/build': hammer,
  'icon:job/craft': ring,
  'icon:job/deconstruct': deconstruct,
  'icon:job/inspired_work': inspired,
  ...Object.fromEntries(SKILL_IDS.map((id) => [`icon:skill/${id}`, SKILL[id]])),
  ...Object.fromEntries(ZONE_TYPE_IDS.map((id) => [`icon:zone/${id}`, ZONE[id]])),

  'icon:tool/dig': pick,
  'icon:tool/channel': channel,
  'icon:tool/stairs': stairs,
  'icon:tool/ramp': ramp,
  'icon:tool/smooth': smooth,
  'icon:tool/engrave': chisel,
  'icon:tool/remove': remove,
  'icon:tool/chop': axe,
  'icon:tool/gather': basket,
  'icon:tool/harvest': sickle,
  'icon:tool/traffic': footprints,
  'icon:tool/harvest_ice': iceBlock,
  'icon:tool/ignite': flame,
  'icon:tool/blast': keg,
  'icon:tool/build': hammer,
  'icon:tool/zone': zoneRect,
  'icon:tool/cancel': cancel,
  'icon:tool/select': select,

  'icon:overlay/designations': banner(C.gold),
  'icon:overlay/priority_digits': digit,
  'icon:overlay/zones': zoneRect,
  'icon:overlay/fluid_levels': droplet,
  'icon:overlay/temperature': thermometer,
  'icon:overlay/jobs': gear,
  'icon:overlay/squad_stations': banner(C.blue),
  'icon:overlay/stockpile_usage': barChart,
  'icon:overlay/light': lantern,
  'icon:overlay/connectivity': nodes,
  'icon:overlay/paths': footprints,
  'icon:overlay/chunks': grid,

  'icon:panel/animals': paw,
  'icon:panel/build': hammer,
  'icon:panel/calendar': calendar,
  'icon:panel/civilizations': banner(C.red),
  'icon:panel/designate': pick,
  'icon:panel/help': question,
  'icon:panel/jobs': gear,
  'icon:panel/labors': anvil('none'),
  'icon:panel/log': scroll,
  'icon:panel/look': eye,
  'icon:panel/military': crossedSwords,
  'icon:panel/mood': face(C.violetL),
  'icon:panel/orders': scroll,
  'icon:panel/overlays': layers,
  'icon:panel/population': dwarves,
  'icon:panel/sorties': footprints,
  'icon:panel/stocks': crate,
  'icon:panel/threats': skull(C.redL),
  'icon:panel/units': dwarves,
  'icon:panel/zones': zoneRect,

  'icon:tab/creatures': creatures,
  'icon:tab/keys': keyCap,
  'icon:tab/later': pick,
  'icon:tab/legend': plinthGlyph,
  'icon:tab/start': openDoor,

  'icon:ui/lock': padlock,
});

/** Draw an icon's picture into a 16 × 16 raster: its parts, the light on its edges, its outline. */
export function drawIcon(r: Raster, motif: Motif): void {
  motif(new Pen(r));
  bevel(r);
  outline(r);
}

for (const [key, motif] of Object.entries(UI_ICONS)) {
  defineSprite({
    key,
    size: { w: ICON_PX, h: ICON_PX },
    anchor: { x: ICON_PX / 2, y: ICON_PX / 2 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'none',
    draw: (r) => drawIcon(r, motif),
  });
}

/**
 * Help › Legend's pictures of the map's marks: `icon:legend/tint`, a tile's diamond as an overlay
 * lays its tint on it (a fill with its edge brighter), and `icon:legend/ring`, the ring under a
 * creature. Drawn white and grey and tinted at draw time by their cell's colour (`tint: 'material'`),
 * so one picture shows every designation's, zone's, ghost's and ring's colour.
 */
export const LEGEND_ICONS: Readonly<Record<string, Motif>> = Object.freeze({
  'icon:legend/tint': (p: Pen) => {
    const diamond = (x: number, y: number, s: number): boolean => Math.abs(x - 8) / 7.5 + Math.abs(y - 8) / 5.5 <= s;
    p.each((x, y) => diamond(x, y, 1), (x, y) => (diamond(x, y, 0.78) ? 0xa8a8a8 : 0xffffff));
  },
  'icon:legend/ring': (p: Pen) => {
    p.each((x, y) => {
      const d = ((x - 8) / 7) ** 2 + ((y - 10) / 4) ** 2;
      return d <= 1 && d >= 0.45;
    }, 0xffffff);
  },
});

for (const [key, motif] of Object.entries(LEGEND_ICONS)) {
  defineSprite({
    key,
    size: { w: ICON_PX, h: ICON_PX },
    anchor: { x: ICON_PX / 2, y: ICON_PX / 2 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw: (r) => {
      motif(new Pen(r));
      outline(r);
    },
  });
}

/**
 * The Shift sign on a key cap (24 § Graphical interface › Marks, Key cap): `icon:key/shift`, a hollow
 * up-arrow (⇧), which the bundled font lacks. It is drawn as a glyph of the font is, on its 8 × 8
 * grid at two pixels a design pixel, one pixel stroke wide and as tall as a capital, so it stands
 * beside the cap's letter as a glyph would; white, with no light and no outline, and tinted at draw
 * time by the colour the cap's letter takes (`tint: 'material'`).
 */
export const SHIFT_SIGN_ROWS: readonly string[] = Object.freeze([
  '...#...',
  '..#.#..',
  '.#...#.',
  '###.###',
  '..#.#..',
  '..#.#..',
  '..###..',
]);

defineSprite({
  key: 'icon:key/shift',
  size: { w: ICON_PX, h: ICON_PX },
  anchor: { x: ICON_PX / 2, y: ICON_PX / 2 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw: (r) => {
    // Seven design pixels wide, centred in the 16 px square; its top row a capital's.
    SHIFT_SIGN_ROWS.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) if (row[x] === '#') r.rect(2 * x + 1, 2 * y, 2, 2, 0xffffff);
    });
  },
});

/**
 * The paper doll's empty slots (24 § Graphical layouts): the outline of what the slot holds, one
 * pixel wide in the dim stone colour, so an empty socket says what goes in it and stays quieter than
 * any item's picture. Each motif is drawn as a solid shape and only its edge is kept.
 */
export const SLOT_ICONS: Readonly<Record<string, Motif>> = Object.freeze({
  'icon:slot/hand': (p: Pen) => {
    p.rect(4, 7, 11, 6, C.stone);
    for (const [x, y] of [[4, 3], [7, 1], [10, 1], [13, 3]] as const) p.rect(x, y, 2, 8 - y, C.stone);
    p.poly([[4.5, 12.5], [0.5, 8], [0.5, 6], [2.5, 6], [5, 9]], C.stone);
    p.rect(5, 13, 9, 2, C.stone);
  },
  'icon:slot/shield': (p: Pen) => p.poly([[2, 1.5], [14, 1.5], [14, 7.5], [8, 14.8], [2, 7.5]], C.stone),
  'icon:slot/head': (p: Pen) => {
    p.ball(8, 9, 6, C.stone, (_x, y) => y <= 9.5);
    p.rect(2, 9, 12, 2, C.stone);
    p.rect(2, 11, 3, 3, C.stone);
    p.rect(11, 11, 3, 3, C.stone);
  },
  'icon:slot/body': (p: Pen) => p.poly([[5, 1.5], [11, 1.5], [14.5, 5], [12.5, 7.5], [11.5, 6.5], [11.5, 14.5], [4.5, 14.5], [4.5, 6.5], [3.5, 7.5], [1.5, 5]], C.stone),
  'icon:slot/arms': (p: Pen) => {
    p.poly([[3.5, 2.5], [12.5, 2.5], [11.5, 13.5], [4.5, 13.5]], C.stone);
    p.rect(3, 5, 10, 1, C.stone);
    p.rect(3, 10, 10, 1, C.stone);
  },
  'icon:slot/legs': (p: Pen) => p.poly([[3.5, 1.5], [12.5, 1.5], [13.5, 14.5], [9.5, 14.5], [8, 6], [6.5, 14.5], [2.5, 14.5]], C.stone),
  'icon:slot/feet': (p: Pen) => p.poly([[4.5, 1.5], [9.5, 1.5], [9.5, 9.5], [14.5, 11], [14.5, 14.5], [3.5, 14.5], [4.5, 9.5]], C.stone),
});

/** Keep only a picture's edge (a pixel with an empty side), in `c`; the inside is cleared. */
export function edgeOnly(r: Raster, c: Rgb): void {
  const solid = (x: number, y: number): boolean => r.alphaAt(x, y) > 0;
  const edge: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      if (!solid(x, y)) continue;
      (solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1) ? inner : edge).push([x, y]);
    }
  }
  for (const [x, y] of inner) r.data[(y * r.width + x) * 4 + 3] = 0;
  for (const [x, y] of edge) r.set(x, y, c);
}

for (const [key, motif] of Object.entries(SLOT_ICONS)) {
  defineSprite({
    key,
    size: { w: ICON_PX, h: ICON_PX },
    anchor: { x: ICON_PX / 2, y: ICON_PX / 2 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'none',
    draw: (r) => {
      motif(new Pen(r));
      edgeOnly(r, C.stoneD);
    },
  });
}

/**
 * The camera bar's signs (24 § Graphical interface › The minimap and the level gauge): drawn as the
 * Shift sign is, glyph-like on an 8 × 8 grid at two pixels a design pixel, white and tinted by their
 * cell's colour (`tint: 'material'`). A turn is an arrow that goes out and comes back the other way
 * (↶, and mirrored ↷); a zoom a lens with a minus or a plus in it and its handle.
 */
export const CAMERA_SIGN_ROWS: Readonly<Record<'turn_left' | 'turn_right' | 'zoom_out' | 'zoom_in', readonly string[]>> = (() => {
  const turnLeft = ['...#....', '..##....', '.######.', '..##...#', '...#...#', '.......#', '..#####.'];
  const lens = (plus: boolean): string[] => [
    '.###....',
    plus ? '#.#.#...' : '#...#...',
    '#####...',
    plus ? '#.#.#...' : '#...#...',
    '.###....',
    '....##..',
    '.....##.',
  ];
  return Object.freeze({
    turn_left: Object.freeze(turnLeft),
    turn_right: Object.freeze(turnLeft.map((row) => [...row].reverse().join(''))),
    zoom_out: Object.freeze(lens(false)),
    zoom_in: Object.freeze(lens(true)),
  });
})();

for (const [id, rows] of Object.entries(CAMERA_SIGN_ROWS)) {
  defineSprite({
    key: `icon:camera/${id}`,
    size: { w: ICON_PX, h: ICON_PX },
    anchor: { x: ICON_PX / 2, y: ICON_PX / 2 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw: (r) => {
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x += 1) if (row[x] === '#') r.rect(2 * x, 2 * y + 1, 2, 2, 0xffffff);
      });
    },
  });
}
