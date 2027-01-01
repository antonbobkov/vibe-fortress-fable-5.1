/**
 * `02-systems/08-animals-and-domestication.md` § Wild behavior, *Loses its nerve* (T-1623): in a region of
 * peril 0 a wild animal of the surface that goes for a dwarf draws blood once and has enough. It runs, its
 * pack with it, and goes for no dwarf again unless one strikes it; struck, it fights back until it has drawn blood.
 */

import { C, type Wild } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { isDwarf, packOf, startFlee, type BrainHost } from './brain';
import { isFlier } from './fliers';

/** Whether a wild animal may lose its nerve here: one of the surface, in a region of peril 0. A cavern's keep theirs. */
export function timorous(host: BrainHost, id: EntityId): boolean {
  if (host.quietRegion !== true || host.entities.has(id, C.Summoned)) return false;
  return (host.facts.row(host.entities.get(id, C.Creature)?.species ?? 0)?.biomes ?? []).length > 0;
}

/** Whether a creature is one of a cavern's that has its share of the quiet (18 § Cavern monsters, T-1782): no guardian, no keeper, no wyrm. */
export function ofACavern(host: BrainHost, id: EntityId): boolean {
  const hostile = host.entities.get(id, C.Hostile);
  return hostile?.role === 'cavern_monster' && hostile.home === undefined && hostile.keeper === undefined && host.facts.idOf(host.entities.get(id, C.Creature)?.species ?? 0) !== 'magma_wyrm';
}

/** 08 § Habits, *A dwarf in danger*: a wild animal of the surface has wounded a dwarf of the hall: it and its pack have drawn blood from now on. */
export function markBlood(host: BrainHost, ctx: TickContext, id: EntityId, victim: EntityId): void {
  const w = host.entities.get(id, C.Wild);
  if (w === undefined || w.blood !== undefined || !isDwarf(host, victim)) return;
  for (const member of [id, ...packOf(host, id)]) {
    const m = host.entities.get(member, C.Wild);
    if (m !== undefined) host.entities.add(member, C.Wild, { ...m, blood: ctx.tick });
  }
}

/** 08 § Habits, *A dwarf in danger*: it or one of its pack has killed a dwarf of the hall: it stops the clock once more, for the next one it is close to. */
export function markKill(host: BrainHost, id: EntityId, victim: EntityId): void {
  if (!host.entities.has(id, C.Wild) || !isDwarf(host, victim)) return;
  for (const member of [id, ...packOf(host, id)]) {
    const m = host.entities.get(member, C.Wild);
    if (m?.warned?.stops === 2) host.entities.add(member, C.Wild, { ...m, warned: { ...m.warned, stops: 1 } });
  }
}

/**
 * A blow of a wild animal has wounded somebody. If it was a dwarf, the animal lets go and runs, though it was
 * struck first; the first time, its whole pack loses its nerve with it, and those at a dwarf run too. Emits
 * `AnimalLostNerve` that once.
 */
export function drewBlood(host: BrainHost, ctx: TickContext, id: EntityId, victim: EntityId): void {
  const w = host.entities.get(id, C.Wild);
  if (w === undefined || !isDwarf(host, victim) || !timorous(host, id)) return;
  const first = w.nerveLost === undefined;
  let count = 0;
  for (const member of first ? [id, ...packOf(host, id)] : [id]) {
    const m = host.entities.get(member, C.Wild);
    if (m === undefined) continue;
    count += 1;
    const next: Wild = { ...m, nerveLost: m.nerveLost ?? ctx.tick };
    const fighting = m.state === 'attack' || m.state === 'hunt';
    // A flier's dive ends with its blow (08 § Fliers), and it flies on.
    if (fighting && (member === id || isDwarf(host, host.targetOf?.(member) ?? 0)) && !isFlier(host, member)) {
      host.setTarget(member, 0);
      host.movement?.stopWalking(member);
      startFlee(host, ctx, member, next, [victim]);
    }
    host.entities.add(member, C.Wild, next);
  }
  if (first) ctx.emit({ type: 'AnimalLostNerve', id, dwarfId: victim, species: host.facts.idOf(host.entities.get(id, C.Creature)?.species ?? 0), count, how: count > 1 ? 'pack' : 'one' });
}
