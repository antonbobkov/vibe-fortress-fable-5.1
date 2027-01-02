/**
 * Passability, edges, A* and the path cache.
 *
 * Implements `02-systems/22-pathfinding-and-spatial.md` § Passability, § Costs, § Edges, § A*,
 * § Path cache and § Line of sight, following the pseudo-code of
 * `04-implementation/algorithms/pathfinding-and-connectivity.md` § Passability and cost and § A*.
 *
 * Building-dependent passability is a hook (`TerrainHooks`) that answers "no building here" until
 * 14 buildings arrives in M2, exactly as T-M0-09 prescribes. The same shape carries 03's forbidden
 * set (M1) and 16's hostility test (M6).
 */

import { FLUID_DEEP_LEVEL, FLUID_WADE_LEVEL } from './constants';
import { Connectivity, type ConnectivityGraph } from './connectivity';
import { FluidType, Map3D, TileFlag, TileKind } from './map3d';
import { OpenSet } from './open-set';
import type { RegionGuide } from './region-guide';
import { regionParts } from './region-parts';
import { LOAD_SHEDDING_PATH_DIVISOR } from './performance-constants';
import * as PC from './path-constants';
import type { ChunkIndex, EntityId, MovementClass, TileIndex } from './types';

// ---------- hooks for the parts that belong to later milestones ----------

/**
 * The queries the tile graph delegates to systems that do not exist yet. Every default is the
 * "nothing is there" answer, which is the state M0 actually has.
 */
export interface TerrainHooks {
  /**
   * 14 buildings: `blocksMovementAt(i, cls, faction)` (T-M2-05). The mover's other facts
   * (`opensDoors`, `tame`) ride along for the door rules of T-M2-06 (D-074).
   */
  blocksMovementAt(i: TileIndex, cls: MovementClass, faction: string | undefined, mover?: MoverOptions): boolean;
  /** A door building stands on the tile: +`DOOR_COST_PENALTY`. T-M2-06. */
  doorAt(i: TileIndex): boolean;
  /** A locked hatch removes the stairs edge through its tile, and the ramp edge through a ramp top (D-074). T-M2-06. */
  lockedHatchAt(i: TileIndex): boolean;
  /** Blocks line of sight: a closed door, a raised drawbridge, a closed floodgate. T-M2-06. */
  blocksSightAt(i: TileIndex): boolean;
  /** 03 terrain's forbidden-tile set, which blocks fortress creatures. Arrives with T-M1-07. */
  forbidden(i: TileIndex): boolean;
  /**
   * 03 § Blasting: the charge whose fuse zone holds the tile (a key above 0), or 0. A fuse zone is
   * closed to fortress creatures that are not already inside it, so those inside walk out.
   */
  closedZoneAt(i: TileIndex): number;
  /** Whether any fuse zone is closed now; the movers' zone lookup is skipped while none is. */
  closedZonesActive(): boolean;
  /** 19 § Hearth alert retreat, the line of fire: a hostile shooter in sight can shoot into the tile. */
  underFire(i: TileIndex): boolean;
  /** Whether any tile is in a hostile shooter's line of fire now; the paths' fire cost is skipped while none is. */
  fireActive(): boolean;
  /** 18 § Cavern monsters, Keep out: the ground of the beasts that the hall keeps out of a cavern for, null while there is none. */
  beastGround(): ReadonlySet<TileIndex> | null;
}

export const DEFAULT_TERRAIN_HOOKS: TerrainHooks = Object.freeze({
  blocksMovementAt: (): boolean => false,
  doorAt: (): boolean => false,
  lockedHatchAt: (): boolean => false,
  blocksSightAt: (): boolean => false,
  forbidden: (): boolean => false,
  closedZoneAt: (): number => 0,
  closedZonesActive: (): boolean => false,
  underFire: (): boolean => false,
  fireActive: (): boolean => false,
  beastGround: (): null => null,
});

/** The per-creature facts `passable` needs beyond the movement class. */
export interface MoverOptions {
  /** `'fortress'`, `'wild'`, a `hostile:<civ>` and so on; only `fortress` is restricted. */
  readonly faction?: string | undefined;
  /** The species flag of `03-content/creatures.md`; magma blocks everyone else. */
  readonly magmaSafe?: boolean | undefined;
  /** `Creature.sizeClass`; `size >= WADE_LARGE_SIZE` wades until level 7. */
  readonly size?: number | undefined;
  /** The species flag `O` (`creatures.md`): a hostile that opens doors (14 § Doors and hatches). D-074. */
  readonly opensDoors?: boolean | undefined;
  /** A tame animal (a `Tame` component): a `no_pets` door stops it. D-074. */
  readonly tame?: boolean | undefined;
  /** 03 § Blasting: the fuse zone the mover stands in (its charge's key), which it may walk through and out of. */
  readonly zone?: number | undefined;
  /** 18 § Great beasts: the mover steps only on tiles under the open sky (`outdoor`). */
  readonly openSky?: boolean | undefined;
}

/*
 * The kinds, flags and constants the hot paths read, copied once into module constants: a plain
 * constant is cheaper to read in the inner loops than an imported binding.
 */
const DIAGONAL_COST_NUMERATOR = PC.DIAGONAL_COST_NUMERATOR;
const DOOR_COST_PENALTY = PC.DOOR_COST_PENALTY;
const FIRE_LINE_STEP_COST = PC.FIRE_LINE_STEP_COST;
const FLUID_MAX_LEVEL = PC.FLUID_MAX_LEVEL;
const LOS_MAX = PC.LOS_MAX;
const PATH_CACHE_SIZE = PC.PATH_CACHE_SIZE;
const PATH_CACHE_SPLICE_NODE_LIMIT = PC.PATH_CACHE_SPLICE_NODE_LIMIT;
const PATH_CONCURRENT = PC.PATH_CONCURRENT;
const PATH_NODES_PER_TICK = PC.PATH_NODES_PER_TICK;
const PATH_NODE_LIMIT = PC.PATH_NODE_LIMIT;
const RESTRICTED_COST_MULTIPLIER = PC.RESTRICTED_COST_MULTIPLIER;
const SNOW_MOVE_COST_PERCENT = PC.SNOW_MOVE_COST_PERCENT;
const STEP_COST = PC.STEP_COST;
const WADE_COST_MULTIPLIER = PC.WADE_COST_MULTIPLIER;
const WADE_LARGE_SIZE = PC.WADE_LARGE_SIZE;
const WEB_COST_MULTIPLIER = PC.WEB_COST_MULTIPLIER;
const WEB_STEP_COST = PC.WEB_STEP_COST;
const Z_HEURISTIC_COST = PC.Z_HEURISTIC_COST;
const FLIGHT_CLIMB_EXTRA = PC.FLIGHT_CLIMB_EXTRA;
const FLIGHT_NODE_LIMIT = PC.FLIGHT_NODE_LIMIT;
const FAR_NODE_LIMIT = PC.FAR_NODE_LIMIT;
/** `22` § Far walks: what the guess adds where the labels know no way on: such a tile is opened last. */
const NO_WAY_KNOWN = 1e9;
/** The guess of a far search that has opened nothing yet: any other is less. A search is saved between two ticks, and a save holds no infinity. */
const NOTHING_NEAR = Number.MAX_SAFE_INTEGER;
const SKY_SIGHT_LEVELS = PC.SKY_SIGHT_LEVELS;
const FLIER: MovementClass = 'flier';
/** `22` § A*, *No way out*: the searches kept, and the tiles one must have looked at to be worth keeping. Speed only: no answer depends on them. */
const CLOSED_GROUNDS_KEPT = 8;
const CLOSED_GROUND_MIN_NODES = 500;
const K_BOULDER = TileKind.Boulder;
const K_FORTIFICATION = TileKind.Fortification;
const K_OPEN = TileKind.Open;
const K_RAMP = TileKind.Ramp;
const K_STAIRS_DOWN = TileKind.StairsDown;
const K_STAIRS_UP = TileKind.StairsUp;
const K_STAIRS_UPDOWN = TileKind.StairsUpDown;
const K_TREE = TileKind.Tree;
const K_WALL = TileKind.Wall;
const F_BURNING = TileFlag.Burning;
const F_RESTRICTED = TileFlag.Restricted;
const F_SNOW = TileFlag.Snow;
const F_WEB = TileFlag.Web;
const MAGMA = FluidType.Magma;
const DEEP_LEVEL = FLUID_DEEP_LEVEL;
const WADE_LEVEL = FLUID_WADE_LEVEL;
const MAX_LEVEL = FLUID_MAX_LEVEL;
const LARGE_SIZE = WADE_LARGE_SIZE;

const NO_MOVER: MoverOptions = Object.freeze({});

const FORTRESS = 'fortress';

/** The kinds a diagonal may not cut past and a ramp may lean on. */
export function isSolidObstacle(kind: TileKind): boolean {
  return (
    kind === K_WALL ||
    kind === K_TREE ||
    kind === K_BOULDER ||
    kind === K_FORTIFICATION
  );
}

/** The four cardinal offsets, in the fixed order -x, +x, -y, +y. */
const CARDINALS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** `HORIZONTALS`' offsets apart, for the search's inner loop. */
const HORIZONTAL_DX = Int8Array.of(-1, 0, 1, -1, 1, -1, 0, 1);
const HORIZONTAL_DY = Int8Array.of(-1, -1, -1, 0, 0, 1, 1, 1);

/** The eight horizontal offsets, in ascending (dy, dx) order so edge order is fixed. */
const HORIZONTALS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/**
 * Told each edge: its far tile and step cost, and for an edge on the same level (from `forEachEdgeMemo`) the step's
 * `dx` and `dy`, so the far tile's place is read from the near one's without a division.
 */
export type EdgeSink = (to: TileIndex, stepCost: number, dx?: number, dy?: number) => void;

// ---------- the tile graph ----------

