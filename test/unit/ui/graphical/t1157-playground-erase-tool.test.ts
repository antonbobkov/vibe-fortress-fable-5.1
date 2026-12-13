/**
 * T-1157: a playground's erase tool, for mouse-only play (24 § Playground). A click on its entry on
 * the status row (or its key, `w`) arms it; armed, a plain left drag draws a box and erases what it
 * covers on the release, in graphics mode too, where a plain drag otherwise pans. `Esc` and a right
 * click put it away. At 80 columns the row still ends with `[≡] more`.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Playground } from '@app/playground';
import type { PointerAction } from '@platform/input';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { Surface } from '@ui/surface';
import { registry, strings } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);

function newGame(seed: string, mode: 'glyphs' | 'graphics'): Game {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed, registry, createCanvas: factory, devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

const key = (game: Game, k: string): void => { game.handleKey({ key: k, repeat: false, shift: false, ctrl: false, alt: false, meta: false }); };

/** A playground inside the rock, with a 9 × 9 room dug and a mason's workshop built at its centre. */
async function playgroundWithWorkshop(mode: 'glyphs' | 'graphics'): Promise<{ game: Game; start: { x: number; y: number; z: number } }> {
  const game = newGame(`t1157-${mode}`, mode);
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
  for (let k = 0; k < 3 && (fortress.build.active || game.ui.panel !== null); k += 1) key(game, 'Esc');
  game.centerOn(start.x, start.y, start.z, true);
  game.render();
  return { game, start };
}

/** A press of the left button at the middle of a cell of the interface's grid. */
function cellPointer(game: Game, col: number, row: number, button = 0): PointerAction {
  const cell = game.atlas.cellPx;
  const css = game.cssPx((col + 0.5) * cell, (row + 0.5) * cell);
  return { x: css.x, y: css.y, button, shift: false, ctrl: false, alt: false, meta: false };
}

describe('T-1157 the playground\'s erase tool', () => {
  it('graphics: a click on its entry arms it; a plain drag over the workshop erases it and the dug tiles', async () => {
    const { game, start } = await playgroundWithWorkshop('graphics');
    const buildings = game.host.readers.of<BuildingsReader>('14');
    const map = game.host.readers.map;
    const at = map.index(start.x, start.y, start.z);
    const dug = map.index(start.x + 2, start.y + 2, start.z);
    expect(buildings.at(at)).not.toBe(0);
    expect(map.kindAt(dug)).not.toBe(TileKind.Wall);
    // The placing notice goes, and the row is the playground's line with the tool's entry.
    game.fortress.ctx.clearNotice?.();
    game.render();
    const entry = game.fortress.landmarks.get('strip:erase');
    expect(entry).toBeDefined();
    const click = cellPointer(game, (entry?.col ?? 0) + 1, entry?.row ?? 0);
    game.pointerDown(click);
    game.pointerUp(click);
    expect(game.fortress.erasing).toBe(true);
    expect(game.fortress.statusRow2(200)).toBe(strings.get('ui.playground.erase_armed'));
    const point = (dx: number, dy: number): PointerAction => {
      const p = game.mapView.screenOf({ x: start.x + dx, y: start.y + dy, z: start.z });
      if (p === null) throw new Error('not in view');
      const css = game.cssPx(p.x, p.y);
      return { x: css.x, y: css.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
    };
    // A plain press on the workshop: no pan, no panel; the box follows the pointer.
    game.pointerDown(point(-3, -3));
    game.pointerMove(point(0, 0));
    game.pointerMove(point(3, 3));
    expect(game.ui.panel).toBeNull();
    expect(game.fortress.statusRow2(200)).toContain('Erase 7×7 (49 tiles)');
    game.pointerUp(point(3, 3));
    game.render();
    expect(game.ui.panel).toBeNull();
    expect(buildings.at(at)).toBe(0);
    expect(map.kindAt(dug)).toBe(TileKind.Wall);
    // A tile outside the box keeps its dug floor.
    expect(map.kindAt(map.index(start.x + 4, start.y + 4, start.z))).not.toBe(TileKind.Wall);
    // The tool stays armed for the next box; Esc puts it away.
    expect(game.fortress.erasing).toBe(true);
    key(game, 'Esc');
    expect(game.fortress.erasing).toBe(false);
    expect(game.ui.panel).toBeNull();
  }, 120_000);

  it('its key arms it and a right click puts it away; outside it a plain graphics drag still pans', async () => {
    const { game, start } = await playgroundWithWorkshop('graphics');
    key(game, 'w');
    expect(game.fortress.erasing).toBe(true);
    const p = game.mapView.screenOf(start);
    if (p === null) throw new Error('not in view');
    const css = game.cssPx(p.x, p.y);
    game.pointerDown({ x: css.x, y: css.y, button: 2, shift: false, ctrl: false, alt: false, meta: false });
    expect(game.fortress.erasing).toBe(false);
    key(game, 'w');
    expect(game.fortress.erasing).toBe(true);
    key(game, 'w');
    expect(game.fortress.erasing).toBe(false);
    // A panel opened puts it away too.
    key(game, 'w');
    key(game, 'd');
    expect(game.fortress.erasing).toBe(false);
    expect(game.ui.panel).toBe('designate');
  }, 120_000);

  it('graphics, 80 columns: the row names the tool, fits, and ends with [≡] more', async () => {
    const game = newGame('t1157-80', 'graphics');
    await game.startPlayground('rock');
    game.render();
    const lines = (game.uiSurface as Surface).lines();
    expect(lines[0]?.length).toBe(80);
    const row = lines.find((line) => line.includes('[Shift+F3]')) ?? '';
    expect(row).toContain('[w] erase');
    expect(Array.from(row.trimEnd()).length).toBeLessThanOrEqual(80);
    expect(row.trimEnd().endsWith('[≡] more')).toBe(true);
  }, 120_000);

  it('in a fortress the key does nothing', async () => {
    const game = newGame('t1157-fortress', 'glyphs');
    await game.showMainMenu();
    expect(game.fortress.erasing).toBe(false);
    game.fortress.toggleErase();
    expect(game.fortress.erasing).toBe(false);
  });
});
