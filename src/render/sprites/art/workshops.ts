/**
 * T-946: the art of the thirty multi-tile workshops (23 § Graphical mode › Buildings).
 *
 * A workshop is drawn as the pieces of its footprint, one per tile. Each workshop registers one
 * sprite, `building:<id>`, whose animations are its pieces: `'<u>,<v>'` is the piece at view offset
 * (u, v) within the footprint, standing still, and `'<u>,<v>/work'` its three-frame working loop,
 * for the pieces where something moves or burns ({@link pieceAnim}). Every piece is a frame of
 * {@link PIECE_SIZE} with the tile's top centre at {@link PIECE_ANCHOR}.
 *
 * The drawn facing 0 shows the footprint as the unturned camera sees it (offset (dx, dy) at view
 * (dx, dy)); the drawn facing 3 shows it turned a half turn (at view (w − 1 − dx, h − 1 − dy)), so
 * its far sides show. A mirrored facing (1, 2) shows at view (u, v) the drawn piece (v, u) flipped.
 *
 * Each workshop is laid out once as boxes and pixel clusters in footprint space (u and v from 0 to
 * the footprint's sides, z up in things' heights). A piece draws what lies in its own tile's column:
 * every box is cut at the column's sides and only its real faces are drawn, so the nine pieces,
 * drawn in the map's order, put the workshop back together with no seam. The dark outline is drawn
 * round each thing that stands, never along a cut.
 *
 * Classic style: lit tops, sides at 0.8 (+v) and 0.6 (+u), a one-pixel dark outline, whole pixels.
 * The masonry, the floor and the frames are neutral greys, so the material colours them (`tint:
 * 'material'`); the trade's props (wood, iron, cloth, water) keep a hue of their own, which the
 * material's colour shades. The light of a workshop (its fire, embers, magma, furnace mouths, hot
 * metal and glowing runes, flagged {@link EMIT}) is painted in the frame's glow layer, in its own
 * colours under any material and at night. Nothing here is copied from any game's art.
 */

import { type Box, drawBox, type Face, FACE_LIGHT, grey, hash01, lit, litSwapped, mix, OUTLINE_COLOR, type Point, project, Raster, type Rgb, shade, sidesSwapped, type SpriteBasis } from '../raster';
import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext } from '../registry';

// ---------- the pieces ----------

/** A piece's frame: one tile's column with a pixel of outline round it, and room for a chimney. */
export const PIECE_SIZE = Object.freeze({ w: 34, h: 72 });

/** The tile's top centre within a piece's frame. */
export const PIECE_ANCHOR = Object.freeze({ x: 17, y: 58 });

/** The frames of a working loop. */
export const WORK_FRAMES = 3;

/** The animation of the piece at view offset (u, v): still, or its working loop. */
export function pieceAnim(u: number, v: number, working = false): string {
  return working ? `${u},${v}/work` : `${u},${v}`;
}

// ---------- colours ----------

/** Masonry and flagstones: the material's colour at full light. */
const STONE = grey(238);
const STONE_DARK = grey(200);
const MORTAR = grey(150);
const WOOD = 0xcc9e68;
const WOOD_DARK = 0x9a7048;
const WOOD_PALE = 0xe0bc88;
const IRON = 0x7a808a;
const IRON_DARK = 0x4c5058;
const COAL = 0x2c2c30;
const SOOT = 0x403a36;
const LEATHER = 0xa8703e;
const HIDE = 0xd0a676;
const ROPE = 0xdcc48c;
const WATER = 0x4f86d0;
const FIRE_HOT = 0xfff2b0;
const FIRE = 0xffb038;
const FIRE_RED = 0xe8542a;
const EMBER = 0xb8401c;
const MAGMA = 0xff7a1e;
const MAGMA_DARK = 0xb03210;
const SMOKE = 0xb8b4b0;
const CLOTH_RED = 0xcc4a4a;
const CLOTH_BLUE = 0x4a6cc8;
const CLOTH_GREEN = 0x5aa65a;
const CLOTH_GOLD = 0xe0b040;
const LINEN = 0xeee4cc;
const MEAT = 0xc44c46;
const FAT = 0xf2d6c4;
const BONE = 0xece4cc;
const STRAW = 0xe2c66e;
const CLAY = 0xc8794a;
const COPPER = 0xdc8a4e;
const BRASS = 0xe0be5a;
const GLASS = 0x9ee6e2;
const GEM_BLUE = 0x58c8f0;
const GEM_RED = 0xe84a6a;
const GEM_GREEN = 0x58e08a;
const GEM_VIOLET = 0xb478e8;
const RUNE = 0x6af0ff;
const EARTH = 0x8a6a4a;
const NITRE = 0xf6f6ee;
const LEAF = 0x6aa04a;

/**
 * A colour flagged to be drawn at its own light, unshaded by its face and untinted by the material
 * (the frame's glow layer): fire, embers, magma, runes. A cluster's pixel may carry it too.
 */
const EMIT = 0x1000000;
const glowing = (c: Rgb): number => c | EMIT;

/**
 * A colour flagged to keep its own hue under the material (the frame's accent layer): cloth on a
 * wooden thing, as the arrival wagon's tarp. It is lit by its face as any pixel is.
 */
const CLOTH = 0x2000000;
const cloth = (c: Rgb): number => c | CLOTH;

// ---------- parts ----------

/** A face of a box in footprint space: its top, or the side facing +u, −u, +v or −v. */
type Side = 'top' | '+u' | '-u' | '+v' | '-v';

/**
 * A face pixel's colour before light, from its side and its place on the side (`a`, `b`, each 0 …
 * 1): on the top `a` runs along +u and `b` along +v; on a ±u side `a` runs along +v and `b` down
 * from the top edge; on a ±v side `a` runs along +u and `b` down. `-1` leaves a hole; a colour
 * flagged with `EMIT` is drawn as it is, in the glow layer.
 */
type Paint = (side: Side, a: number, b: number) => number;

interface BoxPart {
  readonly kind: 'box';
  readonly box: Box;
  readonly paint: Paint;
  /** Outlined: a thing that stands. The floor and flat inlays are not. */
  readonly line: boolean;
  /** Changes with the working loop's frame. */
  readonly moving: boolean;
}

/** Set a pixel `dx`, `dy` from a cluster's anchor; `alpha` below 1 blends; a colour flagged with `EMIT` glows. */
type Put = (dx: number, dy: number, c: Rgb, alpha?: number) => void;

/** A cluster of pixels drawn at a footprint point: flames, smoke, a heap, a hanging thing. It stands in the tile its point is in. */
interface DotPart {
  readonly kind: 'dots';
  readonly u: number;
  readonly v: number;
  readonly z: number;
  /** Its height, in things' heights: what it hides behind it when the parts are sorted. */
  readonly h: number;
  readonly draw: (put: Put) => void;
  readonly line: boolean;
  readonly moving: boolean;
}

type Part = BoxPart | DotPart;

/** A workshop's layout at a frame of its working loop, or standing still (`null`). */
type Layout = (work: number | null) => readonly Part[];

interface WorkshopArt {
  readonly id: string;
  readonly w: number;
  readonly h: number;
  readonly layout: Layout;
  /** Its other standing looks (a pyre laid, or burnt out), by the name after the piece's `/`. */
  readonly looks?: Readonly<Record<string, Layout>>;
}

const FLOOR = 0.07;

function B(u: number, v: number, z: number, du: number, dv: number, dz: number): Box {
  return { u, v, z, du, dv, dz };
}

function box(b: Box, paint: Paint, line = true, moving = false): BoxPart {
  return { kind: 'box', box: b, paint, line, moving };
}

function dots(u: number, v: number, z: number, h: number, draw: (put: Put) => void, line = false, moving = false): DotPart {
  return { kind: 'dots', u, v, z, h, draw, line, moving };
}

// ---------- paints ----------

const flat =
  (c: number): Paint =>
  () =>
    c;

const capped =
  (top: number, side: number): Paint =>
  (s) =>
    s === 'top' ? top : side;

/** Coursed blocks: mortar lines on the sides, a plain top with a darker rim. */
function masonry(c: Rgb, courses: number, across: number): Paint {
  return (s, a, b) => {
    if (s === 'top') return a < 0.06 || a > 0.94 || b < 0.06 || b > 0.94 ? shade(c, 0.9) : c;
    const row = Math.floor(b * courses);
    const joint = (b * courses) % 1 < 0.16 || (a * across + (row % 2) * 0.5) % 1 < 0.08;
    return joint ? mix(c, MORTAR, 0.7) : shade(c, 0.96 + hash01(row, Math.floor(a * across * 2)) * 0.08);
  };
}

/** Boards along u (or v): dark joints on the top, grain on the sides. */
function boards(c: Rgb, n: number, alongV = false): Paint {
  return (s, a, b) => {
    if (s === 'top') return ((alongV ? a : b) * n) % 1 < 0.12 ? shade(c, 0.72) : c;
    return (b * 3 + (s === '+u' || s === '-u' ? a : 0) * 0.3) % 1 < 0.1 ? shade(c, 0.85) : c;
  };
}

/** A barrel or a tub: hoops on the sides, a lid (or a liquid) on top. */
function hooped(staves: Rgb, top: number): Paint {
  return (s, a, b) => {
    if (s === 'top') return a < 0.12 || a > 0.88 || b < 0.12 || b > 0.88 ? shade(staves, 0.8) : top;
    if (Math.abs(b - 0.2) < 0.07 || Math.abs(b - 0.78) < 0.07) return IRON_DARK;
    return (a * 5) % 1 < 0.12 ? shade(staves, 0.8) : staves;
  };
}

/** A crate: a darker frame round each side, boards on top. */
function crated(c: Rgb): Paint {
  return (s, a, b) => {
    const edge = a < 0.12 || a > 0.88 || b < 0.14 || b > 0.86;
    if (s === 'top') return edge ? shade(c, 0.78) : (b * 3) % 1 < 0.1 ? shade(c, 0.8) : c;
    return edge ? shade(c, 0.75) : Math.abs(a - b) < 0.08 ? shade(c, 0.85) : c;
  };
}

/** A basin: a rim round a filling (water, coal, magma), its sides in `side`. */
function basin(rim: Rgb, fill: number, side: Paint = flat(rim), lip = 0.16): Paint {
  return (s, a, b) => {
    if (s !== 'top') return side(s, a, b);
    return a < lip || a > 1 - lip || b < lip || b > 1 - lip ? rim : fill;
  };
}

// ---------- the kit: props the workshops share ----------

/** The workshop's floor: flagstones, or boards, over the whole footprint, in the material's grey. */
function floor(w: number, h: number, planks = false): BoxPart {
  return box(
    B(0.02, 0.02, 0, w - 0.04, h - 0.04, FLOOR),
    (s, a, b) => {
      if (s !== 'top') return STONE_DARK;
      const U = a * (w - 0.04);
      const V = b * (h - 0.04);
      if (planks) return (U * 3) % 1 < 0.08 ? MORTAR : shade(STONE, 0.94 + hash01(Math.floor(U * 3), Math.floor(V * 1.5 + (Math.floor(U * 3) % 2) * 0.5)) * 0.08);
      const row = Math.floor(V * 2);
      const seam = (V * 2) % 1 < 0.07 || (U * 2 + (row % 2) * 0.5) % 1 < 0.07;
      return seam ? MORTAR : shade(STONE, 0.9 + hash01(row, Math.floor(U * 2 + (row % 2) * 0.5)) * 0.1);
    },
    true,
  );
}

function crate(u: number, v: number, s = 0.4, h = 0.36, c: Rgb = WOOD, z = FLOOR): BoxPart {
  return box(B(u, v, z, s, s, h), crated(c));
}

function barrel(u: number, v: number, s = 0.34, h = 0.46, top: number = WOOD_DARK, z = FLOOR): BoxPart {
  return box(B(u, v, z, s, s, h), hooped(WOOD, top));
}

/** A table or bench: four legs and a top. */
function table(u: number, v: number, du: number, dv: number, h: number, c: Rgb = WOOD, slab = 0.07): BoxPart[] {
  const leg = 0.07;
  const out: BoxPart[] = [];
  for (const [lu, lv] of [
    [u + 0.03, v + 0.03],
    [u + du - leg - 0.03, v + 0.03],
    [u + 0.03, v + dv - leg - 0.03],
    [u + du - leg - 0.03, v + dv - leg - 0.03],
  ] as const) {
    out.push(box(B(lu, lv, FLOOR, leg, leg, h - slab), flat(shade(c, 0.8))));
  }
  out.push(box(B(u, v, FLOOR + h - slab, du, dv, slab), boards(c, 3)));
  return out;
}

/** A post from the floor. */
function post(u: number, v: number, h: number, c: Rgb = WOOD_DARK, s = 0.08): BoxPart {
  return box(B(u - s / 2, v - s / 2, FLOOR, s, s, h), flat(c));
}

/** A frame of two posts and a bar between them, along u (or v). */
function frame(u: number, v: number, len: number, h: number, alongV = false, c: Rgb = WOOD_DARK): BoxPart[] {
  const s = 0.08;
  const [u1, v1] = alongV ? [u, v + len] : [u + len, v];
  const bar = alongV ? B(u - s / 2, v - s / 2, FLOOR + h - s, s, len + s, s) : B(u - s / 2, v - s / 2, FLOOR + h - s, len + s, s, s);
  return [post(u, v, h - s, c), post(u1, v1, h - s, c), box(bar, flat(c))];
}

/** Logs lying along u, stacked: their cut ends on the ±u sides show rings. */
function logs(u: number, v: number, len: number, rows: number, d = 0.16): BoxPart[] {
  const end: Paint = (s, a, b) => {
    if (s === '+u' || s === '-u') {
      const r = Math.hypot(a - 0.5, b - 0.5);
      return r > 0.42 ? WOOD_DARK : r % 0.2 < 0.05 ? shade(WOOD_PALE, 0.85) : WOOD_PALE;
    }
    return (a * 7 + b) % 1 < 0.15 ? shade(WOOD_DARK, 0.85) : WOOD_DARK;
  };
  const out: BoxPart[] = [];
  for (let row = 0; row < rows; row += 1) {
    const n = rows - row + 1;
    for (let k = 0; k < n; k += 1) out.push(box(B(u, v + (row * d) / 2 + k * d, FLOOR + row * d * 0.9, len, d, d * 0.9), end));
  }
  return out;
}

