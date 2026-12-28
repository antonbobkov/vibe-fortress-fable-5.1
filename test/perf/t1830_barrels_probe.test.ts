/**
 * T-1830: what a stockpile's barrels cost and give: the three-year script's fortress on one seed, or a played save left
 * to itself, with each season's food rotted, drink made, haul jobs, hungry and thirsty dwarves, and the barrels standing
 * empty in stockpiles. A measurement, not a gate: it runs only with `T1830=1`.
 *
 *   T1830=1 PROBE_SEED=three-years-p2-3 PROBE_YEARS=3 PROBE_OUT=out/b.json npx vitest run -c vitest.perf.config.ts test/perf/t1830_barrels_probe.test.ts
 *   T1830=1 PROBE_SAVE=<file.deepholm> PROBE_DAYS=28 PROBE_OUT=... (the same command)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { ItemsReader } from '@systems/items';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';

const RUN = process.env['T1830'] === '1';
const SEED = process.env['PROBE_SEED'] ?? 'three-years-p2-3';
const PERIL = Number(process.env['PROBE_PERIL'] ?? (/-p(\d)-/.exec(SEED)?.[1] ?? '2'));
const SAVE = process.env['PROBE_SAVE'];
const DAYS = Number(process.env['PROBE_DAYS'] ?? Number(process.env['PROBE_YEARS'] ?? '3') * DAYS_PER_YEAR);
const OUT = process.env['PROBE_OUT'] ?? 'out/t1830.json';

type Game = Awaited<ReturnType<typeof loadGame>>['game'];
type Season = Record<string, number>;

/** Counts a game's events and, each day, what stands in its stockpiles. */
function watch(game: Game): { seasons: Season[]; day(): void } {
  const world = game.world;
  const readers = world.readers;
  const items = readers.of<ItemsReader>('13');
  const seasons: Season[] = [];
  let now: Season = {};
  let days = 0;
  const add = (key: string, n = 1): void => { now[key] = (now[key] ?? 0) + n; };
  world.onEvents((batch) => {
    for (const e of batch) {
      if (e.type === 'ItemRotted') {
        const id = Number(e['id']);
        if (!world.entities.has(id, C.Corpse)) add('rotted', items.get(id)?.count ?? 1);
      } else if (e.type === 'ItemCrafted') {
        if (String(e['recipeId']).startsWith('brew')) { add('brews'); add('drinkMade', items.get(Number(e['itemId']))?.count ?? 0); }
        if (e['recipeId'] === 'make_barrel') add('barrelsMade');
      } else if (e.type === 'JobCreated' && e['jobType'] === 'haul_to_stockpile') {
        const c = items.containerRecord(Number(e['target']));
        add(c !== undefined && c.contents.length === 0 ? 'haulsEmpty' : 'hauls');
      } else if (e.type === 'JobCompleted' && e['jobType'] === 'haul_to_stockpile') add('haulsDone');
      else if (e.type === 'Starving') add(`starving_${String(e['need'])}`);
      else if (e.type === 'WorkshopBlocked' && e['reason'] === 'no_empty_container') add('stillWaits');
      else if (e.type === 'CreatureDied' && e['faction'] === 'fortress') { add('died'); add(`died_${String(e['cause'])}`); }
    }
  });
  const day = (): void => {
    let empties = 0;
    let barrels = 0;
    let worst = 0;
    for (const sp of world.entities.with(C.Stockpile)) {
      if ((items.stockpile(sp)?.containersWanted.barrel ?? 0) <= 0) continue;
      let here = 0;
      for (const t of world.entities.get(sp, C.Zone)?.tiles ?? []) for (const id of items.at(t)) {
        const c = items.containerRecord(id);
        if (c?.classId !== 'barrel') continue;
        barrels += 1;
        if (c.contents.length === 0) here += 1;
      }
      empties += here;
      worst = Math.max(worst, here);
    }
    add('emptiesInPiles', empties);
    add('barrelsInPiles', barrels);
    now['worstPile'] = Math.max(now['worstPile'] ?? 0, worst);
    add('emptiesInAll', items.countAvailable({ emptyContainer: 'barrel' }));
    add('food', items.countAvailable({ edible: true }));
    add('drink', items.countAvailable({ drinkable: true }));
    // Food that lies in no barrel, bag or wagon.
    for (const id of world.entities.with(C.Item, C.Position)) {
      const it = items.get(id);
      if (it !== undefined && items.itemCategory(id).startsWith('food') && (it.flags & (ItemFlag.Merchant | ItemFlag.AtDepot)) === 0) add('foodLoose', it.count);
    }
    for (const id of world.entities.with(C.Needs, C.Labors)) {
      const needs = world.entities.get(id, C.Needs);
      add('dwarves');
      // (0 is sated; 67.5 is the critical threshold, 10 § Needs.)
      if ((needs?.hunger ?? 0) >= 67.5) add('hungry');
      if ((needs?.thirst ?? 0) >= 67.5) add('thirsty');
    }
    days += 1;
    if (days % DAYS_PER_SEASON !== 0) return;
    for (const key of ['emptiesInPiles', 'barrelsInPiles', 'emptiesInAll', 'food', 'drink', 'foodLoose']) now[key] = Math.round((now[key] ?? 0) / DAYS_PER_SEASON * 10) / 10;
    seasons.push(now);
    now = {};
  };
  return { seasons, day };
}

describe.runIf(RUN)('T-1830 barrels in the stockpiles', () => {
  it('plays and counts', async () => {
    let seasons: Season[];
    if (SAVE !== undefined) {
      const { game } = await loadGame(new Uint8Array(readFileSync(SAVE)), { now: () => 0 });
      const seen = watch(game);
      seasons = seen.seasons;
      for (let d = 0; d < DAYS; d += 1) { game.step(TICKS_PER_DAY); seen.day(); }
    } else {
      const w = threeYearsWorld(SEED, PERIL);
      const state = setupThreeYearsFortress(w);
      const seen = watch(w.game);
      seasons = seen.seasons;
      const end = DAYS * TICKS_PER_DAY;
      const bootstrap = 20 * TICKS_PER_DAY;
      let next = TICKS_PER_DAY;
      while (w.tick < end) {
        playThreeYears(w, state, Math.min(w.tick < bootstrap ? 100 : 300, (w.tick < bootstrap ? bootstrap : end) - w.tick));
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
        if (w.tick >= next) { seen.day(); next += TICKS_PER_DAY; }
      }
    }
    const total: Season = {};
    for (const s of seasons) for (const [k, v] of Object.entries(s)) total[k] = k === 'worstPile' ? Math.max(total[k] ?? 0, v) : Math.round(((total[k] ?? 0) + v) * 10) / 10;
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ run: SAVE ?? SEED, days: DAYS, total, seasons }, null, 1));
  });
});
