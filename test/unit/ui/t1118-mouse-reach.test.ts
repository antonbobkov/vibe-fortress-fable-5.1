/**
 * T-1118: with the mouse alone every panel and the camera's turn and zoom are in reach. At 80
 * columns the hotkey strip dropped Jobs, Stocks and Look, and Animals, Civilizations, Population,
 * the log, the overlays, Mood, Threats and the calendar were never on it; the strip now ends with
 * `[≡] more`, the list of every panel, and Help's panel key rows are buttons. In graphics mode the
 * camera bar over the minimap turns and zooms the view as `Ctrl+←/→/↑/↓` do.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { renderSettled, screenOfSave } from '@app/screenshot';
import type { Game } from '@app/game';
import { loadContent } from '@content/loader';
import { computeLayout } from '@render/cellbuffer';
import type { IsoMapView } from '@render/iso/map-view-iso';
import { statusPanelStrip, type Speed } from '@ui/status';
import { FortressScreen, PANEL_LIST, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.spawnDwarf({ at: w.index(10, 10, z), name: 'Urist Stone' });
  const layout = computeLayout(80, 50, true);
  const state = { speed: 1 as Speed };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c),
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; },
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {}, gameMenu: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const draw = (): string[] => { const s = surface(80, 50); screen.draw(s); return s.lines(); };
  /** A left click on the first cell of `text` on the row that has it (the last such row when `last`). */
  const click = (text: string, last = false): void => {
    const lines = draw();
    const rows = lines.map((l, k) => (l.includes(text) ? k : -1)).filter((k) => k >= 0);
    const row = last ? rows[rows.length - 1] : rows[0];
    if (row === undefined) throw new Error(`not on screen: ${text}`);
    screen.pointerDown({ col: (lines[row] as string).indexOf(text), row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
  };
  const stripRow = (): string => draw()[layout.status.row + 1] as string;
  return { screen, draw, click, stripRow, layout };
}

describe('T-1118 every panel by the mouse alone', () => {
  it('at 80 columns the strip ends with [≡] more, whole entries before it', () => {
    const f = setup('t1118-strip');
    const row = f.stripRow().trim();
    const entries = row.split(/ +(?=\[)/);
    expect(entries[entries.length - 1]).toBe('[≡] more');
    expect(entries.slice(0, -1)).toEqual(['[d] designate', '[b] build', '[z] zones', '[o] orders', '[m] military', '[l] labors', '[u] units', '[j] jobs', '[s] stocks', '[k] look'].slice(0, entries.length - 1));
  });

  it('the entries stand two cells apart, or one where that shows an entry more', () => {
    expect(statusPanelStrip(strings, 126)).toBe('[d] designate  [b] build  [z] zones  [o] orders  [m] military  [l] labors  [u] units  [j] jobs  [s] stocks  [k] look  [≡] more');
    expect(statusPanelStrip(strings, 125)).toBe('[d] designate [b] build [z] zones [o] orders [m] military [l] labors [u] units [j] jobs [s] stocks [k] look [≡] more');
    expect(statusPanelStrip(strings, 80)).toBe('[d] designate [b] build [z] zones [o] orders [m] military [l] labors [≡] more');
  });

  it('a click on the strip last entry, then on a row of its list, opens each panel the strip leaves out', () => {
    const f = setup('t1118-more');
    const strip = f.stripRow();
    // The strip's entries by panel; a panel whose entry the row does not show is dropped.
    const entries: Record<string, string> = { designate: '[d] designate', build: '[b] build', zones: '[z] zones', orders: '[o] orders', military: '[m] military', labors: '[l] labors', units: '[u] units', jobs: '[j] jobs', stocks: '[s] stocks', look: '[k] look' };
    const dropped = PANEL_LIST.filter((id) => entries[id] === undefined || !strip.includes(entries[id] as string));
    // Jobs, Stocks and Look are dropped at 80 columns; the rest were never on the strip.
    for (const id of ['jobs', 'stocks', 'look', 'animals', 'civilizations', 'population', 'log', 'overlays', 'mood', 'threats', 'calendar', 'help']) expect(dropped).toContain(id);
    const titles = new Map(f.screen.panels().map((p) => [p.id, p.title]));
    for (const id of dropped) {
      f.screen.openPanel(null);
      f.click('[≡] more', true);
      expect(f.screen.ui.panel, 'the list').toBe('panels');
      f.click(` ${titles.get(id) as string}`);
      expect(f.screen.ui.panel, id).toBe(id);
    }
  });

  it("a click on a panel key's row of Help's Keys tab opens the panel", () => {
    const f = setup('t1118-help');
    f.screen.openPanel('help');
    f.screen.help.setTab(0);
    // The mouse's rows come first, a page of them.
    let lines = f.draw();
    const at = (): number => lines.findIndex((l) => /\bs\s+stocks/i.test(l) || l.includes('Stocks'));
    for (let page = 0; page < 5 && at() < 0; page += 1) { f.screen.help.page(1); lines = f.draw(); }
    const row = at();
    expect(row).toBeGreaterThan(0);
    const text = lines[row] as string;
    f.screen.pointerDown({ col: text.indexOf('s'), row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    expect(f.screen.ui.panel).toBe('stocks');
  });
});

describe('T-1118 graphics: the camera bar turns and zooms the view', () => {
  const registry = loadContent();
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

  function press(game: Game, col: number, row: number): void {
    const cell = game.atlas.cellPx;
    const at = { x: (col + 0.5) * cell, y: (row + 0.5) * cell, button: 0, shift: false, ctrl: false, alt: false, meta: false };
    game.pointerDown(at);
    game.pointerUp(at);
    renderSettled(game);
  }

  function key(game: Game, k: string): void {
    // The pointer off the map, so the zoom keys keep the view's centre as the buttons do.
    game.pointerMove({ x: 4, y: (game.viewRows - 1) * game.atlas.cellPx, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    game.handleKey({ key: k, repeat: false, shift: false, ctrl: true, alt: false, meta: false });
    renderSettled(game);
  }

  it('a click on each button does what its key does', async () => {
    const { game } = await screenOfSave(blob, { registry, font, display: 'graphics' });
    renderSettled(game);
    const view = game.mapView as IsoMapView;
    const bar = game.fortress.minimap.layout()?.camera ?? null;
    if (bar === null) throw new Error('no camera bar at 1280 × 800');
    const state = (): unknown => {
      const cam = view.camera();
      return { turn: cam?.turn, zoom: cam?.zoom, centre: view.centre() };
    };
    const turn0 = view.camera()?.turn;
    for (const [button, k] of [[bar.turnRight, '→'], [bar.turnLeft, '←'], [bar.zoomIn, '↑'], [bar.zoomOut, '↓']] as const) {
      const before = state();
      press(game, button.col + 1, button.row);
      const byMouse = state();
      expect(byMouse, `${k} moved`).not.toEqual(before);
      // Back, then the key from the same place: the same camera.
      key(game, k === '→' ? '←' : k === '←' ? '→' : k === '↑' ? '↓' : '↑');
      expect(state(), `${k} undone`).toEqual(before);
      key(game, k);
      expect(state(), `${k} by the key`).toEqual(byMouse);
    }
    expect(view.camera()?.turn).toBe(turn0);
  }, 180_000);
});