/** A shelf against a back side: two uprights and boards, with things on them. */
function shelf(u: number, v: number, len: number, h: number, things: readonly Rgb[], alongV = false): Part[] {
  const out: Part[] = [];
  const d = 0.26;
  const size = alongV ? B(u, v, FLOOR, d, len, h) : B(u, v, FLOOR, len, d, h);
  const up = 0.06;
  const [du, dv] = alongV ? [d, up] : [up, d];
  out.push(box(B(size.u, size.v, FLOOR, du, dv, h), flat(WOOD_DARK)));
  out.push(box(alongV ? B(size.u, size.v + len - up, FLOOR, du, dv, h) : B(size.u + len - up, size.v, FLOOR, du, dv, h), flat(WOOD_DARK)));
  const levels = [0.3, 0.62, 0.94].filter((z) => z < h);
  levels.forEach((z, i) => {
    out.push(box(alongV ? B(size.u, size.v, FLOOR + z - 0.05, d, len, 0.05) : B(size.u, size.v, FLOOR + z - 0.05, len, d, 0.05), boards(WOOD, 2, !alongV)));
    const n = Math.max(1, Math.floor(len / 0.16));
    for (let k = 0; k < n; k += 1) {
      const c = things[(k + i * 2) % things.length] as Rgb;
      const at = 0.08 + (k * (len - 0.16)) / Math.max(1, n - 1 || 1);
      const s = 0.07 + hash01(k, i, things.length) * 0.03;
      const hh = 0.1 + hash01(i, k) * 0.1;
      if (hash01(k, i, 7) < 0.25) continue;
      out.push(box(alongV ? B(size.u + 0.08, size.v + at - s / 2, FLOOR + z, s, s, hh) : B(size.u + at - s / 2, size.v + 0.08, FLOOR + z, s, s, hh), capped(shade(c, 1.1), c)));
    }
  });
  return out;
}

/** Flames over a bed of coals: tall and flickering while working, low embers while still. */
function flames(u: number, v: number, z: number, work: number | null, size = 1): DotPart {
  const t = work ?? -1;
  return dots(
    u,
    v,
    z,
    0.3 * size,
    (put) => {
      if (t < 0) {
        for (let i = -2; i <= 2; i += 1) put(i, 0, glowing(i % 2 === 0 ? FIRE_RED : EMBER));
        put(0, -1, glowing(FIRE));
        put(-1, -1, glowing(EMBER));
        return;
      }
      const tall = (7 + (t === 1 ? 2 : t === 2 ? 1 : 0)) * size;
      const wide = Math.max(1, Math.round(3 * size));
      for (let i = -wide; i <= wide; i += 1) {
        const edge = Math.abs(i) / (wide + 1);
        const tongue = Math.max(1, Math.round(tall * (1 - edge) * (0.55 + 0.45 * hash01(i + 9, t, 3))));
        const sway = t === 2 ? 1 : t === 1 ? -1 : 0;
        for (let j = 0; j < tongue; j += 1) {
          const k = j / tongue;
          const c = k < 0.4 && edge < 0.5 ? FIRE_HOT : k < 0.75 ? FIRE : FIRE_RED;
          put(i + (j > tall / 2 ? sway : 0), -j, glowing(c));
        }
      }
    },
    false,
    true,
  );
}

/** A soft glow of light: a few pixels at falling coverage. */
function glow(u: number, v: number, z: number, radius: number, c: Rgb, strength: number, moving = false): DotPart {
  return dots(
    u,
    v,
    z,
    0,
    (put) => {
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const d = Math.hypot(dx * 0.75, dy) / radius;
          if (d < 1) put(dx, dy, glowing(c), strength * (1 - d) * (1 - d));
        }
      }
    },
    false,
    moving,
  );
}

/** Smoke puffs rising from a chimney's mouth while working: three frames of rising, thinning puffs. */
function smoke(u: number, v: number, z: number, work: number | null, c: Rgb = SMOKE): DotPart {
  return dots(
    u,
    v,
    z,
    0,
    (put) => {
      if (work === null) return;
      for (let k = 0; k < 3; k += 1) {
        const rise = k * 6 + work * 2;
        if (rise > 14) continue;
        const r = 1 + Math.floor(rise / 7);
        const x = (k % 2 === 0 ? 1 : -1) * Math.floor(rise / 3);
        for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) if (dx * dx + dy * dy <= r * r) put(x + dx, -rise - 2 + dy, c, 0.8 - rise * 0.04);
      }
    },
    false,
    true,
  );
}

/** A heap of lumps (coal, ore, rubble): a low mound of two-pixel lumps, `n` lumps' worth high, `spread` px wide. */
function heap(u: number, v: number, colours: readonly Rgb[], n = 14, spread = 10, seed = 1): DotPart {
  const half = Math.max(2, Math.round(spread / 2));
  const top = Math.min(6, 2 + Math.round(n / 5));
  return dots(
    u,
    v,
    FLOOR,
    top / 15,
    (put) => {
      for (let x = -half; x <= half; x += 1) {
        const tall = Math.round(top * Math.sqrt(Math.max(0, 1 - (x / (half + 0.5)) ** 2)) + (hash01(seed, x >> 1, 9) - 0.5) * 1.2);
        for (let y = 0; y <= tall; y += 1) {
          const c = colours[Math.floor(hash01(seed, (x + 64) >> 1, (y + 64) >> 1) * colours.length)] as Rgb;
          const light = y === tall ? 1.2 : x > half / 3 ? 0.8 : (x + y) % 2 === 0 ? 1 : 0.9;
          put(x, -y + 1, shade(c, light));
        }
      }
    },
    true,
  );
}

/** A sack: a round-shouldered bag, tied at the top. */
function sack(u: number, v: number, c: Rgb = LINEN, z = FLOOR): DotPart {
  return dots(
    u,
    v,
    z,
    0.4,
    (put) => {
      for (let j = 0; j < 8; j += 1) {
        const half = j === 0 ? 2 : j < 6 ? 3 : j === 6 ? 2 : 1;
        for (let i = -half; i <= half; i += 1) put(i, -j, shade(c, i < -1 ? 1.06 : i > 1 ? 0.78 : 0.92));
      }
      put(0, -8, ROPE);
      put(-1, -9, shade(c, 0.9));
      put(1, -9, shade(c, 0.9));
    },
    true,
  );
}

/** Something hanging from a bar: a ham, a hide, a bunch of herbs. */
function hanging(u: number, v: number, z: number, c: Rgb, len = 6, wide = 2): DotPart {
  return dots(
    u,
    v,
    z - 0.5,
    0.5,
    (put) => {
      put(0, -Math.round(0.5 * 15), ROPE);
      put(0, -Math.round(0.5 * 15) + 1, ROPE);
      for (let j = 0; j < len; j += 1) {
        const half = Math.round(wide * Math.sin(((j + 1) / (len + 1)) * Math.PI));
        for (let i = -half; i <= half; i += 1) put(i, -Math.round(0.5 * 15) + 2 + j, shade(c, i < 0 ? 1.05 : 0.82));
      }
    },
    true,
  );
}

/** An anvil on a stump. */
function anvil(u: number, v: number, hot: boolean, work: number | null): Part[] {
  const out: Part[] = [
    box(B(u - 0.12, v - 0.12, FLOOR, 0.24, 0.24, 0.22), (s, a) => (s === 'top' ? (Math.hypot(a - 0.5, 0.5) % 0.2 < 0.05 ? WOOD_DARK : WOOD_PALE) : (a * 6) % 1 < 0.15 ? WOOD_DARK : WOOD)),
    box(B(u - 0.08, v - 0.06, FLOOR + 0.22, 0.16, 0.12, 0.06), flat(IRON_DARK)),
    box(B(u - 0.2, v - 0.09, FLOOR + 0.28, 0.36, 0.18, 0.08), capped(shade(IRON, 1.25), IRON)),
    box(B(u + 0.16, v - 0.04, FLOOR + 0.31, 0.1, 0.08, 0.05), capped(shade(IRON, 1.2), IRON)),
  ];
  if (hot) {
    const t = work ?? -1;
    out.push(
      dots(
        u,
        v,
        FLOOR + 0.36,
        0.05,
        (put) => {
          if (t < 0) return;
          for (let i = -3; i <= 2; i += 1) put(i, 0, glowing(i > -2 ? FIRE : FIRE_RED));
          if (t === 1) for (const [x, y] of [[-3, -3], [2, -4], [4, -2], [-1, -5]] as const) put(x, y, glowing(FIRE_HOT));
          if (t === 2) for (const [x, y] of [[-4, -2], [3, -5], [1, -3]] as const) put(x, y, glowing(FIRE));
        },
        false,
        true,
      ),
    );
  }
  return out;
}

/** A brick furnace body with a glowing mouth on its +v side (and +u when `twoMouths`). */
function furnace(b: Box, work: number | null, twoMouths = false, mouthGlow: Rgb = FIRE): BoxPart {
  const t = work ?? -1;
  const brick = masonry(STONE, 5, 3);
  return box(
    b,
    (s, a, bb) => {
      const mouth = (s === '+v' || (twoMouths && s === '+u')) && a > 0.3 && a < 0.7 && bb > 0.5 && bb < 0.92;
      if (mouth) {
        if (t < 0) return glowing(mix(EMBER, COAL, Math.min(1, Math.abs(a - 0.5) * 3 + (bb < 0.65 ? 0.6 : 0))));
        const flick = hash01(Math.floor(a * 12), Math.floor(bb * 12), t);
        return glowing(bb > 0.8 ? mix(FIRE_HOT, mouthGlow, flick * 0.6) : mix(mouthGlow, FIRE_RED, flick));
      }
      if ((s === '+v' || (twoMouths && s === '+u')) && a > 0.24 && a < 0.76 && bb > 0.42 && bb <= 0.5) return shade(STONE, 0.7);
      return brick(s, a, bb);
    },
    true,
    true,
  );
}

/** A chimney stack, sooty at its mouth. */
function chimney(u: number, v: number, s: number, z: number, h: number): BoxPart[] {
  return [
    box(B(u, v, z, s, s, h), masonry(STONE, Math.round(h * 6), 2)),
    box(B(u - 0.03, v - 0.03, z + h, s + 0.06, s + 0.06, 0.06), (side, a, b) => (side === 'top' && a > 0.25 && a < 0.75 && b > 0.25 && b < 0.75 ? COAL : STONE_DARK)),
  ];
}

/** A vat sunk in a stone curb, holding a liquid. */
function vat(u: number, v: number, s: number, h: number, liquid: number, staves = false): BoxPart {
  return box(B(u, v, FLOOR, s, s, h), staves ? hooped(WOOD, liquid) : basin(STONE_DARK, liquid, masonry(STONE, 2, 2)));
}

/** A small wheel standing on edge (a grindstone, a gear, a cart wheel): pixels round a hub. */
function wheel(u: number, v: number, z: number, r: number, rim: Rgb, spokes: number, turn: number, hub: Rgb = IRON_DARK, teeth = false): DotPart {
  return dots(
    u,
    v,
    z,
    (r * 2) / 15,
    (put) => {
      for (let a = 0; a < 64; a += 1) {
        const an = (a / 64) * Math.PI * 2;
        const rr = teeth && a % 8 < 3 ? r + 1 : r;
        put(Math.round(Math.cos(an) * rr * 0.62), Math.round(Math.sin(an) * rr), shade(rim, an > Math.PI ? 1.1 : 0.85));
      }
      for (let k = 0; k < spokes; k += 1) {
        const an = ((k + turn / 3) / spokes) * Math.PI * 2;
        for (let d = 1; d < r; d += 1) put(Math.round(Math.cos(an) * d * 0.62), Math.round(Math.sin(an) * d), shade(rim, 0.8));
      }
      put(0, 0, hub);
      put(0, -1, hub);
    },
    true,
  );
}

/** Small things laid on a top: a row of coloured pixels pairs. */
function wares(u: number, v: number, z: number, colours: readonly Rgb[], seed: number, n = 5, spread = 8): DotPart {
  return dots(
    u,
    v,
    z,
    0.08,
    (put) => {
      for (let k = 0; k < n; k += 1) {
        const x = Math.round((hash01(seed, k, 11) - 0.5) * spread);
        const y = Math.round((hash01(seed, k, 12) - 0.5) * spread * 0.4);
        const c = colours[k % colours.length] as Rgb;
        put(x, y, shade(c, 1.15));
        put(x + 1, y, c);
        put(x, y - 1, shade(c, 1.3));
      }
    },
  );
}

// ---------- the workshops ----------

