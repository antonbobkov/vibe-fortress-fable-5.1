/**
 * How each UI mark is drawn in graphics mode (24 § Graphical interface › Marks).
 *
 * A mark's graphic fills its cells' pixels; the painter then draws the cells' text over it, except
 * for the marks that stand for their cells entirely (a bar, a toggle, a scrollbar). Everything is
 * drawn with whole-pixel rectangles in the theme's colours, scaled by the drawing unit, so a frame
 * is the same picture at every zoom and on the raster backend of the tests.
 */

import type { CanvasFactory, Ctx2D } from '@platform/canvas';
import type { CellBuffer, Rect } from '@render/cellbuffer';
import { blend, type Rgb } from '@render/palette';
import { hash01, Raster } from '@render/sprites/raster';
import { GUI_KEYCAP_INSET_PX } from '../constants';
import type { BarTone, CardTone, IconLayer, UiMark } from '../ui-marks';
import { drawBodyOutline } from './body-outline';
import { drawPortrait, portraitDrawsPicture } from './portraits';
import {
  GUI_BEVEL_UNITS,
  GUI_HOVER_WASH,
  GUI_IRON_UNITS,
  GUI_RIVET_UNITS,
  GUI_STONE_MOTTLE,
  GUI_STONE_MOTTLE_PX,
  GUI_STONE_NOISE,
  GUI_STONE_STREAK,
  GUI_STONE_STREAK_EVERY,
  GUI_TOOLTIP_SHADOW_ALPHA,
  GUI_TOOLTIP_SHADOW_UNITS,
  GUI_UNIT_CELL_PX,
  growth,
  type GuiTheme,
} from './theme';

/** Whole-pixel rectangles in palette colours on a 2D context. */
export class Pen {
  constructor(readonly ctx: Ctx2D, private readonly hex: (c: Rgb) => string) {}

  fill(x: number, y: number, w: number, h: number, c: Rgb): void {
    if (w <= 0 || h <= 0) return;
    this.ctx.fillStyle = this.hex(c);
    this.ctx.fillRect(x, y, w, h);
  }

  /** A rectangle's outline, `t` px thick, inside its bounds. */
  outline(x: number, y: number, w: number, h: number, c: Rgb, t = 1): void {
    this.fill(x, y, w, t, c);
    this.fill(x, y + h - t, w, t, c);
    this.fill(x, y + t, t, h - 2 * t, c);
    this.fill(x + w - t, y + t, t, h - 2 * t, c);
  }

  /** A vertical two-tone fill: the top half `top`, the bottom half `bottom`, a blended band between. */
  shaded(x: number, y: number, w: number, h: number, top: Rgb, bottom: Rgb): void {
    const half = Math.floor(h / 2);
    const band = Math.max(1, Math.floor(h / 6));
    this.fill(x, y, w, half - band, top);
    this.fill(x, y + half - band, w, 2 * band, blend(top, bottom, 0.5));
    this.fill(x, y + half + band, w, h - half - band, bottom);
  }
}

/** What a mark is drawn with: the pen, the theme, the cell grid and its text. */
export interface MarkScene {
  readonly pen: Pen;
  /** Makes a canvas to keep a drawn picture on. */
  readonly createCanvas: CanvasFactory;
  readonly theme: GuiTheme;
  /** Pixels a cell. */
  readonly cell: number;
  /** Pixels a drawing unit. */
  readonly unit: number;
  readonly cells: CellBuffer;
  /** Fill a rectangle with the panels' stone texture. */
  stone(x: number, y: number, w: number, h: number): void;
  /** Lay a panel's stone over the cells of a rectangle that are stone (black or panel), keeping any other colour. */
  slab(r: Rect): void;
  /** Draw the cells of a rectangle's backgrounds again, over whatever marks were drawn there (a `cover` mark). */
  ground(r: Rect): void;
  /** The cells that are text on a box-drawing rule's place (a panel's title on its top edge). */
  isRule(col: number, row: number): boolean;
  /** Whether a cell draws nothing (a blank). */
  isBlank(col: number, row: number): boolean;
  /** Draw an icon mark's sprite from the atlas in its cells, `over` laid on it, see-through when `faded`; false when its key has no art (the glyph stands in). */
  icon(r: Rect, key: string, anim?: string, over?: readonly IconLayer[], faded?: boolean): boolean;
  /** The button, tab or row under the pointer (drawn lit), or null. */
  readonly hot: UiMark | null;
  /** The button pressed under the pointer (drawn sunk, its words a unit lower), or null. */
  readonly sunk: Rect | null;
  /** A see-through wash of a colour over a px rectangle, `alpha` of it over what is there. */
  wash(x: number, y: number, w: number, h: number, c: Rgb, alpha: number): void;
  /** Whether a cell is drawn on a colour of its own, not stone (an inverted cell: a field's caret). */
  isLit(col: number, row: number): boolean;
}

/** Whether a rectangle lies inside another. */
export function within(inner: Rect, outer: Rect): boolean {
  return inner.col >= outer.col && inner.row >= outer.row && inner.col + inner.cols <= outer.col + outer.cols && inner.row + inner.rows <= outer.row + outer.rows;
}

/** Whether a cell is in a rectangle. */
export function holds(r: Rect, col: number, row: number): boolean {
  return col >= r.col && row >= r.row && col < r.col + r.cols && row < r.row + r.rows;
}

/**
 * The mark the pointer lights: the last button (not a disabled one), tab or row recorded whose cells
 * hold the pointer's, so a button on a row is lit rather than its row. Null with no pointer or none.
 */
