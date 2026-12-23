/**
 * T-955: the art of spells, combat effects, skeletons and weather (23 § Graphical mode ›
 * Projectiles and effects, Fluids, fire and weather, Items; `01-architecture/graphical-mode.md`
 * § The sprite atlas). Every picture is drawn here by code, in whole pixels, in the classic style:
 * glows in hard bands with a dithered rim, solid things (ammunition, bones) lit on top, shaded
 * below at 0.8 and 0.6 and outlined one pixel dark. No random stream: every variation is `hash01`.
 *
 * Light carries its own colour, so every effect is drawn in colour (`tint: 'none'`): a material's
 * multiply would grey a fireball. The one exception is the sling stone, drawn in greys and tinted
 * by its stone (`tint: 'material'`).
 *
 * The keys, and the animations the effects layer (T-943) and the weather layer (T-938) pick:
 *
 * - `fx:ammo/<ammo id>` (arrow, bolt, sling_stone): `fly`, {@link FLIGHT_DIRECTIONS} frames, frame
 *   k pointing k × 22.5° clockwise from the screen's right ({@link flightFrame}). The anchor is the
 *   missile's centre.
 * - `fx:<spell id>`, every row of `spells`: `cast` 4 frames at the caster, `impact` 6 at the target
 *   (Ward and Dread on each creature they touch, Call on the summon's tile, Firebloom on the
 *   centre of its 3 × 3), and for the four that fly (`emberbolt`, `emberbolt_brimstone`,
 *   `firebloom`, `frostbind`) `fly` 4 frames (the orb, flickering) and `trail` 4 (sparks, brightest
 *   first: frame k is drawn at the k-th point behind the orb). The anchor is the tile's top centre,
 *   or the missile's centre in flight.
 * - `fx:swing/<class>` ({@link swingKey}): a melee blow's arc, `swing` 3 frames, two drawn facings
 *   (toward +u and toward −v), for the weapon classes `axe`, `dagger`, `hammer`, `mace`, `pick`,
 *   `spear`, `staff`, `sword`, and for natural attacks `bite`, `claw`, `gore` and `blow`.
 * - `fx:hit`: the hit flash, `flash` 3 frames, at the struck creature's chest.
 * - `fx:ward/shell`: the ward's dome, `shell` 1 frame, drawn faint over a warded creature; and
 *   `fx:ward/glance`, `glance` 3 frames, two drawn facings (struck from +u and from −v): the dome
 *   flaring where a hit the ward stopped struck it. The anchor is the tile's top centre, as Ward's.
 * - `fx:blood/<0 … 2>` ({@link bloodStainKey}): a stain on the floor, `stain` 1 frame; and
 *   `fx:blood/spray`, `spray` 4 frames, the drops a wound throws.
 * - `skeleton:<body plan>`, every row of `bodyPlans`: the bones lying on the floor, `idle` 1 frame.
 * - Weather ({@link WEATHER_FX}): `fx:weather/rain` (`fall` 1, `splash` 3), `fx:weather/snow`
 *   (`fall` 4), `fx:weather/storm` (`strike` 4, a lightning stroke down to its tile; the white flash
 *   of the outdoors is the layer's fill), and the veils `fx:veil/heat` (`shimmer` 4) and
 *   `fx:veil/frost` (`rime` 2), one per outdoor tile. Fog is `fx:fog/bank` (`idle` 1), a soft puff
 *   in white that the layer tints and thins tile by tile into banks.
 * - `fx:blast` and `fx:blast/rune`: a charge's blast at its face, `burst` 6 frames (a keg or a cask
 *   of oil; a burst rune).
 *
 * The battle of T-921's mock is the reference: its bolts and arrows, fireball with trail, burst and
 * scorch, chain lightning (here Daze's stroke and the storm), frost bolt, magic missiles (here the
 * motes of every cast), the hexer's hex (here Dread) and hit flashes, ported from canvas gradients
 * to banded pixel glows.
 */

import { defineSprite, type SpriteDrawContext } from '../registry';
import { ditherThreshold, hash01, mix, outline, type Point, Raster, type Rgb, shade } from '../raster';

// ---------- the keys and the animations ----------

/** The screen directions a missile in flight is drawn in: frame k points k × 22.5° clockwise from the right. */
export const FLIGHT_DIRECTIONS = 16;

/** The `fly` frame of a missile moving by (dx, dy) on the screen (y down). */
export function flightFrame(dx: number, dy: number): number {
  if (dx === 0 && dy === 0) return 0;
  const k = Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * FLIGHT_DIRECTIONS);
  return ((k % FLIGHT_DIRECTIONS) + FLIGHT_DIRECTIONS) % FLIGHT_DIRECTIONS;
}

/** A missile's key by its ammunition row. */
export function ammoKey(ammoId: string): string {
  return `fx:ammo/${ammoId}`;
}

/** A spell's key by its spells row. */
export function spellKey(spellId: string): string {
  return `fx:${spellId}`;
}

/** The ward's shell, `shell` 1 frame: the dome a ward closed, kept faint over its creature while the ward lasts. */
export const WARD_SHELL_KEY = 'fx:ward/shell';

/** A hit the ward stopped, `glance` {@link GLANCE_FRAMES} frames, two drawn facings: the shell flaring where it was struck. */
export const WARD_GLANCE_KEY = 'fx:ward/glance';
export const GLANCE_FRAMES = 3;

/** The weapon classes of the melee weapons, each with an arc of its own. */
export const SWING_CLASSES = ['axe', 'dagger', 'hammer', 'mace', 'pick', 'spear', 'staff', 'sword'] as const;

/** The arcs of natural attacks, by what they do: jaws, raking claws, a horn or beak, a blow. */
export const NATURAL_SWINGS = ['bite', 'claw', 'gore', 'blow'] as const;

/**
 * The swing arc of a blow: a melee weapon's class when the blow is a weapon's, else the natural
 * attack's (a bite's jaws, a claw's or any other cut's rake, a thrust's horn, any other blow's
 * puff). A ranged weapon used in melee strikes as a blow.
 */
export function swingKey(weaponClass: string | null, attack?: { readonly name: string; readonly type: string }): string {
  if (weaponClass !== null && (SWING_CLASSES as readonly string[]).includes(weaponClass)) return `fx:swing/${weaponClass}`;
  if (weaponClass === null && attack !== undefined) {
    if (attack.name === 'bite') return 'fx:swing/bite';
    if (attack.type === 'edge') return 'fx:swing/claw';
    if (attack.type === 'pierce') return 'fx:swing/gore';
  }
  return 'fx:swing/blow';
}

/** How many blood stains are drawn; a tile picks one by its hash. */
export const BLOOD_STAIN_VARIANTS = 3;

/** The blood stain of a tile with hash `h` (any whole number). */
export function bloodStainKey(h: number): string {
  return `fx:blood/${((Math.floor(h) % BLOOD_STAIN_VARIANTS) + BLOOD_STAIN_VARIANTS) % BLOOD_STAIN_VARIANTS}`;
}

/** The bones of a body plan. */
export function skeletonKey(plan: string): string {
  return `skeleton:${plan}`;
}

/** The sprites each weather state draws over the outdoors (`weatherStates`); clear and overcast draw none. */
export const WEATHER_FX: Readonly<Record<string, readonly string[]>> = Object.freeze({
  clear: [],
  overcast: [],
  rain: ['fx:weather/rain'],
  storm: ['fx:weather/rain', 'fx:weather/storm'],
  snow: ['fx:weather/snow'],
  fog: ['fx:fog/bank'],
  heatwave: ['fx:veil/heat'],
  cold_snap: ['fx:veil/frost'],
});

// ---------- colours ----------

/** A light's four bands, hottest first, and the smoke it leaves. */
interface Pal {
  readonly core: Rgb;
  readonly hot: Rgb;
  readonly mid: Rgb;
  readonly edge: Rgb;
  readonly smoke: Rgb;
}

const FIRE: Pal = { core: 0xfff8d0, hot: 0xffd040, mid: 0xff8a20, edge: 0xc83810, smoke: 0x3a302a };
const BRIMSTONE: Pal = { core: 0xfcffc8, hot: 0xeef048, mid: 0xb8c820, edge: 0x5e7a14, smoke: 0x4a4828 };
const RUBY: Pal = { core: 0xffd8a8, hot: 0xffa050, mid: 0xf04030, edge: 0x98103a, smoke: 0x3a2228 };
const FROST: Pal = { core: 0xf4fcff, hot: 0xc8ecff, mid: 0x78b8f0, edge: 0x7458c8, smoke: 0xb8d0e8 };
const DAZE: Pal = { core: 0xffffff, hot: 0xe8f4ff, mid: 0xa8d0ff, edge: 0x6080d8, smoke: 0x8898c0 };
const DREAD: Pal = { core: 0xd8ff90, hot: 0xa070f0, mid: 0x4838b0, edge: 0x241a5a, smoke: 0x1a1430 };
const MEND: Pal = { core: 0xf0fff0, hot: 0xa0f4a8, mid: 0x30c060, edge: 0x10703c, smoke: 0x60a070 };
const WARD: Pal = { core: 0xf0ffff, hot: 0xa0f4f4, mid: 0x40c8d8, edge: 0x1e7898, smoke: 0x80c0c8 };
const CALL: Pal = { core: 0xfffff0, hot: 0xfff0a0, mid: 0xf0c040, edge: 0xb07818, smoke: 0x806030 };
/** T-1481: Raise: bone light over a dull red. */
const GRAVE: Pal = { core: 0xfffbea, hot: 0xe8e0c8, mid: 0xb8a47c, edge: 0x8a2a22, smoke: 0x4a4438 };
const RUNE: Pal = { core: 0xf0ffff, hot: 0x90f8ff, mid: 0x30c0e0, edge: 0x1a6890, smoke: 0x6a7078 };

const WHITE: Rgb = 0xffffff;
const STAR: Rgb = 0xfff0a0;
const STEEL: Rgb = 0xd8dde4;
/** An arrow's fletching: red, so its tail never reads as its head. */
const FLETCH: Rgb = 0xc84838;
const BLOOD: Rgb = 0x8a1010;
const BLOOD_DARK: Rgb = 0x5a0808;
const BLOOD_WET: Rgb = 0xc03030;
const BONE: Rgb = 0xe8e0c8;
const SCORCH: Rgb = 0x16100c;
const DUST: Rgb = 0x9a8e7c;
const ROCK: Rgb = 0x8a8682;

/** A floor ellipse's height over its width: the floor diamond's 24 over 32. */
const FLOOR = 0.75;

// ---------- primitives ----------

function put(r: Raster, x: number, y: number, c: Rgb, a = 1): void {
  r.set(Math.round(x), Math.round(y), c, a);
}

/** Every pixel of an ellipse, with its distance from the centre (0 … 1). */
function field(cx: number, cy: number, rx: number, ry: number, fn: (x: number, y: number, d: number) => void): void {
  if (rx <= 0 || ry <= 0) return;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= 1) fn(x, y, d);
    }
  }
}

/** A filled ellipse in one colour. */
function blob(r: Raster, cx: number, cy: number, rx: number, ry: number, c: Rgb, a = 1): void {
  field(cx, cy, rx, ry, (x, y) => r.set(x, y, c, a));
}