/** The smithies' shared layout: a hearth at the back corner, its chimney, bellows, the anvil, a trough, coal and tools. */
function smithy(magma: boolean, rune: boolean): Layout {
  return (work) => {
    const p: Part[] = [floor(3, 3)];
    // The hearth, L-shaped round its chimney in the back corner.
    const hearthTop: Paint = (s, a, b) => {
      if (s !== 'top') return masonry(STONE, 3, 3)(s, a, b);
      const inner = a > 0.18 && a < 0.82 && b > 0.18 && b < 0.82;
      if (!inner) return STONE_DARK;
      if (magma) return glowing(hash01(Math.floor(a * 9), Math.floor(b * 9), work ?? 7) < 0.3 ? MAGMA_DARK : MAGMA);
      return work === null ? (hash01(Math.floor(a * 9), Math.floor(b * 9)) < 0.3 ? glowing(EMBER) : COAL) : glowing(hash01(Math.floor(a * 9), Math.floor(b * 9), work) < 0.5 ? FIRE_RED : FIRE);
    };
    p.push(box(B(0.42, 0.06, FLOOR, 0.52, 0.88, 0.44), hearthTop, true, true));
    p.push(box(B(0.06, 0.42, FLOOR, 0.36, 0.52, 0.44), masonry(STONE, 3, 2)));
    p.push(...chimney(0.06, 0.06, 0.36, FLOOR, 1.85));
    if (!magma) {
      p.push(flames(0.68, 0.5, FLOOR + 0.44, work, 1.2));
      p.push(smoke(0.24, 0.24, FLOOR + 1.91, work));
    } else {
      p.push(glow(0.68, 0.5, FLOOR + 0.5, 6, MAGMA, work === null ? 0.25 : 0.4 + (work % 2) * 0.1, true));
      // The magma comes up a channel from the side.
      p.push(box(B(0.12, 1.05, FLOOR - 0.01, 0.2, 1.7, 0.02), (s, a) => (s === 'top' ? glowing(hash01(Math.floor(a * 20), work ?? 5) < 0.25 ? MAGMA_DARK : MAGMA) : MAGMA_DARK), false, true));
      p.push(box(B(0.06, 2.7, FLOOR, 0.32, 0.24, 0.3), masonry(STONE, 2, 2)));
    }
    // The bellows beside the hearth, pumping while working.
    const lift = work === null ? 0.2 : [0.14, 0.26, 0.2][work] as number;
    p.push(box(B(1.12, 0.26, FLOOR, 0.62, 0.44, 0.08), boards(WOOD, 2)));
    p.push(box(B(1.16, 0.3, FLOOR + 0.08, 0.54, 0.36, lift), (s, _a, b) => (s === 'top' ? WOOD : (b * 4) % 1 < 0.2 ? shade(LEATHER, 0.75) : LEATHER), true, true));
    p.push(box(B(1.0, 0.42, FLOOR + 0.1, 0.16, 0.1, 0.07), flat(IRON_DARK)));
    p.push(box(B(1.7, 0.44, FLOOR + 0.06, 0.2, 0.06, 0.06), flat(WOOD_DARK)));
    // The anvil at the work tile.
    p.push(...anvil(1.5, 1.5, true, work));
    // The quench trough.
    p.push(vat(2.18, 1.2, 0.6, 0.26, magma ? STONE_DARK : WATER));
    if (magma) p.push(heap(2.48, 1.5, [IRON, IRON_DARK], 6, 8, 5));
    // Coal or ore in a bin at the right corner; tools on a rack at the left.
    p.push(box(B(2.12, 0.12, FLOOR, 0.74, 0.74, 0.22), basin(STONE_DARK, magma ? IRON_DARK : COAL, masonry(STONE, 2, 3), 0.1)));
    p.push(heap(2.5, 0.5, magma ? [IRON_DARK, SOOT] : [COAL, SOOT, COAL], 12, 12, 3));
    p.push(...frame(0.2, 2.5, 0.62, 0.95));
    for (const [k, c] of [[0, IRON_DARK], [1, IRON], [2, IRON_DARK]] as const) p.push(hanging(0.32 + k * 0.2, 2.5, FLOOR + 0.86, c, 5, k === 1 ? 2 : 1));
    // Bar stock at the front corner, and a finished piece by the door.
    p.push(box(B(2.2, 2.2, FLOOR, 0.5, 0.16, 0.06), capped(shade(IRON, 1.2), IRON)));
    p.push(box(B(2.24, 2.4, FLOOR, 0.5, 0.16, 0.06), capped(shade(IRON, 1.2), IRON)));
    p.push(box(B(2.22, 2.3, FLOOR + 0.06, 0.5, 0.16, 0.06), capped(shade(IRON, 1.2), IRON)));
    if (rune) {
      // The rune slab and its glowing marks; a gem on a stand.
      const t = work ?? -1;
      p.push(
        box(B(2.2, 2.0, FLOOR, 0.5, 0.12, 0.6), (s, a, b) => {
          if (s === '+v' || s === '-v') {
            const mark = (Math.abs(a - 0.5) < 0.06 && b > 0.2 && b < 0.8) || (Math.abs(b - 0.35 - (a - 0.5) * 0.6) < 0.05 && a > 0.25 && a < 0.75) || (Math.abs(b - 0.65 + (a - 0.5) * 0.6) < 0.05 && a > 0.25 && a < 0.75);
            if (mark) return glowing(t < 0 ? mix(RUNE, STONE_DARK, 0.55) : mix(RUNE, 0xffffff, t * 0.2));
          }
          return s === 'top' ? STONE : STONE_DARK;
        }, true, true),
      );
      p.push(box(B(1.38, 2.38, FLOOR, 0.2, 0.2, 0.42), masonry(STONE, 3, 1)));
      p.push(dots(1.48, 2.48, FLOOR + 0.42, 0.1, (put) => {
        for (const [x, y, c] of [[0, -1, GEM_VIOLET], [-1, -1, shade(GEM_VIOLET, 1.2)], [1, -1, shade(GEM_VIOLET, 0.8)], [0, -2, 0xffffff], [0, 0, shade(GEM_VIOLET, 0.7)]] as const) put(x, y, c);
        if (t >= 0) for (const [x, y] of [[-3, -4], [3, -3], [0, -6]] as const) put(x + (t - 1), y - t, glowing(RUNE), 0.8);
      }, true, true));
    }
    return p;
  };
}

/** Smelters: a tall stack at the back corner, ore at the right, moulds and slag in front. */
function smelter(magma: boolean): Layout {
  return (work) => {
    const p: Part[] = [floor(3, 3)];
    p.push(furnace(B(0.08, 0.08, FLOOR, 0.86, 0.86, 0.95), work, true, magma ? MAGMA : FIRE));
    p.push(box(B(0.18, 0.18, FLOOR + 0.95, 0.66, 0.66, 0.55), masonry(STONE, 3, 2)));
    p.push(...chimney(0.3, 0.3, 0.42, FLOOR + 1.5, 0.6));
    if (!magma) p.push(smoke(0.51, 0.51, FLOOR + 2.16, work, SOOT));
    else p.push(glow(0.5, 0.5, FLOOR + 2.16, 4, MAGMA, work === null ? 0.15 : 0.3, true));
    p.push(glow(0.5, 1.05, FLOOR + 0.25, 7, magma ? MAGMA : FIRE, work === null ? 0.15 : 0.3, true));
    // A spout and the molten trickle into a mould on the work side.
    p.push(box(B(0.44, 0.94, FLOOR + 0.3, 0.12, 0.3, 0.06), flat(IRON_DARK)));
    p.push(box(B(0.3, 1.24, FLOOR, 0.42, 0.42, 0.14), basin(IRON_DARK, work === null ? IRON : glowing(FIRE), flat(IRON_DARK)), true, true));
    if (work !== null) p.push(dots(0.5, 1.26, FLOOR + 0.3, 0.1, (put) => { for (let j = 0; j < 4; j += 1) put(0, j + (work % 2), glowing(j % 2 === work % 2 ? FIRE_HOT : FIRE)); }, false, true));
    // Ore and fuel heaps in stone bins.
    p.push(box(B(2.1, 0.1, FLOOR, 0.8, 0.8, 0.18), basin(STONE_DARK, EARTH, masonry(STONE, 2, 3), 0.1)));
    p.push(heap(2.5, 0.5, [0x9a5a3a, 0x7a6a5a, 0x5a4a3a], 14, 12, 8));
    p.push(box(B(0.1, 2.1, FLOOR, 0.8, 0.8, 0.18), basin(STONE_DARK, COAL, masonry(STONE, 2, 3), 0.1)));
    p.push(heap(0.5, 2.5, magma ? [SOOT, IRON_DARK] : [COAL, SOOT], 12, 12, 9));
    // Bars cooling, slag in a pile.
    for (let k = 0; k < 3; k += 1) p.push(box(B(1.3 + k * 0.14, 1.36, FLOOR, 0.1, 0.26, 0.06), capped(shade(IRON, 1.25), IRON)));
    p.push(heap(2.5, 2.5, [SOOT, 0x5a5048, COAL], 10, 10, 12));
    p.push(barrel(2.25, 1.3, 0.34, 0.42, WATER));
    return p;
  };
}

/** The wood furnace: an earth-covered charcoal mound, logs to burn, sacks of charcoal. */
function woodFurnace(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3)];
  const mound: Paint = (s, a, b) => (s === 'top' ? (hash01(Math.floor(a * 8), Math.floor(b * 8)) < 0.3 ? shade(EARTH, 0.85) : EARTH) : (hash01(Math.floor(a * 8), Math.floor(b * 6)) < 0.3 ? shade(EARTH, 0.8) : shade(EARTH, 0.95)));
  p.push(box(B(0.06, 0.06, FLOOR, 1.3, 1.3, 0.3), mound));
  p.push(box(B(0.18, 0.18, FLOOR + 0.3, 1.06, 1.06, 0.26), mound));
  p.push(box(B(0.36, 0.36, FLOOR + 0.56, 0.7, 0.7, 0.2), mound));
  p.push(box(B(0.56, 0.56, FLOOR + 0.76, 0.3, 0.3, 0.1), basin(EARTH, work === null ? glowing(EMBER) : glowing(FIRE), flat(EARTH), 0.2), true, true));
  p.push(smoke(0.71, 0.71, FLOOR + 0.9, work));
  // The draught hole glowing at the foot of the mound.
  p.push(box(B(0.6, 1.33, FLOOR, 0.3, 0.04, 0.12), (s) => (s === '+v' ? glowing(work === null ? EMBER : FIRE) : EARTH), false, true));
  p.push(...logs(2.1, 0.12, 0.8, 2));
  p.push(...logs(0.12, 2.1, 0.8, 1));
  p.push(sack(2.45, 2.2, SOOT));
  p.push(sack(2.25, 2.55, SOOT));
  p.push(heap(1.5, 2.45, [COAL, SOOT], 8, 8, 21));
  p.push(...frame(2.2, 1.1, 0.6, 0.5, true));
  return p;
}

/** Kilns: a stepped dome over a firing arch, clay and pots on shelves. */
function kiln(magma: boolean): Layout {
  return (work) => {
    const p: Part[] = [floor(3, 3)];
    p.push(furnace(B(0.06, 0.06, FLOOR, 1.3, 1.3, 0.5), work, true, magma ? MAGMA : FIRE));
    p.push(box(B(0.2, 0.2, FLOOR + 0.5, 1.02, 1.02, 0.28), masonry(STONE, 2, 3)));
    p.push(box(B(0.38, 0.38, FLOOR + 0.78, 0.66, 0.66, 0.24), masonry(STONE, 2, 2)));
    p.push(box(B(0.56, 0.56, FLOOR + 1.02, 0.3, 0.3, 0.12), (s, a, b) => (s === 'top' && a > 0.25 && a < 0.75 && b > 0.25 && b < 0.75 ? glowing(work === null ? EMBER : FIRE) : STONE_DARK), true, true));
    if (!magma) p.push(smoke(0.71, 0.71, FLOOR + 1.14, work));
    else p.push(box(B(0.3, 1.4, FLOOR - 0.01, 0.2, 1.4, 0.02), (s, a) => (s === 'top' ? glowing(hash01(Math.floor(a * 16), work ?? 5) < 0.25 ? MAGMA_DARK : MAGMA) : MAGMA_DARK), false, true));
    p.push(glow(0.7, 1.4, FLOOR + 0.2, 6, magma ? MAGMA : FIRE, work === null ? 0.12 : 0.3, true));
    // Pots drying on a shelf, clay in a tub, fired ware by the door.
    p.push(...shelf(2.1, 0.06, 0.84, 0.98, [CLAY, shade(CLAY, 0.85), 0xd8a070]));
    p.push(vat(0.1, 2.2, 0.6, 0.3, CLAY, true));
    p.push(box(B(2.2, 2.2, FLOOR, 0.22, 0.22, 0.24), capped(shade(CLAY, 0.7), CLAY)));
    p.push(box(B(2.5, 2.3, FLOOR, 0.2, 0.2, 0.18), capped(shade(CLAY, 0.7), shade(CLAY, 1.1))));
    p.push(box(B(2.3, 2.55, FLOOR, 0.24, 0.24, 0.3), capped(shade(0xd8a070, 0.7), 0xd8a070)));
    if (!magma) p.push(...logs(2.1, 1.12, 0.7, 1));
    return p;
  };
}

/** The kitchen: a hearth with a pot, a counter of produce, a chopping block, barrels. */
function kitchen(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(furnace(B(0.08, 0.08, FLOOR, 0.86, 0.86, 0.46), work, true));
  p.push(...chimney(0.08, 0.08, 0.3, FLOOR + 0.46, 1.4));
  p.push(box(B(0.42, 0.42, FLOOR + 0.46, 0.4, 0.4, 0.22), hooped(IRON_DARK, work === null ? 0x8a6a3a : 0xb08a4a), true, true));
  p.push(smoke(0.62, 0.62, FLOOR + 0.7, work, 0xe8e8e8));
  p.push(...table(1.1, 0.1, 1.8, 0.6, 0.48));
  p.push(wares(1.6, 0.4, FLOOR + 0.48, [MEAT, LEAF, 0xe0a040, 0xd05030], 31, 6, 14));
  p.push(wares(2.4, 0.4, FLOOR + 0.48, [0xe8d088, LEAF, 0xc0a060], 32, 5, 12));
  p.push(hanging(1.4, 0.2, FLOOR + 1.2, LEAF, 4, 1));
  p.push(hanging(2.6, 0.2, FLOOR + 1.2, 0xe8d8a0, 5, 1));
  p.push(...frame(1.2, 0.18, 1.6, 1.2));
  // The chopping block at the work tile.
  p.push(box(B(1.34, 1.34, FLOOR, 0.32, 0.32, 0.28), (s, a, b) => (s === 'top' ? (Math.hypot(a - 0.5, b - 0.5) % 0.18 < 0.04 ? WOOD_DARK : WOOD_PALE) : WOOD)));
  p.push(box(B(1.42, 1.48, FLOOR + 0.28, 0.16, 0.05, 0.02), flat(IRON)));
  p.push(barrel(0.15, 2.2));
  p.push(barrel(0.55, 2.5, 0.3, 0.4));
  p.push(sack(2.4, 2.3, LINEN));
  p.push(sack(2.65, 2.6, 0xd8c8a0));
  p.push(box(B(2.2, 1.25, FLOOR, 0.6, 0.5, 0.22), basin(STONE_DARK, WATER, masonry(STONE, 2, 2))));
  return p;
}

/** The smokehouse: a shed of racks with meat hanging over a smouldering pit. */
function smokehouse(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3)];
  // Three racks across the back.
  for (const v of [0.3, 1.5, 2.7]) p.push(...frame(0.15, v, 0.7, 1.25, false));
  p.push(...frame(0.15, 0.3, 2.4, 1.25, true));
  p.push(...frame(0.85, 0.3, 2.4, 1.25, true));
  for (let k = 0; k < 5; k += 1) p.push(hanging(0.32 + (k % 2) * 0.36, 0.5 + k * 0.48, FLOOR + 1.2, k % 3 === 0 ? FAT : MEAT, 7 + (k % 2), 3));
  // The pit and its smoke.
  p.push(box(B(1.2, 0.2, FLOOR, 0.6, 0.6, 0.16), basin(STONE_DARK, work === null ? glowing(EMBER) : glowing(FIRE_RED), masonry(STONE, 1, 2))));
  p.push(flames(1.5, 0.5, FLOOR + 0.16, work === null ? null : work, 0.5));
  p.push(smoke(1.5, 0.5, FLOOR + 0.5, work));
  p.push(smoke(0.5, 1.5, FLOOR + 1.3, work === null ? null : (work + 1) % 3));
  p.push(...logs(2.1, 0.15, 0.8, 1, 0.13));
  // Salt and cured goods at the front.
  p.push(barrel(2.2, 2.2, 0.32, 0.4, LINEN));
  p.push(crate(1.3, 2.4, 0.4, 0.3));
  p.push(hanging(2.5, 1.3, FLOOR + 0.9, MEAT, 4, 2));
  p.push(...frame(2.3, 1.15, 0.5, 0.9, true));
  return p;
}

