/**
 * `03` § The lanternwood grove: what the second cavern has and the first never does, a stand of trees
 * that shine. It is made of trees the cavern already has, on the tick the cavern is first seen (or, in a
 * save whose second cavern was seen before there were groves, at the next hour), so no map generates
 * otherwise. Also `03` § Discovery, the word at the brink: whether a tile is a cavern's own floor.
 */
import { CAVERN_2_Z_MAX, CAVERN_3_Z_MAX } from '@core/constants';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { BRINK_OPEN, BRINK_WILD, GROVE_FAR, GROVE_REACH, GROVE_TREES, GROVE_TREES_MIN } from './constants';

/** The wood, and the tree, of the grove (`plants.md` § Trees, `materials.md` § Wood). */
export const LANTERNWOOD = 'lanternwood';

/** The cavern with a grove. */
export const GROVE_CAVERN = 2;

/**
 * The trees a grove is made of, ascending: round the tree of the second cavern with the most others within
 * `GROVE_REACH` on its level, `GROVE_FAR` tiles or more from `from` (the breach; -1: anywhere) when one so far
 * has `GROVE_TREES_MIN`; the nearest `GROVE_TREES`. Only trees the player has seen, in the cavern as `cavernOf` has it. Empty when the cavern's
 * trees stand too thin anywhere.
 */
export function groveTiles(map: Map3D, from: TileIndex, cavernOf: (i: TileIndex) => number): TileIndex[] {
  const trees: TileIndex[] = [];
  const level = map.w * map.h;
  // Its ground lies a level or more under its band (`cavernOver`).
  for (let i = CAVERN_3_Z_MAX * level; i < (CAVERN_2_Z_MAX + 1) * level; i += 1) {
    if (map.kindAt(i) === TileKind.Tree && map.hasFlag(i, TileFlag.Discovered) && cavernOf(i) === GROVE_CAVERN) trees.push(i);
  }
  const gap = (a: TileIndex, b: TileIndex): number => Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
  const round = (at: TileIndex): TileIndex[] => trees.filter((t) => map.zOf(t) === map.zOf(at) && gap(t, at) <= GROVE_REACH);
  const best = (of: readonly TileIndex[]): TileIndex[] => {
    let most: TileIndex[] = [];
    let centre: TileIndex = -1;
    for (const t of of) {
      const near = round(t);
      if (near.length <= most.length) continue;
      most = near;
      centre = t;
    }
    return most.length < GROVE_TREES_MIN ? [] : most.sort((a, b) => gap(a, centre) - gap(b, centre) || a - b).slice(0, GROVE_TREES).sort((a, b) => a - b);
  };
  const far = from < 0 ? [] : best(trees.filter((t) => gap(t, from) >= GROVE_FAR));
  return far.length > 0 ? far : best(trees);
}

/**
 * `03` § Discovery, the word at the brink: a cavern's own floor, not a gallery dug at its depth: a bare floor
 * with `BRINK_OPEN` of its eight neighbours open, and moss, a plant or water within `BRINK_WILD` tiles.
 */
export function cavernFloor(map: Map3D, i: TileIndex): boolean {
  if (map.kindAt(i) !== TileKind.Floor || map.hasFlag(i, TileFlag.Constructed) || map.hasFlag(i, TileFlag.Smoothed)) return false;
  let open = 0;
  let wild = false;
  for (let dy = -BRINK_WILD; dy <= BRINK_WILD; dy += 1) {
    for (let dx = -BRINK_WILD; dx <= BRINK_WILD; dx += 1) {
      const n = map.offset(i, dx, dy, 0);
      if (n < 0 || n === i) continue;
      const kind = map.kindAt(n);
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && kind !== TileKind.Wall && kind !== TileKind.Boulder && kind !== TileKind.Fortification) open += 1;
      if (map.hasFlag(n, TileFlag.Grass) || kind === TileKind.Tree || kind === TileKind.Shrub || map.fluidLevelAt(n) > 0) wild = true;
    }
  }
  return wild && open >= BRINK_OPEN;
}