/** A light: hard bands (core, hot, mid) and a dithered rim, `squash` flattening it (FLOOR for one lying on the floor). */
function glow(r: Raster, cx: number, cy: number, rad: number, pal: Pal, a = 1, squash = 1): void {
  field(cx, cy, rad, rad * squash, (x, y, d) => {
    if (d < 0.32) r.set(x, y, pal.core, a);
    else if (d < 0.58) r.set(x, y, pal.hot, a);
    else if (d < 0.8) r.set(x, y, pal.mid, a * 0.9);
    else if ((1 - d) / 0.2 > ditherThreshold(x, y)) r.set(x, y, pal.edge, a * 0.75);
  });
}

/** A dithered haze: a share `t` of its pixels, falling off to its rim. */
function haze(r: Raster, cx: number, cy: number, rx: number, ry: number, c: Rgb, t: number, a = 1): void {
  field(cx, cy, rx, ry, (x, y, d) => {
    if (t * (1 - d * d) > ditherThreshold(x, y)) r.set(x, y, c, a);
  });
}

/** An ellipse's outline, one pixel; `from` and `to` (radians, y down) draw an arc of it. */
function ring(r: Raster, cx: number, cy: number, rx: number, ry: number, c: Rgb, a = 1, from = 0, to = 2 * Math.PI): void {
  const n = Math.max(12, Math.ceil(Math.abs(to - from) * Math.max(rx, ry) * 1.6));
  let last = '';
  for (let k = 0; k <= n; k += 1) {
    const t = from + ((to - from) * k) / n;
    const x = Math.round(cx + Math.cos(t) * rx);
    const y = Math.round(cy + Math.sin(t) * ry);
    const at = `${x},${y}`;
    if (at === last) continue;
    last = at;
    r.set(x, y, c, a);
  }
}

/** A line `w` pixels thick. */
function thick(r: Raster, x0: number, y0: number, x1: number, y1: number, c: Rgb, w: number, a = 1): void {
  const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  for (let k = 0; k < w; k += 1) {
    const o = k - Math.floor((w - 1) / 2);
    if (steep) r.line(x0 + o, y0, x1 + o, y1, c, a);
    else r.line(x0, y0 + o, x1, y1 + o, c, a);
  }
}

/** A four-point star: arms `len` long, the centre and the arms' roots in `core`. */
function star(r: Raster, cx: number, cy: number, len: number, core: Rgb, arm: Rgb, a = 1): void {
  for (let k = 1; k <= len; k += 1) {
    const c = k <= len / 2 ? core : arm;
    put(r, cx + k, cy, c, a);
    put(r, cx - k, cy, c, a);
    put(r, cx, cy + k, c, a);
    put(r, cx, cy - k, c, a);
  }
  for (let k = 1; k <= Math.floor(len / 3); k += 1) {
    put(r, cx + k, cy + k, arm, a * 0.8);
    put(r, cx - k, cy + k, arm, a * 0.8);
    put(r, cx + k, cy - k, arm, a * 0.8);
    put(r, cx - k, cy - k, arm, a * 0.8);
  }
  put(r, cx, cy, core, a);
}

/** A flame tongue standing on (x, base), `h` tall, swaying by `seed`. */
function flame(r: Raster, x: number, base: number, h: number, half: number, pal: Pal, seed: number, a = 1): void {
  for (let j = 0; j < h; j += 1) {
    const t = j / h;
    const hw = Math.max(0, Math.round(half * (1 - t * t) + (t < 0.15 ? 0 : -0.2)));
    const sway = Math.round(Math.sin(j * 0.55 + seed * 1.7) * (0.4 + t * 1.2));
    for (let i = -hw; i <= hw; i += 1) {
      const inner = Math.abs(i) <= hw * 0.4;
      const c = t > 0.8 ? pal.edge : inner ? (t < 0.45 ? pal.core : pal.hot) : Math.abs(i) === hw && hw > 1 ? pal.edge : pal.mid;
      put(r, x + i + sway, base - j, c, a);
    }
  }
}

/** Sparks thrown from (cx, cy) at time t (0 … 1): `n` of them, up to `reach` px away, rising and falling. */
function sparks(r: Raster, seed: number, cx: number, cy: number, n: number, reach: number, t: number, colors: readonly Rgb[], a = 1, lift = 8): void {
  for (let k = 0; k < n; k += 1) {
    const an = hash01(seed, k, 1) * 2 * Math.PI;
    const sp = (0.45 + hash01(seed, k, 2) * 0.55) * reach * t;
    const x = cx + Math.cos(an) * sp;
    const y = cy + Math.sin(an) * sp * FLOOR - lift * 4 * t * (1 - t) * (0.5 + hash01(seed, k, 3));
    const c = colors[k % colors.length] as Rgb;
    put(r, x, y, c, a);
    if (hash01(seed, k, 4) < 0.4) put(r, x + 1, y, c, a);
  }
}

/** A smoke puff, dithered, darker below. */
function puff(r: Raster, cx: number, cy: number, rad: number, c: Rgb, t: number, a = 1): void {
  haze(r, cx, cy, rad, rad * 0.8, shade(c, 0.8), t, a);
  haze(r, cx - rad * 0.2, cy - rad * 0.25, rad * 0.65, rad * 0.5, shade(c, 1.25), t, a);
}

/** A jagged stroke from (x0, y0) to (x1, y1): an outer glow, a body and a white core. */
function stroke(r: Raster, seed: number, x0: number, y0: number, x1: number, y1: number, pal: Pal, jag: number, a = 1): void {
  const pts: Point[] = [{ x: x0, y: y0 }];
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
  for (let k = 1; k < n; k += 1) {
    const t = k / n;
    pts.push({ x: x0 + (x1 - x0) * t + (hash01(seed, k, 7) - 0.5) * 2 * jag, y: y0 + (y1 - y0) * t + (hash01(seed, k, 8) - 0.5) * jag });
  }
  pts.push({ x: x1, y: y1 });
  for (let k = 1; k < pts.length; k += 1) {
    const p = pts[k - 1] as Point;
    const q = pts[k] as Point;
    thick(r, Math.round(p.x), Math.round(p.y), Math.round(q.x), Math.round(q.y), pal.mid, 3, a * 0.55);
  }
  for (let k = 1; k < pts.length; k += 1) {
    const p = pts[k - 1] as Point;
    const q = pts[k] as Point;
    r.line(Math.round(p.x), Math.round(p.y), Math.round(q.x), Math.round(q.y), pal.core, a);
  }
}

/** A swept arc about (cx, cy): from angle a0 to a1 (radians, y down), thickest mid-sweep, its outer edge bright. */
function sweep(r: Raster, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, wMax: number, lead: Rgb, body: Rgb, a = 1): void {
  const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) * rx * 1.6));
  for (let k = 0; k <= n; k += 1) {
    const t = k / n;
    const ang = a0 + (a1 - a0) * t;
    const w = Math.max(1, Math.round(wMax * Math.sin(Math.PI * Math.min(1, t * 1.15))));
    for (let j = 0; j < w; j += 1) {
      const f = 1 - j / Math.max(rx, 1);
      put(r, cx + Math.cos(ang) * rx * f, cy + Math.sin(ang) * ry * f, j === 0 ? lead : body, j === 0 ? a : a * (0.85 - (0.4 * j) / w));
    }
  }
}

/** The floor point of a tile offset (du, dv) from the tile centre at `at`. */
function floorAt(at: Point, du: number, dv: number): Point {
  return { x: at.x + (du - dv) * 16, y: at.y + (du + dv) * 12 };
}

/** A whole-pixel diamond (a tile's top, or part of it): half widths `hx`, `hy`. */
function diamondFill(cx: number, cy: number, hx: number, hy: number, fn: (x: number, y: number, edge: number) => void): void {
  for (let y = Math.ceil(cy - hy); y < cy + hy; y += 1) {
    for (let x = Math.ceil(cx - hx); x < cx + hx; x += 1) {
      const e = Math.abs(x + 0.5 - cx) / hx + Math.abs(y + 0.5 - cy) / hy;
      if (e < 1) fn(x, y, e);
    }
  }
}

/** Solid things: what was drawn white on `mask` is laid on `r` in `c`, lit on top, 0.8 inside, 0.6 underneath. */
function litMask(r: Raster, mask: Raster, c: Rgb): void {
  for (let y = 0; y < mask.height; y += 1) {
    for (let x = 0; x < mask.width; x += 1) {
      if (mask.alphaAt(x, y) === 0) continue;
      const light = mask.alphaAt(x, y - 1) === 0 ? 1 : mask.alphaAt(x, y + 1) === 0 ? 0.6 : 0.8;
      r.set(x, y, shade(c, light));
    }
  }
}

// ---------- registering ----------

interface Def {
  readonly key: string;
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  readonly frames: Readonly<Record<string, number>>;
  readonly facings?: 1 | 2;
  readonly tint?: 'material' | 'none';
  readonly outline?: boolean;
  draw(r: Raster, at: Point, ctx: SpriteDrawContext): void;
}

function define(d: Def): void {
  const at: Point = { x: d.ax, y: d.ay };
  defineSprite({
    key: d.key,
    size: { w: d.w, h: d.h },
    anchor: { x: d.ax, y: d.ay },
    facings: d.facings ?? 1,
    frames: d.frames,
    tint: d.tint ?? 'none',
    draw(r, ctx) {
      d.draw(r, at, ctx);
      if (d.outline === true) outline(r);
    },
  });
}

// ---------- ammunition in flight ----------

const AMMO_SIZE = 24;
const AMMO_ANCHOR = 12;

/** A missile pointing along (cos θ, sin θ): its shaft, head and fletching, outlined, then a faint streak behind. */
function drawArrow(r: Raster, at: Point, frame: number, bolt: boolean): void {
  const th = (frame / FLIGHT_DIRECTIONS) * 2 * Math.PI;
  const dx = Math.cos(th);
  const dy = Math.sin(th);
  const half = bolt ? 4.5 : 6;
  // Every pixel is sampled along the one axis, so no part of the missile steps off its line.
  const along = (s: number): Point => ({ x: Math.floor(at.x + dx * s + 0.5), y: Math.floor(at.y + dy * s + 0.5) });
  const body = new Raster(r.width, r.height);
  for (let s = -half; s <= half; s += 0.25) {
    const p = along(s);
    const head = s > half - (bolt ? 3 : 2);
    const tail = s < -half + (bolt ? 1.5 : 2.5);
    body.set(p.x, p.y, head ? STEEL : tail ? (bolt ? 0x2a221c : FLETCH) : bolt ? 0x4a3a2c : 0x8a6a3a);
  }
  if (!bolt) {
    // The arrowhead's barbs and the fletching's two vanes, either side of the axis.
    const b = along(half - 2);
    body.set(Math.round(b.x - dy), Math.round(b.y + dx), 0xa8b0b8);
    body.set(Math.round(b.x + dy), Math.round(b.y - dx), 0xa8b0b8);
    const t = along(-half + 1);
    body.set(Math.round(t.x - dy), Math.round(t.y + dx), FLETCH);
    body.set(Math.round(t.x + dy), Math.round(t.y - dx), FLETCH);
  }
  outline(body);
  r.draw(body, 0, 0);
  for (let k = 1; k <= 3; k += 1) {
    const p = along(-half - 1 - k);
    r.set(p.x, p.y, WHITE, 0.35 - k * 0.07);
  }
}

