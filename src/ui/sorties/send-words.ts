/**
 * What the send screen says of an order (`ui-screens/menus-and-world.md` § Sending a raid): why it would be refused,
 * how the trial fights stand and what is lost if nobody comes home, all in plain words.
 */

import { C } from '@core/components';
import type { Reckoning, Spread } from '@core/reckoning';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { HealthReader } from '@systems/health/reader';
import { HOME_DAY_WORTH, placeKind, SORTIE_HOME_FLOOR, SORTIE_LARDER_KEEP_DAYS, type LostThing, type PlaceView, type SortieCheck, type SortieChoice, type SortieOrder, type SortieRefusal, type SortiesReader, type TurnBack } from '@systems/sorties';
import type { ThreatsReader } from '@systems/threats/reader';
import { listText, speciesPlural } from '../messages';
import { goodName, placeGoodText, takingsWorth } from '../place-lines';
import type { Strings } from '../strings';
import { beastsText, namesOf, sortieTitle, speciesOf, type SortieWords } from './words';
import { kinAt, wornByThem, type Offer } from './draft';
import { thingsText } from './grudge-words';
import type { Want } from './wants';

const nameOf = (ctx: SortieWords, id: EntityId): string => ctx.readers.entities.get(id, C.Creature)?.name || ctx.strings.get('announce.unknown_dwarf');
const FIRST_NAME = /^\S+/u;
const shortName = (ctx: SortieWords, id: EntityId): string => FIRST_NAME.exec(nameOf(ctx, id))?.[0] ?? '';

/** Why an order would be refused, one line. */
export function refusalText(ctx: SortieWords, order: SortieOrder, refusal: SortieRefusal): string {
  const { strings } = ctx;
  const { reason, n = 0, needs = 0 } = refusal;
  const say = (key: string, params: Record<string, string | number> = {}): string => strings.get(`ui.send_sortie.no.${key}`, params);
  if (reason === 'one_out') return say('one_out', { party: sortieTitle(ctx, ctx.readers.of<SortiesReader>('27').current()?.order ?? { place: refusal.place ?? '', way: 'storm' }) });
  if (reason === 'out_of_reach') return say('out_of_reach', { days: n });
  if (reason === 'home_floor') return say('home_floor', { floor: SORTIE_HOME_FLOOR, n });
  if (reason === 'short_supplies') return say(refusal.what === 'drinks' ? 'short_drinks' : 'short_meals', { needs, n, days: SORTIE_LARDER_KEEP_DAYS });
  if (reason === 'too_few') {
    const only = refusal.ids?.[0];
    if (order.way === 'scout') return say('no_scout');
    if (order.squads.length === 0) return say('no_squad');
    return only === undefined ? say('nobody_fit') : say('one_fit', { dwarf: nameOf(ctx, only), name: shortName(ctx, only) });
  }
  if (reason === 'threat_near') {
    const key = `ui.send_sortie.no.threat_near.${refusal.kind ?? ''}`;
    return strings.has(key) ? strings.get(key) : say('threat_near');
  }
  return say(reason === 'not_known' || reason === 'winter_closed' ? reason : 'not_found');
}

/** The dwarves down at which a party of `n` turns for home; null for never. */
export function turnBackAt(turn: TurnBack, n: number): number | null {
  return turn === 'never' ? null : turn === 'first' ? 1 : Math.max(1, Math.ceil(n / (turn === 'third' ? 3 : 2)));
}

/** Half the trials or more turned for home at the order: a party told to stay longer wins some of those, and is lost in others. */
export const turnsEarly = (r: Reckoning): boolean => r.enough && r.turnedBack * 2 >= r.run;

/** How far the trials have come: what the lamps' heading says. */
export function trialsText(strings: Strings, r: Reckoning, way: SortieOrder['way']): string {
  if (r.run === 0) return strings.get('ui.send_sortie.trying');
  if (!r.enough) return strings.get('ui.send_sortie.trying_n', { n: r.run });
  return strings.get(`ui.send_sortie.${r.run < r.of ? 'tried_more' : 'tried'}.${way === 'sneak' ? 'sneak' : 'storm'}`, { n: r.run });
}

