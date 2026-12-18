/**
 * Surface variety: `02-systems/23-rendering.md` § Compositor step 2 (natural outdoor surfaces),
 * over the biome's row of `03-content/regions-biomes-and-traits.md` § Biome surface.
 *
 * Presentation only. Every choice is a pure function of the tile's position: the scene's per-tile
 * variant hash (`SceneTerrain.variant`, `core/flowers`'s `surfaceTileHash`) picks glyph variants,
 * flowers and plant shades, and a low-frequency patch field groups the tints, so a
 * meadow drifts between greens in patches rather than flickering tile by tile. The colours are a
 * small fixed set per biome (blends at two strengths), so the atlas keeps few colour sheets.
 */

import { FIXED_SCALE, type Fixed } from '@core/fixed';
import { flowerByHash } from '@core/flowers';
import { valueNoise2 } from '@core/noise';
import type { Registry } from '@core/registry';
import type { Cell } from './cellbuffer';
import {
  GLYPH_FLOWER,
  GLYPH_GRASS,
  GLYPH_GRASS_SHORT,
  GLYPH_GRASS_TUFT,
  GLYPH_PEBBLE,
  GLYPH_ROUGH_FLOOR,
  GLYPH_STONE,
} from './glyphs';
import { blend, brighten, type Palette, type Rgb } from './palette';
import {
  GRASS_TINT_ALPHA,
  ISO_GRASS_SEASON,
  ISO_GRASS_TONE_STEPS,
  ISO_GRASS_TONE_STRENGTH,
  PLANT_SHADE_DARK,
  PLANT_SHADE_LIGHT,
  ROCK_TINT_ALPHA,
  ROCK_TINT_FROM,
  SURFACE_PATCH_PERIOD,
} from './constants';

/** The salt of the patch field (presentation only); the per-tile hash is the scene's variant, `core/flowers`'s, which 07 counts flowers with. */
const SALT_PATCH = 0x2c1b3c6d;

interface SurfaceRow {
  readonly id: string;
  readonly soil?: readonly { readonly material: string; readonly weight: number }[];
  readonly surface?: {
    readonly grassTints: readonly string[];
    readonly flowers: Fixed;
    readonly flowerColors: readonly string[];
    readonly rockTints: readonly string[];
  };
}

interface Look {
  readonly grassTints: readonly Rgb[];
  readonly flowers: Fixed;
  readonly flowerColors: readonly Rgb[];
  readonly rockTints: readonly Rgb[];
}

const NO_LOOK: Look = { grassTints: [], flowers: 0, flowerColors: [], rockTints: [] };

export class SurfaceVariety {
  private readonly looks = new Map<string, Look>();
  private look: Look = NO_LOOK;
  private readonly blends = new Map<number, Map<number, Rgb>>();
  private readonly lights = new Map<Rgb, Rgb>();
  private readonly black: Rgb;

  constructor(registry: Registry, palette: Palette) {
    this.black = palette.color('black');
    const biomes = registry.table<SurfaceRow>('biomes');
    const color = (id: string): Rgb | null => (palette.has(id) ? palette.color(id) : null);
    const colors = (ids: readonly string[] | undefined): Rgb[] => (ids ?? []).map(color).filter((c): c is Rgb => c !== null);
    for (const id of biomes.ids()) {
      const s = biomes.byId(id)?.surface;
      this.looks.set(id, {
        grassTints: colors(s?.grassTints),
        flowers: s?.flowers ?? 0,
        flowerColors: colors(s?.flowerColors),
        rockTints: colors(s?.rockTints),
      });
    }
  }

  /** The biome of the map in view (null: no variety but the plant shades). */
  setBiome(biome: string | null): void {
    this.look = biome === null ? NO_LOOK : (this.looks.get(biome) ?? NO_LOOK);
  }

  /** A blend, kept by its alpha and then by its two colours (one number: 24 bits each). */
  private mix(base: Rgb, tint: Rgb, alpha: number): Rgb {
    let byPair = this.blends.get(alpha);
    if (byPair === undefined) {
      byPair = new Map();
      this.blends.set(alpha, byPair);
    }
    const key = (base & 0xffffff) * 0x1000000 + (tint & 0xffffff);
    let c = byPair.get(key);
    if (c === undefined) {
      c = blend(base, tint, alpha);
      byPair.set(key, c);
    }
    return c;
  }