function drawStone(r: Raster, at: Point, frame: number): void {
  const th = (frame / FLIGHT_DIRECTIONS) * 2 * Math.PI;
  const dx = Math.cos(th);
  const dy = Math.sin(th);
  const body = new Raster(r.width, r.height);
  field(at.x, at.y, 2.6, 2.4, (x, y, d) => {
    const lx = x + 0.5 - at.x;
    const ly = y + 0.5 - at.y;
    body.set(x, y, lx + ly < -1 ? 0xffffff : d > 0.75 && lx + ly > 0 ? 0x989898 : 0xcccccc);
  });
  outline(body);
  for (let k = 1; k <= 3; k += 1) {
    const back = 3 + k * 2;
    put(r, at.x - dx * back, at.y - dy * back, 0xe0e0e0, 0.5 - k * 0.12);
    put(r, at.x - dx * back - dy * 2, at.y - dy * back + dx * 2, 0xe0e0e0, 0.3 - k * 0.07);
    put(r, at.x - dx * back + dy * 2, at.y - dy * back - dx * 2, 0xe0e0e0, 0.3 - k * 0.07);
  }
  r.draw(body, 0, 0);
}

for (const [id, draw] of [
  ['arrow', (r: Raster, at: Point, f: number) => drawArrow(r, at, f, false)],
  ['bolt', (r: Raster, at: Point, f: number) => drawArrow(r, at, f, true)],
  ['sling_stone', drawStone],
] as const) {
  define({
    key: ammoKey(id),
    w: AMMO_SIZE,
    h: AMMO_SIZE,
    ax: AMMO_ANCHOR,
    ay: AMMO_ANCHOR,
    frames: { fly: FLIGHT_DIRECTIONS },
    tint: id === 'sling_stone' ? 'material' : 'none',
    draw: (r, at, ctx) => draw(r, at, ctx.frame),
  });
}

// ---------- spells ----------

const SPELL_W = 56;
const SPELL_H = 64;
const SPELL_AX = 28;
const SPELL_AY = 44;
/** Firebloom's frame holds the 3 × 3 it bursts over. */
const BLOOM_W = 112;
const BLOOM_H = 100;
const BLOOM_AX = 56;
const BLOOM_AY = 62;

/** Where a caster's hand is, over its tile's top centre. */
const HAND = { x: 7, y: -15 } as const;
/** A struck creature's chest and head, over its tile's top centre. */
const CHEST = -10;
const HEAD = -19;

type Motif = 'ember' | 'brimstone' | 'bloom' | 'frost' | 'daze' | 'dread' | 'mend' | 'ward' | 'call';

/** The rune circle a cast opens on the floor: an ellipse, a hexagon for Ward, rays for Call. */
function castCircle(r: Raster, at: Point, f: number, pal: Pal, motif: Motif): void {
  const rx = 7 + Math.min(f, 2) * 2;
  const a = f === 3 ? 0.7 : 1;
  if (motif === 'ward') {
    const pts: Point[] = [];
    for (let k = 0; k < 6; k += 1) {
      const an = (k / 6) * 2 * Math.PI + Math.PI / 6;
      pts.push({ x: at.x + Math.cos(an) * rx, y: at.y + Math.sin(an) * rx * FLOOR });
    }
    for (let k = 0; k < 6; k += 1) {
      const p = pts[k] as Point;
      const q = pts[(k + 1) % 6] as Point;
      r.line(Math.round(p.x), Math.round(p.y), Math.round(q.x), Math.round(q.y), pal.mid, a);
      put(r, p.x, p.y, pal.core, a);
    }
  } else {
    ring(r, at.x, at.y, rx, rx * FLOOR, pal.mid, a);
    if (motif === 'call' || motif === 'bloom') ring(r, at.x, at.y, rx - 3, (rx - 3) * FLOOR, pal.edge, a * 0.8);
  }
  // Rune ticks turning round the circle.
  const ticks = motif === 'call' ? 8 : 5;
  for (let k = 0; k < ticks; k += 1) {
    const an = (k / ticks) * 2 * Math.PI + f * 0.45;
    const x = at.x + Math.cos(an) * rx;
    const y = at.y + Math.sin(an) * rx * FLOOR;
    put(r, x, y, pal.core, a);
    put(r, x, y - 1, pal.hot, a);
    if (motif === 'call') put(r, x, y - 2 - (k % 2), pal.hot, a * 0.7);
  }
}

/** One mote of a cast, in its motif's shape. */
function mote(r: Raster, x: number, y: number, pal: Pal, motif: Motif, k: number, a: number): void {
  switch (motif) {
    case 'mend':
      put(r, x, y, pal.core, a);
      put(r, x - 1, y, pal.hot, a);
      put(r, x + 1, y, pal.hot, a);
      put(r, x, y - 1, pal.hot, a);
      put(r, x, y + 1, pal.hot, a);
      return;
    case 'frost':
      put(r, x, y - 1, pal.core, a);
      put(r, x, y, pal.hot, a);
      put(r, x, y + 1, pal.mid, a);
      return;
    case 'dread':
      put(r, x, y, k % 2 === 0 ? pal.hot : pal.mid, a);
      put(r, x, y + 1, pal.smoke, a * 0.8);
      put(r, x + 1, y + 1, pal.smoke, a * 0.6);
      return;
    case 'daze':
      if (k % 3 === 0) star(r, Math.round(x), Math.round(y), 2, pal.core, pal.mid, a);
      else put(r, x, y, pal.core, a);
      return;
    case 'bloom':
      put(r, x, y, pal.hot, a);
      put(r, x + 1, y - 1, pal.mid, a);
      put(r, x - 1, y - 1, pal.mid, a);
      return;
    case 'ember':
    case 'brimstone':
    case 'ward':
    case 'call':
      // The mock's magic missiles, small: a bright core in a ring of its light.
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) put(r, x + ox, y + oy, pal.mid, a * 0.75);
      put(r, x, y, k % 2 === 0 ? pal.core : pal.hot, a);
      return;
  }
}

/** A cast, four frames: the circle opens, motes spiral up to the hand, and the hand flares. */
function drawCast(r: Raster, at: Point, f: number, pal: Pal, motif: Motif, seed: number): void {
  castCircle(r, at, f, pal, motif);
  const hand = { x: at.x + HAND.x, y: at.y + HAND.y };
  if (motif === 'dread' || motif === 'brimstone') {
    for (let k = 0; k < 3; k += 1) puff(r, at.x - 6 + k * 6, at.y - 3 - f * 3 - (k % 2) * 3, 3 + f * 0.6, pal.smoke, 0.45 + f * 0.08, 0.8);
  }
  if (motif === 'call') {
    for (let k = 0; k < 5; k += 1) {
      const x = at.x - 8 + k * 4;
      r.line(x, at.y - 2, x, at.y - 6 - f * 4 - (k % 2) * 3, pal.hot, 0.35 + f * 0.1);
    }
  }
  const n = 7;
  for (let k = 0; k < n; k += 1) {
    const t = ((f + k / n) / 4) % 1;
    const an = t * 3 * Math.PI + (k * 2 * Math.PI) / n;
    const rad = (1 - t) * 11 + 1;
    const x = at.x + (hand.x - at.x) * t + Math.cos(an) * rad;
    const y = at.y + (hand.y - at.y) * t + Math.sin(an) * rad * FLOOR - hash01(seed, k) * 2;
    mote(r, x, y, pal, motif, k, 0.6 + 0.4 * t);
  }
  glow(r, hand.x, hand.y, 2 + f * 1.3, pal, 1);
  if (f === 3) star(r, hand.x, hand.y, 6, pal.core, pal.hot);
  if (f === 3 && motif === 'bloom') {
    for (let k = 0; k < 5; k += 1) {
      const an = (k / 5) * 2 * Math.PI - Math.PI / 2;
      put(r, hand.x + Math.cos(an) * 5, hand.y + Math.sin(an) * 5, pal.mid);
      put(r, hand.x + Math.cos(an) * 6, hand.y + Math.sin(an) * 6, pal.edge);
    }
  }
}

/** A flying spell's orb, four frames, flickering. */
function drawFly(r: Raster, at: Point, f: number, pal: Pal, motif: Motif, seed: number): void {
  if (motif === 'frost') {
    glow(r, at.x, at.y, 7 + (f % 2), FROST, 0.7);
    // The shard: a long diamond of ice, its glint turning.
    for (let j = -6; j <= 6; j += 1) {
      const hw = Math.round(3 * (1 - Math.abs(j) / 6.5));
      for (let i = -hw; i <= hw; i += 1) put(r, at.x + i, at.y + j, i === -hw || j < -3 ? FROST.core : i === hw ? FROST.mid : FROST.hot);
    }
    const g = [-4, -1, 2, -2][f] as number;
    put(r, at.x - 1, at.y + g, WHITE);
    put(r, at.x, at.y + g - 1, WHITE);
    return;
  }
  const rad = motif === 'bloom' ? 8 : 7;
  glow(r, at.x, at.y, rad + (f % 2 === 0 ? 0 : 1), pal);
  // Tongues licking off the orb.
  for (let k = 0; k < 6; k += 1) {
    const an = (k / 6) * 2 * Math.PI + f * 0.8 + hash01(seed, k) * 0.5;
    const len = rad + 1 + Math.round(hash01(seed, k, f) * 3);
    put(r, at.x + Math.cos(an) * len, at.y + Math.sin(an) * len, k % 2 === 0 ? pal.hot : pal.mid, 0.9);
    put(r, at.x + Math.cos(an) * (len - 1), at.y + Math.sin(an) * (len - 1), pal.mid);
  }
  if (motif === 'bloom') {
    // A bud of five petals, turning.
    for (let k = 0; k < 5; k += 1) {
      const an = (k / 5) * 2 * Math.PI + f * 0.3;
      put(r, at.x + Math.cos(an) * 3, at.y + Math.sin(an) * 3, RUBY.edge);
      put(r, at.x + Math.cos(an) * 4, at.y + Math.sin(an) * 4, RUBY.mid);
    }
  }
  if (motif === 'brimstone') {
    puff(r, at.x - 3, at.y - rad - 1, 3, pal.smoke, 0.5, 0.8);
  }
  put(r, at.x - 1, at.y - 1, WHITE);
}

