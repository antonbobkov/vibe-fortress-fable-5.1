/**
 * 18 § Great beasts, in words: the Threats panel's lines, the log's, and the legend's. A row of
 * `greatBeasts` brings three strings of its own (`announce.beast.<id>.warned`, `.arrived` and
 * `ui.threats.beast_takes.<id>`), and any it likes of `.engaged`, `.gone.<outcome>` and `ui.threats.beast_ways.<id>`;
 * every other line names its beast by its species' name.
 */

import { dayIndexOf, seasonOf, SEASON_NAMES, yearOf } from '@core/calendar';
import { C, type BeastTook, type Hostile, type Party } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { BEAST_CHARGE_GROUND, BEAST_CHILL_RADIUS, BEAST_RENOWN_MIN } from '@systems/threats/constants';
import type { ThreatsReader } from '@systems/threats';
import { beastSchedule, beastsOf, type BeastOutlook, type BeastVisitRecord, type GreatBeastRow } from '@systems/threats/beast-schedule';
import { listText, withArticle } from './messages';
import { seasonName } from './panels/calendar';
import { stolenOf, whenWords, type Stolen } from './raid-lines';
import type { Strings } from './strings';

/** How many kinds of thing a line names before "n more": the giant's bill is an animal of two kinds, a drink and a food. */
const TOOK_LISTED = 5;

/** The purpose of a great beast's party (18 § Great beasts). */
export const BEAST_PURPOSE = 'beast';

/** A great beast by its species' name: "hill giant". */
export function beastName(registry: Registry, species: string): string {
  return registry.table<{ id: string; name: string }>('creatures').byId(species)?.name ?? species.replace(/_/g, ' ');
}

/** The beast's own record of a party of one; undefined for every other party or before it is on the map. */
function beastOf(readers: ReaderSet, party: Party): Hostile | undefined {
  return party.purpose === BEAST_PURPOSE ? readers.entities.get(party.leaderId, C.Hostile) : undefined;
}

/** What it took: "20 ale, 12 dimcap easy meals and a goat"; '' for nothing. */
export function beastTookText(strings: Strings, registry: Registry, took: readonly BeastTook[]): string {
  const things = took.map((t): Stolen => {
    if (t.what === 'animal') return stolenOf(strings, registry, { animalId: 1, species: t.id }) as Stolen;
    const plant = t.material === undefined && registry.hasTable('plants') ? registry.table<{ id: string; name: string }>('plants').byId(t.id) : undefined;
    if (plant !== undefined) {
      const crop = strings.get('ui.beast.crop', { plant: plant.name.toLowerCase() });
      return { name: crop, plural: strings.get('ui.beast.crops', { plant: plant.name.toLowerCase() }), n: t.count };
    }
    return stolenOf(strings, registry, { itemType: t.id, material: t.material, count: t.count }) as Stolen;
  });
  // Animals first: they are what is missed.
  const order = [...things.keys()].sort((a, b) => Number(took[b]?.what === 'animal') - Number(took[a]?.what === 'animal') || a - b);
  const words = order.map((k) => {
    const g = things[k] as Stolen;
    const n = took[k]?.count ?? g.n;
    return n === 1 ? withArticle(strings, g.name) : `${n} ${took[k]?.what === 'animal' ? pluralSpecies(registry, took[k]?.id ?? '') : g.plural}`;
  });
  const rest = words.length - TOOK_LISTED;
  return listText(strings, rest > 0 ? [...words.slice(0, TOOK_LISTED), strings.get('announce.theft.more', { n: rest })] : words, 'and');
}

function pluralSpecies(registry: Registry, id: string): string {
  const row = registry.table<{ id: string; name: string; plural?: string }>('creatures').byId(id);
  return row?.plural ?? `${row?.name ?? id}s`;
}

/** A line of the Threats panel, how far in it stands and its colour. */
export interface BeastLine {
  readonly text: string;
  readonly indent: number;
  readonly tone: 'alert' | 'bad' | 'text' | 'good' | 'dim';
}

/** "Spring, Y5". */
export function seasonYear(strings: Strings, season: number, year: number): string {
  return strings.get('ui.threats.beasts.when', { season: seasonName(strings, SEASON_NAMES[season] ?? 'spring'), year });
}

/** The panel's Great beasts line: none ever, from when, too poor, resting, or how often. */
export function beastOutlookText(strings: Strings, registry: Registry, o: BeastOutlook): string {
  const get = (key: string, params: Readonly<Record<string, string | number>> = {}): string => strings.get(`ui.threats.beasts.${key}`, params);
  if (o.from === null) return get('never');
  if (o.robbed !== null) return get('robbed', { species: beastName(registry, o.robbed) });
  if (o.sends.length === 0) return get('nowhere');
  if (o.early) return get('early', { when: seasonYear(strings, o.from.season, o.from.year) });
  const last = o.visits.at(-1);
  if (o.resting && last !== undefined) {
    return get(last.outcome === 'slain' || last.outcome === 'dawn' ? 'resting_slain' : 'resting', { when: seasonYear(strings, seasonOf(last.tick), yearOf(last.tick)) });
  }
  if (o.chance <= 0) return get('poor', { n: BEAST_RENOWN_MIN });
  return get(o.years <= 1 ? 'rich_yearly' : 'rich', { n: o.years });
}

