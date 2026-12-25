/**
 * A raid of the hall's own in words (27; `ui-screens/panels.md` § Our raids): its name, who is with it,
 * its days, how it went. A player reads "our raid on Cinder Hole"; the code says sortie. The drawing
 * is the panel's and the send screen's.
 */

import { dayOfSeasonOf, SEASON_NAMES, seasonOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, Tick } from '@core/types';
import type { PlaceView, SortieOrder, SortiesReader, SortieView } from '@systems/sorties';
import { listText, speciesPlural, withArticle } from '../messages';
import { placeCalled } from '../place-lines';
import type { Strings } from '../strings';

export interface SortieWords {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
}

/** "9 Summer". */
export function sortieDate(strings: Strings, tick: Tick): string {
  return strings.get('ui.sorties.date', { day: dayOfSeasonOf(tick), season: strings.get(`ui.season.${SEASON_NAMES[seasonOf(tick)] ?? 'spring'}`) });
}

/** Whole days from now to a tick, a day begun counted whole; 0 for a tick that is past. */
export function daysTo(now: Tick, tick: Tick): number {
  return Math.max(0, Math.ceil((tick - now) / TICKS_PER_DAY));
}

/** The place of an order as the hall calls it. */
export function placeOf(ctx: SortieWords, key: string): PlaceView | undefined {
  return ctx.readers.has('27') ? ctx.readers.of<SortiesReader>('27').seenPlace(key) : undefined;
}

/** "Our raid on Cinder Hole", "Our scouts to a cave". */
export function sortieTitle(ctx: SortieWords, order: Pick<SortieOrder, 'place' | 'way'>): string {
  const place = placeOf(ctx, order.place);
  return ctx.strings.get(order.way === 'scout' ? 'ui.sorties.scouts_to' : 'ui.sorties.raid_on', { place: place === undefined ? ctx.strings.get('ui.sorties.somewhere') : placeCalled(ctx.strings, ctx.registry, place) });
}

const nameOf = (ctx: SortieWords, id: EntityId): string => ctx.readers.entities.get(id, C.Creature)?.name || ctx.strings.get('announce.unknown_dwarf');

/** "2 mules and a camel", animals by their kinds; '' for none. */
export function beastsText(ctx: SortieWords, species: readonly string[]): string {
  const kinds = [...new Set(species)];
  const rows = ctx.registry.table<{ id: string; name: string; plural?: string }>('creatures');
  return listText(ctx.strings, kinds.map((id) => {
    const n = species.filter((s) => s === id).length;
    return n === 1 ? withArticle(ctx.strings, rows.byId(id)?.name ?? id) : `${n} ${speciesPlural(rows.byId(id))}`;
  }), 'and');
}

export const speciesOf = (ctx: SortieWords, id: EntityId): string => ctx.registry.table<{ id: string }>('creatures').byIndex(ctx.readers.entities.get(id, C.Creature)?.species ?? -1)?.id ?? '';

/** Who is with it: "The Iron Shields (6), Mette Boarspark and 2 mules"; scouts by their names. */
export function partyText(ctx: SortieWords, sortie: Pick<SortieView, 'order' | 'members' | 'hands' | 'beasts'>): string {
  const { entities } = ctx.readers;
  const parts: string[] = [];
  let left = sortie.members.length;
  for (const id of sortie.order.squads) {
    const squad = entities.get(id, C.Squad);
    if (squad === undefined) continue;
    const n = sortie.members.filter((m) => squad.members.includes(m)).length;
    left -= n;
    parts.push(ctx.strings.get('ui.sorties.squad_n', { squad: squad.name, n }));
  }
  // Scouts, and fighters whose squad is no more.
  if (sortie.order.way === 'scout') parts.push(...sortie.members.map((id) => nameOf(ctx, id)));
  else if (left > 0) parts.push(ctx.strings.get('ui.sorties.fighters_n', { n: left }));
  parts.push(...sortie.hands.map((id) => nameOf(ctx, id)));
  const beasts = beastsText(ctx, sortie.beasts.map((id) => speciesOf(ctx, id)));
  if (beasts !== '') parts.push(beasts);
  return listText(ctx.strings, parts, 'and');
}

/** Its orders: "storm; turn back when a third are down"; '' for scouts, who have none. */
export function orderText(strings: Strings, order: Pick<SortieOrder, 'way' | 'turnBack'>): string {
  if (order.way === 'scout') return '';
  return strings.get('ui.sorties.orders', { way: strings.get(`ui.sorties.go_in.${order.way}`), turn: strings.get(`ui.sorties.turn_short.${order.turnBack}`) });
}

/** How it went and who came home: "won: 6 of 6 came home"; null until the hall has been told. */
export function toldText(strings: Strings, sortie: SortieView): { readonly text: string; readonly tone: 'good' | 'alert' | 'bad' } | null {
  const { told } = sortie;
  if (told === undefined) return null;
  const of = sortie.members.length + sortie.hands.length;
  return {
    text: strings.get('ui.sorties.told', { outcome: strings.get(`ui.sorties.outcome.${told.outcome}`), n: told.home.length, of }),
    tone: told.outcome === 'lost' ? 'bad' : told.outcome === 'turned_back' || told.dead.length > 0 ? 'alert' : 'good',
  };
}