/** A flying spell's trail, four frames, brightest first: frame k is drawn k points behind the orb. */
function drawTrail(r: Raster, at: Point, f: number, pal: Pal, motif: Motif, seed: number): void {
  const fade = 1 - f * 0.2;
  const rad = 5 - f;
  if (motif === 'frost') {
    for (let k = 0; k < 5 - f; k += 1) {
      const x = at.x + (hash01(seed, k, f) - 0.5) * 8;
      const y = at.y + (hash01(seed, k, f + 9) - 0.5) * 8;
      put(r, x, y, k % 2 === 0 ? FROST.core : FROST.mid, fade);
      put(r, x, y + 1, FROST.mid, fade * 0.6);
    }
    haze(r, at.x, at.y, rad + 1, rad + 1, FROST.hot, 0.35, fade * 0.6);
    return;
  }
  haze(r, at.x, at.y, rad + 1, rad, pal.mid, 0.8 - f * 0.15, fade * 0.8);
  if (f < 2) blob(r, at.x, at.y, rad - 2, rad - 2, pal.hot, fade);
  for (let k = 0; k < 4; k += 1) {
    put(r, at.x + (hash01(seed, k, f) - 0.5) * 10, at.y + (hash01(seed, k, f + 5) - 0.5) * 8, k % 2 === 0 ? pal.hot : pal.edge, fade);
  }
  if (motif === 'brimstone' && f >= 1) puff(r, at.x, at.y - 2, 2 + f, pal.smoke, 0.4, 0.7);
}

/** A scorch on the floor: a dark ellipse with charred flecks, fading by `a`. */
function scorch(r: Raster, at: Point, rx: number, a: number): void {
  haze(r, at.x, at.y, rx, rx * FLOOR, SCORCH, 1.2, a * 0.6);
  field(at.x, at.y, rx * 0.6, rx * 0.6 * FLOOR, (x, y) => {
    if (hash01(x, y, 31) < 0.12) r.set(x, y, 0x0a0806, a * 0.8);
  });
}

/** An ember or brimstone bolt landing: a flash, a ring on the floor, sparks, flames on the struck, smoke and a scorch. */
function impactEmber(r: Raster, at: Point, f: number, pal: Pal, seed: number): void {
  const chest = { x: at.x, y: at.y + CHEST };
  if (f >= 2) scorch(r, at, 10, f >= 4 ? 0.7 : 0.9);
  if (f === 0) {
    glow(r, chest.x, chest.y, 9, pal);
    star(r, chest.x, chest.y, 8, pal.core, pal.hot);
    return;
  }
  const d = f / 5;
  if (f <= 3) {
    ring(r, at.x, at.y, 7 + f * 4, (7 + f * 4) * FLOOR, pal.mid, 1 - d * 0.7);
    ring(r, at.x, at.y, 6 + f * 4, (6 + f * 4) * FLOOR, pal.edge, 0.7 - d * 0.5);
    glow(r, chest.x, chest.y, 10 - f * 2, pal, 1 - d * 0.6);
  }
  sparks(r, seed, chest.x, chest.y, 14, 22, Math.min(1, d * 1.3), [pal.core, pal.hot, pal.mid], f <= 3 ? 1 : 0.6, 12);
  if (f >= 1 && f <= 4) {
    for (let k = 0; k < 3; k += 1) flame(r, at.x - 5 + k * 5, at.y + 1 - (k % 2), 9 - Math.abs(f - 2) * 2 + (k === 1 ? 3 : 0), 2, pal, seed + k + f);
  }
  if (f >= 3) for (let k = 0; k < 2; k += 1) puff(r, at.x - 3 + k * 6, at.y - 12 - (f - 3) * 5 - k * 3, 3 + (f - 3), pal.smoke, 0.7 - (f - 3) * 0.15, 0.85);
}