const MEMO_PASSABLE_KNOWN = 1;
const MEMO_PASSABLE = 2;
const MEMO_CORNER_KNOWN = 4;
const MEMO_CORNER = 8;
const MEMO_COST_KNOWN = 16;
/** Whether the tile's vertical edges are known to be none (`MEMO_VERTICAL_NONE` with it) for this class and mover. */
const MEMO_VERTICAL_KNOWN = 32;
const MEMO_VERTICAL_NONE = 64;

/**
 * What the tile graph answered for each tile, for one movement class and mover, while nothing it reads changes (one
 * tick of the path queue): `passable`, `cornerBlocksFor` and `cost`, each asked once a tile. A search asks each tile
 * up to eight times, once from each neighbour it expands. Generation-stamped, so `begin` forgets it all.
 */
export class EdgeMemo {
  /** Read directly by `forEachEdgeMemo` (`known` inline). */
  readonly stamp: Int32Array;
  readonly flags: Uint8Array;
  private readonly costs: Int32Array;
  gen = 0;

  constructor(tiles: number) {
    this.stamp = new Int32Array(tiles);
    this.flags = new Uint8Array(tiles);
    this.costs = new Int32Array(tiles);
  }

  begin(): void {
    this.gen += 1;
  }

  /** The answers known for a tile (the `MEMO_` bits), 0 when none. */
  known(i: TileIndex): number {
    return this.stamp[i] === this.gen ? (this.flags[i] as number) : 0;
  }

  set(i: TileIndex, bits: number): void {
    if (this.stamp[i] !== this.gen) {
      this.stamp[i] = this.gen;
      this.flags[i] = 0;
    }
    this.flags[i] = (this.flags[i] as number) | bits;
  }

  costOf(i: TileIndex): number {
    return this.costs[i] as number;
  }

  setCost(i: TileIndex, cost: number): void {
    this.set(i, MEMO_COST_KNOWN);
    this.costs[i] = cost;
  }
}

/** Passability, cost, edges and line of sight over one `Map3D`. */
export class TileGraph implements ConnectivityGraph {
  readonly map: Map3D;
  hooks: TerrainHooks;

  constructor(map: Map3D, hooks: Partial<TerrainHooks> = {}) {
    this.map = map;
    this.hooks = { ...DEFAULT_TERRAIN_HOOKS, ...hooks };
  }

  /** `passable(i, cls, faction)` of the algorithm document. */
  passable(i: TileIndex, cls: MovementClass, mover: MoverOptions = NO_MOVER): boolean {
    const map = this.map;
    if (!map.validIndex(i)) return false;
    const kind = map.kindAt(i);
    if (
      kind === K_WALL ||
      kind === K_TREE ||
      kind === K_BOULDER ||
      (kind === K_OPEN && cls !== FLIER)
    ) {
      return false;
    }
    // 22 § Flight: a flier is in open air too, but never in rock, a trunk or a boulder, nor a fortification's slit.
    if (kind === K_FORTIFICATION && cls !== 'small') return false;
    if (this.hooks.blocksMovementAt(i, cls, mover.faction, mover)) return false;
    // `22` § Passability lists `burning` and the forbidden set as blocking "all"; they are checked
    // before the class-specific answers so that no class slips past them.
    if (map.hasFlag(i, F_BURNING)) return false;
    if (mover.openSky === true && !map.hasFlag(i, TileFlag.Outdoor)) return false;
    if (mover.faction === FORTRESS && this.hooks.forbidden(i)) return false;
    // 03 § Blasting: a fuse zone is closed to the fortress, except to those already inside it.
    if (mover.faction === FORTRESS) {
      const zone = this.hooks.closedZoneAt(i);
      if (zone !== 0 && zone !== mover.zone) return false;
    }
    // Frozen water is ice (04 § Freezing and thawing: "A frozen river is walkable", 06); D-099.
    const level = map.fluidFrozenAt(i) ? 0 : map.fluidLevelAt(i);
    const magma = map.fluidTypeAt(i) === MAGMA;
    if (magma && level > 0 && mover.magmaSafe !== true) return false;
    if (cls === 'aquatic') return !magma && level >= DEEP_LEVEL;
    if (level >= DEEP_LEVEL && !magma && cls !== 'amphibious') {
      const wades = cls === 'large' && (mover.size ?? 0) >= LARGE_SIZE && level < MAX_LEVEL;
      if (!wades) return false;
    }
    return true;
  }

  /** The kinds {@link passable} refuses to every class but a flier, before it looks at anything else. */
  closedToAll(i: TileIndex): boolean {
    const kind = this.map.kindAt(i);
    return kind === K_WALL || kind === K_TREE || kind === K_BOULDER || kind === K_OPEN;
  }

  /** `cost(i, cls, faction)` of the algorithm document, in the 1000-per-step scale. */
  cost(i: TileIndex, cls: MovementClass, mover: MoverOptions = NO_MOVER): number {
    const map = this.map;
    let c = STEP_COST;
    // 22 § Flight, the aerial costs: water, snow and a restricted tile are nothing to a flier; a web still holds it.
    if (cls === FLIER) return map.hasFlag(i, F_WEB) ? c * WEB_COST_MULTIPLIER : c;
    const level = map.fluidFrozenAt(i) ? 0 : map.fluidLevelAt(i);
    if (level >= 1 && level <= WADE_LEVEL && cls !== 'aquatic') c *= WADE_COST_MULTIPLIER;
    if (map.hasFlag(i, F_SNOW)) c = Math.trunc((c * SNOW_MOVE_COST_PERCENT) / 100);
    if (map.hasFlag(i, F_RESTRICTED) && mover.faction === FORTRESS) {
      c *= RESTRICTED_COST_MULTIPLIER;
    }
    if (map.hasFlag(i, F_WEB)) c *= WEB_COST_MULTIPLIER;
    if (this.hooks.doorAt(i)) c += DOOR_COST_PENALTY;
    return c;
  }

  /** The eight same-level edges, with the no-cutting-corners rule. */
  forEachHorizontalEdge(
    i: TileIndex,
    cls: MovementClass,
    fn: EdgeSink,
    mover: MoverOptions = NO_MOVER,
  ): void {
    this.horizontal(i, cls, fn, mover, true);
  }

  /** The stairs and ramp edges leaving `i`. */
  forEachVerticalEdge(
    i: TileIndex,
    cls: MovementClass,
    fn: EdgeSink,
    mover: MoverOptions = NO_MOVER,
  ): void {
    this.vertical(i, cls, fn, mover, true);
  }

  /**
   * The same edges as {@link forEachVerticalEdge}, without computing their costs (reported as 0):
   * the connectivity labels need only the edges.
   */
  forEachVerticalLink(i: TileIndex, cls: MovementClass, fn: EdgeSink): void {
    this.vertical(i, cls, fn, NO_MOVER, false);
  }

  /** `22` § Connectivity labels: a built door on the tile (the search of `nearestReachable` goes through it). */
  doorAt(i: TileIndex): boolean {
    return this.hooks.doorAt(i);
  }

  /**
   * `22` § Edges: a tile a diagonal step may not cut past for the connectivity labels (no mover): a
   * solid kind, or a building that blocks the class on its tile (a locked door, and any door for
   * `large`; a raised drawbridge, a closed floodgate, an impassable building or tile).
   */
  cornerBlocks(i: TileIndex, cls: MovementClass): boolean {
    return this.cornerBlocksFor(i, cls, NO_MOVER);
  }

  /**
   * `22` § Edges: a tile a diagonal step past it may not cut, for this mover: `wall`, `tree`,
   * `boulder`, `fortification`, or a building that blocks the mover on its own tile (a door it may
   * not pass, a raised drawbridge, a closed floodgate, an impassable building or workshop tile).
   */
  cornerBlocksFor(i: TileIndex, cls: MovementClass, mover: MoverOptions = NO_MOVER): boolean {
    if (isSolidObstacle(this.map.kindAt(i))) return true;
    return this.hooks.blocksMovementAt(i, cls, mover.faction, mover);
  }

  /**
   * `22` § Movement helper: whether a step from `from` to `to`, diagonal on one level, cuts a
   * corner that blocks the mover. Any other step cuts none.
   */
  cutsCorner(from: TileIndex, to: TileIndex, cls: MovementClass, mover: MoverOptions = NO_MOVER): boolean {
    const map = this.map;
    if (!map.validIndex(from) || !map.validIndex(to)) return false;
    const x = map.xOf(from);
    const y = map.yOf(from);
    const z = map.zOf(from);
    const nx = map.xOf(to);
    const ny = map.yOf(to);
    if (map.zOf(to) !== z || Math.abs(nx - x) !== 1 || Math.abs(ny - y) !== 1) return false;
    return this.cornerBlocksFor(map.index(nx, y, z), cls, mover) || this.cornerBlocksFor(map.index(x, ny, z), cls, mover);
  }

  /**
   * Whether a locked hatch shuts the step between two levels, as {@link vertical} leaves such an edge out: the lid
   * lies over the lower of the two tiles, on a stair's upper tile and on the open tile over a ramp.
   */
  lidShuts(from: TileIndex, to: TileIndex): boolean {
    const map = this.map;
    if (!map.validIndex(from) || !map.validIndex(to)) return false;
    const rise = map.zOf(to) - map.zOf(from);
    if (rise === 0) return false;
    const lid = map.above(rise > 0 ? from : to);
    return lid >= 0 && this.hooks.lockedHatchAt(lid);
  }

