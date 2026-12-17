/**
 * T-1287, T-1288, T-1289, T-1304, T-1305 look mock-ups (not for master): a save (or a playground)
 * loaded into a whole game drawn on a raster canvas at 1920 x 1080 in graphics mode, as the browser
 * draws it, with the options' switches read from `globalThis.__tl3` by the source patches in
 * `patches.mjs`. Nothing here changes the game.
 */

import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, screenshotKey, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import './hooks';

export interface ScreenSpec {
  /** A save, or `playground:<terrain>` for a fresh playground. */
  readonly save: string;
  readonly seasons?: number;
  readonly hours?: number;
  readonly steps?: number;
  readonly centre?: { readonly x: number; readonly y: number; readonly z: number };
  readonly mapZoom: number;
  /** Quarter turns of the view to the right (Ctrl+→). */
  readonly turn?: number;
  readonly keys?: readonly string[];
  readonly width?: number;
  readonly height?: number;
  /** Motion on (Reduced motion off), the presentation clock held at `animMs`. */
  readonly animMs?: number;
  /** Called on the game after the load, before the first frame (a storm forced, a lantern built). */
  readonly setup?: (game: Game) => void | Promise<void>;
  readonly flags?: Record<string, unknown>;
  readonly display?: 'graphics' | 'glyphs';
}

const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const masks = fontMasksByChar(font, registry);

export async function screen(spec: ScreenSpec): Promise<{ picture: Picture; game: Game }> {
  (globalThis as { __tl3?: Record<string, unknown> }).__tl3 = { ...(spec.flags ?? {}) };
  const realNow = Date.now;
  const motion = spec.animMs !== undefined;
  const raster = new RasterCanvas(1, 1, masks);
  const game = new Game({
    canvas: raster,
    seed: 'screenshot',
    registry,
    createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1,
    width: spec.width ?? 1920,
    height: spec.height ?? 1080,
    reducedMotion: !motion,
  });
  try {
    if (motion) Date.now = () => spec.animMs as number;
    game.startDisplay(spec.display ?? 'graphics');
    game.changeSettings({ hints: false, graphicsZoom: spec.mapZoom, ...(motion ? { reducedMotion: false } : {}) });
    if (spec.save.startsWith('playground:')) {
      await game.startPlayground(spec.save.slice('playground:'.length) as 'meadow');
      for (let k = 0; k < (spec.seasons ?? 0); k += 1) game.host.playground?.advance('season');
      for (let k = 0; k < (spec.hours ?? 0); k += 1) game.host.playground?.advance('hour');
    } else game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(spec.save))));
    if (spec.setup !== undefined) await spec.setup(game);
    if ((spec.steps ?? 0) > 0) game.host.step(spec.steps as number);
    for (let k = 0; k < (spec.turn ?? 0); k += 1) {
      const press = screenshotKey('C-ArrowRight');
      game.handleKey({ key: press.key, repeat: false, shift: press.shift, ctrl: press.ctrl, alt: false, meta: false });
      renderSettled(game);
    }
    if (spec.centre !== undefined) game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z, true);
    renderSettled(game);
    for (const k of spec.keys ?? []) {
      const press = screenshotKey(k);
      game.handleKey({ key: press.key, repeat: false, shift: press.shift, ctrl: press.ctrl, alt: false, meta: false });
      renderSettled(game);
    }
    if (spec.centre !== undefined) {
      game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z, true);
      renderSettled(game);
    }
    // One more frame at the clock asked for (a settled frame may have drawn others first).
    game.render();
  } finally {
    Date.now = realNow;
  }
  return { picture: raster.picture(), game };
}
