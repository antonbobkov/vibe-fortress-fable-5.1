/**
 * The graphical interface's interaction and dialogs (24 § Graphical interface): what the pointer is
 * over is lit and a button it presses sunk (T-983); the alert's red edge a see-through wash over the
 * map (T-1015); a key for the raid banner's Go there (T-1016); a drag on the minimap (T-1018); the
 * game menu and dialogs over the dimmed fortress (T-1020); key caps for long key names (T-1021);
 * a text field as a sunken trough (T-1022). Glyph mode draws what it drew.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { InputSource, type EventTargetLike } from '@platform/input';
import type { EntityId } from '@core/types';
import { GlyphAtlas } from '@render/atlas';
import { CellBuffer, isBlankGlyph } from '@render/cellbuffer';
import { Palette, type Rgb } from '@render/palette';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { pictureGeometry, type MinimapLayout } from '@ui/graphical/minimap';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { underStockBar } from '@ui/stock-bar';
import { GUI_ALERT_EDGE_CELLS, GUI_DIM_ALPHA, guiThemeOf, guiUnit } from '@ui/graphical/theme';
import { hoveredMark } from '@ui/graphical/widgets';
import { Surface } from '@ui/surface';
import type { UiMark, UiPointer } from '@ui/ui-marks';
import { button, isKeyText, label, list, textField, writtenKeycap } from '@ui/widgets';
import { glyphs, press, registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const gui = guiThemeOf(palette);
const unit = guiUnit(CELL);
const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });

afterEach(() => {
  vi.restoreAllMocks();
});

/** A surface of `cols × rows` cells, black, in graphics mode. */
function surface(cols: number, rows: number): Surface {
  const cells = new CellBuffer(cols, rows);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = 'graphics';
  return s;
}

/** The surface drawn by the graphical painter, with a pointer or none. */
function paint(s: Surface, pointer: UiPointer | null = null, marks: readonly UiMark[] = s.marks): RasterCanvas {
  const canvas = new RasterCanvas(s.cols * CELL, s.rows * CELL, masks);
  new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, marks, atlas, pointer);
  return canvas;
}

/** The px of a cell that are exactly a colour, as `dx,dy` within the cell. */
function pixelsOf(canvas: RasterCanvas, col: number, row: number, c: Rgb): string[] {
  const out: string[] = [];
  for (let y = 0; y < CELL; y += 1) for (let x = 0; x < CELL; x += 1) if (canvas.pixel(col * CELL + x, row * CELL + y) === c) out.push(`${x},${y}`);
  return out;
}

const LEFT = { button: 0, shift: false, ctrl: false, alt: false, meta: false };

async function gameIn(mode: 'glyphs' | 'graphics', seed: string): Promise<{ game: Game; canvas: RasterCanvas }> {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  await game.start({ embark: 'default' });
  game.host.step(20);
  game.render();
  return { game, canvas };
}

