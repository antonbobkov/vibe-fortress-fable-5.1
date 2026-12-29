/**
 * 21 § Arrival, Hunters on the way: what hunts dwarves and is about near the way from the map's edge to the hall, and by which
 * edge tiles a wave comes clear of it. A look, on no random stream.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import { ARRIVAL_SPREAD } from '@systems/threats/constants';
import { findEdgeTiles } from '@systems/threats/parties';
import type { AnimalsReader } from '@systems/animals';
import { TileFlag } from '@core/map3d';
import type { Edge, EntityId, TileIndex } from '@core/types';
import { HUNTER_LEVELS, HUNTER_TILES } from './constants';

interface Spot { readonly id: EntityId; readonly x: number; readonly y: number; readonly z: number }

/** Those who hunt dwarves and are about, by id: a wild animal of a kind that comes for them by itself, asleep or not, and a foe of no party that has shown himself (a cavern's, one of the dead). */
export function huntersAbout(ctx: TickContext): Spot[] {
  const entities = ctx.world.entities as EntityStore;
  const animals = ctx.readers.has('08') ? ctx.readers.of<AnimalsReader>('08') : null;
  const hunts = (id: EntityId): boolean => {
    const creature = entities.get(id, C.Creature);
    if (creature === undefined || (creature.cagedIn ?? 0) !== 0) return false;
    if (creature.faction === 'wild') return animals?.huntsDwarves(creature.species) === true;
    const h = entities.get(id, C.Hostile);
    return h !== undefined && h.partyId === 0 && !h.stealthed && h.quiet !== true && creature.faction.startsWith('hostile');
  };
  return [...new Set([...entities.with(C.Wild), ...entities.with(C.Hostile)])].sort((a, b) => a - b).flatMap((id) => {
    const p = entities.get(id, C.Position);
    return p !== undefined && entities.alive(id) && hunts(id) ? [{ id, x: p.x, y: p.y, z: p.z }] : [];
  });
}

/** Those of them within `HUNTER_TILES` and `HUNTER_LEVELS` of a tile of the way that lies under the open sky. */
export function huntersNear(ctx: Pick<TickContext, 'world'>, hunters: readonly Spot[], way: readonly TileIndex[]): EntityId[] {
  const { map } = ctx.world;
  const open = way.filter((t) => map.hasFlag(t, TileFlag.Outdoor)).map((t) => map.unpack(t));
  return hunters.filter((h) => open.some((t) => Math.max(Math.abs(t.x - h.x), Math.abs(t.y - h.y)) <= HUNTER_TILES && Math.abs(t.z - h.z) <= HUNTER_LEVELS)).map((h) => h.id);
}

/**
 * The edge tiles by which so many come clear of all hunters: those of their own side of the map, else of the next that has any.
 * With none, the hunters near their own way in (near the first way there is, when their side has none). Null when no way leads in.
 */
export function clearWayIn(ctx: TickContext, hunters: readonly Spot[], goals: readonly TileIndex[], home: Edge, count: number): { readonly tiles: readonly TileIndex[] } | { readonly near: readonly EntityId[] } | null {
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  const sides: Edge[] = [home, ...(['n', 'e', 's', 'w'] as const).filter((e) => e !== home)];
  const labels = new Set(goals.map((t) => pathing.labelOf(t, 'walker')).filter((label) => label !== 0));
  // From the hall outward, a walker's steps, each side as far as its own tiles: mostly the first will do, and the hall looks
  // again for each one of a wave that comes on. What stands here is the tile before, two more than it is; 1 at the hall.
  const back = new Int32Array(map.tileCount);
  const queue = goals.filter((t, k) => goals.indexOf(t) === k);
  for (const t of queue) back[t] = 1;
  const steps = pathing.searchEdges('walker');
  let walked = 0;
  const comeTo = (end: TileIndex): boolean => {
    for (; back[end] === 0 && walked < queue.length; walked += 1) {
      const cur = queue[walked] as TileIndex;
      steps(cur, (to) => {
        if (back[to] !== 0) return;
        back[to] = cur + 2;
        queue.push(to);
      });
    }
    return back[end] !== 0;
  };
  let near: EntityId[] | null = null;
  for (const edge of sides) {
    const clear: TileIndex[] = [];
    for (const end of findEdgeTiles(map, edge, count, ARRIVAL_SPREAD, (t) => labels.has(pathing.labelOf(t, 'walker')))) {
      if (!comeTo(end)) continue;
      const way: TileIndex[] = [];
      for (let t = end; t >= 0; t = (back[t] as number) - 2) way.push(t);
      const met = huntersNear(ctx, hunters, way);
      if (met.length === 0) clear.push(end);
      else near ??= met;
    }
    if (clear.length > 0) return { tiles: clear };
  }
  return near === null ? null : { near };
}
