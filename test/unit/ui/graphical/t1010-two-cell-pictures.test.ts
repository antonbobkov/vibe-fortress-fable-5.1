/**
 * T-1010 and T-1050: the map's pictures in the interface take two cells square where the graphics
 * layout gives their row two lines (24 › Marks, Icon; Graphical layouts): Help's Legend, the Workshop
 * panel's recipe cards and the stockpile's category tiles. A picture fits its cells by a whole factor
 * when it is smaller and to the nearest pixel when larger, so a steep item (24 to 40 px) that shrank
 * into one cell is drawn at its own size in two. The Legend in graphics mode also has the open-air
 * row, the raider's double ring and tag, and the blink's two pictures; glyph mode's Legend is unchanged.
 */

import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import { Raster } from '@render/sprites/raster';
import { bigPicture, helpGlyphRows, helpLines, helpPictureRows, LEGEND_PICTURE_CELLS } from '@ui/panels/help';
import { fitIcon } from '@ui/graphical/widgets';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { workshopAndStockpile } from '../../../golden/iso/t961-site';
import { glyphs, registry, strings } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const charOf = (glyph: number): string => glyphs.char(glyph);
const masks = fontMasks(registry);
type IconMark = Extract<UiMark, { kind: 'icon' }>;

function newGame(seed: string, mode: 'glyphs' | 'graphics'): Game {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

function sidebarIcons(game: Game): IconMark[] {
  const s = game.uiSurface as Surface;
  const box = game.compositor.layout.sidebar as Rect;
  return s.marks.filter((m): m is IconMark => m.kind === 'icon' && m.rect.col >= box.col && m.rect.row > box.row);
}

/** A picture of `w` × `h` opaque pixels. */
function block(w: number, h: number): Raster {
  const r = new Raster(w + 6, h + 10);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) r.set(3 + x, 5 + y, 0xc0c0c0, 255);
  return r;
}