export function hoveredMark(marks: readonly UiMark[], col: number, row: number): UiMark | null {
  for (let k = marks.length - 1; k >= 0; k -= 1) {
    const m = marks[k] as UiMark;
    if (m.kind !== 'button' && m.kind !== 'tab' && m.kind !== 'row') continue;
    if (m.kind === 'button' && m.state === 'disabled') continue;
    if (holds(m.rect, col, row)) return m;
  }
  return null;
}

/** A mark's rectangle in px. */
export function pxRect(scene: MarkScene, r: Rect): { x: number; y: number; w: number; h: number } {
  const c = scene.cell;
  return { x: r.col * c, y: r.row * c, w: r.cols * c, h: r.rows * c };
}

/**
 * The marks as drawn: a key cap inside a toggle's cells is left out, as the toggle stands for those
 * cells (a list or label that reads a check box's `[x]` or `[■]` as a key does not give it a cap).
 * A row that is marked after its words were written goes under the key caps in them.
 */
export function drawnMarks(marks: readonly UiMark[]): readonly UiMark[] {
  const toggles = marks.filter((m) => m.kind === 'toggle');
  const drawn = toggles.length === 0 ? marks : marks.filter((m) => m.kind !== 'keycap' || !toggles.some((t) => within(m.rect, t.rect)));
  return capsOverRows(drawn);
}

function capsOverRows(marks: readonly UiMark[]): readonly UiMark[] {
  let out: UiMark[] | null = null;
  for (let k = 0; k < marks.length; k += 1) {
    const row = marks[k] as UiMark;
    if (row.kind !== 'row') continue;
    const now: readonly UiMark[] = out ?? marks;
    // The row's caps are the marks just before it: from the last one that is outside the row, or is a box over it.
    let from = k;
    while (from > 0 && within((now[from - 1] as UiMark).rect, row.rect) && !['cover', 'tooltip', 'panel', 'row'].includes((now[from - 1] as UiMark).kind)) from -= 1;
    if (!now.slice(from, k).some((m) => m.kind === 'keycap')) continue;
    out ??= [...marks];
    const under = out.slice(from, k);
    out.splice(from, k - from + 1, ...under.filter((m) => m.kind !== 'keycap'), row, ...under.filter((m) => m.kind === 'keycap'));
  }
  return out ?? marks;
}

/** Whether a mark's graphic stands for its cells, so their glyphs are not drawn. */
export function hidesCells(m: UiMark): boolean {
  return m.kind === 'bar' || m.kind === 'toggle' || m.kind === 'scrollbar' || m.kind === 'body' || (m.kind === 'portrait' && portraitDrawsPicture(m.look));
}

/** Draw one mark's graphic in its cells. */
export function drawMark(scene: MarkScene, m: UiMark): void {
  switch (m.kind) {
    case 'panel': drawPanel(scene, m.rect); break;
    case 'frame': break; // its rule is the iron of its box-drawing cells (the painter draws those)
    case 'bar':
      if (m.pips !== undefined && m.pips > 0) drawPips(scene, m.rect, m.value, m.max, m.pips, barColour(scene, m.rect, m.tone));
      else drawBar(scene, m.rect, m.value, m.max, barColour(scene, m.rect, m.tone));
      break;
    case 'button': drawButton(scene, m.rect, m.state, scene.hot === m, scene.sunk !== null && scene.hot === m); break;
    case 'tab': drawTab(scene, m.rect, m.active, m.icon, scene.hot === m); break;
    case 'row': drawRow(scene, m.rect, m.selected, m.marked, scene.hot === m); break;
    case 'keycap': drawKeycap(scene, m.rect, scene.sunk !== null && within(m.rect, scene.sunk) ? scene.unit : 0); break;
    case 'icon': if (!scene.icon(m.rect, m.sprite, m.anim, m.over, m.faded)) drawPlinth(scene, m.rect); break;
    case 'portrait': {
      const p = pxRect(scene, m.rect);
      drawPortrait(scene.pen.ctx, scene.createCanvas, scene.theme, p.x, p.y, p.w, p.h, m.look, m.rect.rows, scene.cell / GUI_UNIT_CELL_PX);
      break;
    }
    case 'body': {
      // The whole figure's box, of which this mark draws its own row.
      const p = pxRect(scene, m.rect);
      const box = { x: p.x, y: p.y - m.at * scene.cell, w: p.w, h: m.of * scene.cell };
      drawBodyOutline(scene.pen, scene.theme, box, p.y, p.y + p.h, m.plan, m.parts);
      break;
    }
    case 'toggle':
      if (m.look === 'lamp') drawLamp(scene, m.rect, m.on);
      else if (m.look === undefined && m.rect.cols === 1 && m.rect.rows === 1) drawCheckBox(scene, m.rect, m.on);
      else drawSwitch(scene, m.rect, m.on, m.part === true);
      break;
    case 'scrollbar': drawScrollbar(scene, m.rect, m.at, m.of); break;
    case 'card': drawCard(scene, m.rect, cardColour(scene.theme, m.tone)); break;
    case 'field': drawField(scene, m.rect, m.focused); break;
    case 'vignette': break; // drawn on the map's picture before the cells (`GraphicalUiPainter.underlay`)
    case 'cover': scene.ground(m.rect); break;
    case 'tooltip': drawTooltipBox(scene, m.rect); break;
    case 'leader': {
      // A line of two px from the box's nearest edge to the foe, stepped so its pixels stay square.
      const p = pxRect(scene, m.rect);
      const fx = Math.max(p.x + 4, Math.min(p.x + p.w - 4, m.to.x));
      const fy = Math.max(p.y + 4, Math.min(p.y + p.h - 4, m.to.y));
      const n = Math.max(1, Math.floor(Math.max(Math.abs(m.to.x - fx), Math.abs(m.to.y - fy)) / 2));
      for (let k = 0; k <= n; k += 1) scene.pen.fill(2 * Math.round((fx + ((m.to.x - fx) * k) / n) / 2) - 1, 2 * Math.round((fy + ((m.to.y - fy) * k) / n) / 2) - 1, 4, 4, scene.theme.outline);
      for (let k = 0; k <= n; k += 1) scene.pen.fill(2 * Math.round((fx + ((m.to.x - fx) * k) / n) / 2), 2 * Math.round((fy + ((m.to.y - fy) * k) / n) / 2), 2, 2, scene.theme.danger);
      break;
    }
    case 'smalltext': {
      const masks = (globalThis as unknown as { __MASKS: Map<string, Uint8Array> }).__MASKS;
      m.lines.forEach((line, row) => {
        const w = line.length * 8 + 4;
        const x = m.x - Math.floor(w / 2);
        const y = m.y - (m.lines.length - row) * 10;
        scene.wash(x, y, w, 10, scene.theme.outline, m.alpha * 0.7);
        Array.from(line).forEach((ch, k) => {
          const mask = masks.get(ch);
          if (mask === undefined) return;
          for (let q = 0; q < 64; q += 1) if (mask[q] === 1) scene.wash(x + 2 + k * 8 + (q % 8), y + 1 + (q >> 3), 1, 1, scene.theme.text, m.alpha);
        });
      });
      break;
    }
  }
}

