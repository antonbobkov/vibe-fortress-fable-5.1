/**
 * The M3 layers of the compositor: `02-systems/23-rendering.md` § Compositor steps 3 (fluids, mist)
 * and 9 (lighting), the `fluid levels` and `temperature` overlays of step 8, § Animation (active
 * fluid shimmer, fire, rain and snow particles), and `algorithms/compositor.md` `fluidOver` and
 * `lighting`, over `glyphs-and-colors.md` § Fluid ramps. What a tile holds (the fluid, its level,
 * mist, smoke, fire) and the night and fog steps are the scene's (`scene/scene.ts`); this module
 * draws them as glyphs. docs/04-implementation/ui-screens/fortress-screen.md § Status bar.
 */

import { FLUID_DEEP_LEVEL, FLUID_MAX_LEVEL } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { Cell } from './cellbuffer';
import { GLYPH_DIGIT_0 } from './glyphs';
import { blend, type Palette, type Rgb } from './palette';
import type { SceneLayers } from './scene/scene';
import type { SceneFluid, SceneMist } from './scene/types';

/** The overlay ids 04 and 05 register (`fluid levels`, `temperature`); the scene owns the ids. */
export { OVERLAY_FLUID_LEVELS, OVERLAY_TEMPERATURE } from './scene/types';

/** `~` for levels 1–2, `≈` for 3–7 (CP437 126 and 247). */
export const GLYPH_WATER_LOW = 126;
export const GLYPH_WATER_HIGH = 247;
/** Fire alternates `^` and `‼` (CP437 94 and 19). */
export const GLYPH_FIRE_A = 94;
export const GLYPH_FIRE_B = 19;
/** Mist on the black mere draws `░` (CP437 176). */
export const GLYPH_MIST = 176;
/** How far the night's haze draws a cell to `mere_mist`, its glyph as far as its ground, and how far a wisp's glyph is. */
export const MERE_HAZE = 0.2;
export const MERE_WISP = 0.6;
/** The share of the mere's bare water cells with a wisp on the evening of the warning. */
export const MERE_EVE_WISPS = 0.1;

/** A hash of a tile and a phase, 0 to 1. */
function hash01(i: number, k: number): number {
  let n = i ^ Math.imul(k, 0x9e3779b1);
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}

/** Rain draws `'`, snow `*` (CP437 39 and 42). */
export const GLYPH_RAIN = 39;
export const GLYPH_SNOW = 42;

/** The temperature overlay's ramp: blue at or below the first, red at or above the second (D-103). */
export const TEMPERATURE_RAMP_COLD_C = -20;
export const TEMPERATURE_RAMP_HOT_C = 40;

/** One outdoor open cell in `PARTICLE_ONE_IN` carries a rain or snow particle each frame (D-103). */
export const PARTICLE_ONE_IN = 16;

/** The fluid ramp band of a level: 1–2, 3–4, 5–6, 7. */
export function levelBand(level: number): number {
  if (level >= FLUID_MAX_LEVEL) return 3;
  return Math.min(2, Math.floor((level - 1) / 2));
}

/**
 * The water ramp band step 3 draws a level in: its `levelBand`, except that water deep enough to
 * drown in (from `FLUID_DEEP_LEVEL`, 04 § Step) is never drawn in a wading band, so it takes the
 * deep band's `water_3` at least. Magma keeps `levelBand`.
 */
export function waterBand(level: number): number {
  const band = levelBand(level);
  return level >= FLUID_DEEP_LEVEL ? Math.max(2, band) : band;
}

export class EnvironmentLayers {
  private readonly water: readonly Rgb[];
  private readonly magma: readonly Rgb[];
  private readonly waterBg: Rgb;
  private readonly waterFullBg: Rgb;
  private readonly magmaBg: Rgb;
  private readonly magmaFullBg: Rgb;
  private readonly mereFg: Rgb;
  private readonly mereBg: Rgb;
  private readonly mereMist: Rgb;
  private readonly mistBg: Rgb;
  private readonly smokeBg: Rgb;
  private readonly fireA: Rgb;
  private readonly fireB: Rgb;
  private readonly rain: Rgb;
  private readonly snow: Rgb;
  private readonly digit: Rgb;
  private readonly cold: Rgb;
  private readonly hot: Rgb;
  private readonly scene: SceneLayers;

  private frame = 0;
  /** The `FLUID_ANIM_MS` phase (0 or 1). */
  fastPhase = 0;
  /** The 1000 ms phase (0 or 1): fire, blink, the hearth pulse. */
  slowPhase = 0;

  constructor(palette: Palette, scene: SceneLayers) {
    const c = (id: string): Rgb => palette.color(id);
    this.scene = scene;
    this.water = [c('water_1'), c('water_2'), c('water_3'), c('water_7')];
    this.magma = [c('magma_1'), c('magma_2'), c('magma_3'), c('magma_7')];
    this.waterBg = c('water_bg');
    this.waterFullBg = c('blue');
    this.magmaBg = c('magma_bg');
    this.magmaFullBg = c('dark_red');
    this.mereFg = c('mere_water');
    this.mereBg = c('mere_deep');
    this.mereMist = c('mere_mist');
    this.mistBg = c('mist_bg');
    this.smokeBg = c('smoke_bg');
    this.fireA = c('yellow');
    this.fireB = c('red');
    this.rain = c('water_1');
    this.snow = c('white');
    this.digit = c('white');
    this.cold = c('blue');
    this.hot = c('red');
  }

