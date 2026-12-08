/**
 * T-961's picture goldens' fortress: the default embark with a finished carpenter's workshop and a
 * stockpile beside the wagon, logs and stone blocks in it, built through the world as the e2e
 * suite builds (`completeNow`).
 */

import type { Game } from '@app/game';
import type { Command } from '@core/commands';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';

interface BuildingsSystemLike { lastPlacedBuilding: number; lastCreatedZone: number; completeNow(id: number, material: number, linked?: number): void }
interface ItemsSystemLike { stockpiles: { ensure(id: number): void } }

/** The first clear spot in view for a building of a type, scanning from the view's top left. */
function site(game: Game, type: string): { x: number; y: number; z: number } {
  const readers = game.host.readers;
  const map = readers.map;
  const b = readers.of<BuildingsReader>('14');
  const u = game.ui;
  for (let y = u.camY + 4; y < u.camY + 40; y += 1) {
    for (let x = u.camX + 4; x < u.camX + 50; x += 1) {
      const at = map.index(x, y, u.z);
      if (b.ghost(type, at, 0).reason === null && b.ghost(type, map.index(x, y + 4, u.z), 0).reason === null) return { x, y, z: u.z };
    }
  }
  throw new Error(`no clear site for ${type}`);
}

/** A carpenter's workshop (granite) and a 3 × 2 stockpile under it holding oak logs and granite blocks. */
export function workshopAndStockpile(game: Game): { workshop: EntityId; stockpile: EntityId } {
  const world = game.host.world;
  const registry = game.registry;
  const system = world.scheduler.byId('14') as unknown as BuildingsSystemLike;
  const apply = (cmd: Command): void => {
    const r = world.applyCommand(cmd);
    if (!r.ok) throw new Error(`${cmd.type}: ${r.reason ?? ''}`);
  };
  const map = game.host.readers.map;
  const { x, y: top, z } = site(game, 'carpenter');
  const origin = map.index(x, top, z);
  apply({ type: 'PlaceBuilding', buildingType: 'carpenter', origin, orientation: 0, materialChoice: 0 });
  const workshop = system.lastPlacedBuilding;
  system.completeNow(workshop, registry.table('materials').index('granite'), 0);
  const y = top + 4;
  const tiles = [0, 1, 2].flatMap((dx) => [0, 1].map((dy) => map.index(x + dx, y + dy, z)));
  apply({ type: 'CreateZone', zoneType: 'stockpile', tiles });
  const stockpile = system.lastCreatedZone;
  (world.scheduler.byId('13') as unknown as ItemsSystemLike).stockpiles.ensure(stockpile);
  apply({ type: 'SetStockpileFilter', zoneId: stockpile, filter: 'wood' });
  const spawn = world.services.spawn;
  spawn.item(registry.table('items').index('log'), registry.table('materials').index('oak'), tiles[0] as TileIndex, 4, 1);
  spawn.item(registry.table('items').index('stone_block'), registry.table('materials').index('granite'), tiles[1] as TileIndex, 2, 1);
  return { workshop, stockpile };
}
