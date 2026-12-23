/**
 * The tile art of the graphical map (23 § Graphical mode › Terrain pictures, The cut).
 *
 * Every picture here is drawn once at startup in neutral greys and coloured by its material at
 * draw time (`tint: 'material'`; 23 § Graphical mode › Materials), lit as the projection lights a
 * box: the top at full light, the +v face at 0.8, the +u face at 0.6. The brightest pixel of a
 * material is white, so nothing is brighter than the material's colour: a vein, a crystal or a
 * glint is drawn at white over rock drawn darker, so it shows in the material's own colour.
 *
 * Keys and what the iso terrain layer asks of them:
 *
 * - blocks (`tile:wall/<finish>`, `tile:fortification/rough`, `tile:undiscovered/rough`): the
 *   animations `top`, `u` and `v` each draw one face of the unit block, so the layer draws only the
 *   faces the cut shows; an animation's frames are the texture's variants, picked by tile hash;
 * - the cut (`tile:cut/section`): the top of a block cut at the view's level, white hatched, which
 *   the layer tints with the cut's colour leaning toward the material's;
 * - floors (`tile:floor/<finish or surface>`): the floor diamond, variants as frames; the surfaces
 *   `moss`, `snow`, `mud` and `ash` are drawn over what they cover, in the surface's colour;
 *   `tile:floor/puddles`, a pool of rain water alone, over wet grass and mud (`idle` the flat pool,
 *   `glint` its glint alone, each tinted apart); `tile:floor/foot`, a small patch
 *   of bare ground fraying into the grass, at a plant's foot on a meadow; the snow's feathering at its
 *   edge, `tile:floor/snow-edge` (a snowed tile's cover thinning toward the unsnowed sides) and
 *   `tile:floor/snow-fringe` (an unsnowed tile's ragged fringe of snow along the snowed sides),
 *   one animation `m<mask>` per set of view sides ({@link SNOW_SIDE}), the variants as frames;
 * - ramps (`tile:ramp/rough`, `tile:ramp/grass`, `tile:ramp/constructed`): the animations `pu`, `pv`,
 *   `mu`, `mv`, a slope rising toward +u, +v, −u or −v of the view; `tile:stair/up`,
 *   `tile:stair/down`, `tile:stair/updown`; `tile:boulder/rough`, and `tile:boulder/barrow`, a barrow's stone; `tile:flowers/small`, a few flowers
 *   over grass in their colour;
 * - `fx:web`: a spider's web strung across a tile, drawn in its own pale grey (`tint: 'none'`).
 *
 * **Material refinements.** A picture of rock that looks different by what it is made of has a
 * refined key, its base key followed by a material class or a material id: `tile:wall/rough/ore`,
 * `tile:floor/rough/sand`, `tile:cut/section/metal`, `tile:stair/up/wood`. The ones drawn are listed
 * in {@link TILE_REFINEMENTS}; a picker tries `<key>/<material id>`, then `<key>/<material class>`,
 * then `<key>` ({@link refinedTileKeys}). The classes and what they show:
 *
 * - `soil` earthy grain with strata and pebbles; the ids `sand` (fine grain, ripples) and `clay`
 *   (smooth, cracked);
 * - `ore` dark rock with bright veins and flecks; `gem` dark rock with faceted crystals;
 * - `obsidian` glassy, with conchoidal ridges; `ward` banded;
 * - `ice` and `glass` translucent (the wall's faces partly see-through, with opaque rims and
 *   streaks of shine);
 * - built: `wood` logs and planks, `metal` riveted plates, `glass` glass blocks and panes;
 * - the cut hatches each class in its own pattern, as a section drawing does: stone diagonal, soil
 *   stippled, sand finer, clay dashed, ore hatched and dotted, gem in small diamonds, obsidian in
 *   heavy diagonals, ice in small stars, glass in short double strokes, ward in bands, wood in
 *   grain, metal cross-hatched. Each pattern repeats every 16 × 12 px or a divisor of it, so the cut
 *   of neighbouring tiles joins with no seam. A vein's class (`ore`, `gem`) also has its hatching
 *   alone (`tile:cut/marks/<class>`), drawn over its cut in the material's colour lightened.
 */

import { CUT_HATCH, drawBox, type Face, FACE_LIGHT, grey, hash01, outline, Raster } from '../raster';
import { defineSprite, type SpriteDrawContext } from '../registry';

/** A block's frame: the floor diamond and one level of height; the anchor is the floor diamond's top centre. */
const BLOCK_SIZE = { w: 32, h: 34 } as const;
const BLOCK_ANCHOR = { x: 16, y: 22 } as const;
/** A floor's frame: the diamond alone. */
const FLOOR_SIZE = { w: 32, h: 24 } as const;
const FLOOR_ANCHOR = { x: 16, y: 12 } as const;
/** A boulder's frame, with a pixel round it for its outline. */
const BOULDER_SIZE = { w: 34, h: 36 } as const;
const BOULDER_ANCHOR = { x: 17, y: 23 } as const;
/** The web's frame: the diamond and a creature's height above it. */
const WEB_SIZE = { w: 32, h: 40 } as const;
const WEB_ANCHOR = { x: 16, y: 28 } as const;
/** Half a tile's height: from a diamond's top corner to its centre. */
const ISO_HALF_H = 12;

/** The light a textured surface is drawn at before its grain: below white, so the grain can lift it. */
const BASE = 0.84;

/** The texture variants of a rough wall, a rough floor and grass. */
const VARIANTS = 3;

/** A face in pixels: a top's edges are about 20 px long, a side's 20 px along and 10 px down. */
const EDGE_PX = 20;
const SIDE_PX = 10;

/** The opacity of an ice and a glass wall's faces: what lies behind shows through the rest. */
const ICE_ALPHA = 0.78;
const GLASS_ALPHA = 0.5;

const UNIT = { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 1 } as const;

/** A grey at light `f` (1 is white), clamped. */
const lv = (f: number): number => grey(Math.max(0, Math.min(255, Math.round(255 * f))));

const onlyFace = (face: Face): Readonly<Record<Face, boolean>> => ({ top: face === 'top', u: face === 'u', v: face === 'v' });

/** A face texture: the light (before the face's own light) of a face pixel; below 0, no pixel. */
type Texture = (face: Face, a: number, b: number, px: number, py: number, variant: number) => number;

/** A floor texture: the light of a pixel of the floor diamond. */
type FloorTexture = (a: number, b: number, px: number, py: number, variant: number) => number;

/** A face point in pixels along its edges (see {@link EDGE_PX}). */
function facePx(face: Face, a: number, b: number): readonly [number, number] {
  return [a * EDGE_PX, b * (face === 'top' ? EDGE_PX : SIDE_PX)];
}

/** A face's height in pixels down its second edge. */
const faceH = (face: Face): number => (face === 'top' ? EDGE_PX : SIDE_PX);

// ---------- the base textures ----------

/**
 * Broken stone: the face split into irregular stones round a few seeds, each stone its own shade,
 * the cracks between them dark, and a fine grain over all.
 */
function brokenStone(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const seeds = face === 'top' ? 7 : 5;
  const salt = face === 'top' ? 11 : face === 'u' ? 13 : 17;
  // Face space is stretched on the sides (16 px along, 10 px down): measure in pixels.
  const sx = face === 'top' ? 1 : 1.6;
  let near = Infinity;
  let second = Infinity;
  let pick = 0;
  for (let k = 0; k < seeds; k += 1) {
    const qa = hash01(variant, salt, k, 1);
    const qb = hash01(variant, salt, k, 2);
    const d = Math.hypot((a - qa) * sx, b - qb);
    if (d < near) {
      second = near;
      near = d;
      pick = k;
    } else if (d < second) second = d;
  }
  if (second - near < 0.05) return BASE * 0.62;
  const stone = 0.86 + hash01(variant, salt, pick, 3) * 0.2;
  const grain = (hash01(px, py, variant, salt) - 0.5) * 0.08;
  return BASE * (stone + grain);
}

/** A worked face: plain, with a seam every half block on the sides and faint grain. */
function smoothed(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  let f = 0.97 + (hash01(px, py, variant, 5) - 0.5) * 0.03;
  if (face !== 'top' && (a * 2) % 1 < 0.05) f *= 0.9;
  if (face === 'top' && (a < 0.04 || b < 0.04)) f *= 1.02;
  return Math.min(1, f) * 0.98 + (b < 0.04 && face !== 'top' ? 0.02 : 0);
}

/** A face carved: rows of figures on the sides and a border on the top, cut into what `base` draws. */
function carve(base: Texture): Texture {
  return (face, a, b, px, py, variant) => {
    const f = base(face, a, b, px, py, variant);
    if (f < 0) return f;
    if (face === 'top') {
      const ring = (a > 0.12 && a < 0.17) || (a > 0.83 && a < 0.88) || (b > 0.12 && b < 0.17) || (b > 0.83 && b < 0.88);
      const inside = a > 0.12 && a < 0.88 && b > 0.12 && b < 0.88;
      return ring && inside ? f * 0.78 : f;
    }
    if (b > 0.25 && b < 0.75 && hash01(Math.floor(a * 8), Math.floor(b * 5), variant, 7) < 0.45) return f * 0.76;
    return f;
  };
}