/** The still: a copper pot over a fire, its coil to a cooling tub, and barrels. */
function still(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(furnace(B(0.1, 0.1, FLOOR, 0.8, 0.8, 0.34), work, true));
  const pot: Paint = (s, a, b) => (s === 'top' ? shade(COPPER, 1.15) : shade(COPPER, 1.15 - Math.abs(a - 0.45) * 0.6 - b * 0.1));
  p.push(box(B(0.18, 0.18, FLOOR + 0.34, 0.64, 0.64, 0.4), pot));
  p.push(box(B(0.3, 0.3, FLOOR + 0.74, 0.4, 0.4, 0.14), pot));
  p.push(box(B(0.44, 0.44, FLOOR + 0.88, 0.12, 0.12, 0.3), pot));
  // The arm over to the coil tub.
  p.push(box(B(0.5, 0.46, FLOOR + 1.12, 1.1, 0.08, 0.06), flat(COPPER)));
  p.push(box(B(1.25, 0.2, FLOOR, 0.6, 0.6, 0.5), hooped(WOOD, WATER)));
  p.push(box(B(1.52, 0.46, FLOOR + 0.5, 0.08, 0.08, 0.68), flat(COPPER)));
  // The drip into a jug.
  p.push(box(B(1.85, 0.4, FLOOR + 0.18, 0.18, 0.05, 0.05), flat(COPPER)));
  p.push(box(B(2.0, 0.34, FLOOR, 0.18, 0.18, 0.18), capped(shade(CLAY, 0.7), CLAY)));
  p.push(dots(2.06, 0.43, FLOOR + 0.2, 0.05, (put) => { if (work !== null) put(0, work - 1, 0xf0d070); }, false, true));
  p.push(smoke(0.5, 0.5, FLOOR + 1.2, work, 0xeeeeee));
  // Barrels in the corners, a ladle rack.
  p.push(barrel(2.15, 0.9, 0.36, 0.5));
  p.push(barrel(2.5, 2.15, 0.34, 0.46, 0x9a3a3a));
  p.push(barrel(2.15, 2.55, 0.3, 0.4));
  p.push(barrel(0.12, 2.2, 0.36, 0.5));
  p.push(barrel(0.55, 2.55, 0.3, 0.4, 0xe0b040));
  return p;
}

/** The alchemist: a bench with an alembic, a bubbling cauldron, shelves of bottles. */
function alchemist(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(...shelf(0.06, 0.06, 1.8, 1.25, [GEM_GREEN, GEM_VIOLET, GEM_RED, GLASS, GEM_BLUE]));
  p.push(...shelf(0.06, 0.4, 1.5, 0.98, [GLASS, CLOTH_GOLD, GEM_GREEN], true));
  // The cauldron on a ring of stones, bubbling.
  p.push(box(B(2.1, 0.15, FLOOR, 0.7, 0.7, 0.12), masonry(STONE, 1, 3)));
  p.push(flames(2.45, 0.85, FLOOR + 0.05, work, 0.5));
  const brew = work === null ? 0x4ab070 : [0x4ab070, 0x5ac080, 0x6ad090][work] as number;
  p.push(box(B(2.2, 0.25, FLOOR + 0.12, 0.5, 0.5, 0.3), basin(IRON_DARK, glowing(brew), flat(IRON_DARK), 0.14), true, true));
  p.push(dots(2.45, 0.5, FLOOR + 0.42, 0.2, (put) => {
    if (work === null) return;
    for (let k = 0; k < 3; k += 1) {
      const y = -((work + k) % 3) * 3 - 2;
      put((k - 1) * 3, y, mix(brew, 0xffffff, 0.5), 0.9);
      put((k - 1) * 3 + 1, y, mix(brew, 0xffffff, 0.3), 0.7);
    }
  }, false, true));
  // The bench with the alembic at the work tile.
  p.push(...table(1.2, 1.25, 0.6, 0.5, 0.4));
  p.push(box(B(1.3, 1.36, FLOOR + 0.4, 0.18, 0.18, 0.2), capped(shade(GLASS, 1.1), GLASS)));
  p.push(box(B(1.36, 1.42, FLOOR + 0.6, 0.06, 0.06, 0.12), flat(GLASS)));
  p.push(box(B(1.4, 1.43, FLOOR + 0.66, 0.3, 0.04, 0.04), flat(GLASS)));
  p.push(box(B(1.62, 1.38, FLOOR + 0.4, 0.12, 0.12, 0.12), capped(GEM_GREEN, shade(GEM_GREEN, 0.8))));
  // Herbs drying, a basket of roots, jars by the door.
  p.push(...frame(2.3, 1.2, 1.4, 1.1, true));
  for (let k = 0; k < 4; k += 1) p.push(hanging(2.3, 1.38 + k * 0.32, FLOOR + 1.06, k % 2 === 0 ? LEAF : 0x9a7ab0, 4, 1));
  p.push(crate(0.3, 2.3, 0.4, 0.3));
  p.push(wares(0.5, 2.5, FLOOR + 0.3, [EARTH, 0xb08a5a], 41, 5, 6));
  p.push(box(B(1.3, 2.5, FLOOR, 0.16, 0.16, 0.22), capped(shade(CLAY, 0.7), CLAY)));
  p.push(box(B(1.55, 2.55, FLOOR, 0.14, 0.14, 0.18), capped(shade(GLASS, 0.7), GLASS)));
  return p;
}

/** The butcher: a hook frame with a carcass, a block at the work tile, tubs and a barrel. */
function butcher(): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(...frame(0.3, 0.25, 1.6, 1.4, false));
  p.push(dots(0.8, 0.25, FLOOR + 0.7, 0.8, (put) => {
    // A side of meat on a hook.
    for (let j = 0; j < 12; j += 1) {
      const half = Math.round(3 * Math.sin(((j + 2) / 15) * Math.PI));
      for (let i = -half; i <= half; i += 1) put(i, j - 9, i === -half ? FAT : j % 4 === 1 && i > -half ? shade(MEAT, 1.15) : shade(MEAT, i > 0 ? 0.85 : 1));
    }
    put(0, -10, IRON);
    put(0, -11, IRON);
  }, true));
  p.push(hanging(1.45, 0.25, FLOOR + 1.35, MEAT, 6, 2));
  p.push(hanging(1.75, 0.25, FLOOR + 1.35, FAT, 4, 1));
  // The block and a cleaver.
  p.push(box(B(1.25, 1.3, FLOOR, 0.5, 0.4, 0.36), (s, a, b) => (s === 'top' ? (hash01(Math.floor(a * 6), Math.floor(b * 6)) < 0.2 ? shade(MEAT, 0.8) : WOOD_PALE) : (a * 5) % 1 < 0.12 ? WOOD_DARK : WOOD)));
  p.push(box(B(1.55, 1.38, FLOOR + 0.36, 0.14, 0.18, 0.03), flat(IRON)));
  p.push(box(B(1.38, 1.4, FLOOR + 0.36, 0.14, 0.12, 0.05), capped(shade(MEAT, 1.1), MEAT)));
  // Tubs for the parts, a salt barrel, bones.
  p.push(vat(2.2, 0.2, 0.55, 0.32, shade(MEAT, 0.7), true));
  p.push(vat(0.15, 2.2, 0.55, 0.32, FAT, true));
  p.push(barrel(2.3, 2.3, 0.34, 0.44, LINEN));
  p.push(heap(2.4, 1.5, [BONE, shade(BONE, 0.85)], 7, 8, 51));
  return p;
}

/** The carpenter: a sawhorse with a log, a bench, planks and logs stacked. */
function carpenter(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3, true)];
  p.push(...logs(0.1, 0.1, 1.7, 3));
  // Planks stacked on bearers.
  for (let k = 0; k < 4; k += 1) p.push(box(B(2.15, 0.1 + k * 0.02, FLOOR + k * 0.06, 0.7, 0.74, 0.06), boards(WOOD_PALE, 3, true)));
  // The bench at the work tile, a plane on it.
  p.push(...table(1.2, 1.2, 0.6, 0.6, 0.44, WOOD));
  p.push(box(B(1.3, 1.4, FLOOR + 0.44, 0.2, 0.08, 0.06), capped(WOOD_PALE, WOOD_DARK)));
  p.push(wares(1.65, 1.5, FLOOR + 0.44, [WOOD_PALE, 0xf0d8a8], 61, 4, 6));
  // The sawhorse with a log on it, and the saw going.
  p.push(...frame(0.3, 2.15, 0.5, 0.36, true));
  p.push(...frame(0.75, 2.15, 0.5, 0.36, true));
  p.push(box(B(0.15, 2.32, FLOOR + 0.36, 0.8, 0.16, 0.16), (s, a, b) => ((s === '+u' || s === '-u') && Math.hypot(a - 0.5, b - 0.5) < 0.4 ? WOOD_PALE : WOOD_DARK)));
  const at = work === null ? 0 : [-0.06, 0.06, 0][work] as number;
  p.push(box(B(0.5 + at, 2.3, FLOOR + 0.52, 0.04, 0.2, 0.18), flat(IRON), true, true));
  p.push(box(B(0.5 + at, 2.5, FLOOR + 0.64, 0.04, 0.1, 0.06), flat(WOOD_DARK), true, true));
  p.push(heap(0.6, 2.75, [WOOD_PALE, 0xf0d8a8], 8, 8, 63));
  // Finished things by the door.
  p.push(crate(2.2, 2.25, 0.4, 0.36, WOOD_PALE));
  p.push(barrel(2.25, 1.3, 0.32, 0.42));
  return p;
}

/** The bowyer: a rack of staves, a bench with a bow being strung, bundles of arrows. */
function bowyer(): Part[] {
  const p: Part[] = [floor(3, 3, true)];
  p.push(...frame(0.2, 0.2, 1.6, 0.4, false));
  for (let k = 0; k < 7; k += 1) p.push(box(B(0.3 + k * 0.22, 0.12, FLOOR, 0.05, 0.05, 1.2 + (k % 3) * 0.08), flat(k % 2 === 0 ? WOOD_PALE : WOOD)));
  p.push(...table(1.15, 1.25, 0.7, 0.5, 0.42));
  p.push(dots(1.5, 1.5, FLOOR + 0.42, 0.05, (put) => {
    for (let k = -6; k <= 6; k += 1) {
      put(k, -Math.round(2.4 - (k * k) / 15), WOOD_DARK);
      put(k, 1, LINEN);
    }
  }));
  // A quiver barrel of arrows, shafts in a bundle, a target post by the door.
  p.push(barrel(2.25, 0.25, 0.4, 0.42));
  p.push(dots(2.45, 0.45, FLOOR + 0.42, 0.3, (put) => {
    for (let k = -3; k <= 3; k += 1) {
      for (let j = 0; j < 5; j += 1) put(k, -j, j === 4 ? (k % 2 === 0 ? 0xf0f0f0 : CLOTH_RED) : WOOD_PALE);
    }
  }, true));
  p.push(box(B(0.15, 2.3, FLOOR, 0.8, 0.3, 0.08), boards(WOOD_PALE, 2)));
  p.push(box(B(0.2, 2.36, FLOOR + 0.08, 0.7, 0.2, 0.06), boards(WOOD, 2)));
  p.push(heap(2.4, 2.4, [WOOD_PALE, 0xf0f0f0, WOOD], 8, 10, 71));
  p.push(post(2.5, 1.5, 0.7));
  p.push(dots(2.5, 1.5, FLOOR + 0.78, 0.4, (put) => {
    for (let dy = -4; dy <= 4; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
      const d = Math.hypot(dx * 1.3, dy);
      if (d <= 4) put(dx, dy - 4, d < 1.5 ? CLOTH_RED : d < 2.8 ? LINEN : CLOTH_RED);
    }
  }, true));
  return p;
}

/** The clothier: a cutting table of cloth, a dress form, shelves of folded bolts. */
function clothier(): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(...shelf(0.06, 0.06, 1.8, 1.0, [CLOTH_RED, CLOTH_BLUE, CLOTH_GREEN, LINEN, CLOTH_GOLD]));
  // The dress form.
  p.push(post(2.5, 0.5, 0.55, WOOD_DARK, 0.06));
  p.push(dots(2.5, 0.5, FLOOR + 0.55, 0.6, (put) => {
    for (let j = 0; j < 9; j += 1) {
      const half = j < 2 ? 1 : j < 5 ? 3 - (j === 2 ? 1 : 0) : 2 + (j > 6 ? 1 : 0);
      for (let i = -half; i <= half; i += 1) put(i, -j, shade(CLOTH_BLUE, i < 0 ? 1.1 : 0.85));
    }
    put(0, -9, WOOD_DARK);
  }, true));
  // The table with a cloth laid out and shears.
  p.push(...table(1.1, 1.15, 0.8, 0.7, 0.42));
  p.push(box(B(1.16, 1.2, FLOOR + 0.42, 0.6, 0.6, 0.01), flat(CLOTH_RED), false));
  p.push(wares(1.7, 1.7, FLOOR + 0.43, [IRON, IRON_DARK], 81, 2, 3));
  // Bolts leaning, a basket of thread, a chest.
  for (let k = 0; k < 3; k += 1) p.push(box(B(0.2 + k * 0.2, 2.2, FLOOR, 0.14, 0.14, 0.6 - k * 0.08), capped(shade([CLOTH_GREEN, LINEN, CLOTH_GOLD][k] as Rgb, 1.1), [CLOTH_GREEN, LINEN, CLOTH_GOLD][k] as Rgb)));
  p.push(vat(2.3, 2.3, 0.4, 0.2, CLOTH_GOLD, true));
  p.push(wares(2.5, 2.5, FLOOR + 0.2, [CLOTH_RED, CLOTH_BLUE, LINEN], 83, 4, 5));
  p.push(crate(2.15, 1.2, 0.5, 0.36, WOOD));
  return p;
}

