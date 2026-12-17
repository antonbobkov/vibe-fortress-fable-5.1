/**
 * World map size mock-ups (owner 2026-12-17, not for master): the front screens drawn by the game on
 * a raster canvas, as the browser draws them, at a CSS size and device pixel ratio, with the options'
 * switches read from `globalThis.__wm` by the source patches in `patches.mjs`. Scenes: the main menu
 * (`menu`), New world generated (`gen`) and the world map (`map`). Nothing here changes the game.
 */

import { Game } from '@app/game';
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, screenshotKey, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { generate } from '@systems/worldgen';

export interface ScreenSpec {
  readonly scene: 'menu' | 'gen' | 'map' | 'fort';
  /** Hints shown (the owner's screenshot has them). */
  readonly hints?: boolean;
  readonly keys?: readonly string[];
  readonly flags?: Record<string, unknown>;
  readonly display?: 'graphics' | 'glyphs';
  /** CSS px and the device pixel ratio. */
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  /** The Interface size setting (`auto` when absent). */
  readonly zoom?: number;
}

const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const masks = fontMasksByChar(font, registry);

const key = (game: Game, k: string): void => {
  const press = screenshotKey(k);
  game.handleKey({ key: press.key, repeat: false, shift: press.shift, ctrl: press.ctrl, alt: false, meta: false });
  renderSettled(game);
};

export async function screen(spec: ScreenSpec): Promise<{ picture: Picture; game: Game; info: string }> {
  (globalThis as { __wm?: Record<string, unknown> }).__wm = { ...(spec.flags ?? {}) };
  const raster = new RasterCanvas(1, 1, masks);
  const game = new Game({
    canvas: raster,
    seed: 'screenshot',
    registry,
    createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: spec.dpr,
    width: spec.width,
    height: spec.height,
    reducedMotion: true,
  });
  game.startDisplay(spec.display ?? 'graphics');
  game.changeSettings({ hints: spec.hints === true, ...(spec.zoom === undefined ? {} : { zoom: spec.zoom }) });
  if (spec.scene === 'fort') {
    const world = generate('deep-9646-1', WORLD_SIZE_STANDARD, registry);
    const region = world.regions.find((r) => (r as unknown as { name?: string }).name === 'Coldpool');
    if (region === undefined) throw new Error('mock-up: no Coldpool');
    await game.embarkRegion(world, region.id);
  } else await game.showMainMenu();
  if (spec.scene !== 'menu' && spec.scene !== 'fort') {
    game.openWorldGen();
    const gen = game.topScreen as unknown as { seed: { value: string }; generate(): void; continue(): void; setFocus(f: string): void };
    gen.seed.value = 'deep-9646-1';
    gen.setFocus('size');
    gen.generate();
    if (spec.scene === 'map') gen.continue();
  }
  renderSettled(game);
  for (const k of spec.keys ?? []) key(game, k);
  const g = game as unknown as { cols: number; rows: number; atlas: { cellPx: number } };
  const info = `grid ${g.cols}x${g.rows} cell ${g.atlas.cellPx}px`;
  return { picture: raster.picture(), game, info };
}