/** An engraved face: a smoothed face carved. */
const engraved: Texture = carve(smoothed);

/** Coursed blocks of cut stone with mortar, each course offset by half a block. */
function coursed(face: Face, a: number, b: number, _px: number, _py: number, variant: number): number {
  if (face === 'top') {
    const joint = (a * 2) % 1 < 0.06 || (b * 2) % 1 < 0.06;
    return joint ? 0.68 : 0.92 + hash01(variant, Math.floor(a * 2), Math.floor(b * 2), 3) * 0.06;
  }
  const course = Math.floor(b * 3);
  const off = course % 2 === 0 ? 0 : 0.25;
  const mortar = (b * 3) % 1 < 0.16 || ((a + off) * 2) % 1 < 0.06;
  return mortar ? 0.6 : 0.88 + hash01(variant, course, Math.floor((a + off) * 2), face === 'u' ? 1 : 2) * 0.1;
}

/** A plain surface: unexplored rock has no texture. */
const plain: Texture = () => 1;

/** A slit through a side: the fortification's arrow slit. */
const slit = (face: Face, a: number, b: number): boolean => face !== 'top' && Math.abs(a - 0.5) < 0.09 && b > 0.18 && b < 0.8;

/** A fortification: coursed blocks with an arrow slit in each side and merlons on the top. */
function fortification(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const f = coursed(face, a, b, px, py, variant);
  if (slit(face, a, b)) return 0.06;
  if (face === 'top' && (Math.abs(a - 0.5) < 0.14 || Math.abs(b - 0.5) < 0.14)) return f * 0.62;
  return f;
}

// ---------- the material classes' textures ----------

/** The distance in px to the nearest of a face's sinuous veins (on a top, every other one runs the other way). */
function veinDistance(face: Face, a: number, b: number, variant: number, count: number): number {
  const [x, y] = facePx(face, a, b);
  const h = faceH(face);
  let best = Infinity;
  for (let k = 0; k < count; k += 1) {
    const across = face === 'top' && k % 2 === 1;
    const along = across ? y : x;
    const off = across ? x : y;
    const centre = (0.22 + hash01(variant, 91, k, 2) * 0.56) * (across ? EDGE_PX : h);
    const wave = (face === 'top' ? 3 : 1.8) * Math.sin(along * 0.33 + hash01(variant, 91, k, 1) * 6.283);
    best = Math.min(best, Math.abs(off - centre - wave));
  }
  return best;
}

/** An ore: bright veins and flecks in the ore's colour, -1 between them. */
function oreMarks(face: Face, a: number, b: number, px: number, _py: number, variant: number): number {
  const d = veinDistance(face, a, b, variant, face === 'top' ? 2 : 1);
  if (d < 0.8) return 1;
  if (d < 1.6) return 0.86;
  const [x, y] = facePx(face, a, b);
  if (hash01(Math.floor(x / 2), Math.floor(y / 2), variant, 92) < 0.07) return px % 2 === 0 ? 1 : 0.9;
  return -1;
}

/** A faceted crystal round (cx, cy) in face px, lit from the upper left; -1 outside it. */
function crystal(x: number, y: number, cx: number, cy: number, rad: number): number {
  const dx = x - cx;
  const dy = y - cy;
  const m = Math.abs(dx) + Math.abs(dy);
  if (m >= rad) return -1;
  if (m >= rad - 0.9) return 0.4;
  if (m < 0.9) return 1;
  if (dy < 0) return dx < 0 ? 1 : 0.86;
  return dx < 0 ? 0.74 : 0.6;
}

/** A gem: a few faceted crystals in the gem's colour, -1 between them. */
function gemMarks(face: Face, a: number, b: number, _px: number, _py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  const top = face === 'top';
  const count = top ? 4 : 2;
  const salt = top ? 95 : face === 'u' ? 96 : 97;
  for (let k = 0; k < count; k += 1) {
    const cx = 3.5 + hash01(variant, salt, k, 1) * 13;
    const cy = top ? 3.5 + hash01(variant, salt, k, 2) * 13 : 4 + hash01(variant, salt, k, 2) * 2;
    const c = crystal(x, y, cx, cy, (top ? 3.4 : 3) + hash01(variant, salt, k, 3) * 1.4);
    if (c >= 0) return c;
  }
  return -1;
}

/** A material class drawn as marks over its finish's texture, the texture darkened to `tone` so the marks stand out. */
function marked(base: Texture, tone: number, marks: Texture): Texture {
  return (face, a, b, px, py, variant) => {
    const m = marks(face, a, b, px, py, variant);
    if (m >= 0) return m;
    const f = base(face, a, b, px, py, variant);
    return f < 0 ? f : f * tone;
  };
}

/** Ward stone: bands across the sides, nested bands on the top, a bright seam between each. */
function wardBands(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  const t = face === 'top' ? Math.max(Math.abs(a - 0.5), Math.abs(b - 0.5)) * 11 : y * 0.42 + 0.7 * Math.sin(x * 0.3 + variant * 2.1);
  const band = Math.floor(t);
  if (t - band < 0.16) return 1.04;
  return (band % 2 === 0 ? 0.92 : 0.7) + (hash01(px, py, variant, 98) - 0.5) * 0.04;
}

/** A class whose texture multiplies its finish's (the ward's bands). */
function toned(base: Texture, tone: Texture): Texture {
  return (face, a, b, px, py, variant) => {
    const f = base(face, a, b, px, py, variant);
    return f < 0 ? f : Math.min(1, f * tone(face, a, b, px, py, variant));
  };
}

/** Rough obsidian: glassy black with the curved ridges of a conchoidal break. */
function obsidianRock(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  const h = faceH(face);
  let near = Infinity;
  let pick = 0;
  for (let k = 0; k < 3; k += 1) {
    const d = Math.hypot(x - hash01(variant, 99, k, 1) * EDGE_PX, y - hash01(variant, 99, k, 2) * h);
    if (d < near) {
      near = d;
      pick = k;
    }
  }
  const ring = (near * 0.4 + hash01(variant, 99, pick, 3)) % 1;
  if (ring < 0.1) return 1;
  if (ring < 0.2) return 0.78;
  return 0.5 + ring * 0.14 + (hash01(px, py, variant, 100) - 0.5) * 0.03;
}

/** Polished obsidian: a mirror, a broad band of sheen across it. */
function obsidianSheen(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  const s = (x + y * (face === 'top' ? 1 : 1.6) + variant * 7) % 22;
  if (s > 4 && s < 5.2) return 1;
  if (s > 5.2 && s < 8) return 0.8;
  return smoothed(face, a, b, px, py, variant) * 0.56;
}

/** Soil: crumbly grain, strata down the sides, a few pebbles and dark roots. */
function soil(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  if (hash01(Math.floor(x / 3), Math.floor(y / 3), variant, 101) < 0.05) return BASE * (hash01(px, py, 102) < 0.5 ? 1.16 : 1.06);
  let f = BASE * (0.86 + hash01(Math.floor(x / 2), Math.floor(y / 2), variant, 103) * 0.18);
  if (face !== 'top' && (y + 1.1 * Math.sin(x * 0.4 + variant)) % 3.5 < 0.7) f *= 0.82;
  if (hash01(px, py, variant, 104) < 0.035) f = BASE * 0.6;
  return f;
}

/** Sand: a fine, even grain; ripples on a top, fine bedding down a side. */
function sand(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  let f = BASE * (0.97 + hash01(px, py, variant, 105) * 0.1);
  if (face === 'top') {
    if ((x * 0.6 + y + 1.4 * Math.sin(x * 0.5 + variant * 2)) % 5 < 0.9) f *= 0.88;
  } else if ((y + 0.5 * Math.sin(x * 0.25)) % 2.5 < 0.5) f *= 0.92;
  return f;
}

/** Clay: smooth and fine, dried into plates with dark cracks between. */
function clay(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  const h = faceH(face);
  const seeds = face === 'top' ? 6 : 4;
  let near = Infinity;
  let second = Infinity;
  for (let k = 0; k < seeds; k += 1) {
    const d = Math.hypot(x - hash01(variant, 106, k, 1) * EDGE_PX, y - hash01(variant, 106, k, 2) * h);
    if (d < near) {
      second = near;
      near = d;
    } else if (d < second) second = d;
  }
  if (second - near < 0.9) return BASE * 0.64;
  return BASE * (1.02 + (hash01(px, py, variant, 107) - 0.5) * 0.04);
}

