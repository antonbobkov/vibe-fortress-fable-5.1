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
import type { HeldDwarf, PlaceView, SortieOrder, SortiesReader, SortieView } from '@systems/sorties';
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

/** What the hall calls the place of a key: "Reedmoor". */
export function placeWords(ctx: SortieWords, key: string): string {
  const place = placeOf(ctx, key);
  return place === undefined ? ctx.strings.get('ui.sorties.somewhere') : placeCalled(ctx.strings, ctx.registry, place);
}

/** "held at Reedmoor", as the roll has it. */
export const heldAt = (ctx: SortieWords, held: Pick<HeldDwarf, 'place'>): string => ctx.strings.get('ui.sorties.held_at', { place: placeWords(ctx, held.place) });

/** Those of the hall who are not at home, for its roll: the party that is out in one row, then each of the held; `n` of them in all. */
export function awayRoll(ctx: SortieWords): { readonly n: number; readonly rows: readonly { readonly id: EntityId; readonly who: string; readonly where: string; readonly held: boolean }[] } {
  if (!ctx.readers.has('27')) return { n: 0, rows: [] };
  const sorties = ctx.readers.of<SortiesReader>('27');
  const out = sorties.current();
  // One whom the place kept has a row of his own from the day the others are home.
  const party = out === undefined ? [] : [...out.members, ...out.hands].filter((id) => { const away = sorties.awayAt(id); return away !== undefined && away.held !== true; });
  const held = sorties.held?.() ?? [];
  const lead = party[0];
  return {
    n: party.length + held.length,
    rows: [
      ...(out === undefined || lead === undefined ? [] : [{
        id: lead, held: false, who: ctx.strings.get('ui.units.away_party', { n: party.length, party: sortieTitle(ctx, out.order) }),
        where: out.due === undefined ? '' : ctx.strings.get('ui.units.away_until', { date: sortieDate(ctx.strings, out.due) }),
      }]),
      ...held.map((h) => ({ id: h.id, held: true, who: nameOf(ctx, h.id), where: heldAt(ctx, h) })),
    ],
  };
}

/**
 * What a warning ends with while a party of ours is out (§ Player-facing behavior, T-1802): how many of ours are away, where,
 * that they know nothing of it, and till when. Once their runner has told that it is done they are on the way home; those who
 * wait in the hills know. Null with nobody out.
 */
export function awayWarned(ctx: SortieWords): string | null {
  const out = ctx.readers.has('27') ? ctx.readers.of<SortiesReader>('27').current() : undefined;
  if (out?.state !== 'away') return null;
  const sorties = ctx.readers.of<SortiesReader>('27');
  const n = [...out.members, ...out.hands].filter((id) => sorties.awayAt(id) !== undefined).length;
  if (n === 0) return null;
  const s = ctx.strings;
  const late = out.due === undefined || out.overdue === true || out.due <= ctx.readers.calendar.tick;
  return `${s.get(`announce.away_warned.${out.runner === undefined ? 'there' : 'road'}`, { n, place: placeWords(ctx, out.order.place) })} ${late ? s.get('announce.away_warned.late') : s.get('announce.away_warned.due', { date: sortieDate(s, out.due as Tick) })}`;
}

/** Some of the hall by name. */
export const namesOf = (ctx: SortieWords, ids: readonly EntityId[]): string => listText(ctx.strings, ids.map((id) => nameOf(ctx, id)), 'and');

export const nameOf = (ctx: SortieWords, id: EntityId): string => ctx.readers.entities.get(id, C.Creature)?.name || ctx.strings.get('announce.unknown_dwarf');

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
    if (n > 0) parts.push(ctx.strings.get('ui.sorties.squad_n', { squad: squad.name, n }));
  }
  // Scouts, and fighters whose squad is no more.
  if (sortie.order.way === 'scout') parts.push(...sortie.members.map((id) => nameOf(ctx, id)));
  else if (left > 0) parts.push(ctx.strings.get('ui.sorties.fighters_n', { n: left }));
  parts.push(...sortie.hands.map((id) => nameOf(ctx, id)));
  const beasts = beastsText(ctx, sortie.beasts.map((id) => speciesOf(ctx, id)));
  if (beasts !== '') parts.push(beasts);
  return listText(ctx.strings, parts, 'and');
}

/** Those of it who are with it still: once it is told of, those who came home. */
export function stillWith(sortie: Pick<SortieView, 'members' | 'hands' | 'beasts' | 'told'>): Pick<SortieView, 'members' | 'hands' | 'beasts'> {
  const { members, hands, beasts, told } = sortie;
  if (told === undefined) return { members, hands, beasts };
  return { members: members.filter((id) => told.home.includes(id)), hands: hands.filter((id) => told.home.includes(id)), beasts: beasts.filter((id) => told.beasts.includes(id)) };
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
    text: strings.get(told.taken === undefined ? 'ui.sorties.told' : 'ui.sorties.told_taken', { outcome: strings.get(`ui.sorties.outcome.${told.outcome}`), n: told.home.length, of, taken: told.taken?.length ?? 0 }),
    tone: told.outcome === 'lost' ? 'bad' : told.outcome === 'turned_back' || told.dead.length > 0 || told.taken !== undefined ? 'alert' : 'good',
  };
}
