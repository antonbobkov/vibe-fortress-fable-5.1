/**
 * `08` § The pale hart: the one animal that lives by the second cavern's grove (03 § The lanternwood grove).
 * It is set down once, the first hour the grove stands, beside it; it runs from whoever comes near, and comes
 * back; whoever has a sight of it first is told of, and so is its end. It draws on no stream.
 */

import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { tileOf, type BrainHost } from './brain';
import { HART_LOOK_TICKS, HART_SEEN_TILES } from './constants';

export const HART = 'pale_hart';

/** The hart: its id (0 once dead), and who has seen it, ascending. Absent before it is set down. */
export interface HartState {
  id: EntityId;
  seen: EntityId[];
}

export class PaleHart {
  private state: HartState | null = null;

  /** Each hour until it is there: beside the middle tree of the standing grove, on the nearest tile it can walk. */
  settle(host: BrainHost, ctx: TickContext, spawn: (species: number, at: TileIndex) => EntityId): void {
    if (this.state !== null || !ctx.readers.has('03')) return;
    const table = ctx.registry.table('creatures');
    const grove = ctx.readers.of<{ lanternGrove?(): readonly TileIndex[] }>('03').lanternGrove?.() ?? [];
    const middle = grove[grove.length >> 1];
    if (middle === undefined || !table.has(HART)) return;
    const { map } = host;
    for (let r = 1; r <= HART_SEEN_TILES; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
        const at = Math.max(Math.abs(dx), Math.abs(dy)) === r ? map.offset(middle, dx, dy, 0) : -1;
        if (at < 0 || !host.readers.pathing.passable(at, 'walker')) continue;
        // No `AnimalSpawned`: whoever sees it first is the one who tells of it.
        this.state = { id: spawn(table.index(HART), at), seen: [] };
        return;
      }
    }
  }

  /** Every `HART_LOOK_TICKS`: who has a sight of it, each once. */
  look(host: BrainHost, ctx: TickContext): void {
    const { state } = this;
    if (state === null || state.id === 0 || ctx.tick % HART_LOOK_TICKS !== 0 || !ctx.readers.has('10')) return;
    const at = tileOf(host, state.id);
    if (at < 0 || (host.entities.get(state.id, C.Creature)?.cagedIn ?? 0) !== 0) return;
    const { map } = host;
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    for (const id of dwarves.list()) {
      if (state.seen.includes(id)) continue;
      const from = tileOf(host, id);
      if (from < 0 || map.zOf(from) !== map.zOf(at) || Math.max(Math.abs(map.xOf(from) - map.xOf(at)), Math.abs(map.yOf(from) - map.yOf(at))) > HART_SEEN_TILES) continue;
      if (host.entities.get(id, C.Body)?.conscious === false || dwarves.activityText(id) === 'sleep' || !host.readers.pathing.lineOfSight(from, at)) continue;
      const first = state.seen.length === 0;
      state.seen = [...state.seen, id].sort((a, b) => a - b);
      ctx.emit({ type: 'HartSeen', dwarfId: id, tile: at, first });
    }
  }

  /** `CreatureDied`: its end is told in a hall where somebody has seen it. */
  died(id: EntityId, tile: TileIndex, ctx: TickContext): void {
    if (this.state === null || id === 0 || this.state.id !== id) return;
    this.state = { ...this.state, id: 0 };
    if (this.state.seen.length > 0) ctx.emit({ type: 'HartDied', tile, seen: this.state.seen.slice() });
  }

  serialize(): { hart?: HartState } {
    return this.state === null ? {} : { hart: { id: this.state.id, seen: this.state.seen.slice() } };
  }

  deserialize(state: { hart?: HartState }): void {
    this.state = state.hart === undefined ? null : { id: state.hart.id, seen: state.hart.seen.slice() };
  }
}
