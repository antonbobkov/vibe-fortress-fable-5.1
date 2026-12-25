/**
 * T-1173: Help's tab row in graphics mode lays out as the Units tabs do (24 § Graphical interface ›
 * Marks, Tab): a blank between tabs, then the tab's icon, a blank and its key cap. Before, the tabs
 * stood edge to edge and each icon sat right after the previous tab's word (`Keys☺`). Every cell of a
 * tab takes the click for that tab. Four tabs do not fit the sidebar, so they stand in two rows of
 * two, in either mode (T-1665).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { Game } from '@app/game';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import type { Rect } from '@render/cellbuffer';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';

const registry = contentRegistry();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const save = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));
const masks = fontMasksByChar(font, registry);

type Tab = Extract<UiMark, { kind: 'tab' }>;

const key = (game: Game, k: string): void => {
  game.handleKey({ key: k, repeat: false, shift: false, ctrl: false, alt: false, meta: false });
  renderSettled(game);
};

/** The played fortress on a 1280 × 800 window at an Interface size, Help open on Keys. */
async function help(display: 'glyphs' | 'graphics', zoom: number): Promise<Game> {
  const game = new Game({
    canvas: new RasterCanvas(1, 1, masks),
    seed: 't1173',
    registry,
    createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1,
    width: 1280,
    height: 800,
    reducedMotion: true,
  });
  if (display === 'graphics') game.startDisplay('graphics');
  game.changeSettings({ hints: false, zoom });
  game.enterLoaded(await game.host.load(save));
  renderSettled(game);
  key(game, '?');
  key(game, '1');
  return game;
}

/** The sidebar, one of its two tab rows (the rows under the title) and the tab marks on it, left to right. */
function tabRow(game: Game, k = 0): { side: Rect; row: number; text: string; tabs: Tab[] } {
  const s = game.uiSurface as Surface;
  const side = game.compositor.layout.sidebar as Rect;
  const row = side.row + 1 + k;
  // Inside the sidebar's rims (its first and last columns).
  const text = Array.from(s.lines()[row] ?? '').slice(side.col + 1, side.col + side.cols - 1).join('');
  const tabs = s.marks.filter((m): m is Tab => m.kind === 'tab' && m.rect.row === row).sort((a, b) => a.rect.col - b.rect.col);
  return { side, row, text, tabs };
}

function click(game: Game, col: number, row: number): void {
  const c = game.cellCenter(col, row);
  const a = { x: c.x, y: c.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
  game.pointerMove(a);
  game.pointerDown(a);
  game.pointerUp(a);
  renderSettled(game);
}

const activeTab = (game: Game): number => [...tabRow(game).tabs, ...tabRow(game, 1).tabs].findIndex((m) => m.active);

describe('T-1173 Help\'s tab row in graphics mode: a blank, the icon, a blank, the key cap', () => {
  for (const zoom of [1, 1.5]) {
    it(`Interface size ${zoom}: each icon a blank from the previous tab and a blank from its own key cap, the row clear of the rim`, async () => {
      const game = await help('graphics', zoom);
      const s = game.uiSurface as Surface;
      for (const [r, icons, words] of [[0, ['keys', 'legend'], '[1] Keys   [2] Legend'], [1, ['start', 'later'], '[3] Start   [4] Later']] as const) {
        const { side, row, text, tabs } = tabRow(game, r);
        const line = Array.from(s.lines()[row] ?? '');
        expect(tabs.map((m) => m.icon)).toEqual(icons.map((icon) => `icon:tab/${icon}`));
        expect(text.trim()).toBe(words);
        tabs.forEach((m, k) => {
          // The icon's cell and the blank after it, then the key cap.
          expect(line[m.rect.col], `icon cell of tab ${k + 1}`).toBe(' ');
          expect(line[m.rect.col + 1], `blank after icon of tab ${k + 1}`).toBe(' ');
          expect(line.slice(m.rect.col + 2, m.rect.col + 5).join('')).toBe(`[${2 * r + k + 1}]`);
          // The row ends short of the panel's right rim (the sidebar's last column).
          expect(m.rect.col + m.rect.cols).toBeLessThan(side.col + side.cols - 1);
          if (k === 0) return;
          // One blank between this tab and the previous one, so the icon never touches its word.
          const before = tabs[k - 1] as Tab;
          expect(m.rect.col, `gap before tab ${k + 1}`).toBe(before.rect.col + before.rect.cols + 1);
          expect(line[m.rect.col - 1]).toBe(' ');
          expect(line[m.rect.col - 2]).not.toBe(' ');
        });
      }
    }, 60000);
  }

  it('every cell of a tab, its icon too, chooses that tab; the blank between tabs chooses none', async () => {
    const game = await help('graphics', 1);
    for (const r of [0, 1]) {
      const { row, tabs } = tabRow(game, r);
      for (const [k, m] of tabs.entries()) {
        for (let col = m.rect.col; col < m.rect.col + m.rect.cols; col += 1) {
          key(game, r === 0 && k === 0 ? '2' : '1');
          click(game, col, row);
          expect(activeTab(game), `cell ${col - m.rect.col} of tab ${2 * r + k + 1}`).toBe(2 * r + k);
        }
        if (k > 0) expect((game.uiSurface as Surface).hitAt(m.rect.col - 1, row)).toBeNull();
      }
    }
  }, 60000);

  it('glyph mode: the same two rows, no icons', async () => {
    const game = await help('glyphs', 1);
    expect([0, 1].map((r) => tabRow(game, r).text.trim())).toEqual(['[1] Keys   [2] Legend', '[3] Start   [4] Later']);
    expect([0, 1].flatMap((r) => tabRow(game, r).tabs.map((m) => m.icon))).toEqual([undefined, undefined, undefined, undefined]);
  }, 60000);
});
