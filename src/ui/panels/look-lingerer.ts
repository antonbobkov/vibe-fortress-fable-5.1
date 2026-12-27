/**
 * A lingerer's view (10 § The lingering; `ui-screens/panels.md` § Look): who it was and how it died,
 * since when it is here, the place it haunts, what lets it go, where its body lies and what it costs.
 * It is read by day too, when the map does not show it.
 */
import { formatDate } from '@core/calendar';
import { C, type Lingering, type LingerSeek } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { GRAVE_WISH, habitOf, heldBack, nightsOf, type DwarvesReader } from '@systems/dwarves';
import { seekHolds } from '@systems/dwarves/second-act';
import type { ItemsReader } from '@systems/items';
import { deathLineKey, killerWords } from '../announcements';
import { buildingName, withArticle } from '../messages';
import type { Strings } from '../strings';

/** A row of a lingerer's view: a labelled fact, or a plain sentence without a label. */
export interface LingererRow {
  readonly name: 'since' | 'haunt' | 'habit' | 'wish' | 'or' | 'body' | 'costs' | null;
  readonly text: string;
  readonly tone?: 'bad' | 'dim';
}

/** The labels of the rows, for the width of their column. */
export const LINGERER_FIELDS = ['since', 'haunt', 'habit', 'wish', 'or', 'body', 'costs'] as const;

interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }

export function lingeringOf(readers: ReaderSet, id: EntityId): Lingering | undefined {
  return readers.entities.get(id, C.Lingering);
}

/** Where a lingerer is, or by day where it will be; -1 for a creature that is none. */
export function lingererTile(readers: ReaderSet, id: EntityId): TileIndex {
  const l = lingeringOf(readers, id);
  if (l === undefined) return -1;
  const p = readers.entities.get(id, C.Position);
  return p === undefined ? (l.seek?.tile ?? l.places[l.haunt]?.tile ?? -1) : readers.map.index(p.x, p.y, p.z);
}

/** The dead that linger, named for the newcomers who stay away: "Baldr Grimfoot and 3 more", both of two; '' for none. */
export function deadNames(readers: ReaderSet, strings: Strings): string {
  const names = readers.entities.with(C.Lingering).map((id) => readers.entities.get(id, C.Creature)?.name ?? '');
  if (names.length <= 1) return names[0] ?? '';
  return names.length === 2 ? strings.get('announce.list_and', { list: names[0] as string, last: names[1] as string })
    : strings.get('ui.population.dead_walk.more', { name: names[0] as string, n: names.length - 1 });
}

/** "Day 12 of Autumn": the day a dead dwarf died, without its year. */
export function dayWords(tick: number): string {
  return formatDate(tick).split(',')[0] ?? '';
}

/** Whom or which workshop it stands by, for the words about it (§ The lingering, After its habit). */
export function seekParams(env: Env, seek: LingerSeek): { dwarf: string; shop: string } {
  return { dwarf: env.readers.entities.get(seek.who ?? 0, C.Creature)?.name ?? '', shop: seek.buildingId === undefined ? '' : buildingName(env, seek.buildingId) };
}

/** Its haunt in words: "Mason's workshop #1", or by the kind of place when the workshop is gone. */
function hauntWords(env: Env, l: Lingering): string {
  if (seekHolds(env.readers.entities, l.seek)) return env.strings.get(`ui.look.lingerer.by.${l.seek.kind}`, seekParams(env, l.seek));
  const place = l.places[l.haunt];
  const shop = place?.buildingId === undefined ? '' : buildingName(env, place.buildingId);
  return shop !== '' ? shop : env.strings.get(`ui.look.lingerer.place.${place?.kind ?? 'death'}`);
}

/** Where its body is: "lies at (54,49,z17)", or lost. */
function bodyWords(env: Env, l: Lingering): string {
  const { readers, strings } = env;
  const body = readers.of<DwarvesReader>('10').bodyState(l.dwarfId);
  if (body === 'walking') return strings.get('ui.look.lingerer.body_walks');
  const tile = body === 'present' && readers.has('13') ? readers.of<ItemsReader>('13').tileOf(l.corpseId) : -1;
  return tile < 0 ? strings.get(`ui.look.lingerer.body_lost${l.bodyLost === undefined ? '' : `.${l.bodyLost}`}`) : strings.get('ui.look.lingerer.body_lies', { ...readers.map.unpack(tile) });
}

/** What a grave can be for it: with its body lost, no coffin (T-1621). */
function graveWords(env: Env, l: Lingering): string {
  return env.readers.of<DwarvesReader>('10').bodyState(l.dwarfId) === 'lost' ? env.strings.get('ui.look.lingerer.slab') : wishText(env.registry, GRAVE_WISH);
}

