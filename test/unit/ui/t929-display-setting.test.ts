/**
 * T-929: the Display setting, its key and the map painter switch (23 § Graphical mode › The mode,
 * 24 § Graphical interface › Switching, `ui-keymap-and-screens.md` § Global and § Settings).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '@content/loader';
import { Game, testHook } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { DEFAULT_USER_SETTINGS, readSettings } from '@ui/settings';
import { SettingsScreen } from '@ui/screens/settings';
import { underStockBar } from '@ui/stock-bar';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

function game(store = new SettingsStore(new MemoryStorage()), canvas = new MockCanvas()): Game {
  return new Game({ canvas, seed: 't929-display', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: store });
}

/** The map rect's rows of the screen as text. */
function mapText(g: Game): string[] {
  const rect = g.compositor.layout.map;
  return g.textRows().slice(rect.row, rect.row + rect.rows).map((line) => line.slice(rect.col, rect.col + rect.cols));
}

describe('T-929 the Display setting', () => {
  it('is graphics by default, and a bad stored value falls back to it', () => {
    expect(DEFAULT_USER_SETTINGS.display).toBe('graphics');
    expect(readSettings({}).display).toBe('graphics');
    expect(readSettings({ display: 'ascii' }).display).toBe('graphics');
    expect(readSettings({ display: 7 }).display).toBe('graphics');
    expect(readSettings({ display: 'glyphs', hints: false }).display).toBe('glyphs');
    // Before its settings are loaded a game draws glyphs (D-257).
    expect(game().display).toBe('glyphs');
  });

  it('is the Settings row after Zoom, which cycles, saves and survives a reload', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const first = game(store);
    await first.showMainMenu();
    first.openSettings();
    const text = (): string => first.textRows().join('\n');
    expect(text()).toMatch(/Zoom +\[Auto\] *\n +Display +\[Glyphs\] *\n +Edge scrolling/);
    for (let k = 0; k < 5; k += 1) first.handleKey(press('ArrowDown'));
    first.handleKey(press('Enter'));
    expect(first.userSettings.display).toBe('graphics');
    expect(first.display).toBe('graphics');
    // Graphics mode draws the value as a stepper, its word between the arrows.
    expect(text()).toMatch(/Display +\[←\] Graphics +\[→\]/);
    first.handleKey(press('ArrowLeft'));
    expect(first.userSettings.display).toBe('glyphs');
    first.handleKey(press('ArrowRight'));
    await first.settled();
    expect((await store.load())?.preferences.display).toBe('graphics');
    const second = game(store);
    await second.loadSettings();
    expect(second.userSettings.display).toBe('graphics');
    expect(second.display).toBe('graphics');
    // Reset to defaults gives the default, graphics.
    second.changeSettings({ display: 'glyphs' });
    second.resetSettings();
    expect(second.display).toBe('graphics');
  });

  it('a launch can start in a mode without saving it (the test build\'s ?display=)', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const g = game(store);
    g.startDisplay('graphics');
    expect(g.display).toBe('graphics');
    await g.settled();
    expect(await store.load()).toBeNull();
    expect(testHook(g).display()).toBe('graphics');
  });
});

