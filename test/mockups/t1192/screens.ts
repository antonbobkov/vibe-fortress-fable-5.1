/**
 * The T-1192 mock-ups' screens: `played-halls` loaded into a whole game drawn on a raster canvas at
 * a window and Interface size, in glyph or graphics mode, with a surface farm plot's panel open and
 * the current season's crop list open. `run.mjs`'s transforms draw the option (`overlay.ts`).
 * Mock-up code: nothing here is wired into the game.
 */

import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { gameGlyphMasks, rasterize, renderSettled, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import type { PlantsReader } from '@systems/plants';
import type { Surface } from '@ui/surface';
import { cropOptions, drawHover, mixedSeason, type MockOption, type Option } from './overlay';

export const SAVE = process.env.MOCKUP_SAVE ?? 'test/fixtures/played-halls.deepholm';

export interface ScreenSpec {
  readonly display: 'glyphs' | 'graphics';
  readonly width: number;
  readonly height: number;
  readonly zoom: number;
}

export interface ScreenShot {
  readonly picture: Picture;
  readonly cellPx: number;
  readonly cols: number;
  readonly rows: number;
  readonly sidebar: { col: number; row: number; cols: number; rows: number } | null;
  readonly lines: readonly string[];
  readonly plot: string;
  readonly season: number;
}

let chosenSeason = 0;
export function season(): number { return chosenSeason; }

let font: Uint8Array | null = null;

export async function shot(option: Option, spec: ScreenSpec): Promise<ScreenShot> {
  const registry = contentRegistry();
  let game: Game | null = null;
  (globalThis as { __t1192?: unknown }).__t1192 = {
    options: (options: MockOption[], _ctx: unknown, zone: Parameters<typeof cropOptions>[4], season: number, menu: { highlighted: number }) => {
      if (game === null) return options;
      const kind = game.host.readers.of<PlantsReader>('07').plotKind(zone.id);
      return cropOptions(option, options, game.host.readers, registry, zone, season, menu, kind);
    },
    after: (s: Surface) => drawHover(s),
  };
  font ??= new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
  const masks = fontMasksByChar(font, registry);
  const raster = new RasterCanvas(1, 1, masks);
  game = new Game({
    canvas: raster, seed: 'screenshot', registry, createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1, width: spec.width, height: spec.height, reducedMotion: true,
  });
  if (spec.display === 'graphics') game.startDisplay('graphics');
  game.changeSettings({ hints: false, ...(spec.display === 'graphics' ? { zoom: spec.zoom } : {}) });
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(SAVE))));
  renderSettled(game);
  const readers = game.host.readers;
  const plants = readers.of<PlantsReader>('07');
  const b = readers.of<BuildingsReader>('14');
  const plots = b.zonesOfType('farm_plot');
  const id = plots.find((z) => plants.plotKind(z) === 'surface') ?? plots[0];
  if (id === undefined) throw new Error('mock-up: no farm plot');
  const fortress = game.fortress as unknown as { openZone(id: number): void; zones: { farmSeason: number; farmMenus: { open: boolean; highlighted: number }[]; farmOptions(ctx: unknown): { id: string }[] }; ctx: unknown };
  fortress.openZone(id);
  const zone = b.zone(id);
  const middle = zone?.tiles[Math.floor(zone.tiles.length / 2)];
  if (middle !== undefined) {
    const map = readers.map;
    const level = map.w * map.h;
    game.centerOn(middle % map.w, Math.floor((middle % level) / map.w), Math.floor(middle / level));
  }
  renderSettled(game);
  const zoneView = b.zone(id);
  if (zoneView === undefined) throw new Error('mock-up: no zone');
  const season = mixedSeason(readers, registry, zoneView, plants.plotKind(id), fortress.zones.farmOptions(fortress.ctx));
  fortress.zones.farmSeason = season;
  chosenSeason = season;
  const menu = fortress.zones.farmMenus[season];
  if (menu !== undefined) menu.open = true;
  renderSettled(game);
  const surface = game.uiSurface as Surface;
  const cells = game.cellBuffer();
  if (cells === null) throw new Error('mock-up: no screen');
  const picture = spec.display === 'graphics' ? raster.picture() : rasterize(cells, gameGlyphMasks(font, registry), 2);
  return {
    picture,
    cellPx: spec.display === 'graphics' ? game.atlas.cellPx : 16,
    cols: cells.cols,
    rows: cells.rows,
    sidebar: game.compositor.layout.sidebar,
    lines: surface.lines(),
    season,
    plot: `${plants.plotKind(id)} plot #${id}, ${zone?.tiles.length ?? 0} tiles, ${plots.length} plots in all`,
  };
}
