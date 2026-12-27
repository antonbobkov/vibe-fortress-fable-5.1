/**
 * 10 § Behavior selection, step 1, *Let it lie*: a dwarf who hides behind a shut door from a wild beast that sleeps
 * has had enough of it after `LET_LIE_TICKS`, and goes about past it. While it sleeps he does not mind it, and the
 * hall's ways lead round it as far as it hears; awake it is what it was to him.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Map3D } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { NOISE_RADIUS } from '@systems/animals/constants';
import { LET_LIE_TICKS } from './constants';
import type { ThreatMemory } from './state';

/** Whether a hostile is a wild beast in its sleep. */
export function beastSleeps(entities: EntityStore, id: EntityId): boolean {
  return entities.alive(id) && entities.get(id, C.Wild)?.state === 'sleep';
}

/** Whether a dwarf does not mind the hostile it remembers: a beast it has let lie, for as long as it sleeps. */
export function letsLie(entities: EntityStore, memory: ThreatMemory | undefined): boolean {
  return memory?.letLie === true && beastSleeps(entities, memory.hostileId);
}

/** The memory of a dwarf that would hide now, the hours of the beast's sleep counted in it; `letLie` when it has hidden long enough. */
export function hidesOn(entities: EntityStore, memory: ThreatMemory, tick: number): ThreatMemory {
  const { asleepSince, ...rest } = memory;
  if (!beastSleeps(entities, memory.hostileId)) return rest;
  const since = asleepSince ?? tick;
  return tick - since >= LET_LIE_TICKS ? { ...rest, letLie: true } : { ...rest, asleepSince: since };
}

/** The tiles in earshot of the sleeping beasts that somebody lets lie; null with none. */
export function sleepersGround(entities: EntityStore, map: Map3D, memories: Iterable<ThreatMemory>): ReadonlySet<TileIndex> | null {
  let ground: Set<TileIndex> | null = null;
  const seen = new Set<EntityId>();
  for (const memory of memories) {
    if (memory.letLie !== true || seen.has(memory.hostileId) || !letsLie(entities, memory)) continue;
    seen.add(memory.hostileId);
    const p = entities.get(memory.hostileId, C.Position);
    if (p === undefined) continue;
    ground ??= new Set();
    for (let y = Math.max(0, p.y - NOISE_RADIUS); y <= Math.min(map.h - 1, p.y + NOISE_RADIUS); y += 1) {
      for (let x = Math.max(0, p.x - NOISE_RADIUS); x <= Math.min(map.w - 1, p.x + NOISE_RADIUS); x += 1) ground.add(map.index(x, y, p.z));
    }
  }
  return ground;
}