  private horizontal(i: TileIndex, cls: MovementClass, fn: EdgeSink, mover: MoverOptions, withCost: boolean): void {
    const map = this.map;
    if (!map.validIndex(i)) return;
    const x = map.xOf(i);
    const y = map.yOf(i);
    const z = map.zOf(i);
    // Whether each cardinal neighbour blocks a diagonal past it (-1: not yet asked), in the order -x, +x, -y, +y: each is
    // asked once for the two diagonals beside it.
    let westBlocks = -1;
    let eastBlocks = -1;
    let northBlocks = -1;
    let southBlocks = -1;
    for (let k = 0; k < HORIZONTALS.length; k += 1) {
      const d = HORIZONTALS[k] as readonly [number, number];
      const nx = x + d[0];
      const ny = y + d[1];
      if (!map.inBounds(nx, ny, z)) continue;
      const j = map.index(nx, ny, z);
      if (!this.passable(j, cls, mover)) continue;
      if (d[0] !== 0 && d[1] !== 0) {
        let a: number;
        if (d[0] < 0) {
          if (westBlocks < 0) westBlocks = this.cornerBlocksFor(map.index(nx, y, z), cls, mover) ? 1 : 0;
          a = westBlocks;
        } else {
          if (eastBlocks < 0) eastBlocks = this.cornerBlocksFor(map.index(nx, y, z), cls, mover) ? 1 : 0;
          a = eastBlocks;
        }
        if (a === 1) continue;
        let b: number;
        if (d[1] < 0) {
          if (northBlocks < 0) northBlocks = this.cornerBlocksFor(map.index(x, ny, z), cls, mover) ? 1 : 0;
          b = northBlocks;
        } else {
          if (southBlocks < 0) southBlocks = this.cornerBlocksFor(map.index(x, ny, z), cls, mover) ? 1 : 0;
          b = southBlocks;
        }
        if (b === 1) continue;
        fn(j, withCost ? Math.trunc((this.cost(j, cls, mover) * DIAGONAL_COST_NUMERATOR) / STEP_COST) : 0);
      } else {
        fn(j, withCost ? this.cost(j, cls, mover) : 0);
      }
    }
  }

  /** The vertical edges leaving `i`, given to `fn`; returns how many there were. */
  private vertical(i: TileIndex, cls: MovementClass, fn: EdgeSink, mover: MoverOptions, withCost: boolean): number {
    const map = this.map;
    if (!map.validIndex(i)) return 0;
    let edges = 0;
    const kind = map.kindAt(i);
    // 22 § Flight: a flier rises into the open air above any tile and sinks out of an open one, unless a locked
    // hatch shuts the hole; a floor above is a roof. Stairs and ramps serve it as they serve a walker.
    if (cls === FLIER) {
      const up = map.above(i);
      if (up >= 0 && map.kindAt(up) === K_OPEN && !this.hooks.lockedHatchAt(up) && this.passable(up, cls, mover)) {
        fn(up, withCost ? this.cost(up, cls, mover) + FLIGHT_CLIMB_EXTRA : 0);
        edges += 1;
      }
      const down = kind === K_OPEN ? map.below(i) : -1;
      if (down >= 0 && !this.hooks.lockedHatchAt(i) && this.passable(down, cls, mover)) {
        fn(down, withCost ? this.cost(down, cls, mover) : 0);
        edges += 1;
      }
    }
    // Stairs. `large` creatures cannot use them; ramps are their only vertical route.
    if (cls !== 'large' && (kind === K_STAIRS_UP || kind === K_STAIRS_UPDOWN)) {
      const up = map.above(i);
      if (up >= 0) {
        const k = map.kindAt(up);
        if (
          (k === K_STAIRS_DOWN || k === K_STAIRS_UPDOWN) &&
          this.passable(up, cls, mover) &&
          !this.hooks.lockedHatchAt(up)
        ) {
          fn(up, withCost ? this.cost(up, cls, mover) : 0);
          edges += 1;
        }
      }
    }
    if (cls !== 'large' && (kind === K_STAIRS_DOWN || kind === K_STAIRS_UPDOWN)) {
      const down = map.below(i);
      if (down >= 0) {
        const k = map.kindAt(down);
        if (
          (k === K_STAIRS_UP || k === K_STAIRS_UPDOWN) &&
          this.passable(down, cls, mover) &&
          !this.hooks.lockedHatchAt(i)
        ) {
          fn(down, withCost ? this.cost(down, cls, mover) : 0);
          edges += 1;
        }
      }
    }
    const x = map.xOf(i);
    const y = map.yOf(i);
    const z = map.zOf(i);
    // Up: standing on the ramp, leave over the solid tile it leans on.
    if (kind === K_RAMP) {
      const over = map.above(i);
      if (over >= 0 && map.kindAt(over) === K_OPEN && !this.hooks.lockedHatchAt(over)) {
        for (let k = 0; k < CARDINALS.length; k += 1) {
          const d = CARDINALS[k] as readonly [number, number];
          if (!map.inBounds(x + d[0], y + d[1], z)) continue;
          const w = map.index(x + d[0], y + d[1], z);
          if (!isSolidObstacle(map.kindAt(w))) continue;
          const u = map.above(w);
          if (u < 0 || !this.passable(u, cls, mover)) continue;
          fn(u, withCost ? this.cost(u, cls, mover) : 0);
          edges += 1;
        }
      }
    }
    // Down: the tile below is the solid a ramp on the level below may lean on.
    const below = map.below(i);
    if (below >= 0 && isSolidObstacle(map.kindAt(below))) {
      const bz = z - 1;
      for (let k = 0; k < CARDINALS.length; k += 1) {
        const d = CARDINALS[k] as readonly [number, number];
        if (!map.inBounds(x + d[0], y + d[1], bz)) continue;
        const r = map.index(x + d[0], y + d[1], bz);
        if (map.kindAt(r) !== K_RAMP) continue;
        if (!this.passable(r, cls, mover)) continue;
        const over = map.above(r);
        if (over < 0 || map.kindAt(over) !== K_OPEN || this.hooks.lockedHatchAt(over)) continue;
        fn(r, withCost ? this.cost(r, cls, mover) : 0);
        edges += 1;
      }
    }
    return edges;
  }

  /** Every edge leaving `i`: the eight horizontal ones, then the vertical ones. */
  forEachEdge(i: TileIndex, cls: MovementClass, fn: EdgeSink, mover: MoverOptions = NO_MOVER): void {
    this.forEachHorizontalEdge(i, cls, fn, mover);
    this.forEachVerticalEdge(i, cls, fn, mover);
  }

  /**
   * {@link forEachEdge}, the same edges in the same order at the same costs, with the horizontal neighbours' answers
   * kept in `memo` (begun for this class and mover, while nothing the graph reads changes). Without `withCost` every
   * cost told is 0: a search by the number of steps asks for none.
   */
  forEachEdgeMemo(i: TileIndex, cls: MovementClass, fn: EdgeSink, mover: MoverOptions, memo: EdgeMemo, withCost = true): void {
    const map = this.map;
    if (map.validIndex(i)) {
      const w = map.w;
      const x = map.xOf(i);
      const y = map.yOf(i);
      // A tile off the map's edge has all eight neighbours on its level: each is `i` plus its offset.
      const inside = x > 0 && y > 0 && x < w - 1 && y < map.h - 1;
      const z = inside ? 0 : map.zOf(i);
      // Whether each cardinal neighbour blocks a diagonal past it (-1: not yet asked).
      let westBlocks = -1;
      let eastBlocks = -1;
      let northBlocks = -1;
      let southBlocks = -1;
      const mstamp = memo.stamp;
      const mflags = memo.flags;
      const mgen = memo.gen;
      for (let k = 0; k < 8; k += 1) {
        const dx = HORIZONTAL_DX[k] as number;
        const dy = HORIZONTAL_DY[k] as number;
        let j: TileIndex;
        if (inside) j = i + dy * w + dx;
        else {
          if (!map.inBounds(x + dx, y + dy, z)) continue;
          j = map.index(x + dx, y + dy, z);
        }
        let bits = mstamp[j] === mgen ? (mflags[j] as number) : 0;
        if ((bits & MEMO_PASSABLE_KNOWN) === 0) {
          const pass = this.passable(j, cls, mover);
          memo.set(j, pass ? MEMO_PASSABLE_KNOWN | MEMO_PASSABLE : MEMO_PASSABLE_KNOWN);
          bits = mflags[j] as number;
        }
        if ((bits & MEMO_PASSABLE) === 0) continue;
        if (dx !== 0 && dy !== 0) {
          // The corners beside the diagonal: (x + dx, y) and (x, y + dy).
          if (dx < 0) {
            if (westBlocks < 0) westBlocks = this.memoCorner(i - 1, cls, mover, memo);
            if (westBlocks === 1) continue;
          } else {
            if (eastBlocks < 0) eastBlocks = this.memoCorner(i + 1, cls, mover, memo);
            if (eastBlocks === 1) continue;
          }
          if (dy < 0) {
            if (northBlocks < 0) northBlocks = this.memoCorner(i - w, cls, mover, memo);
            if (northBlocks === 1) continue;
          } else {
            if (southBlocks < 0) southBlocks = this.memoCorner(i + w, cls, mover, memo);
            if (southBlocks === 1) continue;
          }
          fn(j, !withCost ? 0 : Math.trunc((this.memoCost(j, bits, cls, mover, memo) * DIAGONAL_COST_NUMERATOR) / STEP_COST), dx, dy);
        } else {
          fn(j, withCost ? this.memoCost(j, bits, cls, mover, memo) : 0, dx, dy);
        }
      }
      // Most tiles have no stairs or ramp edge: once found to have none, they are not asked again.
      const own = memo.known(i);
      if ((own & MEMO_VERTICAL_KNOWN) !== 0 && (own & MEMO_VERTICAL_NONE) !== 0) return;
      const edges = this.vertical(i, cls, fn, mover, withCost);
      memo.set(i, edges === 0 ? MEMO_VERTICAL_KNOWN | MEMO_VERTICAL_NONE : MEMO_VERTICAL_KNOWN);
      return;
    }
    this.vertical(i, cls, fn, mover, withCost);
  }

  /** `cornerBlocksFor`, kept in the memo: 1 when it blocks, else 0. */
  private memoCorner(i: TileIndex, cls: MovementClass, mover: MoverOptions, memo: EdgeMemo): number {
    const bits = memo.known(i);
    if ((bits & MEMO_CORNER_KNOWN) !== 0) return (bits & MEMO_CORNER) !== 0 ? 1 : 0;
    const blocks = this.cornerBlocksFor(i, cls, mover);
    memo.set(i, blocks ? MEMO_CORNER_KNOWN | MEMO_CORNER : MEMO_CORNER_KNOWN);
    return blocks ? 1 : 0;
  }