/** Translucent ice: a pale body with fine fractures. */
function iceBody(face: Face, a: number, b: number, _px: number, _py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  const h = faceH(face);
  let near = Infinity;
  let second = Infinity;
  for (let k = 0; k < 3; k += 1) {
    const d = Math.hypot(x - hash01(variant, 108, k, 1) * EDGE_PX, y - hash01(variant, 108, k, 2) * h);
    if (d < near) {
      second = near;
      near = d;
    } else if (d < second) second = d;
  }
  if (second - near < 0.7) return 0.7;
  return 0.84 + hash01(Math.floor(x / 3), Math.floor(y / 3), variant, 109) * 0.08;
}

/** Smoothed ice: a plain pale body. */
function iceSmooth(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  return smoothed(face, a, b, px, py, variant) * 0.9;
}

/** The shine of ice: a lit rim and diagonal streaks, opaque; -1 between them. */
function iceShine(face: Face, a: number, b: number, _px: number, _py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  if (face !== 'top' && b < 0.1) return 1;
  if (face === 'top' && (a < 0.05 || b < 0.05)) return 1;
  const s = (x + y * (face === 'top' ? 1 : 1.6) + variant * 5) % 13;
  if (s < 1.1) return 1;
  if (s > 2.2 && s < 2.9) return 0.94;
  return -1;
}

/** Glass: a clear body. */
const glassBody: Texture = () => 0.9;

/** The shine of glass: every edge lit and two short streaks, opaque; -1 elsewhere. */
function glassShine(face: Face, a: number, b: number, _px: number, _py: number, _variant: number): number {
  const [x, y] = facePx(face, a, b);
  const h = faceH(face);
  if (a < 0.05 || a > 0.95 || b < 0.06 || b > 0.93) return face === 'top' ? 1 : 0.96;
  const s = x + y * (face === 'top' ? 1 : 1.6);
  const len = face === 'top' ? y > 3 && y < h * 0.6 : y > 2 && y < h - 2;
  if (len && ((s > 6 && s < 7.1) || (s > 8.4 && s < 9))) return 1;
  return -1;
}

/** Glass blocks: a clear body behind a grid of opaque joints, with a streak of shine. */
function glassBlockJoints(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const joint = face === 'top' ? (a * 2) % 1 < 0.06 || (b * 2) % 1 < 0.06 : (a * 2) % 1 < 0.06 || (b * 2) % 1 < 0.12;
  if (joint) return 0.72;
  return glassShine(face, a, b, px, py, variant);
}

/** A wall of logs: round logs lying in courses, bark grain along them; planks across the top. */
function logs(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x] = facePx(face, a, b);
  if (face === 'top') return planks(a, b, px, py, variant);
  const t = (b * 3) % 1;
  const row = Math.floor(b * 3);
  if (t < 0.1) return 0.46;
  const round = 0.72 + 0.3 * Math.sin(Math.PI * t);
  const grain = hash01(Math.floor(x / 3), row, variant, 110) * 0.08 - (hash01(px, py, variant, 111) < 0.08 ? 0.12 : 0);
  return round + grain;
}

/** Planks: boards along u with dark seams, staggered butt joints, a nail beside each joint, and grain. */
function planks(a: number, b: number, px: number, py: number, variant: number): number {
  const boards = 4;
  const row = Math.floor(b * boards);
  const t = (b * boards) % 1;
  if (t < 0.12) return 0.5;
  const butt = (hash01(variant, row, 112) * 0.6 + 0.2 + (row % 2) * 0.3) % 1;
  if (Math.abs(a - butt) < 0.03) return 0.5;
  if (Math.abs(a - butt - 0.07) < 0.03 && Math.abs(t - 0.56) < 0.1) return 0.6;
  const grain = hash01(Math.floor(a * 30), row, variant, 113) * 0.1 + (hash01(px, py, variant, 114) - 0.5) * 0.04;
  return 0.84 + grain;
}

/** Riveted plates: panels with seams, a rivet in each corner, a brushed grain; a tread plate on a top. */
function plates(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const [x, y] = facePx(face, a, b);
  if (face === 'top') return treadPlate(a, b, px, py, variant);
  const pa = (a * 2) % 1;
  if (pa < 0.08 || b > 0.9) return 0.5;
  if (b < 0.12) return 1;
  const rivet = (Math.abs(pa - 0.2) < 0.07 || Math.abs(pa - 0.86) < 0.07) && (Math.abs(y - 3) < 0.8 || Math.abs(y - 7) < 0.8);
  if (rivet) return 1;
  if ((Math.abs(pa - 0.2) < 0.07 || Math.abs(pa - 0.86) < 0.07) && (Math.abs(y - 4) < 0.6 || Math.abs(y - 8) < 0.6)) return 0.56;
  return 0.74 + hash01(Math.floor(x), Math.floor(y / 3), variant, 115) * 0.06;
}

/** A tread plate: plates with seams and rivets, raised bars on it in a herringbone. */
function treadPlate(a: number, b: number, px: number, py: number, variant: number): number {
  const pa = (a * 2) % 1;
  const pb = (b * 2) % 1;
  if (pa < 0.05 || pb < 0.05) return 0.55;
  if ((pa < 0.14 || pa > 0.86) && (pb < 0.14 || pb > 0.86)) return 1;
  const cell = (Math.floor(a * 8) + Math.floor(b * 8)) % 2;
  const bar = cell === 0 ? Math.abs(((a * 8) % 1) - ((b * 8) % 1)) < 0.22 : Math.abs(((a * 8) % 1) + ((b * 8) % 1) - 1) < 0.22;
  return bar ? 0.96 : 0.76 + (hash01(px, py, variant, 116) - 0.5) * 0.04;
}

// ---------- defining blocks and floors ----------

/** The refinements drawn for each base key, by material class or id: see the module comment. */
const refinements = new Map<string, string[]>();

/** The material refinements drawn: base key -> the classes and ids drawn for it, sorted. */
export const TILE_REFINEMENTS: ReadonlyMap<string, readonly string[]> = refinements;

/**
 * The keys to try for a tile picture of a material, most specific first: `<key>/<material id>`,
 * `<key>/<material class>`, then `<key>` itself.
 */
export function refinedTileKeys(key: string, materialId: string | null, materialClass: string | null): string[] {
  const out: string[] = [];
  if (materialId !== null && materialId !== '') out.push(`${key}/${materialId}`);
  if (materialClass !== null && materialClass !== '' && materialClass !== materialId) out.push(`${key}/${materialClass}`);
  out.push(key);
  return out;
}

/** The key of a refinement, recorded in {@link TILE_REFINEMENTS}. */
function refined(base: string, by: string): string {
  const list = refinements.get(base) ?? [];
  list.push(by);
  list.sort();
  refinements.set(base, list);
  return `${base}/${by}`;
}

/** How a translucent block is drawn: its texture at `alpha`, then its shine opaque over it. */
interface Glaze {
  readonly alpha: number;
  readonly shine: Texture;
}

/** A block's faces under a texture, one animation per face, the variants as its frames. */
function defineBlock(key: string, texture: Texture, variants: number, glaze?: Glaze): void {
  defineSprite({
    key,
    size: BLOCK_SIZE,
    anchor: BLOCK_ANCHOR,
    facings: 1,
    frames: { top: variants, u: variants, v: variants },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const face = ctx.anim as Face;
      const lit = (tex: Texture) => (f: Face, a: number, b: number, px: number, py: number): number => {
        const t = tex(f, a, b, px, py, ctx.frame);
        if (t < 0) return -1;
        let level = t * FACE_LIGHT[f];
        // The sides catch the light at their top edge and darken at their foot.
        if (f !== 'top' && b < 0.06) level *= 1.1;
        if (f !== 'top' && b > 0.93) level *= 0.82;
        return lv(level);
      };
      drawBox(r, ctx.origin, ctx.basis, UNIT, lit(texture), glaze?.alpha ?? 1, onlyFace(face));
      if (glaze !== undefined) drawBox(r, ctx.origin, ctx.basis, UNIT, lit(glaze.shine), 1, onlyFace(face));
    },
  });
}

/** A floor diamond under a texture, the variants as frames of its one animation. */
function defineFloor(key: string, texture: FloorTexture, variants: number): void {
  defineSprite({
    key,
    size: FLOOR_SIZE,
    anchor: FLOOR_ANCHOR,
    facings: 1,
    frames: { idle: variants },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      drawBox(r, ctx.origin, ctx.basis, { ...UNIT, dz: 0 }, (_f, a, b, px, py) => lv(texture(a, b, px, py, ctx.frame)), 1, onlyFace('top'));
    },
  });
}

/** A block texture's top as a floor texture; a pixel it leaves out is drawn plain. */
const topOf = (t: Texture): FloorTexture => (a, b, px, py, variant) => {
  const f = t('top', a, b, px, py, variant);
  return f < 0 ? 0.9 : f;
};

