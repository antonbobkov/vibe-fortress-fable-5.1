/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code, not for master */
/**
 * T-1361 mock-ups (not for master): a new fortress embarked on a site of seed `deep-8980-1`
 * (play-test 26's world) with the option's hooks installed, drawn as a whole game on a raster
 * canvas at 1920 x 1080, in graphics mode or in glyphs, as the browser draws it.
 */
import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { generate } from '@systems/worldgen';
import { TileFlag } from '@core/map3d';
import { install, type LookFlags } from './options';

const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const masks = fontMasksByChar(font, registry);
let world: ReturnType<typeof generate> | null = null;

export interface ShotSpec {
  readonly site: string;
  readonly display: 'graphics' | 'glyphs';
  readonly flags: LookFlags;
  readonly mapZoom?: number;
  readonly steps?: number;
  readonly centre?: { readonly x: number; readonly y: number; readonly z: number };
}

export async function shot(spec: ShotSpec): Promise<{ picture: Picture; game: Game; info: Record<string, unknown> }> {
  install(spec.flags);
  world ??= generate('deep-8980-1', WORLD_SIZE_STANDARD, registry);
  const region = world.regions.find((r) => r.name === spec.site);
  if (region === undefined) throw new Error(`no site ${spec.site}`);
  const raster = new RasterCanvas(1, 1, masks);
  const game = new Game({
    canvas: raster,
    seed: 'deep-8980-1',
    registry,
    createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1,
    width: 1920,
    height: 1080,
    reducedMotion: true,
  });
  if (spec.display === 'graphics') game.startDisplay('graphics');
  game.changeSettings({ hints: false, ...(spec.mapZoom === undefined ? {} : { graphicsZoom: spec.mapZoom }) });
  await game.embarkRegion(world, region.id);
  if ((spec.steps ?? 0) > 0) game.host.step(spec.steps as number);
  if (spec.centre !== undefined) game.centerOn(spec.centre.x, spec.centre.y, spec.centre.z);
  renderSettled(game);
  // Facts of the map for the page: the surface's grass, water and mud tiles.
  const map = game.host.readers.map as any;
  let grass = 0; let water = 0; let mud = 0; let floors = 0;
  for (let y = 0; y < map.h; y += 1) {
    for (let x = 0; x < map.w; x += 1) {
      for (let z = map.d - 1; z >= 0; z -= 1) {
        const i = map.index(x, y, z);
        const kind = map.kindAt(i);
        if (kind === 0) { if (map.fluidLevelAt(i) > 0) { water += 1; break; } continue; }
        if (map.fluidLevelAt(i) > 0) { water += 1; break; }
        floors += 1;
        const f = map.flagsAt(i);
        if ((f & TileFlag.Grass) !== 0) grass += 1;
        if ((f & TileFlag.Mud) !== 0) mud += 1;
        break;
      }
    }
  }
  return { picture: raster.picture(), game, info: { wagon: (game.host as any).headless.arrival?.wagon, region: region.id, biome: region.biome, grass, water, mud, floors } };
}