  /** `cost`, kept in the memo. */
  private memoCost(i: TileIndex, bits: number, cls: MovementClass, mover: MoverOptions, memo: EdgeMemo): number {
    if ((bits & MEMO_COST_KNOWN) !== 0) return memo.costOf(i);
    const c = this.cost(i, cls, mover);
    memo.setCost(i, c);
    return c;
  }

  /** The edges leaving `i` as a flat `[to, cost, ...]` list; for tests and the inspector. */
  edges(i: TileIndex, cls: MovementClass, mover: MoverOptions = NO_MOVER): [TileIndex, number][] {
    const out: [TileIndex, number][] = [];
    this.forEachEdge(i, cls, (to, stepCost) => out.push([to, stepCost]), mover);
    return out;
  }

  hasEdge(a: TileIndex, b: TileIndex, cls: MovementClass, mover: MoverOptions = NO_MOVER): boolean {
    let found = false;
    this.forEachEdge(
      a,
      cls,
      (to) => {
        if (to === b) found = true;
      },
      mover,
    );
    return found;
  }

  /**
   * `22` § Line of sight: Bresenham on one z-level. The tiles strictly between `a` and `b` are the
   * ones that may block, and the two beside a diagonal step when both do (T-1789); the endpoints never
   * block their own sight line. A constructed glass wall does not block sight.
   */
  lineOfSight(a: TileIndex, b: TileIndex): boolean {
    return this.line(a, b, true);
  }

  /** `22` § Line of sight, `lineOfFire`: the sight line with glass walls blocking, as every wall blocks. */
  lineOfFire(a: TileIndex, b: TileIndex): boolean {
    return this.line(a, b, false);
  }

  /** `22` § Line of sight, the sky: a line between levels, up to a flier in the open air (`skyFoot`). */
  private skyLine(a: TileIndex, b: TileIndex, throughGlass: boolean): boolean {
    const map = this.map;
    const foot = skyFoot(map, a, b);
    if (foot < 0) return false;
    const high = map.zOf(a) > map.zOf(b) ? a : b;
    return foot === high || this.line(foot, high, throughGlass);
  }

  private line(a: TileIndex, b: TileIndex, throughGlass: boolean): boolean {
    const map = this.map;
    if (!map.validIndex(a) || !map.validIndex(b)) return false;
    const z = map.zOf(a);
    if (map.zOf(b) !== z) return this.skyLine(a, b, throughGlass);
    if (a === b) return true;
    let x = map.xOf(a);
    let y = map.yOf(a);
    const x1 = map.xOf(b);
    const y1 = map.yOf(b);
    if (Math.max(Math.abs(x1 - x), Math.abs(y1 - y)) > LOS_MAX) return false;
    const dx = Math.abs(x1 - x);
    const dy = -Math.abs(y1 - y);
    const sx = x < x1 ? 1 : -1;
    const sy = y < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      const e2 = 2 * err;
      const x0 = x;
      const y0 = y;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
      if (x !== x0 && y !== y0 && this.stopsLine(map.index(x, y0, z), a, b, throughGlass) && this.stopsLine(map.index(x0, y, z), a, b, throughGlass)
        && map.kindAt(map.index(x0, y0, z)) !== K_FORTIFICATION && map.kindAt(map.index(x, y, z)) !== K_FORTIFICATION) return false;
      if (x === x1 && y === y1) return true;
      if (this.stopsLine(map.index(x, y, z), a, b, throughGlass)) return false;
    }
  }

  /** Whether the tile `i` stops the line from `a` to `b`. */
  private stopsLine(i: TileIndex, a: TileIndex, b: TileIndex, throughGlass: boolean): boolean {
    const map = this.map;
    const kind = map.kindAt(i);
    if (kind === K_WALL) return !(throughGlass && map.isGlassAt(i)) || this.hooks.blocksSightAt(i);
    if (kind === K_TREE || kind === K_BOULDER || this.hooks.blocksSightAt(i)) return true;
    return kind === K_FORTIFICATION && chebyshevBetween(map, i, a) > 1 && chebyshevBetween(map, i, b) > 1;
  }
}

/**
 * `22` § Line of sight, at arm's length: whether a hand, a tooth or a blade on `a` reaches `b`. On one level, at most one
 * step apart, and not past a corner that two walls close (T-1789): the line of one step diagonally is that corner's rule.
 */
export function atArmsLength(map: Pick<Map3D, 'unpack'>, pathing: Pick<TileGraph, 'lineOfFire'>, a: TileIndex, b: TileIndex): boolean {
  if (a < 0 || b < 0) return false;
  const [p, q] = [map.unpack(a), map.unpack(b)];
  const dx = Math.abs(p.x - q.x);
  const dy = Math.abs(p.y - q.y);
  return p.z === q.z && dx <= 1 && dy <= 1 && (dx + dy < 2 || pathing.lineOfFire(a, b));
}

/**
 * `22` § Line of sight, the sky: the tile `SKY_SIGHT_LEVELS` or fewer levels straight above `low` on the higher
 * one's level, when the higher tile is open air and every tile above `low` up to that level is open (nothing roofs
 * it), else -1. From there the line runs on the higher level: a dwarf under the open sky sees a flier above it,
 * and a shooter shoots it.
 */
export function skyFoot(map: Map3D, a: TileIndex, b: TileIndex): TileIndex {
  const za = map.zOf(a);
  const zb = map.zOf(b);
  if (za === zb || Math.abs(za - zb) > SKY_SIGHT_LEVELS) return -1;
  const low = za < zb ? a : b;
  const high = za < zb ? b : a;
  if (map.kindAt(high) !== K_OPEN) return -1;
  let cur = low;
  const top = map.zOf(high);
  while (map.zOf(cur) < top) {
    cur = map.above(cur);
    if (cur < 0 || map.kindAt(cur) !== K_OPEN) return -1;
  }
  return cur;
}

function chebyshevBetween(map: Map3D, a: TileIndex, b: TileIndex): number {
  return Math.max(
    Math.abs(map.xOf(a) - map.xOf(b)),
    Math.abs(map.yOf(a) - map.yOf(b)),
    Math.abs(map.zOf(a) - map.zOf(b)),
  );
}

// ---------- A* ----------

/** `22` § A*: the urgency ranks the request queue is ordered by. */
export type PathUrgency = 'flee' | 'combat' | 'job' | 'need' | 'wander' | 'caravan';

export const URGENCY_RANK: Readonly<Record<PathUrgency, number>> = Object.freeze({
  flee: 0,
  combat: 1,
  job: 2,
  need: 2,
  wander: 3,
  caravan: 3,
});

export type PathFailure = 'unreachable' | 'too_far';

export type PathResult =
  | { readonly state: 'pending' }
  | { readonly state: 'ready'; readonly path: readonly TileIndex[] }
  | { readonly state: 'failed'; readonly reason: PathFailure };

export interface PathOptions {
  /** On failure return the closest node reached instead of failing. */
  readonly nearest?: boolean | undefined;
  /** Reserved for 16; the planner ignores dynamic obstacles (`22` § Passability). */
  readonly avoidHostiles?: boolean | undefined;
}

const PENDING: PathResult = Object.freeze({ state: 'pending' });

/**
 * Generation-stamped scratch arrays sized to the map, so a search never clears them
 * (`04-implementation/algorithms/pathfinding-and-connectivity.md` § A*). They are pooled; at most
 * `PATH_CONCURRENT` exist, and one is only allocated when a search actually starts.
 */
class Scratch {
  readonly g: Int32Array;
  readonly parent: Int32Array;
  readonly stamp: Int32Array;
  readonly closed: Int32Array;
  gen = 0;

  constructor(tiles: number) {
    this.g = new Int32Array(tiles);
    this.parent = new Int32Array(tiles);
    this.stamp = new Int32Array(tiles);
    this.closed = new Int32Array(tiles);
  }

  begin(): void {
    this.gen += 1;
  }

  gOf(i: TileIndex): number {
    return this.stamp[i] === this.gen ? (this.g[i] as number) : Number.MAX_SAFE_INTEGER;
  }

  relax(i: TileIndex, g: number, parent: TileIndex): void {
    this.stamp[i] = this.gen;
    this.g[i] = g;
    this.parent[i] = parent;
  }

  parentOf(i: TileIndex): TileIndex {
    return this.parent[i] as number;
  }

  isClosed(i: TileIndex): boolean {
    return this.closed[i] === this.gen;
  }

  close(i: TileIndex): void {
    this.closed[i] = this.gen;
  }
}

interface PathRequest {
  readonly id: number;
  readonly entity: EntityId;
  readonly from: TileIndex;
  readonly to: TileIndex;
  readonly cls: MovementClass;
  readonly urgency: PathUrgency;
  readonly opts: PathOptions;
  readonly mover: MoverOptions;
  state: 'pending' | 'running' | 'ready' | 'failed';
  reason: PathFailure | null;
  path: TileIndex[] | null;
  scratch: Scratch | null;
  open: OpenSet | null;
  /** `22` § Far walks: the first search met its limit, and the second runs, along the guide of the regions. */
  far: boolean;
  /** `22` § Costs: no way was found at the price of the beasts' ground, and the search looks for one that leaves it out. */
  pastBeasts: boolean;
  expanded: number;
  bestNode: TileIndex;
  bestH: number;
  /** The kept ground that answered it in place of a search (`shutIn`). */
  shutIn?: ClosedGround;
}

/**
 * The ground of a search that found no way: for which movers (`groundKey`), how many tiles it looked at, a 1 at each of them,
 * the chunks they and the tiles beside them lie in, and the map's `wayWrites` when those were last seen unchanged.
 */
interface ClosedGround { readonly key: string; readonly nodes: number; readonly reached: Uint8Array; readonly chunks: readonly ChunkIndex[]; writes: number }

/** An in-progress A* in a save: the open heap and the touched part of the scratch arrays. */
export interface PathSearchState {
  openTiles: number[];
  openKeys: number[];
  /** `tile, g, parent` triples of every tile the search has reached. */
  touched: number[];
  closed: number[];
}

