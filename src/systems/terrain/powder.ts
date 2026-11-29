/**
 * The hazards of powder: `02-systems/03-terrain-and-mining.md` § Blasting, the hazards. Water spoils
 * it, and fire and heat set it off, by one set of rules read from `./constants`: a bag, a keg and a
 * packed charge alike, the fortress's and (later) a hostile powder crew's. 13 applies them to the
 * powder and kegs lying, stored or carried (its items tick), 03 to the charges packed and waiting;
 * 24's stockpile panel and its hint read {@link nearFire} for the warning.
 *
 * A fire is a burning tile (05) or the footprint of a built building tagged `fire` (a forge, a
 * furnace, a kitchen's hearth: `workshops-and-recipes.md` § Workshops). Heat is 05's temperature.
 */

import { TileFlag, type Map3D } from '@core/map3d';
import type { ReaderSetLike as ReaderSet } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { POWDER_FIRE_RADIUS, POWDER_IGNITE_C, POWDER_WET_CARRY_LEVEL } from './constants';

/** The building tag of a fire's building (`workshops-and-recipes.md` § Workshops, `buildings-and-furniture.md`). */
export const FIRE_BUILDING_TAG = 'fire';

interface FireReaders {
  /** 05: the burning tiles, and a tile's temperature. */
  burningTiles?(): TileIndex[];
  temperatureAt?(i: TileIndex): number;
}

interface FireBuildings {
  byTag(tag: string): EntityId[];
  get(id: EntityId): { readonly state: string; readonly footprint: readonly TileIndex[] } | undefined;
}

/**
 * Every tile of a fire, ascending: the burning tiles and the footprints of the built buildings
 * tagged `fire`. Asked once a pass, so a stack of kegs looks at the same fires.
 */
export function fireTiles(readers: ReaderSet): TileIndex[] {
  const out = new Set<TileIndex>();
  if (readers.has('05')) for (const t of readers.of<FireReaders>('05').burningTiles?.() ?? []) out.add(t);
  if (readers.has('14')) {
    const b = readers.of<FireBuildings>('14');
    for (const id of b.byTag(FIRE_BUILDING_TAG)) {
      const view = b.get(id);
      if (view?.state === 'built') for (const t of view.footprint) out.add(t);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** The map as {@link nearFire} reads it: 03's own map or a reader's. */
export interface FireMap {
  unpack(i: TileIndex): { x: number; y: number; z: number };
  inBounds(x: number, y: number, z: number): boolean;
  flagsAt(i: TileIndex): number;
}

/** Whether a fire lies within `POWDER_FIRE_RADIUS` of the tile (Chebyshev on its level, and the levels above and below). */
export function nearFire(map: FireMap, tile: TileIndex, fires: readonly TileIndex[]): boolean {
  if (tile < 0) return false;
  const { x, y, z } = map.unpack(tile);
  if (!map.inBounds(x, y, z)) return false;
  if ((map.flagsAt(tile) & TileFlag.Burning) !== 0) return true;
  for (const f of fires) {
    const p = map.unpack(f);
    if (Math.abs(p.z - z) <= 1 && Math.abs(p.x - x) <= POWDER_FIRE_RADIUS && Math.abs(p.y - y) <= POWDER_FIRE_RADIUS) return true;
  }
  return false;
}

/** Whether the tile is at `POWDER_IGNITE_C` or hotter (05's temperature: beside magma). */
export function tooHot(readers: ReaderSet, tile: TileIndex): boolean {
  if (!readers.has('05')) return false;
  const temp = readers.of<FireReaders>('05').temperatureAt?.(tile);
  return temp !== undefined && temp >= POWDER_IGNITE_C;
}

/** § Blasting, the hazards: powder on this tile goes off (a fire near it, or the heat). */
export function powderIgnitesAt(readers: ReaderSet, map: Map3D, tile: TileIndex, fires: readonly TileIndex[]): boolean {
  return nearFire(map, tile, fires) || tooHot(readers, tile);
}

/**
 * § Blasting, the hazards: powder on this tile is wet. Lying (or in a container), any water on its
 * tile; carried, water of `POWDER_WET_CARRY_LEVEL` or more on its carrier's; a bag of powder, not a
 * keg, also on ground the rain has wet (06's `wet` flag).
 */
export function powderWetAt(readers: ReaderSet, map: Map3D, tile: TileIndex, keg: boolean, carried: boolean): boolean {
  if (!map.validIndex(tile)) return false;
  const level = readers.has('04') ? readers.of<{ levelAt(i: TileIndex): number; typeAt(i: TileIndex): string }>('04') : null;
  if (level !== null && level.typeAt(tile) === 'water' && level.levelAt(tile) >= (carried ? POWDER_WET_CARRY_LEVEL : 1)) return true;
  return !keg && map.hasFlag(tile, TileFlag.Wet);
}

/** § Blasting, the hazards: a charge drowns when water stands on its face's level within 1 tile of the face (the packer's side too). */
export function chargeDrowned(readers: ReaderSet, map: Map3D, face: TileIndex): boolean {
  if (!map.validIndex(face) || !readers.has('04')) return false;
  const fluids = readers.of<{ levelAt(i: TileIndex): number; typeAt(i: TileIndex): string }>('04');
  const x = map.xOf(face);
  const y = map.yOf(face);
  const z = map.zOf(face);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const t = map.index(x + dx, y + dy, z);
      if (fluids.typeAt(t) === 'water' && fluids.levelAt(t) >= 1) return true;
    }
  }
  return false;
}
