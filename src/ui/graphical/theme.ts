/**
 * The graphical interface's theme: carved stone, iron and brass (24 § Graphical interface).
 *
 * The six materials are palette rows (`glyphs-and-colors.md` § State and UI colors, the `gui_`
 * rows), so the colorblind setting reaches them as it reaches every colour; the shades a widget
 * needs (a plate's lit top, a trough, a brass selection plate) are mixed from them here. The state
 * colours (good, bad, alert, danger, the key colour) are the glyph palette's own rows, so red is
 * still danger and green still good. The numbers below are the look's: the bevel, the rivets, the
 * iron rules and the stone's noise, in units of one cell's sixteenth so they scale with the zoom.
 */

import { blend, type Palette, type Rgb } from '@render/palette';

/** Cell pixels per drawing unit: a 16 px cell draws its bevels 1 px wide, a 32 px cell 2 px. */
export const GUI_UNIT_CELL_PX = 16;
/** A plate's lit top edge and shaded bottom edge, in units. */
export const GUI_BEVEL_UNITS = 1;
/** A rivet's diameter, in units (at least 3 px). */
export const GUI_RIVET_UNITS = 3;
/** An iron rule's thickness (a frame line, a separator), in units (at least 2 px); a double rule adds 2. */
export const GUI_IRON_UNITS = 2;
/** The stone texture's width in px (it repeats across the screen) and its height in cell rows. */
export const GUI_STONE_TILE_PX = 256;
export const GUI_STONE_TILE_ROWS = 8;
/** The stone's fine grain: each pixel's brightness varies by up to this share either way. */
export const GUI_STONE_NOISE = 0.05;
/** The stone's soft mottling: a smooth noise of this cell size in px and this share either way. */
export const GUI_STONE_MOTTLE_PX = 16;
export const GUI_STONE_MOTTLE = 0.07;
/** The faint diagonal tooling of carved stone: one line in `GUI_STONE_STREAK_EVERY` px, this much lighter. */
export const GUI_STONE_STREAK_EVERY = 8;
export const GUI_STONE_STREAK = 0.03;
/** A row or tab under the pointer: a wash of the lantern's colour this strong over it. */
export const GUI_HOVER_WASH = 0.16;
/** How much of a faded icon shows over its stone (the picture of an embark row that is not chosen). */
export const GUI_FADED_ICON_ALPHA = 0.46;
/** The alert moment's red edge: how many cells in it fades out, and how strong it is at the very edge. */
export const GUI_ALERT_EDGE_CELLS = 4;
export const GUI_ALERT_EDGE_ALPHA = 0.6;
/** The fortress under a dialog or the game menu: a black wash this strong over it. */
export const GUI_DIM_ALPHA = 0.6;
/** A tooltip box's shadow: this many units wide along its right and bottom sides, a wash of the outline this strong. */
export const GUI_TOOLTIP_SHADOW_UNITS = 2;
export const GUI_TOOLTIP_SHADOW_ALPHA = 0.45;

/** The theme's colours, resolved from the live palette. */
export interface GuiTheme {
  /** The six materials (the `gui_` palette rows). */
  readonly stone: Rgb;
  readonly stoneDark: Rgb;
  readonly iron: Rgb;
  readonly ironLight: Rgb;
  readonly brass: Rgb;
  readonly lantern: Rgb;
  /** Outlines and the deepest shadow. */
  readonly outline: Rgb;
  /** A bevelled plate (a button, a tab, a key cap): its top and bottom halves, lit edge and shade. */
  readonly plateTop: Rgb;
  readonly plateBottom: Rgb;
  readonly plateLit: Rgb;
  readonly plateShade: Rgb;
  /** A hot plate (focused, lit). */
  readonly hotTop: Rgb;
  readonly hotBottom: Rgb;
  /** A plate under the pointer (lit) and one pressed (sunk). */
  readonly litTop: Rgb;
  readonly litBottom: Rgb;
  readonly litEdge: Rgb;
  readonly sunkTop: Rgb;
  readonly sunkBottom: Rgb;
  /** A disabled plate: flat and grey. */
  readonly plateOff: Rgb;
  /** A selected row's plate and its rim. */
  readonly brassPlate: Rgb;
  readonly brassDark: Rgb;
  /** A marked row's faint tint. */
  readonly brassTint: Rgb;
  /** A sunken groove (a bar's trough, a scrollbar's groove, a key cap's face). */
  readonly trough: Rgb;
  /** The glyph theme's cell colours, which tell the painter what a cell is. */
  readonly black: Rgb;
  readonly panelBg: Rgb;
  readonly border: Rgb;
  readonly text: Rgb;
  readonly dim: Rgb;
  readonly key: Rgb;
  /** The tones of bars and cards. */
  readonly value: Rgb;
  readonly good: Rgb;
  readonly bad: Rgb;
  readonly note: Rgb;
  readonly alert: Rgb;
  readonly danger: Rgb;
  readonly mood: Rgb;
}

export function guiThemeOf(palette: Palette): GuiTheme {
  const c = (id: string): Rgb => palette.color(id);
  const stone = c('gui_stone');
  const stoneDark = c('gui_stone_dark');
  const iron = c('gui_iron');
  const ironLight = c('gui_iron_light');
  const brass = c('gui_brass');
  const lantern = c('gui_lantern');
  const outline = 0x000000;
  return {
    stone,
    stoneDark,
    iron,
    ironLight,
    brass,
    lantern,
    outline,
    plateTop: blend(stone, ironLight, 0.16),
    plateBottom: blend(stone, ironLight, 0.06),
    plateLit: blend(stone, ironLight, 0.42),
    plateShade: blend(stoneDark, outline, 0.5),
    hotTop: blend(blend(stone, ironLight, 0.22), lantern, 0.12),
    hotBottom: blend(blend(stone, ironLight, 0.1), lantern, 0.08),
    litTop: blend(blend(stone, ironLight, 0.24), lantern, 0.2),
    litBottom: blend(blend(stone, ironLight, 0.1), lantern, 0.14),
    litEdge: blend(blend(stone, ironLight, 0.42), lantern, 0.5),
    sunkTop: blend(stoneDark, outline, 0.3),
    sunkBottom: blend(blend(stone, ironLight, 0.08), lantern, 0.1),
    plateOff: blend(stoneDark, iron, 0.18),
    brassPlate: blend(stone, brass, 0.3),
    brassDark: blend(stoneDark, brass, 0.5),
    brassTint: blend(stoneDark, brass, 0.1),
    trough: blend(stoneDark, outline, 0.55),
    black: c('black'),
    panelBg: c('panel_bg'),
    border: c('panel_border'),
    text: c('text'),
    dim: c('text_dim'),
    key: c('text_key'),
    value: c('text_value'),
    good: c('text_good'),
    bad: c('text_bad'),
    note: c('note'),
    alert: c('alert'),
    danger: c('danger'),
    mood: c('hollow_violet'),
  };
}

/** Drawing units at a cell size (see {@link GUI_UNIT_CELL_PX}). */
export function guiUnit(cellPx: number): number {
  return Math.max(1, Math.round(cellPx / GUI_UNIT_CELL_PX));
}

/**
 * The largest growth of at most `room` (at least 1): a whole factor, or where the interface's scale
 * `unit` is not whole and above 1, a whole multiple of it (1.5, 3, 4.5 at 24 px cells).
 */
export function growth(room: number, unit = 1): number {
  const whole = Math.floor(room);
  if (unit <= 1 || Number.isInteger(unit)) return whole;
  return Math.max(whole, Math.floor(room / unit) * unit);
}