export interface PathRequestState {
  id: number;
  entity: EntityId;
  from: TileIndex;
  to: TileIndex;
  cls: MovementClass;
  urgency: PathUrgency;
  opts: PathOptions;
  mover: MoverOptions;
  state: 'pending' | 'running' | 'ready' | 'failed';
  reason: PathFailure | null;
  path: TileIndex[] | null;
  /** The second search of a far walk; absent in the first. */
  far?: true;
  /** The search that no longer minds the beasts' ground; absent else. */
  pastBeasts?: true;
  expanded: number;
  bestNode: TileIndex;
  bestH: number;
  search: PathSearchState | null;
}

/** 22's saved pathfinder (D-081). */
export interface PathfinderState {
  nextId: number;
  /** Every request not yet released, in creation order. */
  requests: PathRequestState[];
  /** The ids of the queue, in serving order. */
  queue: number[];
  /** The path cache, least recently used first. */
  cache: { key: string; path: TileIndex[]; chunks: ChunkIndex[] }[];
}

function isSettled(r: PathRequest): boolean {
  return r.state === 'ready' || r.state === 'failed';
}

/** The fields of a path cache key: chunk, target, class, faction and the mover's flags. */
const CACHE_KEY_PARTS = 5;

interface CacheEntry {
  readonly path: readonly TileIndex[];
  readonly chunks: readonly ChunkIndex[];
}

/** Label lookup, satisfied by {@link Connectivity}. */
export interface LabelSource {
  label(i: TileIndex, cls: MovementClass): number;
  reachable(from: TileIndex, to: TileIndex, cls: MovementClass): boolean;
  /** `22` § Far walks; labels without one leave a far walk at `too_far`. */
  guideTo?(target: TileIndex, cls: MovementClass): RegionGuide;
}

export interface PathfinderOptions {
  /**
   * Turn the route cache of `22` § Path cache on. A bare `Pathfinder` has it off (D-021); since
   * T-M2-11 the cache is part of 22's saved state and the game (`HeadlessGame`) turns it on
   * (docs/04-implementation/save-format.md § Load procedure).
   */
  readonly cache?: boolean | undefined;
}

export class Pathfinder {
  private shedNonDwarves = false;
  private isNonDwarf: (entity: EntityId) => boolean = () => false;

  /** App-owned policy/classification, never serialized; no wall clock or species tables in core. */
  setLoadShedding(enabled: boolean, isNonDwarf?: (entity: EntityId) => boolean): void {
    this.shedNonDwarves = enabled;
    if (isNonDwarf !== undefined) this.isNonDwarf = isNonDwarf;
  }
  readonly graph: TileGraph;
  private readonly map: Map3D;
  private labels: LabelSource | null;
  private readonly cacheEnabled: boolean;

  private nextId = 1;
  private readonly queue: PathRequest[] = [];
  private readonly byId = new Map<number, PathRequest>();
  private readonly pool: Scratch[] = [];
  private readonly cache = new Map<string, CacheEntry>();
  /** Nodes expanded during the most recent {@link tick}. */
  lastTickNodes = 0;
  /** The tile graph's answers within one {@link tick}, for one class and mover (`memoKey`); derived, never saved. */
  private memo: EdgeMemo | null = null;
  private memoKey = '';
  /**
   * `22` § A*, *No way out*: the ground of the last searches that came to its end without the target, while nothing changes
   * where anybody may go on it or beside it (`Map3D.chunkWays`), the latest last. Derived, never saved.
   */
  private readonly closedGround: ClosedGround[] = [];
  private ticks = 0;
  /** Requests settled so far; presentation only (see {@link servedRequests}). */
  private served = 0;

  constructor(map: Map3D, graph: TileGraph, labels: LabelSource | null = null, options: PathfinderOptions = {}) {
    this.map = map;
    this.graph = graph;
    this.labels = labels;
    this.cacheEnabled = options.cache === true;
  }

  setLabels(labels: LabelSource | null): void {
    this.labels = labels;
  }

  /** Requests waiting or in progress. */
  get openRequests(): number {
    return this.queue.length;
  }

  /**
   * Requests that have settled (ready or failed) since the pathfinder was built. Presentation only
   * — the debug panel's "path requests served and pending" (`ui-screens/panels.md` § Debug) — so it
   * is not part of any saved section and never reaches a world hash (D-199).
   */
  get servedRequests(): number {
    return this.served;
  }

  /** `pathing.requestPath`. Returns the request id, which is also the path id. */
  requestPath(
    entity: EntityId,
    from: TileIndex,
    to: TileIndex,
    cls: MovementClass,
    urgency: PathUrgency = 'job',
    opts: PathOptions = {},
    mover: MoverOptions = NO_MOVER,
  ): number {
    const id = this.nextId;
    this.nextId += 1;
    const request: PathRequest = {
      id,
      entity,
      from,
      to,
      cls,
      urgency,
      opts,
      mover,
      state: 'pending',
      reason: null,
      path: null,
      scratch: null,
      open: null,
      far: false,
      pastBeasts: false,
      expanded: 0,
      bestNode: from,
      bestH: this.heuristic(from, to),
    };
    this.byId.set(id, request);
    // Ordered by (urgency rank, request id); ids ascend, so appending inside the rank suffices.
    let at = this.queue.length;
    const rank = URGENCY_RANK[urgency];
    while (at > 0 && URGENCY_RANK[(this.queue[at - 1] as PathRequest).urgency] > rank) at -= 1;
    this.queue.splice(at, 0, request);
    return id;
  }

  pathResult(id: number): PathResult {
    const r = this.byId.get(id);
    if (r === undefined) return PENDING;
    if (r.state === 'ready') return { state: 'ready', path: r.path ?? [] };
    if (r.state === 'failed') return { state: 'failed', reason: r.reason ?? 'unreachable' };
    return PENDING;
  }

  /** The finished path of a request, or null. */
  path(id: number): readonly TileIndex[] | null {
    const r = this.byId.get(id);
    return r?.state === 'ready' ? (r.path ?? []) : null;
  }

  /** Forget a request. The mover calls this once it has copied the path. */
  release(id: number): void {
    const r = this.byId.get(id);
    if (r === undefined) return;
    this.finish(r);
    this.byId.delete(id);
  }

  cancel(id: number): void {
    this.release(id);
  }

  /** Drop the scratch buffers and take the request out of the queue. */
  private finish(r: PathRequest): void {
    this.served += 1;
    if (r.scratch !== null) {
      this.pool.push(r.scratch);
      r.scratch = null;
    }
    r.open = null;
    const at = this.queue.indexOf(r);
    if (at >= 0) this.queue.splice(at, 1);
  }

  private takeScratch(): Scratch {
    const reused = this.pool.pop();
    if (reused !== undefined) return reused;
    return new Scratch(this.map.tileCount);
  }

  private heuristic(from: TileIndex, to: TileIndex): number {
    const map = this.map;
    if (!map.validIndex(from) || !map.validIndex(to)) return 0;
    const dx = Math.abs(map.xOf(from) - map.xOf(to));
    const dy = Math.abs(map.yOf(from) - map.yOf(to));
    const dz = Math.abs(map.zOf(from) - map.zOf(to));
    return Math.max(dx, dy) * STEP_COST + dz * Z_HEURISTIC_COST;
  }

  /**
   * Serve the request queue within one tick's node budget. Returns the nodes expanded.
   * `22` § A*: requests are served by urgency then id; an unfinished request keeps its open set
   * and resumes next tick; at most `PATH_CONCURRENT` searches are in progress at once.
   */
  tick(budget: number = PATH_NODES_PER_TICK): number {
    // Nothing the tile graph reads changes within a tick of the queue: its answers are kept until the next.
    this.ticks += 1;
    let left = budget;
    let nonDwarfLeft = this.shedNonDwarves ? Math.floor(budget / LOAD_SHEDDING_PATH_DIVISOR) : budget;
    let running = 0;
    for (let k = 0; k < this.queue.length; k += 1) {
      if ((this.queue[k] as PathRequest).state === 'running') running += 1;
    }
    // A copy: finished requests leave the queue while we walk it.
    const order = this.queue.slice();
    for (let k = 0; k < order.length && left > 0; k += 1) {
      const r = order[k] as PathRequest;
      if (isSettled(r)) continue;
      const nonDwarf = this.shedNonDwarves && this.isNonDwarf(r.entity);
      if (nonDwarf && nonDwarfLeft <= 0) continue;
      if (r.state === 'pending') {
        if (running >= PATH_CONCURRENT) continue;
        if (!this.start(r)) continue;
        running += 1;
      }
      const used = this.advance(r, nonDwarf ? Math.min(left, nonDwarfLeft) : left);
      left -= used;
      if (nonDwarf) nonDwarfLeft -= used;
      if (isSettled(r)) running -= 1;
    }
    this.lastTickNodes = budget - left;
    return this.lastTickNodes;
  }

  /**
   * Move a pending request to running. Returns false when it settled immediately (trivial path,
   * a label mismatch, or a cache hit).
   */
  private start(r: PathRequest): boolean {
    if (!this.map.validIndex(r.from) || !this.map.validIndex(r.to)) {
      this.fail(r, 'unreachable');
      return false;
    }
    if (r.from === r.to) {
      this.succeed(r, []);
      return false;
    }
    // 22 § Flight: a flier has no labels; its bounded search alone decides.
    if (r.opts.nearest !== true && this.labels !== null && r.cls !== FLIER) {
      if (!this.labels.reachable(r.from, r.to, r.cls)) {
        this.fail(r, 'unreachable');
        return false;
      }
    }
    const cached = this.cacheLookup(r);
    if (cached !== null) {
      this.succeed(r, cached, false);
      return false;
    }
    r.scratch = this.takeScratch();
    r.state = 'running';
    this.begin(r, r.scratch);
    return true;
  }

