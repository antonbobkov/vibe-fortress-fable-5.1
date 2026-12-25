/**
 * 18 § Great beasts, in words: the Threats panel's lines, the log's, and the legend's. A row of
 * `greatBeasts` brings three strings of its own (`announce.beast.<id>.warned`, `.arrived` and
 * `ui.threats.beast_takes.<id>`), and any it likes of `.engaged`, `.gone.<outcome>` and `ui.threats.beast_ways.<id>`;
 * every other line names its beast by its species' name.
 */

import { seasonOf, SEASON_NAMES, yearOf } from '@core/calendar';
import { C, type BeastTook, type Hostile, type Party } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { BEAST_CHARGE_GROUND, BEAST_CHILL_RADIUS, BEAST_RENOWN_MIN } from '@systems/threats/constants';
import type { ThreatsReader } from '@systems/threats';
import type { BeastOutlook, BeastVisitRecord, GreatBeastRow } from '@systems/threats/beast-schedule';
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
  return (registry.table<{ id: string; name: string }>('creatures').byId(species)?.name ?? species.replace(/_/g, ' ')).toLowerCase();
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
  return row?.plural ?? `${(row?.name ?? id).toLowerCase()}s`;
}

/** A line of the Threats panel and how far in it stands. */
export interface BeastLine {
  readonly text: string;
  readonly indent: number;
}

/** "Spring, Y5". */
function seasonYear(strings: Strings, season: number, year: number): string {
  return strings.get('ui.threats.beasts.when', { season: seasonName(strings, SEASON_NAMES[season] ?? 'spring'), year });
}

/** The panel's Great beasts line: none ever, none yet, too poor, resting, or how often and which. */
export function beastOutlookText(strings: Strings, registry: Registry, o: BeastOutlook): string {
  const get = (key: string, params: Readonly<Record<string, string | number>> = {}): string => strings.get(`ui.threats.beasts.${key}`, params);
  if (o.from === null) return get('never');
  if (o.sends.length === 0) return get('nowhere');
  if (o.early) return get('early', { when: seasonYear(strings, o.from.season, o.from.year) });
  const last = o.visits.at(-1);
  if (o.resting && last !== undefined) {
    return get(last.outcome === 'slain' || last.outcome === 'dawn' ? 'resting_slain' : 'resting', { when: seasonYear(strings, seasonOf(last.tick), yearOf(last.tick)) });
  }
  if (o.chance <= 0) return get('poor', { n: BEAST_RENOWN_MIN });
  const list = listText(strings, o.sends.map((id) => beastName(registry, id)), 'and');
  return get(o.years <= 1 ? 'rich_yearly' : 'rich', { n: o.years, list });
}

function rowOf(registry: Registry, id: string): GreatBeastRow | undefined {
  return registry.derived<readonly GreatBeastRow[]>('greatBeasts').find((r) => r.id === id);
}

function takesText(strings: Strings, registry: Registry, id: string, name = ''): string {
  const key = `ui.threats.beast_takes.${id}`;
  return strings.has(key) ? strings.get(key, { a_day: rowOf(registry, id)?.perDay || (rowOf(registry, id)?.breaks?.perDay ?? 0), ground: BEAST_CHARGE_GROUND, cold: BEAST_CHILL_RADIUS, name }) : '';
}

/** What keeps it off or sends it home, for a beast that has such a line of its own (`ui.threats.beast_ways.<id>`); '' for any other. */
function waysText(strings: Strings, registry: Registry, id: string, name = ''): string {
  const key = `ui.threats.beast_ways.${id}`;
  return strings.has(key) ? strings.get(key, { n: (rowOf(registry, id)?.sated[0]?.count ?? 0).toLocaleString('en-US'), name }) : '';
}

/** The Coming block of a warned beast: "Coming in 2 days:", "a hill giant, from the south", what it takes, and that it goes. */
export function beastComingLines(strings: Strings, registry: Registry, o: BeastOutlook, now: number): BeastLine[] {
  const c = o.coming;
  if (c === null) return [];
  const line = (text: string, indent = 2): BeastLine => ({ text, indent });
  return [
    line(strings.get('ui.threats.beast_coming', { when: whenWords(strings, c.arrivalTick, now) }), 0),
    line(strings.get('ui.threats.beast_who', { a_species: withArticle(strings, beastName(registry, c.species)), edge: strings.get(`ui.edge.${c.edge}`) })),
    line(takesText(strings, registry, c.species, c.markedName)),
    line(waysText(strings, registry, c.species, c.markedName)),
    line(strings.get('ui.threats.beast_stays', { n: rowOf(registry, c.species)?.stayDays ?? 0 })),
  ].filter((l) => l.text !== '');
}

/** Under the Active line of a beast on the map: what it takes and when it goes, while nobody has struck it; that it fights, once somebody has. */
export function beastHereLines(strings: Strings, registry: Registry, readers: ReaderSet, party: Party, now: number): string[] {
  const visit = party.beast;
  if (visit === undefined || party.state === 'retreat' || beastOf(readers, party) === undefined) return [];
  const when = whenWords(strings, visit.stayUntil, now);
  const name = visit.marked === undefined ? '' : readers.entities.get(visit.marked, C.Creature)?.name ?? '';
  if (visit.under !== undefined) return [strings.get(`ui.threats.beast_under.${visit.species}`, { name }), strings.get('ui.threats.beast_goes', { when })];
  if (visit.engaged !== undefined) return [strings.get('ui.threats.beast_fights', { when })];
  return [takesText(strings, registry, visit.species, name), waysText(strings, registry, visit.species, name), strings.get('ui.threats.beast_goes', { when })].filter((t) => t !== '');
}

/** The threats reader's outlook, where 18 is there to give it. */
export function outlookOf(readers: ReaderSet): BeastOutlook | null {
  return readers.has('18') ? readers.of<ThreatsReader>('18').beasts?.() ?? null : null;
}

/** The end of a visit, by its outcome and what it took: "The hill giant has gone. It took a goat and 20 ale." */
export function beastGoneText(strings: Strings, registry: Registry, visit: Pick<BeastVisitRecord, 'species' | 'outcome' | 'took'>): { text: string; key: string } {
  const list = beastTookText(strings, registry, visit.took);
  const own = `announce.beast.${visit.species}.gone.${visit.outcome}`;
  const key = strings.has(own) ? own : `announce.beast.gone.${visit.outcome}${visit.outcome === 'left' && list === '' ? '_nothing' : ''}`;
  return { text: strings.get(key, { species: beastName(registry, visit.species), list }), key };
}

/** A visit in the legend: "Spring, Y5: The hill giant has gone. It took a goat and 20 ale." */
export function beastLegendText(strings: Strings, registry: Registry, visit: BeastVisitRecord): string {
  return strings.get('ui.legend.beast', { when: seasonYear(strings, seasonOf(visit.tick), yearOf(visit.tick)), end: beastGoneText(strings, registry, visit).text });
}
