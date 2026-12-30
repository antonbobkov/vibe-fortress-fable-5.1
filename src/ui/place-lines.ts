/**
 * A far place in words, for the log and the panel Our raids (27 § What the hall knows): what the view of
 * it holds and nothing more. A player reads "our raid"; the code says sortie.
 */

import { SEASON_NAMES } from '@core/calendar';
import type { Registry } from '@core/registry';
import type { PocketTaking } from '@core/pocket';
import { goodWorth, heaped, placeKind, SORTIE_DAYS_PER_COST, SORTIE_REACH, type HeldGood, type PlaceView, type SortOfGood } from '@systems/sorties';
import { capitalize, itemPlural, listText, materialItemName, speciesPlural, withArticle } from './messages';
import type { Strings } from './strings';

interface NamedRow {
  readonly id: string;
  readonly name: string;
  readonly plural?: string;
  readonly category?: string;
}

/** "3 days to the north-west". */
export function placeRoad(strings: Strings, place: Pick<PlaceView, 'days' | 'way'>): string {
  return strings.get('ui.sorties.road', { days: place.days, way: strings.get(`ui.sorties.way.${place.way}`) });
}

/** "8 days SW", for a list's column. */
export function placeRoadShort(strings: Strings, place: Pick<PlaceView, 'days' | 'way'>): string {
  return strings.get('ui.sorties.road_short', { days: place.days, way: strings.get(`ui.sorties.way_short.${place.way}`) });
}

/** Whether a party can walk there: a hall may hear of a place it cannot reach. */
export function placeTooFar(place: Pick<PlaceView, 'days'>): boolean {
  return place.days > SORTIE_REACH * SORTIE_DAYS_PER_COST;
}

/** Days on the road and back, with the day it is there. */
export function daysOut(days: number): number {
  return 2 * days + 1;
}

/** Its mark: its kind's, a grove's own, or the unknown one of a rumour. */
export function placeSprite(place: PlaceView): string {
  return `icon:place/${place.known === 'rumoured' ? 'unknown' : place.people === 'wildwood' ? 'grove' : place.kind}`;
}

/** The name of its kind: "beast cave", or by whose it is, "Hillfolk steading". */
export function placeKindName(strings: Strings, registry: Registry, place: PlaceView): string {
  return place.people === undefined ? placeKind(registry, place.kind).name : strings.get(`ui.sorties.kind.${place.people}`);
}

/** Its letter in glyph mode and the letter's colour: its kind's, or a plain question mark for a rumour. */
export function placeGlyph(place: PlaceView): { readonly glyph: string; readonly fg: string } {
  return place.known === 'rumoured' ? { glyph: '?', fg: 'text' } : { glyph: place.glyph, fg: place.fg };
}

/** What it is and how well the hall knows it: "beast cave, scouted 3 days ago"; a rumour: "only heard of". */
export function placeStanding(strings: Strings, registry: Registry, place: PlaceView): string {
  if (place.known === 'rumoured') return strings.get('ui.sorties.only_heard');
  const kind = placeKindName(strings, registry, place);
  if (place.scoutedDays === undefined) return kind;
  return strings.get(place.scoutedDays === 0 ? 'ui.sorties.kind_scouted_today' : 'ui.sorties.kind_scouted', { kind, days: place.scoutedDays });
}

/** What the hall calls it: its name, or "a cave" while it is a rumour. */
export function placeCalled(strings: Strings, registry: Registry, place: PlaceView): string {
  return place.name ?? withArticle(strings, placeKind(registry, place.kind).rumoured);
}

/** Its name and what it is, as the panel heads its row: "Cinder Hole, a beast cave", "A cave"; `inLine`, inside a sentence: "a cave". */
export function placeTitle(strings: Strings, registry: Registry, place: PlaceView, inLine = false): string {
  const called = placeCalled(strings, registry, place);
  if (place.name === undefined) return inLine ? called : capitalize(called);
  const kind = placeKindName(strings, registry, place);
  // "The rime wyrm's lair" says it already.
  return called.toLowerCase().endsWith(` ${kind.toLowerCase()}`) ? called : strings.get('ui.item.named', { name: called, item: withArticle(strings, kind) });
}

