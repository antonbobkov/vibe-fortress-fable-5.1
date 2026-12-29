/**
 * 24 § Input model: what was marked for work where no dwarf can get to. The status row says so at once; the log only
 * once the plan has been left alone for a day, for the next box often opens the way to the last (T-1852).
 */
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { DESIGNATION_IDS, fortressReach } from './panels/designate';

export class LeftOut {
  private readonly tiles = new Set<TileIndex>();
  private since: Tick = 0;

  /** Another fortress: nothing of the plan of the last one is waited for. */
  reset(): void { this.tiles.clear(); }

  /** Something was marked: the day begins anew. `unreachable`: what of it nobody can reach as things stand. */
  marked(unreachable: readonly TileIndex[], tick: Tick): void {
    for (const t of unreachable) this.tiles.add(t);
    this.since = tick;
  }

  /** Each hour: once the day is over, those still marked and still out of reach, the first of them first; null with none. */
  hour(readers: ReaderSet, dwarves: readonly EntityId[]): readonly TileIndex[] | null {
    if (this.tiles.size === 0 || readers.calendar.tick - this.since < TICKS_PER_DAY) return null;
    const kinds = new Map<string, TileIndex[]>();
    for (const t of this.tiles) {
      const designation = readers.map.designationAt(t);
      const kind = designation === Designation.None ? undefined : DESIGNATION_IDS[designation];
      if (kind !== undefined) kinds.set(kind, [...(kinds.get(kind) ?? []), t]);
    }
    this.tiles.clear();
    const marked: Command[] = [];
    for (const [kind, tiles] of kinds) marked.push({ type: 'Designate', kind, tiles });
    const reach = fortressReach(readers, dwarves, marked);
    return reach === null || reach.unreachable.length === 0 ? null : reach.unreachable;
  }
}