/** Firebloom's burst over the 3 × 3: the seed's flash, fire running out to the eight tiles round it, embers and a scorch. */
function impactBloom(r: Raster, at: Point, f: number, seed: number): void {
  if (f >= 3) {
    diamondFill(at.x, at.y, 48, 36, (x, y, e) => {
      if ((1.05 - e) * (f === 5 ? 1.2 : 1.6) > ditherThreshold(x, y)) r.set(x, y, SCORCH, 0.5);
    });
  }
  if (f === 0) {
    glow(r, at.x, at.y - 8, 14, RUBY);
    star(r, at.x, at.y - 8, 12, RUBY.core, RUBY.hot);
    ring(r, at.x, at.y, 14, 14 * FLOOR, RUBY.mid);
    return;
  }
  // The petals: the fire runs out along the ring of tiles, reaching them by frame 2.
  const reach = Math.min(1, f / 2);
  const tiles: [number, number][] = [[0, 0], [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  // Back to front, so nearer flames stand over farther ones.
  tiles.sort((p, q) => p[0] + p[1] - (q[0] + q[1]) || p[0] - q[0]);
  for (const [du, dv] of tiles) {
    const p = floorAt(at, du * reach, dv * reach);
    const centre = du === 0 && dv === 0;
    const height = f === 5 ? 4 : Math.max(4, (centre ? 18 : 13) - Math.abs(f - 3) * 3);
    const pal = f >= 4 ? FIRE : RUBY;
    if (f <= 4) {
      glow(r, p.x, p.y, centre ? 10 : 7, pal, 0.55, FLOOR);
      for (let k = 0; k < 3; k += 1) flame(r, p.x - 5 + k * 5, p.y + 2 - (k % 2) * 2, height - (k === 1 ? 0 : 3), 2, pal, seed + du * 3 + dv * 7 + k + f);
    } else {
      for (let k = 0; k < 4; k += 1) put(r, p.x + (hash01(seed, du, dv, k) - 0.5) * 16, p.y + (hash01(seed, dv, du, k) - 0.5) * 10, k % 2 === 0 ? FIRE.hot : FIRE.edge);
      puff(r, p.x, p.y - 6, 4, FIRE.smoke, 0.45, 0.8);
    }
  }
  if (f >= 2 && f <= 4) sparks(r, seed, at.x, at.y - 10, 22, 40, (f - 1) / 3, [RUBY.core, FIRE.hot, RUBY.mid], 1, 18);
}

/** How opaque Frostbind's cold flash is over the struck creature's chest. */
const FROST_FLASH_ALPHA = 0.5;

/** Frostbind landing: a cold flash, shards flying, an icy ring and rime round the struck creature's feet. */
function impactFrost(r: Raster, at: Point, f: number, seed: number): void {
  const chest = { x: at.x, y: at.y + CHEST };
  if (f >= 2) {
    // Rime: a frosted patch with crystals standing up round the feet.
    diamondFill(at.x, at.y, 13, 9.5, (x, y, e) => {
      if ((1 - e) * 1.4 > ditherThreshold(x, y)) r.set(x, y, FROST.hot, f === 5 ? 0.5 : 0.75);
    });
    for (let k = 0; k < 7; k += 1) {
      const an = (k / 7) * 2 * Math.PI + 0.3;
      const x = Math.round(at.x + Math.cos(an) * 8);
      const y = Math.round(at.y + Math.sin(an) * 6);
      const h = 2 + Math.round(hash01(seed, k) * 3) - (f === 5 ? 1 : 0);
      for (let j = 0; j < h; j += 1) put(r, x, y - j, j === h - 1 ? FROST.core : FROST.mid);
      put(r, x + 1, y, FROST.edge, 0.8);
    }
  }
  // The cold flash is see-through, so the struck creature shows through it; the star is not.
  if (f === 0) {
    glow(r, chest.x, chest.y, 9, FROST, FROST_FLASH_ALPHA);
    star(r, chest.x, chest.y, 7, WHITE, FROST.hot);
    return;
  }
  if (f <= 3) {
    ring(r, at.x, at.y, 6 + f * 4, (6 + f * 4) * FLOOR, FROST.mid, 1 - f * 0.2);
    glow(r, chest.x, chest.y, 8 - f * 2, FROST, FROST_FLASH_ALPHA);
  }
  // Shards: little diamonds of ice flying out.
  for (let k = 0; k < 10; k += 1) {
    const an = hash01(seed, k, 1) * 2 * Math.PI;
    const sp = (0.5 + hash01(seed, k, 2) * 0.5) * 20 * Math.min(1, f / 3);
    const x = Math.round(chest.x + Math.cos(an) * sp);
    const y = Math.round(chest.y + Math.sin(an) * sp * FLOOR + (f >= 3 ? (f - 2) * 2 : 0));
    const a = f >= 4 ? 0.6 : 1;
    put(r, x, y, FROST.core, a);
    put(r, x, y + 1, FROST.mid, a);
    if (k % 3 === 0) put(r, x, y - 1, FROST.hot, a);
  }
}

/** Daze: a stroke of white lightning down onto the head, then stars circling it. */
function impactDaze(r: Raster, at: Point, f: number, seed: number): void {
  const head = { x: at.x, y: at.y + HEAD };
  if (f <= 1) {
    stroke(r, seed + f, at.x + 6, 2, head.x, head.y - 2, DAZE, 6, 1);
    if (f === 1) stroke(r, seed + 7, at.x + 2, 14, at.x - 9, 22, DAZE, 3, 0.6);
    glow(r, head.x, head.y - 1, 6 + f * 2, DAZE);
    if (f === 1) star(r, head.x, head.y - 1, 8, WHITE, DAZE.mid);
    return;
  }
  if (f === 2) glow(r, head.x, head.y - 1, 5, DAZE, 0.7);
  // Stars wheeling round the head, three of them, a quarter turn a frame.
  for (let k = 0; k < 3; k += 1) {
    const an = (k / 3) * 2 * Math.PI + (f - 2) * (Math.PI / 4);
    const x = Math.round(head.x + Math.cos(an) * 7);
    const y = Math.round(head.y - 4 + Math.sin(an) * 3);
    star(r, x, y, k === 0 ? 3 : 2, WHITE, STAR, f === 5 ? 0.6 : 1);
  }
  ring(r, head.x, head.y - 4, 7, 3, DAZE.mid, 0.35);
}

/** Dread: dark smoke welling round the creature, a pale eye opening over its head, and streaks of fear. */
function impactDread(r: Raster, at: Point, f: number, seed: number): void {
  const a = f === 5 ? 0.55 : 1;
  for (let k = 0; k < 4; k += 1) {
    const x = at.x - 9 + k * 6;
    puff(r, x, at.y - 2 - Math.min(f, 3) * 2 - (k % 2) * 2, 3 + Math.min(f, 3), DREAD.smoke, 0.6, 0.85 * a);
    if (f >= 1) puff(r, x + 2, at.y - 9 - Math.min(f, 3) * 3, 2 + Math.min(f, 2), DREAD.edge, 0.5, 0.75 * a);
  }
  if (f >= 1) {
    const ey = at.y + HEAD - 7;
    const open = [0, 1, 2, 2, 1, 1][f] as number;
    glow(r, at.x, ey, 5 + Math.min(f, 2), DREAD, 0.85 * a);
    // The eye: a pale almond opening, a sickly pupil.
    for (let i = -4; i <= 4; i += 1) {
      const h = Math.round(open * (1 - (i * i) / 20));
      put(r, at.x + i, ey - h, DREAD.hot, a);
      put(r, at.x + i, ey + h, DREAD.hot, a);
      for (let j = -h + 1; j < h; j += 1) put(r, at.x + i, ey + j, DREAD.edge, a);
    }
    if (open > 0) {
      put(r, at.x, ey, DREAD.core, a);
      put(r, at.x, ey - 1, DREAD.core, a * 0.8);
    }
  }
  if (f >= 2) {
    for (let k = 0; k < 6; k += 1) {
      const an = (k / 6) * 2 * Math.PI + 0.4;
      const r0 = 9 + (f - 2) * 2;
      r.line(Math.round(at.x + Math.cos(an) * r0), Math.round(at.y + CHEST + Math.sin(an) * r0 * 0.8), Math.round(at.x + Math.cos(an) * (r0 + 3)), Math.round(at.y + CHEST + Math.sin(an) * (r0 + 3) * 0.8), DREAD.hot, 0.7 * a);
    }
  }
  sparks(r, seed, at.x, at.y + CHEST, 6, 10, Math.min(1, f / 4), [DREAD.hot, DREAD.core], 0.7 * a, 4);
}

/** Mend: green light gathering at the chest, plus-shaped motes rising and a glint where wounds close. */
function impactMend(r: Raster, at: Point, f: number, seed: number): void {
  const chest = { x: at.x, y: at.y + CHEST };
  const a = f === 5 ? 0.55 : 1;
  ring(r, at.x, at.y, 10, 7.5, MEND.mid, 0.6 * a);
  glow(r, chest.x, chest.y, 3 + Math.min(f, 3) * 1.5 - (f >= 4 ? (f - 3) * 2 : 0), MEND, 0.8 * a);
  for (let k = 0; k < 7; k += 1) {
    const x = at.x - 9 + Math.round(hash01(seed, k) * 18);
    const y = at.y + 2 - ((f * 4 + k * 5) % 26);
    mote(r, x, y, MEND, 'mend', k, a * (k % 2 === 0 ? 1 : 0.7));
  }
  if (f === 2 || f === 3) star(r, chest.x + (f === 2 ? -3 : 3), chest.y - 2, 4, WHITE, MEND.hot, a);
}

/** The ward's dome over a creature: its ring on the floor, its outline, its faint facets. */
function wardDome(r: Raster, at: Point, rx: number, top: number, a: number, rim: Rgb = WARD.hot): void {
  ring(r, at.x, at.y, rx, rx * FLOOR, WARD.mid, a);
  // The dome's outline, a half ellipse from the floor up.
  ring(r, at.x, at.y - 1, rx, top, rim, a, Math.PI, 2 * Math.PI);
  // Its hexagon facets, faint.
  for (let k = 1; k < 3; k += 1) ring(r, at.x, at.y - 1, (rx * k) / 3, top, WARD.mid, a * 0.45, Math.PI, 2 * Math.PI);
  r.line(at.x - rx + 2, at.y - Math.round(top * 0.5), at.x + rx - 2, at.y - Math.round(top * 0.5), WARD.mid, a * 0.35);
}

/** The ward's dome at its full size, as it stands once closed. */
const WARD_RX = 14;
const WARD_TOP = 22;

/** Ward: a dome of cyan light closing over the creature, a glint running over it, then a faint shell. */
function impactWard(r: Raster, at: Point, f: number): void {
  const a = [0.6, 1, 1, 0.85, 0.6, 0.4][f] as number;
  const rx = [8, 12, 14, 14, 14, 14][f] as number;
  const top = [10, 17, 22, 22, 22, 22][f] as number;
  wardDome(r, at, rx, top, a);
  // The glint, running round the dome.
  const g = Math.PI + ((f + 0.5) / 6) * Math.PI;
  star(r, Math.round(at.x + Math.cos(g) * rx), Math.round(at.y - 1 + Math.sin(g) * top), f >= 1 && f <= 3 ? 3 : 2, WHITE, WARD.hot, a);
}

/** Call: a pillar of gold light out of the circle, where the summon stands. */
function impactCall(r: Raster, at: Point, f: number, seed: number): void {
  const a = f === 5 ? 0.5 : 1;
  const w = [2, 5, 7, 6, 4, 2][f] as number;
  const top = [10, 30, 38, 38, 34, 30][f] as number;
  ring(r, at.x, at.y, 12, 9, CALL.mid, a);
  ring(r, at.x, at.y, 9, 6.75, CALL.edge, a * 0.8);
  for (let x = -w; x <= w; x += 1) {
    const c = Math.abs(x) <= w * 0.35 ? CALL.core : Math.abs(x) <= w * 0.7 ? CALL.hot : CALL.mid;
    r.line(at.x + x, at.y, at.x + x, at.y - top + Math.abs(x), c, a * (Math.abs(x) === w ? 0.5 : 0.75));
  }
  glow(r, at.x, at.y, 8, CALL, 0.6 * a, FLOOR);
  for (let k = 0; k < 8; k += 1) {
    const x = at.x - 11 + Math.round(hash01(seed, k) * 22);
    const y = at.y - ((f * 5 + k * 6) % 34);
    put(r, x, y, k % 2 === 0 ? CALL.core : CALL.hot, a);
  }
  if (f === 2) star(r, at.x, at.y - 22, 7, WHITE, CALL.hot);
}

/** T-1481: Raise. The ground cracks in a ring round the body, a cold bone light stands up out of it and what lay there is pulled up by it. */
function impactRaise(r: Raster, at: Point, f: number, seed: number): void {
  const a = [0.7, 0.9, 1, 1, 0.8, 0.45][f] as number;
  const top = [4, 10, 18, 24, 22, 16][f] as number;
  ring(r, at.x, at.y, 13, 9.75, GRAVE.edge, a);
  ring(r, at.x, at.y, 10, 7.5, GRAVE.mid, a * 0.8);
  // Cracks in the ground from the ring's middle.
  for (let k = 0; k < 6; k += 1) {
    const an = (k / 6) * 2 * Math.PI + hash01(seed, k);
    for (let d = 3; d < 12; d += 1) put(r, at.x + Math.cos(an + (d % 3) * 0.12) * d, at.y + Math.sin(an + (d % 3) * 0.12) * d * FLOOR, GRAVE.edge, a);
  }
  // Wisps standing up out of it, bent as they climb.
  for (let k = 0; k < 5; k += 1) {
    const x = at.x - 8 + k * 4;
    for (let j = 0; j < top - (k % 2) * 4; j += 1) put(r, x + Math.round(Math.sin(j / 4 + k + f) * 1.4), at.y - j, j > top - 7 ? GRAVE.core : GRAVE.hot, a * (1 - j / (top + 4)) * 0.85);
  }
  glow(r, at.x, at.y, 9, GRAVE, 0.5 * a, FLOOR);
}

interface SpellArt {
  readonly pal: Pal;
  readonly motif: Motif;
  readonly flies: boolean;
  readonly big?: boolean;
  impact(r: Raster, at: Point, f: number, seed: number): void;
}

/** The spells, by their row in `spells`. */
const SPELLS: Readonly<Record<string, SpellArt>> = {
  call: { pal: CALL, motif: 'call', flies: false, impact: impactCall },
  daze: { pal: DAZE, motif: 'daze', flies: false, impact: impactDaze },
  dread: { pal: DREAD, motif: 'dread', flies: false, impact: impactDread },
  emberbolt: { pal: FIRE, motif: 'ember', flies: true, impact: (r, at, f, s) => impactEmber(r, at, f, FIRE, s) },
  emberbolt_brimstone: { pal: BRIMSTONE, motif: 'brimstone', flies: true, impact: (r, at, f, s) => impactEmber(r, at, f, BRIMSTONE, s) },
  firebloom: { pal: RUBY, motif: 'bloom', flies: true, big: true, impact: impactBloom },
  frostbind: { pal: FROST, motif: 'frost', flies: true, impact: impactFrost },
  mend: { pal: MEND, motif: 'mend', flies: false, impact: impactMend },
  raise: { pal: GRAVE, motif: 'call', flies: false, impact: impactRaise },
  ward: { pal: WARD, motif: 'ward', flies: false, impact: (r, at, f) => impactWard(r, at, f) },
};

/** The spells drawn, for the tests: every row of `spells` must be here. */
export const SPELL_IDS: readonly string[] = Object.keys(SPELLS).sort();

/** The spells that fly, with `fly` and `trail` frames. */
export const FLYING_SPELLS: readonly string[] = SPELL_IDS.filter((id) => (SPELLS[id] as SpellArt).flies);

SPELL_IDS.forEach((id, n) => {
  const s = SPELLS[id] as SpellArt;
  const seed = 101 + n * 17;
  define({
    key: spellKey(id),
    w: s.big === true ? BLOOM_W : SPELL_W,
    h: s.big === true ? BLOOM_H : SPELL_H,
    ax: s.big === true ? BLOOM_AX : SPELL_AX,
    ay: s.big === true ? BLOOM_AY : SPELL_AY,
    frames: s.flies ? { cast: 4, fly: 4, trail: 4, impact: 6 } : { cast: 4, impact: 6 },
    draw(r, at, ctx) {
      if (ctx.anim === 'cast') drawCast(r, at, ctx.frame, s.pal, s.motif, seed);
      else if (ctx.anim === 'fly') drawFly(r, at, ctx.frame, s.pal, s.motif, seed);
      else if (ctx.anim === 'trail') drawTrail(r, at, ctx.frame, s.pal, s.motif, seed);
      else s.impact(r, at, ctx.frame, seed);
    },
  });
});

// ---------- the ward's shell and its glance ----------

/**
 * Where a blow strikes the ward's dome, by drawn facing (0: from the lower right, +u; 3: from the
 * upper right, −v): an angle on its outline (radians, y down, π … 2π the half ellipse over the floor).
 */
const GLANCE_ANGLE: Readonly<Record<number, number>> = { 0: 2 * Math.PI - 0.55, 3: 2 * Math.PI - 1.15 };

/**
 * A hit the ward stopped: the dome flares where it was struck, a star there and light running
 * along the shell from it, three frames, fading. Facing 0 is struck from the lower right (+u),
 * facing 3 from the upper right (−v).
 */
function drawGlance(r: Raster, at: Point, f: number, facing: number): void {
  const t = GLANCE_ANGLE[facing] ?? (GLANCE_ANGLE[0] as number);
  const cy = at.y - 1;
  const hx = Math.round(at.x + Math.cos(t) * WARD_RX);
  const hy = Math.round(cy + Math.sin(t) * WARD_TOP);
  const a = [1, 0.8, 0.5][f] as number;
  wardDome(r, at, WARD_RX, WARD_TOP, [0.95, 0.7, 0.45][f] as number, f === 0 ? WARD.core : WARD.hot);
  // Light running along the shell both ways from the point struck.
  const spread = [0.45, 0.9, 1.35][f] as number;
  const width = [0.45, 0.35, 0.25][f] as number;
  for (const side of [-1, 1]) {
    const c = t + side * spread;
    ring(r, at.x, cy, WARD_RX, WARD_TOP, WHITE, a, Math.max(Math.PI, c - width), Math.min(2 * Math.PI, c + width));
    ring(r, at.x, cy, WARD_RX + 1, WARD_TOP + 1, WARD.hot, a * 0.7, Math.max(Math.PI, c - width), Math.min(2 * Math.PI, c + width));
  }
  // The flare where it struck, and sparks thrown off the shell, outward.
  if (f <= 1) glow(r, hx, hy, f === 0 ? 4.5 : 3, WARD, a);
  star(r, hx, hy, [7, 5, 3][f] as number, WHITE, WARD.hot, a);
  if (f >= 1) sparks(r, 61, hx + Math.round(Math.cos(t) * 2), hy + Math.round(Math.sin(t) * 2), 6, 7, f / 2, [WHITE, WARD.hot], a, 3);
}

define({
  key: WARD_SHELL_KEY,
  w: SPELL_W,
  h: SPELL_H,
  ax: SPELL_AX,
  ay: SPELL_AY,
  frames: { shell: 1 },
  draw: (r, at) => wardDome(r, at, WARD_RX, WARD_TOP, 1),
});

define({
  key: WARD_GLANCE_KEY,
  w: SPELL_W,
  h: SPELL_H,
  ax: SPELL_AX,
  ay: SPELL_AY,
  frames: { glance: GLANCE_FRAMES },
  facings: 2,
  draw: (r, at, ctx) => drawGlance(r, at, ctx.frame, ctx.facing),
});

// ---------- swing arcs ----------

const SWING_W = 44;
const SWING_H = 44;
const SWING_AX = 22;
const SWING_AY = 32;

type SwingName = (typeof SWING_CLASSES)[number] | (typeof NATURAL_SWINGS)[number];

const ARC_LEAD: Rgb = 0xffffff;
const ARC_BODY: Rgb = 0xc8d8f0;
const ARC_WARM: Rgb = 0xf0e0c0;
const ARC_RED: Rgb = 0xf08080;

/**
 * A blow's arc, three frames (the start of the sweep, the whole of it bright, its fading tail).
 * Facing 0 strikes toward the lower right (+u); facing 3 toward the upper right (−v). Angles are
 * screen radians, y down.
 */
function drawSwing(r: Raster, at: Point, name: SwingName, f: number, facing: number): void {
  const back = facing === 3;
  const tilt = back ? -0.6 : 0;
  const cx = at.x + (back ? 3 : 4);
  const cy = at.y - 11 + (back ? -3 : 0);
  const fade = [0.85, 1, 0.45][f] as number;
  const part = (a0: number, a1: number): [number, number] => {
    const span = a1 - a0;
    if (f === 0) return [a0 + tilt, a0 + span * 0.45 + tilt];
    if (f === 1) return [a0 + tilt, a1 + tilt];
    return [a0 + span * 0.55 + tilt, a1 + tilt];
  };
  const dir = back ? { x: 0.8, y: -0.6 } : { x: 0.8, y: 0.6 };
  switch (name) {
    case 'sword': {
      const [a0, a1] = part(-2.4, 0.9);
      sweep(r, cx, cy, 13, 11, a0, a1, 3, ARC_LEAD, ARC_BODY, fade);
      return;
    }
    case 'axe': {
      const [a0, a1] = part(-2.0, 1.3);
      sweep(r, cx, cy, 15, 13, a0, a1, 5, ARC_LEAD, ARC_WARM, fade);
      if (f === 2) sparks(r, 3, cx + 9, cy + 11, 5, 6, 1, [ARC_WARM, DUST], 0.8, 3);
      return;
    }
    case 'dagger': {
      // Two quick short cuts.
      const [a0, a1] = part(-1.4, 0.6);
      sweep(r, cx + 2, cy + 1, 9, 7, a0, a1, 2, ARC_LEAD, ARC_BODY, fade);
      if (f >= 1) sweep(r, cx + 4, cy - 2, 7, 6, a0 - 0.6, a1 - 0.8, 2, ARC_LEAD, ARC_BODY, fade * 0.7);
      return;
    }
    case 'hammer':
    case 'mace': {
      // Overhead and down, landing with a puff on the floor before the striker.
      const heavy = name === 'hammer';
      const [a0, a1] = part(-2.6, 0.2);
      sweep(r, cx - 2, cy + 2, heavy ? 14 : 12, heavy ? 13 : 11, a0, a1, heavy ? 5 : 4, ARC_LEAD, ARC_WARM, fade);
      if (f >= 1) {
        const gx = Math.round(at.x + dir.x * 11);
        const gy = Math.round(at.y + dir.y * 5 + (back ? 1 : -1));
        const rad = f === 1 ? 4 : 6;
        ring(r, gx, gy, rad, rad * FLOOR, f === 1 ? WHITE : DUST, f === 1 ? 0.9 : 0.6);
        for (let k = 0; k < (heavy ? 6 : 8); k += 1) {
          const an = (k / (heavy ? 6 : 8)) * 2 * Math.PI;
          const l0 = rad + 1;
          const l1 = rad + (heavy ? 3 : 2);
          r.line(Math.round(gx + Math.cos(an) * l0), Math.round(gy + Math.sin(an) * l0 * FLOOR), Math.round(gx + Math.cos(an) * l1), Math.round(gy + Math.sin(an) * l1 * FLOOR), heavy ? DUST : ARC_LEAD, 0.8 * fade);
        }
      }
      return;
    }
    case 'pick': {
      const [a0, a1] = part(-2.2, 0.4);
      sweep(r, cx, cy, 11, 11, a0, a1, 3, ARC_LEAD, ARC_WARM, fade);
      if (f >= 1) star(r, Math.round(cx + Math.cos(0.4 + tilt) * 11), Math.round(cy + Math.sin(0.4 + tilt) * 11), f === 1 ? 4 : 2, WHITE, STAR, fade);
      return;
    }
    case 'spear':
    case 'gore': {
      // A thrust: a streak along the facing, its tip flashing, speed lines beside it.
      const len = [8, 16, 14][f] as number;
      const x0 = at.x - dir.x * 2;
      const y0 = at.y - 10 - dir.y * 2 + (name === 'gore' ? 4 : 0);
      const x1 = x0 + dir.x * len;
      const y1 = y0 + dir.y * len;
      thick(r, Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), ARC_BODY, 2, fade * 0.8);
      r.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), ARC_LEAD, fade);
      for (const o of [-3, 3]) r.line(Math.round(x0 - dir.y * o + dir.x * 3), Math.round(y0 + dir.x * o + dir.y * 3), Math.round(x1 - dir.y * o - dir.x * 3), Math.round(y1 + dir.x * o - dir.y * 3), ARC_LEAD, fade * 0.4);
      if (f === 1) star(r, Math.round(x1), Math.round(y1), 4, WHITE, name === 'gore' ? ARC_RED : STAR);
      return;
    }
    case 'staff': {
      // A wide round sweep.
      const [a0, a1] = part(-3.0, 1.4);
      sweep(r, cx - 1, cy + 1, 16, 10, a0, a1, 3, ARC_LEAD, ARC_WARM, fade);
      return;
    }
    case 'claw': {
      // Three raking cuts.
      for (let k = 0; k < 3; k += 1) {
        const ox = (k - 1) * 4;
        const len = [5, 10, 10][f] as number;
        const x0 = cx + ox - 4;
        const y0 = cy - 5 + (back ? 2 : 0);
        const x1 = x0 + 5;
        const y1 = y0 + len * (back ? 0.7 : 1);
        r.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), k === 1 ? ARC_LEAD : ARC_RED, fade);
        r.line(Math.round(x0 + 1), Math.round(y0), Math.round(x1 + 1), Math.round(y1), ARC_RED, fade * 0.6);
      }
      return;
    }
    case 'bite': {
      // Jaws closing: two arcs meeting.
      const gap = [6, 2, 1][f] as number;
      const jx = cx + 3;
      const jy = cy + 1;
      sweep(r, jx, jy - gap, 8, 6, -2.6, -0.5, 2, ARC_LEAD, ARC_RED, fade);
      sweep(r, jx, jy + gap, 8, 6, 2.6, 0.5, 2, ARC_LEAD, ARC_RED, fade);
      if (f === 1) {
        for (let k = -2; k <= 2; k += 2) {
          put(r, jx + k * 2, jy - 1, WHITE);
          put(r, jx + k * 2 + 1, jy + 1, WHITE);
        }
      }
      return;
    }
    case 'blow': {
      // A punch or a kick landing: a puff of short lines round the point it lands.
      const hx = Math.round(cx + dir.x * 7);
      const hy = Math.round(cy + 2 + dir.y * 4);
      const rad = [3, 5, 7][f] as number;
      for (let k = 0; k < 7; k += 1) {
        const an = (k / 7) * 2 * Math.PI + 0.3;
        r.line(Math.round(hx + Math.cos(an) * (rad - 2)), Math.round(hy + Math.sin(an) * (rad - 2) * 0.8), Math.round(hx + Math.cos(an) * rad), Math.round(hy + Math.sin(an) * rad * 0.8), ARC_LEAD, fade);
      }
      if (f <= 1) star(r, hx, hy, f === 0 ? 2 : 3, WHITE, ARC_WARM, fade);
      return;
    }
  }
}

