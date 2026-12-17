/**
 * Play-test 12 look mock-ups (not for master): a save loaded into a whole game drawn on a raster
 * canvas at 1920 x 1080 in graphics mode, as the browser draws it, with the options' switches read
 * from `globalThis.__pt12` by the source patches in `run.mjs`. Nothing here changes the game.
 */

import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, screenshotKey, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';

export interface ScreenSpec {
  readonly save: string;
  /** Ticks played after the load. */
  readonly steps?: number;
  readonly centre?: { readonly x: number; readonly y: number; readonly z: number };
  /** The map's zoom (graphicsZoom). */
  readonly mapZoom: number;
  readonly keys?: readonly string[];
  readonly width?: number;
  readonly height?: number;
  /** Interface size (the `zoom` setting); auto by default. */
  readonly uiZoom?: number;
  /** Map tiles left-clicked after the keys (a building's panel). */
  readonly clicks?: readonly { readonly x: number; readonly y: number }[];
  /** The option switches the patches read. */
  readonly flags?: Record<string, unknown>;
}

const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const masks = fontMasksByChar(font, registry);
const games = new Map<string, Game>();

export async function screen(spec: ScreenSpec): Promise<{ picture: Picture; hour: number; day: number; game: Game }> {
  (globalThis as { __pt12?: Record<string, unknown> }).__pt12 = { ...(spec.flags ?? {}) };
  const raster = new RasterCanvas(1, 1, masks);
  const game = new Game({
    canvas: raster,
    seed: 'screenshot',
    registry,
    createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1,
    width: spec.width ?? 1920,
    height: spec.height ?? 1080,
    reducedMotion: true,
  });
  game.startDisplay('graphics');
  game.changeSettings({ hints: false, graphicsZoom: spec.mapZoom, ...(spec.uiZoom === undefined ? {} : { zoom: spec.uiZoom }) });
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(spec.save))));
  if ((spec.steps ?? 0) > 0) game.host.step(spec.steps as number);
  if (spec.centre !== undefined) game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z);
  renderSettled(game);
  for (const k of spec.keys ?? []) {
    const press = screenshotKey(k);
    game.handleKey({ key: press.key, repeat: false, shift: press.shift, ctrl: press.ctrl, alt: false, meta: false });
    renderSettled(game);
  }
  for (const tile of spec.clicks ?? []) {
    const at = game.mapView.screenOf({ x: tile.x, y: tile.y, z: game.ui.z });
    if (at === null) throw new Error(`mock-up: tile ${tile.x},${tile.y} not on screen`);
    const css = game.cssPx(at.x, at.y);
    const action = { x: css.x, y: css.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
    game.pointerDown(action);
    game.pointerUp(action);
    game.pointerMove({ ...action, x: 40, y: 60 });
    game.pointerLeave();
    renderSettled(game);
  }
  if (spec.centre !== undefined && ((spec.keys ?? []).length > 0 || (spec.clicks ?? []).length > 0)) {
    game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z);
    renderSettled(game);
  }
  const cal = (game.host.readers as unknown as { calendar: { hour: number; day?: number; tick: number } }).calendar;
  games.set(spec.save, game);
  return { picture: raster.picture(), hour: cal.hour, day: Math.floor(cal.tick / 1200), game };
}