/**
 * A tooltip box (24 § Input model) or a dropdown's open list: its shadow along its right and bottom
 * sides over what lies there, and its cells' backgrounds drawn again over the marks under it (as a
 * `cover`). Its frame ({@link drawTooltipFrame}) is drawn after the marks inside it.
 */
function drawTooltipBox(scene: MarkScene, r: Rect): void {
  const { theme: t, unit } = scene;
  const p = pxRect(scene, r);
  const d = GUI_TOOLTIP_SHADOW_UNITS * unit;
  scene.wash(p.x + p.w, p.y + d, d, p.h, t.outline, GUI_TOOLTIP_SHADOW_ALPHA);
  scene.wash(p.x + d, p.y + p.h, p.w - d, d, t.outline, GUI_TOOLTIP_SHADOW_ALPHA);
  scene.ground(r);
}

/** A tooltip box's frame: a unit of outline with a unit of lantern inside it. */
export function drawTooltipFrame(scene: MarkScene, r: Rect): void {
  const { pen, theme: t, unit } = scene;
  const p = pxRect(scene, r);
  pen.outline(p.x, p.y, p.w, p.h, t.outline, unit);
  pen.outline(p.x + unit, p.y + unit, p.w - 2 * unit, p.h - 2 * unit, t.lantern, unit);
}

// ---------- plates ----------

/** A bevelled plate: outline, two-tone face, lit top edge, shaded bottom edge. */
function plate(scene: MarkScene, x: number, y: number, w: number, h: number, top: Rgb, bottom: Rgb, rim: Rgb, lit: Rgb | null): void {
  const { pen, unit, theme } = scene;
  const b = GUI_BEVEL_UNITS * unit;
  pen.outline(x, y, w, h, rim, unit);
  pen.shaded(x + unit, y + unit, w - 2 * unit, h - 2 * unit, top, bottom);
  if (lit !== null) pen.fill(x + unit, y + unit, w - 2 * unit, b, lit);
  pen.fill(x + unit, y + h - unit - b, w - 2 * unit, b, blend(bottom, theme.outline, 0.45));
}

/** A rectangle shrunk by `dy` px top and bottom (a plate sits inside its row with a gap). */
function rowInset(scene: MarkScene, r: Rect): { x: number; y: number; w: number; h: number } {
  const p = pxRect(scene, r);
  const dy = r.rows === 1 && scene.cell >= 12 ? scene.unit : 0;
  return { x: p.x, y: p.y + dy, w: p.w, h: p.h - 2 * dy };
}

/**
 * A button's plate: greyed when disabled; under the pointer lit (the hot plate's lantern tint, its
 * lit edge lantern); pressed under the pointer sunk (its bevel reversed: dark above, lit below).
 */
function drawButton(scene: MarkScene, r: Rect, state: 'normal' | 'hot' | 'disabled', lit: boolean, sunk: boolean): void {
  const t = scene.theme;
  const p = rowInset(scene, r);
  const rim = state === 'hot' ? t.brass : t.outline;
  if (state === 'disabled') plate(scene, p.x, p.y, p.w, p.h, t.plateOff, t.plateOff, blend(t.outline, t.iron, 0.4), null);
  else if (sunk) sunkPlate(scene, p.x, p.y, p.w, p.h, rim);
  else if (lit) plate(scene, p.x, p.y, p.w, p.h, t.litTop, t.litBottom, state === 'hot' ? t.lantern : rim, t.litEdge);
  else if (state === 'hot') plate(scene, p.x, p.y, p.w, p.h, t.hotTop, t.hotBottom, t.brass, blend(t.hotTop, t.lantern, 0.45));
  else plate(scene, p.x, p.y, p.w, p.h, t.plateTop, t.plateBottom, t.outline, t.plateLit);
}

