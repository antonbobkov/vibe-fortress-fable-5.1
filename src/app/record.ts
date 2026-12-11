/**
 * Clips of the graphical map without a browser (`tooling.md` § Clips): a game played some ticks,
 * the map drawn every few ticks at a camera by the iso renderer through the raster backend, the
 * frames encoded as an animated PNG by `apng.ts`.
 *
 * Unlike {@link isoMapPicture}'s still, a clip plays with motion: one renderer keeps its
 * presentation memory across the frames and hears the game's events as the game's map painter
 * does, and the presentation clock is the clip's own (a frame every `1000 / fps` ms), so tweens,
 * casts, blows, missiles, lightning and flames play as they would on screen at the speed the
 * clip's ticks a frame make.
 *
 * Nothing here touches the file system.
 */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { Registry } from '@core/registry';
import { FLUID_ANIM_MS } from '@render/constants';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import type { HeadlessGame } from './headless';
import { rasterPicture, type Picture } from './screenshot';

/** What a clip records. */
export interface ClipOptions {
  /** Ticks played over the clip. */
  readonly ticks: number;
  /** Ticks a frame. */
  readonly every: number;
  /** Frames a second: the presentation clock moves `1000 / fps` ms a frame. */
  readonly fps: number;
  /** The camera: a level of `ISO_ZOOM_LEVELS`, quarter turns clockwise, the picture's size in px. */
  readonly zoom: number;
  readonly turn: number;
  readonly w: number;
  readonly h: number;
  /** The tile the camera is centred on, or a creature it follows (its place each frame). */
  readonly centre?: { readonly x: number; readonly y: number; readonly z: number };
  readonly follow?: EntityId;
  /** Frames between quarter turns of the camera (none when absent). */
  readonly spin?: number;
  /** The presentation clock at the first frame, ms. */
  readonly startMs?: number;
  /** Called before each tick with the clip's tick (0 first): a scene's scripted events (`clip-scenes.ts`). */
  readonly beforeTick?: (t: number) => void;
}

/**
 * The creature a `--follow` names: an entity id, or the first creature (by id) whose name contains
 * the text, or whose species id is it; undefined when none.
 */
export function findCreature(game: HeadlessGame, spec: string): EntityId | undefined {
  const e = game.world.entities;
  if (/^\d+$/.test(spec)) {
    const id = Number(spec) as EntityId;
    return e.alive(id) && e.has(id, C.Creature) ? id : undefined;
  }
  const species = game.registry.table('creatures');
  const want = spec.toLowerCase();
  const ids = e.with(C.Creature, C.Position).sort((a, b) => a - b);
  for (const id of ids) {
    const c = e.get(id, C.Creature);
    if (c === undefined) continue;
    if (c.name.toLowerCase().includes(want) || species.idOf(c.species) === spec) return id;
  }
  return undefined;
}

/**
 * Play the game `options.ticks` ticks and draw a frame before the first tick and after every
 * `options.every`; `onFrame` hears each as it is drawn.
 */
export function recordClip(game: HeadlessGame, registry: Registry, atlas: SpriteAtlas, options: ClipOptions, onFrame?: (frame: Picture, k: number) => void): Picture[] {
  const palette = new Palette(registry);
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const backend = new RasterBackend(atlas);
  const camera = new IsoCamera(game.map);
  camera.resize(options.w, options.h);
  camera.zoom = options.zoom;
  camera.turnBy(toTurn(options.turn));
  const frameMs = 1000 / options.fps;
  let clock = options.startMs ?? 1_000_000;
  const animFrame = (): number => Math.floor(clock / FLUID_ANIM_MS);
  const pending: GameEvent[] = [];
  const unsubscribe = game.world.onEvents((events) => {
    pending.push(...events);
  });
  const frames: Picture[] = [];
  const place = (): void => {
    if (options.follow !== undefined) {
      const at = game.world.entities.get(options.follow, C.Position);
      if (at !== undefined) camera.centreOn(at.x, at.y, at.z);
    } else if (options.centre !== undefined) camera.centreOn(options.centre.x, options.centre.y, options.centre.z);
  };
  const draw = (): void => {
    place();
    // The followed creature is Look's, silhouetted wherever it is hidden.
    const marks = options.follow === undefined ? [] : [{ kind: 'focus', id: options.follow } as const];
    const list = renderer.build({ readers: game.world.readers, view: { animFrame: animFrame(), reducedMotion: false }, camera, marks, animMs: clock });
    const picture = rasterPicture(backend.draw(list));
    frames.push(picture);
    onFrame?.(picture, frames.length - 1);
  };
  try {
    draw();
    const count = Math.floor(options.ticks / options.every);
    for (let k = 1; k <= count; k += 1) {
      for (let t = 0; t < options.every; t += 1) {
        options.beforeTick?.((k - 1) * options.every + t);
        game.step(1);
        if (pending.length > 0) renderer.onEvents(pending.splice(0), animFrame());
      }
      clock += frameMs;
      if (options.spin !== undefined && k % options.spin === 0) camera.turnBy(1);
      draw();
    }
  } finally {
    unsubscribe();
  }
  return frames;
}