/** "none, 3 at worst", "2 each time". */
export function spreadText(strings: Strings, s: Spread): string {
  const usual = s.usual === 0 ? strings.get('ui.send_sortie.none') : `${s.usual}`;
  return s.usual === s.most ? strings.get('ui.send_sortie.each_time', { n: usual }) : strings.get('ui.send_sortie.at_worst', { usual, most: s.most });
}

/** What a clean count cannot show: said with every one, as a limit of the trials and not as the odds; '' once one was lost. */
export function unseenText(strings: Strings, r: Reckoning): string {
  return r.lost > 0 || r.mayLoseOneIn < 2 ? '' : strings.get('ui.send_sortie.unseen', { n: r.mayLoseOneIn });
}

/** What of the hall's own came home in most trials. */
const oursHome = (ctx: SortieWords, r: Reckoning, place: string): LostThing[] => {
  const there = ctx.readers.of<SortiesReader>('27').lostAt(place);
  return r.ours.flatMap(({ key, count }) => there.filter((t) => t.key === key).map(({ thing }) => ({ ...thing, count, worth: (thing.worth * count) / thing.count })));
};

/** What came home in most trials: "our 5 iron bars, 12 brimstone and 3 ember newts", without the counts where the trials only guess at the place; '' for nothing yet. */
export function takingsText(ctx: SortieWords, r: Reckoning, place: string): string {
  const items = ctx.registry.table<{ id: string; name: string; plural?: string; category?: string }>('items');
  const beasts = ctx.registry.table<{ id: string; name: string; plural?: string }>('creatures');
  const materials = ctx.registry.table<{ id: string; name: string }>('materials');
  const ours = oursHome(ctx, r, place);
  return listText(ctx.strings, [...(ours.length === 0 ? [] : [thingsText(ctx.strings, ctx.registry, ours, 0, true).text]), ...r.takings.map(({ good, material, count }) => {
    const beast = beasts.byId(good);
    const item = items.byId(good);
    const n = r.about ? 2 : count;
    const words = beast !== undefined ? (n === 1 ? beast.name : speciesPlural(beast)) : item === undefined ? good : goodName(ctx.strings, ctx.registry, good, materials.byId(material ?? '')?.name ?? '', material ?? '', item, n);
    return r.about ? words : `${count} ${words}`;
  })], 'and');
}

/** The skills a fighter lives by; of the weapons only his best counts. */
const WEAPON_SKILLS: readonly string[] = ['sword', 'axe', 'mace', 'hammer', 'spear', 'dagger', 'pick', 'crossbow', 'bow', 'sling', 'unarmed'];
const GUARD_SKILLS: readonly string[] = ['shield', 'armor_use', 'dodge'];

/**
 * Whether those who go have more of the hall's fighting skill than all the soldiers who stay: a hall was overrun
 * three days after its best squad had left it, and never so when it sent another (T-1650).
 */
export function bestGo(ctx: SortieWords, choice: SortieChoice, goes: readonly EntityId[]): boolean {
  const skills = ctx.registry.table('skills');
  const skill = (id: EntityId): number => {
    const level = (name: string): number => ctx.readers.entities.get(id, C.Skills)?.level[skills.index(name)] ?? 0;
    return Math.max(...WEAPON_SKILLS.map(level)) + GUARD_SKILLS.reduce((sum, name) => sum + level(name), 0);
  };
  const sum = (ids: readonly EntityId[]): number => ids.reduce((n, id) => n + skill(id), 0);
  return sum(goes) > sum(choice.squads.flatMap((q) => q.goes).filter((id) => !goes.includes(id)));
}

/**
 * What the likely goods are worth, held against what the same dwarves would make at home (27 § Is it worth the walk);
 * '' before the odds can be read. `poor`: the days are worth more than the goods.
 */
