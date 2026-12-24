/**
 * Auras: `02-systems/25-runecraft.md` § Effects. An artifact in use with an `aura` gives its bearer and
 * each conscious creature of the bearer's side within its radius, on its level, a timed effect. The
 * giving is hourly (`AURA_REFRESH_TICKS`) and starts from 13's list of artifacts, so a fortress with
 * none, and every other tick, does nothing.
 */

import { C, type ActiveEffect, type Spellbound } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { borneArtifacts } from '@systems/items/item-effects';
import { AURA_REFRESH_TICKS } from './constants';

/** On the hour, after the expired effects are dropped. */
export function refreshAuras(ctx: TickContext): void {
  if (!ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13').artifactItems();
  if (items.length === 0) return;
  const entities = ctx.world.entities;
  for (const { bearerId, effect } of borneArtifacts(entities, ctx.registry, items, 'aura')) {
    const at = entities.get(bearerId, C.Position);
    const side = entities.get(bearerId, C.Creature)?.faction;
    if (at === undefined || side === undefined || effect.effect === undefined || entities.get(bearerId, C.Body)?.conscious === false) continue;
    // One tick more than the hour, so the next giving meets it unexpired.
    const given: ActiveEffect = { kind: effect.effect, value: effect.value, until: ctx.tick + AURA_REFRESH_TICKS + 1, sourceId: bearerId };
    for (const id of ctx.readers.spatial.inRadius(ctx.world.map.index(at.x, at.y, at.z), effect.radius ?? 0, 'creature').slice()) {
      const p = entities.get(id, C.Position);
      if (p === undefined || p.z !== at.z || !entities.alive(id) || entities.get(id, C.Creature)?.faction !== side) continue;
      if (entities.get(id, C.Body)?.conscious !== true) continue;
      give(ctx, id, given);
    }
  }
}

/** The effect in place of the one this bearer gave before. */
function give(ctx: TickContext, id: EntityId, effect: ActiveEffect): void {
  const bound = ctx.world.entities.get(id, C.Spellbound);
  const others = bound?.effects.filter((e) => e.kind !== effect.kind || e.sourceId !== effect.sourceId || e.value !== effect.value) ?? [];
  ctx.world.entities.add<Spellbound>(id, C.Spellbound, { ...bound, effects: [...others, { ...effect }] });
}
