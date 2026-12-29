/**
 * 24 § Announcements and the log, More than one voice: the wording of a story line that comes more than once. A line's
 * key has its own text and, in `VOICES`, others, some of them true only then (`<key>@<when>`). What was told is kept
 * with the UI's state and saved; no stream of the simulation is drawn from, so the world's hash knows nothing of it.
 */
import { SEASON_NAMES, seasonOf } from '@core/calendar';
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import { hashString } from '@core/rng';
import type { GameEvent } from '@core/events';
import { fill, type Strings } from './strings';
import { VOICES } from './voices-lines';

/** How a maker's visit ended who had a piece of ours under their coat. */
const THIEVES: readonly string[] = ['robbed', 'caught'];
/** Nights a lingerer has walked before a line makes something of the count. */
export const LONG_STAY_DAYS = 12;
/** Dwarves at a wake that are many. */
export const WAKE_MANY = 15;

/** `told`: of each key, the wordings told, the latest last. `last`: how the last of a kind went (a mother let in, a wish missed). */
export interface VoiceMemory { told: Record<string, string[]>; last: Record<string, string> }

export const freshVoices = (): VoiceMemory => ({ told: {}, last: {} });

/** Read tolerantly from a save; also a copy. */
export function readVoices(saved: unknown): VoiceMemory {
  const out = freshVoices();
  const from = (saved ?? {}) as { told?: unknown; last?: unknown };
  for (const [key, ids] of Object.entries((from.told ?? {}) as Record<string, unknown>)) if (Array.isArray(ids)) out.told[key] = ids.filter((id): id is string => typeof id === 'string');
  for (const [key, how] of Object.entries((from.last ?? {}) as Record<string, unknown>)) if (typeof how === 'string') out.last[key] = how;
  return out;
}

interface Wording { readonly id: string; readonly text: string }

/** Every wording of a key beside its own text, those that hold only at times among them. */
export function otherWordings(key: string): readonly string[] {
  return Object.entries(VOICES).flatMap(([row, texts]) => (row === key || row.startsWith(`${key}@`) ? texts : []));
}

export class Voices {
  constructor(private readonly memory: () => VoiceMemory, private readonly seed: () => string = () => '') {}

  /** How the last of a kind went. */
  last(kind: string): string | undefined { return this.memory().last[kind]; }
  note(kind: string, how: string): void { this.memory().last[kind] = how; }

  /**
   * The words of a line (`own`: the key's own text, null for a key that has only the others): of those that hold now, the first that was never told, the ones true only now before the
   * others, and the ones of `also`, which hold as often as not, after them; when all were told, the one told longest ago.
   * Each world begins at another of a key's plain wordings.
   */
  say(key: string, own: string | null, params: Readonly<Record<string, string | number>>, when: readonly string[] = [], also: readonly string[] = []): string {
    const plain: Wording[] = [...(own === null ? [] : [own]), ...(VOICES[key] ?? [])].map((text, i) => ({ id: String(i), text }));
    const only = (list: readonly string[]): Wording[] => list.flatMap((w) => (VOICES[`${key}@${w}`] ?? []).map((text, i): Wording => ({ id: `${w}${i}`, text })));
    const [now, often] = [only(when), only(also)];
    if (plain.length + now.length + often.length === 1) return fill((plain[0] as Wording).text, params);
    const seed = this.seed();
    const from = seed === '' ? 0 : hashString(`${seed}:${key}`) % plain.length;
    const pool = [...now, ...plain.slice(from), ...plain.slice(0, from), ...often];
    const told = this.memory().told[key] ?? [];
    const pick = pool.reduce((best, w) => (told.lastIndexOf(w.id) < told.lastIndexOf(best.id) ? w : best));
    this.memory().told[key] = [...told.filter((id) => id !== pick.id), pick.id];
    return fill(pick.text, params);
  }
}

