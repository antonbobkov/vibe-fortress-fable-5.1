/**
 * The look mock-ups' scenes and options (not for master): each scene a `ScreenSpec`, each task's
 * options the switches `patches.mjs` reads. Nothing here changes the game.
 */

import type { Game } from '@app/game';
import { ISO_FLASH_FRAME, ISO_FRAME_MS, ISO_STORM_SLOT } from '@render/constants';
import { stormStrikes } from '@render/iso/layers/weather';
import type { ScreenSpec } from './screens';
import * as h from './hooks';

const DIR = 'test/mockups/t-look-3';
export const SPRING = `${DIR}/pt16-spring26.deepholm`;
export const AUTUMN = `${DIR}/pt16-autumn.deepholm`;
export const WINTER = `${DIR}/pt16-winter.deepholm`;

/** A clock on a stroke frame of a slot the storm strikes in, and the frame before. */
function strokeMs(): number {
  let slot = 40;
  while (!stormStrikes(slot)) slot += 1;
  return (slot * ISO_STORM_SLOT + ISO_FLASH_FRAME) * ISO_FRAME_MS;
}
export const STROKE = strokeMs();

type Host = { game: { world: { scheduler: { byId(id: string): unknown } }; tick: number; map: unknown } };
const hostOf = (game: Game): Host => game.host as unknown as Host;

/** The weather held at `storm`, and a few ticks so the rain is on the ground. */
function storm(game: Game): void {
  const h = hostOf(game).game;
  (h.world.scheduler.byId('06') as { force(s: string, t: number): void }).force('storm', h.tick);
  game.host.step(2);
}

/** T-1304: a lantern and a burning tree on the meadow, by night. */
async function campAtNight(game: Game): Promise<void> {
  const h = hostOf(game).game;
  const map = game.host.readers.map;
  const pg = game.host.playground as unknown as { start(): { x: number; y: number; z: number } };
  const at = pg.start();
  const weather = h.world.scheduler.byId('06') as { force(s: string, t: number): void };
  weather.force('clear', h.tick);
  game.host.submit({ type: 'PlaceBuilding', buildingType: 'lantern', origin: map.index(at.x + 4, at.y - 3, at.z), orientation: 0, materialChoice: 0, priority: 4 } as never);
  const fire = (h.world.scheduler.byId('05') as { fire: { burnableTile(i: number): boolean; pendingIgnite: Set<number> } }).fire;
  for (let r = 0; r < 12; r += 1) {
    let lit = false;
    for (let dy = -r; dy <= r && !lit; dy += 1) for (let dx = -r; dx <= r && !lit; dx += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const i = map.index(at.x - 3 + dx, at.y + 3 + dy, at.z);
      if (fire.burnableTile(i)) {
        fire.pendingIgnite.add(i);
        lit = true;
      }
    }
    if (lit) break;
  }
  game.host.step(3);
}

export const SCENES: Record<string, ScreenSpec> = {
  'T1287-magma1': { save: 'playground:rock', centre: { x: 48, y: 47, z: 3 }, mapZoom: 1 },
  'T1287-magma2': { save: 'playground:rock', centre: { x: 48, y: 47, z: 3 }, mapZoom: 2 },
  'T1287-magma3': { save: 'playground:rock', centre: { x: 48, y: 47, z: 3 }, mapZoom: 3 },
  'T1288-before': { save: SPRING, centre: { x: 18, y: 12, z: 32 }, mapZoom: 2, setup: storm, animMs: STROKE - ISO_FRAME_MS },
  'T1288-flash': { save: SPRING, centre: { x: 18, y: 12, z: 32 }, mapZoom: 2, setup: storm, animMs: STROKE },
  'T1289-west': { save: SPRING, centre: { x: 4, y: 20, z: 32 }, mapZoom: 2, turn: 0 },
  'T1289-south': { save: SPRING, centre: { x: 23, y: 44, z: 32 }, mapZoom: 2, turn: 1 },
  'T1289-south3': { save: SPRING, centre: { x: 23, y: 44, z: 32 }, mapZoom: 2, turn: 3 },
  'T1289-se': { save: SPRING, centre: { x: 23, y: 44, z: 32 }, mapZoom: 2, turn: 0 },
  'T1289-nw': { save: SPRING, centre: { x: 3, y: 20, z: 32 }, mapZoom: 2, turn: 2 },
  'T1304-camp2': { save: 'playground:meadow', hours: 22, mapZoom: 2, setup: campAtNight },
  'T1304-camp3': { save: 'playground:meadow', hours: 22, mapZoom: 3, setup: campAtNight },
  'T1305-winter': { save: WINTER, centre: { x: 24, y: 24, z: 32 }, mapZoom: 2 },
};

export const OPTIONS: Record<string, Record<string, Record<string, unknown>>> = {
  T1287: { now: {}, A: { magma: h.magmaTop('A') }, B: { magma: h.magmaTop('A1') }, C: { magma: h.magmaTop('C2') } },
  T1288: { now: {} },
  T1289: { now: {} },
  T1304: { now: {}, A: { lift: h.lift('A') }, B: { lift: h.lift('B') } },
  T1305: { now: {} },
};