/** The craftsdwarf: a carving block, a bench of finished crafts, raw stone and bone. */
function craftdwarf(): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(...shelf(0.06, 0.06, 1.8, 1.0, [CLOTH_GOLD, BONE, CLAY, GEM_BLUE, WOOD_PALE]));
  // The carving block with a half-made figure.
  p.push(box(B(1.3, 1.3, FLOOR, 0.4, 0.4, 0.3), masonry(STONE, 2, 2)));
  p.push(box(B(1.42, 1.42, FLOOR + 0.3, 0.16, 0.16, 0.18), capped(STONE, STONE_DARK)));
  p.push(box(B(1.46, 1.46, FLOOR + 0.48, 0.08, 0.08, 0.08), flat(STONE)));
  p.push(wares(1.75, 1.75, FLOOR, [IRON, WOOD_DARK], 91, 2, 3));
  // A bench of mugs and totems, rubble, a box of bones.
  p.push(...table(2.1, 0.1, 0.8, 0.8, 0.42));
  p.push(box(B(2.25, 0.25, FLOOR + 0.42, 0.12, 0.12, 0.14), capped(shade(STONE, 0.9), STONE)));
  p.push(box(B(2.55, 0.3, FLOOR + 0.42, 0.1, 0.1, 0.24), capped(WOOD_PALE, WOOD)));
  p.push(box(B(2.35, 0.6, FLOOR + 0.42, 0.12, 0.12, 0.1), capped(BONE, shade(BONE, 0.85))));
  p.push(heap(0.5, 2.5, [STONE, STONE_DARK, MORTAR], 12, 12, 93));
  p.push(crate(2.2, 2.2, 0.44, 0.3, WOOD));
  p.push(wares(2.42, 2.42, FLOOR + 0.3, [BONE, shade(BONE, 0.85)], 95, 5, 6));
  p.push(...logs(0.15, 1.15, 0.6, 1, 0.14));
  return p;
}

/** The farmer's workshop: sheaves, a quern at the work tile with its handle going round, sacks. */
function farmers(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3)];
  // Sheaves leaning at the back.
  for (let k = 0; k < 4; k += 1) {
    p.push(dots(0.35 + k * 0.4, 0.3, FLOOR, 0.9, (put) => {
      for (let j = 0; j < 13; j += 1) {
        const half = j < 3 ? 2 : j < 6 ? 1 : j < 9 ? 2 : 3;
        for (let i = -half; i <= half; i += 1) put(i, -j, j === 5 ? ROPE : shade(STRAW, i < 0 ? 1.05 : 0.85));
      }
    }, true));
  }
  // The quern: a millstone on a base, its handle turning.
  p.push(box(B(1.2, 1.2, FLOOR, 0.6, 0.6, 0.22), masonry(STONE, 1, 3)));
  p.push(box(B(1.25, 1.25, FLOOR + 0.22, 0.5, 0.5, 0.12), (s, a, b) => (s === 'top' && Math.hypot(a - 0.5, b - 0.5) < 0.12 ? MORTAR : s === 'top' ? STONE : STONE_DARK)));
  const an = ((work ?? 0) / 3) * Math.PI * 2;
  p.push(box(B(1.5 + Math.cos(an) * 0.17 - 0.03, 1.5 + Math.sin(an) * 0.17 - 0.03, FLOOR + 0.34, 0.06, 0.06, 0.22), flat(WOOD), true, true));
  p.push(heap(1.85, 1.6, [0xf0e8d8, 0xe0d4b8], 5, 4, 101));
  // Sacks of flour and seed, a barrel, a tub.
  p.push(sack(2.35, 0.4, LINEN));
  p.push(sack(2.65, 0.7, 0xd8c8a0));
  p.push(sack(2.35, 0.85, LINEN));
  p.push(barrel(0.2, 2.25));
  p.push(vat(2.2, 2.2, 0.5, 0.26, WATER, true));
  p.push(box(B(0.15, 1.3, FLOOR, 0.5, 0.4, 0.05), flat(STRAW), false));
  p.push(heap(0.4, 1.5, [STRAW, shade(STRAW, 0.85)], 8, 10, 103));
  return p;
}

/** The jeweler: a bench with a gem vise, a cutting wheel, trays of stones. */
function jeweler(): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(...table(0.15, 0.15, 1.7, 0.6, 0.46));
  p.push(box(B(0.3, 0.3, FLOOR + 0.46, 0.5, 0.3, 0.03), flat(CLOTH_BLUE), false));
  p.push(wares(0.55, 0.45, FLOOR + 0.49, [GEM_BLUE, GEM_RED, GEM_GREEN, GEM_VIOLET], 111, 8, 10));
  p.push(box(B(1.3, 0.35, FLOOR + 0.46, 0.2, 0.2, 0.18), capped(shade(BRASS, 1.1), BRASS)));
  // The cutting wheel at the work tile.
  p.push(box(B(1.25, 1.3, FLOOR, 0.5, 0.4, 0.3), boards(WOOD, 2)));
  p.push(wheel(1.5, 1.5, FLOOR + 0.46, 4, MORTAR, 4, 0));
  p.push(wares(1.38, 1.38, FLOOR + 0.3, [GEM_RED], 113, 1, 1));
  // Strongbox and rough stones.
  p.push(box(B(2.15, 0.2, FLOOR, 0.6, 0.45, 0.4), (s, a, b) => (s !== 'top' && (Math.abs(a - 0.5) < 0.06 || Math.abs(b - 0.3) < 0.08) ? IRON_DARK : crated(WOOD_DARK)(s, a, b))));
  p.push(heap(0.5, 2.5, [0x8a8a8a, GEM_GREEN, 0x7a7a7a], 10, 10, 115));
  p.push(crate(2.2, 2.2, 0.4, 0.3));
  p.push(wares(2.4, 2.4, FLOOR + 0.3, [GEM_VIOLET, GEM_BLUE], 117, 3, 5));
  return p;
}

/** The kennel: wooden pens with a dog house, a water trough, chains and straw. */
function kennel(): Part[] {
  const p: Part[] = [floor(3, 3, true)];
  // The dog house in the back corner.
  p.push(box(B(0.12, 0.12, FLOOR, 0.8, 0.8, 0.45), (s, a, b) => (s === '+v' && a > 0.35 && a < 0.65 && b > 0.35 ? COAL : boards(WOOD, 4, true)(s, a, b))));
  p.push(box(B(0.06, 0.06, FLOOR + 0.45, 0.92, 0.92, 0.1), (s, a, b) => (s === 'top' ? ((a + b) * 6) % 1 < 0.15 ? shade(CLOTH_RED, 0.7) : shade(CLOTH_RED, 0.85) : shade(CLOTH_RED, 0.75))));
  // Fences round two pens.
  const rail = (u: number, v: number, du: number, dv: number): Part[] => [box(B(u, v, FLOOR + 0.18, du, dv, 0.05), flat(WOOD)), box(B(u, v, FLOOR + 0.38, du, dv, 0.05), flat(WOOD))];
  for (const [u, v] of [[1.05, 0.08], [1.95, 0.08], [2.9, 0.08], [2.9, 0.98]] as const) p.push(post(u, v, 0.48));
  p.push(...rail(1.05, 0.06, 1.85, 0.04), ...rail(2.88, 0.08, 0.04, 0.9));
  for (const [u, v] of [[0.08, 1.05], [0.08, 1.95], [0.08, 2.9], [0.98, 2.9]] as const) p.push(post(u, v, 0.48));
  p.push(...rail(0.06, 1.05, 0.04, 1.85), ...rail(0.08, 2.88, 0.9, 0.04));
  p.push(box(B(1.3, 0.25, FLOOR, 1.4, 0.5, 0.03), flat(STRAW), false));
  p.push(heap(2.0, 0.5, [STRAW, shade(STRAW, 0.85)], 10, 14, 121));
  p.push(box(B(0.3, 1.3, FLOOR, 0.5, 1.3, 0.03), flat(STRAW), false));
  // The chain post at the work tile; a bowl and a bone.
  p.push(post(1.5, 1.5, 0.5, IRON_DARK, 0.1));
  p.push(dots(1.5, 1.5, FLOOR + 0.3, 0.05, (put) => { for (let k = 0; k < 6; k += 1) put(1 + k, Math.round(k * 0.7 + (k % 2)), k % 2 === 0 ? IRON : IRON_DARK); }));
  p.push(box(B(2.2, 1.3, FLOOR, 0.6, 0.3, 0.14), basin(WOOD_DARK, WATER, flat(WOOD))));
  p.push(heap(2.3, 2.3, [BONE], 3, 6, 123));
  p.push(crate(1.3, 2.3, 0.4, 0.3));
  return p;
}

/** The leatherworks: a hide stretched on a frame, a bench with tools, rolled leather. */
function leatherworks(): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(...frame(0.2, 0.25, 1.4, 1.2, false));
  p.push(box(B(0.15, 0.22, FLOOR + 0.05, 0.08, 0.06, 1.1), flat(WOOD_DARK)));
  p.push(box(B(0.35, 0.24, FLOOR + 0.25, 1.1, 0.03, 0.8), (s, a, b) => {
    const edge = Math.abs(a - 0.5) * 1.5 + Math.abs(b - 0.5) * 1.2;
    if (edge > 0.92) return -1;
    return s === 'top' ? HIDE : hash01(Math.floor(a * 9), Math.floor(b * 9)) < 0.15 ? shade(HIDE, 0.88) : HIDE;
  }));
  // The bench with a knife and an awl.
  p.push(...table(1.15, 1.2, 0.7, 0.6, 0.42));
  p.push(box(B(1.25, 1.3, FLOOR + 0.42, 0.45, 0.35, 0.02), flat(LEATHER), false));
  p.push(wares(1.65, 1.65, FLOOR + 0.44, [IRON, WOOD_DARK], 131, 2, 4));
  // Rolls of leather, a tub, a pile of scraps.
  for (let k = 0; k < 3; k += 1) p.push(box(B(2.15, 0.2 + k * 0.22, FLOOR, 0.7, 0.18, 0.18), (s, a, b) => ((s === '+u' || s === '-u') && Math.hypot(a - 0.5, b - 0.5) % 0.25 < 0.08 ? shade(LEATHER, 0.7) : LEATHER)));
  p.push(vat(0.2, 2.2, 0.5, 0.3, 0x8a6a3a, true));
  p.push(heap(2.4, 2.4, [LEATHER, HIDE], 8, 10, 133));
  p.push(barrel(2.2, 1.3, 0.32, 0.42));
  return p;
}

/** The loom: a great frame with warp threads, the shuttle crossing while working, baskets of yarn. */
function loom(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3, true)];
  p.push(...frame(0.3, 0.45, 2.0, 1.25, false));
  p.push(box(B(0.3, 0.38, FLOOR + 0.2, 2.0, 0.1, 0.08), flat(WOOD)));
  p.push(box(B(0.42, 0.45, FLOOR + 0.3, 1.76, 0.01, 0.82), (_s, a, b) => ((a * 26) % 1 < 0.5 ? (b > 0.55 ? (Math.floor(b * 16) % 2 === 0 ? CLOTH_BLUE : shade(CLOTH_BLUE, 0.8)) : LINEN) : b > 0.55 ? shade(CLOTH_BLUE, 0.9) : -1)));
  const along = work === null ? 0.3 : [0.4, 1.0, 1.6][work] as number;
  p.push(box(B(0.3 + along, 0.5, FLOOR + 0.72, 0.24, 0.06, 0.05), capped(WOOD_PALE, WOOD), true, true));
  p.push(box(B(0.3, 0.6, FLOOR + 0.35, 2.0, 0.08, 0.06), flat(WOOD_DARK)));
  // The weaver's bench at the work tile.
  p.push(...table(1.15, 1.3, 0.7, 0.3, 0.32));
  // Yarn baskets, spools, a finished bolt.
  p.push(vat(2.3, 1.3, 0.45, 0.24, LINEN, true));
  p.push(wares(2.52, 1.52, FLOOR + 0.24, [LINEN, CLOTH_BLUE, CLOTH_RED], 141, 5, 6));
  p.push(vat(0.25, 2.25, 0.45, 0.24, CLOTH_BLUE, true));
  p.push(box(B(2.2, 2.3, FLOOR, 0.6, 0.2, 0.2), (s, a, b) => ((s === '+u' || s === '-u') && Math.hypot(a - 0.5, b - 0.5) % 0.25 < 0.08 ? shade(CLOTH_BLUE, 0.7) : CLOTH_BLUE)));
  for (let k = 0; k < 3; k += 1) p.push(box(B(1.25 + k * 0.18, 2.4, FLOOR, 0.1, 0.1, 0.22), capped(WOOD_PALE, k === 1 ? CLOTH_RED : LINEN)));
  return p;
}

/** The mason: stacked blocks, a banker with a block being dressed, rubble. */
function mason(): Part[] {
  const p: Part[] = [floor(3, 3)];
  const block = masonry(STONE, 1, 1);
  for (const [u, v, z] of [[0.1, 0.1, 0], [0.55, 0.1, 0], [1.0, 0.1, 0], [0.1, 0.55, 0], [0.55, 0.55, 0], [0.3, 0.2, 0.36], [0.78, 0.2, 0.36], [0.3, 0.6, 0.36]] as const) {
    p.push(box(B(u, v, FLOOR + z, 0.42, 0.42, 0.36), block));
  }
  // The banker at the work tile, a block on it, mallet and chisel.
  p.push(box(B(1.25, 1.25, FLOOR, 0.5, 0.5, 0.32), masonry(STONE_DARK, 2, 2)));
  p.push(box(B(1.32, 1.32, FLOOR + 0.32, 0.36, 0.36, 0.22), (s, a, b) => (s === 'top' ? (((a + b) * 8) % 1 < 0.2 ? STONE_DARK : STONE) : b > 0.6 ? STONE : shade(STONE, 0.94))));
  p.push(box(B(1.72, 1.4, FLOOR + 0.32, 0.12, 0.1, 0.08), capped(WOOD_PALE, WOOD)));
  p.push(box(B(1.45, 1.72, FLOOR + 0.32, 0.03, 0.2, 0.03), flat(IRON)));
  // Raw stone at the right, rubble at the front, a set square leaning.
  p.push(heap(2.5, 0.5, [STONE, STONE_DARK, MORTAR], 16, 14, 151));
  p.push(box(B(2.2, 0.15, FLOOR, 0.5, 0.4, 0.3), (_s, a, b) => (hash01(Math.floor(a * 4), Math.floor(b * 4), 3) < 0.4 ? STONE_DARK : STONE)));
  p.push(heap(2.4, 2.4, [MORTAR, STONE_DARK], 10, 10, 153));
  p.push(heap(0.5, 2.5, [STONE, MORTAR], 6, 8, 155));
  p.push(box(B(0.2, 2.2, FLOOR, 0.04, 0.5, 0.5), (_s, a, b) => (a < 0.2 || b > 0.8 ? WOOD : -1)));
  return p;
}