/** The roles that the count of a camp tells apart. */
const SET_APART: ReadonlySet<string> = new Set(['captain', 'archers']);

/** Who holds it: the count of a fresh scouts' report, "4 wolves", or about how many, "a few wolves"; '' for a rumour. */
export function placeHeldBy(strings: Strings, registry: Registry, place: PlaceView): string {
  const creatures = registry.table<NamedRow>('creatures');
  // Who holds a settlement stands guard for the rest of it.
  const guards = place.people === undefined ? undefined : strings.get('ui.sorties.guards');
  const counted = (species: string, n: number): string => {
    if (guards !== undefined) return n === 1 ? strings.get('ui.sorties.one_guard') : `${n} ${guards}`;
    const row = creatures.byId(species);
    return n === 1 ? withArticle(strings, row?.name ?? species) : `${n} ${speciesPlural(row)}`;
  };
  // Those who lead or shoot among fighters of the same kind come after them: "5 hillfolk bandits, 2 with bows and a leader in iron".
  if (place.holders !== undefined) {
    const plain = place.holders.filter((h) => !SET_APART.has(h.role ?? '')).map((h) => counted(h.species, h.n));
    const others = place.holders.filter((h) => SET_APART.has(h.role ?? '')).map((h) => strings.get(h.role === 'captain' ? 'ui.sorties.role.captain' : h.n === 1 ? 'ui.sorties.role.archer' : 'ui.sorties.role.archers', { n: h.n })).reverse();
    return listText(strings, [...plain, ...others], 'and');
  }
  if (place.here === true) return strings.get('ui.sorties.beast_out');
  if (place.holder === undefined) return '';
  const { species, size } = place.holder;
  return size === 'one' ? counted(species, 1) : strings.get(`ui.threats.band_${size}`, { civ: guards ?? speciesPlural(creatures.byId(species)) });
}

/** "Nobody is there now. Goblins may come back from autumn." of a place the hall has emptied; '' for any other. */
export function placeEmpty(strings: Strings, place: PlaceView): string {
  const { empty } = place;
  if (empty === undefined) return '';
  if (empty.season === undefined) return strings.get('ui.sorties.nobody_now');
  const season = strings.get(`tale.word.season.${SEASON_NAMES[empty.season] ?? 'spring'}`);
  const when = strings.get(empty.now === true ? 'ui.sorties.back_this' : empty.year === undefined ? 'ui.sorties.back_from' : 'ui.sorties.back_from_year', { season, year: empty.year ?? 0 });
  const who = `ui.sorties.back.${place.kind}`;
  return strings.get('ui.sorties.nobody_now_until', { back: strings.get(strings.has(who) ? who : 'ui.sorties.back', { when }) });
}

/** What is said of a place with nothing in it: a steading's folk have it, and what was the hall's own is told of beside it. */
export const placeBare = (strings: Strings, place: PlaceView): string => strings.get(place.known !== 'scouted' ? 'ui.sorties.scouts_would_tell' : place.empty !== undefined && place.people !== undefined ? 'ui.sorties.carried_off' : place.ours !== undefined ? 'ui.sorties.nothing_else_left' : 'ui.sorties.nothing_left');

/** As one says it of a hoard: "3 rough emeralds", "12 brimstone"; an ore that no smelter takes is its stone's name alone. */
export function goodName(strings: Strings, registry: Registry, good: string, material: string, materialId: string, item: NamedRow, n: number): string {
  if (good === 'rough_gem') return strings.get('ui.sorties.rough', { gem: n === 1 || /[sz]$/.test(material) ? material : itemPlural(material) });
  if (good === 'ore' && (registry.table<{ id: string; yields?: readonly unknown[] }>('minerals').byId(materialId)?.yields ?? []).length === 0) return material;
  if (item.category === 'textile/cloth' && material !== '') return strings.get(n === 1 ? 'ui.sorties.bolt' : 'ui.sorties.bolts', { cloth: material });
  return materialItemName(material, item, n);
}

