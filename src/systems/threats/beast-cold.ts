/**
 * 18 § Great beasts, The rime wyrm: a cold goes about with one that `chills`. 05 makes it so cold round it under the
 * open sky that water freezes and crops die, and whoever stands in that cold walks and strikes slowly.
 */

import { C, type BeastVisit } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { FluidsReader } from '@systems/fluids/reader';
import { addEffect } from '@systems/magic/cast';
import type { MaterialsReader } from '@systems/materials';
import { chebyshevDist, hearthGoalTarget, type FortressTarget } from './ai';
import { inOpen, round, type Beast } from './beast-aims';
import type { BuildingsReader } from '@systems/buildings/reader';
import { BEAST_CHILL_MOVES, BEAST_CHILL_RADIUS, BEAST_COLD_C, BEAST_COLD_NUMB, BEAST_COLD_SLOW, BEAST_COLD_TICKS } from './constants';

/** One tick of its cold: 05 hears where it is now, and whoever of the fortress stands near it at `BEAST_COLD_C` or below is slowed. A roof or a fire keeps a tile warmer than that. */
export function chill(b: Beast, targets: readonly FortressTarget[]): void {
  const { ctx, visit, row, pos, id } = b;
  if (row.manner?.includes('chills') !== true || !ctx.readers.has('05')) return;
  const { map, entities } = ctx.world;
  if (visit.cold === undefined || map.zOf(visit.cold) !== map.zOf(pos) || chebyshevDist(visit.cold, pos, map) >= BEAST_CHILL_MOVES) {
    visit.cold = pos;
    ctx.emit({ type: 'ColdMoved', id, tile: pos, radius: BEAST_CHILL_RADIUS });
  }
  const heat = ctx.readers.of<MaterialsReader>('05');
  for (const t of targets) {
    if (!inOpen(ctx, t.tile) || chebyshevDist(pos, t.tile, map) > BEAST_CHILL_RADIUS || heat.temperatureAt(t.tile) > BEAST_COLD_C) continue;
    if (entities.get(t.id, C.Spellbound)?.effects.some((e) => e.kind === 'numb' && e.sourceId === id && e.until > ctx.tick) === true) continue;
    addEffect(entities, t.id, { kind: 'numb', value: BEAST_COLD_NUMB, until: ctx.tick + BEAST_COLD_TICKS, sourceId: id });
    addEffect(entities, t.id, { kind: 'slow', value: BEAST_COLD_SLOW, until: ctx.tick + BEAST_COLD_TICKS, sourceId: id }, ctx.registry);
  }
}

/** Its cold goes with it. */
export function thaw(ctx: TickContext, id: EntityId, visit: BeastVisit): void {
  if (visit.cold === undefined) return;
  delete visit.cold;
  ctx.emit({ type: 'ColdMoved', id, tile: -1, radius: 0 });
}

/** The tile of its ground beside the water nearest the hearth, where it lies; -1 with no water it can come to. */
export function waterside(b: Beast, ground: ReadonlySet<TileIndex>): TileIndex {
  const { ctx } = b;
  if (!ctx.readers.has('04')) return -1;
  const { map } = ctx.world;
  const fluids = ctx.readers.of<FluidsReader>('04');
  const hearth = hearthGoalTarget(b.pos, ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null, ctx);
  let best = -1;
  let least = Infinity;
  for (const t of ground) {
    const far = chebyshevDist(t, hearth, map);
    if (far > least || (far === least && t > best)) continue;
    let wet = false;
    for (const n of round(ctx, t)) {
      const below = map.offset(n, 0, 0, -1);
      if (n !== t && (water(fluids, n) || (below >= 0 && inOpen(ctx, below) && water(fluids, below)))) { wet = true; break; }
    }
    if (!wet) continue;
    best = t;
    least = far;
  }
  return best;
}

function water(fluids: FluidsReader, tile: TileIndex): boolean {
  return fluids.levelAt(tile) > 0 && fluids.typeAt(tile) === 'water';
}
