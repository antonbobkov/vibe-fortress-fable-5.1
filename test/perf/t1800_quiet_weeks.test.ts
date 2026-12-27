/**
 * T-1800: how long a hall goes with nothing asked of the player, and how many guests come. Observation only; not part of
 * `npm test`. `T1800_CASES` names the halls, comma-separated `seed:peril:years`: the scripted hall played on, with every day
 * on which a guest came or one of `GUEST_ASKS` happened. Each hall writes a line to `out/t1800.jsonl`: its days, from which
 * any other rule for the chance of a day can be played over without another run.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1800_quiet_weeks.test.ts -f cases='["T1800_CASES=three-years:0:4"]'
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { GUEST_ASKS } from '@systems/immigration/guests';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

const CASES = (process.env['T1800_CASES'] ?? '').split(',').filter((c) => c !== '');

function hall(seed: string, peril: number, years: number): void {
  const w = threeYearsWorld(seed, peril);
  const days: [number, string][] = [];
  const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
  w.game.world.onEvents((batch) => { for (const e of batch) if (e.type === 'GuestCame' || e.type === 'GuestGone' || e.type === 'TravellerOffered' || GUEST_ASKS.includes(e.type)) days.push([day(), e.type === 'GuestCame' ? `GuestCame ${String(e['kind'])}` : e.type]); });
  const state = setupThreeYearsFortress(w);
  const t0 = Date.now();
  let failed: string | undefined;
  try {
    while (w.tick < years * DAYS_PER_YEAR * TICKS_PER_DAY) {
      playThreeYears(w, state, w.tick < 20 * TICKS_PER_DAY ? 100 : 300);
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
  } catch (error) { failed = String((error as Error).message).slice(0, 300); }
  mkdirSync('out', { recursive: true });
  const row = { seed, peril, years, played: day(), days, ...(failed === undefined ? {} : { failed }), ms: Date.now() - t0 };
  appendFileSync('out/t1800.jsonl', `${JSON.stringify(row)}\n`);
  console.log(`T1800 ${JSON.stringify(row)}`);
}

describe('T-1800 the quiet weeks', () => {
  for (const one of CASES) it(one, () => { const [seed, peril, years] = one.split(':'); hall(seed!, Number(peril), Number(years)); }, 18_000_000);
  it.skipIf(CASES.length > 0)('has halls to play', () => { /* T1800_CASES names them. */ });
});
