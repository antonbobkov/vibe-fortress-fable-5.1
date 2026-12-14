/**
 * The mock-ups' pictures, drawn by the game: a save loaded headless, played `skip` ticks (to the
 * hour wanted), then drawn by the iso renderer through the raster backend (`src/app/record.ts`)
 * with whatever the server's transforms (`look.mjs`) changed. Mock-up code: nothing here changes
 * the game.
 */

import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { recordClip } from '@app/record';
import { gameGlyphMasks, isoSpriteAtlas, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import type { SpriteAtlas } from '@render/sprites/atlas';

export interface StillSpec {
  readonly file: string;
  /** Ticks played after the load, before the picture. */
  readonly skip: number;
  /** The tile the camera is centred on; null: the wagon. */
  readonly centre: readonly [number, number, number] | null;
  readonly zoom: number;
  readonly w: number;
  readonly h: number;
  /** Ticks drawn after `skip` (the last frame is the still); default 2. */
  readonly ticks?: number;
}

const registry = contentRegistry();
let atlas: SpriteAtlas | null = null;

function atlasOf(): SpriteAtlas {
  atlas ??= isoSpriteAtlas(registry, gameGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), registry));
  return atlas;
}

/** One still of a scene, and the hour it shows. */
export async function still(spec: StillSpec): Promise<{ picture: Picture; hour: number }> {
  const { game } = await loadGame(new Uint8Array(readFileSync(spec.file)), { registry, now: () => 0 });
  if (spec.skip > 0) game.step(spec.skip);
  const w = game.arrival?.wagon;
  const c = spec.centre ?? [w?.x ?? 0, w?.y ?? 0, w?.z ?? 0];
  const frames = recordClip(game, registry, atlasOf(), {
    ticks: spec.ticks ?? 2,
    every: 1,
    fps: 10,
    zoom: spec.zoom,
    turn: 0,
    w: spec.w,
    h: spec.h,
    centre: { x: c[0], y: c[1], z: c[2] },
  });
  const hour = (game.world.readers as unknown as { calendar?: { hour: number } }).calendar?.hour ?? -1;
  return { picture: frames[frames.length - 1] as Picture, hour };
}