/** The words of a row of a page, for whom the line was told whose latest wording is `said`: the page speaks as the line did, and as often as it is drawn. */
export function pageWords(strings: Strings, key: string, said: string | undefined, params: Readonly<Record<string, string | number>> = {}): string {
  const [, when = '', n = '0'] = /^(\D*)(\d+)$/.exec(said ?? '') ?? [];
  const only = when === '' ? [] : VOICES[`${key}@${when}`] ?? [];
  const texts = only.length > 0 ? only : [strings.get(key), ...(VOICES[key] ?? [])];
  return fill(texts[Number(n) % texts.length] as string, params);
}

/** What is true of a line's moment that a wording may turn on, the most telling first. `n` counts what `more` counts. */
export function whenOf(event: GameEvent, readers: ReaderSet, voices: Voices, tick: number, params: Record<string, string | number>): string[] {
  const e = event as unknown as Record<string, unknown>;
  const how = (kind: string): string => voices.last(kind) ?? '';
  if (event.type === 'GuestCame') {
    const last = how(`guest.${String(e['kind'])}`);
    if (e['kind'] === 'mother') return last === '' ? [] : [last === 'bones' || last === 'earth' ? 'took' : 'sent'];
    if (e['kind'] === 'kin') return [...(SEASON_NAMES[seasonOf(tick)] === 'winter' ? ['snow'] : []), ...(last === 'stayed' ? ['stayed'] : [])];
    if (e['kind'] === 'maker') return THIEVES.includes(last) ? ['thief'] : last === 'lesson' || last === 'sold' ? ['again'] : [];
    return last === 'great' || last === 'fair' ? ['well'] : last === 'poor' ? ['poorly'] : last === 'declined' || last === 'no_word' ? ['unasked'] : [];
  }
  if (event.type === 'TravellerOffered') return [how('traveller')];
  if (event.type === 'Lingered') {
    // Of two that stay on the same day the first is told first: those after it are not counted yet.
    const since = (id: number): number => readers.entities.get(id, C.Lingering)?.since ?? 0;
    const own = Number(e['id']);
    params['n'] = readers.entities.with(C.Lingering).filter((id) => since(id) < since(own) || (since(id) === since(own) && id <= own)).length;
    return params['n'] > 1 ? ['more'] : [];
  }
  if (event.type === 'LaidToRest') {
    params['n'] = Number(e['days'] ?? 0);
    return [...(readers.entities.with(C.Lingering).some((id) => id !== e['id']) ? [] : ['last']), ...(params['n'] >= LONG_STAY_DAYS ? ['long'] : [])];
  }
  if (event.type === 'WakeHeld') return Number(e['came']) === 1 ? ['one'] : Number(e['came']) >= WAKE_MANY ? ['many'] : [];
  if (event.type === 'HarvestOffered') return how('harvest') === '' ? [] : ['again'];
  if (event.type === 'NamesRead') {
    const before = how('names');
    return before === '' ? [] : Number(e['count']) > Number(before) ? ['longer'] : ['none_new'];
  }
  if (event.type === 'WhimJudged') return how('whim') === 'missed' ? [e['met'] === true ? 'at_last' : 'again'] : [];
  if (event.type === 'PetAdopted') {
    params['n'] = readers.entities.get(Number(e['dwarfId']), C.Relationships)?.pets.filter((id) => readers.entities.alive(id)).length ?? 0;
    return params['n'] > 1 ? ['more'] : [];
  }
  return [];
}

/** What the lines to come may know of this one. */
export function remember(event: GameEvent, voices: Voices): void {
  const e = event as unknown as Record<string, unknown>;
  if (event.type === 'GuestGone') voices.note(`guest.${String(e['kind'])}`, String(e['end']));
  if (event.type === 'TravellerWord') { if (e['fate'] !== 'home' || e['refused'] !== true) voices.note('traveller', String(e['fate'])); }
  if (event.type === 'WhimJudged') voices.note('whim', e['met'] === true ? 'met' : 'missed');
  if (event.type === 'HarvestOffered') voices.note('harvest', 'asked');
  if (event.type === 'NamesRead') voices.note('names', String(e['count']));
}
