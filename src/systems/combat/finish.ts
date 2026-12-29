/**
 * 16 § Squads, one that lies senseless (T-1859): at a calm alert, with no foe on his feet to be seen, the nearest soldier on
 * duty goes to a raider or a thief who lies there, and ends it.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { Alert, EntityId, TileIndex } from '@core/types';
import { FINISH_TILES } from './constants';
import { isSenseless } from './factions';
import type { TargetManager } from './targets';
import { walksTo } from './threats';

const NONE: ReadonlyMap<EntityId, TileIndex> = new Map();

/** Whether a squad's members go: on `pursue`, and with no order of the player's. */
export function goesToFinish(squad: Squad, alert: Alert): boolean {
  return alert === 'calm' && squad.stance !== 'hold' && squad.orders.length === 0;
}

/**
 * Where those who go walk: for each that lies senseless, of a party or left behind by it, seen, in no cage and under no truce, the
 * nearest of `ready` within `FINISH_TILES` who can walk there, ties by id. Nobody while another of a party is up and about, a great beast too.
 */
export function stepFinish(ctx: TickContext, ready: () => readonly EntityId[], targets: Pick<TargetManager, 'targets'>): ReadonlyMap<EntityId, TileIndex> {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const lying: EntityId[] = [];
  for (const id of entities.with(C.Hostile)) {
    const h = entities.get(id, C.Hostile);
    const party = entities.get(h?.partyId ?? 0, C.Party);
    if (h === undefined || (h.partyId === 0 && h.leftBehind === undefined) || h.stealthed || !entities.alive(id) || !entities.has(id, C.Position) || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) continue;
    if (!isSenseless(entities, id)) return NONE;
    if (h.quiet !== true && party?.purpose !== 'beast') lying.push(id);
  }
  if (lying.length === 0) return NONE;
  const taken = new Set([...targets.targets].filter(([id]) => entities.has(id, C.Soldier)).map(([, foe]) => foe));
  const free = new Set(ready());
  const goers = new Map<EntityId, TileIndex>();
  for (const foe of lying.sort((a, b) => a - b)) {
    const p = entities.get(foe, C.Position);
    if (p === undefined || taken.has(foe)) continue;
    const to = map.index(p.x, p.y, p.z);
    let best: EntityId = 0;
    let least = FINISH_TILES + 1;
    for (const id of [...free].sort((a, b) => a - b)) {
      const q = entities.get(id, C.Position);
      if (q === undefined) continue;
      const far = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) + 2 * Math.abs(p.z - q.z);
      if (far >= least || !walksTo(ctx.readers, entities, id, map.index(q.x, q.y, q.z), to)) continue;
      best = id;
      least = far;
    }
    if (best === 0) continue;
    goers.set(best, to);
    free.delete(best);
  }
  return goers;
}