  /** The patch field at a column: `Fixed` 0 … 1000. */
  private patch(x: number, y: number): number {
    return valueNoise2(SALT_PATCH, x, y, SURFACE_PATCH_PERIOD, 1);
  }

  /**
   * Outdoor grass: the glyph varies (`"` mostly, `'` and `` ` ``); the colour leans toward one of
   * the biome's grass tints by patch, at half or full `GRASS_TINT_ALPHA`; a `flowers` share of the
   * tiles is a flower `*` in one of the biome's flower colours. `h` is the tile's variant hash.
   */
  grass(base: Rgb, x: number, y: number, h: number): Cell {
    const look = this.look;
    if (look.flowerColors.length > 0 && flowerByHash(look.flowers, h)) {
      return { glyph: GLYPH_FLOWER, fg: look.flowerColors[(h >>> 20) % look.flowerColors.length] as Rgb, bg: this.black };
    }
    const g = h % 8;
    const glyph = g < 5 ? GLYPH_GRASS : g < 7 ? GLYPH_GRASS_SHORT : GLYPH_GRASS_TUFT;
    let fg = base;
    if (look.grassTints.length > 0) {
      const p = this.patch(x, y);
      const k = Math.min(look.grassTints.length - 1, Math.floor((p * look.grassTints.length) / FIXED_SCALE));
      const strength = (h >>> 4) % 3;
      if (strength > 0) fg = this.mix(base, look.grassTints[k] as Rgb, (GRASS_TINT_ALPHA * strength) / 2);
    }
    return { glyph, fg, bg: this.black };
  }

  /**
   * The graphical map's outdoor grass colour (23 § Graphical mode › Terrain pictures): the patch
   * field read as a place between the biome's grass tints, each tint at the middle of its band of
   * {@link grass}'s, blended between the two nearest in `ISO_GRASS_TONE_STEPS` steps, and the base
   * leaning toward it at `ISO_GRASS_TONE_STRENGTH` of `GRASS_TINT_ALPHA` on every tile. So a tile's
   * colour differs from its neighbours' by a step or so and a meadow drifts between its greens with
   * no tile drawn apart, from a small set of colours (the atlas tints its frames by each).
   */
  grassTone(base: Rgb, x: number, y: number): Rgb {
    const tints = this.look.grassTints;
    const n = tints.length;
    if (n === 0) return base;
    let hue = tints[0] as Rgb;
    if (n > 1) {
      const q = Math.min(n - 1, Math.max(0, (this.patch(x, y) * n) / FIXED_SCALE - 0.5));
      const j = Math.min(n - 2, Math.floor(q));
      const step = Math.round((q - j) * ISO_GRASS_TONE_STEPS);
      hue = step === 0 ? (tints[j] as Rgb) : this.mix(tints[j] as Rgb, tints[j + 1] as Rgb, step / ISO_GRASS_TONE_STEPS);
    }
    return this.mix(base, hue, GRASS_TINT_ALPHA * ISO_GRASS_TONE_STRENGTH);
  }

  /**
   * The graphical map's outdoor grass tone in its season (0 spring … 3 winter): leaning toward the
   * season's colour of `ISO_GRASS_SEASON` by its share, or as it is in a season with none. One of a
   * small set of colours, kept, as the tones are.
   */
  grassInSeason(tone: Rgb, season: number): Rgb {
    const s = ISO_GRASS_SEASON[season] ?? null;
    return s === null ? tone : this.mix(tone, s.color, s.alpha);
  }

  /** The flower on an outdoor grass tile of variant hash `h`, in its colour, or null: {@link grass}'s flowers. */
  flower(h: number): Rgb | null {
    const look = this.look;
    if (look.flowerColors.length === 0 || !flowerByHash(look.flowers, h)) return null;
    return look.flowerColors[(h >>> 20) % look.flowerColors.length] as Rgb;
  }

