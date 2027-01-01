/**
 * What of a fight stops the game (`02-systems/24-ui-and-input.md` § Announcements and the log, Deaths in a fight): its beginning, which
 * is the log's engagement line, and the first death of ours in it; the later deaths of the same fight are told without a pause, each
 * counting the fallen since, and what else a fight brings to one dwarf after another stops once ({@link FightWatch.first}).
 * A fight is on from a blow between the fortress and a foe while a hostile is on the map and blows keep coming
 * within `FIGHT_QUIET_TICKS`; it ends when no hostile is on the map, or after that quiet day. Which fight a death belongs
 * to the log tells (`AnnouncementLog.fightOf`): two far from each other are two. A death outside a fight (hunger, an illness, an
 * accident) is not a fight's and pauses as every danger line does. Presentation state, not saved: a fortress loaded
 * during a fight pauses at its next death.
 */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { orderNow, standingOrder } from '@systems/combat/squads';
import { FIGHT_LEVEL_TILES, FIGHT_QUIET_TICKS, GUARD_TILES } from './constants';

/** The causes of death a fight deals (17's `CreatureDied { cause }`): a blow, or the bleeding of its wounds. */
const FIGHT_CAUSES: ReadonlySet<string> = new Set(['killed', 'bled_out']);

/** How a death stands to the open fight: its first (the pause), a later one with the count since the first, or none. */
export type FightDeath = { readonly kind: 'none' } | { readonly kind: 'first' } | { readonly kind: 'later'; readonly fallen: number };

/** Whether a creature hostile to the fortress is on the map: a raider, a cavern or Deep creature, or a wild animal on the attack. */
export function hostileOnMap(readers: ReaderSet): boolean {
  let found = false;
  readers.entities.each('creature', (id) => {
    if (found) return;
    const creature = readers.entities.get(id, C.Creature);
    if (creature === undefined || creature.cagedIn !== undefined) return;
    if (creature.faction.startsWith('hostile') || creature.faction === 'deep') found = true;
    else if (creature.faction === 'wild' && readers.entities.get(id, C.Wild)?.state === 'attack') found = true;
  });
  return found;
}

/** How far two tiles lie from each other: the larger horizontal offset, and `FIGHT_LEVEL_TILES` for each level. */
export function tilesApart(readers: ReaderSet, a: TileIndex, b: TileIndex): number {
  const [p, q] = [readers.map.unpack(a), readers.map.unpack(b)];
  return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) + FIGHT_LEVEL_TILES * Math.abs(p.z - q.z);
}

export function onDuty(readers: ReaderSet, id: EntityId): boolean {
  return readers.has('16') && readers.of<CombatReader>('16').onDuty(id);
}

/**
 * Whether one of ours is a guard at his post: a soldier on duty, on no errand of his own, within `GUARD_TILES` of the station the player
 * gave his squad (or of its `station` order). One who drills, or whom a kill order sends out (on hold it sends nobody), is none; one who keeps
 * the post while the rest of his squad is out for a beast by itself is one (16 § Squads, A beast at one of ours).
 */
export function atPost(readers: ReaderSet, id: EntityId): boolean {
  const at = readers.entities.get(id, C.Position);
  if (at === undefined || !onDuty(readers, id)) return false;
  const combat = readers.of<CombatReader>('16');
  const squad = combat.squadOf(id);
  const sent = squad === undefined ? undefined : orderNow(squad);
  const order = squad !== undefined && sent?.kind === 'kill' && sent.unasked === true && combat.postOf(id) !== null ? standingOrder(squad) : sent;
  const station = order === undefined ? squad?.station ?? null : order.kind === 'station' ? order.tile : null;
  if (station === null || combat.onlyTrains(id) || readers.entities.get(id, C.Brain)?.behavior === 'need') return false;
  return tilesApart(readers, readers.map.index(at.x, at.y, at.z), station) <= GUARD_TILES;
}

export class FightWatch {
  /** The deaths of each fight after its first, by the fight's number. */
  private readonly fallen = new Map<number, number>();
  /** What has stopped the game in the fights that are on ({@link first}). */
  private readonly stopped = new Set<string>();

  /** Whether a fight is on now: a fortress blow within `FIGHT_QUIET_TICKS` (`lastBlow`, the log's) and a hostile on the map. */
  open(readers: ReaderSet, tick: number, lastBlow: number | null): boolean {
    return lastBlow !== null && tick - lastBlow <= FIGHT_QUIET_TICKS && hostileOnMap(readers);
  }

  /** Checked each game hour: a fight that has ended forgets its dead, so the next fight's first death pauses again. */
  hour(readers: ReaderSet, tick: number, lastBlow: number | null): void {
    if ((this.fallen.size > 0 || this.stopped.size > 0) && !this.open(readers, tick, lastBlow)) this.reset();
  }

  /** A fortress dwarf's death (`cause` from its `CreatureDied`) in `fight` (its number, null for none): the first of it, a later one, or none of a fight's. */
  death(cause: unknown, readers: ReaderSet, tick: number, lastBlow: number | null, fight: number | null): FightDeath {
    if (!this.open(readers, tick, lastBlow)) {
      this.reset();
      return { kind: 'none' };
    }
    if (fight === null || typeof cause !== 'string' || !FIGHT_CAUSES.has(cause)) return { kind: 'none' };
    const fallen = this.fallen.get(fight);
    this.fallen.set(fight, fallen === undefined ? 0 : fallen + 1);
    return fallen === undefined ? { kind: 'first' } : { kind: 'later', fallen: fallen + 1 };
  }

  /** Whether news of a kind may stop the game: always with no fight on, and once while one is. */
  first(kind: string, readers: ReaderSet, tick: number, lastBlow: number | null): boolean {
    if (!this.open(readers, tick, lastBlow)) return true;
    if (this.stopped.has(kind)) return false;
    this.stopped.add(kind);
    return true;
  }

  /** The alert has changed: what its doors shut out is news again. */
  alertChanged(): void {
    this.stopped.clear();
  }

  /** A fortress left or entered: no fight goes with it. */
  reset(): void {
    this.fallen.clear();
    this.stopped.clear();
  }
}
