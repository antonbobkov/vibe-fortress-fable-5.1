/**
 * The plain cut (23 § Graphical mode › The cut): everything above the view's level is gone; the
 * view's level is drawn whole; a level below shows where the space above it is open, down to
 * `ISO_LEVELS_BELOW` levels.
 *
 * The cut decides which tiles are drawn and which of a block's faces show. It does not decide
 * what covers what: the draw order (`order.ts`) paints nearer things over farther ones, so the
 * cut only has to leave out what can never be seen.
 *
 * Terms, for a tile `t` on level `k`:
 *
 * - **block**: a wall or a fortification, and every undiscovered tile (drawn as unexplored rock):
 *   a unit cube with a top and the two faces that look at the viewer, `+u` and `+v`;
 * - **see-through**: a discovered open tile (with or without fluid) or a glass floor; a view down
 *   a column passes through it;
 * - **seen**: `k` is the view's level, or every tile above `t` up to the view's level is
 *   see-through. Whatever is in a seen tile (its floor, fluid, building, items, creatures) can show.
 *
 * An undiscovered block of the view's level under a discovered block is drawn as the cut in the
 * material of the block above it (`CUT_UNDER_SEEN`); every other undiscovered block is plain.
 */

import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { ISO_LEVELS_BELOW } from '../constants';
import { worldDelta, type Turn } from './projection';

/** The map the cut reads: a structural slice of `MapReader`. */
export interface CutMap {
  readonly w: number;
  readonly h: number;
  readonly d: number;
  kindAt(i: TileIndex): TileKind;
  flagsAt(i: TileIndex): number;
  fluidAt(i: TileIndex): number;
  isGlass(i: TileIndex): boolean;
  inBounds(x: number, y: number, z: number): boolean;
  index(x: number, y: number, z: number): TileIndex;
}

/** The tile is seen: on the view's level, or open to it above. */
export const CUT_SEEN = 1;
/** The terrain's top is drawn: a block's top on plane `k + 1`, or a floor's surface on plane `k`. */
export const CUT_TOP = 2;
/** A discovered block on the view's level whose tile above is not discovered open air: its top is drawn as the cut (dark, hatched). */
export const CUT_SECTION = 4;
/** A block's `+u` face is drawn. */
export const CUT_U_FACE = 8;
/** A block's `+v` face is drawn. */
export const CUT_V_FACE = 16;
/**
 * The tile is drawn as an unexplored block: it is undiscovered, or it is a block seen only on the
 * map's side below what its column shows known there ({@link IsoCut.knownDownTo}).
 */
export const CUT_UNDISCOVERED = 32;
/** The tile is a block (see the module comment). */
export const CUT_BLOCK = 64;
/**
 * T-1184: an undiscovered block on the view's level whose tile straight above is a discovered block
 * (the body of a hill two levels tall, seen from the level above): it is drawn as the cut in that
 * block's material, as the discovered rock round it is. It reads only the tile above, so it says
 * nothing of the tile itself; `CUT_UNDISCOVERED` stays set (nothing on the tile is drawn).
 */
export const CUT_UNDER_SEEN = 128;

const discovered = (map: CutMap, i: TileIndex): boolean => (map.flagsAt(i) & TileFlag.Discovered) !== 0;

/** The tile straight above `(x, y, k)` when it is a discovered block (a wall or a fortification), else null. */
export function blockAbove(map: CutMap, x: number, y: number, k: number): TileIndex | null {
  if (!map.inBounds(x, y, k + 1)) return null;
  const a = map.index(x, y, k + 1);
  return discovered(map, a) && isBlock(map, a) ? a : null;
}

/** A wall, a fortification or an undiscovered tile: drawn as a cube. */
export function isBlock(map: CutMap, i: TileIndex): boolean {
  if (!discovered(map, i)) return true;
  const k = map.kindAt(i);
  return k === TileKind.Wall || k === TileKind.Fortification;
}

/** A discovered open tile, with or without fluid: what a block's natural top shows under. */
function openAir(map: CutMap, i: TileIndex): boolean {
  return discovered(map, i) && map.kindAt(i) === TileKind.Open;
}

/** A discovered open tile (with or without fluid) or a glass floor: the view down a column passes through it. */
export function isSeeThrough(map: CutMap, i: TileIndex): boolean {
  if (!discovered(map, i)) return false;
  const k = map.kindAt(i);
  return k === TileKind.Open || (k === TileKind.Floor && map.isGlass(i));
}

/** The levels the cut draws for view level `z`, lowest first: `z − ISO_LEVELS_BELOW` (not below 0) to `z`. */
export function levelsDrawn(z: number): { from: number; to: number } {
  return { from: Math.max(0, z - ISO_LEVELS_BELOW), to: z };
}

/** A column of {@link IsoCut}'s known-side cache not worked out yet. */
const UNKNOWN = -2;

/**
 * The cut of one view: its level and turn over a map. `mask` answers per tile; the column test
 * it rests on is cached per column until `setView` is called again (once a frame).
 */