/** A pressed plate: outline, its face dark above and lit below, a shadow along its top edge and a lit bottom edge. */
function sunkPlate(scene: MarkScene, x: number, y: number, w: number, h: number, rim: Rgb): void {
  const { pen, unit, theme: t } = scene;
  const b = GUI_BEVEL_UNITS * unit;
  pen.outline(x, y, w, h, rim, unit);
  pen.shaded(x + unit, y + unit, w - 2 * unit, h - 2 * unit, t.sunkTop, t.sunkBottom);
  pen.fill(x + unit, y + unit, w - 2 * unit, b, t.outline);
  pen.fill(x + unit, y + h - unit - b, w - 2 * unit, b, t.litEdge);
}

/** A tab: a raised plate, or joined to its panel when active; its icon, when it has one, in its first cell; lit under the pointer. */
function drawTab(scene: MarkScene, r: Rect, active: boolean, icon: string | undefined, lit: boolean): void {
  const { pen, theme: t, unit } = scene;
  const p = pxRect(scene, r);
  const y = p.y + unit;
  const h = p.h - unit;
  if (active) {
    // Joined to its panel: stone, no bottom rim, a brass top edge.
    pen.fill(p.x, y, p.w, h, t.outline);
    scene.stone(p.x + unit, y + unit, p.w - 2 * unit, h - unit);
    pen.fill(p.x + unit, y + unit, p.w - 2 * unit, 2 * unit, lit ? t.lantern : t.brass);
  } else {
    pen.fill(p.x, y, p.w, h, t.outline);
    pen.shaded(p.x + unit, y + unit, p.w - 2 * unit, h - 2 * unit, lit ? t.litTop : t.plateTop, lit ? t.litBottom : t.plateBottom);
    pen.fill(p.x + unit, y + unit, p.w - 2 * unit, GUI_BEVEL_UNITS * unit, lit ? t.litEdge : t.plateLit);
  }
  if (icon !== undefined) scene.icon({ col: r.col, row: r.row, cols: 1, rows: 1 }, icon);
}

/** A row: a selected one on brass, a marked one tinted and ticked; under the pointer a lantern wash over it (a selected one's edge lantern). */
function drawRow(scene: MarkScene, r: Rect, selected: boolean, marked: boolean, lit: boolean): void {
  const { pen, theme: t, unit } = scene;
  const p = pxRect(scene, r);
  if (selected) {
    pen.fill(p.x, p.y, p.w, p.h, t.brassPlate);
    pen.fill(p.x, p.y, p.w, unit, t.brassDark);
    pen.fill(p.x, p.y + p.h - unit, p.w, unit, t.brassDark);
    pen.fill(p.x, p.y, 2 * unit, p.h, lit ? t.lantern : t.brass);
  } else if (marked) {
    pen.fill(p.x, p.y, p.w, p.h, t.brassTint);
  }
  if (lit && !selected) scene.wash(p.x, p.y, p.w, p.h, t.lantern, GUI_HOVER_WASH);
  if (marked) {
    // The tick: a brass notch down the row's right end.
    const w = Math.max(2, 2 * unit);
    pen.fill(p.x + p.w - w - unit, p.y + 2 * unit, w, p.h - 4 * unit, selected ? t.lantern : t.brass);
  }
}

/**
 * A key cap: a dark plate with an iron rim over its cells, `GUI_KEYCAP_INSET_PX` inside its row at the
 * top and the bottom (the lettering leaves that much air), so a cap never touches the row above or
 * below; `dy` px lower on a pressed button.
 */
function drawKeycap(scene: MarkScene, r: Rect, dy: number): void {
  const { pen, theme: t, unit, cell } = scene;
  const p = pxRect(scene, r);
  // Its sides are the brackets' cells.
  const dx = Math.max(1, Math.floor(cell / 4));
  const x = p.x + dx;
  const w = p.w - 2 * dx;
  const y = p.y + dy + GUI_KEYCAP_INSET_PX;
  const h = p.h - dy - 2 * GUI_KEYCAP_INSET_PX;
  pen.fill(x, y, w, h, t.iron);
  pen.fill(x + unit, y + unit, w - 2 * unit, h - 2 * unit, t.trough);
  pen.fill(x + unit, y + unit, w - 2 * unit, unit, blend(t.trough, t.ironLight, 0.25));
}

/**
 * A text field: a sunken trough with an iron rim over its `[ value___ ]` cells (the brackets and the
 * `_` fill are not drawn), the rim lantern while it has the focus; the caret (an inverted cell) is a
 * brass block over the trough.
 */
function drawField(scene: MarkScene, r: Rect, focused: boolean): void {
  const { pen, theme: t, unit, cell } = scene;
  // The glyphs fill their cells, so the trough takes the whole row, as a key cap does.
  const p = pxRect(scene, r);
  const dx = Math.max(1, Math.floor(cell / 4));
  const x = p.x + dx;
  const w = p.w - 2 * dx;
  pen.fill(x, p.y, w, p.h, t.outline);
  pen.outline(x + unit, p.y + unit, w - 2 * unit, p.h - 2 * unit, focused ? t.lantern : t.iron, unit);
  pen.fill(x + 2 * unit, p.y + 2 * unit, w - 4 * unit, p.h - 4 * unit, t.trough);
  // The trough's inner shadow along its top: it is cut into the stone.
  pen.fill(x + 2 * unit, p.y + 2 * unit, w - 4 * unit, unit, blend(t.trough, t.outline, 0.6));
  for (let col = r.col; col < r.col + r.cols; col += 1) {
    if (scene.isLit(col, r.row)) pen.fill(col * cell, p.y + 2 * unit, cell, p.h - 4 * unit, t.brass);
  }
}

// ---------- meters and controls ----------