  /** A search from the request's own tile, with nothing opened. */
  private begin(r: PathRequest, scratch: Scratch): void {
    scratch.begin();
    scratch.relax(r.from, 0, -1);
    r.open = new OpenSet();
    r.open.push(r.from, this.heuristic(r.from, r.to));
    r.expanded = 0;
    r.bestNode = r.from;
    r.bestH = this.heuristic(r.from, r.to);
  }

  /**
   * `22` § Far walks: whether the search that met its limit begins again along the guide of the regions. Not to a tile
   * this mover cannot stand on (a door shut to it, which the labels call open): no search ends there.
   */
  private goFar(r: PathRequest, scratch: Scratch): boolean {
    if (r.far || r.opts.nearest === true || r.cls === FLIER || this.labels?.guideTo === undefined || !this.labels.reachable(r.from, r.to, r.cls) ||
      !this.graph.passable(r.to, r.cls, r.mover)) return false;
    r.far = true;
    this.begin(r, scratch);
    r.bestH = NOTHING_NEAR;
    return true;
  }

  /** `22` § Costs: a far search that met its limit while it paid for the beasts' ground begins again without: a way past them is better than none. */
  private goPast(r: PathRequest, scratch: Scratch): boolean {
    if (r.pastBeasts || this.shunnedGround(r) === null) return false;
    r.pastBeasts = true;
    this.begin(r, scratch);
    if (r.far) r.bestH = NOTHING_NEAR;
    return true;
  }

  /** Expand at most `budget` nodes of a running request. Returns the nodes actually expanded. */
  private advance(r: PathRequest, budget: number): number {
    const scratch = r.scratch;
    const open = r.open;
    if (scratch === null || open === null) return 0;
    const shut = r.expanded === 0 ? this.shutIn(r, budget) : undefined;
    if (shut !== undefined) {
      r.shutIn = shut;
      r.expanded = shut.nodes;
      this.fail(r, 'unreachable');
      return shut.nodes;
    }
    let used = 0;
    const memo = this.edgeMemo(r);
    // `heuristic(to, r.to)` with the target's coordinates read once; one edge sink for the whole advance.
    const map = this.map;
    const target = r.to;
    const tx = map.xOf(target);
    const ty = map.yOf(target);
    const tz = map.zOf(target);
    let g = 0;
    let cur = 0;
    // The expanded node's place, read once a node: an edge on its level reaches `(cx + dx, cy + dy, cz)`.
    let cx = 0;
    let cy = 0;
    let hz = 0;
    // The scratch arrays read directly (`gOf`, `relax`): an unstamped tile's g is unbounded.
    const sg = scratch.g;
    const sstamp = scratch.stamp;
    const sparent = scratch.parent;
    const gen = scratch.gen;
    // `22` § Costs: a fortress mover's path, but a soldier's to its foe, pays for each tile in a shooter's line of fire.
    const hooks = this.graph.hooks;
    const fire = this.avoidsFire(r);
    const beasts = this.shunnedGround(r);
    // A web holds whoever steps into it far longer than the step takes: the hall's own go round where they can.
    const webs = r.mover.faction === FORTRESS;
    const guide = r.far ? this.labels?.guideTo?.(target, r.cls) : undefined;
    const limit = r.cls === FLIER ? FLIGHT_NODE_LIMIT : r.far ? FAR_NODE_LIMIT : PATH_NODE_LIMIT;
    const sink: EdgeSink = (to, stepCost, sx, sy) => {
      const ng = g + stepCost + ((fire && hooks.underFire(to)) || beasts?.has(to) === true ? FIRE_LINE_STEP_COST : 0) + (webs && map.hasFlag(to, F_WEB) ? WEB_STEP_COST : 0);
      if (sstamp[to] === gen && ng >= (sg[to] as number)) return;
      sstamp[to] = gen;
      sg[to] = ng;
      sparent[to] = cur;
      let h: number;
      if (guide !== undefined) {
        h = guide.toGo(to);
        if (h === Infinity) h = NO_WAY_KNOWN + this.heuristic(to, target);
      } else if (sx !== undefined && sy !== undefined) {
        const dx = Math.abs(cx + sx - tx);
        const dy = Math.abs(cy + sy - ty);
        h = (dx > dy ? dx : dy) * STEP_COST + hz;
      } else {
        const dx = Math.abs(map.xOf(to) - tx);
        const dy = Math.abs(map.yOf(to) - ty);
        h = (dx > dy ? dx : dy) * STEP_COST + Math.abs(map.zOf(to) - tz) * Z_HEURISTIC_COST;
      }
      open.push(to, ng + h);
      if (h < r.bestH || (h === r.bestH && to < r.bestNode)) {
        r.bestH = h;
        r.bestNode = to;
      }
    };
    while (used < budget && open.size > 0) {
      cur = open.pop();
      if (cur === r.to) {
        this.succeed(r, this.reconstruct(r, cur));
        return used;
      }
      if (scratch.isClosed(cur)) continue;
      scratch.close(cur);
      r.expanded += 1;
      used += 1;
      if (r.expanded >= limit) {
        if (this.goFar(r, scratch) || this.goPast(r, scratch)) return used + this.advance(r, budget - used);
        if (r.opts.nearest === true) this.succeed(r, this.reconstruct(r, r.bestNode));
        else this.fail(r, 'too_far');
        return used;
      }
      g = scratch.gOf(cur);
      cx = map.xOf(cur);
      cy = map.yOf(cur);
      hz = Math.abs(map.zOf(cur) - tz) * Z_HEURISTIC_COST;
      this.graph.forEachEdgeMemo(cur, r.cls, sink, r.mover, memo);
    }
    if (open.size === 0) {
      if (r.opts.nearest === true) this.succeed(r, this.reconstruct(r, r.bestNode));
      else {
        // One begun in an earlier tick may have looked at a map that has changed since.
        if (used === r.expanded) this.keepClosedGround(r, scratch);
        this.fail(r, r.far ? 'too_far' : 'unreachable');
      }
    }
    return used;
  }

  /** What a kept search is known by; null for one that is not kept. Water of every depth lets the largest wade or not, which `wayWrites` does not count. */
  private groundKey(r: PathRequest): string | null {
    const m = r.mover;
    if (r.opts.nearest === true || r.far || r.cls === FLIER || (r.cls === 'large' && (m.size ?? 0) >= LARGE_SIZE) || m.zone !== undefined) return null;
    return `${r.cls}|${m.faction}|${m.magmaSafe}|${m.opensDoors}|${m.tame}|${m.openSky}`;
  }

  /**
   * `22` § A*, *No way out*: the ground a search would look over only to find that no way leads to its target, undefined
   * when that is not known or `budget` would cut the search short. Its tiles are charged as if it had run, so a request is answered in the
   * same tick with this or without, after a load too.
   */
  private shutIn(r: PathRequest, budget: number): ClosedGround | undefined {
    const key = this.closedGround.length === 0 ? null : this.groundKey(r);
    if (key === null) return undefined;
    const at = this.closedGround.findIndex((g) => g.key === key && g.reached[r.from] === 1);
    const ground = this.closedGround[at];
    if (ground === undefined) return undefined;
    const { chunkWays, wayWrites } = this.map;
    if (ground.writes !== wayWrites) {
      if (ground.chunks.some((c) => (chunkWays[c] as number) > ground.writes)) {
        this.closedGround.splice(at, 1);
        return undefined;
      }
      ground.writes = wayWrites;
    }
    return ground.nodes >= budget || ground.reached[r.to] === 1 ? undefined : ground;
  }

  /** The tile nearest the target that the search would have come to, which a save tells of every request. */
  private nearestReached(r: PathRequest, ground: ClosedGround): { bestNode: TileIndex; bestH: number } {
    let { bestNode, bestH } = r;
    for (let i = 0; i < ground.reached.length; i += 1) {
      if (ground.reached[i] !== 1) continue;
      const h = this.heuristic(i, r.to);
      if (h < bestH || (h === bestH && i < bestNode)) { bestH = h; bestNode = i; }
    }
    return { bestNode, bestH };
  }

