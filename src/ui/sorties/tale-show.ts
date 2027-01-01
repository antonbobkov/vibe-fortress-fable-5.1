/**
 * A raid's fight as the tale's screen watches it (`ui-screens/menus-and-world.md` § A tale): what the app plays for it
 * ({@link TaleShow}), and the plain rules of how it is shown: which moments it stops at, how fast it goes when it is
 * told rather than clocked, whom the picture goes to, and what each of the party is doing.
 *
 * Everything reads the small map's own readers (`core/pocket.ts`), never the hall's.
 */

import { C } from '@core/components';
import { effectValue } from '@core/effects';
import { TileKind } from '@core/map3d';
import type { PocketMoment, PocketOurs } from '@core/pocket';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { MapMark } from '@render/map-marks';
import type { MapView, TilePoint } from '@render/map-view';
import type { FilmedEnd } from '@systems/sorties';
import type { LogLine } from '../announcements';
import type { Surface } from '../surface';

/** A colour of the theme, by what it says. */
export type Tone = 'text' | 'dim' | 'alert' | 'bad';

/**
 * `asking`: the whole fight is being fought again, to see that it still comes out as it did, for a tale that has no film of
 * it; `changed`: it does not, or cannot be fought at all: the rules of fighting are not what they were.
 */
export type TaleShowState = 'asking' | 'ready' | 'changed';

export interface TaleShow {
  readonly state: TaleShowState;
  /** The small map as it is at {@link tick}. */
  readonly readers: ReaderSet;
  readonly tick: number;
  /** The whole fight's end; null while it is asked. */
  readonly result: FilmedEnd | null;
  readonly people: readonly EntityId[];
  /** What of the hall's lay there. */
  readonly ours: readonly PocketOurs[];
  /** One's name, dead or alive; '' for one the fight does not know. */
  nameOf(id: EntityId): string;
  /** Who held the place, by kind: how many there were and how many are left. `guards`: they stood guard for others. */
  foes(): readonly { readonly species: string; readonly of: number; readonly left: number; readonly guards?: true }[];
  /** The fight's own log so far, the oldest first. */
  readonly log: readonly LogLine[];
  /** Where one was last seen on the small map; null for one never there. */
  lastSeen(id: EntityId): TilePoint | null;
  /** Where the cage stands that one of them has opened by now, seen from who opened it last; null for none. */
  readonly cage: TilePoint | null;
  /** Go on for so many ticks, to the end at most. */
  play(ticks: number): void;
  /** Be at a tick: forward from here, back from the beginning. */
  seek(tick: number): void;
  close(): void;
}

/** The map of a fight on the screen, in either display mode, with a camera of its own. */
export interface TalePicture {
  readonly view: MapView;
  /** Lay the map into `rect`: its cells, `focus` lit, or in graphics mode the hole {@link paint} fills. */
  lay(s: Surface, rect: Rect, focus: EntityId | null): void;
  /** Graphics mode: the pixels of the map. */
  paint(marks: readonly MapMark[]): void;
  /** Whether the last frame drew its view whole. */
  settled(): boolean;
  /** Move the view a part of the way (`0` to `1`) to a point of the map, and onto its level. */
  glide(to: TilePoint, part: number): void;
}

/** How much a moment matters: 3 is watched at half the pace, 2 and 1 at the fight's own. */
function weight(m: PocketMoment, all: readonly PocketMoment[]): number {
  switch (m.kind) {
    case 'down': case 'died': return all.find((x) => x.kind === 'down' || x.kind === 'died') === m ? 3 : 2;
    case 'holder_died': return all.filter((x) => x.kind === 'holder_died').pop() === m ? 3 : 1;
    case 'woke': case 'seen': case 'turned': case 'lifted': case 'alarm': case 'taken': case 'freed': case 'rose': case 'ran': case 'trap':
    case 'keg_up': case 'gate': case 'over': case 'pen': case 'at_home': return 2;
    case 'first_blood': case 'bound': case 'broke': case 'in': case 'dozes': case 'laid': case 'walk': case 'postern': return 1;
    case 'dug': return m.what === 'vault' ? 2 : 1;
    case 'all_up': case 'held': case 'took': case 'away': case 'trap_seen': return 0;
  }
}

/** Ticks two moments must be apart to be stopped at one by one. */
const APART = 12;
/** A stop is reached so many ticks early, so that one sees it come. */
export const LEAD_TICKS = 30;