/** The names under that line, where it says when or how often they come: "hill giant, iron boar, hoard drake"; '' else. */
export function beastSendsText(registry: Registry, o: BeastOutlook): string {
  const last = o.visits.at(-1);
  const told = o.from !== null && o.robbed === null && (o.early || (!(o.resting && last !== undefined) && o.chance > 0));
  return told ? o.sends.map((id) => beastName(registry, id)).join(', ') : '';
}

/** Whether the beast comes by night and is gone by day: its stay is told in nights. A row says so among its manners. */
function byNight(row: GreatBeastRow | undefined): boolean {
  return hasManner(row, 'nights');
}

function hasManner(row: GreatBeastRow | undefined, manner: string): boolean {
  return row?.manner?.includes(manner) === true;
}

/** How long it stays: "3 days", "3 nights". */
export function beastStayText(strings: Strings, row: GreatBeastRow): string {
  return strings.get(byNight(row) ? 'ui.beast.nights' : 'ui.beast.days', { n: row.stayDays });
}

function rowOf(registry: Registry, id: string): GreatBeastRow | undefined {
  return registry.derived<readonly GreatBeastRow[]>('greatBeasts').find((r) => r.id === id);
}

/** What it does here, in its own words (`ui.threats.beast_takes.<id>`). `name`: the dwarf it comes for, where it comes for one. */
export function beastTakesText(strings: Strings, registry: Registry, id: string, name = ''): string {
  const key = `ui.threats.beast_takes.${id}`;
  return strings.has(key) ? strings.get(key, { a_day: rowOf(registry, id)?.perDay || (rowOf(registry, id)?.breaks?.perDay ?? 0), ground: BEAST_CHARGE_GROUND, cold: BEAST_CHILL_RADIUS, name }) : '';
}

/** What keeps it off or sends it home, for a beast that has such a line of its own (`ui.threats.beast_ways.<id>`); '' for any other. */
export function beastWaysText(strings: Strings, registry: Registry, id: string, name = ''): string {
  const key = `ui.threats.beast_ways.${id}`;
  return strings.has(key) ? strings.get(key, { n: (rowOf(registry, id)?.sated[0]?.count ?? 0).toLocaleString('en-US'), name }) : '';
}

/** The great beasts a region can send, in the table's order; none to a quiet one. */
export function regionBeasts(registry: Registry, region: { readonly biome: string; readonly peril: number; readonly traits: readonly string[] }): string[] {
  return beastSchedule(registry, region.peril, region.traits) === null ? [] : beastsOf(registry, region.biome, region.peril).map((r) => r.id);
}

/**
 * What a beast is after, in the region panel's few words: its own (`ui.site.beast.<id>`), or for one
 * with none the first sentence of what it does, "It takes food." as "takes food".
 */
export function beastAimText(strings: Strings, registry: Registry, id: string): string {
  const key = `ui.site.beast.${id}`;
  if (strings.has(key)) return strings.get(key);
  const first = beastTakesText(strings, registry, id, strings.get('ui.bestiary.somebody')).split('. ')[0] ?? '';
  return first.replace(/^(It|He|She) /, '').replace(/\.$/, '');
}

/** Whether the dwarf a beast comes for is where it could come at them this moment: "Varin is behind a shut door now."; none for a beast that wants no dwarf. */
function markLines(strings: Strings, readers: ReaderSet | undefined, name: string): BeastLine[] {
  const out = name === '' || readers?.has('18') !== true ? null : readers.of<ThreatsReader>('18').markedOut?.() ?? null;
  return out === null ? [] : [{ text: strings.get(out ? 'ui.threats.beast_mark_out' : 'ui.threats.beast_mark_shut', { name }), indent: 2, tone: out ? 'alert' : 'good' }];
}

/** The Coming block of a warned beast: who, when and from where; what it does here; what answers it; and that it goes. */
export function beastComingLines(strings: Strings, registry: Registry, o: BeastOutlook, now: number, readers?: ReaderSet): BeastLine[] {
  const c = o.coming;
  if (c === null) return [];
  const row = rowOf(registry, c.species);
  const name = c.markedName;
  const n = row?.stayDays ?? 0;
  const lines: BeastLine[] = [
    { text: strings.get('ui.threats.beast_coming', { when: whenWords(strings, c.arrivalTick, now), a_species: withArticle(strings, beastName(registry, c.species)), edge: strings.get(`ui.edge.${c.edge}`) }), indent: 0, tone: 'alert' },
    { text: beastTakesText(strings, registry, c.species, name), indent: 2, tone: 'text' },
    { text: beastWaysText(strings, registry, c.species, name), indent: 2, tone: 'text' },
    ...markLines(strings, readers, name ?? ''),
    { text: strings.get(hasManner(row, 'stone') ? 'ui.threats.beast_stays_stone' : byNight(row) ? 'ui.threats.beast_stays_nights' : 'ui.threats.beast_stays', { n }), indent: 2, tone: 'good' },
  ];
  return lines.filter((l) => l.text !== '');
}

