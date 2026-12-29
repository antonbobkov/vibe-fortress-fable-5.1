/** Who of a raid's party has not come to the muster, in words (27 § The muster): the question, the panel and the log say the same. */

import { C } from '@core/components';
import type { BuildingsReader } from '@systems/buildings';
import type { EntityId } from '@core/types';
import type { Muster, SortieOrder, SortieView } from '@systems/sorties';
import { listText, withArticle } from '../messages';
import { speciesOf, type SortieWords } from './words';

/** The most of them a line names. */
const NAMED = 4;

/** One of a party: a dwarf by name, dead or alive, an animal by its kind. */
export function calledName(ctx: SortieWords, id: EntityId): string {
  const { readers } = ctx;
  const name = readers.entities.get(id, C.Creature)?.name || (readers.has('14') ? readers.of<BuildingsReader>('14').deadName(id) : '');
  if (name !== '') return name;
  const species = speciesOf(ctx, id);
  const row = ctx.registry.table<{ id: string; name: string }>('creatures').byId(species);
  return row === undefined ? ctx.strings.get('ui.muster.one_dead') : withArticle(ctx.strings, row.name);
}

/** "Halla Wolfstone, Jarl Saltfoot and 2 more"; all of them with `most` Infinity. */
export function calledNames(ctx: SortieWords, ids: readonly EntityId[], most = NAMED): string {
  // One more would be a longer line than his name.
  const shown = ids.length <= most + 1 ? ids : ids.slice(0, most);
  const names = shown.map((id) => calledName(ctx, id));
  return listText(ctx.strings, ids.length > shown.length ? [...names, ctx.strings.get('ui.muster.more', { n: ids.length - shown.length })] : names, 'and');
}

/** Where they gather: "at the depot", or "at the wagon" where no depot stands (any more). */
export const musterPlace = ({ readers, strings }: Pick<SortieWords, 'readers' | 'strings'>): string =>
  strings.get(`ui.muster.where.${readers.has('14') && readers.of<BuildingsReader>('14').depots().length > 0 ? 'depot' : 'wagon'}`);

/** "asleep", "hurt", "on the way". */
export function missingWhy(ctx: SortieWords, missing: Muster['missing'][number]): string {
  const why = ctx.strings.get(`ui.muster.why.${missing.why}`);
  return missing.came === true && missing.why !== 'dead' ? ctx.strings.get('ui.muster.had_come', { why }) : why;
}

/** How many dwarves of a party had come and are not there now. */
export const goneAgain = (sortie: Pick<SortieView, 'members' | 'hands' | 'muster'>): number => dwarvesOf(sortie, (sortie.muster?.missing ?? []).filter((m) => m.came === true).map((m) => m.id)).length;

/** The dwarves among some of a party; the rest are animals. */
export const dwarvesOf = (sortie: Pick<SortieView, 'members' | 'hands'>, ids: readonly EntityId[]): readonly EntityId[] => ids.filter((id) => sortie.members.includes(id) || sortie.hands.includes(id));

/** The order as it would be if those who have come went now. */
export function orderOfHere(sortie: SortieView, here: readonly EntityId[]): SortieOrder {
  return { ...sortie.order, hands: sortie.hands.filter((id) => here.includes(id)), beasts: sortie.beasts.filter((id) => here.includes(id)) };
}