/** What `next moment` goes to, in order: every moment that matters, those of one breath as one; the coming in first and the leaving last. */
export function stopsOf(result: FilmedEnd): readonly PocketMoment[] {
  const out: PocketMoment[] = [];
  for (const m of result.moments) {
    const last = out[out.length - 1];
    if (m.kind !== 'away' && m.at > endOf(result)) continue;
    if (m.kind === 'in' || m.kind === 'away' || (weight(m, result.moments) > 0 && m.kind !== 'holder_died') || weight(m, result.moments) === 3) {
      if (last !== undefined && m.at - last.at < APART && m.kind !== 'away') {
        if (weight(m, result.moments) > weight(last, result.moments)) out[out.length - 1] = m;
      } else out.push(m);
    }
  }
  return out;
}

/** The end of a rescue stands so long after the last cage was opened: they are out of it, and not yet on their way. */
const CAGE_TICKS = 16;

/** The tick at which the last of a people's captives was let out by one of the party with the ground already theirs; null for any other fight. */
export function rescueOf(result: FilmedEnd): number | null {
  const held = result.moments.find((m) => m.kind === 'held')?.at;
  const last = result.moments.filter((m) => m.kind === 'freed' && m.by !== undefined).pop()?.at;
  return held === undefined || last === undefined || last < held ? null : last;
}

/** Where a fight that is watched ends: a rescue at the open cage, any other on the party as it goes, not on the ground it has left (27 § The tale, *The end*). */
export function endOf(result: FilmedEnd): number {
  const [gone, cage] = [result.going ?? result.ticks, rescueOf(result)];
  return cage === null ? gone : Math.min(gone, cage + CAGE_TICKS);
}

/** Whether the picture stands on the open cage: from the first who is let out, to the end of a rescue. */
export const atCage = (result: FilmedEnd, tick: number): boolean => rescueOf(result) !== null && tick >= (result.moments.find((m) => m.kind === 'freed' && m.by !== undefined)?.at ?? Infinity);

/** The tick the picture stands at for a stop: a little before it. */
export const stopTick = (m: PocketMoment, result: FilmedEnd): number => (m.kind === 'in' ? 0 : m.kind === 'away' ? endOf(result) : Math.max(0, m.at - LEAD_TICKS));

/**
 * The pace of a fight that is told: how many times the hall's own at speed 1. A tale hurries along the road in and
 * the gathering up, goes at the fight's pace while blows fall, and slows down for the first who falls and the last blow.
 */
export function toldPace(result: FilmedEnd, tick: number): number {
  const { moments } = result;
  let pace = 5;
  const from = moments.find((m) => m.kind === 'first_blood' || m.kind === 'woke' || m.kind === 'alarm' || m.kind === 'rose')?.at;
  const to = moments.find((m) => m.kind === 'held')?.at ?? result.ticks;
  if (from !== undefined && tick >= from - 40 && tick <= to + 20) pace = 1.5;
  if (tick > endOf(result) - 70) pace = Math.min(pace, 2);
  if (atCage(result, tick)) return 0.5;
  for (const m of moments) {
    const w = weight(m, moments);
    if (w === 3 && tick >= m.at - 14 && tick <= m.at + 12) return 0.5;
    if (w >= 2 && tick >= m.at - 24 && tick <= m.at + 24) pace = Math.min(pace, 1);
  }
  return pace;
}

/** Whom the picture is on because of what is about to happen, or has just happened; null: nobody in particular. */
export function momentOf(result: FilmedEnd, tick: number): EntityId | null {
  let best: { id: EntityId; w: number; far: number } | null = null;
  for (const m of result.moments) {
    const w = weight(m, result.moments);
    const id = m.kind === 'woke' || m.kind === 'down' || m.kind === 'died' || m.kind === 'holder_died' || m.kind === 'lifted' || m.kind === 'bound' || m.kind === 'alarm' || m.kind === 'taken' || m.kind === 'dug' || m.kind === 'rose' || m.kind === 'trap' || m.kind === 'keg_up' || m.kind === 'over' ? m.who
      // A captive is known on the small map by another number than the hall's: the one who lets him out is beside him.
      : m.kind === 'freed' ? m.by ?? m.who : undefined;
    if (id === undefined || w < 2 || tick < m.at - LEAD_TICKS || tick > m.at + 24) continue;
    const far = Math.abs(m.at - tick);
    if (best === null || w > best.w || (w === best.w && far < best.far)) best = { id, w, far };
  }
  return best?.id ?? null;
}

