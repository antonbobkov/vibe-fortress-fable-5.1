/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up probe, not for master */
/**
 * Play-test 21 look mock-ups (t-look-things) (not for master): a save loaded into a whole game drawn on a raster
 * canvas at 1920 x 1080 in graphics mode, as the browser draws it, with the options' switches read
 * from `globalThis.__look` by the source patches in `run.mjs`. Nothing here changes the game.
 */

import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, screenshotKey, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';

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
  /** Jump to the first day of winter (mock-up only). */
  readonly winter?: boolean;
  /** Give the iron stockpile's bars other metals (mock-up only). */
  readonly mix?: boolean;
}

const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const masks = fontMasksByChar(font, registry);
const games = new Map<string, Game>();

export async function screen(spec: ScreenSpec): Promise<{ picture: Picture; hour: number; day: number; game: Game }> {
  (globalThis as { __look?: Record<string, unknown> }).__look = { ...(spec.flags ?? {}) };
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
  if (spec.winter === true) {
    // Mock-up only: the calendar moved to the first day of winter at noon, as the playground's season step does.
    const hg = (game.host as unknown as { game: { world: { calendar: { tick: number; setTick(t: number): void }; scheduler: { byId(id: string): { refresh(): void } | undefined } }; step(n: number): void } }).game;
    const cal = hg.world.calendar;
    const start = (Math.floor(cal.tick / (28 * 4 * 1200)) * 4 + 3) * 28 * 1200 + 12 * 50;
    cal.setTick(start - 1);
    hg.step(1);
    hg.world.scheduler.byId('06')?.refresh();
    hg.step(1);
  }
  if (spec.mix === true) {
    // Mock-up only: the bars of Silverstair's iron stockpile (x 20-22, y 2-5, z 26) given other metals by tile, so the page shows them side by side.
    const hg = (game.host as unknown as { game: { world: { entities: { each(k: string, f: (id: number) => void): void; get(id: number, c: unknown): any } } } }).game;
    const ents = hg.world.entities;
    const mats = registry.table<{ id: string }>('materials');
    const items = registry.table<{ id: string }>('items');
    const bar = items.index('bar');
    const metals = ['iron', 'copper', 'gold', 'steel', 'iron', 'silver', 'bronze', 'iron', 'tin', 'iron', 'copper', 'steel'];
    ents.each('item', (id) => {
      const it = ents.get(id, C.Item);
      const p = ents.get(id, C.Position);
      if (it === undefined || p === undefined || it.type !== bar || p.z !== 26 || p.y < 2 || p.y > 5) return;
      const m = metals[((p.y - 2) * 3 + (p.x - 20)) % metals.length] as string;
      it.material = mats.index(m);
    });
  }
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
