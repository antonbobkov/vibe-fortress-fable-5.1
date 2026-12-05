/**
 * T-894: the three-year script's timber, read once a day in a sweep's seed (read only: it changes
 * nothing in the timeline). The day the timber plan (`timberTiles`) first fell under a batch of
 * standing trees and the day none stood, the trees standing on the map and beyond the plan then (the
 * script fells the latter once the plan runs low: `treesBeyondPlan`), the days with no log in stock,
 * the trees felled beyond the plan, the barrels and the charcoal made, and the day the fortress
 * turned to stone beds (T-890).
 */
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { ItemsReader } from '@systems/items';
import type { TestWorld } from '../scenarios/test-world';
import { treesBeyondPlan, type FortressState } from '../scenarios/three_years_fortress';

/** The plan's standing trees under which it is low: the script's batch (three_years_economy.ts, `TIMBER_BATCH`). */
const LOW = 8;

export interface TimberFigures {
  planTrees: number;
  planLowDay: number | null;
  planGoneDay: number | null;
  /** At `planLowDay`: the surface trees standing anywhere on the map, and those the script may fell beyond the plan. */
  mapTreesAtLow: number | null;
  beyondAtLow: number | null;
  /** Days from day 21 sampled with no log available, in all and from `planLowDay`. */
  noLogDays: number;
  noLogDaysAfterLow: number;
  /** Trees felled off the plan from day 21 (beyond it, and the road's and the depot's), by year. */
  felledOffPlan: number[];
  felledPlan: number[];
  barrels: number[];
  charcoal: number[];
  stoneBedsDay: number | null;
}

export class TimberWatch {
  readonly figures: TimberFigures;
  private lastDay = 0;
  private readonly plan: Set<number>;
  private readonly unsub: () => void;

  constructor(private readonly w: TestWorld, private readonly state: FortressState) {
    this.plan = new Set(state.timberTiles);
    this.figures = {
      planTrees: state.timberTiles.length, planLowDay: null, planGoneDay: null, mapTreesAtLow: null, beyondAtLow: null,
      noLogDays: 0, noLogDaysAfterLow: 0, felledOffPlan: [0, 0, 0], felledPlan: [0, 0, 0], barrels: [0, 0, 0], charcoal: [0, 0, 0], stoneBedsDay: null,
    };
    this.unsub = w.game.world.onEvents((events) => {
      const year = Math.min(2, Math.floor(w.tick / (DAYS_PER_YEAR * TICKS_PER_DAY)));
      for (const e of events) {
        if (e.type === 'TreeFelled') {
          if (this.plan.has(Number(e['tile']))) this.figures.felledPlan[year]! += 1; else this.figures.felledOffPlan[year]! += 1;
        } else if (e.type === 'ItemCrafted') {
          const r = String(e['recipeId']);
          if (r === 'make_barrel' || r === 'forge_barrel') this.figures.barrels[year]! += 1;
          else if (r === 'make_charcoal') this.figures.charcoal[year]! += 1;
        }
      }
    });
  }

  /** Once a day: the plan's standing trees and the logs. */
  sample(): void {
    const { w, state, figures } = this;
    const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    if (day === this.lastDay) return;
    this.lastDay = day;
    const standing = state.timberTiles.filter((t) => w.map.kindAt(t) === TileKind.Tree).length;
    if (figures.planLowDay === null && standing < LOW) {
      figures.planLowDay = day;
      let n = 0;
      for (let y = 0; y < w.map.h; y += 1) for (let x = 0; x < w.map.w; x += 1) {
        const top = w.map.columnSurfaceZ(x, y);
        for (const z of [top - 1, top, top + 1]) if (z >= 0 && z < w.map.d && w.map.kindAt(w.index(x, y, z)) === TileKind.Tree) n += 1;
      }
      figures.mapTreesAtLow = n;
      figures.beyondAtLow = treesBeyondPlan(w, state).length;
    }
    if (figures.planGoneDay === null && standing === 0) figures.planGoneDay = day;
    if (day > 20 && w.readers.of<ItemsReader>('13').available('log') === 0) {
      figures.noLogDays += 1;
      if (figures.planLowDay !== null) figures.noLogDaysAfterLow += 1;
    }
    if (figures.stoneBedsDay === null && state.economy.phases.has('stone beds')) figures.stoneBedsDay = day;
  }

  stop(): void { this.unsub(); }
}