/** How and when it died, in one sentence: "Bled to death on Day 6 of Spring, Year 5." */
export function deathWords(env: Env, l: Pick<Lingering, 'cause' | 'killerName' | 'killerSpecies' | 'diedTick'>): string {
  const { registry, strings } = env;
  const killer = l.killerName === undefined && l.killerSpecies === undefined ? '' : killerWords(strings, registry, l.killerName, l.killerSpecies);
  // 16 § Kills and loot: a dwarf kills a dwarf of the hall by mistake alone.
  const mistake = l.cause === 'killed' && l.killerSpecies === registry.table('creatures').index('dwarf');
  const own = mistake ? 'ui.look.lingerer.died.mistake' : deathLineKey(strings, l.cause, killer)?.replace('announce.died', 'ui.look.lingerer.died');
  return strings.get(own !== undefined && strings.has(own) ? own : 'ui.look.lingerer.died', { killer, date: formatDate(l.diedTick) });
}

/** Its habit, with the nights left of it; what one without a habit does, or one whose habit is over. */
function habitWords(env: Env, l: Lingering): string {
  const habit = habitOf(env.registry, l, env.readers.calendar.tick);
  if (seekHolds(env.readers.entities, l.seek) && (habit === undefined || habit.left === 0)) return env.strings.get('ui.look.lingerer.waits');
  if (habit === undefined || habit.left === 0) return env.strings.get('ui.look.lingerer.no_habit');
  return env.strings.get('ui.look.lingerer.habit', { habit: habit.row.text, n: habit.left });
}

function wishText(registry: Registry, wish: string): string {
  return registry.table<{ id: string; text: string }>('wishes').byId(wish)?.text ?? '';
}

/** Its wish: the row's text with its killer, its craft or the one it waits for filled in. */
export function wishWords(env: Env, l: Lingering): string {
  const { readers, registry, strings } = env;
  const skill = registry.table<{ id: string; name: string }>('skills').byIndex(l.wishSkill ?? 0)?.name.toLowerCase() ?? '';
  const dwarf = readers.entities.get(l.wishDwarf ?? 0, C.Creature)?.name ?? l.wishName ?? '';
  const killer = l.killerSpecies === undefined ? '' : killerWords(strings, registry, undefined, l.killerSpecies);
  const words: Readonly<Record<string, string>> = { killer, skill, dwarf };
  const text = wishText(registry, l.wish).replace(/\{(\w+)\}/g, (_, word: string) => words[word] ?? '');
  // T-1616: what keeps the one it waits for.
  const held = l.wishDwarf === undefined ? null : heldBack(readers, l.wishDwarf);
  return held === null ? text : `${text} ${strings.get(`ui.look.lingerer.held.${held}.${readers.entities.get(l.wishDwarf ?? 0, C.Creature)?.sex ?? 0}`)}`;
}

/** What granted a wish, in words: "a wolf", the item made, or the visitor's name. */
export function grantedWords(registry: Registry, strings: Strings, wish: string, what: string): string {
  if (wish === 'my_killer') return withArticle(strings, registry.table<{ id: string; name: string }>('creatures').byId(what)?.name ?? what);
  return wish === 'my_work' ? (registry.table<{ id: string; name: string }>('items').byId(what)?.name ?? what).toLowerCase() : what;
}

export function lingererRows(env: Env, id: EntityId): LingererRow[] {
  const { readers, strings } = env;
  const l = lingeringOf(readers, id);
  if (l === undefined) return [];
  const death = deathWords(env, l);
  const rows: LingererRow[] = [
    { name: null, text: l.profession === '' ? death : strings.get('ui.look.lingerer.was', { profession: withArticle(strings, l.profession.toLowerCase()), death }) },
  ];
  rows.push({ name: 'since', text: strings.get('ui.look.lingerer.nights', { date: dayWords(l.since), n: nightsOf(l, readers.calendar.tick) }) });
  rows.push({ name: 'haunt', text: hauntWords(env, l) });
  rows.push({ name: 'habit', text: habitWords(env, l) });
  if (l.atRest !== undefined) return [...rows, { name: 'wish', text: strings.get('ui.look.lingerer.at_rest') }];
  rows.push({ name: 'wish', text: l.wish === GRAVE_WISH ? graveWords(env, l) : wishWords(env, l) });
  // A grave always does as well.
  if (l.wish !== GRAVE_WISH) rows.push({ name: 'or', text: graveWords(env, l) });
  rows.push({ name: 'body', text: bodyWords(env, l) });
  rows.push({ name: 'costs', text: strings.get('ui.look.lingerer.costs'), tone: 'bad' });
  return rows;
}
