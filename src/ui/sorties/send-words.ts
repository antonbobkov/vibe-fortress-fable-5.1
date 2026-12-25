/**
 * What the send screen says of an order (`ui-screens/menus-and-world.md` § Sending a raid): why it would be refused,
 * how the trial fights stand and what is lost if nobody comes home, all in plain words.
 */

import { C } from '@core/components';
import type { Reckoning, Spread } from '@core/reckoning';
import type { EntityId } from '@core/types';
import { SORTIE_HOME_FLOOR, SORTIE_LARDER_KEEP_DAYS, type SortieCheck, type SortieOrder, type SortieRefusal, type TurnBack } from '@systems/sorties';
import type { ThreatsReader } from '@systems/threats/reader';
import { listText, materialItemName, speciesPlural } from '../messages';
import type { Strings } from '../strings';
import { beastsText, placeOf, sortieTitle, speciesOf, type SortieWords } from './words';

const nameOf = (ctx: SortieWords, id: EntityId): string => ctx.readers.entities.get(id, C.Creature)?.name || ctx.strings.get('announce.unknown_dwarf');
const FIRST_NAME = /^\S+/u;
const shortName = (ctx: SortieWords, id: EntityId): string => FIRST_NAME.exec(nameOf(ctx, id))?.[0] ?? '';

/** Why an order would be refused, one line. */
export function refusalText(ctx: SortieWords, order: SortieOrder, refusal: SortieRefusal): string {
  const { strings } = ctx;
  const n = refusal.n ?? 0;
  const say = (key: string, params: Record<string, string | number> = {}): string => strings.get(`ui.send_sortie.no.${key}`, params);
  switch (refusal.reason) {
    case 'one_out': return say('one_out', { party: sortieTitle(ctx, { place: refusal.place ?? '', way: 'storm' }) });
    case 'out_of_reach': return say('out_of_reach', { days: n });
    case 'home_floor': return say('home_floor', { floor: SORTIE_HOME_FLOOR, n });
    case 'short_supplies': return say(refusal.what === 'drinks' ? 'short_drinks' : 'short_meals', { needs: refusal.needs ?? 0, n, days: SORTIE_LARDER_KEEP_DAYS });
    case 'too_few': {
      const only = refusal.ids?.[0];
      if (order.way === 'scout') return say('no_scout');
      if (order.squads.length === 0) return say('no_squad');
      return only === undefined ? say('nobody_fit') : say('one_fit', { dwarf: nameOf(ctx, only), name: shortName(ctx, only) });
    }
    case 'threat_near': {
      const key = `ui.send_sortie.no.threat_near.${refusal.kind ?? ''}`;
      return strings.has(key) ? strings.get(key) : say('threat_near');
    }
    case 'not_known': return say('not_known');
    case 'winter_closed': return say('winter_closed');
    default: return say('not_found');
  }
}

/** The dwarves down at which a party of `n` turns for home; null for never. */
export function turnBackAt(turn: TurnBack, n: number): number | null {
  return turn === 'never' ? null : turn === 'first' ? 1 : Math.max(1, Math.ceil(n / (turn === 'third' ? 3 : 2)));
}

/** How far the trials have come: what the lamps' heading says. */
export function trialsText(strings: Strings, r: Reckoning): string {
  if (r.run === 0) return strings.get('ui.send_sortie.trying');
  if (!r.enough) return strings.get('ui.send_sortie.trying_n', { n: r.run });
  return strings.get(r.run < r.of ? 'ui.send_sortie.tried_more' : 'ui.send_sortie.tried', { n: r.run });
}

/** "none, 3 at worst", "2 each time". */
export function spreadText(strings: Strings, s: Spread): string {
  const usual = s.usual === 0 ? strings.get('ui.send_sortie.none') : `${s.usual}`;
  return s.usual === s.most ? strings.get('ui.send_sortie.each_time', { n: usual }) : strings.get('ui.send_sortie.at_worst', { usual, most: s.most });
}

/** What the trials cannot rule out; '' until there are enough of them. */
export function riskText(strings: Strings, r: Reckoning): string {
  if (!r.enough) return '';
  if (r.mayLoseOneIn < 2) return strings.get('ui.send_sortie.risk_high');
  return strings.get(r.lost === 0 ? 'ui.send_sortie.risk_none_lost' : 'ui.send_sortie.risk', { n: r.mayLoseOneIn });
}

/** What came home in most trials: "12 brimstone and 3 ember newts"; '' for nothing yet. */
export function takingsText(ctx: SortieWords, r: Reckoning): string {
  const items = ctx.registry.table<{ id: string; name: string; plural?: string; category?: string }>('items');
  const beasts = ctx.registry.table<{ id: string; name: string; plural?: string }>('creatures');
  const materials = ctx.registry.table<{ id: string; name: string }>('materials');
  return listText(ctx.strings, r.takings.map(({ good, material, count }) => {
    const beast = beasts.byId(good);
    const item = items.byId(good);
    const words = beast !== undefined ? (count === 1 ? beast.name : speciesPlural(beast)) : item === undefined ? good : materialItemName(materials.byId(material ?? '')?.name ?? '', item, count);
    return `${count} ${words}`;
  }), 'and');
}

/** "We lose 7 dwarves and 2 mules, and kit worth 2,340 ☼. The hall goes on with 53 grown dwarves." */
export function worstText(ctx: SortieWords, order: SortieOrder, check: SortieCheck): string {
  const { strings } = ctx;
  const dwarves = check.goes.length + order.hands.length;
  const beasts = beastsText(ctx, order.beasts.map((id) => speciesOf(ctx, id)));
  const who = listText(strings, [strings.get('ui.send_sortie.dwarves', { n: dwarves }), ...(beasts === '' ? [] : [beasts])], 'and');
  return strings.get(check.kitWorth > 0 ? 'ui.send_sortie.worst' : 'ui.send_sortie.worst_no_kit', { who, worth: Math.round(check.kitWorth).toLocaleString('en-US'), n: check.home });
}

/** That goblin raids may come while they are away, by the first date the Threats panel gives; '' while none can. */
export function raidsMeanwhile(ctx: SortieWords, due: { readonly year: number; readonly season: number }): string {
  if (!ctx.readers.has('18')) return '';
  const first = ctx.readers.of<ThreatsReader>('18').schedulePreview()['raid'];
  if (first === null || first === undefined) return '';
  const from = first.year * 4 + ['spring', 'summer', 'autumn', 'winter'].indexOf(first.season);
  return from <= due.year * 4 + due.season ? ctx.strings.get('ui.send_sortie.raids_meanwhile') : '';
}

export { placeOf };