/** The mechanic: a bench of parts, a great gear turning on a stand, chains and a box of springs. */
function mechanic(work: number | null): Part[] {
  const p: Part[] = [floor(3, 3)];
  // The test stand with its gear, turning while working.
  p.push(box(B(0.15, 0.2, FLOOR, 0.7, 0.6, 0.12), masonry(STONE, 1, 3)));
  p.push(post(0.3, 0.5, 1.15, WOOD_DARK));
  p.push(post(0.7, 0.5, 1.15, WOOD_DARK));
  p.push({ ...wheel(0.5, 0.52, FLOOR + 0.68, 8, BRASS, 6, work ?? 0, IRON_DARK, true), moving: true });
  p.push({ ...wheel(1.1, 0.5, FLOOR + 0.3, 4, IRON, 4, -(work ?? 0), IRON_DARK, true), moving: true });
  // The bench with parts at the work tile.
  p.push(...table(1.2, 1.15, 0.6, 0.7, 0.44));
  p.push(wares(1.5, 1.5, FLOOR + 0.44, [BRASS, IRON, IRON_DARK, BRASS], 161, 8, 10));
  // Parts boxes, a coil of chain, levers leaning.
  p.push(crate(2.15, 0.2, 0.45, 0.34, WOOD));
  p.push(crate(2.4, 0.65, 0.36, 0.28, WOOD_DARK));
  p.push(heap(0.5, 2.5, [IRON, IRON_DARK], 12, 8, 163));
  p.push(barrel(2.25, 2.25, 0.34, 0.44, IRON_DARK));
  for (let k = 0; k < 3; k += 1) p.push(box(B(2.3 + k * 0.12, 1.2, FLOOR, 0.05, 0.05, 0.55), flat(k === 1 ? IRON : WOOD)));
  return p;
}

/** The tannery: soaking vats, a hide on a beam for scraping, hides drying on a frame. */
function tannery(): Part[] {
  const p: Part[] = [floor(3, 3)];
  p.push(vat(0.12, 0.12, 0.76, 0.36, 0x7a5a2a));
  p.push(vat(2.12, 0.12, 0.76, 0.36, 0x9a8a4a));
  p.push(vat(0.12, 2.12, 0.76, 0.36, 0x6a6a3a));
  // The scraping beam at the work tile.
  p.push(box(B(1.2, 1.4, FLOOR, 0.1, 0.1, 0.36), flat(WOOD_DARK)));
  p.push(box(B(1.2, 1.38, FLOOR + 0.36, 0.7, 0.16, 0.1), (s, a) => (a > 0.35 ? (s === 'top' ? HIDE : shade(HIDE, 0.9)) : WOOD)));
  // A drying frame with hides.
  p.push(...frame(1.2, 0.3, 0.6, 1.1, false));
  p.push(hanging(1.35, 0.3, FLOOR + 1.05, HIDE, 8, 3));
  p.push(hanging(1.68, 0.3, FLOOR + 1.05, shade(HIDE, 0.85), 7, 3));
  p.push(heap(2.5, 2.5, [0xd0c8b0, HIDE], 8, 10, 171));
  p.push(barrel(2.2, 1.3, 0.34, 0.44, 0xe8e0d0));
  p.push(barrel(1.3, 2.3, 0.3, 0.4));
  return p;
}

/** The trade depot: a planked yard of crates and barrels round a balance. */
function tradeDepot(): Part[] {
  const p: Part[] = [floor(3, 3, true)];
  p.push(crate(0.1, 0.1, 0.5, 0.44, WOOD));
  p.push(crate(0.6, 0.15, 0.4, 0.36, WOOD_PALE));
  p.push(crate(0.18, 0.16, 0.36, 0.3, WOOD_DARK, FLOOR + 0.44));
  p.push(barrel(1.2, 0.15, 0.36, 0.48));
  p.push(barrel(1.6, 0.2, 0.32, 0.44, 0x9a3a3a));
  p.push(crate(2.2, 0.1, 0.6, 0.4, WOOD));
  p.push(sack(2.5, 0.8, LINEN));
  p.push(sack(2.75, 1.1, 0xd8c8a0));
  p.push(barrel(0.15, 1.2, 0.34, 0.46));
  p.push(crate(0.12, 2.2, 0.5, 0.36, WOOD_PALE));
  p.push(sack(0.8, 2.6, LINEN));
  // The balance at the centre.
  p.push(box(B(1.42, 1.42, FLOOR, 0.16, 0.16, 0.1), flat(IRON_DARK)));
  p.push(box(B(1.47, 1.47, FLOOR + 0.1, 0.06, 0.06, 0.55), flat(BRASS)));
  p.push(box(B(1.25, 1.48, FLOOR + 0.62, 0.5, 0.04, 0.03), flat(BRASS)));
  p.push(dots(1.5, 1.5, FLOOR + 0.62, 0.3, (put) => {
    for (const s of [-1, 1]) {
      const x = s * 6;
      put(x, -1 + 1, BRASS, 0.8);
      put(x, 2, BRASS, 0.8);
      for (let i = -2; i <= 2; i += 1) put(x + i, 4, shade(BRASS, i < 0 ? 1.1 : 0.85));
    }
    put(-6, 3, CLOTH_GOLD);
  }));
  p.push(crate(2.3, 2.3, 0.44, 0.34, WOOD));
  return p;
}

/**
 * A cart wheel in the plane of the cart's side (u and z), drawn pixel by pixel through the object
 * basis's inverse, so it is a disc seen in the view and not an upright ellipse: its centre at
 * (u, v, z), radius `R` in things' units, `spokes` spokes round an iron hub, an iron tyre. The
 * tyre's far edge shows a pixel up and right of it, so the wheel has a thickness; the far wheel
 * (`near` false) is in shade.
 */
function discWheel(u: number, v: number, z: number, R: number, wood: Rgb, spokes: number, near: boolean, tyre: Rgb = IRON_DARK): DotPart {
  const light = near ? 0.8 : 0.62;
  return dots(
    u,
    v,
    z,
    R * 2,
    (put) => {
      const ext = Math.ceil(R * 20) + 2;
      // A screen pixel (dx, dy) from the centre back to the wheel's plane: u = dx / 16, z = (12u − dy) / 15.
      const at = (dx: number, dy: number): { d: number; th: number } => {
        const a = dx / 16;
        const c = (12 * a - dy) / 15;
        return { d: Math.hypot(a, c) / R, th: Math.atan2(c, a) };
      };
      for (let dy = -ext; dy <= ext; dy += 1) for (let dx = -ext; dx <= ext; dx += 1) if (at(dx - 1, dy + 1).d <= 1) put(dx, dy, shade(tyre, light * 0.7));
      for (let dy = -ext; dy <= ext; dy += 1) {
        for (let dx = -ext; dx <= ext; dx += 1) {
          const { d, th } = at(dx, dy);
          if (d > 1) continue;
          const up = Math.sin(th);
          if (d > 1 - Math.max(0.16, 1.2 / (R * 15))) {
            put(dx, dy, shade(tyre, light * (up > 0.3 ? 1.35 : up < -0.4 ? 0.8 : 1.05)));
            continue;
          }
          if (d < Math.max(0.2, 1.1 / (R * 15))) {
            put(dx, dy, shade(IRON_DARK, light * (up > 0 ? 1.3 : 1)));
            continue;
          }
          const step = (Math.PI * 2) / spokes;
          let k = (th + Math.PI * 2) % step;
          k = Math.min(k, step - k);
          const spoke = k * d * R < 0.045;
          const felloe = d > 0.74;
          put(dx, dy, shade(wood, light * (felloe ? 0.85 : spoke ? 1.05 : 0.38)));
        }
      }
    },
    true,
  );
}

/** A cart's bed: a floor of boards with low side boards round it. */
function cartBed(u: number, v: number, z: number, du: number, dv: number, h: number, c: Rgb): BoxPart[] {
  const t = 0.08;
  return [
    box(B(u, v, z, du, dv, 0.1), boards(c, 4)),
    box(B(u, v, z + 0.1, du, t, h), boards(c, 2)),
    box(B(u, v + dv - t, z + 0.1, du, t, h), boards(c, 2)),
    box(B(u, v + t, z + 0.1, t, dv - 2 * t, h), boards(c, 2)),
    box(B(u + du - t, v + t, z + 0.1, t, dv - 2 * t, h), boards(c, 2)),
  ];
}

/** The arrival wagon's tarp: green canvas, a rope across it every quarter, in its own colour. */
const TARP = 0x7a8a5a;

/**
 * The wagon (the owner's option D, 2026-12-17): an open cart on two big spoked wheels at its
 * middle, shafts forward (+u) to the ground and a prop under the back, its load of barrels,
 * crates and a sack, a tarp tied over the middle; a barrel and a crate set down beside it.
 */
function wagon(): Part[] {
  const p: Part[] = [];
  p.push(...cartBed(0.3, 0.74, 0.62, 2.1, 1.52, 0.22, WOOD));
  p.push(box(B(1.3, 0.6, 0.56, 0.1, 1.8, 0.08), flat(IRON_DARK)));
  p.push(barrel(0.46, 0.9, 0.36, 0.5, WOOD_DARK, 0.72));
  p.push(barrel(0.46, 1.4, 0.36, 0.5, 0x9a3a3a, 0.72));
  p.push(crate(1.0, 0.9, 0.5, 0.42, WOOD_PALE, 0.72));
  const rope = (a: number): boolean => (a * 4) % 1 < 0.08;
  p.push(box(B(1.0, 1.4, 0.72, 1.2, 0.74, 0.46), (s, a, b) => cloth(rope(a) ? ROPE : s === 'top' ? TARP : shade(TARP, b > 0.8 ? 0.8 : 1))));
  p.push(crate(1.7, 0.92, 0.44, 0.36, WOOD, 0.72));
  p.push(sack(2.2, 1.2, LINEN, 0.72));
  p.push(discWheel(1.35, 2.48, 0.62, 0.62, WOOD_DARK, 10, true));
  p.push(discWheel(1.35, 0.52, 0.62, 0.62, WOOD_DARK, 10, false));
  for (const v of [1.0, 2.0]) p.push(box(B(2.4, v, 0.5, 0.56, 0.06, 0.06), flat(WOOD_DARK)));
  p.push(box(B(2.9, 0.96, 0.34, 0.06, 1.12, 0.06), flat(WOOD_DARK)));
  p.push(box(B(0.34, 1.46, FLOOR, 0.08, 0.08, 0.56), flat(WOOD_DARK)));
  p.push(barrel(0.05, 0.05, 0.3, 0.4, WOOD_DARK, 0));
  p.push(crate(0.1, 2.5, 0.38, 0.3, WOOD_PALE, 0));
  return p;
}

/** The nitre bed: a frame of boards round heaped earth crusted white with nitre. */
function nitreBed(): Part[] {
  const p: Part[] = [];
  const bed = (s: Side, a: number, b: number): number => {
    if (s !== 'top') return (b * 2) % 1 < 0.15 ? shade(EARTH, 0.8) : EARTH;
    const n = hash01(Math.floor(a * 18), Math.floor(b * 18));
    return n < 0.45 ? NITRE : n < 0.6 ? shade(NITRE, 0.85) : n < 0.8 ? shade(EARTH, 1.1) : EARTH;
  };
  p.push(box(B(0.06, 0.06, 0, 1.88, 1.88, 0.16), boards(STONE, 3), true));
  p.push(box(B(0.16, 0.16, 0.16, 1.68, 1.68, 0.1), bed));
  p.push(box(B(0.5, 0.5, 0.26, 1.0, 1.0, 0.08), bed));
  for (const [u, v] of [[0.06, 0.06], [1.86, 0.06], [0.06, 1.86], [1.86, 1.86]] as const) p.push(box(B(u, v, 0, 0.08, 0.08, 0.36), flat(STONE_DARK)));
  p.push(box(B(1.6, 1.1, 0.16, 0.06, 0.6, 0.04), flat(WOOD_DARK)));
  p.push(box(B(1.62, 1.6, 0.2, 0.18, 0.18, 0.18), hooped(WOOD, WATER)));
  return p;
}

const ASH = 0xb4b0aa;
const CHAR = 0x34302e;
/** The dead on a pyre: goblin hide, wolf fur, rags. */
const DEAD: readonly Rgb[] = [0x98a468, 0x7c5a40, 0xa4ae74, 0x7a7470, 0x8a4a3c];

/** What is not of the pyre's own stone keeps its colours under the material's tint: wood, the dead, soot and smoke. */
function own(part: Part): Part {
  const keep = (c: number): number => (c < 0 || (c & EMIT) !== 0 ? c : cloth(c));
  return part.kind === 'box' ? { ...part, paint: (s, a, b) => keep(part.paint(s, a, b)) } : { ...part, draw: (put) => part.draw((x, y, c, alpha) => put(x, y, keep(c), alpha)) };
}

/** The ring of stones, and the ground inside it blackened by the fires before. */
function pyreRing(hot = false): Part[] {
  const p: Part[] = [];
  for (let u = 0; u < 3; u += 1) for (let v = 0; v < 3; v += 1) {
    const [cu, cv] = [u + 0.5, v + 0.5];
    p.push(own(dots(cu, cv, 0, 0, (put) => {
      for (let dy = -7; dy <= 7; dy += 1) for (let dx = -15; dx <= 15; dx += 1) {
        if (Math.abs(dx) / 16 + Math.abs(dy) / 8 > 1) continue;
        const [du, dv] = [(dx / 16 + dy / 8) / 2, (dy / 8 - dx / 16) / 2];
        const r = Math.hypot(cu + du - 1.5, cv + dv - 1.5);
        const n = hash01((u * 32 + dx + 40) >> 1, (v * 32 + dy + 40) >> 1, 17);
        if (r < 1.25 && n < 1.5 - r * 0.9) put(dx, dy, hot && r < 1.1 && n < 0.3 ? glowing(EMBER) : n < 0.25 ? shade(CHAR, 1.5) : CHAR, 0.85);
      }
    })));
  }
  const N = 15;
  for (let k = 0; k < N; k += 1) {
    const a = (k / N) * Math.PI * 2 + 0.2;
    const s = 0.24 + hash01(k, 3, 5) * 0.12;
    const c = shade(STONE, 0.72 + hash01(k, 7, 5) * 0.3);
    p.push(box(B(1.5 + Math.cos(a) * 1.3 - s / 2, 1.5 + Math.sin(a) * 1.3 - s / 2, 0, s, s, 0.12 + hash01(k, 9, 5) * 0.1), capped(shade(c, 1.12), c)));
  }
  return p;
}