/** A floor texture as a block texture (its top only, as a floor is). */
const asFace = (t: FloorTexture): Texture => (_face, a, b, px, py, variant) => t(a, b, px, py, variant);

// ---------- floors ----------

/** Rough natural ground: grain, with loose pebbles and stones by variant. */
function roughFloor(a: number, b: number, px: number, py: number, variant: number): number {
  const n = hash01(Math.floor(a * 12), Math.floor(b * 12), variant, 21);
  let f = BASE * (0.9 + n * 0.16);
  const stones = variant === 0 ? 0 : variant === 1 ? 3 : 6;
  for (let k = 0; k < stones; k += 1) {
    const sa = 0.12 + hash01(variant, k, 22) * 0.76;
    const sb = 0.12 + hash01(variant, k, 23) * 0.76;
    const d = Math.hypot((a - sa) * 1.3, b - sb);
    const rad = 0.045 + hash01(variant, k, 24) * 0.035;
    if (d < rad) return BASE * (d < rad * 0.5 ? 1.12 : 1.02);
    if (d < rad + 0.04 && b > sb) f = BASE * 0.7;
  }
  if (hash01(px, py, variant, 25) < 0.04) f = BASE * 0.66;
  return f;
}

/** Grass: a varied green with bright blades and dark tufts. */
function grass(a: number, b: number, px: number, py: number, variant: number): number {
  const n = hash01(Math.floor(a * 10), Math.floor(b * 10), variant, 31);
  let f = 0.8 + n * 0.12;
  const blade = hash01(px, py, variant, 32);
  if (blade < 0.09) f = 1;
  else if (blade > 0.93) f = 0.6;
  return f;
}

/** A smoothed floor: plain, with the joints of large slabs. */
function smoothFloor(a: number, b: number, px: number, py: number, variant: number): number {
  const seam = (a * 3) % 1 < 0.04 || (b * 3) % 1 < 0.04;
  return seam ? 0.84 : 0.96 + (hash01(px, py, variant, 41) - 0.5) * 0.04;
}

/** An engraved floor: smoothed, with a carved ring round each slab's middle. */
function engravedFloor(a: number, b: number, px: number, py: number, variant: number): number {
  const f = smoothFloor(a, b, px, py, variant);
  const ca = (a * 3) % 1 - 0.5;
  const cb = (b * 3) % 1 - 0.5;
  const d = Math.hypot(ca, cb);
  return d > 0.22 && d < 0.3 ? f * 0.78 : f;
}

/** A paved floor: square tiles with dark joints. */
function pavedFloor(a: number, b: number, _px: number, _py: number, variant: number): number {
  const joint = (a * 2) % 1 < 0.07 || (b * 2) % 1 < 0.07;
  return joint ? 0.7 : 0.92 + hash01(variant, Math.floor(a * 2), Math.floor(b * 2), 51) * 0.08;
}

/** Cave moss: soft round cushions, lit on their upper side, dark in the hollows between. */
function moss(a: number, b: number, px: number, py: number, variant: number): number {
  let best = Infinity;
  let pick = 0;
  let du = 0;
  let dv = 0;
  for (let k = 0; k < 9; k += 1) {
    const ca = hash01(variant, k, 121);
    const cb = hash01(variant, k, 122);
    const d = Math.hypot(a - ca, b - cb) / (0.14 + hash01(variant, k, 123) * 0.08);
    if (d < best) {
      best = d;
      pick = k;
      du = a - ca;
      dv = b - cb;
    }
  }
  if (best > 1) return 0.56 + hash01(px, py, variant, 124) * 0.08;
  const lit = du + dv < 0 ? 0.08 : -0.04;
  const speck = hash01(px, py, variant, 125) < 0.07 ? 0.1 : 0;
  return Math.min(1, 0.82 + lit + speck + hash01(variant, pick, 126) * 0.06 - best * 0.1);
}

/** Snow: a soft, bright cover with drifts shaded on their lee side and a few sparkles. */
function snow(a: number, b: number, px: number, py: number, variant: number): number {
  const drift = Math.sin((a * 1.6 + b) * 7 + variant * 2.3) + 0.5 * Math.sin((a - b * 1.3) * 11 + variant);
  let f = 0.92 + drift * 0.025;
  if (drift < -0.9) f = 0.84;
  if (hash01(px, py, variant, 131) < 0.03) f = 1;
  else if (hash01(px, py, variant, 132) < 0.04) f -= 0.05;
  return Math.min(1, f);
}

/** A pool's lobes: the first at its centre, the others overlapping it, so its edge is uneven. */
const POOL_LOBES = 3;
/** A pixel of the floor diamond in (a, b), along both: the step to the pool's far edge and its glint's height. */
const POOL_PIXEL = 0.045;

/** A pool's centre and radius in (a, b), by variant. */
function poolOf(variant: number): { readonly ca: number; readonly cb: number; readonly r: number } {
  return { ca: 0.28 + hash01(variant, 0, 141) * 0.44, cb: 0.28 + hash01(variant, 0, 142) * 0.44, r: 0.14 + hash01(variant, 0, 143) * 0.06 };
}

/** Whether (a, b) lies in the variant's pool: in any of its round lobes. */
function inPool(a: number, b: number, variant: number): boolean {
  const { ca, cb, r } = poolOf(variant);
  for (let j = 0; j < POOL_LOBES; j += 1) {
    const oa = j === 0 ? 0 : (hash01(variant, 0, j, 144) - 0.5) * 1.5 * r;
    const ob = j === 0 ? 0 : (hash01(variant, 0, j, 145) - 0.5) * 1.5 * r;
    const rr = j === 0 ? r : r * (0.55 + hash01(variant, 0, j, 146) * 0.3);
    if (Math.hypot((a - ca - oa) * 1.2, b - cb - ob) < rr) return true;
  }
  return false;
}

/** A pool's body: one flat shade, darker than the ground it lies on (T-1223), so it reads as a wet patch, not an object. */
export const POOL_LEVEL = 0.46;

/** Whether (a, b) is on the pool's glint: the row in from its far edge, across the middle half of the pool. */
function onGlint(a: number, b: number, variant: number): boolean {
  if (!inPool(a, b, variant) || inPool(a - 2 * POOL_PIXEL, b - 2 * POOL_PIXEL, variant) || !inPool(a - POOL_PIXEL, b - POOL_PIXEL, variant)) return false;
  const { ca, cb, r } = poolOf(variant);
  return Math.abs(a - b - (ca - cb)) < 0.5 * r;
}

/**
 * A pool of rain water (T-1198, flat since T-1223): one uneven pool in one shade, `POOL_LEVEL`, with
 * no lip (an outline reads as a thing lying there); below 0 off it. Its glint is {@link poolGlint}.
 */
function puddles(a: number, b: number, _px: number, _py: number, variant: number): number {
  return inPool(a, b, variant) ? POOL_LEVEL : -1;
}

/** A pool's glint alone (T-1223): a short one-pixel line the row in from its far edge, at full light; below 0 elsewhere. */
function poolGlint(a: number, b: number, _px: number, _py: number, variant: number): number {
  return onGlint(a, b, variant) ? 1 : -1;
}

/** Mud: wet earth churned into ridges (a pool of rain water lies on some, `tile:floor/puddles`). */
function mud(a: number, b: number, px: number, py: number, variant: number): number {
  const n = hash01(Math.floor(a * 9), Math.floor(b * 9), variant, 144);
  const ridge = (a * 5 + b * 3 + Math.sin(b * 9) * 0.3) % 1;
  return (ridge < 0.16 ? 0.86 : ridge < 0.3 ? 0.6 : 0.72) + n * 0.08 + (hash01(px, py, variant, 145) < 0.04 ? 0.1 : 0);
}

/** Ash: a grey drift, mottled, with flakes light and dark and a few cinders. */
function ash(a: number, b: number, px: number, py: number, variant: number): number {
  const n = hash01(Math.floor(a * 7), Math.floor(b * 7), variant, 151);
  let f = 0.8 + n * 0.12;
  const flake = hash01(px, py, variant, 152);
  if (flake < 0.06) f = 1;
  else if (flake > 0.95) f = 0.48;
  return f;
}

/** A rough floor of rock darkened under a class's marks. */
const roughOf = (tone: number, marks: Texture): FloorTexture => (a, b, px, py, variant) => {
  const m = marks('top', a, b, px, py, variant);
  return m >= 0 ? m : roughFloor(a, b, px, py, variant) * tone;
};

/** A floor of ice: glossy, cracked, with streaks of shine. */
const iceFloor: FloorTexture = (a, b, px, py, variant) => {
  const s = iceShine('top', a, b, px, py, variant);
  return s >= 0 && a > 0.05 && b > 0.05 ? s : iceBody('top', a, b, px, py, variant);
};