/** A bar's fill colour: good and bad by the theme; a need, a skill or a value by the colour drawn. */
function barColour(scene: MarkScene, r: Rect, tone: BarTone): Rgb {
  const t = scene.theme;
  if (tone === 'good') return t.good;
  if (tone === 'bad') return t.bad;
  if (tone === 'skill') return t.brass;
  const cells = scene.cells;
  const at = r.row * cells.cols + r.col;
  const fg = cells.fg[at] as number;
  return fg === t.dim || fg === t.black ? t.value : fg;
}

/** The filled width of a bar's trough: `value` of `max` of `inner` px, whole pixels. */
export function barFillPx(value: number, max: number, inner: number): number {
  if (max <= 0 || inner <= 0) return 0;
  return Math.max(0, Math.min(inner, Math.round((value * inner) / max)));
}

function drawBar(scene: MarkScene, r: Rect, value: number, max: number, colour: Rgb): void {
  const { pen, theme: t, unit, cell } = scene;
  const p = pxRect(scene, r);
  const dy = Math.max(unit, Math.floor(cell / 4));
  const x = p.x + unit;
  const w = p.w - 2 * unit;
  const y = p.y + dy;
  const h = p.h - 2 * dy;
  pen.fill(x, y, w, h, t.outline);
  const inner = w - 2 * unit;
  pen.fill(x + unit, y + unit, inner, h - 2 * unit, t.trough);
  const filled = barFillPx(value, max, inner);
  if (filled > 0) {
    pen.fill(x + unit, y + unit, filled, h - 2 * unit, colour);
    pen.fill(x + unit, y + unit, filled, unit, blend(colour, 0xffffff, 0.35));
    pen.fill(x + unit, y + h - 2 * unit, filled, unit, blend(colour, t.outline, 0.35));
  }
}

/**
 * A bar of pips: `pips` sockets in a row across its cells, each `max / pips` of the value; those the
 * value holds whole filled, the next filled from its left as far as the value goes into it.
 */
function drawPips(scene: MarkScene, r: Rect, value: number, max: number, pips: number, colour: Rgb): void {
  const { pen, theme: t, unit, cell } = scene;
  const p = pxRect(scene, r);
  const dy = Math.max(unit, Math.floor(cell / 4));
  const y = p.y + dy;
  const h = p.h - 2 * dy;
  // Each pip a socket with a unit's rim; a unit of stone between two.
  const step = Math.max(2, Math.floor((p.w - unit) / pips));
  const w = step - unit;
  const x0 = p.x + Math.floor((p.w - step * pips + unit) / 2);
  const held = max > 0 ? Math.max(0, Math.min(pips, (value * pips) / max)) : 0;
  for (let k = 0; k < pips; k += 1) {
    const x = x0 + k * step;
    pen.fill(x, y, w, h, t.outline);
    const inner = Math.max(1, w - 2 * unit);
    pen.fill(x + unit, y + unit, inner, h - 2 * unit, t.trough);
    const filled = k + 1 <= held ? inner : k < held ? barFillPx(held - k, 1, inner) : 0;
    if (filled > 0) {
      // A part-filled pip is a dimmer brass: the way to the next level, not a level.
      const face = filled === inner ? colour : blend(colour, t.trough, 0.35);
      pen.fill(x + unit, y + unit, filled, h - 2 * unit, face);
      pen.fill(x + unit, y + unit, filled, unit, blend(face, 0xffffff, 0.35));
    }
  }
}

/**
 * A one-cell box (a labor grid's `■`/`□`): a square socket rimmed in its cell's colour, a plate of
 * that colour in it when on, so a tint the glyph carried (the labor manager's skill level) stays. An
 * inverted cell (the grid's cursor) keeps its colour round the socket.
 */
function drawCheckBox(scene: MarkScene, r: Rect, on: boolean): void {
  const { pen, theme: t, unit, cell, cells } = scene;
  const p = pxRect(scene, r);
  const at = r.row * cells.cols + r.col;
  const fg = cells.fg[at] as number;
  const colour = fg === t.black ? (cells.bg[at] as number) : fg;
  const d = cell - 2 * Math.max(unit, Math.floor(cell / 6));
  const x = p.x + Math.floor((p.w - d) / 2);
  const y = p.y + Math.floor((p.h - d) / 2);
  pen.fill(x, y, d, d, t.outline);
  pen.outline(x + unit, y + unit, d - 2 * unit, d - 2 * unit, blend(colour, t.outline, 0.3), unit);
  pen.fill(x + 2 * unit, y + 2 * unit, d - 4 * unit, d - 4 * unit, t.trough);
  if (on) {
    const k = 3 * unit;
    pen.fill(x + k, y + k, d - 2 * k, d - 2 * k, colour);
    pen.fill(x + k, y + k, d - 2 * k, unit, blend(colour, 0xffffff, 0.4));
  }
}

/**
 * A slide switch (a toggle's `switch` look, and any box wider than a cell): a track two cells wide at
 * the rect's left, a cell tall less a margin above and below (so switches on rows one under another
 * stand apart), its knob at the left on dark when off and at the right on the good colour when on; a
 * `part` switch (a group some of whose members are on) has its knob mid-way on a dimmed good colour.
 * The rest of the rect is blank.
 */
