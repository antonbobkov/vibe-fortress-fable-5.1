/**
 * The view of a dead dwarf's body (24 § Inspection; `ui-screens/panels.md` § Look): who it was and how it
 * died, what its burial waits for or who carries it, and, when it has not left, what it wants. By day the
 * body is what the player finds, so it says what the lingerer's own view says by night. It is no goods:
 * no value, no material and no category.
 */
import { formatDate } from '@core/calendar';
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { GRAVE_WISH, type DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { deathPlaceOfBody, deathWaitWords } from '../death-places';
import { withArticle } from '../messages';
import type { Strings } from '../strings';
import { deathWords, lingeringOf, wishWords } from './look-lingerer';

export interface DeadRow {
  readonly text: string;
  readonly tone?: 'alert' | 'value';
}

/** The rows of a dead dwarf's body; null for any other item. */
export function deadRows(env: { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }, id: EntityId): DeadRow[] | null {
  const { readers, strings } = env;
  const corpse = readers.entities.get(id, C.Corpse);
  if (corpse === undefined || corpse.dwarfName === null) return null;
  const who = readers.has('10') ? readers.of<DwarvesReader>('10').fallen(id) : null;
  const rows: DeadRow[] = [];
  if (who === null) rows.push({ text: strings.get('ui.look.lingerer.died', { date: formatDate(corpse.diedTick) }) });
  else {
    const death = deathWords(env, who);
    const title = who.title === undefined ? '' : strings.get(`ui.title.${who.title}`);
    rows.push({ text: who.profession === '' ? death : strings.get(title === '' ? 'ui.look.lingerer.was' : 'ui.look.dead.was_titled',
      { profession: withArticle(strings, who.profession.toLowerCase()), title, death }) });
  }
  rows.push(awaitedRow(env, id) ?? burialRow(env, id, corpse.memorialized === true));
  const l = who === null || who.lingererId === 0 ? undefined : lingeringOf(readers, who.lingererId);
  if (l === undefined || who === null) return rows;
  rows.push({ text: strings.get(`ui.look.dead.lingers.${who.sex}`), tone: 'value' });
  if (l.atRest !== undefined) rows.push({ text: strings.get('ui.look.lingerer.at_rest'), tone: 'value' });
  else if (l.wish !== GRAVE_WISH) rows.push({ text: strings.get(`ui.look.dead.wish.${who.sex}`, { wish: wishWords(env, l) }), tone: 'value' });
  return rows;
}

/** 11 § Blocking and retry, *Where one of us fell*: why nobody goes for the body, and what the player has said of it; null with no beast about. */
function awaitedRow(env: { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }, id: EntityId): DeadRow | null {
  const place = deathPlaceOfBody(env.readers, id);
  if (place === undefined || (!place.waits && place.how !== 'now')) return null;
  return { text: env.strings.get(`ui.look.dead.awaited.${place.how ?? 'wait'}`, deathWaitWords(env, place)), tone: 'alert' };
}

/** What its burial waits for, or who carries it. */
function burialRow(env: { readonly readers: ReaderSet; readonly strings: Strings }, id: EntityId, memorialized: boolean): DeadRow {
  const { readers, strings } = env;
  if (memorialized) return { text: strings.get('ui.look.dead.slab'), tone: 'value' };
  if (!readers.has('14')) return { text: strings.get('ui.look.dead.waiting'), tone: 'alert' };
  const buildings = readers.of<BuildingsReader>('14');
  const carrier = readers.has('13') ? readers.of<ItemsReader>('13').get(id)?.carriedBy ?? 0 : 0;
  const state = buildings.bodyBurial(id);
  const name = readers.entities.get(carrier, C.Creature)?.name ?? '';
  if (state === 'begun') return { text: strings.get(name === '' ? 'ui.look.dead.begun' : 'ui.look.dead.carried', { name }), tone: 'value' };
  if (state === 'no_way') return { text: strings.get(buildings.memorialEligible(buildings.deadOf(id)) ? 'ui.look.dead.no_way_slab' : 'ui.look.dead.no_way'), tone: 'alert' };
  return state === 'ready' ? { text: strings.get('ui.look.dead.ready'), tone: 'value' } : { text: strings.get('ui.look.dead.waiting'), tone: 'alert' };
}