/** Glass panes: framed panes, the frames opaque, a streak of shine on each. */
const glassPanes: FloorTexture = (a, b, px, py, variant) => {
  const pa = (a * 2) % 1;
  const pb = (b * 2) % 1;
  if (pa < 0.07 || pb < 0.07) return 0.72;
  const s = pa + pb;
  if ((s > 0.55 && s < 0.65) || (s > 0.75 && s < 0.8)) return 1;
  return 0.88 + (hash01(px, py, variant, 161) - 0.5) * 0.02;
};

// ---------- the snow's edge ----------

/**
 * The view sides of a floor diamond as the bits of a feathering mask: +u (the top's `a` toward 1),
 * +v (`b` toward 1), −u and −v.
 */
export const SNOW_SIDE = { pu: 1, pv: 2, mu: 4, mv: 8 } as const;

/** How far in from its edge the snow's feathering reaches, as a share of the tile's side. */
const FEATHER_DEPTH = 0.5;

/** A top's point: its depth in from a side's edge (0 at the edge) and its place along that edge. */
function sideDepth(bit: number, a: number, b: number): readonly [number, number] {
  if (bit === SNOW_SIDE.pu) return [1 - a, b];
  if (bit === SNOW_SIDE.pv) return [1 - b, a];
  if (bit === SNOW_SIDE.mu) return [a, b];
  return [b, a];
}

/** The feathering's depth at a point, made ragged by a wave along the edge, so the edge does not run straight. */
function featherDepth(bit: number, a: number, b: number, variant: number): number {
  const [t, along] = sideDepth(bit, a, b);
  const phase = hash01(bit, variant, 171) * Math.PI * 2;
  const wave = 0.12 * Math.sin(along * Math.PI * 2.6 + phase) + 0.06 * Math.sin(along * Math.PI * 5.8 + phase * 1.7);
  return Math.max(0, Math.min(1, (t + wave) / FEATHER_DEPTH));
}

/** A dither threshold by 2 × 2 px clumps, so a partial cover breaks up in flakes and not in single pixels. */
const clump = (px: number, py: number, variant: number): number => hash01(px >> 1, py >> 1, variant, 172);

/**
 * A snowed tile's cover beside unsnowed ground on the sides of `mask`: whole inside, thinning to
 * half at those edges (a share of clumps by hash), so the grass under it shows through raggedly.
 */
const snowEdge = (mask: number): FloorTexture => (a, b, px, py, variant) => {
  let cover = 1;
  for (const bit of Object.values(SNOW_SIDE)) if ((mask & bit) !== 0) cover = Math.min(cover, 0.5 + 0.5 * featherDepth(bit, a, b, variant));
  return clump(px, py, variant) < cover ? snow(a, b, px, py, variant) : -1;
};

/**
 * An unsnowed tile's fringe beside snow on the sides of `mask`: half covered at those edges, thinning
 * to none `FEATHER_DEPTH` in, so the snow and the edge tile's cover meet in one ragged band.
 */
const snowFringe = (mask: number): FloorTexture => (a, b, px, py, variant) => {
  let cover = 0;
  for (const bit of Object.values(SNOW_SIDE)) if ((mask & bit) !== 0) cover = Math.max(cover, 0.5 * (1 - featherDepth(bit, a, b, variant)));
  return clump(px, py, variant) < cover ? snow(a, b, px, py, variant) : -1;
};

/** How far a plant's foot patch reaches from the tile's middle, as a share of the tile's side. */
const FOOT_RADIUS = 0.32;

/**
 * The bare ground at a plant's foot on a meadow: a small patch of rough ground about the tile's
 * middle, its outline wavering by variant and its outer part breaking up in clumps into the grass
 * round it; below 0 off the patch.
 */
function plantFoot(a: number, b: number, px: number, py: number, variant: number): number {
  const angle = Math.atan2(b - 0.5, a - 0.5);
  const reach = FOOT_RADIUS * (1 + 0.16 * Math.sin(angle * 3 + variant * 2.1) + 0.08 * Math.sin(angle * 5 + variant));
  const d = Math.hypot(a - 0.5, b - 0.5) / reach;
  if (d >= 1) return -1;
  if (d > 0.5 && clump(px, py, variant) < (d - 0.5) / 0.5) return -1;
  return roughFloor(a, b, px, py, 0);
}

/** A floor diamond in pieces: one animation per texture, the variants as frames; a pixel a texture leaves below 0 is not drawn. */
function definePartialFloor(key: string, textures: Readonly<Record<string, FloorTexture>>, variants: number): void {
  const frames: Record<string, number> = {};
  for (const anim of Object.keys(textures)) frames[anim] = variants;
  defineSprite({
    key,
    size: FLOOR_SIZE,
    anchor: FLOOR_ANCHOR,
    facings: 1,
    frames,
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const texture = textures[ctx.anim] as FloorTexture;
      drawBox(r, ctx.origin, ctx.basis, { ...UNIT, dz: 0 }, (_f, a, b, px, py) => {
        const t = texture(a, b, px, py, ctx.frame);
        return t < 0 ? -1 : lv(t);
      }, 1, onlyFace('top'));
    },
  });
}

/** The animation of a feathering mask: `m1` … `m15`. */
export const snowMaskAnim = (mask: number): string => `m${mask}`;

const MASKS = Array.from({ length: 15 }, (_v, k) => k + 1);

// ---------- the walls and floors defined ----------

defineBlock('tile:wall/rough', brokenStone, VARIANTS);
defineBlock('tile:wall/smoothed', smoothed, 1);
defineBlock('tile:wall/engraved', engraved, 1);
defineBlock('tile:wall/constructed', coursed, 1);
defineBlock('tile:fortification/rough', fortification, 1);
defineBlock('tile:undiscovered/rough', plain, 1);

defineFloor('tile:floor/rough', roughFloor, VARIANTS);
defineFloor('tile:floor/smoothed', smoothFloor, 1);
defineFloor('tile:floor/engraved', engravedFloor, 1);
defineFloor('tile:floor/constructed', pavedFloor, 1);
defineFloor('tile:floor/grass', grass, VARIANTS);

// The surfaces over a floor, in the surface's colour.
defineFloor('tile:floor/moss', moss, VARIANTS);
defineFloor('tile:floor/snow', snow, VARIANTS);
defineFloor('tile:floor/mud', mud, VARIANTS);
definePartialFloor('tile:floor/puddles', { idle: puddles, glint: poolGlint }, VARIANTS);
definePartialFloor('tile:floor/foot', { idle: plantFoot }, VARIANTS);
definePartialFloor('tile:floor/snow-edge', Object.fromEntries(MASKS.map((m) => [snowMaskAnim(m), snowEdge(m)])), VARIANTS);
definePartialFloor('tile:floor/snow-fringe', Object.fromEntries(MASKS.map((m) => [snowMaskAnim(m), snowFringe(m)])), VARIANTS);
defineFloor('tile:floor/ash', ash, 2);

// Natural rock by class: the rough wall, and the smoothed and engraved finishes of the rocks that take them.
const ORE_TONE = 0.7;
const GEM_TONE = 0.68;
defineBlock(refined('tile:wall/rough', 'soil'), soil, VARIANTS);
defineBlock(refined('tile:wall/rough', 'sand'), sand, 2);
defineBlock(refined('tile:wall/rough', 'clay'), clay, 2);
defineBlock(refined('tile:wall/rough', 'ore'), marked(brokenStone, ORE_TONE, oreMarks), VARIANTS);
defineBlock(refined('tile:wall/rough', 'gem'), marked(brokenStone, GEM_TONE, gemMarks), VARIANTS);
defineBlock(refined('tile:wall/rough', 'obsidian'), obsidianRock, 2);
defineBlock(refined('tile:wall/rough', 'ward'), toned(brokenStone, wardBands), 2);
defineBlock(refined('tile:wall/rough', 'ice'), iceBody, 2, { alpha: ICE_ALPHA, shine: iceShine });

const POLISHED: readonly (readonly [string, Texture, number, Glaze?])[] = [
  ['ore', marked(smoothed, ORE_TONE, oreMarks), 2],
  ['gem', marked(smoothed, GEM_TONE, gemMarks), 2],
  ['obsidian', obsidianSheen, 1],
  ['ward', toned(smoothed, wardBands), 1],
  ['ice', iceSmooth, 1, { alpha: ICE_ALPHA, shine: iceShine }],
];
for (const [by, texture, variants, glaze] of POLISHED) {
  defineBlock(refined('tile:wall/smoothed', by), texture, variants, glaze);
  defineBlock(refined('tile:wall/engraved', by), carve(texture), variants, glaze);
}

// Built walls by class: logs, plates, glass blocks.
defineBlock(refined('tile:wall/constructed', 'wood'), logs, 2);
defineBlock(refined('tile:wall/constructed', 'metal'), plates, 1);
defineBlock(refined('tile:wall/constructed', 'glass'), glassBody, 1, { alpha: GLASS_ALPHA, shine: glassBlockJoints });
defineBlock(refined('tile:fortification/rough', 'metal'), (face, a, b, px, py, variant) => (slit(face, a, b) ? 0.06 : plates(face, a, b, px, py, variant)), 1);

