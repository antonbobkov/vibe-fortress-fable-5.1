/**
 * T-990: the played fixture with dug halls (`test/fixtures/played-halls.deepholm`), for the graphical
 * map's goldens: the three-year script's fortress (`three-years-p2-3` at peril 2) played by its
 * script, as the twenty-seed sweep plays it, to `PLAY_DAYS`, when its halls lie dug and furnished on
 * its hall level (the surface less `SURFACE_TO_HALL`) with its stair through the levels between, its
 * workshops underground, its stockpiles and its cave farm. Saved as `played-reference.ts` saves the
 * played fixture. `played_halls.test.ts` builds it again (with `PLAYED_HALLS_WRITE=1` it writes the
 * fixture), so it can be made again when the save format moves.
 */

import { fileURLToPath } from 'node:url';
import { saveGame } from '@app/game-save';
import { TICKS_PER_DAY } from '@core/constants';
import type { TestWorld } from '../scenarios/test-world';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  type FortressState,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';

export const PLAYED_HALLS_PATH = fileURLToPath(new URL('../fixtures/played-halls.deepholm', import.meta.url));
export const PLAYED_HALLS_SEED = 'three-years-p2-3';
export const PLAYED_HALLS_PERIL = 2;
/** The day the fortress is saved on (its first tick). */
export const PLAY_DAYS = 70;

/** The fortress played to the start of day `PLAY_DAYS + 1`, with its script's state. */
export function buildPlayedHalls(): { world: TestWorld; state: FortressState } {
  const w = threeYearsWorld(PLAYED_HALLS_SEED, PLAYED_HALLS_PERIL);
  const state = setupThreeYearsFortress(w);
  const end = PLAY_DAYS * TICKS_PER_DAY;
  const bootstrap = 20 * TICKS_PER_DAY;
  while (w.tick < end) {
    // The sweep's pace: the bootstrap's management every 100 ticks, then every 300.
    playThreeYears(w, state, Math.min(w.tick < bootstrap ? 100 : 300, (w.tick < bootstrap ? bootstrap : end) - w.tick));
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
  }
  return { world: w, state };
}

/** The fortress's save. */
export async function savePlayedHalls(w: TestWorld): Promise<Uint8Array> {
  return saveGame(w.game, { kind: 'manual' });
}
