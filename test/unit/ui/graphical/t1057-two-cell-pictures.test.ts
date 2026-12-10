/**
 * T-1057: the map's pictures take two cells square in the Build panel (its categories and its
 * buildings, each row two lines at least, the words two cells in), the trade session's goods (the
 * picture after the cursor mark, the words past it on both lines) and the stockpile's held stacks
 * (each two rows, the count beside the picture's top), as T-1010 made them in Help's Legend, the
 * Workshop panel's cards and the stockpile's tiles (24 › Marks, Icon). Glyph mode draws no picture
 * and keeps its cells: the render goldens pin them, and the rows here read as they did.
 */

import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import { buildRowCard } from '@ui/panels/build';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { tradeSession } from '../../../golden/iso/t966-site';
import { workshopAndStockpile } from '../../../golden/iso/t961-site';
import { press, registry } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
type IconMark = Extract<UiMark, { kind: 'icon' }>;

function newGame(seed: string, mode: 'glyphs' | 'graphics'): Game {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

function surfaceOf(game: Game): Surface {
  return game.uiSurface as Surface;
}

function icons(game: Game, box?: Rect): IconMark[] {
  return surfaceOf(game).marks.filter((m): m is IconMark => m.kind === 'icon' && (box === undefined || (m.rect.col >= box.col && m.rect.row > box.row)));
}

async function buildPanel(mode: 'glyphs' | 'graphics'): Promise<Game> {
  const game = newGame('t1057-build', mode);
  await game.start({ embark: 'default' });
  game.host.step(2);
  game.fortress.openPanel('build');
  game.handleKey(press('w'));
  game.render();
  return game;
}

describe('T-1057 two-cell pictures in Build, the trade session and the stockpile\'s holds', () => {
  it('a graphics build row is its name, then its inputs and count, two lines at least', () => {
    expect(buildRowCard('Bowyer\'s workshop', '2 logs', ' (2)', 30)).toEqual(['Bowyer\'s workshop', '2\u00a0logs (2)']);
    expect(buildRowCard('Forge', '1 anvil+3 blocks', ' (no anvil)', 30)).toEqual(['Forge', '1\u00a0anvil+3\u00a0blocks (no\u00a0anvil)']);
    expect(buildRowCard('Wall', '', '', 30)).toEqual(['Wall', '']);
    // A long input list wraps under itself, each input kept whole.
    const lines = buildRowCard('Kennel', '2 logs+1 chain or rope', ' (no chain or rope)', 24);
    expect(lines[0]).toBe('Kennel');
    expect(lines.length).toBe(3);
  });

  it('graphics: Build\'s categories and buildings are 2 × 2 pictures, the words two cells in', async () => {
    const game = await buildPanel('graphics');
    const box = game.compositor.layout.sidebar as Rect;
    const pictures = icons(game, box).filter((m) => m.sprite.startsWith('building:'));
    // Six categories and the workshops the list shows.
    expect(pictures.length).toBeGreaterThan(12);
    const whole = pictures.filter((m) => m.rect.rows === 2);
    expect(whole.length).toBeGreaterThanOrEqual(pictures.length - 1);
    for (const m of pictures) expect(m.rect.cols).toBe(2);
    // A building's words start right of its picture, and its rows are two lines at least.
    const s = surfaceOf(game);
    const rows = s.marks.filter((m): m is Extract<UiMark, { kind: 'row' }> => m.kind === 'row' && m.rect.col >= box.col);
    for (const r of rows.slice(0, -1)) expect(r.rect.rows).toBeGreaterThanOrEqual(2);
    const chosen = rows.find((r) => r.selected) as Extract<UiMark, { kind: 'row' }>;
    expect(chosen.rect.rows).toBeGreaterThanOrEqual(2);
    const picture = pictures.find((m) => m.rect.row === chosen.rect.row) as IconMark;
    expect(picture.rect.col).toBe(chosen.rect.col);
    const line = s.lines()[chosen.rect.row] ?? '';
    // The picture's first cell holds its glyph (shown while it has no art), the second is blank.
    expect(line[chosen.rect.col + 1]).toBe(' ');
    expect(line.slice(chosen.rect.col + 2)).toMatch(/^\S/);
  }, 60000);

  it('graphics: a click on a building\'s picture picks its row, on a category\'s picture chooses it', async () => {
    const game = await buildPanel('graphics');
    const box = game.compositor.layout.sidebar as Rect;
    const s = surfaceOf(game);
    const pictures = icons(game, box).filter((m) => m.sprite.startsWith('building:'));
    const rows = s.marks.filter((m): m is Extract<UiMark, { kind: 'row' }> => m.kind === 'row' && m.rect.col >= box.col);
    const third = rows[2] as Extract<UiMark, { kind: 'row' }>;
    s.hitAt(third.rect.col + 1, third.rect.row + 1)?.action();
    expect(game.fortress.build.list.selected).toBe(2);
    // The first picture is the Constructions category's.
    const category = pictures[0] as IconMark;
    expect(category.rect.row).toBeLessThan(third.rect.row);
    s.hitAt(category.rect.col, category.rect.row + 1)?.action();
    expect(game.fortress.build.category).toBe('construction');
  }, 60000);

  it('glyph mode: Build draws no picture and keeps its one-line rows', async () => {
    const game = await buildPanel('glyphs');
    expect(icons(game).filter((m) => m.sprite.startsWith('building:'))).toEqual([]);
    const lines = surfaceOf(game).lines();
    expect(lines.some((l) => /Butcher.s shop 1 table\+1 stone/.test(l))).toBe(true);
  }, 60000);

  for (const mode of ['graphics', 'glyphs'] as const) {
    it(`${mode}: the trade session's goods`, async () => {
      const game = newGame('t1057-trade', mode);
      await game.start({ embark: 'default' });
      game.host.step(2);
      game.pushScreen(tradeSession(game));
      game.render();
      const items = icons(game).filter((m) => m.sprite.startsWith('item:'));
      const lines = surfaceOf(game).lines();
      const row = lines.findIndex((l) => l.includes('wool cloth'));
      expect(row).toBeGreaterThan(0);
      if (mode === 'glyphs') {
        expect(items).toEqual([]);
        // The mark, a blank, the words; the quantity two cells in.
        expect(lines[row]?.slice(2)).toMatch(/^. 6 wool cloth/);
        expect(lines[row + 1]?.slice(2)).toMatch(/^ {2}\[-\]/);
        return;
      }
      expect(items.length).toBeGreaterThanOrEqual(6);
      for (const m of items) expect(m.rect).toMatchObject({ cols: 2, rows: 2 });
      const cloth = items.find((m) => m.rect.row === row) as IconMark;
      expect(cloth.rect.col).toBe(3);
      // The words past the picture on both lines: the name on the first, the quantity on the second.
      expect(lines[row]?.slice(5)).toMatch(/^6 wool cloth/);
      expect(lines[row + 1]?.slice(3, 5)).toBe('  ');
      expect(lines[row + 1]?.slice(5)).toMatch(/^\S/);
    }, 60000);
  }

  it('graphics: each held stack is two rows, its picture 2 × 2 and its count beside its top', async () => {
    const game = newGame('t1057-holds', 'graphics');
    await game.start({ embark: 'default' });
    const { stockpile } = workshopAndStockpile(game);
    game.host.step(2);
    game.fortress.openPanel('zones');
    game.fortress.zones.selectZone(stockpile);
    game.render();
    const s = surfaceOf(game);
    const lines = s.lines();
    const heading = lines.findIndex((l) => /Holds:/.test(l));
    expect(heading).toBeGreaterThan(0);
    const held = icons(game).filter((m) => m.rect.row === heading + 1);
    expect(held.length).toBeGreaterThanOrEqual(2);
    for (const m of held) {
      expect(m.rect).toMatchObject({ cols: 2, rows: 2 });
      expect(lines[heading + 1]?.slice(m.rect.col + 2)).toMatch(/^\d/);
      expect(s.tooltipAt(m.rect.col, m.rect.row + 1)?.text).toMatch(/×\d/);
    }
  }, 60000);
});