for (const name of [...SWING_CLASSES, ...NATURAL_SWINGS] as SwingName[]) {
  define({
    key: `fx:swing/${name}`,
    w: SWING_W,
    h: SWING_H,
    ax: SWING_AX,
    ay: SWING_AY,
    frames: { swing: 3 },
    facings: 2,
    draw: (r, at, ctx) => drawSwing(r, at, name, ctx.frame, ctx.facing),
  });
}

// ---------- hit flash and blood ----------

define({
  key: 'fx:hit',
  w: 28,
  h: 28,
  ax: 14,
  ay: 24,
  frames: { flash: 3 },
  draw(r, at, ctx) {
    const c = { x: at.x, y: at.y + CHEST };
    const f = ctx.frame;
    if (f === 0) {
      blob(r, c.x, c.y, 3, 3, WHITE);
      star(r, c.x, c.y, 7, WHITE, STAR);
    } else if (f === 1) {
      ring(r, c.x, c.y, 6, 5, WHITE, 0.8);
      star(r, c.x, c.y, 9, STAR, 0xff9040, 0.9);
      blob(r, c.x, c.y, 1.5, 1.5, WHITE);
    } else {
      ring(r, c.x, c.y, 8, 6, STAR, 0.4);
      sparks(r, 17, c.x, c.y, 8, 11, 1, [WHITE, STAR], 0.6, 2);
    }
  },
});

/** A blood stain lying on the floor: a pool and its drops, three shapes. */
function drawStain(r: Raster, at: Point, v: number): void {
  const seed = 51 + v * 13;
  const pools = 2 + v;
  for (let k = 0; k < pools; k += 1) {
    const x = at.x + (k === 0 ? 0 : (hash01(seed, k, 1) - 0.5) * 14);
    const y = at.y + (k === 0 ? 0 : (hash01(seed, k, 2) - 0.5) * 8);
    const rx = (k === 0 ? 4.5 : 2.5) + hash01(seed, k, 3) * (k === 0 ? 3 : 2);
    blob(r, x, y, rx, rx * FLOOR, k === 0 ? BLOOD : BLOOD_DARK, 0.9);
    put(r, x - rx * 0.4, y - 1, BLOOD_WET, 0.9);
  }
  for (let k = 0; k < 6; k += 1) {
    const an = hash01(seed, k, 4) * 2 * Math.PI;
    const d = 7 + hash01(seed, k, 5) * 4;
    put(r, at.x + Math.cos(an) * d, at.y + Math.sin(an) * d * FLOOR, BLOOD_DARK, 0.85);
  }
}

for (let v = 0; v < BLOOD_STAIN_VARIANTS; v += 1) {
  define({ key: `fx:blood/${v}`, w: 32, h: 24, ax: 16, ay: 12, frames: { stain: 1 }, draw: (r, at) => drawStain(r, at, v) });
}

