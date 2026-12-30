/**
 * What the send screen says of an order (`ui-screens/menus-and-world.md` § Sending a raid): why it would be refused,
 * how the trial fights stand and what is lost if nobody comes home, all in plain words.
 */

import { dayIndexOf, seasonOf, yearOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { middleHaul, type Reckoning, type Spread } from '@core/reckoning';
import type { Registry } from '@core/registry';
import type { EntityId, Tick } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { HealthReader } from '@systems/health/reader';
import { HOME_DAY_WORTH, LAIR_HOME_DAYS, LAIR_MUSTER_TICKS, placeKind, SORTIE_HOME_FLOOR, SORTIE_LARDER_KEEP_DAYS, type LostThing, type PlaceView, type SortieCheck, type SortieChoice, type SortieOrder, type SortieRefusal, type SortiesReader, type TurnBack } from '@systems/sorties';
import { HOME_TRAITS } from '@systems/sorties/fight';
import type { ThreatsReader } from '@systems/threats/reader';
import type { TradeReader } from '@systems/trade';
import { standingOf } from '../barrows';
import { BARROW_REP, CARAVAN_BAN_REP } from '@systems/trade/constants';
import { listText, speciesPlural, withArticle } from '../messages';
import { goodName, placeGoodText, takingsWorth } from '../place-lines';
import type { Strings } from '../strings';
import { beastsText, namesOf, sortieDate, sortieTitle, speciesOf, type SortieWords } from './words';
import { kinAt, wornByThem, type Offer } from './draft';
import { thingsText } from './grudge-words';
import { forSomebody } from './owed-words';
import type { Want } from './wants';

const nameOf = (ctx: SortieWords, id: EntityId): string => ctx.readers.entities.get(id, C.Creature)?.name || ctx.strings.get('announce.unknown_dwarf');
const FIRST_NAME = /^\S+/u;
const shortName = (ctx: SortieWords, id: EntityId): string => FIRST_NAME.exec(nameOf(ctx, id))?.[0] ?? '';

/** "the Hillfolk", "the Wildwood". */
export const peopleWords = (registry: Registry, civ: string): string => registry.table<{ id: string; name: string }>('civilizations').byId(civ)?.name ?? civ;

/** Why an order would be refused, one line. */
export function refusalText(ctx: SortieWords, order: SortieOrder, refusal: SortieRefusal): string {
  const { strings } = ctx;
  const { reason, n = 0, needs = 0 } = refusal;
  const say = (key: string, params: Record<string, string | number> = {}): string => strings.get(`ui.send_sortie.no.${key}`, params);
  if (reason === 'one_out') {
    const out = ctx.readers.of<SortiesReader>('27').current();
    return say(out?.state === 'returning' ? 'unpacking' : 'one_out', { party: sortieTitle(ctx, out?.order ?? { place: refusal.place ?? '', way: 'storm' }) });
  }
  if (reason === 'out_of_reach') return say('out_of_reach', { days: n });
  if (reason === 'home_floor') return say('home_floor', { floor: SORTIE_HOME_FLOOR, n });
  if (reason === 'short_supplies') return say(refusal.what === 'drinks' ? 'short_drinks' : 'short_meals', { needs, n });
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
  return say(reason === 'not_known' || reason === 'winter_closed' || reason === 'no_way_in' ? reason : 'not_found');
}

/** For how few days food and drink are left to those at home, a line for each of the two that is short; none for a hall with enough. */
export const larderLines = (strings: Strings, check: SortieCheck): readonly string[] => (['meals', 'drinks'] as const).flatMap((what) => {
  const { left } = check.supplies[what];
  return left >= SORTIE_LARDER_KEEP_DAYS ? [] : [strings.get(`ui.send_sortie.left.${what}${left === 0 ? '.none' : ''}`, { days: left })];
});

/** The dwarves down at which a party of `n` turns for home; null for never. */
export function turnBackAt(turn: TurnBack, n: number): number | null {
  return turn === 'never' ? null : turn === 'first' ? 1 : Math.max(1, Math.ceil(n / (turn === 'third' ? 3 : 2)));
}

/**
 * Where half the trials or more turned for home, why they did: at the order, and a party told to stay longer wins some of
 * those and is lost in others; as thieves who were seen, where they do not stay to fight; told never to turn, by the clock. '' for fewer.
 */
export function turnedText(ctx: SortieWords, r: Reckoning, order: Pick<SortieOrder, 'place' | 'way' | 'turnBack'>): string {
  if (!r.enough || r.turnedBack * 2 < r.run) return '';
  const kind = ctx.readers.of<SortiesReader>('27').seenPlace(order.place)?.kind;
  const runs = order.way === 'sneak' && kind !== undefined && ['mounds', 'lair'].includes(placeKind(ctx.registry, kind).ground);
  return ctx.strings.get(`ui.send_sortie.turns_${runs ? 'seen' : order.turnBack === 'never' ? 'late' : 'early'}`, { n: r.turnedBack, of: r.run });
}

/** How far the trials have come: what the lamps' heading says. */
export function trialsText(strings: Strings, r: Reckoning, way: SortieOrder['way']): string {
  if (r.run === 0) return strings.get('ui.send_sortie.trying');
  if (!r.enough && !r.rough) return strings.get('ui.send_sortie.trying_n', { n: r.run });
  return strings.get(`ui.send_sortie.${r.rough ? 'tried_rough' : r.run < r.of ? 'tried_more' : 'tried'}.${way === 'sneak' ? 'sneak' : 'storm'}`, { n: r.run });
}

/** "none, at worst 3", "2"; of a rough count "few or none, at worst 3 or more", "about 2": the worst of a few tries is not the worst there is. */
export function spreadText(strings: Strings, s: Spread, rough = false): string {
  if (rough) return s.most === 0 ? strings.get('ui.send_sortie.rough_none') : s.usual === s.most ? strings.get('ui.send_sortie.rough', { n: s.usual }) : strings.get(s.usual === 0 ? 'ui.send_sortie.rough_few' : 'ui.send_sortie.rough_worst', { usual: s.usual, most: s.most });
  const usual = s.usual === 0 ? strings.get('ui.send_sortie.none') : `${s.usual}`;
  return s.usual === s.most ? strings.get('ui.send_sortie.each_time', { n: usual }) : strings.get('ui.send_sortie.at_worst', { usual, most: s.most });
}

/** Whether those who hold a place take a dwarf alive, as every people does. */
export const takesAlive = (ctx: SortieWords, key: string): boolean => {
  const place = ctx.readers.of<SortiesReader>('27').seenPlace(key);
  return place !== undefined && ['camp', 'hold', 'steading'].includes(placeKind(ctx.registry, place.kind).ground);
};

/** What a clean count cannot show: said with every one, as a limit of the trials and not as the odds; '' once one was lost. */
export function unseenText(strings: Strings, r: Reckoning): string {
  return r.lost > 0 || r.mayLoseOneIn < 2 ? '' : strings.get('ui.send_sortie.unseen', { n: r.mayLoseOneIn });
}

/** What of the hall's own came home in most trials. */
const oursHome = (ctx: SortieWords, ours: Reckoning['ours'], place: string): LostThing[] => {
  if (ours.length === 0) return [];
  const there = ctx.readers.of<SortiesReader>('27').lostAt(place);
  return ours.flatMap(({ key, count }) => there.filter((t) => t.key === key).map(({ thing }) => ({ ...thing, count, worth: (thing.worth * count) / thing.count })));
};

/** The goods it names before it says "and other things": the holds of a people have two dozen kinds in them. */
const LIKELY_NAMED = 10;

/** What came home in most trials: "our 5 iron bars, 12 brimstone and 3 ember newts", without the counts where the trials only guess at the place or are few; '' for nothing yet. */
export function takingsText(ctx: SortieWords, r: Reckoning, place: string): string {
  const items = ctx.registry.table<{ id: string; name: string; plural?: string; category?: string }>('items');
  const beasts = ctx.registry.table<{ id: string; name: string; plural?: string }>('creatures');
  const materials = ctx.registry.table<{ id: string; name: string }>('materials');
  const long = r.takings.length > LIKELY_NAMED;
  const vague = r.about || r.rough;
  const worth = (t: Reckoning['takings'][number]): number => takingsWorth(ctx.registry, [t]);
  const named = long ? [...r.takings].sort((a, b) => worth(b) - worth(a)).slice(0, LIKELY_NAMED - 1) : r.takings;
  const words = named.map(({ good, material, count, art }) => {
    if (art !== undefined) return art.design.name;
    const beast = beasts.byId(good);
    const item = items.byId(good);
    const n = vague ? 2 : count;
    const said = beast !== undefined ? (n === 1 ? beast.name : speciesPlural(beast)) : item === undefined ? good : goodName(ctx.strings, ctx.registry, good, materials.byId(material ?? '')?.name ?? '', material ?? '', item, n);
    return vague ? said : `${count} ${said}`;
  });
  const ours = oursHome(ctx, r.ours, place);
  if (ours.length > 0) words.unshift(thingsText(ctx.strings, ctx.registry, ours, 0, true).text);
  return listText(ctx.strings, long ? [...words, ctx.strings.get('ui.sorties.other_things')] : words, 'and');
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
 * What the middle one of the trials that brought anything brought, in how many, held against what the same dwarves would make at home (27 § Is it worth the walk);
 * '' before anything can be said. `poor`: the days are worth more than the goods, or most tries brought none; a few tries are no ground to say so.
 */
export function tradeText(ctx: SortieWords, r: Reckoning, check: SortieCheck, order: SortieOrder, wants: readonly Want[]): { readonly text: string; readonly poor: boolean } {
  if (!r.enough && !r.rough) return { text: '', poor: false };
  const { strings, registry } = ctx;
  const round = (n: number): string => (Math.round(n / 10) * 10).toLocaleString('en-US');
  const worth = middleHaul(r, (haul) => takingsWorth(registry, haul.takings) + oursHome(ctx, haul.ours ?? [], order.place).reduce((sum, t) => sum + t.worth, 0));
  const home = (check.goes.length + order.hands.length) * check.days.total * HOME_DAY_WORTH;
  const brought = r.hauls.length;
  // Nobody weighs the dead, or one in a cage, against what he would have made at home.
  const poor = r.enough && !forSomebody(ctx.readers, order.place) && (worth < home || brought * 2 < r.run);
  const want = wants.find((w) => r.takings.some((t) => w.covers(t)));
  const verdict = !poor ? '' : ` ${want === undefined ? strings.get('ui.send_sortie.poor_trade') : strings.get('ui.send_sortie.poor_but_wanted', { want: want.word })}`;
  const said = brought === 0 ? strings.get('ui.send_sortie.worth_none', { home: round(home) }) : strings.get(r.rough ? 'ui.send_sortie.worth_rough' : 'ui.send_sortie.worth', { worth: r.rough && worth >= 100 ? (Math.round(worth / 100) * 100).toLocaleString('en-US') : round(r.rough ? Math.max(10, worth) : worth), n: brought, of: r.run, home: round(home) });
  return { text: said + verdict, poor };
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
export function offerText(ctx: SortieWords, offer: Offer, counted: boolean, place?: PlaceView): string {
  const { strings } = ctx;
  if (offer.id !== 'captive') return offer.good === undefined ? '' : placeGoodText(strings, ctx.registry, offer.good, counted);
  if (offer.kin.length === 0) return strings.get('ui.send_sortie.whoever_caged');
  const names = listText(strings, offer.kin.map((id) => shortName(ctx, id)), 'and');
  if (place?.people !== undefined) return strings.get('ui.send_sortie.kin_housed', { names });
  return strings.get(offer.good === undefined ? 'ui.send_sortie.kin_caged' : 'ui.send_sortie.kin_and_others_caged', { names });
}

/** Said under the goods to choose from: why there are none, or what a sneak cannot have; '' for nothing. */
export function offerNote(ctx: SortieWords, place: PlaceView, way: SortieOrder['way'], offers: number): string {
  const { strings, registry } = ctx;
  const worn = way === 'sneak' ? (place.goods ?? []).filter(wornByThem).map((g) => placeGoodText(strings, registry, g, false)).filter((w) => w !== '') : [];
  if (worn.length > 0) return strings.get('ui.send_sortie.only_by_storm', { goods: listText(strings, worn, 'and') });
  if (offers > 0) return '';
  if ((place.goods ?? []).length > 0) return strings.get('ui.send_sortie.take_beasts_last');
  return strings.get(place.known !== 'scouted' ? 'ui.send_sortie.take_nothing_known' : place.ours !== undefined ? 'ui.send_sortie.take_nothing_else' : 'ui.send_sortie.take_nothing_left');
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
  if (kin.length > 0) {
    const cage = order.way === 'storm' ? 'storm' : order.first.includes('captive') ? 'sneak' : 'passed_by';
    const [held, then] = place.people === undefined ? ['held_there', 'cage'] : ['kept_there', 'house'];
    out.push(strings.get(`ui.send_sortie.${held}`, { names: namesOf(ctx, kin), n: kin.length, then: strings.get(`ui.send_sortie.${then}.${cage}`, { n: kin.length }) }));
  }
  // Whoever steals goes for something.
  if (order.way === 'sneak' && kin.length === 0 && place.ours === undefined && (place.goods ?? []).every((g) => wornByThem(g) || g.what === 'products')) {
    out.push(strings.get(place.known === 'scouted' ? 'ui.send_sortie.sneak_for_nothing' : 'ui.send_sortie.sneak_for_unknown'));
  }
  if (place.wary === true) out.push(strings.get('ui.send_sortie.wary'));
  if (place.fewer !== undefined) out.push(strings.get('ui.send_sortie.fewer', { n: place.fewer }));
  const threats = readers.has('18') ? readers.of<ThreatsReader>('18') : null;
  // Those who are gone do nothing about it.
  for (const civ of place.empty === undefined ? placeKind(registry, place.kind).offends : []) {
    if (civ === 'gloam' && threats?.answer().owed.some((o) => o.place === key) === true) out.push(strings.get('ui.send_sortie.answer.owed'));
    else if (civ === 'gloam' && place.kind === 'goblin_hold') out.push(strings.get('ui.send_sortie.answer.hold'));
    else if (civ === 'gloam') out.push(strings.get(`ui.send_sortie.answer.${threats === null || (threats.schedulePreview()['raid'] ?? null) !== null ? 'gloam' : struckGoblins(ctx) ? 'gloam_quiet' : 'gloam_first'}`));
    else if (civ === 'hillfolk' && place.kind === 'bandit_camp') out.push(strings.get('ui.send_sortie.answer.hillfolk'));
    else if (civ === 'hillfolk' && place.kind === 'barrow_field') out.push(strings.get('ui.send_sortie.answer.barrow', { cost: -BARROW_REP, now: standingOf(readers), limit: CARAVAN_BAN_REP }));
  }
  if (place.carries !== undefined) out.push(strings.get('ui.sorties.captain_has_ours', { name: place.carries }));
  if (place.people !== undefined && place.empty === undefined) {
    const robbed = (readers.has('20') ? readers.of<TradeReader>('20').isBanned(place.people) : false);
    out.push(strings.get(`ui.send_sortie.answer.settlement${robbed ? '_no_more' : ''}`, { people: peopleWords(registry, place.people) }));
  }
  // What the place itself has for them (27 § The old hall, § The lair).
  if (place.kind === 'old_hall') out.push(strings.get('ui.send_sortie.answer.old_hall'));
  if (place.kind === 'old_hall' && place.holder?.species === 'restless_dead') out.push(strings.get('ui.send_sortie.answer.old_dead'));
  if (order.way === 'storm' && place.empty === undefined && place.kind === 'beast_cave') out.push(strings.get('ui.send_sortie.peril.roof'));
  if (order.way === 'storm' && place.empty === undefined && place.kind === 'barrow_field') out.push(strings.get('ui.send_sortie.peril.cold'));
  if (place.here === true && place.home !== undefined) out.push(...lairOutWords(ctx, place, place.home));
  if (place.kind === 'beast_lair' && place.holder !== undefined) {
    if (order.way === 'storm' && place.here !== true && place.holder.species in HOME_TRAITS) out.push(strings.get(`ui.send_sortie.at_home.${place.holder.species}`));
    out.push(strings.get('ui.send_sortie.answer.lair'));
  }
  return out;
}

/** § The lair, *While the beast is out*: when it goes, when it is home, how far it is, and who is there first. */
function lairOutWords({ readers, strings }: SortieWords, place: PlaceView, home: number): string[] {
  const now = readers.calendar.tick;
  const goes = home - LAIR_HOME_DAYS * TICKS_PER_DAY;
  const n = dayIndexOf(goes) - dayIndexOf(now);
  const there = now + LAIR_MUSTER_TICKS + place.days * TICKS_PER_DAY;
  const late = Math.abs(home - there) < LAIR_MUSTER_TICKS ? 'close' : home > there ? 'first' : home + TICKS_PER_DAY > there ? 'late_up' : 'late';
  return [strings.get(`ui.send_sortie.answer.lair_${goes <= now ? 'way' : n < 1 ? 'out_today' : 'out'}`, { n, days: place.days }), strings.get(`ui.send_sortie.answer.lair_${late}`)];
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

/** By how many levels the best healer who goes must be above the best who stays, to be told of. */
const HEALER_ABOVE = 2;

/** That the hall's best healer goes along, and whom the wounded at home will have; '' where one about as good stays, or none does ({@link noHealerText}). */
export function healerGoesText(ctx: SortieWords, going: readonly EntityId[]): string {
  const { readers, strings } = ctx;
  if (!readers.has('10')) return '';
  const dwarves = readers.of<DwarvesReader>('10');
  const level = (id: EntityId): number => dwarves.skill(id, 'medicine');
  const healers = dwarves.list().filter((id) => level(id) > 0).sort((a, b) => level(b) - level(a) || a - b);
  const [best] = healers;
  const next = healers.find((id) => !going.includes(id));
  if (best === undefined || next === undefined || !going.includes(best) || level(best) - level(next) < HEALER_ABOVE) return '';
  return strings.get('ui.send_sortie.healer_goes', { best: nameOf(ctx, best), next: nameOf(ctx, next), healer: withArticle(strings, strings.get('ui.send_sortie.healer', { tier: dwarves.skillTier(next, 'medicine').toLowerCase() })) });
}

/** That none of the hands can bind a wound (27 § Coming home: an open one may fester on the way); '' while one can, for scouts, and where nobody is to fight. */
export function noDresserText({ readers, strings }: SortieWords, order: Pick<SortieOrder, 'place' | 'way' | 'hands'>, place: PlaceView | undefined): string {
  if (order.way === 'scout' || place === undefined || place.empty !== undefined || !readers.has('10')) return '';
  const dwarves = readers.of<DwarvesReader>('10');
  return order.hands.some((id) => dwarves.skill(id, 'medicine') > 0) ? '' : strings.get('ui.send_sortie.no_dresser');
}

/** What taking a goblin camp buys, for a party home at `due`: `bought` false where the goblins are used to it. Null for any other place, and where no goblin raid comes by the schedule. */
export function truceLine(ctx: SortieWords, key: string, due: Tick): { readonly text: string; readonly bought: boolean } | null {
  const place = ctx.readers.of<SortiesReader>('27').seenPlace(key);
  if (place === undefined || place.known === 'rumoured' || place.holder === undefined || !ctx.readers.has('18')) return null;
  const threats = ctx.readers.of<ThreatsReader>('18');
  if (!placeKind(ctx.registry, place.kind).offends.includes('gloam') || (threats.schedulePreview()['raid'] ?? null) === null) return null;
  const until = threats.answer().ifTaken(due);
  return until === null ? { text: ctx.strings.get('ui.send_sortie.truce_none'), bought: false } : { text: ctx.strings.get('ui.send_sortie.truce', { date: sortieDate(ctx.strings, until) }), bought: true };
}

/**
 * That goblin raids may come while they are away, home at `tick`: by the first date the Threats panel gives, and not
 * while a camp taken keeps them off, but for one that is owed. '' while none can.
 */
export function raidsMeanwhile(ctx: SortieWords, tick: Tick): string {
  if (!ctx.readers.has('18')) return '';
  const threats = ctx.readers.of<ThreatsReader>('18');
  const { owed, lull } = threats.answer();
  if (owed.some((o) => o.notBefore <= tick)) return ctx.strings.get('ui.send_sortie.raids_meanwhile');
  const first = threats.schedulePreview()['raid'];
  if (first === null || first === undefined || (lull !== undefined && lull.until >= tick)) return '';
  const due = { year: yearOf(tick), season: seasonOf(tick) };
  const from = first.year * 4 + ['spring', 'summer', 'autumn', 'winter'].indexOf(first.season);
  return from <= due.year * 4 + due.season ? ctx.strings.get('ui.send_sortie.raids_meanwhile') : '';
}
