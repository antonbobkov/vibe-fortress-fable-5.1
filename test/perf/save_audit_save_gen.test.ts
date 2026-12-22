/**
 * Save audit (2026-12-22, reports/audits/2026-12-22-save-load.md): saves of the three-year fortress made
 * by this checkout's own code, for `save_audit_old_saves.test.ts` to load on a later build. Copied into
 * an older commit's test/perf/ to make that build's saves:
 *   GEN_OUT=<dir> GEN_SEED=p4-1 GEN_DAYS=30,75 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_save_gen.test.ts
 */
import { it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { saveGame } from '@app/game-save';
import { TICKS_PER_DAY } from '@core/constants';
import { playThreeYears, setupThreeYearsFortress, checkFortressWorkOrders, checkFortressRooms, checkFortressCaveFarm, checkFortressDefense, threeYearsWorld } from '../scenarios/three_years_fortress';

const OUT = process.env['GEN_OUT'] ?? 'out';
const SEED = process.env['GEN_SEED'] ?? 'p4-1';
const DAYS = (process.env['GEN_DAYS'] ?? '30,75').split(',').map(Number);
it.skipIf(process.env['GEN_OUT'] === undefined)('makes saves', async () => {
  mkdirSync(OUT, { recursive: true });
  const w = threeYearsWorld(`three-years-${SEED}`, Number(SEED[1]));
  const state = setupThreeYearsFortress(w);
  for (const day of DAYS) {
    while (w.tick < day * TICKS_PER_DAY) {
      playThreeYears(w, state, Math.min(300, day * TICKS_PER_DAY - w.tick));
      checkFortressWorkOrders(w, state); checkFortressRooms(w, state); checkFortressCaveFarm(w, state); checkFortressDefense(w, state);
    }
    const blob = await saveGame(w.game, { kind: 'manual' });
    writeFileSync(`${OUT}/${SEED}-day${day}.deepholm`, blob);
    writeFileSync(`${OUT}/${SEED}-day${day}.hash`, w.hash() + '\n');
    console.log(`[save-gen] day ${day} tick ${w.tick} ${blob.byteLength} bytes`);
  }
}, 1_800_000);