function drawSwitch(scene: MarkScene, r: Rect, on: boolean, part = false): void {
  const { pen, theme: t, unit, cell } = scene;
  const p = pxRect(scene, r);
  const mx = Math.max(unit, Math.floor(cell / 8));
  const my = Math.max(unit, Math.floor(cell / 5));
  const w = Math.min(p.w, 2 * cell) - 2 * mx;
  const h = p.h - 2 * my;
  const x = p.x + mx;
  const y = p.y + my;
  if (w <= 2 * unit || h <= 2 * unit) return;
  // The track, its corners cut: a rim, then its bed, green when on.
  const lit = on || part;
  const bed = on ? t.good : part ? blend(t.good, t.trough, 0.55) : t.trough;
  pen.fill(x + unit, y, w - 2 * unit, h, t.outline);
  pen.fill(x, y + unit, w, h - 2 * unit, t.outline);
  pen.fill(x + unit, y + unit, w - 2 * unit, h - 2 * unit, bed);
  if (lit) pen.fill(x + unit, y + unit, w - 2 * unit, unit, blend(bed, 0xffffff, 0.35));
  else pen.fill(x + unit, y + h - 2 * unit, w - 2 * unit, unit, blend(bed, t.plateShade, 0.5));
  // The knob: a square plate the track's height, at the end the switch is set to (mid-way for a part).
  const k = h;
  const kx = on ? x + w - k : part ? x + Math.floor((w - k) / 2) : x;
  pen.fill(kx, y, k, k, t.outline);
  pen.fill(kx + unit, y + unit, k - 2 * unit, k - 2 * unit, lit ? t.ironLight : t.iron);
  pen.fill(kx + unit, y + unit, k - 2 * unit, unit, blend(lit ? t.ironLight : t.iron, 0xffffff, 0.4));
}

/**
 * A lamp (a toggle's `lamp` look, a labor manager cell): a socket filling the rect less a margin,
 * rimmed in its first cell's colour, lit with that colour when on and dark when off, so the tint the
 * glyph carried (the skill level) shows either way. An inverted cell (the grid's cursor) gives its
 * background as the colour, as a one-cell box does.
 */
function drawLamp(scene: MarkScene, r: Rect, on: boolean): void {
  const { pen, theme: t, unit, cell, cells } = scene;
  const p = pxRect(scene, r);
  const at = r.row * cells.cols + r.col;
  const fg = cells.fg[at] as number;
  const colour = fg === t.black ? (cells.bg[at] as number) : fg;
  const m = Math.max(unit, Math.floor(cell / 8));
  const x = p.x + m;
  const y = p.y + m;
  const w = p.w - 2 * m;
  const h = p.h - 2 * m;
  if (w <= 4 * unit || h <= 4 * unit) return;
  pen.fill(x, y, w, h, t.outline);
  pen.outline(x + unit, y + unit, w - 2 * unit, h - 2 * unit, on ? colour : blend(colour, t.outline, 0.3), unit);
  if (on) {
    pen.fill(x + 2 * unit, y + 2 * unit, w - 4 * unit, h - 4 * unit, colour);
    pen.fill(x + 2 * unit, y + 2 * unit, w - 4 * unit, unit, blend(colour, 0xffffff, 0.45));
  } else pen.fill(x + 2 * unit, y + 2 * unit, w - 4 * unit, h - 4 * unit, t.trough);
}

/** The thumb of a scrollbar: its top and height in px within a track `h` px tall. */
export function thumbPx(at: number, of: number, rows: number, h: number, min: number): { top: number; height: number } {
  if (of <= rows || of <= 0) return { top: 0, height: h };
  const height = Math.max(min, Math.round((h * rows) / of));
  const top = Math.min(h - height, Math.round((h * at) / of));
  return { top: Math.max(0, top), height };
}

function drawScrollbar(scene: MarkScene, r: Rect, at: number, of: number): void {
  const { pen, theme: t, unit, cell } = scene;
  const p = pxRect(scene, r);
  const w = Math.max(3 * unit, Math.floor(cell / 2));
  const x = p.x + Math.floor((p.w - w) / 2);
  pen.fill(x, p.y, w, p.h, t.outline);
  pen.fill(x + unit, p.y + unit, w - 2 * unit, p.h - 2 * unit, t.trough);
  const thumb = thumbPx(at, of, r.rows, p.h - 2 * unit, Math.floor(cell / 2));
  plate(scene, x, p.y + unit + thumb.top, w, thumb.height, blend(t.iron, t.ironLight, 0.35), t.iron, t.outline, t.ironLight);
}

// ---------- panels, cards and pictures ----------

/** A rivet: a lit dot `GUI_RIVET_UNITS` units across, centred on (cx, cy). */
export function rivet(scene: MarkScene, cx: number, cy: number): void {
  const { pen, theme: t, unit } = scene;
  const d = Math.max(3, GUI_RIVET_UNITS * unit);
  const x = cx - Math.floor(d / 2);
  const y = cy - Math.floor(d / 2);
  const third = Math.max(1, Math.floor(d / 3));
  pen.fill(x, y, d, d, t.outline);
  pen.fill(x, y, d - third, d - third, t.iron);
  pen.fill(x, y, third, third, t.ironLight);
}

