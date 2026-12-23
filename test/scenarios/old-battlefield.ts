/** An old battlefield with its named skull laid by hand: what 03 and the arrival leave on one (18 § The revenant). */
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import type { ThreatsReader } from '@systems/threats';
import type { TestWorld } from './test-world';

export const CAPTAIN = 'Hrolf Notchbrow';

export function layNamedSkull(w: TestWorld, home: TileIndex): EntityId {
  const skull = w.spawnItem('skull', 'bone', home);
  w.game.world.services.items?.setName?.(skull, CAPTAIN);
  w.game.world.emit({ type: 'Embarked', fortressName: 'Test', regionId: 0 } as GameEvent);
  return skull;
}

export function surface(w: TestWorld, x: number, y: number): TileIndex {
  return w.index(x, y, w.map.columnSurfaceZ(x, y));
}

export function revenant(w: TestWorld): ReturnType<ThreatsReader['revenant']> {
  return w.readers.of<ThreatsReader>('18').revenant();
}

/** The dead that walk, by species. */
export function walking(w: TestWorld, species: string): EntityId[] {
  const e = w.game.world.entities;
  const kind = w.game.registry.table('creatures').index(species);
  return e.with(C.Hostile).filter((id) => e.alive(id) && e.get(id, C.Creature)?.species === kind);
}

/** The items lying on a tile, by type id, sorted. */
export function lying(w: TestWorld, tile: TileIndex): string[] {
  const items = w.game.registry.table<{ id: string }>('items');
  return w.readers.entities.at(tile).flatMap((id) => {
    const type = w.game.world.entities.get(id, C.Item)?.type;
    return type === undefined ? [] : [items.byIndex(type)?.id ?? ''];
  }).sort();
}
