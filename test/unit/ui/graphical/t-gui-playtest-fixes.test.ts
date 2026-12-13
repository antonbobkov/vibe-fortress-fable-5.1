/**
 * The interface play-test's small fixes in graphics mode (reports/audits/2026-12-10-graphics-interface-playtest.md):
 * - Build's categories are one to a line when two do not fit beside their pictures, so "[c] Constructions"
 *   is never cut to "Constructi»" (24 › Panels in graphics, Build); glyph mode keeps its two columns.
 * - The trade session's keys line is a row of buttons: a click on a key or its word does what the key
 *   does, and in graphics mode each key is a cap (trade-session.md › Rules of the display).
 * - A dropdown's open list and a tooltip box cover what was drawn under them (a `tooltip` mark in
 *   graphics mode): a bar drawn under the list does not strike through its words (graphical-mode.md › The UI painter).
 * - A raider's name tag is not drawn over the minimap or the level gauge (24 › The alert moment).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { GlyphAtlas } from '@render/atlas';
import { CellBuffer, type Rect } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { RaidBanner, type BannerScene } from '@ui/graphical/banner';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { raidersShown } from '@ui/raid-lines';
import type { TradeSessionScreen } from '@ui/screens/trade_session';
import { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { bar, dropdown } from '@ui/widgets';
import { tradeSession } from '../../../golden/iso/t966-site';
import { glyphs, registry, theme } from '../ui-fixture';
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

describe('the Build panel\'s categories in graphics mode', () => {
  for (const mode of ['graphics', 'glyphs'] as const) {
    it(`${mode}: "[c] Constructions" is whole, never cut`, async () => {
      const game = newGame('gui-playtest-build', mode);
      await game.start({ embark: 'default' });
      game.host.step(2);
      game.fortress.openPanel('build');
      game.render();
      const lines = surfaceOf(game).lines();
      const line = lines.find((l) => l.includes('[c]')) ?? '';
      expect(line).toMatch(/\[c\] Constructions/);
      expect(lines.join('\n')).not.toMatch(/Constructi»/);
      // Glyph mode keeps two categories a line; graphics puts each on its own when two do not fit.
      if (mode === 'glyphs') expect(line).toMatch(/\[f\] Furniture/);
      else expect(line).not.toMatch(/Furniture/);
    }, 60000);
  }
});

describe('the trade session\'s keys line', () => {
  async function trade(mode: 'glyphs' | 'graphics'): Promise<{ game: Game; screen: TradeSessionScreen; row: number }> {
    const game = newGame('gui-playtest-trade', mode);
    await game.start({ embark: 'default' });
    game.host.step(2);
    const screen = tradeSession(game);
    game.pushScreen(screen);
    game.render();
    const row = surfaceOf(game).lines().findIndex((l) => l.includes('[Esc] Hide'));
    expect(row).toBeGreaterThan(0);
    return { game, screen, row };
  }

  function clickWord(game: Game, row: number, word: string): void {
    const s = surfaceOf(game);
    const col = (s.lines()[row] ?? '').indexOf(word);
    expect(col).toBeGreaterThan(0);
    const hit = s.hitAt(col + 1, row);
    expect(hit).not.toBeNull();
    hit?.action();
    game.render();
  }

  it('graphics: each key is a cap, and a click on "side" changes side as [Tab] does', async () => {
    const { game, screen, row } = await trade('graphics');
    const caps = surfaceOf(game).marks.filter((m) => m.kind === 'keycap' && m.rect.row === row);
    expect(caps.length).toBe(8);
    const side = (): string => (screen as unknown as { side: string }).side;
    const before = side();
    clickWord(game, row, 'side');
    expect(side()).not.toBe(before);
  }, 60000);

  for (const mode of ['graphics', 'glyphs'] as const) {
    it(`${mode}: a click on "Hide" hides the screen as [Esc] does`, async () => {
      const { game, screen, row } = await trade(mode);
      // The fixture's host goes nowhere on back: count the calls instead.
      let backs = 0;
      (screen as unknown as { host: { back(): void } }).host.back = () => { backs += 1; };
      clickWord(game, row, 'Hide');
      expect(backs).toBe(1);
    }, 60000);
  }

  it('glyph mode keeps its dim line: no key is a cap or in the key colour', async () => {
    const { game, row } = await trade('glyphs');
    const s = surfaceOf(game);
    expect(s.marks.some((m) => m.kind === 'keycap' && m.rect.row === row)).toBe(false);
    for (let col = 0; col < s.cols; col += 1) expect(s.cells.fg[row * s.cols + col]).not.toBe(theme.key);
  }, 60000);
});

describe('a dropdown\'s open list covers what was drawn under it', () => {
  function surface(cols: number, rows: number): Surface {
    const cells = new CellBuffer(cols, rows);
    cells.fill(0, theme.black, theme.black);
    const s = new Surface(cells, glyphs, theme, palette);
    s.mode = 'graphics';
    return s;
  }
  const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });
  function paint(s: Surface, marks: readonly UiMark[]): RasterCanvas {
    const canvas = new RasterCanvas(s.cols * CELL, s.rows * CELL, masks);
    new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, marks, atlas);
    return canvas;
  }

  it('a bar under the list does not show through its words', () => {
    const s = surface(20, 4);
    bar(s, 1, 2, 5, 10, 16, theme.good);
    const barMark = s.marks.find((m) => m.kind === 'bar');
    expect(barMark).toBeDefined();
    const options = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Bravo' }, { id: 'c', label: 'Charlie' }];
    dropdown(s, 0, 0, 16, 'Alpha', options, { open: true, highlighted: 0 }, () => undefined, () => undefined, 18);
    // In graphics mode the list is a framed cover, a `tooltip` mark (T-1144).
    const cover = s.marks.find((m): m is Extract<UiMark, { kind: 'tooltip' }> => m.kind === 'tooltip');
    expect(cover?.rect).toEqual({ col: 0, row: 1, cols: 18, rows: 3 });
    // The list's cells are drawn as they would be with no bar under them.
    const withBar = paint(s, s.marks);
    const without = paint(s, s.marks.filter((m) => m !== barMark));
    let differ = 0;
    for (let y = 2 * CELL; y < 3 * CELL; y += 1) for (let x = 0; x < 18 * CELL; x += 1) if (withBar.pixel(x, y) !== without.pixel(x, y)) differ += 1;
    expect(differ).toBe(0);
  });
});

describe('a raider\'s tag and the minimap', () => {
  it('a tag that would lie over the minimap or the level gauge is not drawn', async () => {
    const game = newGame('gui-playtest-tags', 'graphics');
    await game.start({ embark: 'default' });
    game.host.step(20);
    const world = game.host.world;
    const rng = world.rngFor('18');
    const { pendingSpawns } = arriveParty(world as never, registry, rng, 'raid', 'gloam', 3, 'e', world.readers.calendar.tick, 0, 1, false);
    for (const p of pendingSpawns) spawnHostileMember(world as never, registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
    game.host.step(1);
    game.render();
    // The fortress hands the banner its minimap's, gauge's and camera bar's boxes.
    const scene = (game.fortress as unknown as { bannerScene(): BannerScene }).bannerScene();
    const boxes = (game.fortress as unknown as { minimap: { layout(): { box: Rect; gauge: Rect; camera: { box: Rect } | null } | null } }).minimap.layout();
    expect(boxes).not.toBeNull();
    expect(scene.avoid).toEqual([boxes?.box, boxes?.gauge, boxes?.camera?.box]);
    // A raider whose feet the view puts in the middle of the minimap: its tag is drawn with no box to
    // avoid, and not drawn with the minimap's.
    const raider = raidersShown(game.host.readers)[0] as EntityId;
    const p = game.host.readers.entities.get(raider, C.Position);
    if (p === undefined || boxes === null) throw new Error('no raider or minimap');
    const box = boxes.box;
    const feet = { x: (box.col + box.cols / 2) * CELL, y: (box.row + box.rows / 2 + 1) * CELL };
    const view = { screenOf: (t: { z: number }) => (t.z === p.z ? feet : { x: feet.x, y: feet.y - 2 * CELL }) } as unknown as BannerScene['view'];
    const map = game.compositor.layout.map;
    const tags = (avoid: readonly Rect[]): UiMark[] => {
      const s = surfaceOf(game);
      const from = s.marks.length;
      new RaidBanner().draw(s, map, { ...scene, view, cellPx: CELL, z: p.z, avoid });
      return s.marks.slice(from).filter((m) => m.kind === 'card' && m.tone === 'danger' && m.rect.rows === 1);
    };
    const free = tags([]);
    expect(free.length).toBeGreaterThan(0);
    expect(tags([box, boxes.gauge])).toEqual([]);
  }, 60000);
});

describe('the Designate panel\'s two columns in graphics mode', () => {
  it('a blank cell lies between "Set a fire" and the Blast tool\'s picture', async () => {
    const game = newGame('gui-playtest-designate', 'graphics');
    await game.start({ embark: 'default' });
    game.host.step(2);
    game.fortress.openPanel('designate');
    game.render();
    const s = surfaceOf(game);
    const row = s.lines().findIndex((l) => l.includes('Set a fire'));
    expect(row).toBeGreaterThan(0);
    const end = (s.lines()[row] ?? '').indexOf('Set a fire') + 'Set a fire'.length;
    const blast = s.marks.find((m) => m.kind === 'icon' && m.sprite === 'icon:tool/blast');
    expect(blast?.rect.row).toBe(row);
    expect(blast?.rect.col).toBeGreaterThan(end);
  }, 60000);
});
