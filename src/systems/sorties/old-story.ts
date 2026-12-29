/**
 * Who lived in an old hall, how it fell, and what the last page of its book says: `02-systems/27-sorties.md` § The old
 * hall, its story. Drawn from the world's seed and the hall's own name, so that it is the same story whoever goes. The
 * wordings are content (`docs/03-content/tales.md`).
 */

import { yearOf } from '@core/calendar';
import { hash, hash64 } from '@core/noise';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { Tick } from '@core/types';
import { OLD_FOLK, OLD_YEARS } from './constants';

export interface OldStory {
  /** Who dug it, and for how long it stood; of the player's own, that it was. */
  readonly lived: string;
  /** How it fell: absent of the player's own, who knows. */
  readonly fell?: string;
  /** What is written on the last page of the book in its vault. */
  readonly page: string;
}

/** The sayings of each beat, by their keys in order: the strings are some thousands, and a hall's places are looked at often. */
const BEATS = new WeakMap<object, Map<string, readonly string[]>>();

function sayings(strings: Readonly<Record<string, string>>, beat: string): readonly string[] {
  let beats = BEATS.get(strings);
  if (beats === undefined) BEATS.set(strings, beats = new Map());
  let some = beats.get(beat);
  if (some === undefined) beats.set(beat, some = Object.keys(strings).filter((k) => k.startsWith(`tale.hall.${beat}.`)).sort());
  return some;
}

/** `dead`: its own dead hold it; else what came up out of the deep does. */
export function oldStory(worldSeed: string, hall: { readonly name: string; readonly region: number; readonly dead: boolean; readonly ended?: Tick }, registry: Registry): OldStory {
  const rng = new RngStream(hash(hash64(worldSeed), 'places.story', hall.region, hall.name));
  const strings = registry.hasDerived('strings') ? registry.derived<Readonly<Record<string, string>>>('strings') : {};
  const names = registry.derived<{ readonly givenA: readonly string[]; readonly givenB: readonly string[]; readonly shared: readonly string[]; readonly hallFirst: readonly string[]; readonly hallSecond: readonly string[] }>('names');
  const founder = `${rng.pick([...names.givenA, ...names.givenB, ...names.shared])} ${rng.pick(names.hallFirst)}${rng.pick(names.hallSecond)}`;
  const params: Readonly<Record<string, string>> = { founder, hall: hall.name, n: String(rng.int(...OLD_FOLK)), years: String(rng.int(...OLD_YEARS)), year: String(hall.ended === undefined ? 0 : yearOf(hall.ended)) };
  const say = (beat: string): string => {
    const some = sayings(strings, beat);
    return some.length === 0 ? '' : (strings[rng.pick(some)] ?? '').replace(/\{(\w+)\}/g, (whole, name: string) => params[name] ?? whole);
  };
  const page = say('page');
  return hall.ended === undefined ? { lived: say('lived'), fell: say(hall.dead ? 'fell_dead' : 'fell_deep'), page } : { lived: say('ours'), page };
}
