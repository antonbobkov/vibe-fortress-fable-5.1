/**
 * A sulk as the map and Look show it (15 § Sulks; 23 § Graphical mode › Creatures; 24 § Inspection):
 * which sulk a dwarf is in now, read from what the readers keep, so it is the same after a load.
 *
 * - **A day off** lasts while 15's `dayOff` holds.
 * - **Any other sulk** shows for `SULK_SHOWN_HOURS` after it, from the dwarf's `got_it_out`, which
 *   every sulk gives the sulker: a weep by the `wept` it was given at the same tick, a quarrel by
 *   `argued`, a hoard by `hoarded`; a sulk with none of these (a tantrum, or one that found nothing
 *   to do) is `other`.
 */

import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { SULK_SHOWN_HOURS } from '../constants';

/** A sulk shown: 15's kinds that leave a thought of their own, and `other` for the rest. */
export type ShownSulk = 'day_off' | 'weep' | 'argue' | 'hoard' | 'other';

/** The thought each kind leaves on the sulker beside `got_it_out`. */
const KIND_THOUGHTS: readonly (readonly [ShownSulk, string])[] = [['weep', 'wept'], ['argue', 'argued'], ['hoard', 'hoarded']];

interface MoraleLike {
  dayOff?(id: EntityId): boolean;
}

/** The sulk a dwarf is in now, or null. */
export function sulkOf(readers: ReaderSet, registry: Registry, id: EntityId): ShownSulk | null {
  if (readers.has('15') && readers.of<MoraleLike>('15').dayOff?.(id) === true) return 'day_off';
  const mood = readers.entities.get(id, C.Mood);
  if (mood === undefined || mood.thoughts.length === 0) return null;
  const thoughts = registry.table<{ id: string }>('thoughts');
  if (!thoughts.has('got_it_out')) return null;
  const relief = thoughts.index('got_it_out');
  const after = readers.calendar.tick - SULK_SHOWN_HOURS * TICKS_PER_HOUR;
  const sulk = mood.thoughts.find((t) => t.thought === relief && t.startTick > after);
  if (sulk === undefined) return null;
  for (const [kind, thought] of KIND_THOUGHTS) {
    if (!thoughts.has(thought)) continue;
    const idx = thoughts.index(thought);
    if (mood.thoughts.some((t) => t.thought === idx && t.startTick === sulk.startTick)) return kind;
  }
  return 'other';
}
