/**
 * The great moments (24 § Announcements and the log): the first sight of a cavern and the midwinter
 * feast. What the first line of a cavern says of it, read from what the breach has just shown, and
 * where the feast is.
 */

import { C } from '@core/components';
import { CAVERN_1_Z_MAX, CAVERN_1_Z_MIN, CAVERN_2_Z_MAX, CAVERN_2_Z_MIN, CAVERN_3_Z_MAX, CAVERN_3_Z_MIN } from '@core/constants';
import { FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { CAVERN_WONDER_SHROOMS } from './constants';

const BANDS: Readonly<Record<number, readonly [number, number]>> = {
  1: [CAVERN_1_Z_MIN, CAVERN_1_Z_MAX], 2: [CAVERN_2_Z_MIN, CAVERN_2_Z_MAX], 3: [CAVERN_3_Z_MIN, CAVERN_3_Z_MAX],
};

/** What a cavern just seen has to show, the rarest first: fire, giant mushrooms, a lake; else only its size. */
export type CavernSight = 'fire' | 'shrooms' | 'lake' | 'dark';

/**
 * What the player sees of a cavern: the discovered tiles of its band and the level under it (the Sea of Fire's
 * surface under the third): any magma; `CAVERN_WONDER_SHROOMS` giant mushrooms or more; any water; none of them.
 */
export function cavernSight(readers: ReaderSet, cavern: number): CavernSight {
  const band = BANDS[cavern];
  if (band === undefined) return 'dark';
  const map = readers.map;
  const level = map.w * map.h;
  let shrooms = 0;
  let water = false;
  for (let i = Math.max(0, band[0] - 1) * level; i < Math.min(map.d, band[1] + 1) * level; i += 1) {
    if ((map.flagsAt(i) & TileFlag.Discovered) === 0) continue;
    const fluid = map.fluidAt(i);
    if ((fluid & FLUID_LEVEL_MASK) !== 0) {
      if ((fluid & FLUID_TYPE_BIT) !== 0) return 'fire';
      water = true;
    } else if (map.kindAt(i) === TileKind.Tree) shrooms += 1;
  }
  return shrooms >= CAVERN_WONDER_SHROOMS ? 'shrooms' : water ? 'lake' : 'dark';
}

/** The string key of a cavern's first line; null for an event that names no cavern (a test's). */
export function wonderKey(readers: ReaderSet, cavern: unknown): string | null {
  if (typeof cavern !== 'number' || BANDS[cavern] === undefined) return null;
  const sight = cavernSight(readers, cavern);
  // The third cavern is the Sea of Fire's, or the warm dark above it.
  return `announce.cavern_wonder.${cavern}.${cavern === 3 && sight !== 'fire' ? 'dark' : sight}`;
}

/** Where the feast is: the seat in the middle of those its guests go to, on the level most of them are on; with none, the hearth. */
export function feastTile(readers: ReaderSet): TileIndex | undefined {
  const map = readers.map;
  const levels = new Map<number, TileIndex[]>();
  for (const id of readers.entities.with(C.Brain)) {
    const brain = readers.entities.get(id, C.Brain);
    if (brain?.activity !== 'feast' || brain.targetTile < 0) continue;
    const z = map.unpack(brain.targetTile).z;
    levels.set(z, [...(levels.get(z) ?? []), brain.targetTile]);
  }
  const seats = Array.from(levels.values()).sort((a, b) => b.length - a.length)[0];
  if (seats === undefined) {
    if (!readers.has('14')) return undefined;
    const buildings = readers.of<BuildingsReader>('14');
    return buildings.get(buildings.hearth())?.footprint[0];
  }
  const at = seats.map((t) => map.unpack(t));
  const x = at.reduce((n, p) => n + p.x, 0) / at.length;
  const y = at.reduce((n, p) => n + p.y, 0) / at.length;
  const far = (k: number): number => Math.abs((at[k] as { x: number }).x - x) + Math.abs((at[k] as { y: number }).y - y);
  return seats[seats.map((_, k) => k).sort((a, b) => far(a) - far(b))[0] as number];
}
