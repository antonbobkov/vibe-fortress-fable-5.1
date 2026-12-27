/**
 * 10 § The harvest evening: how many halls can lay the table, and what it costs them before winter. Observation only; not part
 * of `npm test`. `HARVEST_CASES` names the halls, comma-separated `seed:peril:years:answer`: the scripted hall played on, which
 * sows and brews as ever and does nothing for the evening; `answer` is what it says to it (midwinter is always called). Each
 * hall writes a line to `out/harvest.jsonl`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/harvest_evening.test.ts -f cases='["HARVEST_CASES=three-years:0:3:yes"]'
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { WeatherReader } from '@systems/weather';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

const CASES = (process.env['HARVEST_CASES'] ?? '').split(',').filter((c) => c !== '');

function hall(seed: string, peril: number, years: number, answer: string): void {
  const w = threeYearsWorld(seed, peril);
  const out: Record<string, unknown>[] = [];
  const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const items = (): ItemsReader => w.readers.of<ItemsReader>('13');
  const dwarves = (): DwarvesReader => w.readers.of<DwarvesReader>('10');
  const store = (): Record<string, number> => ({ hall: dwarves().list().length, crops: items().count('plant_food'), drink: items().count('drink'), easy: items().count('easy_meal'), fine: items().count('fine_meal') + items().count('lavish_meal') });
  const kept = new Set(['HarvestBrought', 'HarvestPassed', 'HarvestEvening', 'HarvestLine', 'MidwinterFeast', 'MidwinterPutOff']);
  let ask: string | null = null;
  w.game.world.onEvents((batch) => {
    for (const e of batch as readonly GameEvent[]) {
      if (e.type === 'HarvestOffered') { ask = 'AnswerHarvest'; out.push({ day: day(), type: e.type, view: dwarves().harvest(), ...store() }); }
      else if (e.type === 'MidwinterOffered') { ask = 'AnswerMidwinter'; out.push({ day: day(), type: e.type, ...store() }); }
      else if (kept.has(e.type)) out.push({ day: day(), ...e, store: store() });
    }
  });
  const state = setupThreeYearsFortress(w);
  const t0 = Date.now();
  let failed: string | undefined;
  let seen = 0;
  try {
    while (w.tick < years * DAYS_PER_YEAR * TICKS_PER_DAY) {
      playThreeYears(w, state, w.tick < 20 * TICKS_PER_DAY ? 100 : 300);
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      if (ask !== null) { w.game.world.applyCommand({ type: ask, answer: ask === 'AnswerHarvest' ? answer : 'yes' } as never); ask = null; }
      const at = day() % DAYS_PER_YEAR;
      // The eve of the evening, the days round it and the first of winter; and the sky at each sunset it may be kept.
      if (day() !== seen && [47, 74, 75, 76, 77, 78, 85, 97, 0].includes(at)) { seen = day(); out.push({ day: seen, type: 'store', sky: w.readers.of<WeatherReader>('06').state(), ...store(), view: at === 74 || at === 75 ? dwarves().harvest() : undefined }); }
    }
  } catch (error) { failed = String((error as Error).message).slice(0, 300); }
  mkdirSync('out', { recursive: true });
  const row = { seed, peril, years, answer, played: day(), rows: out, ...(failed === undefined ? {} : { failed }), ms: Date.now() - t0 };
  appendFileSync('out/harvest.jsonl', `${JSON.stringify(row)}\n`);
  console.log(`HARVEST ${JSON.stringify(row)}`);
}

describe('the harvest evening in halls played by script', () => {
  for (const one of CASES) it(one, () => { const [seed, peril, years, answer] = one.split(':'); hall(seed!, Number(peril), Number(years), answer!); }, 18_000_000);
  it.skipIf(CASES.length > 0)('has halls to play', () => { /* HARVEST_CASES names them. */ });
});