export function tradeText(ctx: SortieWords, r: Reckoning, check: SortieCheck, order: SortieOrder, wants: readonly Want[]): { readonly text: string; readonly poor: boolean } {
  if (!r.enough) return { text: '', poor: false };
  const { strings, registry } = ctx;
  const round = (n: number): string => (Math.round(n / 10) * 10).toLocaleString('en-US');
  const worth = takingsWorth(registry, r.takings) + oursHome(ctx, r, order.place).reduce((sum, t) => sum + t.worth, 0);
  const home = (check.goes.length + order.hands.length) * check.days.total * HOME_DAY_WORTH;
  const poor = worth < home;
  const want = wants.find((w) => r.takings.some((t) => w.covers(t)));
  const verdict = !poor ? '' : ` ${want === undefined ? strings.get('ui.send_sortie.poor_trade') : strings.get('ui.send_sortie.poor_but_wanted', { want: want.word })}`;
  return { text: strings.get('ui.send_sortie.worth', { worth: round(worth), home: round(home) }) + verdict, poor };
}

/** "We lose 7 dwarves and 2 mules, and kit worth 2,340 ☼. The hall goes on with 53 grown dwarves." */
export function worstText(ctx: SortieWords, order: SortieOrder, check: SortieCheck): string {
  const { strings } = ctx;
  const dwarves = check.goes.length + order.hands.length;
  const beasts = beastsText(ctx, order.beasts.map((id) => speciesOf(ctx, id)));
  const who = listText(strings, [strings.get('ui.send_sortie.dwarves', { n: dwarves }), ...(beasts === '' ? [] : [beasts])], 'and');
  return strings.get(check.kitWorth > 0 ? 'ui.send_sortie.worst' : 'ui.send_sortie.worst_no_kit', { who, worth: Math.round(check.kitWorth).toLocaleString('en-US'), n: check.home });
}

/** A line of what may be taken first: "Einar and Ketil, in the cage", "their weapons", "5 rough emeralds". */
export function offerText(ctx: SortieWords, offer: Offer, counted: boolean): string {
  const { strings } = ctx;
  if (offer.id !== 'captive') return offer.good === undefined ? '' : placeGoodText(strings, ctx.registry, offer.good, counted);
  if (offer.kin.length === 0) return strings.get('ui.send_sortie.whoever_caged');
  const names = listText(strings, offer.kin.map((id) => shortName(ctx, id)), 'and');
  return strings.get(offer.good === undefined ? 'ui.send_sortie.kin_caged' : 'ui.send_sortie.kin_and_others_caged', { names });
}

/** Said under the goods to choose from: why there are none, or what a sneak cannot have; '' for nothing. */
export function offerNote(ctx: SortieWords, place: PlaceView, way: SortieOrder['way'], offers: number): string {
  const { strings, registry } = ctx;
  const worn = way === 'sneak' ? (place.goods ?? []).filter(wornByThem).map((g) => placeGoodText(strings, registry, g, false)).filter((w) => w !== '') : [];
  if (worn.length > 0) return strings.get('ui.send_sortie.only_by_storm', { goods: listText(strings, worn, 'and') });
  if (offers > 0) return '';
  if ((place.goods ?? []).length > 0) return strings.get('ui.send_sortie.take_beasts_last');
  return strings.get(place.known === 'scouted' ? 'ui.send_sortie.take_nothing_left' : 'ui.send_sortie.take_nothing_known');
}

/** Whether a raid of the hall's own has been to a goblin camp before, and is told of. */
const struckGoblins = (ctx: SortieWords): boolean => {
  const sorties = ctx.readers.of<SortiesReader>('27');
  return sorties.sent().some((s) => {
    const place = s.told === undefined || s.order.way === 'scout' ? undefined : sorties.seenPlace(s.order.place);
    return place !== undefined && placeKind(ctx.registry, place.kind).offends.includes('gloam');
  });
};