  /**
   * An outdoor bare floor of natural rock or soil: loose stones and pebbles (`∙`, `·`) among the
   * plain `.`; rock in a patch above `ROCK_TINT_FROM` leans toward the biome's lichen or moss. Sand
   * (`even`), like any bare floor of a biome with no grass, lies in one tone: a shore or a dune is
   * not a quilt.
   */
  bareFloor(material: Rgb, rock: boolean, x: number, y: number, h: number, even = false): Cell {
    const g = h % 10;
    const glyph = g < 6 ? GLYPH_ROUGH_FLOOR : g < 9 ? GLYPH_PEBBLE : GLYPH_STONE;
    let fg = material;
    const tints = this.look.rockTints;
    if (rock && tints.length > 0) {
      const p = this.patch(x, y);
      if (p >= ROCK_TINT_FROM) {
        const tint = tints[(h >>> 12) % tints.length] as Rgb;
        fg = this.mix(material, tint, (h >>> 5) % 2 === 0 ? ROCK_TINT_ALPHA : ROCK_TINT_ALPHA / 2);
      }
    } else if ((h >>> 5) % 4 === 0 && this.look.grassTints.length > 0 && !even) {
      // A biome with no grass (the desert's sand) lies in one tone.
      fg = this.mix(material, this.black, PLANT_SHADE_DARK / 2);
    }
    return { glyph, fg, bg: this.black };
  }

  /** A tree's or shrub's shade: its species colour, a lighter one or a darker one, by the tile's variant hash. */
  plantShade(color: Rgb, h: number): Rgb {
    const s = (h >>> 7) % 4;
    if (s === 1) return this.lighter(color);
    if (s === 2) return this.mix(color, this.black, PLANT_SHADE_DARK);
    return color;
  }

  private lighter(color: Rgb): Rgb {
    let c = this.lights.get(color);
    if (c === undefined) {
      c = brighten(color, PLANT_SHADE_LIGHT);
      this.lights.set(color, c);
    }
    return c;
  }
}

/** What a kept surface cell was drawn for: grass, a bare floor of rock, of sand, or of anything else. */
export const SurfaceKind = { Grass: 1, Rock: 2, Bare: 3, Sand: 4 } as const;
export type SurfaceKind = (typeof SurfaceKind)[keyof typeof SurfaceKind];

/**
 * The surface variety's cells kept by map column (23 § Compositor step 2): a cell is a pure function
 * of its tile's position, the biome's look, its kind (grass, bare rock, bare floor) and its base
 * colour, so each column keeps the last cell drawn there with its level, kind and colour, and gives it
 * back while they are the same. A tile whose kind, material, plant or season colour changes asks with
 * another kind or colour and is drawn afresh; a change of biome drops every kept cell. The cells are
 * the ones {@link SurfaceVariety} draws, byte for byte.
 */
export class SurfaceMemo {
  private plane = 0;
  private biome: string | null = null;
  private keys = new Int32Array(0);
  private levels = new Int32Array(0);
  private glyphs = new Int32Array(0);
  private fgs = new Int32Array(0);
  private bgs = new Int32Array(0);

  /** The frame's biome: a change drops every kept cell. */
  setBiome(biome: string | null): void {
    if (biome !== this.biome) this.keys.fill(0);
    this.biome = biome;
  }

  /** The cell kept for a column at level `z`, drawn as `kind` over `color`, or null. */
  get(plane: number, col: number, z: number, kind: SurfaceKind, color: Rgb): Cell | null {
    if (plane !== this.plane || this.keys[col] !== key(kind, color) || this.levels[col] !== z) return null;
    return { glyph: this.glyphs[col] as number, fg: this.fgs[col] as Rgb, bg: this.bgs[col] as Rgb };
  }

  /** Keep a column's cell; a map of another size starts the memo afresh. */
  put(plane: number, col: number, z: number, kind: SurfaceKind, color: Rgb, cell: Cell): void {
    if (plane !== this.plane) {
      this.plane = plane;
      this.keys = new Int32Array(plane);
      this.levels = new Int32Array(plane);
      this.glyphs = new Int32Array(plane);
      this.fgs = new Int32Array(plane);
      this.bgs = new Int32Array(plane);
    }
    this.keys[col] = key(kind, color);
    this.levels[col] = z;
    this.glyphs[col] = cell.glyph;
    this.fgs[col] = cell.fg;
    this.bgs[col] = cell.bg;
  }
}

/** A kept cell's key: its kind over its colour's 24 bits (never 0: the kind is at least 1). */
function key(kind: SurfaceKind, color: Rgb): number {
  return kind * 0x1000000 + (color & 0xffffff);
}
