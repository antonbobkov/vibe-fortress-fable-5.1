/**
 * Several of the hall dying of thirst, or of hunger, at once (24 § Announcements and the log, Starving): the
 * first time in a dry or a hungry spell the day's line stops the game and says what can be done.
 */
import { C } from '@core/components';
import { NEED_MAX, TICKS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { DwarvesReader } from '@systems/dwarves';
import { DIRE_LEAST, DIRE_MOST, DIRE_ONE_IN, DIRE_SPELL_DAYS } from './constants';
import { brewWords, drinkStock, outsideFrozen } from './drink-low';
import { foodAtHand } from './food-at-hand';
import type { MessageEnv } from './messages';
import { shutAway } from './shut-in';

export type DireNeed = 'hunger' | 'thirst';

/** A spell of one need: the tick somebody was last said to be dying of it, and whether the game has stopped for it. */
export interface DireSpell { readonly last: number; readonly told: boolean }

/** The spells of both needs, as the UI state keeps them (saved). */
export type DireMemory = Readonly<Partial<Record<DireNeed, DireSpell>>>;

/** How many dying at once are several in a hall of so many: one in `DIRE_ONE_IN`, from `DIRE_LEAST` to `DIRE_MOST`, and never more than there are. */
export function severalOf(hall: number): number {
  return Math.min(hall, Math.max(DIRE_LEAST, Math.min(DIRE_MOST, Math.ceil(hall / DIRE_ONE_IN))));
}

/** Those at the end of the need now, less those shut away from the stores, who have a line of their own. */
function dying(readers: ReaderSet, need: DireNeed): { n: number; hall: number } {
  const hall = readers.has('10') ? readers.of<DwarvesReader>('10').list() : [];
  return { n: hall.filter((id) => (readers.entities.get(id, C.Needs)?.[need] ?? 0) >= NEED_MAX && !shutAway(readers, id, need)).length, hall: hall.length };
}

/** The spell with one more dying in it, and whether the game stops for it now: once a spell, as several are dying and the day's line, which names `named`, says so. */
export function direNews(readers: ReaderSet, need: DireNeed, before: DireSpell | undefined, named: number, tick: number): { spell: DireSpell; stop: boolean } {
  const told = before !== undefined && before.told && tick >= before.last && tick - before.last <= DIRE_SPELL_DAYS * TICKS_PER_DAY;
  if (told) return { spell: { last: tick, told }, stop: false };
  const { n, hall } = dying(readers, need);
  const stop = hall > 0 && Math.min(n, named) >= severalOf(hall);
  return { spell: { last: tick, told: stop }, stop };
}

/**
 * What can be done, in the words of the drink line and of the food hint: the drink that cannot be had, why no more is
 * brewed, and water; or the food at hand. A Hearth alert has a sentence of its own on the line.
 */
export function direWords(env: MessageEnv, need: DireNeed): string {
  const { readers, registry, strings } = env;
  if (need === 'hunger') {
    const food = foodAtHand(readers, registry, strings);
    return food.length === 0 ? strings.get('announce.dire.hunger.none') : strings.get('announce.dire.hunger', { food: food.join('; ') });
  }
  const stock = drinkStock(readers);
  if (stock !== null && stock.left > 0) return strings.get('announce.dire.thirst.left', { left: stock.left });
  const brew = brewWords(env);
  return [
    stock === null || stock.away === 0 ? '' : strings.get('announce.dire.thirst.away', { away: stock.away }),
    brew.key === 'no_brewer_hearth' ? '' : brew.text,
    strings.get(outsideFrozen(readers) ? 'announce.dire.thirst.frozen' : 'announce.dire.thirst.water'),
  ].filter((text) => text !== '').join(' ');
}

/** The saved spells, less what is no spell. */
export function readDire(saved: unknown): DireMemory {
  const out: Partial<Record<DireNeed, DireSpell>> = {};
  for (const need of ['hunger', 'thirst'] as const) {
    const spell = (saved as Record<string, Partial<DireSpell>> | undefined)?.[need];
    if (spell !== undefined && Number.isInteger(spell.last)) out[need] = { last: spell.last as number, told: spell.told === true };
  }
  return out;
}
