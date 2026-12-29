/**
 * T-1842, T-1844: whether a scripted hall still gets its work done when newcomers leave the trades to better hands, and
 * squads leave only some of the axes and picks. The three-year script played for `T1844_YEARS`; it sets the labors of a
 * few specialists by hand and leaves all others as they came. By half years: the living, how many left a trade to others,
 * the deaths, the jobs done by type, the wealth, food and drink in store, and how many do each trade.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1844_trades_probe.test.ts -f cases='["T1844_SEED=p0-1","T1844_SEED=p0-1 T1844_OFF=1"]'
 * `T1844_OFF=1`: nobody leaves a trade, and as many tools are kept as workers lack one, as before. `T1844_YEARS` (5), `T1844_SHIFT` (0).
 */
import { describe, it, vi } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';

const SEED = process.env['T1844_SEED'] ?? '';
const YEARS = Number(process.env['T1844_YEARS'] ?? '5');
const SHIFT = Number(process.env['T1844_SHIFT'] ?? '0');

vi.mock('@systems/immigration/constants', async (original) => {
  const real = await original<typeof import('@systems/immigration/constants')>();
  return process.env['T1844_OFF'] === '1' ? { ...real, TRADES_FROM_ADULTS: 9999 } : real;
});
vi.mock('@systems/combat/constants', async (original) => {
  const real = await original<typeof import('@systems/combat/constants')>();
  return process.env['T1844_OFF'] === '1' ? { ...real, TOOLS_KEPT_MIN: 9999 } : real;
});

describe.skipIf(SEED === '')('T-1844 the trades of a scripted hall', () => {
  it(SEED, () => {
    const w = threeYearsWorld(`three-years-${SEED}`, Number(SEED[1]));
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    const { entities } = w.game.world;
    const food = w.game.registry.table<{ id: string; category: string }>('items').rows.flatMap((row) => (row?.category.startsWith('food') === true ? [row.id] : []));
    const labors = w.game.registry.table('labors').ids();
    let done: Record<string, number> = {};
    let deaths: string[] = [];
    let taken: string[] = [];
    let came = 0;
    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'JobCompleted') done[String(e['jobType'])] = (done[String(e['jobType'])] ?? 0) + 1;
        else if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && e['traits'] === undefined && e['trait'] !== undefined) deaths.push(String(e['cause']));
        else if (e.type === 'TradesTakenUp') taken.push(`${(e['labors'] as string[]).join('+')} by ${(e['ids'] as number[]).length}`);
        else if (e.type === 'ImmigrantsArrived') came += Number(e['count']);
      }
    });
    const rows: unknown[] = [];
    for (let half = 1; half <= YEARS * 2; half += 1) {
      const until = SHIFT + half * (DAYS_PER_YEAR / 2) * TICKS_PER_DAY;
      while (w.tick < until && w.readers.of<DwarvesReader>('10').population() > 0) {
        playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, until - w.tick));
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      const dwarves = w.readers.of<DwarvesReader>('10');
      const items = w.readers.of<ItemsReader>('13');
      const jobs = w.readers.of<JobsReader>('11');
      const adults = dwarves.adults();
      const row = {
        seed: SEED, off: process.env['T1844_OFF'] === '1', year: half / 2, living: dwarves.population(), adults: adults.length, came,
        left: adults.filter((id) => (entities.get(id, C.Labors)?.left?.length ?? 0) > 0).length, deaths, taken,
        food: food.reduce((n, id) => n + items.stock(id).total, 0), drink: items.stock('drink').total, wealth: Math.round(items.wealth()), jobs: jobs.counts(),
        hands: Object.fromEntries(labors.map((labor) => [labor, adults.filter((id) => jobs.laborEnabled(id, labor)).length])), done,
      };
      rows.push(row);
      console.log(`[t1844] ${JSON.stringify(row)}`);
      done = {}; deaths = []; taken = []; came = 0;
      mkdirSync('out', { recursive: true });
      writeFileSync('out/t1844.jsonl', rows.map((r) => `${JSON.stringify(r)}\n`).join(''));
    }
  }, 5 * 60 * 60_000);
});
