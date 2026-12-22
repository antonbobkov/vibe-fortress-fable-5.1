/**
 * The fight a fortress dwarf's death belongs to (`02-systems/24-ui-and-input.md` § Announcements
 * and the log): the game pauses at the first death of a fight (a raid, a siege, an ambush, a beast
 * attack), and the later deaths of the same fight are told without a pause, each counting the fallen
 * since. A fight is open from a blow between the fortress and a foe (the log's engagement) while a
 * hostile is on the map and blows keep coming within `FIGHT_QUIET_TICKS`; it ends when no hostile is
 * on the map, or after that quiet day. A death outside a fight (hunger, an illness, an accident) is
 * not a fight's and pauses as every danger line does. Presentation state, not saved: a fortress
 * loaded during a fight pauses at its next death.
 */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import { FIGHT_QUIET_TICKS } from './constants';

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

export class FightWatch {
  /** The deaths of the open fight after its first; null while no death of a fight has come. */
  private fallen: number | null = null;

  /** Whether a fight is on now: a fortress blow within `FIGHT_QUIET_TICKS` (`lastBlow`, the log's) and a hostile on the map. */
  private open(readers: ReaderSet, tick: number, lastBlow: number | null): boolean {
    return lastBlow !== null && tick - lastBlow <= FIGHT_QUIET_TICKS && hostileOnMap(readers);
  }

  /** Checked each game hour: a fight that has ended forgets its dead, so the next fight's first death pauses again. */
  hour(readers: ReaderSet, tick: number, lastBlow: number | null): void {
    if (this.fallen !== null && !this.open(readers, tick, lastBlow)) this.fallen = null;
  }

  /** A fortress dwarf's death (`cause` from its `CreatureDied`): the first of a fight, a later one, or none of a fight's. */
  death(cause: unknown, readers: ReaderSet, tick: number, lastBlow: number | null): FightDeath {
    if (!this.open(readers, tick, lastBlow)) {
      this.fallen = null;
      return { kind: 'none' };
    }
    if (typeof cause !== 'string' || !FIGHT_CAUSES.has(cause)) return { kind: 'none' };
    if (this.fallen === null) {
      this.fallen = 0;
      return { kind: 'first' };
    }
    this.fallen += 1;
    return { kind: 'later', fallen: this.fallen };
  }

  /** A fortress left or entered: no fight goes with it. */
  reset(): void {
    this.fallen = null;
  }
}
