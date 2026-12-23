/**
 * A lingerer's view (10 § The lingering; `ui-screens/panels.md` § Look): who it was and how it died,
 * since when it is here, the place it haunts, what lets it go, where its body lies and what it costs.
 * It is read by day too, when the map does not show it.
 */
import { formatDate } from '@core/calendar';
import { C, type Lingering } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { deathLineKey, killerWords } from '../announcements';
import { buildingName } from '../messages';
import type { Strings } from '../strings';

/** A row of a lingerer's view: a labelled fact, or a plain sentence without a label. */
export interface LingererRow {
  readonly name: 'since' | 'haunt' | 'wish' | 'body' | 'costs' | null;
  readonly text: string;
  readonly tone?: 'bad' | 'dim';
}

/** The labels of the rows, for the width of their column. */
export const LINGERER_FIELDS = ['since', 'haunt', 'wish', 'body', 'costs'] as const;

interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }

export function lingeringOf(readers: ReaderSet, id: EntityId): Lingering | undefined {
  return readers.entities.get(id, C.Lingering);
}

/** Where a lingerer is, or by day where it will be; -1 for a creature that is none. */
export function lingererTile(readers: ReaderSet, id: EntityId): TileIndex {
  const l = lingeringOf(readers, id);
  if (l === undefined) return -1;
  const p = readers.entities.get(id, C.Position);
  return p === undefined ? (l.places[l.haunt]?.tile ?? -1) : readers.map.index(p.x, p.y, p.z);
}

/** "Day 12 of Autumn": the day a dead dwarf died, without its year. */
export function dayWords(tick: number): string {
  return formatDate(tick).split(',')[0] ?? '';
}

/** The nights it has lingered, the one it began in included. */
export function nightsOf(l: Lingering, tick: number): number {
  return Math.floor((tick - l.since) / TICKS_PER_DAY) + 1;
}

/** Its haunt in words: "Mason's workshop #1", or by the kind of place when the workshop is gone. */
function hauntWords(env: Env, l: Lingering): string {
  const place = l.places[l.haunt];
  const shop = place?.buildingId === undefined ? '' : buildingName(env, place.buildingId);
  return shop !== '' ? shop : env.strings.get(`ui.look.lingerer.place.${place?.kind ?? 'death'}`);
}

/** Where its body is: "lies at (54,49,z17)", or lost. */
function bodyWords(env: Env, l: Lingering): string {
  const { readers, strings } = env;
  const tile = readers.of<DwarvesReader>('10').bodyState(l.dwarfId) === 'present' && readers.has('13') ? readers.of<ItemsReader>('13').tileOf(l.corpseId) : -1;
  return tile < 0 ? strings.get('ui.look.lingerer.body_lost') : strings.get('ui.look.lingerer.body_lies', { ...readers.map.unpack(tile) });
}

export function lingererRows(env: Env, id: EntityId): LingererRow[] {
  const { readers, registry, strings } = env;
  const l = lingeringOf(readers, id);
  if (l === undefined) return [];
  const name = readers.entities.get(id, C.Creature)?.name ?? '';
  const killer = l.killerName === undefined && l.killerSpecies === undefined ? '' : killerWords(strings, registry, l.killerName, l.killerSpecies);
  const cause = deathLineKey(strings, l.cause, killer);
  const rows: LingererRow[] = [
    { name: null, text: strings.get(l.profession === '' ? 'ui.look.lingerer.was_plain' : 'ui.look.lingerer.was', { profession: l.profession.toLowerCase(), date: formatDate(l.diedTick) }) },
  ];
  if (cause !== null) rows.push({ name: null, text: strings.get(cause, { name, killer }) });
  rows.push({ name: 'since', text: strings.get('ui.look.lingerer.nights', { date: dayWords(l.since), n: nightsOf(l, readers.calendar.tick) }) });
  rows.push({ name: 'haunt', text: hauntWords(env, l) });
  if (l.atRest !== undefined) return [...rows, { name: 'wish', text: strings.get('ui.look.lingerer.at_rest') }];
  rows.push({ name: 'wish', text: strings.get(`ui.look.lingerer.wish.${l.wish}`) });
  rows.push({ name: 'body', text: bodyWords(env, l) });
  rows.push({ name: 'costs', text: strings.get('ui.look.lingerer.costs'), tone: 'bad' });
  return rows;
}
