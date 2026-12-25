/** A guard of a trading people at home, on the small map: in the kit of their caravans' guards, and a foe (`02-systems/27-sorties.md` § The fight, *The steading*). */

import { C, ItemFlag } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { World } from '@core/world';
import { assignHostileSkills } from '@systems/threats/gear';
import { emptyEquipment, guardGear } from '@systems/trade/caravan';

/** Standing enough for iron, not for the steel the best friends' guards wear. */
const PLAIN_KIT = 0;
/** What the arrows of their quivers are of at home: the wooden ones go out with the caravans. */
const HOME_ARROWS = 'iron';

export function spawnGuard(world: World, registry: Registry, partyId: EntityId, species: string, role: string, tile: TileIndex, skill: number, people: 'hillfolk' | 'wildwood'): EntityId {
  const { entities, services } = world;
  const id = services.spawn.creature(registry.table('creatures').index(species), tile, 'hostile:hillfolk');
  entities.add(id, C.Hostile, { partyId, role, behaviorState: 'garrison', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  assignHostileSkills(entities, registry, id, skill, false);
  const kit = emptyEquipment();
  for (const piece of guardGear(people, PLAIN_KIT)) {
    const item = services.spawn.item(registry.table('items').index(piece.item), registry.table('materials').index(piece.item === 'arrow' ? HOME_ARROWS : piece.material), tile, piece.count ?? 1, 1, ItemFlag.Forbidden);
    services.items?.attachToCarrier(item, id);
    services.items?.setOwner(item, id);
    if (piece.slot === 'weapon' || piece.slot === 'shield') kit[piece.slot] = item;
    else if (piece.slot === 'head' || piece.slot === 'body') kit.armor[piece.slot] = item;
  }
  entities.add(id, C.Equipment, kit);
  entities.get(partyId, C.Party)?.members.push(id);
  world.emit({ type: 'HostileSpawned', id, partyId });
  return id;
}