/** One good: "horns" or "an iron pick" of a known place, "5 horns" once scouts have counted; a sort of good a rule makes has words of its own, '' for none. */
export function placeGoodText(strings: Strings, registry: Registry, good: SortOfGood & Pick<HeldGood, 'count'>, counted: boolean): string {
  if (good.good === undefined) {
    const key = `ui.sorties.good.${good.what}`;
    return strings.has(key) ? strings.get(key) : '';
  }
  if (good.what === 'artifact') {
    // Told by its name once it is ours; before that nobody knows it.
    const art = 'art' in good ? (good as PocketTaking).art : undefined;
    if (art === undefined || !counted) return strings.get('ui.sorties.good.artifact');
    return strings.get('ui.sorties.good.called', { good: placeGoodText(strings, registry, { ...good, what: 'item' }, true), name: art.design.name });
  }
  const n = good.count;
  const beast = good.what === 'animal' ? registry.table<NamedRow>('creatures').byId(good.good) : undefined;
  const item = registry.table<NamedRow>('items').byId(good.good);
  const material = registry.table<NamedRow>('materials').byId(good.material ?? '')?.name ?? '';
  const words = beast !== undefined ? (n === 1 ? beast.name : speciesPlural(beast)) : item === undefined ? good.good : goodName(strings, registry, good.good, material, good.material ?? '', item, n);
  return n === 1 ? withArticle(strings, words) : counted ? `${n} ${words}` : words;
}

/** A good of `RARE_GOODS` as the hall says it: "flux", "salt", "tin", "rubies". */
export function rareWord(strings: Strings, registry: Registry, good: string): string {
  if (strings.has(`ui.sorties.rare.${good}`)) return strings.get(`ui.sorties.rare.${good}`);
  const name = (registry.table<NamedRow>('materials').byId(good)?.name ?? good).toLowerCase();
  return registry.table('gems').has(good) ? itemPlural(name) : name;
}

/** The goods a line names before it says "and other things". */
const TAKINGS_NAMED = 6;

/** What a raid brought: "12 brimstone, 3 ember newts and 7 bones", the dearest lot first; '' for nothing. */
export function takingsText(strings: Strings, registry: Registry, takings: readonly PocketTaking[]): string {
  const worth = (t: PocketTaking): number => goodWorth(t, registry) * t.count;
  const words = [...heaped(takings)].sort((a, b) => worth(b) - worth(a)).map((t) => placeGoodText(strings, registry, t, true));
  return listText(strings, words.length > TAKINGS_NAMED ? [...words.slice(0, TAKINGS_NAMED - 1), strings.get('ui.sorties.other_things')] : words, 'and');
}

/** What it is worth, in marks. */
export const takingsWorth = (registry: Registry, takings: readonly PocketTaking[]): number =>
  takings.reduce((sum, t) => sum + goodWorth(t, registry) * t.count, 0);

/** What is said to lie there, the dearest first; '' for a rumour. */
export function placeGoods(strings: Strings, registry: Registry, place: PlaceView): string {
  // What lies on several, or in several mounds, is one lot of its kind.
  const lots: HeldGood[] = [];
  for (const g of place.goods ?? []) {
    const k = g.art !== undefined ? -1 : lots.findIndex((o) => o.art === undefined && o.what === g.what && o.good === g.good && o.material === g.material);
    if (k < 0) lots.push(g);
    else lots[k] = { ...(lots[k] as HeldGood), count: (lots[k] as HeldGood).count + g.count };
  }
  const words = lots.map(({ art: _art, ...g }) => placeGoodText(strings, registry, g, place.known === 'scouted')).filter((w) => w !== '');
  return listText(strings, words, 'and');
}
