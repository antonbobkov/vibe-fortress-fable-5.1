/**
 * The `infest` hook: `02-systems/08-animals-and-domestication.md` § Vermin. A count of a species in the
 * hall follows a stock the hall keeps: one for each `perHead` units, `max` at most. Under it one a day
 * comes; over it one a day goes. Every draw is on `FAUNA_STREAM`.
 */

import { C } from '@core/components';
import { MAX_CREATURES } from '@core/constants';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { senseless, type BrainHost } from './brain';
import type { Foraging } from './forage';

export interface InfestHost {
  readonly brain: BrainHost;
  readonly foraging: Foraging;
  stream(): RngStream;
  spawn(species: number, at: TileIndex): EntityId;
  despawn(ctx: TickContext, id: EntityId): void;
  creatureCount(): number;
}

/** The count a stock feeds. */
export function infestCap(stock: number, perHead: number, max: number): number {
  return Math.min(max, Math.floor(stock / Math.max(1, perHead)));
}

export class Infest {
  /** Each species' last notice, by content id: the season (year × 4 + season); saved, omitted when empty. */
  readonly noticed = new Map<string, number>();
  private memo: { tick: number; ids: readonly EntityId[] } = { tick: -1, ids: [] };

  /** The living vermin, ascending by id: worked out once a tick for the tick's own callers; a reader, which gives no tick, keeps nothing. */
  living(host: BrainHost, tick?: number): readonly EntityId[] {
    if (this.memo.tick === tick) return this.memo.ids;
    const ids = host.entities.with(C.Wild).filter((id) => host.facts.isVermin(host.entities.get(id, C.Creature)?.species ?? 0) && host.entities.alive(id));
    if (tick !== undefined) this.memo = { tick, ids };
    return ids;
  }

  /** `DayPassed`: one comes, or one goes. */
  daily(h: InfestHost, ctx: TickContext): void {
    const facts = h.brain.facts;
    for (const species of facts.withHook('infest')) {
      const p = facts.habitOf(species)?.params;
      if (p?.perHead === undefined || p.max === undefined) continue;
      const loose = h.foraging.looseUnits(h.brain, ctx.tick);
      const cap = infestCap(loose, p.perHead, p.max);
      const here = this.living(h.brain, ctx.tick).filter((id) => h.brain.entities.get(id, C.Creature)?.species === species);
      if (here.length > cap) {
        // One knocked senseless goes nowhere: the last that can.
        const goes = here.filter((id) => !senseless(h.brain, id)).pop();
        if (goes !== undefined) h.despawn(ctx, goes);
        continue;
      }
      if (here.length === cap || h.creatureCount() >= MAX_CREATURES) continue;
      const cls = (facts.row(species)?.movementClass ?? 'small') as MovementClass;
      const tiles = Array.from(new Set(h.foraging.looseFood(h.brain, ctx.tick).map((c) => c.tile))).filter((t) => h.brain.readers.pathing.passable(t, cls)).sort((a, b) => a - b);
      if (tiles.length === 0) continue;
      // No `AnimalSpawned`: the season's one notice tells of them.
      const id = h.spawn(species, tiles[h.stream().int(0, tiles.length - 1)] as TileIndex);
      // Its first meal waits a rest too, so that a cat may have it first (T-1574).
      const wild = h.brain.entities.get(id, C.Wild);
      if (wild !== undefined) wild.forageAt = ctx.tick + (p.rest ?? 0);
      this.memo.tick = -1;
      const season = ctx.readers.calendar.year * 4 + ctx.readers.calendar.season;
      if (this.noticed.get(facts.idOf(species)) !== season) {
        this.noticed.set(facts.idOf(species), season);
        ctx.emit({ type: 'VerminSeen', species: facts.idOf(species), count: here.length + 1, loose });
      }
    }
  }
}
