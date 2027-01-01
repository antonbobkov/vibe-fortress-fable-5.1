/**
 * The grudge book in words (27 § The grudge book): a line as the hall writes it, what it says when the line is
 * struck, and the things and the dead by name. Every kind of line has several wordings, `ui.grudge.line.<kind>.<n>`,
 * which its lines take in turn.
 */

import { yearOf } from '@core/calendar';
import type { Registry } from '@core/registry';
import type { Tick } from '@core/types';
import { byDearness, GRUDGE_QUALITY, type GrudgeView, type LostDwarf, type LostThing } from '@systems/sorties';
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

/** One sort of thing, `n` of it: "Dagny Boar's silver mug", "a masterwork steel axe by Urist Oak", "6 iron bars", "Bess the mule". */
function thingWords(strings: Strings, registry: Registry, thing: LostThing, n: number, our = false): string {
  if (thing.kind === 'body') return strings.get('announce.theft.body', { whose: thing.name ?? '' });
  if (thing.kind === 'animal') {
    const species = registry.table<NamedRow>('creatures').byId(thing.type)?.name ?? thing.type;
    if (thing.name !== undefined) return strings.get('ui.animals.detail.named', { name: thing.name, species });
    if (our && thing.owner === undefined) return strings.get('ui.grudge.our', { item: species });
    return thing.owner === undefined ? withArticle(strings, species) : strings.get('ui.grudge.owned', { owner: thing.owner, item: species });
  }
  const row = registry.table<NamedRow>('items').byId(thing.type);
  const material = registry.table<NamedRow>('materials').byId(thing.material ?? '')?.name ?? '';
  if (thing.name !== undefined) return artifactWords(strings, thing.name, row, material);
  const best = (thing.quality ?? 0) >= GRUDGE_QUALITY;
  const plain = row === undefined ? thing.type : materialItemName(material, row, n).toLowerCase();
  const noun = best ? `${strings.get(`ui.item.quality.${GRUDGE_QUALITY}`)} ${plain}` : plain;
  if (thing.owner !== undefined) return strings.get('ui.grudge.owned', { owner: thing.owner, item: n === 1 ? noun : `${n} ${noun}` });
  const some = our ? strings.get('ui.grudge.our', { item: n > 1 ? `${n} ${noun}` : noun }) : n > 1 ? `${n} ${noun}` : row?.plural === undefined && noun.endsWith('s') ? noun : withArticle(strings, noun);
  return best && thing.maker !== undefined ? strings.get('ui.grudge.masterwork', { maker: thing.maker, item: some }) : some;
}

const alike = (a: LostThing, b: LostThing): boolean =>
  a.kind === 'item' && b.kind === 'item' && a.type === b.type && a.material === b.material && a.name === b.name && a.owner === b.owner
  && (a.quality ?? 0) >= GRUDGE_QUALITY === (b.quality ?? 0) >= GRUDGE_QUALITY && ((a.quality ?? 0) < GRUDGE_QUALITY || a.maker === b.maker);

/** Things by name, the dearest first and the like ones together: "Dagny Boar's silver mug, 2 iron helms and 14 other things"; `n`, how many in all. `our`: said of a place where not all is ours, "our 2 iron helms". */
export function thingsText(strings: Strings, registry: Registry, things: readonly LostThing[], more = 0, our = false): { readonly text: string; readonly n: number } {
  const groups: { thing: LostThing; n: number }[] = [];
  // What lies there with its owner needs no second telling of whose it is.
  const lying = things.filter((t) => t.kind === 'body').map((t) => t.who);
  for (const { owner, ...rest } of [...things].sort(byDearness)) {
    const thing: LostThing = owner === undefined || lying.includes(rest.ownerId) ? rest : { ...rest, owner };
    const same = groups.find((g) => alike(g.thing, thing));
    if (same === undefined) groups.push({ thing, n: thing.count });
    else same.n += thing.count;
  }
  const shown = groups.slice(0, groups.length === THINGS_NAMED + 1 && more === 0 ? THINGS_NAMED + 1 : THINGS_NAMED);
  const others = more + groups.slice(shown.length).reduce((sum, g) => sum + g.n, 0);
  const parts = shown.map((g) => thingWords(strings, registry, g.thing, g.n, our));
  if (others > 0) parts.push(strings.get('ui.grudge.more_things', { n: others }));
  return { text: listText(strings, parts, 'and'), n: others + shown.reduce((sum, g) => sum + g.n, 0) };
}

/** The dead of a line by name, "and 3 more" after the first few. */
export function deadText(strings: Strings, some: readonly LostDwarf[]): string {
  const dead = some.map((d) => d.name);
  const shown = dead.slice(0, dead.length === DEAD_NAMED + 1 ? DEAD_NAMED + 1 : DEAD_NAMED);
  return listText(strings, dead.length > shown.length ? [...shown, strings.get('ui.grudge.more_dead', { n: dead.length - shown.length })] : shown, 'and');
}

