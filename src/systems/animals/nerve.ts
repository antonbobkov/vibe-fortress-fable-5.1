/**
 * `02-systems/08-animals-and-domestication.md` § Wild behavior, *Loses its nerve* (T-1623): in a region of
 * peril 0 a wild animal of the surface that goes for a dwarf draws blood once and has enough. It runs, its
 * pack with it, and goes for no dwarf again unless one strikes it. One that was struck first fights it out.
 */

import { C, type Wild } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { isDwarf, packOf, startFlee, type BrainHost } from './brain';
import { isFlier } from './fliers';

/** Whether a wild animal of the species may lose its nerve here: an animal of the surface, in a region of peril 0. A cavern's keep theirs. */
function timorous(host: BrainHost, id: EntityId): boolean {
  if (host.quietRegion !== true || host.entities.has(id, C.Summoned)) return false;
  return (host.facts.row(host.entities.get(id, C.Creature)?.species ?? 0)?.biomes ?? []).length > 0;
}

/**
 * A blow of a wild animal has wounded somebody. It and every other of its pack that a blow has not roused lose
 * their nerve: those at a dwarf let go and run. Emits `AnimalLostNerve` once a pack.
 */
export function drewBlood(host: BrainHost, ctx: TickContext, id: EntityId, victim: EntityId): void {
  const w = host.entities.get(id, C.Wild);
  if (w === undefined || w.nerveLost !== undefined || w.roused === true || !isDwarf(host, victim) || !timorous(host, id)) return;
  let count = 0;
  for (const member of [id, ...packOf(host, id)]) {
    const m = host.entities.get(member, C.Wild);
    if (m === undefined || m.roused === true || m.nerveLost !== undefined) continue;
    count += 1;
    const next: Wild = { ...m, nerveLost: ctx.tick };
    const at = host.targetOf?.(member) ?? 0;
    // A flier's dive has ended with its blow (08 § Fliers), and it flies on.
    if ((member === id || ((m.state === 'attack' || m.state === 'hunt') && isDwarf(host, at))) && !isFlier(host, member)) {
      host.setTarget(member, 0);
      host.movement?.stopWalking(member);
      startFlee(host, ctx, member, next, [victim]);
    }
    host.entities.add(member, C.Wild, next);
  }
  ctx.emit({ type: 'AnimalLostNerve', id, dwarfId: victim, species: host.facts.idOf(host.entities.get(id, C.Creature)?.species ?? 0), count, how: count > 1 ? 'pack' : 'one' });
}