/** The stack: logs laid crosswise, `c` their colour. */
function pyreStack(c: Rgb, layers: number, end: Rgb = WOOD_PALE): Part[] {
  const p: Part[] = [];
  const d = 0.2;
  for (let l = 0; l < layers; l += 1) for (let k = 0; k < 4; k += 1) {
    const at = 0.62 + l * 0.05 + k * (0.52 - l * 0.03);
    const len = 1.9 - l * 0.12;
    const from = 1.5 - len / 2;
    const paint: Paint = (s, a, b) => {
      if (l % 2 === 0 ? s === '+u' || s === '-u' : s === '+v' || s === '-v') return Math.hypot(a - 0.5, b - 0.5) > 0.4 ? shade(c, 0.8) : end;
      return (((l % 2 === 0 ? a : b) * 7 + k * 0.3) % 1) < 0.15 ? shade(c, 0.8) : shade(c, 0.94 + (k % 2) * 0.1);
    };
    p.push(box(l % 2 === 0 ? B(from, at, l * d * 0.9, len, d, d * 0.9) : B(at, from, l * d * 0.9, d, len, d * 0.9), paint));
  }
  return p.map(own);
}

/** A body on the stack, along u or v: a trunk, a head, legs that hang. */
function pyreBody(u: number, v: number, z: number, alongV: boolean, k: number): Part[] {
  const skin = DEAD[k % DEAD.length] as Rgb;
  const rag = DEAD[(k + 1) % DEAD.length] as Rgb;
  const b = (a0: number, len: number, w: number, h: number, c: Rgb): BoxPart =>
    box(alongV ? B(u - w / 2, v + a0, z, w, len, h) : B(u + a0, v - w / 2, z, len, w, h), capped(shade(c, 1.1), c));
  return [b(0, 0.18, 0.18, 0.15, skin), b(0.18, 0.34, 0.26, 0.17, rag), b(0.52, 0.3, 0.18, 0.1, shade(skin, 0.85))].map(own);
}

/** A pyre laid: the logs crosswise, the dead over them. */
function pyreLaid(): Part[] {
  const p = [...pyreRing(), ...pyreStack(WOOD_DARK, 3)];
  const z = 0.54;
  for (const [u, v, dz, along, k] of [[0.7, 0.85, 0, false, 0], [1.45, 0.9, 0, false, 1], [0.72, 1.3, 0, false, 2], [1.5, 1.35, 0, false, 3], [0.8, 1.8, 0, false, 4], [1.5, 1.85, 0, false, 0],
    [1.0, 0.8, 0.17, true, 2], [1.5, 0.95, 0.17, true, 4], [1.95, 0.85, 0.17, true, 1], [1.1, 1.45, 0.34, false, 3]] as const) p.push(...pyreBody(u, v, z + dz, along, k));
  return p;
}

/** Burnt out: a low bed of ash with charred logs' ends, bones, and an ember or two. */
function pyreBurnt(): Part[] {
  const p: Part[] = [];
  p.push(box(B(0.75, 0.75, 0, 1.5, 1.5, 0.07), (s, a, b) => {
    const n = hash01(Math.floor(a * 24), Math.floor(b * 24), 3);
    return s !== 'top' ? shade(ASH, 0.75) : n < 0.12 ? CHAR : n < 0.2 ? BONE : n < 0.24 ? glowing(EMBER) : shade(ASH, 0.85 + n * 0.25);
  }, false));
  for (const [u, v, du, dv, h] of [[0.6, 1.0, 0.7, 0.16, 0.14], [1.75, 0.7, 0.16, 0.75, 0.12], [1.3, 1.9, 0.85, 0.16, 0.15], [0.85, 1.7, 0.16, 0.5, 0.1]] as const) {
    p.push(box(B(u, v, 0.05, du, dv, h), (_s, a, b) => (hash01(Math.floor(a * 12), Math.floor(b * 6), 8) < 0.25 ? shade(ASH, 0.8) : CHAR)));
  }
  p.push(heap(1.5, 1.45, [ASH, shade(ASH, 0.85), shade(ASH, 1.1), CHAR], 12, 16, 4));
  p.push(wares(1.3, 1.25, 0.12, [BONE, shade(BONE, 0.9)], 51, 5, 10));
  p.push(wares(1.9, 1.7, 0.08, [BONE, shade(BONE, 0.85)], 52, 4, 10));
  return [...pyreRing(), ...p.map(own)];
}

/** A pillar of smoke, higher than a roof, with sparks in it. */
function pillar(u: number, v: number, z: number, work: number): DotPart {
  return dots(u, v, z, 0, (put) => {
    for (let k = 0; k < 7; k += 1) {
      const rise = k * 6 + work * 2;
      if (rise > 24) continue;
      const r = 3 + Math.floor(rise / 8);
      const x = Math.round(Math.sin(rise / 7) * 3) + Math.floor(rise / 9);
      for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
        if (dx * dx + dy * dy <= r * r && hash01(dx + 20, dy + rise, 6) < 0.85) put(x + dx, -rise + dy, shade(0x4e4a48, 0.9 + (dx < 0 ? 0.3 : 0)), 0.85 - rise * 0.02);
      }
    }
    for (let k = 0; k < 7; k += 1) put(Math.round((hash01(k, work, 2) - 0.5) * 20), -Math.round(hash01(k, work, 4) * 26), glowing(k % 2 === 0 ? FIRE : FIRE_HOT));
  }, false, true);
}

/** The pyre: an empty ring of stones; on fire (its working loop) the stack black in the flames, which stand higher than a dwarf. */
function pyre(work: number | null): Part[] {
  if (work === null) return pyreRing();
  const p = [...pyreRing(true), ...pyreStack(CHAR, 3, EMBER)];
  for (const [u, v, k] of [[0.8, 1.0, 0], [1.5, 1.3, 1], [0.9, 1.75, 2]] as const) p.push(...pyreBody(u, v, 0.5, false, k).map((b) => (b.kind === 'box' ? own(box(b.box, flat(CHAR))) : b)));
  const tongue = (n: number): number => (work + n) % 3;
  for (const [u, v, size, n] of [[0.95, 0.6, 1.5, 0], [0.6, 1.0, 1.4, 1], [1.5, 0.85, 3, 2], [0.85, 1.5, 3, 0], [2.2, 0.8, 1.5, 1], [0.8, 2.2, 1.5, 2], [1.5, 1.5, 4.2, 1], [2.15, 1.5, 2.3, 0],
    [1.5, 2.15, 2.4, 2], [2.35, 2.1, 1.4, 1], [2.05, 2.35, 1.3, 0]] as const) p.push(flames(u, v, 0.45, tongue(n), size));
  p.push(own(pillar(1.5, 1.5, 1.8, work)));
  p.push(glow(1.5, 1.6, 0.9, 16, FIRE, 0.28, true));
  return p;
}

const still0 = (parts: () => readonly Part[]): Layout => () => parts();

/** Every workshop with its footprint and layout. */
const WORKSHOPS: readonly WorkshopArt[] = [
  { id: 'alchemist', w: 3, h: 3, layout: alchemist },
  { id: 'bowyer', w: 3, h: 3, layout: still0(bowyer) },
  { id: 'butcher', w: 3, h: 3, layout: still0(butcher) },
  { id: 'carpenter', w: 3, h: 3, layout: carpenter },
  { id: 'clothier', w: 3, h: 3, layout: still0(clothier) },
  { id: 'craftdwarf', w: 3, h: 3, layout: still0(craftdwarf) },
  { id: 'farmers_workshop', w: 3, h: 3, layout: farmers },
  { id: 'forge', w: 3, h: 3, layout: smithy(false, false) },
  { id: 'jeweler', w: 3, h: 3, layout: still0(jeweler) },
  { id: 'kennel', w: 3, h: 3, layout: still0(kennel) },
  { id: 'kiln', w: 3, h: 3, layout: kiln(false) },
  { id: 'kitchen', w: 3, h: 3, layout: kitchen },
  { id: 'leatherworks', w: 3, h: 3, layout: still0(leatherworks) },
  { id: 'loom', w: 3, h: 3, layout: loom },
  { id: 'magma_forge', w: 3, h: 3, layout: smithy(true, false) },
  { id: 'magma_kiln', w: 3, h: 3, layout: kiln(true) },
  { id: 'magma_smelter', w: 3, h: 3, layout: smelter(true) },
  { id: 'mason', w: 3, h: 3, layout: still0(mason) },
  { id: 'mechanic', w: 3, h: 3, layout: mechanic },
  { id: 'nitre_bed', w: 2, h: 2, layout: still0(nitreBed) },
  { id: 'pyre', w: 3, h: 3, layout: pyre, looks: { laid: still0(pyreLaid), burnt: still0(pyreBurnt) } },
  { id: 'runeforge', w: 3, h: 3, layout: smithy(false, true) },
  { id: 'smelter', w: 3, h: 3, layout: smelter(false) },
  { id: 'smokehouse', w: 3, h: 3, layout: smokehouse },
  { id: 'still', w: 3, h: 3, layout: still },
  { id: 'tannery', w: 3, h: 3, layout: still0(tannery) },
  { id: 'trade_depot', w: 3, h: 3, layout: still0(tradeDepot) },
  { id: 'wagon', w: 3, h: 3, layout: still0(wagon) },
  { id: 'wood_furnace', w: 3, h: 3, layout: woodFurnace },
];

/** The ids of the workshops this module draws, with their footprints. */
export const WORKSHOP_FOOTPRINTS: Readonly<Record<string, { readonly w: number; readonly h: number }>> = Object.freeze(Object.fromEntries(WORKSHOPS.map((ws) => [ws.id, { w: ws.w, h: ws.h }])));

// ---------- drawing a piece ----------

const EPS = 1e-6;

/** A box seen from the drawn facing: as it is (0), or turned a half turn about the footprint (3). */
function viewBox(b: Box, back: boolean, w: number, h: number): Box {
  return back ? { ...b, u: w - b.u - b.du, v: h - b.v - b.dv } : b;
}

/** The part of a box inside the column [u0, u0 + 1) × [v0, v0 + 1), or null. */
function clipBox(b: Box, u0: number, v0: number, pad = 0): Box | null {
  const lo = Math.max(b.u, u0 - pad);
  const hi = Math.min(b.u + b.du, u0 + 1 + pad);
  const lv = Math.max(b.v, v0 - pad);
  const hv = Math.min(b.v + b.dv, v0 + 1 + pad);
  if (hi - lo <= EPS || hv - lv <= EPS) return null;
  return { u: lo, v: lv, z: b.z, du: hi - lo, dv: hv - lv, dz: b.dz };
}

/**
 * Paint a clipped box: its face pixels mapped back to the whole box's sides and places, lit by the
 * view's face; a pixel painted with `EMIT` is drawn as it is and marked in `glows`.
 */
function paintClipped(r: Fill, glows: GlowMask, origin: Point, basis: SpriteBasis, whole: Box, cut: Box, back: boolean, paint: Paint, faces: Readonly<Record<Face, boolean>>): void {
  drawBox(
    r,
    origin,
    basis,
    cut,
    (face, al, be, px, py) => {
      let a: number;
      let b: number;
      if (face === 'top') {
        a = (cut.u - whole.u + al * cut.du) / whole.du;
        b = (cut.v - whole.v + be * cut.dv) / whole.dv;
      } else if (face === 'u') {
        a = (cut.v - whole.v + al * cut.dv) / whole.dv;
        b = be;
      } else {
        a = (cut.u - whole.u + al * cut.du) / whole.du;
        b = be;
      }
      let side: Side;
      if (face === 'top') {
        side = 'top';
        if (back) {
          a = 1 - a;
          b = 1 - b;
        }
      } else {
        side = face === 'u' ? (back ? '-u' : '+u') : back ? '-v' : '+v';
        if (back) a = 1 - a;
      }
      const c = paint(side, Math.min(1, Math.max(0, a)), Math.min(1, Math.max(0, b)));
      if (c < 0) return -1;
      const isCloth = (c & CLOTH) !== 0;
      if (isCloth || (c & EMIT) === 0) {
        // Cloth keeps its own colour in the accent layer; it is lit by its face as any plain colour.
        const plain = isCloth ? c & 0xffffff : c;
        if (isCloth) glows.mark(px, py, true, 1, ACCENT_KIND);
        if (r.twin !== null) {
          r.twinColor = litSwapped(face, plain);
          if (face !== 'top') r.sided = true;
        }
        return lit(face, plain);
      }
      glows.mark(px, py, true, 1);
      return c & 0xffffff;
    },
    1,
    faces,
  );
}

const ALL: Readonly<Record<Face, boolean>> = Object.freeze({ top: true, u: true, v: true });

/** A pixel of {@link GlowMask} kept in the accent layer (cloth) and not the glow layer. */
const ACCENT_KIND = 2;

/**
 * Which pixels of a part's raster glow (1) or keep their own colour (2, cloth): set by such a
 * pixel, cleared by a plain one drawn over it at half coverage or more.
 */
class GlowMask {
  private readonly on: Uint8Array;

  constructor(readonly width: number, readonly height: number) {
    this.on = new Uint8Array(width * height);
  }

  /** Clear the rectangle (x0, y0) … (x1, y1), inclusive. */
  clearRect(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y += 1) this.on.fill(0, y * this.width + x0, y * this.width + x1 + 1);
  }

  mark(x: number, y: number, glowing: boolean, alpha: number, kind = 1): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    if (glowing) this.on[y * this.width + x] = kind;
    else if (alpha >= 0.5) this.on[y * this.width + x] = 0;
  }

  /** 0 plain, 1 glowing, {@link ACCENT_KIND} cloth. */
  at(x: number, y: number): number {
    return this.on[y * this.width + x] as number;
  }
}

/** What a piece draws of one part, ready to sort. */
interface Item {
  readonly part: Part;
  /** The part as seen from the facing (a box), or its point (a cluster). */
  readonly whole: Box;
  /** The part within the piece's column. */
  readonly cut: Box;
  readonly index: number;
}

/** Whether `a` must be drawn before `b`: it lies wholly below, or behind along u or v. */
function before(a: Box, b: Box): boolean {
  if (a.z + a.dz <= b.z + EPS) return true;
  if (b.z + b.dz <= a.z + EPS) return false;
  if (a.u + a.du <= b.u + EPS) return true;
  if (b.u + b.du <= a.u + EPS) return false;
  if (a.v + a.dv <= b.v + EPS) return true;
  return false;
}

