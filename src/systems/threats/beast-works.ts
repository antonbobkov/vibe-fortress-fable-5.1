/**
 * 18 § Great beasts, What it breaks: some beasts knock down what the hall has built under the open sky, a few
 * things a day (`breaks`). Never a door, a hatch, a bridge or a wall, never the depot, and never with somebody in it.
 */

import { C } from '@core/components';
import { atArmsLength } from '@core/pathfinding';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { chebyshevDist } from './ai';
import { goTo } from './beast-air';
import { inOpen, round, type Beast } from './beast-aims';
import { BEAST_BREAK_TICKS, BEAST_BURN_TICKS } from './constants';
import { breakable, burns } from './wreck';

/** The nearest building it may break today that stands wholly under the open sky, and a tile of its ground beside it; false for none. */
export function findWork(b: Beast, ground: ReadonlySet<TileIndex>): boolean {
  const { ctx, visit, row, pos } = b;
  if (row.breaks === undefined || (visit.broke ?? 0) >= row.breaks.perDay || !ctx.readers.has('14')) return false;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const rows = new Map(buildings.types().map((r) => [r.id, r] as const));
  let best: { id: EntityId; stand: TileIndex } | null = null;
  let least = Infinity;
  for (const id of ctx.world.entities.with(C.Building)) {
    const view = buildings.get(id);
    const type = view === undefined ? undefined : rows.get(view.typeId);
    if (view === undefined || type === undefined || view.typeId === 'trade_depot' || view.typeId.startsWith('troll_') || type.tags.includes('bridge')) continue;
    if (!breakable(view, id, type.category, type.tags, buildings) || (row.breaks.wooden === true && !burns(view.material, ctx))) continue;
    const far = chebyshevDist(pos, view.footprint[0] ?? pos, ctx.world.map);
    if (far >= least || !view.footprint.every((t) => inOpen(ctx, t))) continue;
    const stand = standBeside(b, view.footprint, ground);
    if (stand < 0) continue;
    best = { id, stand };
    least = far;
  }
  if (best === null) return false;
  visit.work = best;
  return true;
}

function standBeside(b: Beast, tiles: readonly TileIndex[], ground: ReadonlySet<TileIndex>): TileIndex {
  for (const t of tiles) for (const n of round(b.ctx, t)) if (!tiles.includes(n) && ground.has(n) && atArmsLength(b.ctx.world.map, b.ctx.readers.pathing, n, t)) return n;
  return -1;
}

/** It goes to the thing it means to break and strikes it for `BEAST_BREAK_TICKS`; false once there is nothing more to do about it. */
export function breakWork(b: Beast): boolean {
  const { ctx, visit, H, pos } = b;
  const work = visit.work;
  if (work === undefined) return false;
  const over = (): false => {
    delete visit.work;
    visit.broke = (visit.broke ?? 0) + 1;
    return false;
  };
  const view = ctx.readers.of<BuildingsReader>('14').get(work.id);
  if (view?.state !== 'built') return over();
  H.behaviorState = 'wreck';
  if (pos !== work.stand) return goTo(b, work.stand) === 'unreachable' ? over() : true;
  ctx.world.services.movement?.stopWalking(b.id);
  work.since ??= ctx.tick;
  const spent = ctx.tick - work.since;
  if (spent < BEAST_BREAK_TICKS) return true;
  const { entities } = ctx.world;
  if (view.footprint.some((t) => ctx.readers.entities.at(t).some((id) => entities.kind(id) === 'creature'))) return spent < BEAST_BREAK_TICKS + BEAST_BURN_TICKS ? true : over();
  ctx.emit({ type: 'OutdoorWrecked', partyId: H.partyId, id: b.id, tile: view.footprint[0] as TileIndex, tiles: view.footprint.slice(), how: 'broken', what: 'building',
    buildingId: work.id, buildingType: view.typeId, number: view.number ?? 0, zoneId: 0 });
  return over();
}
