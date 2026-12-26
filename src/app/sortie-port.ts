/**
 * How the hall's raids are fought: the app's side of 27's port (`src/systems/sorties/port.ts`). Only the app
 * may build a second world, so the system says who stepped off the map and gets a sealed end back. The fight's
 * record is made where the trials' are, so that the two differ in their seed alone.
 */

import type { SortiePort } from '@systems/sorties';
import type { HeadlessGame } from './headless';
import { FilmedFight } from './pocket-film';
import { recordMet, sortieRecord } from './sortie-record';

export function sortiePort(hall: HeadlessGame): SortiePort {
  return {
    record: ({ order, startTick, visit, members, means }) => sortieRecord(hall, order, startTick, visit, members, means),
    meets: (input, order, startTick) => recordMet(hall, input, order, startTick),
    open: (input) => new FilmedFight(input, hall.registry),
  };
}
