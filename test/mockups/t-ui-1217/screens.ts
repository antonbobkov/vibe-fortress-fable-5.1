/**
 * T-1325 and T-1328 look mock-ups (not for master): a whole game drawn on a raster canvas at
 * 1920 x 1080, as the browser draws it, with the options' switches read from `globalThis.__u17`
 * by the source patches in `patches.mjs`. Scenes: a site of a generated world embarked on
 * (`world:<seed>:<region name>`), the New world screen (`front:gen`, optionally generated) and the
 * world map (`front:map`). Nothing here changes the game.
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
  readonly save: string;
  readonly steps?: number;
  readonly centre?: { readonly x: number; readonly y: number; readonly z: number };
  readonly mapZoom?: number;
  readonly keys?: readonly string[];
  /** The pointer left over a map tile (the hover line), after the keys. */
  readonly hover?: { readonly x: number; readonly y: number };
  /** Map drags (a box drawn with a tool), after the keys. */
  readonly drags?: readonly { readonly from: { readonly x: number; readonly y: number }; readonly to: { readonly x: number; readonly y: number } }[];
  readonly flags?: Record<string, unknown>;
  readonly display?: 'graphics' | 'glyphs';
  /** Front screens: generate the world (New world) before the picture. */
  readonly generated?: boolean;
  readonly width?: number;
  readonly height?: number;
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
  (globalThis as { __u17?: Record<string, unknown> }).__u17 = { ...(spec.flags ?? {}) };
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
  game.changeSettings({ hints: false, ...(spec.mapZoom === undefined ? {} : { graphicsZoom: spec.mapZoom }) });
  let info = '';
  if (spec.save.startsWith('world:')) {
    const [, seed, name] = spec.save.split(':') as [string, string, string];
    const world = generate(seed, WORLD_SIZE_STANDARD, registry);
    const region = world.regions.find((r) => (r as unknown as { name?: string }).name === name);
    if (region === undefined) throw new Error(`mock-up: no region ${name}`);
    await game.embarkRegion(world, region.id);
    info = `region ${region.id}`;
  } else if (spec.save.startsWith('front:')) {
    await game.showMainMenu();
    game.openWorldGen();
    const gen = game.topScreen as unknown as { seed: { value: string }; generate(): void; continue(): void; setFocus(f: string): void };
    gen.seed.value = 'deep-9646-1';
    if (spec.generated === true || spec.save === 'front:map') {
      gen.setFocus('size');
      gen.generate();
    }
    if (spec.save === 'front:map') gen.continue();
    renderSettled(game);
  } else throw new Error(`mock-up: ${spec.save}`);
  if ((spec.steps ?? 0) > 0) game.host.step(spec.steps as number);
  if (spec.centre !== undefined) game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z, true);
  renderSettled(game);
  for (const k of spec.keys ?? []) key(game, k);
  const cssOf = (tile: { x: number; y: number }): { x: number; y: number } => {
    const at = game.mapView.screenOf({ x: tile.x, y: tile.y, z: game.ui.z });
    if (at === null) throw new Error(`mock-up: tile ${tile.x},${tile.y} not on screen`);
    return game.cssPx(at.x, at.y + 6);
  };
  const base = { button: 0, shift: false, ctrl: false, alt: false, meta: false };
  for (const d of spec.drags ?? []) {
    const a = cssOf(d.from);
    const b = cssOf(d.to);
    game.pointerDown({ ...base, ...a });
    renderSettled(game);
    game.pointerMove({ ...base, ...b });
    renderSettled(game);
    game.pointerUp({ ...base, ...b });
    renderSettled(game);
  }
  if (spec.hover !== undefined) {
    game.pointerMove({ ...base, ...cssOf(spec.hover) });
    renderSettled(game);
  }
  return { picture: raster.picture(), game, info };
}