// Floors by class.
defineFloor(refined('tile:floor/rough', 'soil'), topOf(soil), VARIANTS);
defineFloor(refined('tile:floor/rough', 'sand'), topOf(sand), VARIANTS);
defineFloor(refined('tile:floor/rough', 'clay'), topOf(clay), 2);
defineFloor(refined('tile:floor/rough', 'ore'), roughOf(ORE_TONE, oreMarks), VARIANTS);
defineFloor(refined('tile:floor/rough', 'gem'), roughOf(GEM_TONE, gemMarks), VARIANTS);
defineFloor(refined('tile:floor/rough', 'obsidian'), topOf(obsidianRock), 2);
defineFloor(refined('tile:floor/rough', 'ward'), topOf(toned(asFace(roughFloor), wardBands)), 2);
defineFloor(refined('tile:floor/rough', 'ice'), iceFloor, 2);
const SLABS: readonly (readonly [string, Texture])[] = [
  ['ore', marked(asFace(smoothFloor), ORE_TONE, oreMarks)],
  ['gem', marked(asFace(smoothFloor), GEM_TONE, gemMarks)],
  ['obsidian', obsidianSheen],
  ['ward', toned(asFace(smoothFloor), wardBands)],
  ['ice', (_face, a, b, px, py, variant) => iceFloor(a, b, px, py, variant) * 0.98 + (smoothFloor(a, b, px, py, variant) < 0.9 ? -0.08 : 0)],
];
for (const [by, texture] of SLABS) {
  const slab = topOf(texture);
  defineFloor(refined('tile:floor/smoothed', by), slab, 1);
  // An engraved floor's ring round each slab's middle, carved into the class's slab.
  defineFloor(refined('tile:floor/engraved', by), (a, b, px, py, variant) => {
    const f = slab(a, b, px, py, variant);
    const d = Math.hypot(((a * 3) % 1) - 0.5, ((b * 3) % 1) - 0.5);
    return d > 0.22 && d < 0.3 ? f * 0.78 : f;
  }, 1);
}
defineFloor(refined('tile:floor/constructed', 'wood'), planks, 2);
defineFloor(refined('tile:floor/constructed', 'metal'), treadPlate, 1);
defineFloor(refined('tile:floor/constructed', 'glass'), glassPanes, 1);

// ---------- the cut ----------

/**
 * The hatching of a cut by material class: a pattern of dark pixels in frame px, repeating every
 * `w` × `h` px (each a divisor of 16 × 12, so neighbouring tiles join), `#` dark.
 */
const CUT_PATTERNS: Readonly<Record<string, readonly string[]>> = {
  soil: ['#...', '....', '..#.', '....'],
  sand: ['#.', '..', '.#', '..'],
  clay: ['###.', '....', '....', '.###', '....', '....'],
  ore: ['#.#.', '...#', '#.#.', '.#..'],
  gem: ['...#....', '..#.#...', '.#...#..', '..#.#...', '...#....', '........'],
  obsidian: ['##..', '#..#', '..##', '.##.'],
  ice: ['.#......', '###.....', '.#......', '.....#..', '....###.', '.....#..'],
  glass: ['......#.#.......', '.....#.#........', '....#.#.........', '................', '................', '................', '..............#.', '.............#.#', '#.............#.', '................', '................', '................'],
  ward: ['####', '....', '#.#.', '....', '....', '....'],
  wood: ['................', '..####......####', '##....######....', '................', '................', '................'],
  metal: ['#...', '.#.#', '..#.', '.#.#'],
};

/** A cut top hatched in a pattern (null: every fourth diagonal, the stone's). */
function defineCut(key: string, pattern: readonly string[] | null): void {
  defineSprite({
    key,
    size: BLOCK_SIZE,
    anchor: BLOCK_ANCHOR,
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const dark = (px: number, py: number): boolean => {
        if (pattern === null) return (px + py) % 4 === 0;
        const row = pattern[py % pattern.length] as string;
        return row[px % row.length] === '#';
      };
      drawBox(r, ctx.origin, ctx.basis, { ...UNIT, z: 1, dz: 0 }, (_f, _a, _b, px, py) => (dark(px, py) ? lv(CUT_HATCH) : lv(1)), 1, onlyFace('top'));
    },
  });
}

// The cut: the top of a block at the view's level whose tile above is not open; white with the
// hatching of `raster.ts`'s `cutTop`, so tinting it by the cut's colour draws exactly that.
defineCut('tile:cut/section', null);
for (const [by, pattern] of Object.entries(CUT_PATTERNS)) defineCut(refined('tile:cut/section', by), pattern);

/** The material classes whose cut is a vein: what the player digs for. */
export const CUT_VEIN_CLASSES: readonly string[] = ['ore', 'gem'];

/**
 * A vein's marks on the cut: its class's hatching alone, white, the rest of the diamond empty. The
 * terrain layer draws it over the vein's cut in the material's colour lightened, so the hatching
 * shows as coloured marks on the dark plane. The base key (the stone's diagonal) completes the
 * refinement chain; the layer draws only the vein classes' marks.
 */
function defineCutMarks(key: string, pattern: readonly string[] | null): void {
  defineSprite({
    key,
    size: BLOCK_SIZE,
    anchor: BLOCK_ANCHOR,
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const mark = (px: number, py: number): boolean => {
        if (pattern === null) return (px + py) % 4 === 0;
        const row = pattern[py % pattern.length] as string;
        return row[px % row.length] === '#';
      };
      drawBox(r, ctx.origin, ctx.basis, { ...UNIT, z: 1, dz: 0 }, (_f, _a, _b, px, py) => (mark(px, py) ? lv(1) : -1), 1, onlyFace('top'));
    },
  });
}

defineCutMarks('tile:cut/marks', null);
for (const by of CUT_VEIN_CLASSES) defineCutMarks(refined('tile:cut/marks', by), CUT_PATTERNS[by] as readonly string[]);

// ---------- ramps ----------

/** The view directions a ramp's high side may lie toward, as its animations. */
const RAMP_SIDES: Readonly<Record<string, readonly [number, number]>> = { pu: [1, 0], pv: [0, 1], mu: [-1, 0], mv: [0, -1] };

/** A ramp's step faces: the light of a pixel of strip `s` (0 lowest of 8). */
type RampShader = (face: Face, s: number, a: number, b: number, px: number, py: number) => number;

/** Bare ground: the rough slope. */
const rampRough: RampShader = (face, s, a, b, px, py) => {
  const n = hash01(s, Math.floor(a * 8), Math.floor(b * 8), 61);
  if (face === 'top') return BASE * (0.92 + n * 0.16) + (hash01(px, py, 62) < 0.05 ? 0.08 : 0);
  return BASE * 0.86 * FACE_LIGHT[face] * (0.92 + n * 0.1);
};

/** Earth: a soil slope, crumbly, with pebbles. */
const rampSoil: RampShader = (face, s, a, b, px, py) => {
  if (face === 'top') return soil('top', a, b * 0.125 + s * 0.125, px, py, 0);
  return BASE * 0.8 * FACE_LIGHT[face] * (0.9 + hash01(px, py, s, 63) * 0.12);
};

/** Grass: the slope grassed, each step's riser the bare earth under the turf. */
const rampGrass: RampShader = (face, _s, a, b, px, py) => {
  if (face === 'top') return grass(a, b, px, py, 0);
  return 0.5 * FACE_LIGHT[face] * (0.9 + hash01(px, py, 64) * 0.12);
};

/** Worked slabs: smooth, each step's nose lit, the risers coursed. */
const rampWorked: RampShader = (face, s, a, b, px, py) => {
  if (face === 'top') return (s % 2 === 1 && b > 0.7) || a > 0.92 ? 1 : 0.9 + (hash01(px, py, 65) - 0.5) * 0.03;
  return 0.9 * FACE_LIGHT[face];
};

/** Planks: wooden boards across the slope. */
const rampWood: RampShader = (face, s, a, b, px, py) => {
  if (face === 'top') return planks(a, (s % 4) * 0.25 + b * 0.25, px, py, 0);
  return 0.7 * FACE_LIGHT[face];
};

/** A ramp in four directions: eight strips, each a step higher toward the high side. */
function defineRamp(key: string, shader: RampShader): void {
  defineSprite({
    key,
    size: BLOCK_SIZE,
    anchor: BLOCK_ANCHOR,
    facings: 1,
    frames: { pu: 1, pv: 1, mu: 1, mv: 1 },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const [du, dv] = RAMP_SIDES[ctx.anim] ?? [-1, 0];
      const steps = 8;
      for (let s = 0; s < steps; s += 1) {
        // Strip s, from the low side (s = 0) to the high side, each a step higher.
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        let u = 0;
        let v = 0;
        let su = 1;
        let sv = 1;
        if (du === -1) {
          u = 1 - t1;
          su = t1 - t0;
        } else if (du === 1) {
          u = t0;
          su = t1 - t0;
        } else if (dv === -1) {
          v = 1 - t1;
          sv = t1 - t0;
        } else {
          v = t0;
          sv = t1 - t0;
        }
        drawBox(r, ctx.origin, ctx.basis, { u, v, z: 0, du: su, dv: sv, dz: (s + 1) / steps }, (face, a, b, px, py) => lv(shader(face, s, a, b, px, py)));
      }
    },
  });
}