  /**
   * Keeps the ground of a search that found no way; a small one is as soon looked over again. Every step but a flier's leads
   * both ways between two tiles the mover may stand on, so from each tile of the ground a search looks over the same.
   */
  private keepClosedGround(r: PathRequest, scratch: Scratch): void {
    const key = r.expanded < CLOSED_GROUND_MIN_NODES || !this.graph.passable(r.from, r.cls, r.mover) ? null : this.groundKey(r);
    if (key === null) return;
    const map = this.map;
    const reached = new Uint8Array(map.tileCount);
    const chunks = new Set<ChunkIndex>();
    const { closed, gen } = scratch;
    for (let i = 0; i < closed.length; i += 1) {
      if (closed[i] !== gen) continue;
      reached[i] = 1;
      // An edge reads nothing farther than one tile from where it begins.
      for (const dz of [-1, 0, 1]) {
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) { const t = map.offset(i, dx, dy, dz); if (t >= 0) chunks.add(map.chunkOf(t)); }
      }
      chunks.add(map.chunkOf(i));
    }
    this.closedGround.push({ key, nodes: r.expanded, reached, chunks: [...chunks], writes: map.wayWrites });
    if (this.closedGround.length > CLOSED_GROUNDS_KEPT) this.closedGround.shift();
  }

  /** The memo of the tile graph's answers for this request's class and mover, begun afresh for another or a new tick. */
  private edgeMemo(r: PathRequest): EdgeMemo {
    this.memo ??= new EdgeMemo(this.map.tileCount);
    const m = r.mover;
    const key = `${this.ticks}|${r.cls}|${m.faction}|${m.magmaSafe}|${m.size}|${m.opensDoors}|${m.tame}|${m.zone}|${m.openSky}`;
    if (key !== this.memoKey) {
      this.memoKey = key;
      this.memo.begin();
    }
    return this.memo;
  }

  private reconstruct(r: PathRequest, end: TileIndex): TileIndex[] {
    const scratch = r.scratch;
    if (scratch === null) return [];
    const reversed: TileIndex[] = [];
    let cur = end;
    while (cur !== r.from && cur >= 0) {
      reversed.push(cur);
      cur = scratch.parentOf(cur);
      if (reversed.length > this.map.tileCount) break;
    }
    reversed.reverse();
    return reversed;
  }

  /**
   * `22` § Costs and § Path cache: whether the request pays for tiles in a hostile shooter's line of fire:
   * a fortress mover's, of any urgency but `combat`, while some tile is in one. Such a path is neither
   * taken from nor put in the cache, which keeps routes found with no fire in mind.
   */
  private avoidsFire(r: PathRequest): boolean {
    return r.mover.faction === FORTRESS && r.urgency !== 'combat' && this.graph.hooks.fireActive();
  }

  /** `22` § Costs: the beasts' ground a fortress mover's path, of any urgency but `combat`, pays for; null for any other. Such a path keeps out of the cache as well. */
  private shunnedGround(r: PathRequest): ReadonlySet<TileIndex> | null {
    return r.mover.faction === FORTRESS && r.urgency !== 'combat' && !r.pastBeasts ? this.graph.hooks.beastGround() : null;
  }

  private succeed(r: PathRequest, path: TileIndex[] | readonly TileIndex[], store = true): void {
    r.state = 'ready';
    r.path = path.slice();
    if (store && this.cacheEnabled && r.path.length > 0 && !this.avoidsFire(r) && !r.pastBeasts && this.shunnedGround(r) === null) this.cacheStore(r, r.path);
    this.finish(r);
  }

  private fail(r: PathRequest, reason: PathFailure): void {
    r.state = 'failed';
    r.reason = reason;
    r.path = null;
    this.finish(r);
  }

  // ---------- the path cache ----------

  /**
   * `22` § Path cache: the key is the requester's chunk, the target, the class and the mover's facts
   * that passability and cost read (its faction, `magmaSafe`, `opensDoors`, `tame`, `openSky`, and for `large`
   * whether it wades), so a route is served only to a mover that may walk every step of it.
   */
  private cacheKey(from: TileIndex, to: TileIndex, cls: MovementClass, mover: MoverOptions): string {
    const wades = cls === 'large' && (mover.size ?? 0) >= LARGE_SIZE;
    const flags = `${mover.magmaSafe === true ? 'm' : ''}${mover.opensDoors === true ? 'o' : ''}${mover.tame === true ? 't' : ''}${mover.openSky === true ? 's' : ''}${wades ? 'w' : ''}`;
    return `${this.map.chunkOf(from)}|${to}|${cls}|${mover.faction ?? ''}|${flags}`;
  }

  private cacheStore(r: PathRequest, path: readonly TileIndex[]): void {
    // 03 § Blasting: a path out of a fuse zone is that mover's alone (the zone is closed to others).
    if (r.mover.zone !== undefined) return;
    const map = this.map;
    const chunks = new Set<ChunkIndex>([map.chunkOf(r.from)]);
    for (let k = 0; k < path.length; k += 1) {
      const t = path[k] as TileIndex;
      chunks.add(map.chunkOf(t));
      // 22 § Path cache: a diagonal's corner tiles may lie in a chunk the path does not enter
      // (where four chunks meet); a door locked or a wall built there drops the route too.
      const p = k === 0 ? r.from : (path[k - 1] as TileIndex);
      const z = map.zOf(t);
      if (map.zOf(p) !== z || Math.abs(map.xOf(p) - map.xOf(t)) !== 1 || Math.abs(map.yOf(p) - map.yOf(t)) !== 1) continue;
      chunks.add(map.chunkOf(map.index(map.xOf(t), map.yOf(p), z)));
      chunks.add(map.chunkOf(map.index(map.xOf(p), map.yOf(t), z)));
    }
    const key = this.cacheKey(r.from, r.to, r.cls, r.mover);
    this.cache.delete(key);
    this.cache.set(key, { path: path.slice(), chunks: Array.from(chunks).sort((a, b) => a - b) });
    while (this.cache.size > PATH_CACHE_SIZE) {
      const oldest = this.cache.keys().next();
      if (oldest.done === true) break;
      this.cache.delete(oldest.value);
    }
  }

  /**
   * `22` § Path cache: a hit is spliced with a short A* from the requester's tile to the cached path's
   * tile nearest it in the path's leading run in the requester's chunk, or taken from the requester's
   * tile when it lies on that run. Returns the spliced path, or null when there is no usable entry.
   */
  private cacheLookup(r: PathRequest): TileIndex[] | null {
    if (!this.cacheEnabled || r.mover.zone !== undefined || this.avoidsFire(r) || this.shunnedGround(r) !== null) return null;
    const key = this.cacheKey(r.from, r.to, r.cls, r.mover);
    const entry = this.cache.get(key);
    if (entry === undefined || entry.path.length === 0) return null;
    // Refresh the LRU order.
    this.cache.delete(key);
    this.cache.set(key, entry);
    // T-574: the route is joined at its tile nearest the requester, among the tiles of its leading run
    // in the requester's chunk (the later of equals), and taken from the requester's own tile when it
    // lies on that run. Spliced to the route's first tile, a requester ahead of it walked back to it and
    // forward again over the same tiles: a fleeing dwarf, asking again at each threat scan, walked
    // back towards the raiders.
    const path = entry.path;
    const map = this.map;
    const chunk = map.chunkOf(r.from);
    const [fx, fy, fz] = [map.xOf(r.from), map.yOf(r.from), map.zOf(r.from)];
    let join = 0;
    let best = Infinity;
    for (let k = 0; k < path.length; k += 1) {
      const t = path[k] as TileIndex;
      if (k > 0 && map.chunkOf(t) !== chunk) break;
      if (t === r.from) return path.slice(k + 1);
      const d = Math.max(Math.abs(map.xOf(t) - fx), Math.abs(map.yOf(t) - fy)) + Math.abs(map.zOf(t) - fz);
      if (d <= best) {
        best = d;
        join = k;
      }
    }
    const splice = this.searchImmediate(r.from, path[join] as TileIndex, r.cls, PATH_CACHE_SPLICE_NODE_LIMIT, r.mover);
    if (splice === null) return null;
    return splice.concat(path.slice(join + 1));
  }

  /** Drop every cached route that crosses one of the given chunks. */
  invalidateChunks(chunks: readonly ChunkIndex[]): void {
    if (chunks.length === 0 || this.cache.size === 0) return;
    const dirty = new Set(chunks);
    const doomed: string[] = [];
    this.cache.forEach((entry, key) => {
      for (let k = 0; k < entry.chunks.length; k += 1) {
        if (dirty.has(entry.chunks[k] as ChunkIndex)) {
          doomed.push(key);
          return;
        }
      }
    });
    for (let k = 0; k < doomed.length; k += 1) this.cache.delete(doomed[k] as string);
  }

  /** Number of cached routes; for tests and the debug panel. */
  get cacheSize(): number {
    return this.cache.size;
  }

  /**
   * The request queue, the in-progress searches, the finished paths movers still follow and the
   * path cache, for a save. `22` § State lists all of them as 22's state, and
   * `simulation-core.md` § Determinism makes a loaded game answer exactly as the uninterrupted one
   * would, so none of them is dropped on load (docs/04-implementation/save-format.md § Load procedure).
   */
  saveState(): PathfinderState {
    const requests: PathRequestState[] = [];
    this.byId.forEach((r) => {
      let search: PathSearchState | null = null;
      if (r.state === 'running' && r.scratch !== null && r.open !== null) {
        const scratch = r.scratch;
        const touched: number[] = [];
        const closed: number[] = [];
        for (let i = 0; i < scratch.stamp.length; i += 1) {
          if (scratch.stamp[i] === scratch.gen) touched.push(i, scratch.g[i] as number, scratch.parent[i] as number);
          if (scratch.closed[i] === scratch.gen) closed.push(i);
        }
        const open = r.open.entries();
        search = { openTiles: open.tiles, openKeys: open.keys, touched, closed };
      }
      requests.push({
        id: r.id,
        entity: r.entity,
        from: r.from,
        to: r.to,
        cls: r.cls,
        urgency: r.urgency,
        opts: { ...r.opts },
        mover: { ...r.mover },
        state: r.state,
        reason: r.reason,
        path: r.path === null ? null : r.path.slice(),
        ...(r.far ? { far: true } : {}),
        ...(r.pastBeasts ? { pastBeasts: true } : {}),
        expanded: r.expanded,
        ...(r.shutIn === undefined ? { bestNode: r.bestNode, bestH: r.bestH } : this.nearestReached(r, r.shutIn)),
        search,
      });
    });
    const cache: { key: string; path: TileIndex[]; chunks: ChunkIndex[] }[] = [];
    this.cache.forEach((entry, key) => cache.push({ key, path: entry.path.slice(), chunks: entry.chunks.slice() }));
    return { nextId: this.nextId, requests, queue: this.queue.map((r) => r.id), cache };
  }

  /** The inverse of {@link saveState}: every request, search and cached route as it was. */
  loadState(state: PathfinderState): void {
    this.byId.clear();
    this.queue.length = 0;
    this.cache.clear();
    this.nextId = state.nextId;
    for (let k = 0; k < state.requests.length; k += 1) {
      const s = state.requests[k] as PathRequestState;
      const r: PathRequest = {
        id: s.id,
        entity: s.entity,
        from: s.from,
        to: s.to,
        cls: s.cls,
        urgency: s.urgency,
        opts: { ...s.opts },
        mover: { ...s.mover },
        state: s.state,
        reason: s.reason,
        path: s.path === null ? null : s.path.slice(),
        scratch: null,
        open: null,
        far: s.far === true,
        pastBeasts: s.pastBeasts === true,
        expanded: s.expanded,
        bestNode: s.bestNode,
        bestH: s.bestH,
      };
      if (s.search !== null) {
        const scratch = this.takeScratch();
        scratch.begin();
        const t = s.search.touched;
        for (let j = 0; j + 2 < t.length; j += 3) scratch.relax(t[j] as number, t[j + 1] as number, t[j + 2] as number);
        for (let j = 0; j < s.search.closed.length; j += 1) scratch.close(s.search.closed[j] as number);
        r.scratch = scratch;
        r.open = OpenSet.from(s.search.openTiles, s.search.openKeys);
      }
      this.byId.set(r.id, r);
    }
    for (let k = 0; k < state.queue.length; k += 1) {
      const r = this.byId.get(state.queue[k] as number);
      if (r !== undefined) this.queue.push(r);
    }
    for (let k = 0; k < state.cache.length; k += 1) {
      const e = state.cache[k] as { key: string; path: TileIndex[]; chunks: ChunkIndex[] };
      // An older save's key has no mover facts; its route is dropped rather than served to anyone.
      if (e.key.split('|').length !== CACHE_KEY_PARTS) continue;
      this.cache.set(e.key, { path: e.path.slice(), chunks: e.chunks.slice() });
    }
  }

  /**
   * A complete A* inside one call, bounded by `nodeLimit`. Used for the cache splice and by tests;
   * the request queue is the path every creature takes.
   */
  searchImmediate(
    from: TileIndex,
    to: TileIndex,
    cls: MovementClass,
    nodeLimit: number = PATH_NODE_LIMIT,
    mover: MoverOptions = NO_MOVER,
  ): TileIndex[] | null {
    if (!this.map.validIndex(from) || !this.map.validIndex(to)) return null;
    if (from === to) return [];
    const scratch = this.takeScratch();
    scratch.begin();
    scratch.relax(from, 0, -1);
    const open = new OpenSet();
    open.push(from, this.heuristic(from, to));
    let expanded = 0;
    let result: TileIndex[] | null = null;
    while (open.size > 0) {
      const cur = open.pop();
      if (cur === to) {
        const reversed: TileIndex[] = [];
        let walk = cur;
        while (walk !== from && walk >= 0) {
          reversed.push(walk);
          walk = scratch.parentOf(walk);
        }
        reversed.reverse();
        result = reversed;
        break;
      }
      if (scratch.isClosed(cur)) continue;
      scratch.close(cur);
      expanded += 1;
      if (expanded >= nodeLimit) break;
      const g = scratch.gOf(cur);
      this.graph.forEachEdge(
        cur,
        cls,
        (next, stepCost) => {
          const ng = g + stepCost;
          if (ng >= scratch.gOf(next)) return;
          scratch.relax(next, ng, cur);
          open.push(next, ng + this.heuristic(next, to));
        },
        mover,
      );
    }
    this.pool.push(scratch);
    return result;
  }
}

