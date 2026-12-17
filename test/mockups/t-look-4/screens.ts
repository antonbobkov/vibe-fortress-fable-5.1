/**
 * T-1302, T-1303, T-1307 look mock-ups (not for master): a save loaded into a whole game drawn on a raster
 * canvas at 1920 x 1080 in graphics mode, as the browser draws it, with the options' switches read
 * from `globalThis.__l4` by the source patches in `run.mjs`. Nothing here changes the game.
 */

import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, screenshotKey, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';

export interface ScreenSpec {
  /** A save, or `playground:<terrain>` for a fresh playground. */
  readonly save: string;
  /** Playground: seasons moved on (Shift+F4's step) after it starts. */
  readonly seasons?: number;
  /** Playground: hours moved on (Shift+F3's step) after it starts. */
  readonly hours?: number;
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
  /** Map drags (a zone drawn with the zone tool), after the keys and before the clicks. */
  readonly drags?: readonly { readonly from: { readonly x: number; readonly y: number }; readonly to: { readonly x: number; readonly y: number } }[];
  /** Keys pressed after the clicks (a list opened in the panel). */
  readonly after?: readonly string[];
  /** The option switches the patches read. */
  readonly flags?: Record<string, unknown>;
  /** The display, graphics by default (glyphs: the glyph-mode check). */
  readonly display?: 'graphics' | 'glyphs';
}

const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const masks = fontMasksByChar(font, registry);
const games = new Map<string, Game>();

export async function screen(spec: ScreenSpec): Promise<{ picture: Picture; hour: number; day: number; game: Game }> {
  (globalThis as { __l4?: Record<string, unknown> }).__l4 = { ...(spec.flags ?? {}) };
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
  game.startDisplay(spec.display ?? 'graphics');
  game.changeSettings({ hints: false, graphicsZoom: spec.mapZoom, ...(spec.uiZoom === undefined ? {} : { zoom: spec.uiZoom }) });
  if (spec.save.startsWith('new:')) {
    await game.start({ seed: spec.save.slice(4), embark: 'default' });
  } else if (spec.save.startsWith('playground:')) {
    await game.startPlayground(spec.save.slice('playground:'.length) as 'meadow');
    for (let k = 0; k < (spec.seasons ?? 0); k += 1) game.host.playground?.advance('season');
    for (let k = 0; k < (spec.hours ?? 0); k += 1) game.host.playground?.advance('hour');
  } else game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(spec.save))));
  if ((spec.steps ?? 0) > 0) game.host.step(spec.steps as number);
  if (spec.centre !== undefined) game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z, true);
  renderSettled(game);
  for (const k of spec.keys ?? []) {
    const press = screenshotKey(k);
    game.handleKey({ key: press.key, repeat: false, shift: press.shift, ctrl: press.ctrl, alt: false, meta: false });
    renderSettled(game);
  }
  const cssOf = (tile: { x: number; y: number }): { x: number; y: number } => {
    const at = game.mapView.screenOf({ x: tile.x, y: tile.y, z: game.ui.z });
    if (at === null) throw new Error(`mock-up: tile ${tile.x},${tile.y} not on screen`);
    return game.cssPx(at.x, at.y);
  };
  for (const d of spec.drags ?? []) {
    const a = cssOf(d.from);
    const b = cssOf(d.to);
    const base = { button: 0, shift: false, ctrl: false, alt: false, meta: false };
    game.pointerDown({ ...base, ...a });
    renderSettled(game);
    game.pointerMove({ ...base, ...b });
    renderSettled(game);
    game.pointerUp({ ...base, ...b });
    game.pointerMove({ ...base, x: 40, y: 60 });
    game.pointerLeave();
    renderSettled(game);
  }
  for (const tile of spec.clicks ?? []) {
    if (process.env.MOCK_DEBUG) console.log('click', tile);
    const at = game.mapView.screenOf({ x: tile.x, y: tile.y, z: game.ui.z });
    if (at === null) throw new Error(`mock-up: tile ${tile.x},${tile.y} not on screen`);
    const css = game.cssPx(at.x, at.y);
    const action = { x: css.x, y: css.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
    game.pointerDown(action);
    if (process.env.MOCK_DEBUG) console.log('down');
    game.pointerUp(action);
    if (process.env.MOCK_DEBUG) console.log('up');
    game.pointerMove({ ...action, x: 40, y: 60 });
    game.pointerLeave();
    renderSettled(game);
  }
  for (const k of spec.after ?? []) {
    const press = screenshotKey(k);
    game.handleKey({ key: press.key, repeat: false, shift: press.shift, ctrl: press.ctrl, alt: false, meta: false });
    renderSettled(game);
  }
  if (spec.centre !== undefined) {
    game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z, true);
    renderSettled(game);
  }
  const cal = (game.host.readers as unknown as { calendar: { hour: number; day?: number; tick: number } }).calendar;
  games.set(spec.save, game);
  return { picture: raster.picture(), hour: cal.hour, day: Math.floor(cal.tick / 1200), game };
}
