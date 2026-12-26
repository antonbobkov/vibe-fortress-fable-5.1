/**
 * 18 § Great beasts, What the map shows: which species are great beasts, and the hidden ones whose two
 * eyes the player sees in the dark. A thief, an ambusher or any other hidden foe is never among them.
 */

import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import { TileFlag, type Map3D } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { BEAST_EYES_RADIUS } from './constants';

const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const greatByRegistry = new WeakMap<Registry, ReadonlySet<number>>();

/** The species of the `greatBeasts` table, by registry index; none without the table. */
export function greatSpecies(registry: Registry): ReadonlySet<number> {
  let out = greatByRegistry.get(registry);
  if (out === undefined) {
    const creatures = registry.table<{ id: string }>('creatures');
    const rows = registry.hasDerived('greatBeasts') ? registry.derived<readonly { species: string }[]>('greatBeasts') : [];
    out = new Set(rows.filter((r) => creatures.has(r.species)).map((r) => creatures.index(r.species)));
    greatByRegistry.set(registry, out);
  }
  return out;
}

/**
 * The hidden great beasts whose eyes show, ascending: each stands still within `BEAST_EYES_RADIUS`
 * tiles of an outer door (one with open sky beside it) or of a fortress creature under the open sky.
 */
export function hiddenEyes(entities: EntityStore, map: Pick<Map3D, 'index' | 'unpack' | 'inBounds' | 'flagsAt'>, readers: Pick<ReaderSet, 'has' | 'of'>, registry: Registry): EntityId[] {
  const great = greatSpecies(registry);
  if (great.size === 0) return [];
  const hidden: { id: EntityId; x: number; y: number; z: number }[] = [];
  for (const id of entities.with(C.Hostile)) {
    const h = entities.get(id, C.Hostile);
    if (h?.stealthed !== true || h.spotted || !great.has(entities.get(id, C.Creature)?.species ?? -1) || !entities.alive(id) || entities.get(id, C.Body)?.conscious === false) continue;
    const p = entities.get(id, C.Position);
    if (p !== undefined && (entities.get(id, C.Motion)?.pathId ?? 0) === 0) hidden.push({ id, x: p.x, y: p.y, z: p.z });
  }
  if (hidden.length === 0) return [];
  const lures: { x: number; y: number; z: number }[] = [];
  const outdoor = (i: TileIndex): boolean => (map.flagsAt(i) & TileFlag.Outdoor) !== 0;
  if (readers.has('14')) {
    const buildings = readers.of<BuildingsReader>('14');
    for (const id of buildings.byTag('door')) {
      const door = buildings.get(id);
      if (door?.state !== 'built') continue;
      for (const tile of door.footprint) {
        const p = map.unpack(tile);
        if (BESIDE.some(([dx, dy]) => map.inBounds(p.x + dx, p.y + dy, p.z) && outdoor(map.index(p.x + dx, p.y + dy, p.z)))) lures.push(p);
      }
    }
  }
  for (const id of entities.with(C.Creature)) {
    if (entities.get(id, C.Creature)?.faction !== 'fortress' || !entities.alive(id)) continue;
    const p = entities.get(id, C.Position);
    if (p !== undefined && outdoor(map.index(p.x, p.y, p.z))) lures.push(p);
  }
  return hidden
    .filter((b) => lures.some((l) => Math.max(Math.abs(l.x - b.x), Math.abs(l.y - b.y), Math.abs(l.z - b.z)) <= BEAST_EYES_RADIUS))
    .map((b) => b.id)
    .sort((a, b) => a - b);
}