function drawPanel(scene: MarkScene, r: Rect): void {
  const { pen, theme: t, unit, cell } = scene;
  const p = pxRect(scene, r);
  scene.slab(r);
  // The iron frame round the slab, in the middle of the edge cells as the box lines were.
  const i = GUI_IRON_UNITS * unit;
  const half = Math.floor(cell / 2) - Math.floor(i / 2);
  const fx = p.x + half;
  const fy = p.y + half;
  const fw = p.w - 2 * half;
  const fh = p.h - 2 * half;
  pen.outline(fx - unit, fy - unit, fw + 2 * unit, fh + 2 * unit, t.outline, unit);
  pen.outline(fx, fy, fw, fh, t.iron, i);
  pen.fill(fx, fy, fw, unit, t.ironLight);
  pen.fill(fx, fy, unit, fh, blend(t.iron, t.ironLight, 0.5));
  for (const [cx, cy] of [[fx, fy], [fx + fw - 1, fy], [fx, fy + fh - 1], [fx + fw - 1, fy + fh - 1]] as const) rivet(scene, cx, cy);
  openWordsOnEdges(scene, r);
  // The title on a brass-edged plate: the run of text on the top edge, the plate a unit taller than
  // its row above and below, so the letters stand inside its rim.
  let first = -1;
  let last = -1;
  for (let k = 1; k < r.cols - 1; k += 1) {
    if (!scene.isRule(r.col + k, r.row) && !scene.isBlank(r.col + k, r.row)) {
      if (first < 0) first = k;
      last = k;
    }
  }
  if (first < 0) return;
  const x0 = p.x + first * cell - Math.floor(cell / 2);
  const w = (last - first + 1) * cell + cell;
  const y0 = p.y - unit;
  const h = cell + 2 * unit;
  pen.fill(x0, y0, w, h, t.brassDark);
  // A title the tutorial points at is written dark on the key colour: the plate keeps that colour.
  const face = scene.cells.get(r.col + last, r.row).bg === t.key ? t.key : t.stoneDark;
  pen.fill(x0 + unit, y0 + unit, w - 2 * unit, h - 2 * unit, face);
  pen.fill(x0 + unit, y0 + unit, w - 2 * unit, unit, blend(face, t.brass, 0.4));
}

/**
 * A word on a panel's left, right or bottom edge (the sidebar's last line, a list's last column)
 * stands in a gap of the iron, as the title stands on its plate on the top edge: its cells, and a
 * single blank between two words, get their stone back, so the frame never strikes through a word.
 */
function openWordsOnEdges(scene: MarkScene, r: Rect): void {
  const { cols, rows } = scene.cells;
  const word = (col: number, row: number): boolean => col >= 0 && col < cols && row >= 0 && row < rows && !scene.isRule(col, row) && !scene.isBlank(col, row);
  const open = (col: number, row: number): void => scene.slab({ col, row, cols: 1, rows: 1 });
  const bottom = r.row + r.rows - 1;
  if (bottom > r.row) {
    for (let k = 0; k < r.cols; k += 1) {
      const col = r.col + k;
      if (word(col, bottom) || (k > 0 && k < r.cols - 1 && word(col - 1, bottom) && word(col + 1, bottom))) open(col, bottom);
    }
  }
  for (let row = r.row + 1; row < bottom; row += 1) {
    if (word(r.col, row)) open(r.col, row);
    if (r.cols > 1 && word(r.col + r.cols - 1, row)) open(r.col + r.cols - 1, row);
  }
}

/** A card's tone colour: note grey, alert amber, danger red, mood violet, trade brass. */
export function cardColour(t: GuiTheme, tone: CardTone): Rgb {
  switch (tone) {
    case 'note': return t.note;
    case 'alert': return t.alert;
    case 'danger': return t.danger;
    case 'mood': return t.mood;
    case 'trade': return t.brass;
  }
}

function drawCard(scene: MarkScene, r: Rect, tone: Rgb): void {
  const { pen, theme: t, unit } = scene;
  const p = pxRect(scene, r);
  pen.fill(p.x, p.y, p.w, p.h, t.outline);
  pen.fill(p.x + unit, p.y + unit, p.w - 2 * unit, p.h - 2 * unit, blend(t.stone, tone, 0.12));
  pen.fill(p.x + unit, p.y + unit, p.w - 2 * unit, unit, blend(t.stone, tone, 0.3));
  pen.fill(p.x + unit, p.y + unit, Math.max(2, 3 * unit), p.h - 2 * unit, tone);
}

/** An icon's plinth, under its cells' glyph: the stand-in of a key that has no art. */
function drawPlinth(scene: MarkScene, r: Rect): void {
  const { pen, theme: t, unit } = scene;
  const p = pxRect(scene, r);
  pen.fill(p.x + unit, p.y + unit, p.w - 2 * unit, p.h - 2 * unit, t.iron);
  pen.fill(p.x + 2 * unit, p.y + 2 * unit, p.w - 4 * unit, p.h - 4 * unit, t.trough);
}

/**
 * A sprite's picture fitted into a `w` × `h` px rectangle, centred: what it covers (pixels of at
 * least half coverage, so a soft shadow does not count) grown by a whole factor when it fits, else
 * shrunk to the nearest pixel, so the pixels stay square and sharp. `unit` is the interface's scale
 * (the cell's px over 16): where it is not whole (1.5 at 24 px cells) the picture may also grow by a
 * whole multiple of it, to the nearest pixel, so a 16 px picture fills a 24 px cell as it fills a
 * 16 px one.
 */
export function fitIcon(src: Raster, w: number, h: number, unit = 1): Raster {
  const out = new Raster(Math.max(0, w), Math.max(0, h));
  let x0 = src.width;
  let y0 = src.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      if (src.alphaAt(x, y) < 128) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0 || w <= 0 || h <= 0) return out;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const room = Math.min(w / bw, h / bh);
  const scale = room >= 1 ? growth(room, unit) : room;
  const dw = Math.max(1, Math.round(bw * scale));
  const dh = Math.max(1, Math.round(bh * scale));
  const ox = Math.floor((w - dw) / 2);
  const oy = Math.floor((h - dh) / 2);
  for (let y = 0; y < dh; y += 1) {
    const sy = y0 + Math.min(bh - 1, Math.floor(y / scale));
    for (let x = 0; x < dw; x += 1) {
      const sx = x0 + Math.min(bw - 1, Math.floor(x / scale));
      const { c, a } = src.get(sx, sy);
      if (a > 0) out.set(ox + x, oy + y, c, a);
    }
  }
  return out;
}

