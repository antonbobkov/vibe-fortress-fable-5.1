/**
 * The way to one target over regions (`22` § Far walks).
 *
 * A region is one of the connectivity labels' chunk components. From the target outward, a shortest-way search over
 * the regions, crossing at their portals, gives each region the tile its way leaves by and the cost from there on:
 * for every tile a fair guess of the cost still to go, along stairs, bridges and galleries and not through the rock.
 *
 * It opens only as many regions as it is asked for. What it answers depends on the labels and the target alone, not
 * on the order in which it is asked nor on the order in which a chunk keeps its portals, so a loaded game's guide
 * answers as the running game's does.
 */

import type { Connectivity } from './connectivity';
import type { Map3D } from './map3d';
import { OpenSet } from './open-set';
import { DIAGONAL_COST_NUMERATOR, STEP_COST } from './path-constants';
import type { ChunkIndex, MovementClass, TileIndex } from './types';

/** What a diagonal step costs beyond a straight one. */
const DIAGONAL_EXTRA = DIAGONAL_COST_NUMERATOR - STEP_COST;

export class RegionGuide {
  private readonly cost: Float64Array;
  /** Where the way to the target leaves the region: a tile of it beside the next region's, or the target. */
  private readonly exit: Int32Array;
  private readonly settled: Uint8Array;
  private readonly open = new OpenSet();
  private from = 0;
  private fromCost = 0;

  constructor(private readonly map: Map3D, private readonly labels: Connectivity, target: TileIndex, private readonly cls: MovementClass) {
    const regions = labels.regionCount(cls);
    this.cost = new Float64Array(regions).fill(Infinity);
    this.exit = new Int32Array(regions).fill(-1);
    this.settled = new Uint8Array(regions);
    const home = labels.regionOf(target, cls);
    if (home < 0) return;
    this.cost[home] = 0;
    this.exit[home] = target;
    this.open.push(home, 0);
  }

  /** The cost still to go from a tile, `Infinity` where the labels know no way. */
  toGo(i: TileIndex): number {
    const region = this.labels.regionOf(i, this.cls);
    if (region < 0) return Infinity;
    while (this.settled[region] === 0 && this.open.size > 0) this.settle();
    if (this.settled[region] === 0) return Infinity;
    return (this.cost[region] as number) + this.across(i, this.exit[region] as number);
  }

  /** The cost of the open ground between two tiles. */
  private across(a: TileIndex, b: TileIndex): number {
    const map = this.map;
    const dx = Math.abs(map.xOf(a) - map.xOf(b));
    const dy = Math.abs(map.yOf(a) - map.yOf(b));
    return (dx > dy ? dx * STEP_COST + dy * DIAGONAL_EXTRA : dy * STEP_COST + dx * DIAGONAL_EXTRA) + Math.abs(map.zOf(a) - map.zOf(b)) * STEP_COST;
  }

  /** Open the region nearest the target: each one beside it may now go by it. */
  private settle(): void {
    const region = this.open.pop();
    if (this.settled[region] === 1) return;
    this.settled[region] = 1;
    this.from = this.exit[region] as number;
    this.fromCost = this.cost[region] as number;
    this.labels.eachPortal(region, this.map.chunkOf(this.from) as ChunkIndex, this.cls, this.cross);
  }

  /** A crossing between `mine`, in the region just opened, and `next`, in the region `beside` it (steps go both ways). */
  private readonly cross = (mine: TileIndex, next: TileIndex, beside: number): void => {
    if (this.settled[beside] === 1) return;
    const cost = this.fromCost + this.across(this.from, mine) + this.across(mine, next);
    const known = this.cost[beside] as number;
    // Equals go to the lower tile, whatever the order of the portals.
    if (cost > known || (cost === known && next >= (this.exit[beside] as number))) return;
    this.exit[beside] = next;
    if (cost === known) return;
    this.cost[beside] = cost;
    this.open.push(beside, cost);
  };
}