/** Whether a great beast's party is on the map with nothing of it to be seen: in the dark, or away for the day. */
export function beastHidden(readers: ReaderSet, party: Party): boolean {
  const h = beastOf(readers, party);
  return h !== undefined && h.stealthed === true && h.spotted !== true;
}

/** By day some lie under something or are nowhere: the visit says so. */
function beastUnder(party: Party): boolean {
  return party.beast?.under !== undefined;
}

/** The hidden one's Active line: "Active: black hound, somewhere in the dark", and by day "…, gone until dusk". */
export function beastHiddenText(strings: Strings, registry: Registry, party: Party): string {
  const doing = strings.get(`ui.threats.doing.beast.${beastUnder(party) ? 'away' : 'hidden'}`);
  return strings.get('ui.threats.active_beast', { party: beastName(registry, party.beast?.species ?? ''), doing });
}

/**
 * Under the Active line of a beast on the map: what it does and what answers it, as while it was coming, and when it goes
 * if nobody fights it, or, once somebody has struck it, that it may go sooner.
 */
export function beastHereLines(strings: Strings, registry: Registry, readers: ReaderSet, party: Party, now: number): BeastLine[] {
  const visit = party.beast;
  if (visit === undefined || party.state === 'retreat' || beastOf(readers, party) === undefined) return [];
  const line = (text: string, tone: BeastLine['tone']): BeastLine => ({ text, indent: 2, tone });
  const when = whenWords(strings, visit.stayUntil, now);
  const nights = Math.max(1, dayIndexOf(visit.stayUntil) - dayIndexOf(now));
  const name = visit.marked === undefined ? '' : readers.entities.get(visit.marked, C.Creature)?.name ?? '';
  const night = byNight(rowOf(registry, visit.species));
  const goes = line(night ? strings.get('ui.threats.beast_goes_nights', { n: nights }) : strings.get('ui.threats.beast_goes', { when }), 'good');
  const takes = line(beastTakesText(strings, registry, visit.species, name), 'text');
  const ways = line(beastWaysText(strings, registry, visit.species, name), 'text');
  const marks = markLines(strings, readers, name);
  const under = `ui.threats.beast_under.${visit.species}`;
  const lines = beastUnder(party) && strings.has(under) ? [line(strings.get(under, { name }), 'text'), ways, ...marks, goes]
    : visit.engaged !== undefined ? [ways, ...marks, line(strings.get('ui.threats.beast_fights', { when }), 'text')]
      : [takes, ways, ...marks, goes];
  return lines.filter((l) => l.text !== '');
}

/** A visit's end in the bestiary: "left. It took 640 silver bars and 3 goats." */
export function beastVisitText(strings: Strings, registry: Registry, visit: Pick<BeastVisitRecord, 'outcome' | 'took' | 'abroad'>): string {
  const key = `ui.bestiary.end.${visit.abroad === true ? 'abroad' : visit.outcome}`;
  const end = strings.has(key) ? strings.get(key) : strings.get('ui.bestiary.end.left');
  const list = beastTookText(strings, registry, visit.took);
  return list === '' ? end : `${end} ${strings.get('ui.bestiary.took', { list })}`;
}

/** The threats reader's outlook, where 18 is there to give it. */
export function outlookOf(readers: ReaderSet): BeastOutlook | null {
  return readers.has('18') ? readers.of<ThreatsReader>('18').beasts?.() ?? null : null;
}

/** The end of a visit, by its outcome and what it took: "The hill giant has gone. It took a goat and 20 ale." */
export function beastGoneText(strings: Strings, registry: Registry, visit: Pick<BeastVisitRecord, 'species' | 'outcome' | 'took' | 'abroad'>): { text: string; key: string } {
  const list = beastTookText(strings, registry, visit.took);
  const own = `announce.beast.${visit.species}.gone.${visit.outcome}`;
  const key = visit.abroad === true ? 'announce.beast.gone.abroad' : strings.has(own) ? own : `announce.beast.gone.${visit.outcome}${visit.outcome === 'left' && list === '' ? '_nothing' : ''}`;
  return { text: strings.get(key, { species: beastName(registry, visit.species), list }), key };
}

/** A visit in the legend: "Spring, Y5: The hill giant has gone. It took a goat and 20 ale." */
export function beastLegendText(strings: Strings, registry: Registry, visit: BeastVisitRecord): string {
  return strings.get('ui.legend.beast', { when: seasonYear(strings, seasonOf(visit.tick), yearOf(visit.tick)), end: beastGoneText(strings, registry, visit).text });
}
