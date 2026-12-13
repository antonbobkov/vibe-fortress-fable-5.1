/**
 * The T-1169 mock-ups' screens: a save loaded into a whole game drawn in graphics mode on a raster
 * canvas, as `screenOfSave` draws it, at a window and Interface size, then driven by keys. Mock-up
 * code: nothing here is wired into the game. `run.mjs` loads this module once from the game as it
 * is and once from a server whose transform of `src/ui/panels/orders.ts` draws an option.
 */

import { readFileSync } from 'node:fs';
import type { Rect } from '@render/cellbuffer';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, type Picture } from '@app/screenshot';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { contentRegistry } from '@content/loader';
import type { Surface } from '@ui/surface';
import type { WorkshopsReader } from '@systems/workshops';

/** `played-halls`: a fortress played for years, whose carpenter's workshop has five orders. */
export const SAVE = process.env.MOCKUP_SAVE ?? 'test/fixtures/played-halls.deepholm';
/** The workshop type shown: the first of that type (else the one with the most orders). */
export const WORKSHOP = process.env.MOCKUP_WORKSHOP ?? 'carpenter';

export interface ScreenSpec {
  readonly width: number;
  readonly height: number;
  /** Interface size (the `zoom` setting in graphics mode). */
  readonly zoom: number;
  /** Keys pressed with the workshop's panel open. */
  readonly keys: readonly string[];
}

export interface ScreenShot {
  readonly picture: Picture;
  readonly cellPx: number;
  /** The sidebar's rect, cells, or null. */
  readonly sidebar: Rect | null;
  /** The panel open when the keys were done, and the screen's text (for the notes). */
  readonly panel: string | null;
  readonly lines: readonly string[];
  readonly workshop: string;
  readonly orders: number;
}

let font: Uint8Array | null = null;

/** The first workshop of {@link WORKSHOP}'s type, else the one with the most orders. */
function busiestWorkshop(game: Game): EntityId {
  const readers = game.host.readers;
  const reader = readers.of<WorkshopsReader>('12');
  const ids = readers.entities.with(C.Workshop);
  const typed = ids.find((id) => readers.of<{ get(id: EntityId): { typeId: string } | undefined }>('14').get(id)?.typeId === WORKSHOP);
  if (typed !== undefined) return typed;
  let best: EntityId = 0;
  let most = -1;
  for (const id of ids) {
    const n = reader.ordersOf(id).length;
    if (n > most) { most = n; best = id; }
  }
  if (best === 0) throw new Error('mock-up: the save has no workshop');
  return best;
}

/**
 * The fortress screen of {@link SAVE} at a window size and Interface size, drawn by the game, with
 * the busiest workshop's panel open and `keys` pressed.
 */
export async function open(spec: ScreenSpec): Promise<ScreenShot> {
  // The new order an option's `Enter` remembers (run.mjs) is of this picture only.
  delete (globalThis as { __t1169New?: unknown }).__t1169New;
  const registry = contentRegistry();
  font ??= new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
  const masks = fontMasksByChar(font, registry);
  const raster = new RasterCanvas(1, 1, masks);
  const game = new Game({
    canvas: raster,
    seed: 'screenshot',
    registry,
    createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1,
    width: spec.width,
    height: spec.height,
    reducedMotion: true,
  });
  game.startDisplay('graphics');
  game.changeSettings({ hints: false, zoom: spec.zoom });
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(SAVE))));
  renderSettled(game);
  const reader = game.host.readers.of<WorkshopsReader>('12');
  const id = busiestWorkshop(game);
  game.fortress.openBuilding(id);
  // The workshop in the middle of the map view, as a click on it would leave it.
  const origin = game.host.readers.of<{ get(id: EntityId): { origin: number } | undefined }>('14').get(id)?.origin;
  if (origin !== undefined) {
    const map = game.host.readers.map;
    const level = map.w * map.h;
    game.centerOn(origin % map.w, Math.floor((origin % level) / map.w), Math.floor(origin / level));
  }
  renderSettled(game);
  for (const key of spec.keys) game.handleKey({ key, repeat: false, shift: false, ctrl: false, alt: false, meta: false });
  renderSettled(game);
  const surface = game.uiSurface as Surface;
  const type = game.host.readers.of<{ get(id: EntityId): { typeId: string } | undefined }>('14').get(id)?.typeId ?? '?';
  return {
    picture: raster.picture(),
    cellPx: game.atlas.cellPx,
    sidebar: game.compositor.layout.sidebar,
    panel: game.ui.panel,
    lines: surface.lines(),
    workshop: `${type} #${id}`,
    orders: reader.ordersOf(id).length,
  };
}
