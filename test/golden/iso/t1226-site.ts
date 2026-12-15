/**
 * T-1226's goldens' fortress: the default embark studying (12 § Studies, as the scenario option
 * `studies` begins it), with a finished mason's workshop and kitchen of granite in view and six raw
 * stones beside them, built through the world as the e2e suite builds (`completeNow`).
 */

import type { Game } from '@app/game';
import type { Command } from '@core/commands';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';

interface BuildingsSystemLike { lastPlacedBuilding: number; completeNow(id: number, material: number, linked?: number): void }
interface WorkshopsSystemLike { beginStudies(): void }

/** Studies begun; a mason's workshop and a kitchen built; stone to try trials with. */
export function studiesFortress(game: Game): { mason: EntityId; kitchen: EntityId } {
  const world = game.host.world;
  const registry = game.registry;
  (world.scheduler.byId('12') as unknown as WorkshopsSystemLike).beginStudies();
  const system = world.scheduler.byId('14') as unknown as BuildingsSystemLike;
  const map = game.host.readers.map;
  const b = game.host.readers.of<BuildingsReader>('14');
  const u = game.ui;
  const granite = registry.table('materials').index('granite');
  const place = (type: string, dx: number): EntityId => {
    for (let y = u.camY + 6; y < u.camY + 40; y += 1) {
      for (let x = u.camX + 6 + dx; x < u.camX + 60; x += 1) {
        const at = map.index(x, y, u.z);
        if (b.ghost(type, at, 0).reason !== null) continue;
        const cmd: Command = { type: 'PlaceBuilding', buildingType: type, origin: at, orientation: 0, materialChoice: 0 };
        if (!world.applyCommand(cmd).ok) continue;
        system.completeNow(system.lastPlacedBuilding, granite, 0);
        return system.lastPlacedBuilding;
      }
    }
    throw new Error(`no clear site for ${type}`);
  };
  const mason = place('mason', 0);
  const kitchen = place('kitchen', 6);
  const at = map.index(u.camX + 20, u.camY + 20, u.z) as TileIndex;
  world.services.spawn.item(registry.table('items').index('raw_stone'), granite, at, 6, 1);
  game.host.step(2);
  return { mason, kitchen };
}