defineRamp('tile:ramp/rough', rampRough);
defineRamp('tile:ramp/grass', rampGrass);
defineRamp('tile:ramp/constructed', rampWorked);
defineRamp(refined('tile:ramp/rough', 'soil'), rampSoil);
defineRamp(refined('tile:ramp/constructed', 'wood'), rampWood);

// ---------- stairs ----------

/**
 * How a flight of stairs is drawn: its footing and its treads. Every stair is a spiral round a
 * newel (T-1127): up, seven wedge treads winding up round a post to a level's height, outlined like
 * a thing standing on the floor; down, a round hole in the floor with the post and the treads
 * winding down into the dark; up/down, the hole with the spiral rising out of it. The same from
 * every side, so one picture serves every camera turn.
 */
interface StairLook {
  /** The floor under the steps. */
  readonly footing: FloorTexture;
  /** A tread or riser pixel of step `s` (0 lowest). */
  readonly step: (face: Face, s: number, a: number, b: number, px: number, py: number) => number;
}

/** Worked stone: a smoothed footing and plain lit steps. */
const STAIR_WORKED: StairLook = {
  footing: (a, b, px, py) => smoothFloor(a, b, px, py, 0) * 0.92,
  step: (face, _s, a, b) => 0.95 * FACE_LIGHT[face] * (face === 'top' && (a > 0.85 || b > 0.85) ? 1.05 : 1),
};

/** Wood: a plank footing and plank treads with a dark nosing. */
const STAIR_WOOD: StairLook = {
  footing: (a, b, px, py) => planks(a, b, px, py, 0) * 0.94,
  step: (face, s, a, b, px, py) => {
    if (face !== 'top') return 0.66 * FACE_LIGHT[face] * (b > 0.8 ? 0.8 : 1);
    if (a > 0.88 || b > 0.88) return 0.62;
    return planks(a, 0.25 * (s % 4) + b * 0.25, px, py, 1);
  },
};

/** Earth: steps cut in soil, crumbly, their edges worn. */
const STAIR_SOIL: StairLook = {
  footing: topOf(soil),
  step: (face, s, a, b, px, py) => {
    const n = hash01(px, py, s, 171);
    if (face === 'top') return BASE * (0.94 + n * 0.14) * (a > 0.85 || b > 0.85 ? 1.06 : 1);
    return BASE * 0.86 * FACE_LIGHT[face] * (0.9 + n * 0.12);
  },
};

/** The treads of a full turn: seven round the newel, each a seventh of a turn on. */
const SPIRAL_TREADS = 7;
/** A tread's centre's distance from the newel, and its half width, in tiles. */
const SPIRAL_RADIUS = 0.27;
const TREAD_HALF = 0.15;
/** The round hole of a down stair: its rim's square in the tile, and its lip's inner radius (of 0.5). */
const HOLE_FROM = 0.08;
const HOLE_LIP = 0.45;
/** How fast a step's light falls with its depth below the floor, and the least it falls to. */
const DEEP_FALL = 0.8;
const DEEP_MIN = 0.15;

/** A stair's footing under the steps. */
function stairFloor(r: Raster, ctx: SpriteDrawContext, look: StairLook): void {
  drawBox(r, ctx.origin, ctx.basis, { ...UNIT, dz: 0 }, (_f, a, b, px, py) => lv(look.footing(a, b, px, py, 0)), 1, onlyFace('top'));
}

/** The light left at height `z` below the floor (1 at and above it). */
const deep = (z: number): number => (z < 0 ? Math.max(DEEP_MIN, 1 + z * DEEP_FALL) : 1);

/**
 * A spiral stair round the tile's centre: `n` treads from height `z0` winding round to `z1`, from
 * the front round counter-clockwise on screen, and the newel from `newel[0]` to `newel[1]`, drawn
 * back to front. Outlined when it stands on the floor; seen only through `clip` (the hole) when it
 * goes down.
 */
function spiral(r: Raster, ctx: SpriteDrawContext, look: StairLook, z0: number, z1: number, n: number, newel: readonly [number, number], clip?: Uint8Array): void {
  const { origin: o, basis: b } = ctx;
  const parts: { key: number; draw: (t: Raster) => void }[] = [];
  for (let k = 0; k < n; k += 1) {
    const th = Math.PI / 4 + (k * 2 * Math.PI) / SPIRAL_TREADS;
    const cu = 0.5 + SPIRAL_RADIUS * Math.cos(th);
    const cv = 0.5 + SPIRAL_RADIUS * Math.sin(th);
    const z = z0 + ((k + 1) * (z1 - z0)) / n;
    const box = { u: cu - TREAD_HALF, v: cv - TREAD_HALF, z: z - 0.08, du: 2 * TREAD_HALF, dv: 2 * TREAD_HALF, dz: 0.08 };
    parts.push({ key: cu + cv + z * 0.01, draw: (t) => drawBox(t, o, b, box, (face, a, bb, px, py) =>
      lv((face === 'top' ? look.step('top', k, a, bb, px, py) * (a > 0.8 || bb > 0.8 ? 1.08 : 1) : 0.62 * FACE_LIGHT[face]) * deep(z))) });
  }
  parts.push({ key: 1, draw: (t) => drawBox(t, o, b, { u: 0.43, v: 0.43, z: newel[0], du: 0.14, dv: 0.14, dz: newel[1] - newel[0] }, (face, _a, bb) =>
    lv((face === 'top' ? 0.95 : 0.78 * FACE_LIGHT[face]) * deep(newel[1] - bb * (newel[1] - newel[0])))) });
  parts.sort((p, q) => p.key - q.key);
  const t = new Raster(r.width, r.height);
  for (const p of parts) p.draw(t);
  if (clip === undefined) outline(t);
  for (let y = 0; y < t.height; y += 1) for (let x = 0; x < t.width; x += 1) {
    const at = (y * t.width + x) * 4;
    const a = t.data[at + 3] as number;
    if (a === 0 || (clip !== undefined && clip[y * t.width + x] !== 1)) continue;
    r.set(x, y, ((t.data[at] as number) << 16) | ((t.data[at + 1] as number) << 8) | (t.data[at + 2] as number), a / 255);
  }
}

/** The round hole of a down stair, dark and darker toward its far side, a lit near lip and a dark far one: answers its pixels. */
function roundHole(r: Raster, ctx: SpriteDrawContext): Uint8Array {
  const box = { u: HOLE_FROM, v: HOLE_FROM, z: 0, du: 1 - 2 * HOLE_FROM, dv: 1 - 2 * HOLE_FROM, dz: 0 };
  const mask = new Raster(r.width, r.height);
  drawBox(mask, ctx.origin, ctx.basis, box, (_f, a, bb) => ((a - 0.5) ** 2 + (bb - 0.5) ** 2 > 0.25 ? -1 : 0xffffff), 1, onlyFace('top'));
  drawBox(r, ctx.origin, ctx.basis, box, (_f, a, bb) => {
    const d = Math.sqrt((a - 0.5) ** 2 + (bb - 0.5) ** 2);
    if (d > 0.5) return -1;
    if (d > HOLE_LIP) return lv(a + bb > 1 ? 0.98 : 0.3);
    return lv(0.1 + (a + bb) * 0.12);
  }, 1, onlyFace('top'));
  const out = new Uint8Array(r.width * r.height);
  for (let k = 0; k < out.length; k += 1) out[k] = (mask.data[k * 4 + 3] as number) > 0 ? 1 : 0;
  return out;
}

/** The spiral going down through a hole into the level below. */
function spiralDown(r: Raster, ctx: SpriteDrawContext, look: StairLook): void {
  spiral(r, ctx, look, -1.1, -0.05, 6, [-1.2, -0.02], roundHole(r, ctx));
}

/** The spiral rising out of the floor to a level's height. */
function spiralUp(r: Raster, ctx: SpriteDrawContext, look: StairLook): void {
  spiral(r, ctx, look, 0, 0.98, SPIRAL_TREADS, [0, 1.05]);
}

