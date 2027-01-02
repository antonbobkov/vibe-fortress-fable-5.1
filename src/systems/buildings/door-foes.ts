/**
 * 19 § Hearth alert retreat, *A foe at the door*: how near the foes stand to one of the alert's doors, by walk, and whether one who
 * is brought in (16 § Squads) is as near. Steps are a walker's from the door's outer side with the alert's doors counted shut, so that of
 * several doors in a row a foe is only at the one he can walk up to.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Map3D } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { isSenseless } from '@systems/combat/factions';

/** Whether a creature is a foe who may walk in: hostile and seen, on his feet, in no cage, no beast let be, and not running for the edge of the map. */
export function walksIn(entities: EntityStore, id: EntityId): boolean {
  const h = entities.get(id, C.Hostile);
  return h !== undefined && !h.stealthed && h.quiet !== true && h.nerveLost !== true && h.behaviorState !== 'asleep' && entities.has(id, C.Position) &&
    entities.alive(id) && (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0 && !isSenseless(entities, id);
}

/** The foes who may walk in and stand no farther from a door than `within` tiles on any axis, by the tile they stand on; null for none. */
export function foesAbout(entities: EntityStore, map: Map3D, door: TileIndex, within: number): Map<TileIndex, number> | null {
  const { x, y, z } = map.unpack(door);
  let out: Map<TileIndex, number> | null = null;
  for (const id of entities.with(C.Hostile)) {
    const p = entities.get(id, C.Position);
    if (p === undefined || Math.max(Math.abs(p.x - x), Math.abs(p.y - y), Math.abs(p.z - z)) > within || !walksIn(entities, id)) continue;
    out ??= new Map<TileIndex, number>();
    const at = map.index(p.x, p.y, p.z);
    out.set(at, (out.get(at) ?? 0) + 1);
  }
  return out;
}

export interface FoesAtDoor {
  /** The steps the nearest of them has to the door: 0 in its doorway. */
  readonly steps: number;
  /** How many of them have `within` steps or fewer. */
  readonly foes: number;
}

/**
 * The foes within `within` steps of a door when the nearest of them is nearer to it than every tile of `waited`; null when none
 * is that near, or a tile of `waited` is as near. `doorway`: a door's own tile, -1 for a hatch, in which nobody stands;
 * `outer`: the tiles of its outer side, one step from it.
 */
export function foesAtDoor(
  doorway: TileIndex,
  outer: readonly TileIndex[],
  shut: ReadonlySet<TileIndex>,
  foes: ReadonlyMap<TileIndex, number>,
  waited: ReadonlySet<TileIndex>,
  walkable: (i: TileIndex) => boolean,
  steps: (i: TileIndex, fn: (to: TileIndex) => void) => void,
  within: number,
): FoesAtDoor | null {
  let nearest = -1;
  let n = 0;
  const seen = new Set<TileIndex>(doorway < 0 ? [] : [doorway]);
  let ring: TileIndex[] = [...seen];
  for (let d = 0; d <= within && (d === 0 || ring.length > 0); d += 1) {
    if (nearest < 0 && ring.some((t) => waited.has(t))) return null;
    for (const t of ring) {
      const here = foes.get(t) ?? 0;
      if (here > 0 && nearest < 0) nearest = d;
      n += here;
    }
    const next: TileIndex[] = [];
    const visit = (to: TileIndex): void => {
      if (seen.has(to) || shut.has(to) || !walkable(to)) return;
      seen.add(to);
      next.push(to);
    };
    if (d === 0) for (const t of outer) visit(t);
    else for (const t of ring) steps(t, visit);
    ring = next;
  }
  return nearest < 0 ? null : { steps: nearest, foes: n };
}