/** The items in painter's order: a topological order of `before`, ties by the layout's order. */
function painterOrder(items: readonly Item[]): Item[] {
  const n = items.length;
  const after: number[][] = items.map(() => []);
  const blockers = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const a = (items[i] as Item).cut;
      const b = (items[j] as Item).cut;
      if (before(a, b)) {
        (after[i] as number[]).push(j);
        blockers[j] = (blockers[j] as number) + 1;
      } else if (before(b, a)) {
        (after[j] as number[]).push(i);
        blockers[i] = (blockers[i] as number) + 1;
      }
    }
  }
  const out: Item[] = [];
  const done = new Array<boolean>(n).fill(false);
  while (out.length < n) {
    let next = -1;
    for (let i = 0; i < n; i += 1) {
      if (!done[i] && blockers[i] === 0) {
        next = i;
        break;
      }
    }
    // A cycle (parts that cross): break it at the first part left.
    if (next < 0) next = done.indexOf(false);
    done[next] = true;
    out.push(items[next] as Item);
    for (const j of after[next] as number[]) blockers[j] = (blockers[j] as number) - 1;
  }
  return out;
}

/** The column of the drawn facing a cluster stands in. */
function dotColumn(d: DotPart, back: boolean, w: number, h: number): { u: number; v: number } {
  const u = back ? w - d.u : d.u;
  const v = back ? h - d.v : d.v;
  return { u: Math.min(w - 1, Math.max(0, Math.floor(back ? u - EPS : u))), v: Math.min(h - 1, Math.max(0, Math.floor(back ? v - EPS : v))) };
}

/**
 * A part's raster that keeps the bounds of the pixels written to it since it was last cleared, so a
 * piece clears and reads only those (`composite`).
 */
class Fill extends Raster {
  x0 = 0;
  y0 = 0;
  x1 = -1;
  y1 = -1;
  /**
   * The raster of the same pixels as the frame's mirror shows them (its side lights swapped), written
   * with this one: the colour of the next pixel `twinColor` (-1 for the same colour), its coverage the same.
   */
  twin: Fill | null = null;
  twinColor = -1;
  /** Whether a side face's light was read for a pixel written here since the twin was set. */
  sided = false;

  constructor(width: number, height: number) {
    super(width, height);
    this.x0 = width;
    this.y0 = height;
  }

  override set(x: number, y: number, c: Rgb, alpha = 1): void {
    super.set(x, y, c, alpha);
    if (this.twin !== null) {
      this.twin.set(x, y, this.twinColor < 0 ? c : this.twinColor, alpha);
      this.twinColor = -1;
    }
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    if (x < this.x0) this.x0 = x;
    if (x > this.x1) this.x1 = x;
    if (y < this.y0) this.y0 = y;
    if (y > this.y1) this.y1 = y;
  }

  /** Clear the pixels written since the last clear (the twin's too), and the same rectangle of `glows`. */
  clearWritten(glows: GlowMask): void {
    this.twin?.clearWritten(glows);
    if (this.x1 >= 0) {
      const W = this.width;
      for (let y = this.y0; y <= this.y1; y += 1) this.data.fill(0, (y * W + this.x0) * 4, (y * W + this.x1 + 1) * 4);
      glows.clearRect(this.x0, this.y0, this.x1, this.y1);
    }
    this.x0 = this.width;
    this.y0 = this.height;
    this.x1 = -1;
    this.y1 = -1;
  }
}

/**
 * Lay a part's pixels (`fill`, on a raster with a pixel of margin) onto the piece, with its dark
 * outline first when `shape` is given: every empty pixel beside a filled one that `shape`, the whole
 * thing's silhouette, leaves empty, so a cut gets no outline. Only the filled pixels' bounds are
 * visited. A pixel `glows` marks is painted in the frame's glow layer.
 */
function composite(r: Raster, ctx: SpriteDrawContext, fill: Fill, glows: GlowMask, shape: Raster | null, mirror: MirrorOps | null): void {
  const W = fill.width;
  const m = mirror === null ? null : (fill.twin as Fill).data;
  const H = fill.height;
  const d = fill.data;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = fill.y0; y <= fill.y1; y += 1) {
    const row = y * W;
    for (let x = fill.x0; x <= fill.x1; x += 1) {
      if ((d[(row + x) * 4 + 3] as number) === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return;
  if (shape !== null) {
    const s = shape.data;
    const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && (d[(y * W + x) * 4 + 3] as number) > 128;
    for (let y = Math.max(0, y0 - 1); y <= Math.min(H - 1, y1 + 1); y += 1) {
      for (let x = Math.max(0, x0 - 1); x <= Math.min(W - 1, x1 + 1); x += 1) {
        const at = (y * W + x) * 4 + 3;
        if ((d[at] as number) !== 0 || (s[at] as number) !== 0) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
          r.set(x - 1, y - 1, OUTLINE_COLOR);
          mirror?.ops.push(x - 1, y - 1, OUTLINE_COLOR, 1, 0);
        }
      }
    }
  }
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const at = (y * W + x) * 4;
      const a = d[at + 3] as number;
      if (a === 0) continue;
      const kind = glows.at(x, y);
      if (kind !== 0) setPaint(ctx, kind === ACCENT_KIND ? 'accent' : 'glow');
      r.set(x - 1, y - 1, ((d[at] as number) << 16) | ((d[at + 1] as number) << 8) | (d[at + 2] as number), a / 255);
      if (kind !== 0) setPaint(ctx, 'tinted');
      if (m !== null) (mirror as MirrorOps).ops.push(x - 1, y - 1, ((m[at] as number) << 16) | ((m[at + 1] as number) << 8) | (m[at + 2] as number), a / 255, kind);
    }
  }
}

/** A piece's scratch rasters, kept clear between pieces: made once for each size. */
interface Scratch {
  readonly fill: Fill;
  /** The fill's twin while a piece is drawn with its mirror. */
  readonly twin: Fill;
  readonly glows: GlowMask;
  readonly silhouette: Raster;
}
const scratches = new Map<string, Scratch>();

function scratchOf(W: number, H: number): Scratch {
  const key = `${W}x${H}`;
  let s = scratches.get(key);
  if (s === undefined) {
    s = { fill: new Fill(W, H), twin: new Fill(W, H), glows: new GlowMask(W, H), silhouette: new Raster(W, H) };
    scratches.set(key, s);
  }
  return s;
}

/** Draw the piece at view offset (pu, pv) of a workshop in the drawn facing, at a frame of its working loop or still. */
function drawPiece(r: Raster, ctx: SpriteDrawContext, ws: WorkshopArt, pu: number, pv: number, work: number | null, mirror: MirrorOps | null = null): void {
  const back = ctx.facing === 3;
  const basis = ctx.object;
  // The footprint's corner on a raster with a pixel of margin all round the frame.
  const origin = project({ x: ctx.origin.x + 1, y: ctx.origin.y + 1 }, basis, -pu, -pv, 0);
  const items: Item[] = [];
  const layout = ws.looks?.[ctx.anim.split('/')[1] ?? ''] ?? ws.layout;
  layout(work).forEach((part, index) => {
    if (part.kind === 'box') {
      const whole = viewBox(part.box, back, ws.w, ws.h);
      const cut = clipBox(whole, pu, pv);
      if (cut !== null) items.push({ part, whole, cut, index });
      return;
    }
    const col = dotColumn(part, back, ws.w, ws.h);
    if (col.u !== pu || col.v !== pv) return;
    const u = back ? ws.w - part.u : part.u;
    const v = back ? ws.h - part.v : part.v;
    const at: Box = { u: u - 0.01, v: v - 0.01, z: part.z, du: 0.02, dv: 0.02, dz: part.h };
    items.push({ part, whole: at, cut: at, index });
  });
  const W = r.width + 2;
  const H = r.height + 2;
  const { fill, twin, glows, silhouette } = scratchOf(W, H);
  fill.twin = mirror === null ? null : twin;
  fill.sided = false;
  for (const it of painterOrder(items)) {
    fill.clearWritten(glows);
    let shape: Raster = fill;
    const part = it.part;
    if (part.kind === 'box') {
      const whole = it.whole;
      const cut = it.cut;
      const faces = { top: true, u: cut.u + cut.du >= whole.u + whole.du - EPS, v: cut.v + cut.dv >= whole.v + whole.dv - EPS };
      paintClipped(fill, glows, origin, basis, whole, cut, back, part.paint, faces);
      const isCut = cut.u > whole.u + EPS || cut.v > whole.v + EPS || !faces.u || !faces.v;
      if (part.line && isCut) {
        // The whole thing's silhouette near the column, so the outline is drawn round it and not along the cut.
        silhouette.data.fill(0);
        drawBox(silhouette, origin, basis, clipBox(whole, pu, pv, 0.12) as Box, () => 0xffffff, 1, ALL);
        shape = silhouette;
      }
    } else {
      const at = project(origin, basis, it.whole.u + 0.01, it.whole.v + 0.01, part.z);
      const x0 = Math.round(at.x);
      const y0 = Math.round(at.y);
      part.draw((dx, dy, c, alpha = 1) => {
        fill.set(x0 + dx, y0 + dy, c & 0xffffff, alpha);
        glows.mark(x0 + dx, y0 + dy, (c & (EMIT | CLOTH)) !== 0, alpha, (c & CLOTH) !== 0 ? ACCENT_KIND : 1);
      });
    }
    composite(r, ctx, fill, glows, part.line ? shape : null, mirror);
  }
  fill.clearWritten(glows);
  fill.twin = null;
  if (mirror !== null) mirror.sided = fill.sided;
}

/**
 * A piece's mirror (its frame drawn with the side lights swapped, to be shown flipped: the atlas's
 * relit mirror), made while the piece is drawn as it is: the same parts in the same places, only the
 * side faces' light differs. Kept for the next drawing of the frame, which replays it.
 */
interface MirrorOps {
  /** The frame it is the mirror of, and where in it. */
  readonly key: string;
  readonly r: { readonly width: number; readonly height: number };
  /** Each pixel written, in order: x, y, colour, coverage, and its {@link GlowMask} kind (0 tinted, 1 glow, {@link ACCENT_KIND} accent). */
  readonly ops: number[];
  /** Whether the drawing read a side face's light. */
  sided: boolean;
}

/** The mirror made with the last piece drawn as it is. */
let pendingMirror: MirrorOps | null = null;

/** A frame's identity for its mirror: everything its drawing reads. */
function mirrorKey(ws: WorkshopArt, ctx: SpriteDrawContext): string {
  const o = ctx.object;
  return `${ws.id}|${ctx.facing}|${ctx.anim}|${ctx.frame}|${ctx.origin.x},${ctx.origin.y}|${o.ax},${o.ay},${o.bx},${o.by},${o.cx},${o.cy}`;
}

/** Draw a piece's mirror kept from its drawing as it is: the same pixels in the same order and paints. */
function replayMirror(r: Raster, ctx: SpriteDrawContext, mirror: MirrorOps): void {
  const ops = mirror.ops;
  for (let i = 0; i < ops.length; i += 5) {
    const kind = ops[i + 4] as number;
    if (kind !== 0) setPaint(ctx, kind === ACCENT_KIND ? 'accent' : 'glow');
    r.set(ops[i] as number, ops[i + 1] as number, ops[i + 2] as number, ops[i + 3] as number);
    if (kind !== 0) setPaint(ctx, 'tinted');
  }
  // As the drawing would: a read of a side's light when it read one.
  if (mirror.sided) void FACE_LIGHT.u;
}

/** The pieces of a workshop that change in its working loop, in either drawn facing. */
function movingPieces(ws: WorkshopArt): Set<string> {
  const out = new Set<string>();
  for (const work of [0, 1, 2]) {
    for (const part of ws.layout(work)) {
      if (!part.moving) continue;
      for (const back of [false, true]) {
        if (part.kind === 'dots') {
          const col = dotColumn(part, back, ws.w, ws.h);
          out.add(pieceAnim(col.u, col.v));
          continue;
        }
        const b = viewBox(part.box, back, ws.w, ws.h);
        for (let u = Math.floor(b.u); u < Math.ceil(b.u + b.du - EPS); u += 1) {
          for (let v = Math.floor(b.v); v < Math.ceil(b.v + b.dv - EPS); v += 1) if (u >= 0 && v >= 0 && u < ws.w && v < ws.h) out.add(pieceAnim(u, v));
        }
      }
    }
  }
  return out;
}

/** The sprite of a workshop: every piece still, and the working loop of the pieces that move. */
function workshopSprite(ws: WorkshopArt): SpriteDef {
  const moving = movingPieces(ws);
  const frames: Record<string, number> = {};
  for (let u = 0; u < ws.w; u += 1) {
    for (let v = 0; v < ws.h; v += 1) {
      frames[pieceAnim(u, v)] = 1;
      if (moving.has(pieceAnim(u, v))) frames[pieceAnim(u, v, true)] = WORK_FRAMES;
      for (const look of Object.keys(ws.looks ?? {})) frames[`${pieceAnim(u, v)}/${look}`] = 1;
    }
  }
  return {
    key: `building:${ws.id}`,
    size: { w: PIECE_SIZE.w, h: PIECE_SIZE.h },
    anchor: { x: PIECE_ANCHOR.x, y: PIECE_ANCHOR.y },
    facings: 2,
    frames,
    tint: 'material',
    draw(r, ctx) {
      const [at, mode] = ctx.anim.split('/');
      const [u, v] = (at ?? '0,0').split(',').map(Number);
      const key = mirrorKey(ws, ctx);
      const kept = pendingMirror;
      pendingMirror = null;
      if (sidesSwapped()) {
        // The atlas draws a frame's relit mirror right after the frame: the one made with it is replayed.
        if (kept !== null && kept.key === key && kept.r.width === r.width && kept.r.height === r.height) replayMirror(r, ctx, kept);
        else drawPiece(r, ctx, ws, u ?? 0, v ?? 0, mode === 'work' ? ctx.frame : null);
        return;
      }
      const mirror: MirrorOps = { key, r: { width: r.width, height: r.height }, ops: [], sided: false };
      drawPiece(r, ctx, ws, u ?? 0, v ?? 0, mode === 'work' ? ctx.frame : null, mirror);
      pendingMirror = mirror;
    },
  };
}

for (const ws of WORKSHOPS) defineSprite(workshopSprite(ws));