/** The tile the picture is on because something happens to the place itself: a gate that goes up. */
export function whereOf(result: FilmedEnd, tick: number): TileIndex | null {
  return result.moments.find((m) => m.where !== undefined && tick >= m.at - LEAD_TICKS && tick <= m.at + 24)?.where ?? null;
}

/** A point on open ground is looked at from the level over it while anybody is up there who can be seen from it: on the walk of a hold's wall. */
export function fromAbove(show: TaleShow, p: TilePoint): TilePoint {
  const { map, entities } = show.readers;
  const over = p.z + 1;
  if (over >= map.d || map.kindAt(map.index(Math.round(p.x), Math.round(p.y), over)) !== TileKind.Open) return p;
  const up = entities.with(C.Creature).some((id) => entities.get(id, C.Position)?.z === over && awake(show.readers, id));
  return up ? { ...p, z: over } : p;
}

const at = (readers: ReaderSet, id: EntityId): TilePoint | null => {
  const p = readers.entities.get(id, C.Position);
  return p === undefined ? null : { x: p.x, y: p.y, z: p.z };
};
const awake = (readers: ReaderSet, id: EntityId): boolean => readers.entities.alive(id) && readers.entities.get(id, C.Body)?.conscious !== false;

/** Whom one is fighting: a target within reach of a blow or a few steps. */
export function foeOf(readers: ReaderSet, id: EntityId): EntityId | null {
  const target = readers.entities.get(id, C.Soldier)?.targetId ?? 0;
  const [a, b] = [at(readers, id), target === 0 ? null : at(readers, target)];
  return a === null || b === null || a.z !== b.z || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 4 ? null : target;
}

/** Where the picture stands when no moment calls it: the middle of the blows, else of those on their feet, on the level most of them are on. */
export function middleOf(show: TaleShow): TilePoint | null {
  const { readers } = show;
  const up = show.people.filter((id) => awake(readers, id) && at(readers, id) !== null);
  const fighting = up.filter((id) => foeOf(readers, id) !== null);
  const points = (fighting.length > 0 ? fighting.flatMap((id) => [id, foeOf(readers, id) as EntityId]) : up).map((id) => at(readers, id) as TilePoint);
  if (points.length === 0) return null;
  const levels = [...new Set(points.map((p) => p.z))];
  const z = levels.reduce((a, b) => (points.filter((p) => p.z === b).length > points.filter((p) => p.z === a).length ? b : a));
  const on = points.filter((p) => p.z === z);
  return { x: on.reduce((sum, p) => sum + p.x, 0) / on.length, y: on.reduce((sum, p) => sum + p.y, 0) / on.length, z };
}

export type Doing = 'fighting' | 'down' | 'carried' | 'dead' | 'standing' | 'dread' | 'carrying' | 'taken' | 'gone' | 'caged';

/** What one of the party is doing now: `by`, who carries it, or whom it carries, or the foe. */
export function doingOf(show: TaleShow, id: EntityId): { readonly doing: Doing; readonly by?: EntityId } {
  const { readers, tick, result } = show;
  if (!readers.entities.alive(id)) return { doing: 'dead' };
  const here = at(readers, id);
  if (here === null) {
    const bound = (result?.moments ?? []).filter((m) => (m.kind === 'taken' || m.kind === 'freed') && m.who === id && m.at <= tick).pop();
    // One who was left lying is in their hands once the fight is over.
    return { doing: bound?.kind === 'taken' ? 'taken' : result?.caged?.includes(id) === true ? 'caged' : 'gone' };
  }
  // One who is carried is where his bearer is, or a step behind.
  const lifts = (result?.moments ?? []).filter((m) => m.kind === 'lifted' && m.at <= tick);
  const together = (who: EntityId, by: EntityId): boolean => {
    const [a, b] = [at(readers, who), at(readers, by)];
    return !awake(readers, who) && awake(readers, by) && a !== null && b !== null && a.z === b.z && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;
  };
  if (!awake(readers, id)) {
    const lift = lifts.filter((m) => m.who === id).pop();
    return lift?.by !== undefined && together(id, lift.by) ? { doing: 'carried', by: lift.by } : { doing: 'down' };
  }
  const load = lifts.filter((m) => m.by === id).pop();
  if (load?.who !== undefined && together(load.who, id)) return { doing: 'carrying', by: load.who };
  if (effectValue(readers.entities, id, 'flee', tick) > 0) return { doing: 'dread' };
  const foe = foeOf(readers, id);
  return foe === null ? { doing: 'standing' } : { doing: 'fighting', by: foe };
}
