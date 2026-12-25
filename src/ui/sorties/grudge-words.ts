/**
 * The grudge book in words (27 § The grudge book): a line as the hall writes it, what it says when the line is
 * struck, and the things and the dead by name. Every kind of line has several wordings, `ui.grudge.line.<kind>.<n>`,
 * and a line keeps the one its number gives it.
 */

import { yearOf } from '@core/calendar';
import type { Registry } from '@core/registry';
import type { Tick } from '@core/types';
import { GRUDGE_QUALITY, type GrudgeView, type LostThing } from '@systems/sorties';
import { artifactWords, capitalize, listText, materialItemName, withArticle } from '../messages';
import { placeCalled } from '../place-lines';
import type { Strings } from '../strings';
import { placeOf, sortieDate, type SortieWords } from './words';

/** Things and dead named in one line; the rest are counted. */
const THINGS_NAMED = 3;
const DEAD_NAMED = 4;

interface NamedRow { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string }

/** "12 Summer", with its year when that is not this one. */
export function grudgeDate(strings: Strings, tick: Tick, now: Tick): string {
  const date = sortieDate(strings, tick);
  return yearOf(tick) === yearOf(now) ? date : strings.get('ui.grudge.date_year', { date, year: yearOf(tick) });
}

/** One sort of thing, `n` of it: "Dagny Boar's silver mug", "Urist Oak's masterwork, a steel axe", "6 iron bars", "Bess the mule". */
function thingWords(strings: Strings, registry: Registry, thing: LostThing, n: number): string {
  if (thing.kind === 'body') return strings.get('announce.theft.body', { whose: thing.name ?? '' });
  if (thing.kind === 'animal') {
    const species = registry.table<NamedRow>('creatures').byId(thing.type)?.name ?? thing.type;
    if (thing.name !== undefined) return strings.get('ui.animals.detail.named', { name: thing.name, species });
    return thing.owner === undefined ? withArticle(strings, species) : strings.get('ui.grudge.owned', { owner: thing.owner, item: species });
  }
  const row = registry.table<NamedRow>('items').byId(thing.type);
  const material = registry.table<NamedRow>('materials').byId(thing.material ?? '')?.name ?? '';
  if (thing.name !== undefined) return artifactWords(strings, thing.name, row, material);
  const noun = row === undefined ? thing.type : materialItemName(material, row, n).toLowerCase();
  if (thing.owner !== undefined) return strings.get('ui.grudge.owned', { owner: thing.owner, item: n === 1 ? noun : `${n} ${noun}` });
  const some = n > 1 ? `${n} ${noun}` : row?.plural === undefined && noun.endsWith('s') ? noun : withArticle(strings, noun);
  return thing.maker !== undefined && (thing.quality ?? 0) >= GRUDGE_QUALITY ? strings.get('ui.grudge.masterwork', { maker: thing.maker, item: some }) : some;
}

const alike = (a: LostThing, b: LostThing): boolean =>
  a.kind === 'item' && b.kind === 'item' && a.type === b.type && a.material === b.material && a.name === b.name && a.owner === b.owner
  && (a.quality ?? 0) >= GRUDGE_QUALITY === (b.quality ?? 0) >= GRUDGE_QUALITY && ((a.quality ?? 0) < GRUDGE_QUALITY || a.maker === b.maker);

/** Things by name, the like ones together: "Dagny Boar's silver mug, 2 iron helms and 14 smaller things"; `n`, how many in all. */
export function thingsText(strings: Strings, registry: Registry, things: readonly LostThing[], more = 0): { readonly text: string; readonly n: number } {
  const groups: { thing: LostThing; n: number }[] = [];
  for (const thing of things) {
    const same = groups.find((g) => alike(g.thing, thing));
    if (same === undefined) groups.push({ thing, n: thing.count });
    else same.n += thing.count;
  }
  const shown = groups.slice(0, groups.length === THINGS_NAMED + 1 && more === 0 ? THINGS_NAMED + 1 : THINGS_NAMED);
  const rest = more + groups.slice(shown.length).reduce((sum, g) => sum + g.n, 0);
  const parts = shown.map((g) => thingWords(strings, registry, g.thing, g.n));
  if (rest > 0) parts.push(strings.get('ui.grudge.more_things', { n: rest }));
  return { text: listText(strings, parts, 'and'), n: rest + shown.reduce((sum, g) => sum + g.n, 0) };
}

