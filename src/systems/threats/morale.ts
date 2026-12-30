/**
 * Raid morale and raider nerve: `02-systems/18-threats-monsters-and-raids.md` § Party AI, Morale.
 *
 * A party's morale runs from 0 to 100 and starts by purpose. Its casualties, the loss of its
 * captains, traps and its own careless archers lower it; the foes it fells and the loot it takes
 * raise it. A party breaks when it falls to `MORALE_BREAK`, when half of it is lost (the floor of
 * the same scale), or, without a captain and out of a fight, below `MORALE_BREAK_LEADERLESS`. Each
 * raider's nerve is the morale below which it runs on its own; it comes from its species and its
 * entity id, so it draws on no stream.
 */

import { C, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { t1879, type TrapHurt } from '@core/t1879';
import type { EntityId, Tick } from '@core/types';
import type { TickContext } from '@core/system';
import { itemEffect, wieldedItem } from '@systems/items/item-effects';
import {
  MORALE_BREAK,
  MORALE_BREAK_LEADERLESS,
  MORALE_CAPTAIN_LOST,
  MORALE_CASUALTY,
  MORALE_FOE_FELLED,
  MORALE_LOOT,
  MORALE_OWN_FIRE,
  MORALE_START,
  MORALE_TRAP,
  MORALE_TRAP_FLOOR,
  MORALE_TRAP_FOE,
  MORALE_TRAP_HEARD,
  MORALE_TRAP_PARTY,
  NERVE_BELOW_FLEE_BLOOD,
  NERVE_SPREAD,
  PYRE_FEAR,
  PYRE_FEAR_DAYS,
} from './constants';

export type MoraleWord = 'steady' | 'shaken' | 'wavering' | 'breaking';
export type Casualty = keyof typeof MORALE_CASUALTY;

/** Purposes with a morale: the rest (thieves, the restless dead, caravans) never break on it. */
export function hasMorale(P: Party): boolean {
  return MORALE_START[P.purpose] !== undefined;
}

export function moraleOf(P: Party): number {
  return P.morale ?? MORALE_START[P.purpose] ?? 100;
}

export function moraleWord(value: number): MoraleWord {
  if (value >= 70) return 'steady';
  if (value >= 50) return 'shaken';
  if (value >= 30) return 'wavering';
  return 'breaking';
}

function setMorale(P: Party, value: number): void {
  P.morale = Math.max(0, Math.min(100, Math.round(value)));
}

/** A shock to the party's morale (negative lowers it); nothing for a party without morale. */
export function shake(P: Party, amount: number): void {
  if (!hasMorale(P) || P.state === 'retreat' || P.state === 'gone') return;
  setMorale(P, moraleOf(P) + amount);
}

/**
 * 14 § The pyre: goblins whose way came past a great pyre lit within `PYRE_FEAR_DAYS` have seen what became of the
 * last ones: the party's morale starts `PYRE_FEAR` lower, and the hall is told, but not of an ambush.
 */
export function sawThePyre(partyId: EntityId, P: Party, ctx: TickContext): void {
  if (P.civ !== 'gloam' || !hasMorale(P) || !ctx.readers.has('14')) return;
  const lit = ctx.readers.of<{ lastGreatPyre?(): number }>('14').lastGreatPyre?.() ?? -1;
  if (lit < 0 || ctx.tick - lit > PYRE_FEAR_DAYS * TICKS_PER_DAY) return;
  shake(P, -PYRE_FEAR);
  if (P.purpose !== 'ambush') ctx.emit({ type: 'PyreFeared', partyId, kind: P.purpose });
}

/**
 * A member's casualty, by its worst so far: a member that falls and then dies costs the death's
 * share, not both. The share is for a party of ten, scaled by the party's size. A casualty moves a
 * fight on: the party's stalemate is counted again from it (18 § Engage). `percent` is what the
 * weapon of a kill adds to its weight ({@link killPercent}).
 */
export function countCasualty(P: Party, H: Hostile, kind: Casualty, tick: Tick, percent = 0): void {
  const half = t1879().nerve === true && P.purpose === 'ambush' && kind !== 'fled' && (H as TrapHurt).t1879Hurt === true ? 0.5 : 1;
  const weight = (half * MORALE_CASUALTY[kind] * (100 + percent)) / 100;
  const counted = H.moraleLoss ?? 0;
  if (weight <= counted) return;
  H.moraleLoss = weight;
  fightMoved(P, tick);
  const size = Math.max(1, P.members.length);
  shake(P, -((weight - counted) * 10) / size);
}

/**
 * A trap that does not miss. One of the hall's own (`ownTrap`, 0 for any other) shakes a party that has heard of the gateway more,
 * once a trap. A party of more than `MORALE_TRAP_PARTY` feels it the less the larger it is, and no trap takes it below `MORALE_TRAP_FLOOR`: a siege
 * is shaken by a passage of traps and not sent home by it (T-1727, T-1745).
 */
export function shakeByTrap(P: Party, ownTrap: EntityId = 0): void {
  const heard = P.wary === true && ownTrap !== 0 && P.trapsMet?.includes(ownTrap) !== true;
  if (heard) (P.trapsMet ??= []).push(ownTrap);
  const share = Math.min(1, MORALE_TRAP_PARTY / Math.max(1, P.members.length));
  const shock = Math.max(1, (heard ? MORALE_TRAP_HEARD : MORALE_TRAP) * share * (t1879().nerve === true && P.purpose === 'ambush' ? 0.5 : 1));
  shake(P, -(share < 1 ? Math.max(0, Math.min(shock, moraleOf(P) - MORALE_TRAP_FLOOR)) : shock));
}

/**
 * One of the hall, a dwarf or a beast, has drawn blood from the party for the first time (`deeds`). A party of more than
 * `MORALE_TRAP_PARTY` that came to him through the hall's traps loses a morale for each trap that has hurt it, `MORALE_TRAP_FOE` at
 * most: the traps shake a siege, and whoever stands behind them breaks it (T-1745).
 */
export function shakeByFoeBehindTraps(P: Party): void {
  if (P.members.length <= MORALE_TRAP_PARTY) return;
  const traps = (P.deeds ?? []).filter((d) => d.kind === 'trap').length;
  if (traps > 0) shake(P, -Math.min(MORALE_TRAP_FOE, traps));
}
export function shakeByOwnFire(P: Party): void { shake(P, -MORALE_OWN_FIRE); }
export function steadyByLoot(P: Party): void { shake(P, MORALE_LOOT); }
export function steadyByFoeFelled(P: Party, percent = 0): void { shake(P, (MORALE_FOE_FELLED * (100 + percent)) / 100); }

/** 25 § Enchantments in combat, `morale_kill_percent`: how much more a kill weighs for the weapon in the killer's hand; 0 for no killer. */
export function killPercent(ctx: TickContext, killer: EntityId): number {
  return killer === 0 ? 0 : itemEffect(ctx.world.entities, ctx.registry, wieldedItem(ctx.world.entities, killer), 'morale_kill_percent');
}

/** 18 § Engage: someone fell on either side; a party that has engaged counts its stalemate from now. */
export function fightMoved(P: Party, tick: Tick): void {
  if (P.foughtSince !== undefined) P.foughtSince = tick;
}

/** The captains are gone: one large drop, once (`captainLost` is saved). Who lies on a road for a caravan knows what for without him (18 § What an old hall is worth). */
export function countCaptainLoss(P: Party, lost: boolean): void {
  if (!lost || P.captainLost === true || P.aim?.kind === 'road') return;
  P.captainLost = true;
  shake(P, -MORALE_CAPTAIN_LOST);
}

/** Whether morale alone breaks the party now. */
export function moraleBroken(P: Party, leaderless: boolean): boolean {
  if (!hasMorale(P)) return false;
  const m = moraleOf(P);
  return m <= MORALE_BREAK || (leaderless && P.state !== 'engage' && P.aim?.kind !== 'road' && m < MORALE_BREAK_LEADERLESS);
}

/**
 * A fortress creature killed or downed: each party whose member killed it, or holds it as its
 * target, takes heart once.
 */
export function steadyPartiesThatFelled(ctx: TickContext, victim: EntityId, killer: EntityId): void {
  const entities = ctx.world.entities;
  const killerParty = killer === 0 ? 0 : entities.get(killer, C.Hostile)?.partyId ?? 0;
  for (const partyId of entities.with(C.Party)) {
    const P = entities.get(partyId, C.Party);
    if (P === undefined || !hasMorale(P) || P.state === 'retreat' || P.state === 'gone') continue;
    const felled = partyId === killerParty ||
      P.members.some((m) => entities.alive(m) && ctx.world.services.combat?.targetOf(m) === victim);
    if (felled) {
      steadyByFoeFelled(P, partyId === killerParty ? killPercent(ctx, killer) : 0);
      fightMoved(P, ctx.tick);
    }
  }
}

/** A spread of 0 .. NERVE_SPREAD - 1 from the entity id (Knuth's multiplicative hash): no draw. */
function spreadOf(id: EntityId): number {
  return (Math.imul(id, 2654435761) >>> 0) % NERVE_SPREAD;
}

/**
 * The morale below which this raider runs on its own: its species' flee-at-blood percent less
 * `NERVE_BELOW_FLEE_BLOOD`, plus its spread. A captain never loses its nerve: it goes with its party.
 */
export function nerveOf(m: EntityId, H: Hostile, ctx: TickContext): number {
  // A captain never runs; nor does a driven rockgnaw, whose nerve is its driver's goad (T-825).
  if (H.role === 'captain' || H.role === 'rockgnaw') return -1;
  const creature = ctx.world.entities.get(m, C.Creature);
  const row = creature === undefined ? undefined
    : ctx.registry.table<{ id: string; fleeBloodPercent?: number | null }>('creatures').byIndex(creature.species);
  const base = (row?.fleeBloodPercent ?? 50) - NERVE_BELOW_FLEE_BLOOD;
  return base + spreadOf(m);
}