export class IsoCut {
  private z = 0;
  private from = 0;
  private turn: Turn = 0;
  private readonly seenFromCache: Int16Array;
  private readonly knownCache: Int16Array;

  constructor(readonly map: CutMap) {
    this.seenFromCache = new Int16Array(map.w * map.h).fill(-1);
    this.knownCache = new Int16Array(map.w * map.h).fill(UNKNOWN);
  }

  /** Sets the view's level and turn and forgets the cached columns (the map may have changed). */
  setView(z: number, turn: Turn): void {
    this.z = z;
    this.from = levelsDrawn(z).from;
    this.turn = turn;
    this.seenFromCache.fill(-1);
    this.knownCache.fill(UNKNOWN);
  }

  get level(): number {
    return this.z;
  }

  /**
   * The column test: the lowest level of column `(x, y)` that is seen, at least the lowest level
   * drawn. Every level from it to the view's level is seen; the tiles above it are see-through.
   */
  seenFrom(x: number, y: number): number {
    const c = y * this.map.w + x;
    const cached = this.seenFromCache[c] ?? -1;
    if (cached >= 0) return cached;
    let k = this.z;
    while (k > this.from && isSeeThrough(this.map, this.map.index(x, y, k))) k -= 1;
    this.seenFromCache[c] = k;
    return k;
  }

  /** Whether tile `(x, y, k)` is seen (`CUT_SEEN`). */
  seen(x: number, y: number, k: number): boolean {
    return k <= this.z && k >= this.from && this.map.inBounds(x, y, k) && k >= this.seenFrom(x, y);
  }

  /**
   * What the cut draws of tile `(x, y, k)`, as `CUT_*` bits; 0 when nothing of it is drawn (off
   * the map, above the view, below the levels drawn, or hidden by what lies above it).
   */
  mask(x: number, y: number, k: number): number {
    const map = this.map;
    if (k > this.z || k < this.from || !map.inBounds(x, y, k)) return 0;
    const i = map.index(x, y, k);
    const block = isBlock(map, i);
    const known = discovered(map, i);
    let m = 0;
    if (k >= this.seenFrom(x, y)) {
      m |= CUT_SEEN;
      if (block || map.kindAt(i) !== TileKind.Open) m |= CUT_TOP;
      // The tile above counts as open only when discovered: a hidden cave over the rock cuts as the rock does.
      if (block && known && k === this.z && map.inBounds(x, y, k + 1) && !openAir(map, map.index(x, y, k + 1))) m |= CUT_SECTION;
    }
    let buried = false;
    if (block) {
      const u = worldDelta(1, 0, this.turn);
      const v = worldDelta(0, 1, this.turn);
      const uFace = this.faceShows(x + u.dx, y + u.dy, k);
      const vFace = this.faceShows(x + v.dx, y + v.dy, k);
      if (uFace) m |= CUT_U_FACE;
      if (vFace) m |= CUT_V_FACE;
      if (m !== 0) m |= CUT_BLOCK;
      // Seen only on the map's side, below the known ground under the column's top: drawn as the unknown rock there.
      buried = known && (uFace || vFace) && (!uFace || !map.inBounds(x + u.dx, y + u.dy, k)) && (!vFace || !map.inBounds(x + v.dx, y + v.dy, k)) && k < this.knownDownTo(x, y);
    }
    if (buried) m |= CUT_UNDISCOVERED;
    if (m !== 0 && !known) {
      m |= CUT_UNDISCOVERED;
      if ((m & CUT_TOP) !== 0 && k === this.z && blockAbove(map, x, y, k) !== null) m |= CUT_UNDER_SEEN;
    }
    return m;
  }

  /**
   * The lowest level down to which column `(x, y)`'s side shows what is known: from its ground top
   * (the highest block the view shows of it, the one it is seen down to or the one under the floor it
   * is seen down to) down through discovered blocks, to the last before the first tile that is not
   * one. The map's side draws the blocks below it as unknown rock, whatever is known of them, so
   * nothing known floats on the side apart from the ground above it.
   */
  knownDownTo(x: number, y: number): number {
    const c = y * this.map.w + x;
    const cached = this.knownCache[c] ?? UNKNOWN;
    if (cached !== UNKNOWN) return cached;
    const map = this.map;
    const seen = this.seenFrom(x, y);
    let k = isBlock(map, map.index(x, y, seen)) ? seen : seen - 1;
    while (k > this.from) {
      const below = map.index(x, y, k - 1);
      if (!discovered(map, below) || !isBlock(map, below)) break;
      k -= 1;
    }
    this.knownCache[c] = k;
    return k;
  }

  /** A block's face toward `(nx, ny, k)` shows when that tile is no block and is seen, or lies off the map (the map's side). */
  private faceShows(nx: number, ny: number, k: number): boolean {
    const map = this.map;
    if (!map.inBounds(nx, ny, k)) return true;
    return !isBlock(map, map.index(nx, ny, k)) && k >= this.seenFrom(nx, ny);
  }
}