/**
 * The connectivity, graph and pathfinder of one map, wired together: the pathfinder consults the
 * labels, and the tick-end rebuild invalidates the routes whose chunks changed.
 */
export class PathingCore {
  readonly graph: TileGraph;
  readonly connectivity: Connectivity;
  readonly pathfinder: Pathfinder;
  /** `searchEdges`' memos and the search that holds each: one for the searches with no mover (the labels' graph), one for the others; derived scratch, never saved. */
  private readonly searchMemos: { memo?: EdgeMemo; owner?: object }[] = [{}, {}];

  /**
   * `labels: false` leaves the first full labelling to the caller: a loaded game labels its map
   * once, after its buildings are restored (`save-format.md` § Load procedure step 5).
   */
  constructor(map: Map3D, hooks: Partial<TerrainHooks> = {}, options: PathfinderOptions = {}, labels = true) {
    this.graph = new TileGraph(map, hooks);
    this.connectivity = new Connectivity(map, this.graph);
    this.pathfinder = new Pathfinder(map, this.graph, this.connectivity, options);
    if (labels) this.connectivity.rebuildAll();
  }

  /** `22` § Connectivity labels: the core phase between steps 2 and 3 of the tick. */
  onTickEnd(): void {
    const rebuilt = this.connectivity.rebuildDirty();
    if (rebuilt > 0) this.pathfinder.invalidateChunks(this.connectivity.lastRebuilt());
  }

  /**
   * `pathing.searchEdges` (T-1395): `forEachEdgeMemo` for one search over a memo of the core's own. A search begun
   * after it takes the memo; this one, asked again, begins it afresh, so each answers only from its own class and mover.
   */
  private searchEdges(cls: MovementClass, mover: MoverOptions): (i: TileIndex, fn: (to: TileIndex) => void) => void {
    const held = this.searchMemos[mover === NO_MOVER ? 0 : 1] as { memo?: EdgeMemo; owner?: object };
    const memo = (held.memo ??= new EdgeMemo(this.graph.map.tileCount));
    const search = {};
    held.owner = search;
    memo.begin();
    return (i, fn) => {
      if (held.owner !== search) {
        held.owner = search;
        memo.begin();
      }
      this.graph.forEachEdgeMemo(i, cls, fn, mover, memo, false);
    };
  }

  /** `readers.pathing` of `22` § Interfaces. */
  reader(): PathingCoreReader {
    return {
      reachable: (from, to, cls) => this.connectivity.reachable(from, to, cls),
      connectivityRevision: () => this.connectivity.revision,
      wayLength: (from, to, cls) => {
        const cost = this.connectivity.reachable(from, to, cls) ? this.connectivity.guideTo(to, cls).toGo(from) : Infinity;
        return Number.isFinite(cost) ? Math.round(cost / STEP_COST) : -1;
      },
      nearestReachable: (from, target, cls, limit) =>
        this.connectivity.nearestReachable(from, target, cls, limit),
      labelOf: (i, cls) => this.connectivity.label(i, cls),
      labelSize: (i, cls) => this.connectivity.labelSize(i, cls),
      partsBeside: (closed, cls, mover) =>
        regionParts(this.graph.map, this.connectivity, cls, closed, {
          passable: (i) => this.graph.passable(i, cls, mover),
          eachStep: (i, fn) => { this.graph.forEachEdge(i, cls, fn, mover); },
        }),
      chunkReaches: (from, c, cls) => this.connectivity.chunkHasLabel(c, this.connectivity.label(from, cls), cls),
      passable: (i, cls, mover) => this.graph.passable(i, cls, mover),
      cornerBlocks: (i, cls, mover) => this.graph.cornerBlocksFor(i, cls, mover),
      cost: (i, cls, mover) => this.graph.cost(i, cls, mover),
      edges: (i, cls, mover) => this.graph.edges(i, cls, mover),
      searchEdges: (cls, mover) => this.searchEdges(cls, mover ?? NO_MOVER),
      lineOfSight: (a, b) => this.graph.lineOfSight(a, b),
      lineOfFire: (a, b) => this.graph.lineOfFire(a, b),
      requestPath: (entity, from, to, cls, urgency, opts, mover) =>
        this.pathfinder.requestPath(entity, from, to, cls, urgency, opts, mover),
      pathResult: (id) => this.pathfinder.pathResult(id),
      requestsPending: () => this.pathfinder.openRequests,
      requestsServed: () => this.pathfinder.servedRequests,
    };
  }
}

/** The shape `readers.pathing` exposes (`22` § Interfaces). */
export interface PathingCoreReader {
  /** Derived connectivity rebuild token (F-16 shelter invalidation). */
  connectivityRevision(): number;
  reachable(from: TileIndex, to: TileIndex, cls: MovementClass): boolean;
  /** `22` § Far walks: about how many steps the way is, over the regions and with no search of the tiles; -1 where the labels know none. */
  wayLength(from: TileIndex, to: TileIndex, cls: MovementClass): number;
  nearestReachable(from: TileIndex, target: TileIndex, cls: MovementClass, limit: number): TileIndex;
  labelOf(i: TileIndex, cls: MovementClass): number;
  /** How many tiles carry the tile's label: no walk from it, whoever walks, comes to more. */
  labelSize(i: TileIndex, cls: MovementClass): number;
  /**
   * `22` § Connectivity labels, *Parts*: the parts that the `closed` tiles, which the mover may not enter and the labels
   * do not see, cut their labels into: the number of a tile's part, 0 where its label is whole. Null when none is cut.
   * Good until the labels change.
   */
  partsBeside(closed: readonly TileIndex[], cls: MovementClass, mover: MoverOptions): ((i: TileIndex) => number) | null;
  /** T-1395: whether some tile of chunk `c` may be `reachable` from `from`; when not, none is. */
  chunkReaches(from: TileIndex, c: ChunkIndex, cls: MovementClass): boolean;
  passable(i: TileIndex, cls: MovementClass, mover?: MoverOptions): boolean;
  /** `22` § Edges: a diagonal step past the tile is refused (a solid kind, or a building that blocks the mover there). */
  cornerBlocks(i: TileIndex, cls: MovementClass, mover?: MoverOptions): boolean;
  cost(i: TileIndex, cls: MovementClass, mover?: MoverOptions): number;
  /** A fresh copy of legal next steps, including stairs and ramps. */
  edges(i: TileIndex, cls: MovementClass, mover?: MoverOptions): [TileIndex, number][];
  /**
   * T-1395: for one breadth-first search, a function telling `fn` the far tile of each of `edges`' steps from a
   * tile, in the same order, without a copy; it keeps what it learns of each tile, so it serves one search while
   * nothing the graph reads changes (within one system's turn), and is not kept.
   */
  searchEdges(cls: MovementClass, mover?: MoverOptions): (i: TileIndex, fn: (to: TileIndex) => void) => void;
  /** Sight: a constructed glass wall does not block it. */
  lineOfSight(a: TileIndex, b: TileIndex): boolean;
  /** Fire: the sight line with glass walls blocking (`22` § Line of sight). */
  lineOfFire(a: TileIndex, b: TileIndex): boolean;
  requestPath(
    entity: EntityId,
    from: TileIndex,
    to: TileIndex,
    cls: MovementClass,
    urgency?: PathUrgency,
    opts?: PathOptions,
    mover?: MoverOptions,
  ): number;
  pathResult(id: number): PathResult;
  /** Requests waiting or in progress, and requests settled so far (`panels.md` § Debug, D-199). */
  requestsPending(): number;
  requestsServed(): number;
}
