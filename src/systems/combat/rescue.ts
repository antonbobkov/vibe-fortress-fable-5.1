/**
 * 16 § Squads, to the rescue (T-1660): a squad on `hold` with nobody at its posts goes to a foe who attacks one of the hall
 * that is no soldier, near its posts, and back to them when it is over.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { foesBeside } from './close-up';
import { ATTACKER_TILES, RESCUE_TILES } from './constants';
import type { Posted } from './cover';
import { isCreatureHostile } from './factions';
import type { TargetManager } from './targets';
import { rangeOf, soldierReaches } from './threats';

export interface Attacker { readonly id: EntityId; readonly tile: TileIndex }

/** The foes on their feet within `ATTACKER_TILES` of one of the hall, not a soldier on duty, whom they hold as their target, by id. */
export function attackersOfTheHall(ctx: TickContext, targets: Pick<TargetManager, 'targetOf'>): Attacker[] {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const out: Attacker[] = [];
  for (const id of entities.with(C.Hostile)) {
    const victim = targets.targetOf(id);
    if (victim === 0 || !entities.has(victim, C.Brain) || entities.get(victim, C.Creature)?.faction !== 'fortress' || entities.get(victim, C.Soldier)?.onDuty === true) continue;
    const p = entities.get(id, C.Position);
    const q = entities.get(victim, C.Position);
    if (p === undefined || q === undefined || p.z !== q.z || Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) > ATTACKER_TILES) continue;
    if (entities.get(id, C.Body)?.conscious === false || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) continue;
    out.push({ id, tile: map.index(p.x, p.y, p.z) });
  }
  return out;
}

/**
 * Where each member goes: to the nearest attacker (from its post, a level counting two) within `within` tiles of it that it can walk to, now its
 * target. Nobody goes while a foe stands beside a post, and neither does one with a foe at arm's length, or with a launcher or a channel.
 */
export function stepRescue(ctx: TickContext, members: readonly Posted[], attackers: readonly Attacker[], targets: TargetManager, within = RESCUE_TILES): ReadonlyMap<EntityId, TileIndex> {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const out = new Map<EntityId, TileIndex>();
  if ((globalThis as { T1854_OFF?: string }).T1854_OFF === 'help' || attackers.length === 0 || members.some((m) => foesBeside(ctx, m.id, m.post, targets).length > 0)) return out;
  for (const m of members) {
    const p = entities.get(m.id, C.Position);
    if (!m.up || p === undefined || rangeOf(entities, ctx.registry, m.id) !== undefined) continue;
    const at = map.index(p.x, p.y, p.z);
    if (foesBeside(ctx, m.id, at, targets).length > 0) continue;
    const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(m.post)), Math.abs(map.yOf(t) - map.yOf(m.post))) + 2 * Math.abs(map.zOf(t) - map.zOf(m.post));
    let best: Attacker | null = null;
    for (const a of attackers) {
      if (far(a.tile) > within || (best !== null && far(a.tile) >= far(best.tile))) continue;
      if (isCreatureHostile(entities, m.id, a.id, (e) => targets.targetOf(e)) && soldierReaches(ctx.readers, entities, ctx.registry, m.id, at, a.tile)) best = a;
    }
    if (best === null) continue;
    targets.setTarget(m.id, best.id);
    out.set(m.id, best.tile);
  }
  return out;
}