define({
  key: 'fx:blood/spray',
  w: 28,
  h: 32,
  ax: 14,
  ay: 26,
  frames: { spray: 4 },
  draw(r, at, ctx) {
    const f = ctx.frame;
    const t = (f + 1) / 4;
    for (let k = 0; k < 9; k += 1) {
      const side = hash01(7, k) < 0.5 ? -1 : 1;
      const vx = side * (2 + hash01(7, k, 1) * 9);
      const vy = -(3 + hash01(7, k, 2) * 6);
      const x = at.x + vx * t;
      const y = at.y + CHEST + vy * t + 14 * t * t;
      if (y > at.y + 4) continue;
      put(r, x, y, k % 3 === 0 ? BLOOD_WET : BLOOD, 1);
      if (f < 2) put(r, x - Math.sign(vx), y + 1, BLOOD_DARK, 0.7);
    }
    if (f === 3) {
      blob(r, at.x - 4, at.y + 1, 2, 1.5, BLOOD, 0.9);
      blob(r, at.x + 5, at.y, 1.5, 1, BLOOD_DARK, 0.9);
    }
  },
});

// ---------- skeletons ----------

/** A bone from (x0, y0) to (x1, y1), knobbed at both ends, on the mask. */
function bone(m: Raster, x0: number, y0: number, x1: number, y1: number, w = 1, knobs = true): void {
  thick(m, x0, y0, x1, y1, WHITE, w);
  if (knobs) {
    for (const [x, y] of [[x0, y0], [x1, y1]] as const) {
      m.set(x, y - 1, WHITE);
      m.set(x, y + 1, WHITE);
    }
  }
}

/** A skull facing left: a dome `w` wide with dark sockets, and a snout or beak of `snout` px. */
function skull(m: Raster, x: number, y: number, w: number, h: number, snout: number, beak = false): void {
  blob(m, x, y, w / 2, h / 2, WHITE);
  if (snout > 0) {
    for (let k = 1; k <= snout; k += 1) {
      const half = beak ? Math.max(0, Math.round((1 - k / snout) * 1)) : 1;
      for (let j = -half; j <= Math.max(0, half - 1); j += 1) m.set(Math.round(x - w / 2 - k + 1), Math.round(y + 1 + j), WHITE);
    }
  }
}

/** The sockets and the jaw's teeth, drawn dark after the bones are lit. */
function sockets(r: Raster, x: number, y: number, w: number): void {
  const eye: Rgb = 0x2a2218;
  put(r, x - w / 4, y, eye);
  if (w >= 6) put(r, x + w / 4 - 1, y, eye);
  put(r, x - w / 4, y + 1, shade(eye, 1.4));
}

type Plan = 'amorphous' | 'bird' | 'crawler' | 'engine' | 'fish' | 'humanoid' | 'quadruped' | 'serpent' | 'winged';

/** The plans' bones, lying on the floor with the head to the left. */
function drawSkeleton(r: Raster, at: Point, plan: Plan): void {
  const m = new Raster(r.width, r.height);
  const x = at.x;
  const y = at.y;
  let skullAt: { x: number; y: number; w: number } | null = null;
  switch (plan) {
    case 'humanoid': {
      skull(m, x - 10, y - 2, 6, 5, 0);
      skullAt = { x: x - 10, y: y - 2, w: 6 };
      bone(m, x - 6, y - 1, x + 4, y + 2, 1, false);
      for (let k = 0; k < 4; k += 1) bone(m, x - 5 + k * 2, y - 3 + k, x - 5 + k * 2, y + 2 + k, 1, false);
      bone(m, x + 4, y + 1, x + 6, y + 3, 2, false);
      bone(m, x - 4, y - 3, x - 1, y - 7);
      bone(m, x - 4, y + 3, x - 2, y + 6);
      bone(m, x + 6, y + 1, x + 11, y - 1);
      bone(m, x + 6, y + 4, x + 11, y + 6);
      break;
    }
    case 'quadruped': {
      skull(m, x - 11, y - 3, 5, 4, 3);
      skullAt = { x: x - 11, y: y - 3, w: 5 };
      bone(m, x - 8, y - 2, x + 9, y + 1, 1, false);
      for (let k = 0; k < 6; k += 1) {
        const rx = x - 6 + k * 2;
        const ry = y - 2 + Math.round(k * 0.2);
        const h = k < 4 ? 4 : 3;
        m.set(rx, ry - 1, WHITE);
        bone(m, rx, ry, rx + 1, ry + h, 1, false);
      }
      bone(m, x - 5, y + 2, x - 7, y + 6);
      bone(m, x - 3, y + 2, x - 1, y + 7);
      bone(m, x + 7, y + 2, x + 6, y + 7);
      bone(m, x + 9, y + 2, x + 12, y + 6);
      bone(m, x + 9, y + 1, x + 13, y - 1, 1, false);
      break;
    }
    // A flier's bones are a bird's, small and light (08 § Fliers).
    case 'bird':
    case 'winged': {
      skull(m, x - 6, y - 1, 4, 3, 4, true);
      skullAt = { x: x - 6, y: y - 1, w: 4 };
      bone(m, x - 4, y, x + 3, y + 1, 1, false);
      blob(m, x, y + 1, 2.5, 1.5, WHITE);
      bone(m, x - 1, y - 1, x - 5, y - 6);
      bone(m, x - 5, y - 6, x - 1, y - 8, 1, false);
      bone(m, x + 1, y - 1, x + 6, y - 5);
      bone(m, x + 1, y + 2, x + 1, y + 5);
      bone(m, x + 3, y + 2, x + 4, y + 5);
      break;
    }
    case 'fish': {
      skull(m, x - 10, y, 5, 4, 1);
      skullAt = { x: x - 10, y, w: 5 };
      bone(m, x - 7, y, x + 8, y, 1, false);
      for (let k = 0; k < 6; k += 1) {
        const bx = x - 5 + k * 2;
        const h = 3 - Math.floor(k / 3);
        m.set(bx + 1, y - h, WHITE);
        m.set(bx, y - h + 1, WHITE);
        m.set(bx + 1, y + h, WHITE);
        m.set(bx, y + h - 1, WHITE);
      }
      for (let k = 0; k < 3; k += 1) {
        m.set(x + 9 + k, y - 1 - k, WHITE);
        m.set(x + 9 + k, y + 1 + k, WHITE);
      }
      break;
    }
    case 'serpent': {
      skull(m, x - 12, y - 4, 4, 3, 2);
      skullAt = { x: x - 12, y: y - 4, w: 4 };
      let last: Point | null = null;
      for (let k = 0; k <= 24; k += 1) {
        const sx = x - 10 + k;
        const sy = y - 4 + Math.round(k * 0.3 + Math.sin(k * 0.38) * 3);
        if (last !== null) m.line(last.x, last.y, sx, sy, WHITE);
        if (k % 2 === 0 && k < 21) {
          m.set(sx, sy - 1, WHITE);
          m.set(sx, sy + 1, WHITE);
        }
        last = { x: sx, y: sy };
      }
      break;
    }
    case 'crawler': {
      // A spent husk: shell segments and curled legs.
      blob(m, x - 6, y - 1, 3, 2.5, WHITE);
      blob(m, x + 1, y, 4.5, 3.2, WHITE);
      blob(m, x + 7, y + 1, 2.5, 2, WHITE);
      for (let k = 0; k < 4; k += 1) {
        const lx = x - 4 + k * 3;
        m.line(lx, y - 3, lx - 2, y - 6, WHITE);
        m.set(lx - 1, y - 7, WHITE);
        m.line(lx, y + 3, lx + 1, y + 6, WHITE);
        m.set(lx + 2, y + 6, WHITE);
      }
      break;
    }
    case 'amorphous': {
      // No bones: a dried crust, cracked, with a few hard bits it had swallowed.
      blob(m, x, y, 11, 6, WHITE);
      break;
    }
    case 'engine': {
      // A machine has no bones (18 § Siege breakers, the catapult): broken timbers, crossed, and a wheel.
      bone(m, x - 11, y - 2, x + 8, y + 3, 1, false);
      bone(m, x - 9, y + 4, x + 10, y - 3, 1, false);
      bone(m, x - 3, y - 6, x + 2, y + 6, 1, false);
      blob(m, x + 7, y + 3, 3, 2, WHITE);
      break;
    }
  }
  const color = plan === 'crawler' ? 0xb8a888 : plan === 'amorphous' ? 0xa8b090 : plan === 'engine' ? 0x8a6a48 : BONE;
  litMask(r, m, color);
  if (plan === 'amorphous') {
    for (let k = 0; k < 5; k += 1) {
      const a0 = hash01(61, k) * 2 * Math.PI;
      r.line(x, y, Math.round(x + Math.cos(a0) * 9), Math.round(y + Math.sin(a0) * 5), shade(color, 0.55));
    }
    for (let k = 0; k < 4; k += 1) put(r, x - 6 + k * 4, y - 1 + (k % 2) * 3, BONE);
  }
  if (plan === 'crawler') {
    r.line(x - 2, y - 2, x - 2, y + 2, shade(color, 0.55));
    r.line(x + 4, y - 2, x + 4, y + 3, shade(color, 0.55));
  }
  if (skullAt !== null) sockets(r, skullAt.x, skullAt.y, skullAt.w);
}

for (const plan of ['amorphous', 'bird', 'crawler', 'engine', 'fish', 'humanoid', 'quadruped', 'serpent', 'winged'] as Plan[]) {
  define({ key: skeletonKey(plan), w: 36, h: 28, ax: 18, ay: 14, frames: { idle: 1 }, outline: true, draw: (r, at) => drawSkeleton(r, at, plan) });
}

/** The body plans drawn, for the tests: every row of `bodyPlans` must be here. */
export const SKELETON_PLANS: readonly string[] = ['amorphous', 'bird', 'crawler', 'engine', 'fish', 'humanoid', 'quadruped', 'serpent', 'winged'];

// ---------- weather ----------

const RAIN: Rgb = 0xc8dcf0;
const SNOW_FLAKE: Rgb = 0xf8fcff;
const SNOW_SHADE: Rgb = 0x98a8c0;

define({
  key: 'fx:weather/rain',
  w: 14,
  h: 22,
  ax: 7,
  ay: 18,
  frames: { fall: 1, splash: 3 },
  draw(r, at, ctx) {
    if (ctx.anim === 'fall') {
      // Drops falling, slanted by the wind: a long streak brightest at its foot, and a shorter one
      // behind it up the wind, so a shower reads at the zooms the map is played at (the play-test of
      // 2026-12-10 found one faint streak of eight pixels a tile in sixteen lost on the grass).
      for (let k = 0; k < 10; k += 1) put(r, at.x - 3 + Math.floor(k / 3), at.y - 14 + k, RAIN, 0.45 + k * 0.06);
      for (let k = 0; k < 6; k += 1) put(r, at.x + 3 + Math.floor(k / 3), at.y - 17 + k, RAIN, 0.3 + k * 0.08);
      return;
    }
    const f = ctx.frame;
    const rad = 1.5 + f * 1.5;
    ring(r, at.x, at.y, rad, rad * 0.5, RAIN, 0.8 - f * 0.2);
    if (f < 2) {
      put(r, at.x - 2, at.y - 2 - f, RAIN, 0.8);
      put(r, at.x + 2, at.y - 2 - f, RAIN, 0.8);
      put(r, at.x, at.y - 3 - f * 2, WHITE, 0.7);
    }
  },
});

