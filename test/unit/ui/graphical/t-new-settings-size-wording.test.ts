/**
 * T-NEW settings size wording (play-test 8, noted): in graphics mode the Settings hint says what the
 * Interface size (and Graphics zoom) is set to, not Auto's line whatever the value; the shown-at note
 * words both sizes as the row does ("2×", not "2"). menus-and-world.md § Settings.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { registry, strings } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);

/** The rows draw `×` as `x`. */
const drawn = (text: string): string => text.replace(/×/g, 'x');

async function openAt(zoom: 'auto' | 1 | 1.5 | 2, graphicsZoom: 'auto' | 2 = 'auto'): Promise<Game> {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: `tnew-size-${zoom}`, registry, createCanvas: factory, devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  game.startDisplay('graphics');
  await game.showMainMenu();
  game.changeSettings({ zoom, graphicsZoom });
  game.openSettings();
  game.render();
  return game;
}

const words = (game: Game): string => game.textRows().map((r) => r.trim()).join(' ');
const settingsAt = async (zoom: 'auto' | 1 | 1.5 | 2): Promise<string> => words(await openAt(zoom));

describe('T-NEW settings size wording: the hint and the note say the value the row shows', () => {
  it('Auto keeps Auto\'s line; a fixed size names its value', async () => {
    const auto = await settingsAt('auto');
    expect(auto).toContain(strings.get('ui.settings.interface_size_hint'));
    for (const zoom of [1, 1.5] as const) {
      const text = await settingsAt(zoom);
      expect(text).toContain(drawn(strings.get('ui.settings.interface_size_hint_fixed', { zoom: `${zoom}×` })));
      expect(text).not.toContain(strings.get('ui.settings.interface_size_hint'));
    }
  }, 60_000);

  it('the shown-at note at 2× on 1280 × 800 words both sizes as the row does', async () => {
    const text = await settingsAt(2);
    expect(text).toContain('Interface size 2x (shown at 1.5x: needs 1664 x 832 px)');
    expect(text).not.toContain('Interface size 2 (');
    expect(text).toContain(drawn(strings.get('ui.settings.interface_size_hint_fixed', { zoom: '2×' })));
  }, 60_000);

  it('Graphics zoom fixed: its hint, on its row, names its value', async () => {
    const game = await openAt('auto', 2);
    const key = (k: string): void => { game.handleKey({ key: k, repeat: false, shift: false, ctrl: false, alt: false, meta: false }); };
    for (let k = 0; k < 30; k += 1) key('↓');
    key('↑');
    game.render();
    const text = words(game);
    expect(text).toMatch(/► Graphics zoom/);
    expect(text).toContain(drawn(strings.get('ui.settings.graphics_zoom_hint_fixed', { zoom: '2×' })));
    expect(text).not.toContain(strings.get('ui.settings.graphics_zoom_hint'));
  }, 60_000);
});
