/**
 * T-1217 (play-test 12): a hover box of an open panel's cell stands
 * beside the panel, against its left edge over the map, from the hovered row down, never over a
 * control of the panel; the close button's box, on the title row, stands below-left of it (24 §
 * Rules, Hover). A box of any other cell keeps the rows above or below it.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import type { BuildingsReader } from '@systems/buildings';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { drawTooltip, label } from '@ui/widgets';
import { registry, surface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

type Rect = UiMark['rect'];
const overlaps = (a: Rect, b: Rect): boolean => a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;

/** The hover box: a `tooltip` mark in graphics mode, a `cover` in glyph mode. */
function boxesOf(s: Surface): Rect[] {
  return s.marks.filter((m) => m.kind === (s.mode === 'graphics' ? 'tooltip' : 'cover')).map((m) => m.rect);
}

/** The text of a rectangle's cells, row by row. */
function textOf(s: Surface, r: Rect): string[] {
  const out: string[] = [];
  for (let row = r.row; row < r.row + r.rows; row += 1) out.push(Array.from(s.lines()[row] ?? '').slice(r.col, r.col + r.cols).join(''));
  return out;
}

async function halls(): Promise<Game> {
  const canvas = new RasterCanvas(1, 1, masks);
  const g = new Game({ canvas, seed: 't-new-hover', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080 });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false });
  g.startDisplay('graphics');
  g.render();
  return g;
}

const last = (g: Game): Surface => (g.fortress as unknown as { last: Surface }).last;

/** The first cell of the open panel whose tooltip (one shown in a box) passes `test`. */
function tipCell(g: Game, test: (text: string) => boolean): { col: number; row: number } {
  const s = last(g);
  const side = g.compositor.layout.sidebar;
  if (side === null) throw new Error('no panel');
  for (let row = side.row; row < side.row + side.rows; row += 1) {
    for (let col = side.col; col < side.col + side.cols; col += 1) {
      const t = s.tooltipAt(col, row);
      if (t !== null && t.box !== false && test(t.text)) return { col, row };
    }
  }
  throw new Error('no such tooltip in the panel');
}

/** Hovers a cell; returns the panel's text before and after and the box drawn. */
function hover(g: Game, at: { col: number; row: number }): { before: string[]; after: string[]; box: Rect; side: Rect } {
  const side = g.compositor.layout.sidebar;
  if (side === null) throw new Error('no panel');
  g.render();
  const before = textOf(last(g), side);
  const cell = g.atlas.cellPx;
  const css = g.cssPx((at.col + 0.5) * cell, (at.row + 0.5) * cell);
  g.pointerMove({ x: css.x, y: css.y, button: 0, shift: false, ctrl: false, alt: false, meta: false });
  g.render();
  const boxes = boxesOf(last(g));
  expect(boxes).toHaveLength(1);
  return { before, after: textOf(last(g), side), box: boxes[0] as Rect, side };
}

describe('T-1217 a panel\'s hover box stands beside the panel', () => {
  const caption = 'Buckler · 1 log of oak';
  const panel = { col: 40, row: 0, cols: 20, rows: 20 };

  it('a cut label in the panel: the box is left of the panel on the hovered row, and the row above keeps its words', () => {
    for (const mode of ['glyphs', 'graphics'] as const) {
      const s = surface(60, 22);
      s.mode = mode;
      label(s, 41, 5, 'Wooden bolts', { width: 18, keys: false });
      label(s, 41, 6, caption, { width: 12, keys: false });
      drawTooltip(s, { col: 44, row: 6 }, 20, 20, { rect: panel, top: 1 });
      const box = boxesOf(s)[0] as Rect;
      expect(box, mode).toEqual({ col: panel.col - (Array.from(caption).length + 2), row: 6, cols: Array.from(caption).length + 2, rows: 1 });
      expect(overlaps(box, panel)).toBe(false);
      expect(s.lines()[5]).toContain('Wooden bolts');
      expect(textOf(s, box).join('')).toContain(caption);
    }
  });

  it('a text longer than the cells left of the panel wraps beside it, from the hovered row down', () => {
    const s = surface(60, 22);
    s.mode = 'graphics';
    const long = 'Waiting: the last 10 cloth and bandages are kept to bandage wounds, so no bed is made';
    label(s, 41, 18, long, { width: 12, keys: false });
    drawTooltip(s, { col: 44, row: 18 }, 20, 20, { rect: panel, top: 1 });
    const box = boxesOf(s)[0] as Rect;
    expect(box.col + box.cols).toBe(panel.col);
    expect(box.rows).toBeGreaterThan(1);
    // It ends above the floor: its rows go up as far as it needs.
    expect(box.row + box.rows).toBe(20);
    expect(textOf(s, box).join(' ').replace(/\s+/gu, ' ')).toContain('bandage wounds');
  });

  it('a cell outside the panel keeps the row above it', () => {
    const s = surface(60, 22);
    label(s, 4, 6, caption, { width: 12, keys: false });
    drawTooltip(s, { col: 6, row: 6 }, 20, 20, { rect: panel, top: 1 });
    expect(boxesOf(s)[0]).toEqual({ col: 4, row: 5, cols: Array.from(caption).length + 2, rows: 1 });
  });

  it('graphics, 1920 × 1080: the Animals panel\'s close button: its box stands left of it, under the stock bar, the tabs and `2 Wild` still drawn', async () => {
    const g = await halls();
    g.handleKey({ key: 'n', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    g.render();
    expect(g.ui.panel).toBe('animals');
    const close = tipCell(g, (t) => t === 'Close the panel');
    const { before, after, box, side } = hover(g, close);
    expect(overlaps(box, side)).toBe(false);
    expect(box.col + box.cols).toBe(side.col);
    // From the hovered row down, under the stock bar: the panel lies over the map under the bar
    // (T-1222), so the box stands left of the button on its row; beside the map the title row is the
    // bar's and the box stood below-left.
    expect(close.row).toBe(side.row);
    expect(g.compositor.layout.over).toBe(true);
    expect(box.row).toBe(close.row);
    expect(after).toEqual(before);
    expect(after.join('\n')).toMatch(/Wild \(\d+\)/u);
  }, 120_000);

  it('graphics, 1920 × 1080: a workshop\'s recipe card: its box covers no card of the panel', async () => {
    const g = await halls();
    const buildings = g.host.readers.of<BuildingsReader>('14');
    const shop = g.host.readers.entities.with(C.Workshop).find((id) => buildings.get(id)?.state === 'built' && (buildings.get(id)?.typeId ?? '') === 'carpenter')
      ?? g.host.readers.entities.with(C.Workshop).find((id) => buildings.get(id)?.state === 'built');
    expect(shop).toBeDefined();
    g.fortress.openBuilding(shop as number);
    g.render();
    expect(g.ui.panel).toBe('workshop');
    const side = g.compositor.layout.sidebar as Rect;
    // A recipe card's line: a tooltip in the panel below its head rows.
    const card = tipCell(g, (t) => t.includes('·'));
    expect(card.row).toBeGreaterThan(side.row + 2);
    const { before, after, box } = hover(g, card);
    expect(overlaps(box, side)).toBe(false);
    expect(box.row).toBe(card.row);
    expect(after).toEqual(before);
  }, 120_000);
});