/** The dead of a line by name, "and 3 more" after the first few. */
function deadText(strings: Strings, line: GrudgeView): string {
  const dead = (line.dead ?? []).map((d) => d.name);
  const shown = dead.slice(0, dead.length === DEAD_NAMED + 1 ? DEAD_NAMED + 1 : DEAD_NAMED);
  return listText(strings, dead.length > shown.length ? [...shown, strings.get('ui.grudge.more_dead', { n: dead.length - shown.length })] : shown, 'and');
}

/** The things of a line that are no bodies, whose names stand in the line already. */
const kitOf = (line: GrudgeView): readonly LostThing[] => (line.things ?? []).filter((t) => t.kind !== 'body' || line.dead === undefined);

/** What a line is about, in a few words for the log: the dead before their boots. */
export function grudgeSubject(ctx: Pick<SortieWords, 'strings' | 'registry'>, line: GrudgeView): { readonly text: string; readonly n: number } {
  if (line.dead !== undefined) return { text: deadText(ctx.strings, line), n: line.dead.length };
  return thingsText(ctx.strings, ctx.registry, line.things ?? [], line.more);
}

/** The line as it stands in the book. */
export function grudgeText(ctx: SortieWords, line: GrudgeView, now: Tick): string {
  const { strings, registry } = ctx;
  let wordings = 0;
  while (strings.has(`ui.grudge.line.${line.kind}.${wordings + 1}`)) wordings += 1;
  const place = placeOf(ctx, line.place);
  const { text, n } = grudgeSubject(ctx, line);
  const killer = line.killer === undefined ? strings.get('ui.grudge.they') : withArticle(strings, registry.table<NamedRow>('creatures').byId(line.killer)?.name ?? line.killer);
  const said = [strings.get(`ui.grudge.line.${line.kind}.${(line.id - 1) % Math.max(1, wordings) + 1}`, {
    place: place === undefined ? strings.get('ui.sorties.somewhere') : placeCalled(strings, registry, place),
    what: text, What: capitalize(text), n, Killer: capitalize(killer),
    ...(line.until === undefined ? {} : { until: grudgeDate(strings, line.until, now) }),
  })];
  const kit = line.dead === undefined ? [] : kitOf(line);
  if (kit.length > 0) said.push(strings.get('ui.grudge.and_kit', { what: thingsText(strings, registry, kit, line.more).text }));
  if (line.closed === undefined) {
    if (line.onItsWay === true) said.push(strings.get('ui.grudge.on_its_way'));
    const still = (line.things ?? []).filter((t) => t.home === undefined);
    if (still.length > 0 && still.length < (line.things ?? []).length) said.push(strings.get('ui.grudge.still_there', { what: thingsText(strings, registry, still).text }));
  }
  return said.join(' ');
}

/** What is written after a line that is closed; '' for one that is open. */
export function grudgeEndText(ctx: SortieWords, line: GrudgeView, now: Tick): string {
  if (line.closed === undefined) return '';
  const { text, n } = grudgeSubject(ctx, line);
  return ctx.strings.get(`ui.grudge.end.${line.closed.how}`, { date: grudgeDate(ctx.strings, line.closed.tick, now), what: text, n });
}

/** What the log says of lines that are struck: "Dagny Boar's silver mug is home and Urist Oak is answered for". */
export function struckText(ctx: SortieWords, lines: readonly GrudgeView[]): string {
  return listText(ctx.strings, lines.map((line) => {
    const { text, n } = grudgeSubject(ctx, line);
    return ctx.strings.get(line.dead === undefined ? 'ui.grudge.struck_home' : 'ui.grudge.struck_avenged', { what: text, n });
  }), 'and');
}
