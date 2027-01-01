/**
 * 16 § Squads, going together (T-1599): the members a kill order sends wait for one another within sight of what they
 * go for, so that the first to come does not fight alone.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { MUSTER_WAIT_TICKS, PERCEPTION_RADIUS } from './constants';
import type { TargetManager } from './targets';
import { walksTo } from './threats';

/** Whether a creature is within sight of the prey as § Targeting's perception has it, walls aside. */
export function nearPrey(entities: Pick<EntityStore, 'get'>, id: EntityId, prey: EntityId): boolean {
  const a = entities.get(id, C.Position);
  const b = entities.get(prey, C.Position);
  return a !== undefined && b !== undefined && Math.abs(a.z - b.z) <= 2 && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= PERCEPTION_RADIUS;
}

/**
 * Whether a squad gathers before it falls on this creature: for a beast let be, yes; for a raider only while his party stands and
 * waits (18 § Party AI, Loiter; T-1849), not when it is on its way to the hall, fights or goes home.
 */
export function gathersFor(entities: Pick<EntityStore, 'get'>, prey: EntityId): boolean {
  const hostile = entities.get(prey, C.Hostile);
  if (hostile === undefined || hostile.partyId === 0 || hostile.quiet === true) return true;
  const party = entities.get(hostile.partyId, C.Party);
  return party?.purpose !== 'beast' && party?.state === 'loiter';
}

/**
 * § Squads, gathering first (T-1902): whether those sent to this creature meet before they set out, and not within its sight: a monster
 * of the caverns seeks out whoever comes near it, so the first within its sight would fight alone.
 */
export function gathersFirst(entities: Pick<EntityStore, 'get'>, prey: EntityId): boolean {
  return entities.get(prey, C.Hostile)?.role === 'cavern_monster';
}

/** Whether a foe goes for anybody of the hall, a dwarf or a beast of ours: whoever waits for others waits no longer. */
export function foeGoesForOurs(entities: Pick<EntityStore, 'get' | 'alive'>, targets: Pick<TargetManager, 'targets'>): boolean {
  const ours = (id: EntityId): boolean => entities.get(id, C.Creature)?.faction === 'fortress';
  return [...targets.targets].some(([foe, target]) => entities.alive(foe) && !ours(foe) && ours(target));
}

/** Whether a squad that gathers waits for this member: on duty and up; not one asleep or in his sickbed, nor one in flight or called to a raid abroad. */
export function waitsFor(entities: Pick<EntityStore, 'get'>, id: EntityId): boolean {
  const brain = entities.get(id, C.Brain);
  if (entities.get(id, C.Soldier)?.onDuty !== true || entities.get(id, C.Body)?.conscious === false) return false;
  return !(brain?.behavior === 'flee' || brain?.behavior === 'retreat' || brain?.behavior === 'patient' || brain?.behavior === 'march' || (brain?.behavior === 'need' && brain.activity === 'sleep'));
}

/** Whether a creature can strike anybody now: it is conscious, and its kind has a blow to give. */
export function couldHurt(ctx: TickContext, id: EntityId): boolean {
  const entities = ctx.world.entities;
  if (entities.get(id, C.Body)?.conscious === false) return false;
  return entities.has(id, C.Equipment) || (ctx.registry.table<{ id: string; attacks?: readonly unknown[] }>('creatures').byIndex(entities.get(id, C.Creature)?.species ?? 0)?.attacks?.length ?? 1) > 0;
}

/**
 * One tick of a squad with a kill order: the members who are there and hold back for the others, or null when nobody
 * does: all are there, a foe goes for anybody of the hall, or `MUSTER_WAIT_TICKS` are out (twice that while somebody is
 * walking there). From then on the squad gathers no more for this creature. The squad waits for whoever is on the way or
 * on a short errand, not for one asleep or in bed nor for one who does not go (`goes`), and for nobody at all before a creature that can hurt none.
 */
export function stepMuster(ctx: TickContext, squad: Squad, prey: EntityId, targets: TargetManager, goes: (id: EntityId) => boolean = () => true): ReadonlySet<EntityId> | null {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const was = squad.muster?.targetId === prey ? squad.muster : undefined;
  if (was === undefined && squad.muster !== undefined) delete squad.muster;
  const p = entities.get(prey, C.Position);
  // T-1784: one that lies senseless, or that could hurt nobody, is ended by the first to come.
  if (was?.closed !== true && !couldHurt(ctx, prey)) {
    if (was !== undefined) squad.muster = { targetId: prey, since: was.since, closed: true };
    return null;
  }
  if (was?.closed === true || p === undefined || squad.stance === 'hold' || !gathersFor(entities, prey)) return null;
  const to = map.index(p.x, p.y, p.z);
  const here: EntityId[] = [];
  let away = 0;
  let coming = false;
  for (const id of squad.members) {
    const q = entities.get(id, C.Position);
    const brain = entities.get(id, C.Brain);
    if (q === undefined || !waitsFor(entities, id) || !goes(id)) continue;
    if (brain?.behavior !== 'need' && nearPrey(entities, id, prey)) here.push(id);
    else if (entities.get(prey, C.Motion)?.movementClass === 'flier' || walksTo(ctx.readers, entities, id, map.index(q.x, q.y, q.z), to)) {
      away += 1;
      if (brain?.behavior === 'duty') coming = true;
    }
  }
  if (here.length === 0 || (was === undefined && away === 0)) return null;
  const since = was?.since ?? ctx.tick;
  if (away === 0 || foeGoesForOurs(entities, targets) || ctx.tick - since >= MUSTER_WAIT_TICKS * (coming ? 2 : 1)) {
    squad.muster = { targetId: prey, since, closed: true };
    return null;
  }
  if (was === undefined) squad.muster = { targetId: prey, since };
  return new Set(here);
}
