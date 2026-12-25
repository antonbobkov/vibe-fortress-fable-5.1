/**
 * 18 § Great beasts, The ground a beast keeps: how near one that nobody has struck lets anyone of the fortress come
 * under the open sky, and what it does about it: it drives them off, and goes back to what it came for.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { APPROACH_RADIUS, TERRITORY_RADIUS } from '@systems/animals/constants';
import { chargeOf } from '@systems/combat/charge';
import { BEAST_KIND } from './beast-schedule';
import { BEAST_CHARGE_GROUND, BEAST_DEFENCE_TICKS, BEAST_POINT_TICKS } from './constants';

/** The tiles round it in which a beast let be turns on someone, by its temper (08 § Wild behavior); 0 for a neutral one. A charge needs room (08 § Habits, `charge`). */
export function groundRadius(entities: EntityStore, registry: Registry, beast: EntityId): number {
  const species = entities.get(beast, C.Creature)?.species ?? -1;
  const temper = registry.table<{ id: string; temper?: string }>('creatures').byIndex(species)?.temper;
  if (temper === 'aggressive') return APPROACH_RADIUS;
  if (temper !== 'territorial') return 0;
  return chargeOf(registry, species) === undefined ? TERRITORY_RADIUS : BEAST_CHARGE_GROUND;
}

/** The ground dwarves keep out of (19 § Hearth alert retreat, the line of fire): that of a great beast let be, in sight and not on its way home; 0 for any other creature. */
export function shunnedRadius(entities: EntityStore, registry: Registry, id: EntityId): number {
  const H = entities.get(id, C.Hostile);
  if (H?.role !== BEAST_KIND || H.stealthed) return 0;
  const P = entities.get(H.partyId, C.Party);
  if (P?.beast === undefined || P.beast.engaged !== undefined || P.beast.under !== undefined || P.state === 'retreat' || P.state === 'gone') return 0;
  return groundRadius(entities, registry, id);
}

/** Whether a blow at a beast let be was struck in defence: it had gone for someone lately, and who struck has no order to kill it. A trap (`by` 0) defends nobody. */
export function inDefence(ctx: TickContext, beast: EntityId, by: EntityId): boolean {
  const { entities } = ctx.world;
  const quarrel = entities.get(entities.get(beast, C.Hostile)?.partyId ?? 0, C.Party)?.beast?.quarrel;
  return by !== 0 && quarrel !== undefined && ctx.tick - quarrel.last <= BEAST_DEFENCE_TICKS && !orderedAt(entities, by, beast);
}

/** Whether a soldier's squad has an order to kill it. */
function orderedAt(entities: EntityStore, id: EntityId, beast: EntityId): boolean {
  const squad = entities.get(id, C.Soldier)?.squadId ?? 0;
  return entities.get(squad, C.Squad)?.orders.some((o) => o.kind === 'kill' && o.targetId === beast) === true;
}

/** It has let go of whom it went for: whoever struck back, without an order to kill it, lets it be as well. */
export function lettingBe(ctx: TickContext, beast: EntityId, foes: readonly { readonly id: EntityId }[]): void {
  const combat = ctx.world.services.combat;
  for (const { id } of foes) if (combat?.targetOf(id) === beast && !orderedAt(ctx.world.entities, id, beast)) combat.clearTarget(id);
}

/** A blow of one let be has gone home: it has made its point, and minds nobody for `BEAST_POINT_TICKS`. */
export function pointMade(ctx: TickContext, beast: EntityId): void {
  const H = ctx.world.entities.get(beast, C.Hostile);
  const visit = H?.role === BEAST_KIND ? ctx.world.entities.get(H.partyId, C.Party)?.beast : undefined;
  if (visit?.quarrel === undefined || visit.engaged !== undefined) return;
  visit.calmUntil = ctx.tick + BEAST_POINT_TICKS;
}