/** The three stairs in a look: `tile:stair/up`, `down` and `updown`, each refined by `by` when given. */
function defineStairs(look: StairLook, by: string | null): void {
  const key = (base: string): string => (by === null ? base : refined(base, by));
  const stair = (k: string, draw: (r: Raster, ctx: SpriteDrawContext) => void): void =>
    defineSprite({ key: k, size: BLOCK_SIZE, anchor: BLOCK_ANCHOR, facings: 1, frames: { idle: 1 }, tint: 'material', draw });
  stair(key('tile:stair/up'), (r, ctx) => {
    stairFloor(r, ctx, look);
    spiralUp(r, ctx, look);
  });
  stair(key('tile:stair/down'), (r, ctx) => {
    stairFloor(r, ctx, look);
    spiralDown(r, ctx, look);
  });
  stair(key('tile:stair/updown'), (r, ctx) => {
    stairFloor(r, ctx, look);
    spiralDown(r, ctx, look);
    spiralUp(r, ctx, look);
  });
}

defineStairs(STAIR_WORKED, null);
defineStairs(STAIR_WOOD, 'wood');
defineStairs(STAIR_SOIL, 'soil');

// ---------- boulders ----------

/** A boulder's stone: lit round its upper side, by class. */
type BoulderShader = (face: Face, a: number, b: number, px: number, py: number) => number;

function defineBoulder(key: string, shader: BoulderShader): void {
  defineSprite({
    key,
    size: BOULDER_SIZE,
    anchor: BOULDER_ANCHOR,
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      drawBox(r, ctx.origin, ctx.basis, { u: 0.2, v: 0.2, z: 0, du: 0.6, dv: 0.6, dz: 0.45 }, (face, a, b, px, py) => lv(shader(face, a, b, px, py)));
      outline(r);
    },
  });
}

const boulderStone: BoulderShader = (face, a, b) => {
  const n = hash01(Math.floor(a * 6), Math.floor(b * 6), 71);
  const round = face === 'top' ? 1 - Math.hypot(a - 0.4, b - 0.4) * 0.5 : 1 - b * 0.3;
  return BASE * FACE_LIGHT[face] * round * (n < 0.2 ? 1.15 : 1);
};

defineBoulder('tile:boulder/rough', boulderStone);
defineBoulder(refined('tile:boulder/rough', 'ore'), (face, a, b, px, py) => {
  const m = oreMarks(face, a, b, px, py, 1);
  return m >= 0 ? m * FACE_LIGHT[face] : boulderStone(face, a, b, px, py) * ORE_TONE;
});
defineBoulder(refined('tile:boulder/rough', 'gem'), (face, a, b, px, py) => {
  const m = gemMarks(face, a * 0.8 + 0.1, b, px, py, 2);
  return m >= 0 ? m * FACE_LIGHT[face] : boulderStone(face, a, b, px, py) * GEM_TONE;
});

// A barrow's stone (03 § Barrows): one tall slab set on end, narrower at its head, with a band of
// three cut notches across its face. Provisional art.
defineSprite({
  key: 'tile:boulder/barrow',
  size: { w: 40, h: 84 },
  anchor: { x: 20, y: 70 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    const slab = (grow: number, z: number, dz: number): void => drawBox(r, ctx.origin, ctx.basis, { u: 0.22 - grow, v: 0.34 - grow, z, du: 0.56 + grow * 2, dv: 0.32 + grow * 2, dz }, (face, a, b, px, py) => {
      const notch = face !== 'top' && z === 0 && b > 0.2 && b < 0.3 && Math.floor(a * 7) % 2 === 1;
      return lv(boulderStone(face, a, b, px, py) * (notch ? 0.6 : 1.25));
    });
    slab(0, 0, 1.4);
    slab(-0.07, 1.4, 0.25);
    outline(r);
  },
});

// A boulder of bone: a pale heap, a skull on a few long bones.
defineSprite({
  key: refined('tile:boulder/rough', 'bone'),
  size: BOULDER_SIZE,
  anchor: BOULDER_ANCHOR,
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    const o = ctx.origin;
    const b = ctx.basis;
    // Long bones lying across the heap, each a shaft with a knob at each end.
    const bones: readonly (readonly [number, number, number, number])[] = [
      [0.18, 0.62, 0.82, 0.38],
      [0.3, 0.25, 0.72, 0.8],
      [0.2, 0.45, 0.75, 0.62],
    ];
    for (const [u0, v0, u1, v1] of bones) {
      const p0 = { x: Math.round(o.x + u0 * b.ax + v0 * b.bx), y: Math.round(o.y + u0 * b.ay + v0 * b.by - 2) };
      const p1 = { x: Math.round(o.x + u1 * b.ax + v1 * b.bx), y: Math.round(o.y + u1 * b.ay + v1 * b.by - 2) };
      r.line(p0.x, p0.y, p1.x, p1.y, lv(0.94));
      r.line(p0.x, p0.y + 1, p1.x, p1.y + 1, lv(0.66));
      for (const p of [p0, p1]) {
        r.rect(p.x - 1, p.y - 1, 3, 2, lv(1));
        r.rect(p.x - 1, p.y + 1, 3, 1, lv(0.7));
      }
    }
    // The skull: a dome lit on top, two dark sockets, the jaw below.
    const cx = Math.round(o.x + 0.5 * b.ax + 0.5 * b.bx);
    const cy = Math.round(o.y + 0.5 * b.ay + 0.5 * b.by) - 6;
    for (let y = -4; y <= 4; y += 1) {
      for (let x = -4; x <= 4; x += 1) {
        if (x * x + y * y * 1.3 > 20) continue;
        r.set(cx + x, cy + y, lv(y < -1 ? 1 : y < 2 ? 0.88 : 0.72));
      }
    }
    r.rect(cx - 2, cy, 2, 2, lv(0.18));
    r.rect(cx + 1, cy, 2, 2, lv(0.18));
    r.set(cx, cy + 2, lv(0.3));
    r.rect(cx - 2, cy + 5, 5, 1, lv(0.68));
    r.set(cx - 1, cy + 5, lv(0.3));
    r.set(cx + 1, cy + 5, lv(0.3));
    outline(r);
  },
});

// ---------- flowers and the web ----------

defineSprite({
  key: 'tile:flowers/small',
  size: FLOOR_SIZE,
  anchor: FLOOR_ANCHOR,
  facings: 1,
  frames: { idle: VARIANTS },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    const count = 3 + ctx.frame;
    for (let k = 0; k < count; k += 1) {
      const x = Math.round(ctx.origin.x + (hash01(ctx.frame, k, 81) - 0.5) * 18);
      const y = Math.round(ctx.origin.y + 6 + hash01(ctx.frame, k, 82) * 12);
      r.set(x, y, lv(1));
      r.set(x + 1, y, lv(0.8));
      r.set(x, y - 1, lv(0.9));
      r.set(x, y + 1, grey(40));
    }
  },
});

/** The web's silk, pale and a little see-through. */
const SILK = 0xdcdcd4;
const SILK_ALPHA = 0.8;

// A spider's web strung across the tile, facing the viewer: spokes from a hub and a spiral round them.
defineSprite({
  key: 'fx:web',
  size: WEB_SIZE,
  anchor: WEB_ANCHOR,
  facings: 1,
  frames: { idle: 1 },
  tint: 'none',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    // The hub a little above the diamond's centre; the frame's top is `WEB_ANCHOR.y` px above that centre.
    const cx = Math.round(ctx.origin.x);
    const base = Math.round(ctx.origin.y) + ISO_HALF_H;
    const cy = base - 9;
    const top = base - WEB_ANCHOR.y + 1;
    const spokes = 8;
    const reach = (k: number): number => 12 + hash01(k, 181) * 2.5;
    for (let k = 0; k < spokes; k += 1) {
      const t = (k / spokes) * 2 * Math.PI + 0.2;
      r.line(cx, cy, Math.round(cx + Math.cos(t) * reach(k)), Math.round(cy + Math.sin(t) * reach(k) * 0.9), SILK, SILK_ALPHA * 0.85);
    }
    // The spiral: each turn a ring of chords between the spokes, sagging a little.
    for (let ring = 1; ring <= 4; ring += 1) {
      for (let k = 0; k < spokes; k += 1) {
        const t0 = (k / spokes) * 2 * Math.PI + 0.2;
        const t1 = ((k + 1) / spokes) * 2 * Math.PI + 0.2;
        const rad = ring * 3.1;
        r.line(Math.round(cx + Math.cos(t0) * rad), Math.round(cy + Math.sin(t0) * rad * 0.9), Math.round(cx + Math.cos(t1) * rad), Math.round(cy + Math.sin(t1) * rad * 0.9) + 1, SILK, SILK_ALPHA);
      }
    }
    // Anchor threads out to the tile's corners, and the hub.
    r.line(cx, cy - 12, cx, top, SILK, SILK_ALPHA * 0.7);
    r.line(cx - 12, cy + 2, cx - 15, base - 1, SILK, SILK_ALPHA * 0.7);
    r.line(cx + 12, cy + 2, cx + 14, base - 1, SILK, SILK_ALPHA * 0.7);
    r.rect(cx - 1, cy - 1, 2, 2, 0xffffff, 0.9);
  },
});
