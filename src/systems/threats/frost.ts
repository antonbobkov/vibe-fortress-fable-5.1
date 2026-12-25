/**
 * Freezing (T-1632): `02-systems/18-threats-monsters-and-raids.md` § Party AI, Freezing.
 *
 * The cold wounds a raider as it wounds anyone (17 § Wound creation, Heat and cold), and a party shut out of a hall in a
 * cold snap stands in it. A party counts the time most of it has stood so. It is told of once, as the party waits, and a
 * party that has waited its patience in the frost with nothing left to break goes home while it can still walk.
 *
 * Nothing here draws on a stream, and a party that never freezes keeps no state.
 */

import { C, type Party } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { COLD_INJURY_C } from '@systems/materials/constants';
import { FROST_PATIENCE_TICKS, THREATS_CADENCE } from './constants';

/** Whether the cold wounds the creature where it stands: outdoors, below its species' own limit (17 § Wound creation). */
function freezes(m: EntityId, ctx: TickContext): boolean {
  const { entities, map } = ctx.world;
  const p = entities.get(m, C.Position);
  const creature = entities.get(m, C.Creature);
  if (p === undefined || creature === undefined) return false;
  const tile = map.index(p.x, p.y, p.z);
  if (!map.hasFlag(tile, TileFlag.Outdoor)) return false;
  const limit = ctx.registry.table<{ id: string; coldC?: number }>('creatures').byIndex(creature.species)?.coldC ?? COLD_INJURY_C;
  return ctx.readers.of<{ temperatureAt(i: number): number }>('05').temperatureAt(tile) < limit;
}

function patienceOf(P: Party): number | undefined {
  return (FROST_PATIENCE_TICKS as Readonly<Partial<Record<string, number>>>)[P.purpose];
}

/** Each think of a party that has not turned home: the time most of it has stood in a cold that wounds. */
export function countFrost(P: Party, alive: readonly EntityId[], ctx: TickContext): void {
  if (patienceOf(P) === undefined || P.state === 'retreat' || !ctx.readers.has('05')) return;
  if (alive.filter((m) => freezes(m, ctx)).length * 2 > alive.length) {
    P.frost ??= { ticks: 0 };
    P.frost.ticks += THREATS_CADENCE;
    P.frost.now = true;
  } else if (P.frost !== undefined) delete P.frost.now;
}

/** A party that waits and freezes is told of, once. An ambush that still hides is not. */
export function tellFrost(partyId: EntityId, P: Party, ctx: TickContext): void {
  if (P.frost?.now !== true || P.frost.told === true || (P.purpose === 'ambush' && P.ambushSprung !== true)) return;
  P.frost.told = true;
  const p = ctx.world.entities.get(P.leaderId, C.Position);
  const tile = p === undefined ? P.goalTile : ctx.world.map.index(p.x, p.y, p.z);
  ctx.emit({ type: 'PartyFreezing', partyId, tile, snow: ctx.world.map.hasFlag(tile, TileFlag.Snow) });
}

/** The party has stood its patience in the frost: with nothing left to break it goes home. */
export function hadEnoughFrost(P: Party): boolean {
  const patience = patienceOf(P);
  return patience !== undefined && (P.frost?.ticks ?? 0) >= patience;
}