/** What the people of the place do about it, said before the order is given: a line for each thing. */
export function answerLines(ctx: SortieWords, order: Pick<SortieOrder, 'place' | 'way' | 'first'>): readonly string[] {
  const { place: key } = order;
  const { strings, readers, registry } = ctx;
  const sorties = readers.of<SortiesReader>('27');
  const place = sorties.seenPlace(key);
  if (place === undefined || place.known === 'rumoured') return [];
  const out: string[] = [];
  const kin = kinAt(readers, key);
  const cage = order.way === 'storm' ? 'storm' : order.first.includes('captive') ? 'sneak' : 'passed_by';
  if (kin.length > 0) out.push(strings.get('ui.send_sortie.held_there', { names: namesOf(ctx, kin), n: kin.length, then: strings.get(`ui.send_sortie.cage.${cage}`, { n: kin.length }) }));
  // Whoever steals goes for something.
  if (order.way === 'sneak' && kin.length === 0 && place.ours === undefined && (place.goods ?? []).every((g) => wornByThem(g) || g.what === 'products')) {
    out.push(strings.get(place.known === 'scouted' ? 'ui.send_sortie.sneak_for_nothing' : 'ui.send_sortie.sneak_for_unknown'));
  }
  if (place.wary === true) out.push(strings.get('ui.send_sortie.wary'));
  const threats = readers.has('18') ? readers.of<ThreatsReader>('18') : null;
  // Those who are gone do nothing about it.
  for (const civ of place.empty === undefined ? placeKind(registry, place.kind).offends : []) {
    if (civ === 'gloam' && threats?.answer().owed.some((o) => o.place === key) === true) out.push(strings.get('ui.send_sortie.answer.owed'));
    else if (civ === 'gloam') out.push(strings.get(`ui.send_sortie.answer.${threats === null || (threats.schedulePreview()['raid'] ?? null) !== null ? 'gloam' : struckGoblins(ctx) ? 'gloam_quiet' : 'gloam_first'}`));
    else if (civ === 'hillfolk' && place.kind === 'bandit_camp') out.push(strings.get('ui.send_sortie.answer.hillfolk'));
    else if (civ === 'hillfolk' && place.kind === 'barrow_field') out.push(strings.get('ui.send_sortie.answer.barrow'));
  }
  // What the place itself has for them (27 § The old hall, § The lair).
  if (place.kind === 'old_hall') out.push(strings.get('ui.send_sortie.answer.old_hall'));
  if (place.kind === 'old_hall' && place.holder?.species === 'restless_dead') out.push(strings.get('ui.send_sortie.answer.old_dead'));
  if (place.here === true) out.push(strings.get('ui.send_sortie.answer.lair_out'));
  if (place.kind === 'beast_lair' && place.holder !== undefined) out.push(strings.get('ui.send_sortie.answer.lair'));
  return out;
}

/** That the last who have learned to heal go along (any hand may try, and an unskilled one often fails), and how many wounded they leave; '' while one stays, or where the hall has none. */
export function noHealerText(ctx: SortieWords, going: readonly EntityId[]): string {
  const { readers, strings } = ctx;
  if (!readers.has('17') || !readers.has('10')) return '';
  const dwarves = readers.of<DwarvesReader>('10');
  const healers = dwarves.list().filter((id) => dwarves.skill(id, 'medicine') > 0);
  if (healers.length === 0 || healers.some((id) => !going.includes(id))) return '';
  const health = readers.of<HealthReader>('17');
  const n = dwarves.list().filter((id) => !going.includes(id) && health.isPatient(id)).length;
  return n === 0 ? strings.get('ui.send_sortie.no_healer') : strings.get('ui.send_sortie.no_healer_wounded', { n });
}

/** That goblin raids may come while they are away, by the first date the Threats panel gives; '' while none can. */
export function raidsMeanwhile(ctx: SortieWords, due: { readonly year: number; readonly season: number }): string {
  if (!ctx.readers.has('18')) return '';
  const first = ctx.readers.of<ThreatsReader>('18').schedulePreview()['raid'];
  if (first === null || first === undefined) return '';
  const from = first.year * 4 + ['spring', 'summer', 'autumn', 'winter'].indexOf(first.season);
  return from <= due.year * 4 + due.season ? ctx.strings.get('ui.send_sortie.raids_meanwhile') : '';
}