/** A goblin raid arrives from the east, its members on the map; the tick that tells it is played. */
function raid(game: Game, size = 4): EntityId {
  const world = game.host.world;
  const rng = world.rngFor('18');
  const { partyId, pendingSpawns } = arriveParty(world as never, registry, rng, 'raid', 'gloam', size, 'e', world.readers.calendar.tick, 0, 1, false);
  for (const p of pendingSpawns) spawnHostileMember(world as never, registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
  game.host.step(1);
  game.render();
  return partyId;
}

describe('T-983 what the pointer is over is lit, a button it presses sunk', () => {
  // `[b] Build` at (1, 0): its fourth cell is the blank after the key cap; the plate's top half there.
  const plateAt = (col: number): [number, number] => [(col + 3) * CELL + 8, unit + 2 * unit];

  it('a button under the pointer is lit, under a pressed pointer sunk, and the same button elsewhere is neither', () => {
    const s = surface(30, 1);
    button(s, 1, 0, 'b', 'Build', () => undefined);
    button(s, 15, 0, 'c', 'Cancel', () => undefined);
    const still = paint(s);
    expect(still.pixel(...plateAt(1))).toBe(gui.plateTop);
    const lit = paint(s, { col: 5, row: 0, down: false });
    expect(lit.pixel(...plateAt(1))).toBe(gui.litTop);
    expect(lit.pixel(...plateAt(15))).toBe(gui.plateTop);
    const sunk = paint(s, { col: 5, row: 0, down: true });
    expect(sunk.pixel(...plateAt(1))).toBe(gui.sunkTop);
    expect(sunk.pixel(...plateAt(15))).toBe(gui.plateTop);
    // Its words a unit lower: the `B` of Build, cell 5.
    const up = pixelsOf(lit, 5, 0, theme.text);
    const down = pixelsOf(sunk, 5, 0, theme.text);
    expect(up.length).toBeGreaterThan(0);
    expect(down).toEqual(up.map((p) => p.split(',').map(Number)).filter(([, y]) => (y as number) + unit < CELL).map(([x, y]) => `${x},${(y as number) + unit}`));
    // The other button's words do not move.
    expect(pixelsOf(sunk, 19, 0, theme.text)).toEqual(pixelsOf(still, 19, 0, theme.text));
  });

  it('a disabled button is never lit; off every button nothing is', () => {
    const s = surface(30, 1);
    button(s, 1, 0, 'b', 'Build', () => undefined, { enabled: false });
    expect(hoveredMark(s.marks, 4, 0)).toBeNull();
    expect(paint(s, { col: 4, row: 0, down: true }).data).toEqual(paint(s).data);
    const t = surface(30, 1);
    button(t, 1, 0, 'b', 'Build', () => undefined);
    expect(paint(t, { col: 25, row: 0, down: true }).data).toEqual(paint(t).data);
  });

  it('a hovered row is lit with the lantern; the button on a row is what is lit', () => {
    const s = surface(20, 3);
    list(s, { col: 0, row: 0, cols: 20, rows: 3 }, ['Ketil', 'Brynja', 'Orm'], { selected: 0, scroll: 0 });
    const still = paint(s);
    const lit = paint(s, { col: 10, row: 2, down: false });
    // A blank cell of the third row, past its words.
    const x = 15 * CELL + 5;
    const y = 2 * CELL + 5;
    const red = (c: number): number => (c >> 16) & 255;
    const blue = (c: number): number => c & 255;
    expect(red(lit.pixel(x, y)) - blue(lit.pixel(x, y))).toBeGreaterThan(red(still.pixel(x, y)) - blue(still.pixel(x, y)) + 10);
    // The other rows are as they were.
    expect(lit.pixel(x, CELL + 5)).toBe(still.pixel(x, CELL + 5));
    const row = s.marks.find((m) => m.kind === 'row' && m.rect.row === 2);
    expect(hoveredMark(s.marks, 10, 2)).toBe(row);
    button(s, 12, 2, 'x', 'go', () => undefined);
    expect(hoveredMark(s.marks, 13, 2)?.kind).toBe('button');
  });

  it('the game hands the painter the pointer: a row of the main menu lights under it and not once it leaves', async () => {
    const canvas = new RasterCanvas(1, 1, masks);
    const game = new Game({ canvas, seed: 't983-menu', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
    game.startDisplay('graphics');
    await game.showMainMenu();
    game.render();
    const rows = (game.uiSurface?.marks ?? []).filter((m): m is Extract<UiMark, { kind: 'row' }> => m.kind === 'row' && !m.selected);
    const r = rows[0];
    if (r === undefined) throw new Error('no menu row');
    const x = (r.rect.col + r.rect.cols - 1) * CELL + 5;
    const y = r.rect.row * CELL + 5;
    const before = canvas.pixel(x, y);
    game.pointerMove({ ...LEFT, x, y });
    expect(canvas.pixel(x, y)).not.toBe(before);
    game.pointerLeave();
    expect(canvas.pixel(x, y)).toBe(before);
  });
});

describe('T-1015 the alert edge is a see-through red over the map', () => {
  it('washes the map\'s pixels red, strongest at the edge and gone a few cells in; the cells stay holes', () => {
    const canvas = new RasterCanvas(20 * CELL, 12 * CELL, masks);
    canvas.ctx.fillStyle = '#406080';
    canvas.ctx.fillRect(0, 0, 20 * CELL, 12 * CELL);
    const painter = new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory);
    const rect = { col: 2, row: 1, cols: 16, rows: 10 };
    painter.underlay([{ kind: 'vignette', rect, tone: 'danger', depth: GUI_ALERT_EDGE_CELLS }], CELL);
    const red = (c: number): number => (c >> 16) & 255;
    const midY = 6 * CELL;
    const edge = canvas.pixel(rect.col * CELL, midY);
    const inOne = canvas.pixel(rect.col * CELL + CELL, midY);
    const deep = canvas.pixel(rect.col * CELL + GUI_ALERT_EDGE_CELLS * CELL + 2, midY);
    expect(red(edge)).toBeGreaterThan(red(inOne));
    expect(red(inOne)).toBeGreaterThan(0x40);
    // Seen through: the map's blue is still there at the edge.
    expect(edge & 255).toBeGreaterThan(0x20);
    expect(deep).toBe(0x406080);
    // Outside the rect nothing is washed.
    expect(canvas.pixel(rect.col * CELL - 1, midY)).toBe(0x406080);
    // The mark draws nothing over the cells: the painter leaves it to the underlay.
    const s = surface(4, 2);
    s.mark({ kind: 'vignette', rect: { col: 0, row: 0, cols: 4, rows: 2 }, tone: 'danger', depth: 1 });
    expect(paint(s).data).toEqual(paint(s, null, []).data);
  });

  it('in the game: a raid marks the map view for the wash and writes no ring of cells; glyph mode has none', async () => {
    const { game } = await gameIn('graphics', 't1015-edge');
    raid(game);
    const map = game.compositor.layout.map;
    // T-1193: the wash lies on the map view under the stock bar.
    expect(game.uiSurface?.marks.find((m) => m.kind === 'vignette')).toEqual({ kind: 'vignette', rect: underStockBar(map), tone: 'danger', depth: GUI_ALERT_EDGE_CELLS });
    const top = game.textRows()[map.row + 1] ?? '';
    expect(top).not.toContain('░');
    const glyph = await gameIn('glyphs', 't1015-edge');
    raid(glyph.game);
    expect(glyph.game.uiSurface?.marks.some((m) => m.kind === 'vignette')).toBe(false);
  });
});

describe('T-1016 a key for the raid banner\'s Go there', () => {
  const goDanger = (game: Game): number => game.keymap.bindings.findIndex((b) => b.context === 'map' && b.id === 'go_danger');

  it('is a Map row on End, rebindable, and its keys clash with nothing that acts beside it', async () => {
    const { game } = await gameIn('glyphs', 't1016-keymap');
    const index = goDanger(game);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(game.keymap.bindings[index]?.spec).toEqual({ key: 'End', ctrl: false, shift: false });
    expect(game.keymap.conflicts('map')).toEqual([]);
    // `Home` is the Map's own key, `Space` a global one, `d` a panel letter: each is refused.
    for (const key of ['Home', 'Space', 'd']) expect(game.keymap.rebind(index, { key, ctrl: false, shift: false })).not.toBeNull();
    expect(game.keymap.rebind(index, { key: 'F8', ctrl: false, shift: false })).toBeNull();
    expect(game.keymap.resolve('map', press('F8'))?.id).toBe('go_danger');
  });

  it('in glyph mode goes to the newest danger line\'s place and marks it, as its log entry does', async () => {
    const { game } = await gameIn('glyphs', 't1016-glyphs');
    game.handleKey(press('End'));
    expect(game.textRows().join('\n')).toContain('No danger line has a place to go to.');
    raid(game);
    game.handleKey(press('Esc'));
    const line = [...game.fortress.log.lines].reverse().find((l) => l.severity === 'danger' && l.focus !== undefined);
    if (line?.focus === undefined) throw new Error('no danger line');
    game.handleKey(press('End'));
    const after = { cam: [game.ui.camX, game.ui.camY, game.ui.z], mark: game.ui.mark };
    game.handleKey(press('Home'));
    game.fortress.focusLine(line.focus);
    expect({ cam: [game.ui.camX, game.ui.camY, game.ui.z], mark: game.ui.mark }).toEqual(after);
    expect(after.mark).toEqual(game.host.readers.map.unpack(line.focus));
  });

  it('in graphics mode goes where the banner\'s button goes, and the button shows the key as bound', async () => {
    const { game } = await gameIn('graphics', 't1016-graphics');
    raid(game);
    const text = (): string => game.textRows().join('\n');
    expect(text()).toContain('[End] Go there');
    game.handleKey(press('End'));
    const byKey = { centre: game.mapView.centre(), mark: game.ui.mark };
    // The key leaves the banner up; its button goes to the same place.
    expect(text()).toContain('Go there');
    game.handleKey(press('Home'));
    const s = game.uiSurface;
    if (s === null) throw new Error('no frame');
    const row = s.lines().findIndex((l) => l.includes('Go there'));
    const col = (s.lines()[row] ?? '').indexOf('Go there');
    const cell = game.atlas.cellPx;
    game.pointerDown({ ...LEFT, x: col * cell + 2, y: row * cell + 2 });
    game.pointerUp({ ...LEFT, x: col * cell + 2, y: row * cell + 2 });
    expect({ centre: game.mapView.centre(), mark: game.ui.mark }).toEqual(byKey);
    // Rebound, the caption names the new key.
    raid(game);
    game.keymap.rebind(goDanger(game), { key: 'F8', ctrl: false, shift: false });
    game.render();
    expect(text()).toContain('[F8] Go there');
  });
});

describe('T-1018 a drag on the minimap moves the view with it', () => {
  function shown(game: Game): MinimapLayout {
    const l = game.fortress.minimap.layout();
    if (l === null) throw new Error('no minimap');
    return l;
  }

  it('a press on the picture then two moves centre the view on the tile under each; a move after the release does nothing', async () => {
    const { game } = await gameIn('graphics', 't1018-drag');
    const map = game.host.readers.map;
    const z = game.ui.z;
    const cell = game.atlas.cellPx;
    const g = pictureGeometry(shown(game).picture, cell, map.w, map.h);
    const at = (x: number, y: number): { x: number; y: number } => ({ x: g.x + x * g.k + 1, y: g.y + y * g.k + 1 });
    game.pointerDown({ ...LEFT, ...at(20, 30) });
    expect(game.mapView.centre()).toEqual({ x: 20, y: 30, z });
    game.pointerMove({ ...LEFT, ...at(40, 50) });
    expect(game.mapView.centre()).toEqual({ x: 40, y: 50, z });
    game.pointerMove({ ...LEFT, ...at(70, 60) });
    expect(game.mapView.centre()).toEqual({ x: 70, y: 60, z });
    // Past the picture's edge the pointer is cut to it.
    game.pointerMove({ ...LEFT, x: g.x + g.w + 3 * cell, y: at(0, 25).y });
    expect(game.mapView.centre()).toEqual({ x: map.w - 1, y: 25, z });
    game.pointerUp({ ...LEFT, ...at(70, 60) });
    const after = game.mapView.centre();
    game.pointerMove({ ...LEFT, ...at(10, 10) });
    expect(game.mapView.centre()).toEqual(after);
    // A press off the picture (on the gauge's ▲) starts no drag.
    const up = shown(game).up;
    game.pointerDown({ ...LEFT, x: (up.col + 1) * cell + 2, y: up.row * cell + 2 });
    const stepped = game.mapView.centre();
    game.pointerMove({ ...LEFT, ...at(30, 30) });
    expect(game.mapView.centre()).toEqual(stepped);
    game.pointerUp({ ...LEFT, ...at(30, 30) });
  });
});

describe('T-1034 a minimap drag released off the canvas ends', () => {
  /** A DOM target whose listeners a test fires by hand. */
  function target(): EventTargetLike & { fire(type: string, event: unknown): void } {
    const listeners: { type: string; fn: (event: never) => void }[] = [];
    return {
      addEventListener: (type, fn) => void listeners.push({ type, fn }),
      removeEventListener: (type, fn) => {
        const at = listeners.findIndex((l) => l.type === type && l.fn === fn);
        if (at >= 0) listeners.splice(at, 1);
      },
      fire: (type, event) => {
        for (const l of listeners.filter((x) => x.type === type)) l.fn(event as never);
      },
    };
  }

  it('a press on the minimap, a move, a release over the window: a later move does not centre the view', async () => {
    const { game } = await gameIn('graphics', 't1034-release');
    const l = game.fortress.minimap.layout();
    if (l === null) throw new Error('no minimap');
    const map = game.host.readers.map;
    const z = game.ui.z;
    const g = pictureGeometry(l.picture, game.atlas.cellPx, map.w, map.h);
    const win = target();
    const canvas = target();
    const input = new InputSource(win, canvas, {
      onPointerDown: (p) => game.pointerDown(p),
      onPointerMove: (p) => game.pointerMove(p),
      onPointerUp: (p) => game.pointerUp(p),
    });
    input.attach();
    const mouse = (x: number, y: number): object => ({ clientX: g.x + x * g.k + 1, clientY: g.y + y * g.k + 1, button: 0, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false });
    canvas.fire('mousedown', mouse(20, 30));
    canvas.fire('mousemove', mouse(40, 50));
    expect(game.mapView.centre()).toEqual({ x: 40, y: 50, z });
    // Released over the window, off the canvas: the canvas hears nothing.
    win.fire('mouseup', { clientX: -40, clientY: -40, button: 0, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false });
    canvas.fire('mousemove', mouse(10, 10));
    expect(game.mapView.centre()).toEqual({ x: 40, y: 50, z });
    input.dispose();
  });
});

describe('T-1020 the game menu and dialogs over the dimmed fortress', () => {
  it('in graphics mode a confirmation leaves the map dimmed round its panel, not black; its cells are glyph mode\'s', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
    const { game, canvas } = await gameIn('graphics', 't1020-confirm');
    const map = game.compositor.layout.map;
    const x = (map.col + 3) * CELL + 7;
    const y = (map.row + 3) * CELL + 7;
    const fortress = canvas.pixel(x, y);
    expect(fortress).not.toBe(0);
    game.confirm('c_quickload', {}, () => undefined);
    const dimmed = canvas.pixel(x, y);
    const a = Math.round(GUI_DIM_ALPHA * 255);
    const expected = [16, 8, 0].map((sh) => Math.round((((fortress >> sh) & 255) * (255 - a)) / 255));
    expect([16, 8, 0].map((sh) => (dimmed >> sh) & 255)).toEqual(expected);
    // The panel's own stone is drawn over it.
    const panel = game.uiSurface?.marks.find((m) => m.kind === 'panel');
    if (panel === undefined) throw new Error('no panel');
    const inside = canvas.pixel((panel.rect.col + 2) * CELL + 3, (panel.rect.row + 1) * CELL + 12);
    expect(inside).not.toBe(dimmed);
    // The same dialog in glyph mode writes the same cells.
    const glyph = await gameIn('glyphs', 't1020-confirm');
    glyph.game.confirm('c_quickload', {}, () => undefined);
    const g = glyph.game.uiSurface?.cells;
    const c = game.uiSurface?.cells;
    if (g === undefined || c === undefined) throw new Error('no frame');
    expect(Array.from(c.glyph)).toEqual(Array.from(g.glyph));
    expect(Array.from(c.fg)).toEqual(Array.from(g.fg));
    expect(Array.from(c.bg)).toEqual(Array.from(g.bg));
  });

  it('the game menu floats over the fortress too; Settings from it is a whole screen of its own', async () => {
    const { game, canvas } = await gameIn('graphics', 't1020-menu');
    const map = game.compositor.layout.map;
    const x = (map.col + 3) * CELL + 7;
    const y = (map.row + 3) * CELL + 7;
    game.handleKey(press('Esc'));
    expect(game.textRows().join('\n')).toMatch(/Resume/);
    const menu = canvas.pixel(x, y);
    // Under the menu the fortress shows, dimmed: not the dark stone of an empty cell.
    const blank = game.uiSurface?.cells;
    if (blank === undefined) throw new Error('no frame');
    expect(isBlankGlyph(blank.glyph[(map.row + 3) * blank.cols + map.col + 3] as number)).toBe(true);
    expect(menu).not.toBe(gui.stoneDark);
    game.openSettings();
    expect(canvas.pixel(x, y)).not.toBe(menu);
  });
});

describe('T-1021 key caps for long key names', () => {
  it('`[Shift+F1] end` colours Shift+F1 as a key and records a key cap over [Shift+F1]', () => {
    const s = surface(30, 1);
    label(s, 0, 0, '[Shift+F1] end');
    for (let col = 1; col <= 8; col += 1) expect(s.cells.get(col, 0).fg).toBe(theme.key);
    expect(s.cells.get(11, 0).fg).toBe(theme.text);
    expect(s.marks).toEqual([{ kind: 'keycap', rect: { col: 0, row: 0, cols: 10, rows: 1 } }]);
    const t = surface(30, 1);
    writtenKeycap(t, 0, 0, 'Shift+F1');
    expect(t.marks).toEqual([{ kind: 'keycap', rect: { col: 0, row: 0, cols: 10, rows: 1 } }]);
  });

  it('takes every key name the keymap can write, and not a long word in brackets', () => {
    for (const k of ['d', 'S-m', 'Ctrl+→', 'Shift+F1', 'Shift+Tab', 'Backspace', 'PageDown', 'Ctrl+Shift+Backspace']) expect(isKeyText(k)).toBe(true);
    for (const k of ['Graphics', 'wood,bone', 'Shift+Graphics']) expect(isKeyText(k)).toBe(false);
    const s = surface(30, 1);
    label(s, 0, 0, '[Graphics] on');
    expect(s.marks).toEqual([]);
  });
});

describe('T-1022 a text field as a sunken field', () => {
  it('the field mark covers the field\'s cells and its click', () => {
    const s = surface(30, 1);
    const n = textField(s, 2, 0, 10, { value: 'abc', focused: false, maxLength: 20 }, () => undefined);
    const rect = { col: 2, row: 0, cols: n, rows: 1 };
    expect(n).toBe(14);
    expect(s.marks).toEqual([{ kind: 'field', rect, focused: false, fill: 7 }]);
    expect(s.hitAt(2, 0)).not.toBeNull();
    expect(s.hitAt(15, 0)).not.toBeNull();
    const focused = surface(30, 1);
    textField(focused, 2, 0, 10, { value: 'abc', focused: true, maxLength: 20 });
    expect(focused.marks[0]).toMatchObject({ kind: 'field', focused: true, fill: 7 });
  });

  it('the painter hides the brackets and the fill, draws the value, and shows the caret', () => {
    const s = surface(30, 1);
    textField(s, 2, 0, 10, { value: 'abc', focused: true, maxLength: 20 });
    const field = paint(s);
    const plain = paint(s, null, []);
    // `[` at 2, `]` at 15, the fill's `_` from 8 (the caret's cell, 7, is inverted).
    expect(pixelsOf(plain, 2, 0, theme.border).length).toBeGreaterThan(0);
    expect(pixelsOf(field, 2, 0, theme.border)).toEqual([]);
    expect(pixelsOf(field, 15, 0, theme.border)).toEqual([]);
    expect(pixelsOf(plain, 10, 0, theme.dim).length).toBeGreaterThan(0);
    expect(pixelsOf(field, 10, 0, theme.dim)).toEqual([]);
    // The value is drawn in its colour; the caret is a brass block, the trough round it.
    expect(pixelsOf(field, 4, 0, theme.value)).toEqual(pixelsOf(plain, 4, 0, theme.value));
    expect(pixelsOf(field, 4, 0, theme.value).length).toBeGreaterThan(0);
    expect(field.pixel(7 * CELL + 8, 8)).toBe(gui.brass);
    expect(field.pixel(10 * CELL + 8, 8)).toBe(gui.trough);
  });
});
