/**
 * T-900's probe of the trees across the brook: plays three-year seeds (`PROBE_SEEDS`, a comma list
 * of `seed:shift`, default `three-years-p2-3:150,three-years-p4-4:50`) as the sweep plays them, and
 * prints at the opening, on the day the timber plan first stands under a batch, and every
 * `PROBE_EVERY_DAYS` days after (default 10) until `PROBE_DAYS` (default the three years; 0 prints
 * the opening only): the logs, the plan's standing trees, the trees beyond the plan the script may
 * fell (`treesBeyondPlan`), those the dwarves can reach but beyond the gate's range under ambushes,
 * and the trees the dwarves at the wagon cannot reach, by the walker region beside them, with those
 * within the gate's range and the nearest's distance. Local or GitHub diagnosis only (set
 * `T900_PROBE=1`); not part of `npm test`.
 */

import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { ItemsReader } from '@systems/items';
import { watchInvariants } from '../scenarios/invariants';
import type { TestWorld } from '../scenarios/test-world';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  onWagonSide,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
  treesBeyondPlan,
  type FortressState,
} from '../scenarios/three_years_fortress';
import { ambushFromDay } from '../scenarios/three_years_economy';

const SEEDS = (process.env['PROBE_SEEDS'] ?? 'three-years-p2-3:150,three-years-p4-4:50').split(',').map((s) => ({ seed: s.split(':')[0]!, shift: Number(s.split(':')[1] ?? '0') }));
const EVERY = Number(process.env['PROBE_EVERY_DAYS'] ?? '10');
const DAYS = Number(process.env['PROBE_DAYS'] ?? String(3 * DAYS_PER_YEAR));

const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** The trees of the map, at each column's surface (as the timber watch counts them), by where they stand. */
function census(w: TestWorld, state: FortressState): string {
  const map = w.map;
  const gx = state.cx + 6, gy = state.cy + 6;
  const far = (t: number): number => Math.max(Math.abs(map.xOf(t) - gx), Math.abs(map.yOf(t) - gy));
  const reach = ambushFromDay(w) === null ? Infinity : Math.max(0, ...state.timberTiles.map(far));
  const plan = new Set(state.timberTiles);
  let all = 0, planStanding = 0, reachableOut = 0;
  const across = new Map<number, { n: number; inRange: number; nearest: number }>();
  const beyond = treesBeyondPlan(w, state).length;
  for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
    const top = map.columnSurfaceZ(x, y);
    for (const z of [top - 1, top, top + 1]) {
      if (z < 0 || z >= map.d) continue;
      const t = w.index(x, y, z);
      if (map.kindAt(t) !== TileKind.Tree) continue;
      all += 1;
      if (plan.has(t)) { planStanding += 1; continue; }
      let inReach = false;
      let label = -1;
      for (const [dx, dy] of NEAR) for (const dz of [0, 1, -1]) {
        const at = map.offset(t, dx, dy, dz);
        if (at < 0) continue;
        if (onWagonSide(w, at)) inReach = true;
        const l = w.readers.pathing.labelOf(at, 'walker');
        if (l > 0 && label < 0) label = l;
      }
      if (inReach) { if (far(t) > reach) reachableOut += 1; continue; }
      const a = across.get(label) ?? { n: 0, inRange: 0, nearest: Infinity };
      a.n += 1;
      if (far(t) <= reach) a.inRange += 1;
      a.nearest = Math.min(a.nearest, far(t));
      across.set(label, a);
    }
  }
  const acrossAll = [...across.values()].reduce((s, a) => s + a.n, 0);
  const acrossIn = [...across.values()].reduce((s, a) => s + a.inRange, 0);
  const regions = [...across.entries()].sort((a, b) => b[1].n - a[1].n).map(([l, a]) => `${l}:${a.n}/${a.inRange}@${a.nearest}`).join(' ');
  const logs = w.readers.of<ItemsReader>('13');
  return `logs ${logs.available('log')} trees ${all} plan ${planStanding} beyondFellable ${beyond} reachableOutOfRange ${reachableOut} ` +
    `across ${acrossAll} acrossInRange ${acrossIn} range ${reach === Infinity ? 'any' : reach} regions[label:trees/inRange@nearest] ${regions}`;
}

describe('T-900 probe: the trees across the brook', () => {
  it.runIf(process.env['T900_PROBE'] === '1')('census', () => {
    for (const { seed, shift } of SEEDS) {
      const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? '0');
      const w = threeYearsWorld(seed, peril);
      const stop = peril === 2 || peril === 4 ? watchInvariants(w.game, () => {}) : () => {};
      if (shift > 0) w.step(shift);
      const state = setupThreeYearsFortress(w);
      const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
      const out = (s: string): void => { console.log(`[t900] ${seed}@${shift} d${day()} ${s}`); };
      out(`opening ${census(w, state)}`);
      const end = DAYS * TICKS_PER_DAY;
      // As the sweep's seed plays it: the bootstrap to day 20 in steps of 100, then of 300.
      const boot = Math.min(end, 20 * TICKS_PER_DAY);
      while (w.tick < boot) {
        playThreeYears(w, state, Math.min(100, boot - w.tick));
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      let low = false;
      let next = Infinity;
      while (w.tick < end) {
        playThreeYears(w, state, Math.min(300, end - w.tick));
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
        if (!low && state.timberTiles.filter((t) => w.map.kindAt(t) === TileKind.Tree).length < 8) {
          low = true;
          out(`plan low ${census(w, state)}`);
          next = w.tick + EVERY * TICKS_PER_DAY;
        } else if (w.tick >= next) {
          out(census(w, state));
          next = w.tick + EVERY * TICKS_PER_DAY;
        }
      }
      stop();
      out(`end ${census(w, state)} stoneBeds ${state.economy.phases.has('stone beds')} hash ${w.hash()}`);
    }
    expect(SEEDS.length).toBeGreaterThan(0);
  }, 14_400_000);
});