define({
  key: 'fx:weather/snow',
  w: 11,
  h: 11,
  ax: 5,
  ay: 5,
  frames: { fall: 4 },
  draw(r, at, ctx) {
    // A flake turning as it drifts, five pixels across: a plus with a lit centre, then a cross, each
    // ringed below and to the right in a blue-grey shade, so it reads on snowed ground as on grass.
    const f = ctx.frame;
    const sway = [0, 1, 0, -1][f] as number;
    const x = at.x + sway;
    const y = at.y;
    const arms: readonly (readonly [number, number])[] = f % 2 === 0
      ? [[1, 0], [2, 0], [-1, 0], [-2, 0], [0, 1], [0, 2], [0, -1], [0, -2]]
      : [[1, 1], [2, 2], [-1, -1], [-2, -2], [1, -1], [2, -2], [-1, 1], [-2, 2]];
    for (const [dx, dy] of arms) put(r, x + dx + 1, y + dy + 1, SNOW_SHADE, 0.85);
    put(r, x + 1, y + 1, SNOW_SHADE, 0.85);
    for (const [dx, dy] of arms) put(r, x + dx, y + dy, SNOW_FLAKE, Math.abs(dx) === 2 || Math.abs(dy) === 2 ? 0.8 : 1);
    put(r, x, y, WHITE);
  },
});

define({
  key: 'fx:weather/storm',
  w: 44,
  h: 148,
  ax: 22,
  ay: 136,
  frames: { strike: 4 },
  draw(r, at, ctx) {
    // A stroke of lightning out of the sky onto its tile: the leader, the stroke, its afterimage, the glow it leaves.
    const f = ctx.frame;
    const a = [0.55, 1, 0.6, 0][f] as number;
    if (f < 3) {
      const end = f === 0 ? at.y - 60 : at.y - 2;
      stroke(r, 211, at.x - 4, 2, at.x, end, DAZE, 10, a);
      if (f >= 1) {
        stroke(r, 223, at.x - 2, 50, at.x + 15, 80, DAZE, 5, a * 0.7);
        stroke(r, 227, at.x + 1, 95, at.x - 14, 118, DAZE, 4, a * 0.6);
      }
    }
    if (f >= 1) {
      glow(r, at.x, at.y, [14, 11, 7][f - 1] as number, DAZE, [0.9, 0.6, 0.45][f - 1] as number, FLOOR);
      if (f === 1) star(r, at.x, at.y - 2, 9, WHITE, DAZE.hot);
    }
    if (f === 3) scorch(r, at, 7, 0.7);
  },
});

/** A fog bank's puff: twice a tile across, so neighbouring puffs overlap into one soft bank. */
export const FOG_PUFF_W = 64;
export const FOG_PUFF_H = 44;

define({
  key: 'fx:fog/bank',
  w: FOG_PUFF_W,
  h: FOG_PUFF_H,
  ax: FOG_PUFF_W / 2,
  ay: 26,
  frames: { idle: 1 },
  tint: 'material',
  draw(r, at) {
    // A soft round of mist in white, for the layer to tint and thin: opaque at its heart, fading
    // smoothly to nothing at its rim, with no dither, so puffs laid tile by tile add up to banks.
    for (let y = 0; y < FOG_PUFF_H; y += 1) {
      for (let x = 0; x < FOG_PUFF_W; x += 1) {
        const dx = (x + 0.5 - at.x) / (FOG_PUFF_W / 2);
        const dy = (y + 0.5 - (at.y - 4)) / (FOG_PUFF_H / 2);
        const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
        const a = (1 - d) * (1 - d) * (1 + 2 * d);
        if (a > 1 / 64) r.set(x, y, WHITE, a);
      }
    }
  },
});

/** The veils' frame: a tile's top and the air a creature's height over it. */
const VEIL_W = 36;
const VEIL_H = 48;
const VEIL_AX = 18;
const VEIL_AY = 32;

define({
  key: 'fx:veil/heat',
  w: VEIL_W,
  h: VEIL_H,
  ax: VEIL_AX,
  ay: VEIL_AY,
  frames: { shimmer: 4 },
  draw(r, at, ctx) {
    // Rising shimmer: wavy columns of warm light, their phase climbing frame by frame.
    const f = ctx.frame;
    for (let k = 0; k < 5; k += 1) {
      const bx = at.x - 12 + k * 6;
      const top = at.y - 22 + Math.round(hash01(81, k) * 6);
      for (let y = at.y + 4 - (k % 2) * 3; y > top; y -= 1) {
        const x = bx + Math.round(Math.sin((y + f * 3 + k * 2) * 0.55) * 1.5);
        const t = (y - top) / (at.y + 4 - top);
        r.set(x, y, mix(0xfff0c0, 0xffb060, t), 0.18 + 0.22 * t);
      }
    }
    diamondFill(at.x, at.y, 16, 12, (x, y, e) => {
      if ((1 - e) * 0.35 > ditherThreshold(x + f, y)) r.set(x, y, 0xffd080, 0.25);
    });
  },
});

define({
  key: 'fx:veil/frost',
  w: VEIL_W,
  h: VEIL_H,
  ax: VEIL_AX,
  ay: VEIL_AY,
  frames: { rime: 2 },
  draw(r, at, ctx) {
    // Rime on the tile: a pale crust thickest at its edges, fern-feathers of ice, glints that wink.
    diamondFill(at.x, at.y, 16, 12, (x, y, e) => {
      if (e * 0.8 > ditherThreshold(x, y) + 0.1) r.set(x, y, 0xe0f0ff, 0.5);
    });
    for (let k = 0; k < 4; k += 1) {
      const an = (k / 4) * 2 * Math.PI + 0.785;
      const x0 = at.x + Math.cos(an) * 12;
      const y0 = at.y + Math.sin(an) * 7;
      for (let j = 0; j < 5; j += 1) {
        const x = Math.round(x0 - Math.cos(an) * j * 1.6);
        const y = Math.round(y0 - Math.sin(an) * j * 1.2);
        put(r, x, y, 0xf4fbff, 0.8);
        if (j % 2 === 1) {
          put(r, x + 1, y - 1, 0xc0e0f8, 0.7);
          put(r, x - 1, y - 1, 0xc0e0f8, 0.7);
        }
      }
    }
    for (let k = 0; k < 3; k += 1) {
      const x = Math.round(at.x - 9 + hash01(91, k, ctx.frame) * 18);
      const y = Math.round(at.y - 5 + hash01(93, k, ctx.frame) * 10);
      star(r, x, y, 2, WHITE, 0xc0e0f8, 0.9);
    }
  },
});

// ---------- blasts ----------

const BLAST_W = 72;
const BLAST_H = 80;
const BLAST_AX = 36;
const BLAST_AY = 56;

/** Rock chunks thrown by a blast: little lit cubes on arcs. */
function chunks(r: Raster, seed: number, at: Point, t: number, n: number, color: Rgb): void {
  for (let k = 0; k < n; k += 1) {
    const an = hash01(seed, k, 1) * 2 * Math.PI;
    const sp = (0.5 + hash01(seed, k, 2) * 0.5) * 26 * t;
    const x = Math.round(at.x + Math.cos(an) * sp);
    const y = Math.round(at.y - 6 + Math.sin(an) * sp * FLOOR - 30 * t * (1 - t) * (0.6 + hash01(seed, k, 3)));
    const big = hash01(seed, k, 4) < 0.4;
    r.set(x, y, color);
    r.set(x + 1, y, shade(color, 0.6));
    r.set(x, y + 1, shade(color, 0.8));
    if (big) {
      r.set(x - 1, y, color);
      r.set(x, y - 1, shade(color, 1.2));
    }
  }
}

function drawBlast(r: Raster, at: Point, f: number, rune: boolean): void {
  const pal = rune ? RUNE : FIRE;
  const seed = rune ? 301 : 307;
  const t = f / 5;
  if (f >= 3) {
    // The dust ring on the floor, spreading.
    const rx = 12 + (f - 3) * 5;
    haze(r, at.x, at.y, rx, rx * FLOOR, DUST, 0.35, 0.45);
    ring(r, at.x, at.y, rx, rx * FLOOR, shade(DUST, 1.2), 0.5);
  }
  if (f === 0) {
    glow(r, at.x, at.y - 8, 12, pal);
    star(r, at.x, at.y - 8, 14, WHITE, pal.hot);
    if (rune) {
      // The rune's sign flaring on the face.
      r.line(at.x - 3, at.y - 13, at.x + 3, at.y - 3, WHITE);
      r.line(at.x + 3, at.y - 13, at.x - 3, at.y - 3, WHITE);
      r.line(at.x, at.y - 15, at.x, at.y - 1, WHITE);
    }
    return;
  }
  if (f <= 3) {
    const rad = 9 + f * 4;
    if (rune) {
      ring(r, at.x, at.y - 8, rad, rad * 0.8, pal.mid, 1 - t);
      ring(r, at.x, at.y - 8, rad - 2, (rad - 2) * 0.8, pal.hot, 0.8 - t);
      glow(r, at.x, at.y - 8, 10 - f * 2, pal, 1 - t * 0.5);
    } else {
      glow(r, at.x, at.y - 8 - f * 2, rad, pal, 1 - t * 0.4);
      for (let k = 0; k < 5; k += 1) flame(r, at.x - 10 + k * 5, at.y + 1 - (k % 2) * 2, 14 - Math.abs(k - 2) * 3 - (f - 1) * 2, 2, pal, seed + k + f);
    }
  }
  if (f >= 2) {
    // The smoke and dust climbing.
    const n = rune ? 3 : 5;
    for (let k = 0; k < n; k += 1) {
      const x = at.x - 12 + k * (24 / Math.max(1, n - 1));
      const y = at.y - 14 - (f - 2) * 6 - (k % 2) * 5;
      puff(r, x, y, 5 + (f - 2) * 1.5, rune ? DUST : pal.smoke, Math.max(0.25, 0.8 - (f - 2) * 0.15), 0.9);
    }
  }
  chunks(r, seed, at, Math.min(1, t * 1.25), 14, rune ? shade(ROCK, 1.15) : ROCK);
  if (rune && f <= 3) sparks(r, seed, at.x, at.y - 8, 12, 26, t * 1.5, [pal.core, pal.hot], 1, 10);
}

define({ key: 'fx:blast', w: BLAST_W, h: BLAST_H, ax: BLAST_AX, ay: BLAST_AY, frames: { burst: 6 }, draw: (r, at, ctx) => drawBlast(r, at, ctx.frame, false) });
define({ key: 'fx:blast/rune', w: BLAST_W, h: BLAST_H, ax: BLAST_AX, ay: BLAST_AY, frames: { burst: 6 }, draw: (r, at, ctx) => drawBlast(r, at, ctx.frame, true) });
