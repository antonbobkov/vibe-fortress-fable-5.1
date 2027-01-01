/**
 * A tale's screen in words (`ui-screens/menus-and-world.md` § A tale): when it was, how it ended, what each of the
 * party is doing, why a fight cannot be watched. The drawing is the screen's (`screens/tale.ts`).
 */

import { yearOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { bodyPartNames } from '@systems/health';
import { heaped, oursWords, TALES_KEPT, takingWords, type SortieView, type TaleLine } from '@systems/sorties';
import { capitalize, speciesPlural } from '../messages';
import { doingOf, endOf, type TaleShow, type Tone } from './tale-show';
import { sortieDate, sortieTitle, type SortieWords } from './words';

/** "It has happened: Our raid on Cinder Hole, 13 Summer, Year 4". */
export function taleHead(ctx: SortieWords, sortie: SortieView): string {
  const at = sortie.tale?.fought ?? sortie.left ?? sortie.ordered;
  return ctx.strings.get('ui.tale.happened', { title: sortieTitle(ctx, sortie.order), date: sortieDate(ctx.strings, at), year: yearOf(at) });
}

/** "14 Summer, Year 4, by night": the hour they went in; the day they left when nobody fought. */
export function taleDate(ctx: SortieWords, sortie: SortieView): string {
  const at = sortie.tale?.fought ?? sortie.left ?? sortie.ordered;
  const hour = Math.floor((at % TICKS_PER_DAY) / TICKS_PER_HOUR);
  return ctx.strings.get(hour >= 18 || hour < 5 ? 'ui.tale.by_night' : 'ui.tale.by_day', { date: sortieDate(ctx.strings, at), year: yearOf(at) });
}

/** Why the fight of a tale cannot be watched, in one line; `changed`: it no longer comes out as it did. */
export function whyNot(ctx: SortieWords, sortie: SortieView, changed: boolean): string {
  if (changed) return ctx.strings.get('ui.tale.not.changed');
  return ctx.strings.get(sortie.told?.outcome === 'empty' ? 'ui.tale.not.empty' : 'ui.tale.not.dropped', { n: TALES_KEPT });
}

/** The line of the tale the fight has come to at a tick: the last that has happened. */
export function lineAt(lines: readonly TaleLine[], tick: number): number {
  let at = -1;
  lines.forEach((line, k) => { if (line.at <= tick) at = k; });
  return at;
}

/** The line that says who came out of the cage, the hall's own before others; -1 for none. */
export function cageLine(lines: readonly TaleLine[]): number {
  const own = lines.findIndex((l) => ['out.ours', 'out.both'].includes(l.beat));
  return own >= 0 ? own : lines.findIndex((l) => l.beat.startsWith('out.'));
}

/** One's first name: beside a full one there is no room for another. */
const short = (name: string): string => name.split(' ')[0] ?? name;

/** What one of the party is doing and how it is: "fighting, left arm hurt", "carried by Jarl". */
export function doingText(ctx: SortieWords, show: TaleShow, id: EntityId): { readonly text: string; readonly tone: Tone } {
  const { strings, registry } = ctx;
  const { doing, by } = doingOf(show, id);
  const body = show.readers.entities.get(id, C.Body);
  const say = (key: string): string => strings.get(`ui.tale.doing.${key}`, { who: by === undefined ? '' : short(show.nameOf(by)), his: strings.get(show.readers.entities.get(id, C.Creature)?.sex === 1 ? 'ui.tale.her' : 'ui.tale.his') });
  if (doing === 'dead' || doing === 'carried') return { text: say(doing), tone: doing === 'dead' ? 'bad' : 'alert' };
  if (doing === 'taken' || doing === 'caged') return { text: say(doing), tone: 'bad' };
  if (doing === 'down') return { text: say(body?.parts.some((p) => p.wounds.some((w) => w.bleed > 0 && !w.bandaged)) === true ? 'bleeding' : 'down'), tone: 'bad' };
  const names = bodyPartNames(show.readers.entities, registry, id);
  const hurt = (body?.parts ?? []).flatMap((p, k) => (p.wounds.length > 0 ? [names[k] ?? ''] : []));
  if (hurt.length === 0) return { text: say(doing), tone: doing === 'gone' ? 'dim' : doing === 'dread' ? 'alert' : 'text' };
  return { text: hurt.length === 1 ? strings.get('ui.tale.doing.hurt', { doing: say(doing), part: hurt[0] as string }) : strings.get('ui.tale.doing.hurts', { doing: say(doing), n: hurt.length }), tone: 'alert' };
}

/** "2 of 5 cave crawlers left", one line a kind. */
export function foesText(ctx: SortieWords, show: TaleShow): readonly string[] {
  const { registry, strings } = ctx;
  return show.foes().map(({ species, of, left, guards }) => {
    if (guards === true) return strings.get('ui.tale.guards_left', { n: left, of });
    const row = registry.table<{ id: string; name: string; plural?: string }>('creatures').byId(species);
    return strings.get('ui.tale.beasts_left', { n: left, of, beasts: of === 1 && row !== undefined ? row.name : speciesPlural(row) });
  });
}

/** What they have taken: all of it once the fight is over, before that whether anything has been. */
export function tookText(ctx: SortieWords, show: TaleShow): readonly string[] {
  const { result, tick } = show;
  const ours = (result?.moments ?? []).filter((m) => m.kind === 'took' && m.at <= tick).flatMap((m) => {
    const own = show.ours[m.ours ?? -1];
    return own === undefined ? [] : [capitalize(oursWords(ctx.registry, own, m.n ?? 1))];
  });
  if (result === null || tick < endOf(result)) {
    const named = (result?.moments ?? []).filter((m) => m.kind === 'took' && m.at <= tick && m.what !== undefined);
    if (named.length + ours.length === 0) return [ctx.strings.get('ui.tale.took_nothing')];
    return [...ours, ...named.map((m) => capitalize(takingWords(ctx.registry, { what: 'item', good: m.what as string, count: m.n ?? 1, ...(m.material === undefined ? {} : { material: m.material }) })))];
  }
  return result.takings.length + ours.length === 0 ? [ctx.strings.get('ui.tale.took_none')] : [...ours, ...heaped(result.takings).map((t) => capitalize(takingWords(ctx.registry, t)))];
}