function opaque(r: Raster): { w: number; h: number } {
  let x0 = r.width; let y0 = r.height; let x1 = -1; let y1 = -1;
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      if (r.alphaAt(x, y) === 0) continue;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return { w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

describe('T-1010 a map picture in two cells square', () => {
  it('fits a steep item at its own size in two cells, where one cell shrank it', () => {
    // A barrel's size on the steep tile: 23 × 25.
    expect(opaque(fitIcon(block(23, 25), 16, 16))).toEqual({ w: 15, h: 16 });
    expect(opaque(fitIcon(block(23, 25), 32, 32))).toEqual({ w: 23, h: 25 });
    // A small picture grows by a whole factor; a tall workshop shrinks to fit.
    expect(opaque(fitIcon(block(8, 12), 32, 32))).toEqual({ w: 16, h: 24 });
    expect(opaque(fitIcon(block(32, 53), 32, 32)).h).toBe(32);
  });

  it('the graphics Legend draws every map picture two cells square on two lines at least, an interface icon in one cell', () => {
    const rows = helpPictureRows(registry, charOf, strings);
    const content = rows.filter((r) => r.pictures?.some((p) => /^(creature|item|building):/.test(p.sprite)));
    expect(content.length).toBe(helpGlyphRows(registry, charOf, strings).filter((r) => r.sprite !== undefined).length);
    expect(rows.every((r) => r.sprite === undefined)).toBe(true);
    const lines = helpLines(rows, 34, strings);
    lines.forEach((line, k) => {
      if (line.pictures?.some(bigPicture) !== true) return;
      // The next line is the picture's lower half: no picture and nothing under it.
      const next = lines[k + 1];
      expect(next?.pictures, line.text).toBeUndefined();
      expect(Array.from(next?.text ?? '').slice(0, LEGEND_PICTURE_CELLS).join('').trim(), line.text).toBe('');
    });
    expect(bigPicture({ sprite: 'tile:wall/rough' })).toBe(true);
    expect(bigPicture({ sprite: 'icon:overlay/zones' })).toBe(false);
  });

  it('graphics: the Legend\'s map pictures are 2 × 2 marks, its interface icons 1 × 1', async () => {
    const game = newGame('t1010-legend', 'graphics');
    await game.start({ embark: 'none' });
    game.fortress.openPanel('help');
    game.fortress.help.setTab(1);
    game.render();
    const marks = sidebarIcons(game);
    const wall = marks.find((m) => m.sprite === 'tile:wall/rough') as IconMark;
    expect(wall.rect).toMatchObject({ cols: 2, rows: 2 });
    for (const m of marks) if (m.sprite.startsWith('icon:tab/')) expect(m.rect).toMatchObject({ cols: 1, rows: 1 });
    game.fortress.help.move(400);
    game.render();
    const items = sidebarIcons(game).filter((m) => m.sprite.startsWith('item:') || m.sprite.startsWith('building:'));
    expect(items.length).toBeGreaterThan(5);
    for (const m of items.slice(0, -1)) expect(m.rect).toMatchObject({ cols: 2, rows: 2 });
  }, 60000);

  it('graphics: a recipe card is two lines with its output\'s picture 2 × 2; a stockpile tile two rows with its category\'s', async () => {
    const game = newGame('t1010-workshop', 'graphics');
    await game.start({ embark: 'default' });
    const { workshop, stockpile } = workshopAndStockpile(game);
    game.host.step(2);
    game.fortress.openBuilding(workshop);
    game.render();
    const box = game.compositor.layout.sidebar as Rect;
    const cards = (game.uiSurface as Surface).marks.filter((m) => m.rect.col >= box.col && (m.kind === 'card' || (m.kind === 'row' && m.selected)));
    expect(cards.length).toBeGreaterThan(3);
    // Every card the list shows whole (the last may be cut by its edge).
    for (const c of cards.slice(0, -1)) expect(c.rect.rows).toBeGreaterThanOrEqual(2);
    const outputs = sidebarIcons(game).filter((m) => m.rect.cols === 2);
    expect(outputs.map((m) => m.sprite)).toEqual(expect.arrayContaining(['item:barrel', 'item:bin', 'item:bucket']));
    for (const m of outputs.slice(0, -1)) expect(m.rect.rows).toBe(2);

    game.fortress.openPanel('zones');
    game.fortress.zones.selectZone(stockpile);
    game.render();
    const tiles = sidebarIcons(game).filter((m) => m.sprite.startsWith('item-cat:') || m.sprite.startsWith('item:'));
    const big = tiles.filter((m) => m.rect.cols === 2 && m.rect.rows === 2);
    expect(big.length).toBeGreaterThanOrEqual(16);
  }, 60000);
});

describe('T-1050 the Legend explains the open air and the raider\'s marks', () => {
  const title = (id: string): string => strings.get(`ui.help.legend.heading.${id}`);

  it('graphics: a Terrain row for the ground seen through open air, and the raider\'s ring and tag under Overlays', () => {
    const rows = helpPictureRows(registry, charOf, strings);
    const openAir = rows.find((r) => r.text === `∙  ${strings.get('ui.help.legend.open_air')}`);
    expect(openAir?.category).toBe(title('terrain'));
    expect(openAir?.pictures?.[0]?.sprite).toBe('tile:floor/grass');
    // It is Terrain's last row, before the Cut section.
    const at = rows.indexOf(openAir as (typeof rows)[number]);
    expect(rows[at + 1]?.text).toBe(title('cut'));
    const ring = rows.find((r) => r.text === `∙  ${strings.get('ui.help.legend.raider_ring')}`);
    expect(ring?.category).toBe(title('overlays'));
    expect(ring?.pictures).toEqual([{ at: 0, sprite: 'icon:legend/ring', tint: 'hostile' }, { at: 1, sprite: 'icon:legend/ring', tint: 'danger' }]);
    const tag = rows.find((r) => r.text === `∙  ${strings.get('ui.help.legend.raider_tag')}`);
    expect(tag?.pictures).toEqual([{ at: 0, sprite: 'icon:status/hostiles' }]);
    // The blink: queued the tint and the bare tile, assigned the tint and its pulse, steady the tint.
    const blink = (key: string): number => rows.find((r) => r.text === `∙  ${strings.get(key)}`)?.pictures?.length ?? 0;
    expect([blink('ui.help.legend.designation_queued'), blink('ui.help.legend.designation_assigned'), blink('ui.help.legend.designation_steady')]).toEqual([2, 2, 1]);
  });

  it('glyph mode\'s Legend has none of these rows', () => {
    const texts = helpGlyphRows(registry, charOf, strings).map((r) => r.text);
    for (const key of ['ui.help.legend.open_air', 'ui.help.legend.raider_ring', 'ui.help.legend.raider_tag']) expect(texts).not.toContain(`∙  ${strings.get(key)}`);
  });
});
