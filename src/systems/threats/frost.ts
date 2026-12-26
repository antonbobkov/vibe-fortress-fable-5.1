/**
 * Freezing (T-1632): `02-systems/18-threats-monsters-and-raids.md` § Party AI, Freezing.
 *
 * The cold wounds a raider as it wounds anyone (17 § Wound creation, Heat and cold), and a party shut out of a hall in a
 * cold snap stands in it. A party counts the time most of it has stood so. It is told of once, as the party waits, and a
 * party that has waited its patience in the frost with nothing left to break goes home while it can still walk.
 *
 * Nothing here draws on a stream, and a party that never freezes keeps no state.
 */

import { C, type Hostile, type Party } from '@core/components';
import { HOURS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { COLD_INJURY_C } from '@systems/materials/constants';
import { killCreature } from '@systems/health/tick';
import { FROST_PATIENCE_TICKS, LEFT_FROST_HOURS, THREATS_CADENCE } from './constants';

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

/**
 * On the hour, § Party AI, Left behind: each one left behind that lies senseless in a cold that wounds has lain an hour
 * longer in it. At `LEFT_FROST_HOURS` it dies of it, and with it all who lay down within a day of it, told in one line.
 */
export function leftInFrost(ctx: TickContext): void {
  if (!ctx.readers.has('05')) return;
  const { entities, map } = ctx.world;
  const lie: { m: EntityId; H: Hostile; hours: number }[] = [];
  for (const m of entities.with(C.Hostile)) {
    const H = entities.get(m, C.Hostile);
    if (H?.leftBehind === undefined || !entities.alive(m) || entities.get(m, C.Body)?.conscious !== false ||
      (entities.get(m, C.Creature)?.cagedIn ?? 0) !== 0 || !freezes(m, ctx)) continue;
    H.frostHours = (H.frostHours ?? 0) + 1;
    lie.push({ m, H, hours: H.frostHours });
  }
  if (!lie.some((l) => l.hours >= LEFT_FROST_HOURS)) return;
  const dead = lie.filter((l) => l.hours > LEFT_FROST_HOURS - HOURS_PER_DAY);
  const at = entities.get((dead[0] as { m: EntityId }).m, C.Position);
  const tile = at === undefined ? -1 : map.index(at.x, at.y, at.z);
  const thieves = dead.every((l) => l.H.role === 'thief');
  const count = dead.filter((l) => killCreature(ctx, l.m, 'cold')).length;
  if (count > 0) ctx.emit({ type: 'LeftToFrost', count, tile, thieves, snow: map.hasFlag(tile, TileFlag.Snow) });
}
