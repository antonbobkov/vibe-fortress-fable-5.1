/**
 * Small interface fixes from the play-tests (reports/audits/2026-12-12-playtest-7.md § 3, 4 and 7;
 * graphics play-test 6 § 3):
 * - T-1144: in graphics mode a dropdown's open list is framed and shadowed as a tooltip box is, and
 *   the frame is drawn over its rows, the highlighted one's brass too.
 * - T-1145: in a playground in graphics mode the status row names `[Shift]+drag`, and a `Shift`
 *   press that drags a selection opens no panel; `Delete` then erases what it covers.
 * - T-1146: the Playground's status row fits its columns and keeps `[≡] more`.
 * - T-1149: Settings in graphics mode names the zoom row its hint and its shown-at note are about.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Playground } from '@app/playground';
import type { PointerAction } from '@platform/input';
import { GlyphAtlas } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import type { BuildingsReader } from '@systems/buildings';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { statusPanelStrip } from '@ui/status';
import { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { dropdown } from '@ui/widgets';
import { glyphs, registry, strings, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);

function newGame(seed: string, mode: 'glyphs' | 'graphics'): Game {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed, registry, createCanvas: factory, devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

function surfaceOf(game: Game): Surface {
  return game.uiSurface as Surface;
}

describe('T-1144 a dropdown\'s open list is framed in graphics mode', () => {
  function listSurface(mode: 'glyphs' | 'graphics'): Surface {
    const cells = new CellBuffer(20, 5);
    cells.fill(0, theme.black, theme.black);
    const s = new Surface(cells, glyphs, theme, palette);
    s.mode = mode;
    const options = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Bravo' }, { id: 'c', label: 'Charlie' }];
    dropdown(s, 0, 0, 16, 'Alpha', options, { open: true, highlighted: 1 }, () => undefined, () => undefined, 18);
    return s;
  }

  it('graphics: the list is a tooltip mark; glyph mode keeps its cover', () => {
    const list = { col: 0, row: 1, cols: 18, rows: 3 };
    const g = listSurface('graphics');
    expect(g.marks.filter((m) => m.kind === 'tooltip').map((m) => m.rect)).toEqual([list]);
    expect(g.marks.some((m) => m.kind === 'cover')).toBe(false);
    const glyph = listSurface('glyphs');
    expect(glyph.marks.filter((m) => m.kind === 'cover').map((m) => m.rect)).toEqual([list]);
    expect(glyph.marks.some((m) => m.kind === 'tooltip')).toBe(false);
  });

  it('graphics: the frame runs unbroken past the highlighted row\'s brass', () => {
    const s = listSurface('graphics');
    const canvas = new RasterCanvas(s.cols * CELL, s.rows * CELL, masks);
    const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });
    new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, s.marks as UiMark[], atlas);
    // Rows 1 to 3 are the list, row 2 the highlighted one: its right edge is the frame's colours, as
    // the plain row's is, and not the brass (its left edge is under the `▶` glyph).
    const mid = (row: number): number => row * CELL + CELL / 2;
    const right = 18 * CELL - 1;
    expect(canvas.pixel(right - 8, mid(2))).not.toBe(canvas.pixel(right - 8, mid(3)));
    // A unit of outline, a unit of lantern: one px each at 16 px cells.
    for (const x of [right, right - 1]) {
      expect(canvas.pixel(x, mid(2))).toBe(canvas.pixel(x, mid(3)));
    }
  });
});

/** A playground inside the rock in graphics mode, at 1280 × 800, with a mason's workshop built at its start. */
async function playgroundWithWorkshop(): Promise<{ game: Game; start: { x: number; y: number; z: number } }> {
  const game = newGame('t1145-playground', 'graphics');
  await game.startPlayground('rock');
  const fortress = game.fortress;
  const map = game.host.readers.map;
  const start = (game.host.playground as Playground).start();
  const tiles: number[] = [];
  for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) tiles.push(map.index(start.x + dx, start.y + dy, start.z));
  game.host.submit({ type: 'Designate', tiles, kind: 'dig', priority: 4 });
  const ctx = fortress.ctx;
  fortress.build.choose('w');
  while (fortress.build.current(ctx)?.id !== 'mason') fortress.build.move(1, ctx);
  fortress.build.arm();
  fortress.place(start);
  for (let k = 0; k < 3 && (fortress.build.active || game.ui.panel !== null); k += 1) game.handleKey({ key: 'Esc', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
  game.centerOn(start.x, start.y, start.z, true);
  game.render();
  return { game, start };
}

describe('T-1145 selecting to erase in a playground in graphics mode', () => {
  it('a Shift press dragged over a workshop opens no panel; Delete then erases the building', async () => {
    const { game, start } = await playgroundWithWorkshop();
    const buildings = game.host.readers.of<BuildingsReader>('14');
    const map = game.host.readers.map;
    const at = map.index(start.x, start.y, start.z);
    expect(buildings.at(at)).not.toBe(0);
    expect(game.ui.panel).toBeNull();
    const point = (dx: number, dy: number): PointerAction => {
      const p = game.mapView.screenOf({ x: start.x + dx, y: start.y + dy, z: start.z });
      if (p === null) throw new Error('not in view');
      const css = game.cssPx(p.x, p.y);
      return { x: css.x, y: css.y, button: 0, shift: true, ctrl: false, alt: false, meta: false };
    };
    // The press is on the workshop: before, it opened its panel at once, over the drag.
    game.pointerDown(point(-2, -2));
    expect(game.ui.panel).toBeNull();
    game.pointerMove(point(0, 0));
    game.pointerMove(point(2, 2));
    expect(game.ui.panel).toBeNull();
    game.pointerUp(point(2, 2));
    game.render();
    expect(game.ui.panel).toBeNull();
    const sel = game.fortress.selection;
    expect(sel).not.toBeNull();
    expect({ w: Math.abs((sel?.a.x ?? 0) - (sel?.b.x ?? 0)) + 1, h: Math.abs((sel?.a.y ?? 0) - (sel?.b.y ?? 0)) + 1 }).toEqual({ w: 5, h: 5 });
    game.handleKey({ key: 'Delete', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    expect(buildings.at(at)).toBe(0);
  }, 120_000);

  it('a Shift click released where it was pressed is still the click: the workshop\'s panel opens', async () => {
    const { game, start } = await playgroundWithWorkshop();
    const p = game.mapView.screenOf(start);
    if (p === null) throw new Error('not in view');
    const css = game.cssPx(p.x, p.y);
    const press: PointerAction = { x: css.x, y: css.y, button: 0, shift: true, ctrl: false, alt: false, meta: false };
    game.pointerDown(press);
    expect(game.ui.panel).toBeNull();
    game.pointerUp(press);
    expect(game.ui.panel).not.toBeNull();
    expect(game.fortress.selection).toBeNull();
  }, 120_000);
});

describe('T-1145 T-1146 the Playground\'s status row', () => {
  it('graphics, 80 columns: row 2 fits, names [Shift]+drag, ends with [≡] more, and row 3 is the hover line', async () => {
    const game = newGame('t1146-80', 'graphics');
    await game.startPlayground('rock');
    game.render();
    const lines = surfaceOf(game).lines();
    expect(lines[0]?.length).toBe(80);
    const row = lines.findIndex((line) => line.includes('[Shift+F3]'));
    expect(row).toBeGreaterThan(0);
    const text = lines[row] as string;
    expect(Array.from(text.trimEnd()).length).toBeLessThanOrEqual(80);
    expect(text).toContain('[Shift]+drag [Del]');
    expect(text).toContain('[w] erase');
    expect(text.trimEnd().endsWith('[≡] more')).toBe(true);
    // Row 3 is not the spill of row 2.
    expect(lines[row + 1]?.trimStart().startsWith('more')).toBe(false);
    expect(lines[row + 1]).toContain(game.fortress.hoverLine());
  }, 120_000);

  it('graphics, wide: the whole line, its title, and the strip after it', async () => {
    const game = newGame('t1146-wide', 'graphics');
    await game.startPlayground('rock');
    const row = game.fortress.statusRow2(200);
    expect(row).toContain('Playground · [Shift+F3] +1 hour · [Shift+F4] next season · [w] erase tool · [Shift]+drag select · [Delete] erases');
    expect(row).toContain('[d] designate');
    expect(row.endsWith('[≡] more')).toBe(true);
  }, 120_000);

  it('glyph mode names no Shift+drag; at 80 columns it drops the title and keeps [≡] more', async () => {
    const game = newGame('t1146-glyphs', 'glyphs');
    await game.startPlayground('rock');
    expect(game.fortress.statusRow2(200)).toContain('Playground · [Shift+F3] +1 hour · [Shift+F4] next season · [w] erase tool · [Delete] erases');
    expect(game.fortress.statusRow2(200)).not.toContain('drag');
    const row = game.fortress.statusRow2(79);
    expect(Array.from(row).length).toBeLessThanOrEqual(79);
    expect(row.startsWith('[Shift+F3] +1 h  [Shift+F4] season  [w] erase  [Del] erases  ')).toBe(true);
    expect(row.endsWith('[≡] more')).toBe(true);
  }, 120_000);

  it('the strip is empty when even [≡] more does not fit', () => {
    expect(statusPanelStrip(strings, 5)).toBe('');
    expect(statusPanelStrip(strings, 8)).toBe('[≡] more');
  });
});

describe('T-1149 Settings names its zoom row in graphics mode', () => {
  async function settings(mode: 'glyphs' | 'graphics'): Promise<Game> {
    const game = newGame(`t1149-${mode}`, mode);
    await game.showMainMenu();
    game.changeSettings({ zoom: 2 });
    game.openSettings();
    game.render();
    return game;
  }

  it('graphics at 2 on 1280 × 800: "Interface size 2× (shown at 1.5×", no "Zoom 2"; the hint names Interface size', async () => {
    const game = await settings('graphics');
    const words = game.textRows().map((r) => r.trim()).join(' ');
    expect(words).toContain('Interface size 2x (shown at 1.5x');
    expect(words).not.toContain('Zoom 2');
    expect(words).toContain(strings.get('ui.settings.interface_size_hint_fixed', { zoom: '2×' }).replace(/×/g, 'x'));
    expect(words).not.toContain('the old look');
  });

  it('graphics: on the Graphics zoom row the hint is its own, and the panel keeps its size', async () => {
    const game = await settings('graphics');
    game.changeSettings({ zoom: 'auto' });
    game.render();
    const panel = (): UiMark | undefined => surfaceOf(game).marks.find((m) => m.kind === 'panel');
    const before = panel()?.rect;
    for (let k = 0; k < 30; k += 1) game.handleKey({ key: '↓', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    game.handleKey({ key: '↑', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    game.render();
    const words = game.textRows().map((r) => r.trim()).join(' ');
    expect(words).toMatch(/► Graphics zoom/);
    expect(words).toContain(strings.get('ui.settings.graphics_zoom_hint'));
    expect(words).not.toContain(strings.get('ui.settings.interface_size_hint'));
    expect(panel()?.rect).toEqual(before);
  });

  it('glyph mode keeps "Zoom 2" and its hint', async () => {
    const game = await settings('glyphs');
    const words = game.textRows().map((r) => r.trim()).join(' ');
    expect(words).toContain('Zoom 2x (shown at');
    expect(words).toContain(strings.get('ui.settings.zoom_hint'));
  });
});
