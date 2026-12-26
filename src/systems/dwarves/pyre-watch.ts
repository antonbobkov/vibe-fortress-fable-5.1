/**
 * `10` § Social, comfort, joy, At the pyre: a dwarf with no work goes out to watch a pyre that burns
 * (14 § The pyre), stands round it two hours, warm, and has seen it for a fortnight.
 */

import type { Brain } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { Activities } from './activities';
import { PYRE_WATCH_FAR, PYRE_WATCH_RING, PYRE_WATCHERS } from './constants';
import { quiet } from './mourning';

/** Step 8 of behavior selection: whether the dwarf set out for a pyre on fire within `PYRE_WATCH_FAR`, to a tile of its own in the ring round it. */
export function watchPyre(ctx: TickContext, id: EntityId, b: Brain, allowed: ((tile: TileIndex) => boolean) | undefined, activities: Activities): boolean {
  if (!ctx.readers.has('14')) return false;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const burning = buildings.pyresBurning();
  if (burning.length === 0 || !quiet(ctx) || activities.isBlocked(id, 'joy', ctx.tick)) return false;
  const map = ctx.world.map;
  const from = ctx.world.services.movement?.tileOf(id) ?? -1;
  if (from < 0) return false;
  const plans = Array.from(activities.plans.values());
  for (const pyreId of burning) {
    const pyre = buildings.pyre(pyreId);
    const at = pyre?.footprint[0];
    if (pyre === undefined || at === undefined || pyre.seen.includes(id)) continue;
    const round = plans.filter((p) => p.fire === pyreId);
    if (round.length >= PYRE_WATCHERS || Math.max(Math.abs(map.xOf(at) - map.xOf(from)), Math.abs(map.yOf(at) - map.yOf(from))) > PYRE_WATCH_FAR) continue;
    const xs = pyre.footprint.map((t) => map.xOf(t));
    const ys = pyre.footprint.map((t) => map.yOf(t));
    const taken = new Set(round.map((p) => p.target));
    const z = map.zOf(at);
    const [x0, x1, y0, y1] = [Math.min(...xs) - PYRE_WATCH_RING, Math.max(...xs) + PYRE_WATCH_RING, Math.min(...ys) - PYRE_WATCH_RING, Math.max(...ys) + PYRE_WATCH_RING];
    let best = -1;
    let near = Infinity;
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += x === x0 || y === y0 || y === y1 ? 1 : Math.max(1, x1 - x)) {
      if (!map.inBounds(x, y, z)) continue;
      const tile = map.index(x, y, z);
      const d = Math.max(Math.abs(x - map.xOf(from)), Math.abs(y - map.yOf(from)));
      if (d >= near || taken.has(tile) || (allowed !== undefined && !allowed(tile))) continue;
      if (!ctx.readers.pathing.passable(tile, 'walker') || !ctx.readers.pathing.reachable(from, tile, 'walker')) continue;
      best = tile;
      near = d;
    }
    if (best < 0) continue;
    activities.startWatch(id, b, pyreId, best);
    return true;
  }
  return false;
}