  /** The frame's animation phases. */
  beginFrame(animFrame: number): void {
    this.frame = animFrame;
    this.fastPhase = animFrame & 1;
    this.slowPhase = (animFrame >> 1) & 1;
  }

  /**
   * Step 3: water `~` (1–2) or `≈` (3–7) in the ramp colour of its band on `water_bg` (level 7 on
   * `blue`), water from `FLUID_DEEP_LEVEL` in the deep band's at least (`waterBand`); magma the same on `magma_bg` (7: `dark_red`); an active tile swaps the two glyphs on
   * odd phases; frozen water is ice, drawn by step 2. Mist gives `mist_bg`, smoke `smoke_bg`; a burning tile
   * alternates `^` yellow and `‼` red.
   */
  fluidOver(cell: Cell, f: SceneFluid | null): Cell {
    if (f === null) return cell;
    let c = cell;
    if (f.kind !== null && !f.frozen) {
      const level = f.level;
      const magma = f.kind === 'magma';
      let glyph = level <= 2 ? GLYPH_WATER_LOW : GLYPH_WATER_HIGH;
      if (this.fastPhase === 1 && f.active) glyph = glyph === GLYPH_WATER_LOW ? GLYPH_WATER_HIGH : GLYPH_WATER_LOW;
      const band = magma ? levelBand(level) : waterBand(level);
      const full = level >= FLUID_MAX_LEVEL;
      const fg = (magma ? this.magma : this.water)[band] as Rgb;
      const bg = magma ? (full ? this.magmaFullBg : this.magmaBg) : full ? this.waterFullBg : this.waterBg;
      // 03 § The black mere: its water is black at any level.
      c = f.black === true ? { glyph, fg: this.mereFg, bg: this.mereBg } : { glyph, fg, bg };
    }
    if (f.mist) c = { glyph: c.glyph, fg: c.fg, bg: this.mistBg };
    // § Compositor steps, 3: a smoky workshop's tiles take `smoke_bg`, as mist does (05 § Smoke).
    if (f.smoke) c = { glyph: c.glyph, fg: c.fg, bg: this.smokeBg };
    if (f.burning) {
      c = this.slowPhase === 0 ? { glyph: GLYPH_FIRE_A, fg: this.fireA, bg: c.bg } : { glyph: GLYPH_FIRE_B, fg: this.fireB, bg: c.bg };
    }
    return c;
  }

  /**
   * § Animation: "Rain draws `'` on a few random outdoor cells per frame; snow draws `*`": on an
   * outdoor `open` tile with no creature, one cell in `PARTICLE_ONE_IN`, chosen by a hash of the
   * cell and the frame (presentation only, so a golden stays reproducible).
   */
  particleOver(cell: Cell, i: TileIndex, x: number, y: number): Cell {
    const readers = this.scene.readers;
    const w = this.scene.weather;
    if (readers === null || (w !== 'rain' && w !== 'storm' && w !== 'snow')) return cell;
    if (readers.map.kindAt(i) !== TileKind.Open || !readers.map.isOutdoor(i)) return cell;
    let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(this.frame + 1, 83492791);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
    if (((h >>> 0) % PARTICLE_ONE_IN) !== 0) return cell;
    return w === 'snow' ? { glyph: GLYPH_SNOW, fg: this.snow, bg: cell.bg } : { glyph: GLYPH_RAIN, fg: this.rain, bg: cell.bg };
  }

  /**
   * § Animation, mist on the black mere (18 § Mist nights), over the lit cell: by night an even haze over its
   * water and its bank, the ground and the glyph drawn alike toward `mere_mist` (a creature or an item keeps its
   * colour); on the evening of the warning no haze, and a `░` on one water cell in ten. The wisps change each
   * second, and stand still with Reduced motion.
   */
  mereMistOver(cell: Cell, mist: SceneMist, i: TileIndex, bare: boolean): Cell {
    if (mist === 'haze') return { glyph: cell.glyph, fg: bare ? blend(cell.fg, this.mereMist, MERE_HAZE) : cell.fg, bg: blend(cell.bg, this.mereMist, MERE_HAZE) };
    if (!bare || hash01(i, this.scene.reducedMotion ? 1 : this.slowPhase + 1) >= MERE_EVE_WISPS) return cell;
    return { glyph: GLYPH_MIST, fg: blend(cell.bg, this.mereMist, MERE_WISP), bg: cell.bg };
  }

  /** `fluid levels`: the level digit over a fluid tile (the compositor keeps it off a creature). */
  fluidLevelCell(cell: Cell, level: number): Cell {
    return { glyph: GLYPH_DIGIT_0 + level, fg: this.digit, bg: cell.bg };
  }

  /** `temperature`: the `bg` from blue to red over `TEMPERATURE_RAMP_COLD_C` … `TEMPERATURE_RAMP_HOT_C`. */
  temperatureCell(cell: Cell, celsius: number): Cell {
    const span = TEMPERATURE_RAMP_HOT_C - TEMPERATURE_RAMP_COLD_C;
    const a = Math.max(0, Math.min(1, (celsius - TEMPERATURE_RAMP_COLD_C) / span));
    return { glyph: cell.glyph, fg: cell.fg, bg: blend(this.cold, this.hot, a) };
  }
}