// ---------- box-drawing rules as iron ----------

/** The arms of a box-drawing glyph: left, right, up, down, and whether its lines are double. */
export interface Arms {
  readonly l: boolean;
  readonly r: boolean;
  readonly u: boolean;
  readonly d: boolean;
  readonly double: boolean;
}

/** Box-drawing characters by their arms: `lrud` letters, an uppercase string for double lines. */
const BOX: Readonly<Record<string, string>> = Object.freeze({
  '─': 'lr', '│': 'ud', '┌': 'rd', '┐': 'ld', '└': 'ru', '┘': 'lu', '├': 'rud', '┤': 'lud', '┬': 'lrd', '┴': 'lru', '┼': 'lrud',
  '═': 'LR', '║': 'UD', '╔': 'RD', '╗': 'LD', '╚': 'RU', '╝': 'LU', '╠': 'RUD', '╣': 'LUD', '╦': 'LRD', '╩': 'LRU', '╬': 'LRUD',
  '╒': 'rd', '╓': 'rd', '╕': 'ld', '╖': 'ld', '╘': 'ru', '╙': 'ru', '╛': 'lu', '╜': 'lu',
  '╞': 'rud', '╟': 'rud', '╡': 'lud', '╢': 'lud', '╤': 'lrd', '╥': 'lrd', '╧': 'lru', '╨': 'lru', '╪': 'lrud', '╫': 'lrud',
});

/** The arms of a character, or null when it is not a box-drawing line. */
export function boxArms(ch: string): Arms | null {
  const spec = BOX[ch];
  if (spec === undefined) return null;
  const s = spec.toLowerCase();
  return { l: s.includes('l'), r: s.includes('r'), u: s.includes('u'), d: s.includes('d'), double: spec !== s };
}

/** A box-drawing cell as an iron rule: each arm from the cell's centre to its edge, lit above and left. */
export function drawIronCell(scene: MarkScene, col: number, row: number, arms: Arms): void {
  const { pen, theme: t, unit, cell } = scene;
  const x = col * cell;
  const y = row * cell;
  const th = Math.max(2, (GUI_IRON_UNITS + (arms.double ? 2 : 0)) * unit);
  const o = Math.floor(cell / 2) - Math.floor(th / 2);
  const cx = x + o;
  const cy = y + o;
  if (arms.l || arms.r) {
    const x0 = arms.l ? x : cx;
    const x1 = arms.r ? x + cell : cx + th;
    pen.fill(x0, cy - unit, x1 - x0, th + 2 * unit, t.outline);
  }
  if (arms.u || arms.d) {
    const y0 = arms.u ? y : cy;
    const y1 = arms.d ? y + cell : cy + th;
    pen.fill(cx - unit, y0, th + 2 * unit, y1 - y0, t.outline);
  }
  if (arms.l || arms.r) {
    const x0 = arms.l ? x : cx;
    const x1 = arms.r ? x + cell : cx + th;
    pen.fill(x0, cy, x1 - x0, th, t.iron);
    pen.fill(x0, cy, x1 - x0, unit, t.ironLight);
  }
  if (arms.u || arms.d) {
    const y0 = arms.u ? y : cy;
    const y1 = arms.d ? y + cell : cy + th;
    pen.fill(cx, y0, th, y1 - y0, t.iron);
    pen.fill(cx, y0, unit, y1 - y0, blend(t.iron, t.ironLight, 0.5));
  }
  const corner = (arms.l !== arms.r) && (arms.u !== arms.d);
  if (corner) rivet(scene, cx + Math.floor(th / 2), cy + Math.floor(th / 2));
}

// ---------- stone ----------

/**
 * The stone texture's pixels: `w × h` RGBA in the colour `c`, with a fine grain, a soft mottling and
 * faint diagonal tooling. It repeats seamlessly across and down (its size is a multiple of the
 * mottling's), and it is the same every time: no random stream.
 */
export function stonePixels(c: Rgb, w: number, h: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const gx = Math.max(1, Math.round(w / GUI_STONE_MOTTLE_PX));
  const gy = Math.max(1, Math.round(h / GUI_STONE_MOTTLE_PX));
  const node = (i: number, j: number): number => hash01(seed, ((i % gx) + gx) % gx, ((j % gy) + gy) % gy) - 0.5;
  const r0 = (c >> 16) & 255;
  const g0 = (c >> 8) & 255;
  const b0 = c & 255;
  for (let y = 0; y < h; y += 1) {
    const fy = (y * gy) / h;
    const j = Math.floor(fy);
    const ty = smooth(fy - j);
    for (let x = 0; x < w; x += 1) {
      const fx = (x * gx) / w;
      const i = Math.floor(fx);
      const tx = smooth(fx - i);
      const top = node(i, j) + (node(i + 1, j) - node(i, j)) * tx;
      const bottom = node(i, j + 1) + (node(i + 1, j + 1) - node(i, j + 1)) * tx;
      const mottle = (top + (bottom - top) * ty) * 2 * GUI_STONE_MOTTLE;
      const grain = (hash01(seed + 1, x, y) - 0.5) * 2 * GUI_STONE_NOISE;
      const streak = (x + 2 * y) % GUI_STONE_STREAK_EVERY === 0 ? GUI_STONE_STREAK : 0;
      const f = 1 + mottle + grain + streak;
      const k = (y * w + x) * 4;
      out[k] = r0 * f;
      out[k + 1] = g0 * f;
      out[k + 2] = b0 * f;
      out[k + 3] = 255;
    }
  }
  return out;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}
