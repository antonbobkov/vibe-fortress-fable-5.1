/**
 * `08` § Pastures and feeding, § Breeding: what a pasture's grass feeds. 08's breeding counts every
 * pasture's feed against the fortress's tame grazers, and the UI's pasture lines say the same numbers.
 */

import type { TileIndex } from '@core/types';
import type { PlantsReader } from '@systems/plants';
import { GRASS_PER_GRAZER, PASTURE_REST_GRASS, SHRUB_GRAZE_WEIGHT } from './constants';

/** A pasture's grass and grazing shrubs, and the grazers they feed. */
export interface PastureGrass {
  readonly grass: number;
  readonly shrubs: number;
  /** `floor((grass + shrubs / SHRUB_GRAZE_WEIGHT) / GRASS_PER_GRAZER)`. */
  readonly supported: number;
}

/** The grass and grazing shrubs on `tiles` and the grazers they feed (none with no plants reader). */
export function pastureGrass(tiles: readonly TileIndex[], plants: PlantsReader | null): PastureGrass {
  if (plants === null) return { grass: 0, shrubs: 0, supported: 0 };
  let grass = 0;
  let shrubs = 0;
  for (const tile of tiles) {
    if (plants.hasGrass(tile)) grass += 1;
    // 08 § Grazing shrubs: a grazable shrub counts as 1 / SHRUB_GRAZE_WEIGHT of a grass tile.
    const def = plants.def(plants.speciesAt(tile));
    if (def?.graze === true && def.kind === 'shrub') shrubs += 1;
  }
  return { grass, shrubs, supported: Math.floor((grass + shrubs / SHRUB_GRAZE_WEIGHT) / GRASS_PER_GRAZER) };
}

/**
 * `08` § Breeding: the grazers `tiles` feed at full grass: its grass and the bare soil waiting for
 * grass (07's `bareSoil`: grazed tiles that regrow), with its grazing shrubs, so a pasture being
 * grazed keeps its count. `bare` is 07's `bareSoil` as a set.
 */
export function pastureGround(tiles: readonly TileIndex[], plants: PlantsReader | null, bare: ReadonlySet<TileIndex>): number {
  if (plants === null) return 0;
  let ground = 0;
  let shrubs = 0;
  for (const tile of tiles) {
    if (plants.hasGrass(tile) || bare.has(tile)) ground += 1;
    const def = plants.def(plants.speciesAt(tile));
    if (def?.graze === true && def.kind === 'shrub') shrubs += 1;
  }
  return Math.floor((ground + shrubs / SHRUB_GRAZE_WEIGHT) / GRASS_PER_GRAZER);
}

/**
 * `08` § Pastures and feeding, *Resting*: the grass (with its grazing shrubs, as in its capacity) a
 * pasture holds again before its grazers that are out go back to it: `PASTURE_REST_GRASS` a grazer
 * assigned, but no more than half its ground (`pastureGround`'s tiles), so a pasture too small for its
 * grazers still takes them back.
 */
export function restMark(grazers: number, groundTiles: number): number {
  return Math.min(grazers * PASTURE_REST_GRASS, Math.floor(groundTiles / 2));
}

/** `08` § Pastures and feeding, *Resting*: a pasture's grass, its rest mark, and whether it is under it. */
export interface PastureRest {
  readonly grass: number;
  readonly mark: number;
  readonly resting: boolean;
}

/** `08` § Breeding: every pasture's feed against the fortress's tame grazers and the young they carry. */
export interface PastureRoom {
  /** What every pasture feeds together at full grass (`pastureGround`). */
  readonly fed: number;
  /** The fortress's tame grazers, young included (not a caravan's). */
  readonly grazers: number;
  /** Pregnant tame grazers: a young each, on its way. */
  readonly carried: number;
}

/** No grazer is conceived while the grazers and the young they carry are as many as the pastures feed. */
export function pastureFull(room: PastureRoom): boolean {
  return room.grazers + room.carried >= room.fed;
}