/** The things of a line but for what its dead say already: that it is their bodies, and that the kit was theirs. */
function kitOf(line: GrudgeView): readonly LostThing[] {
  const { dead, things } = line;
  if (dead === undefined) return things ?? [];
  return (things ?? []).filter((t) => t.kind !== 'body').map(({ owner, ...t }) => (owner === undefined || dead.some((d) => d.id === t.ownerId) ? t : { ...t, owner }));
}

/** What a line is about, in a few words for the log: the dead before their boots. */
export function grudgeSubject(ctx: Pick<SortieWords, 'strings' | 'registry'>, line: GrudgeView): { readonly text: string; readonly n: number } {
  if (line.dead !== undefined) return { text: deadText(ctx.strings, line.dead), n: line.dead.length };
  return thingsText(ctx.strings, ctx.registry, line.things ?? []);
}

/** The line as it stands in the book. */
export function grudgeText(ctx: SortieWords, line: GrudgeView, now: Tick): string {
  const { strings, registry } = ctx;
  // An animal goes on a rope and not in a sack.
  // A trading people has no cage.
  const place = placeOf(ctx, line.place);
  const kind = line.dead === undefined && line.things?.every((t) => t.kind === 'animal') === true ? 'led_off' : line.kind === 'kin_held' && place?.people !== undefined ? 'kin_guest' : line.kind;
  let wordings = 0;
  while (strings.has(`ui.grudge.line.${kind}.${wordings + 1}`)) wordings += 1;
  const { text, n } = grudgeSubject(ctx, line);
  const killer = line.killer === undefined ? strings.get('ui.grudge.they') : withArticle(strings, registry.table<NamedRow>('creatures').byId(line.killer)?.name ?? line.killer);
  const said = [strings.get(`ui.grudge.line.${kind}.${line.nth % Math.max(1, wordings) + 1}`, {
    place: place === undefined ? strings.get('ui.sorties.somewhere') : placeCalled(strings, registry, place),
    what: text, What: capitalize(text), n, Killer: capitalize(killer),
    ...(line.until === undefined ? {} : { until: grudgeDate(strings, line.until, now) }),
  })];
  const kit = line.dead === undefined ? [] : kitOf(line);
  if (kit.length > 0) said.push(strings.get('ui.grudge.and_kit', { what: thingsText(strings, registry, kit).text }));
  // What lies there can be fetched, and is counted with it; the rest is told apart, so that no two counts of one theft are at odds.
  if ((line.more ?? 0) > 0) said.push(strings.get('ui.grudge.gone', { n: line.more ?? 0 }));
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

/** What the log says of new lines: the gravest of them, the dead before an artifact before goods, and how many more there are. */
export function writtenText(ctx: SortieWords, lines: readonly GrudgeView[], now: Tick): string {
  const grave = (line: GrudgeView): number => (line.dead !== undefined ? 2 : line.kind === 'artifact' ? 1 : 0);
  const [first] = [...lines].sort((a, b) => grave(b) - grave(a) || a.id - b.id);
  if (first === undefined) return '';
  return [grudgeText(ctx, first, now), ...(lines.length === 1 ? [] : [ctx.strings.get('ui.grudge.more_lines', { n: lines.length - 1 })])].join(' ');
}

/** What the log says of lines that are struck: "Home again: Dagny Boar's silver mug. Answered for: Urist Oak.". */
export function struckText(ctx: SortieWords, lines: readonly GrudgeView[]): string {
  const avenged = lines.filter((line) => line.closed?.how === 'avenged');
  // Of a line that a raid closes, what an earlier raid brought home has been told.
  const now = (line: GrudgeView) => (thing: LostThing): boolean => thing.home === undefined || thing.home === line.closed?.tick;
  const things = lines.flatMap((line) => (avenged.includes(line) ? kitOf(line) : line.things ?? []).filter(now(line)));
  const back = lines.flatMap((line) => (line.kind === 'kin_held' && line.closed?.how === 'home' ? line.dead ?? [] : []));
  const dead = avenged.flatMap((line) => line.dead ?? []);
  return [
    ...(back.length === 0 ? [] : [ctx.strings.get('ui.grudge.struck_held', { what: deadText(ctx.strings, back) })]),
    ...(things.length === 0 ? [] : [ctx.strings.get('ui.grudge.struck_home', { what: thingsText(ctx.strings, ctx.registry, things).text })]),
    ...(dead.length === 0 ? [] : [ctx.strings.get('ui.grudge.struck_avenged', { what: deadText(ctx.strings, dead) })]),
  ].join(' ');
}