describe('T-929 the display key', () => {
  it('toggles on the main menu and is saved; a key capture in Settings keeps it', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const g = game(store);
    await g.showMainMenu();
    expect(g.handleKey(press('F6'))).toBe(true);
    expect(g.display).toBe('graphics');
    await g.settled();
    expect((await store.load())?.preferences.display).toBe('graphics');
    expect(g.handleKey(press('F6'))).toBe(true);
    expect(g.display).toBe('glyphs');
    const screen = new SettingsScreen({
      keymap: g.keymap, strings: g.strings, settings: () => g.userSettings,
      change: (patch) => g.changeSettings(patch), bindingsChanged: () => undefined, resetDefaults: () => undefined, back: () => undefined,
    });
    for (let k = 0; k < 10; k += 1) screen.key(press('ArrowDown'));
    screen.key(press('Enter'));
    // The first row is the fixed `Esc`; the second, pause, can be rebound.
    screen.key(press('ArrowDown'));
    screen.key(press('Enter'));
    expect(screen.capturing).toBe(true);
    expect(screen.key(press('F6'))).toBe(true);
    expect(g.display).toBe('glyphs');
  });

  it('in the fortress: the status row says so, the map becomes the hole and comes back, and nothing else moves', async () => {
    const g = game();
    await g.start({ embark: 'default' });
    // The clock stands still but for the switch, which takes ten seconds: the notice and the
    // animation frames read no wall time, so a loaded machine draws what an idle one does, and the
    // notice's seconds count from when the switch is done.
    let now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const host = g as unknown as { switchDisplay(mode: string): void };
    const realSwitch = host.switchDisplay.bind(g);
    const slow = vi.spyOn(host, 'switchDisplay').mockImplementation((mode) => { realSwitch(mode); now += 10_000; });
    try {
      g.host.step(20);
      g.handleKey(press('z'));
      g.render();
      const before = { hash: g.host.headless.hash(), camX: g.ui.camX, camY: g.ui.camY, z: g.ui.z, panel: g.ui.panel, tick: g.host.readers.calendar.tick };
      const glyphMap = mapText(g);
      expect(glyphMap.join('').trim()).not.toBe('');

      expect(g.handleKey(press('F6'))).toBe(true);
      expect(g.display).toBe('graphics');
      expect(g.textRows().join('\n')).toContain('Display: graphics.');
      const cells = g.cellBuffer();
      // The map view under the stock bar, which covers its top row (T-1193).
      const rect = underStockBar(g.compositor.layout.map);
      expect(cells).not.toBeNull();
      // Every map cell the interface does not write over is a hole, and a hole reads as a space.
      // Zones, short, lies over the map (T-1222): its cells are not the map's.
      const side = g.compositor.layout.over === true ? g.compositor.layout.sidebar : null;
      const panel = (col: number, row: number): boolean => side !== null && col >= side.col && row >= side.row && row < side.row + side.rows;
      let holes = 0;
      let open = 0;
      for (let row = rect.row; row < rect.row + rect.rows; row += 1) {
        for (let col = rect.col; col < rect.col + rect.cols; col += 1) {
          if (panel(col, row)) continue;
          open += 1;
          if (cells?.glyph[row * cells.cols + col] === GLYPH_MAP_HOLE) holes += 1;
        }
      }
      expect(holes).toBeGreaterThan(open * 0.9);
      expect(mapText(g).join('\n')).not.toEqual(glyphMap.join('\n'));
      expect({ hash: g.host.headless.hash(), camX: g.ui.camX, camY: g.ui.camY, z: g.ui.z, panel: g.ui.panel, tick: g.host.readers.calendar.tick }).toEqual(before);

      expect(g.handleKey(press('F6'))).toBe(true);
      expect(g.display).toBe('glyphs');
      expect(g.textRows().join('\n')).toContain('Display: glyphs.');
      expect(mapText(g)).toEqual(glyphMap);
      expect(g.host.headless.hash()).toBe(before.hash);
      expect(slow).toHaveBeenCalledTimes(2);
    } finally {
      slow.mockRestore();
      clock.mockRestore();
    }
  });

  it('in graphics mode the painter paints the map rect before the cells, and no cell is drawn over a hole', async () => {
    const canvas = new MockCanvas();
    const g = game(undefined, canvas);
    await g.start({ embark: 'default' });
    g.handleKey(press('F6'));
    canvas.ctx.calls.length = 0;
    // The painter's calls are the first of the frame: count them.
    const painter = (g as unknown as { mapPainter: { paint(frame: unknown): void } }).mapPainter;
    const paint = painter.paint.bind(painter);
    let painted = -1;
    painter.paint = (frame) => {
      paint(frame);
      painted = canvas.ctx.calls.length;
    };
    // The minimap's pixels go into the holes its boxes left, after the map painter (T-963): they are the map's too.
    const minimap = g.fortress.minimap;
    const paintMinimap = minimap.paint.bind(minimap);
    minimap.paint = (ctx, o) => {
      paintMinimap(ctx, o);
      painted = canvas.ctx.calls.length;
    };
    g.render();
    const rect = g.compositor.layout.map;
    const px = g.atlas.cellPx;
    const calls = canvas.ctx.calls;
    // The map rect's first paint covers it: a fill of it, or the composed frame's opaque blit over it (T-1115).
    const first = calls[0];
    if (first?.op === 'drawImage') {
      const [dx, dy, dw, dh] = first.args.slice(5, 9) as number[];
      expect(dx).toBeLessThanOrEqual(rect.col * px);
      expect(dy).toBeLessThanOrEqual(rect.row * px);
      expect((dx as number) + (dw as number)).toBeGreaterThanOrEqual((rect.col + rect.cols) * px);
      expect((dy as number) + (dh as number)).toBeGreaterThanOrEqual((rect.row + rect.rows) * px);
    } else {
      expect(first?.op).toBe('fillRect');
      expect(first?.args).toEqual([rect.col * px, rect.row * px, rect.cols * px, rect.rows * px]);
    }
    expect(painted).toBeGreaterThan(1);
    expect(calls.some((c) => c.op === 'clearRect')).toBe(false);
    const cells = g.cellBuffer();
    if (cells === null) throw new Error('no frame');
    const hole = (x: number, y: number): boolean => cells.glyph[Math.floor(y / px) * cells.cols + Math.floor(x / px)] === GLYPH_MAP_HOLE;
    for (const call of calls.slice(painted)) {
      const [x, y] = call.op === 'drawImage' ? [call.args[5] as number, call.args[6] as number] : [call.args[0] as number, call.args[1] as number];
      expect(hole(x, y), `${call.op} at ${x},${y}`).toBe(false);
    }
  });
});
