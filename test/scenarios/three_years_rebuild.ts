/**
 * T-1574: the player puts back what raiders wrecked outside (18 § Siege breakers, Wrecking), or a great beast
 * broke. A hall whose still was burned brewed no more and died of thirst, all 80 of it, with 900 plants in store:
 * the script held the lost still's id and took it for standing. So each day it looks its workshops and the depot
 * over, remembers each one's orders and worker while it stands, and in peace builds a lost one again and gives it
 * what the old one had.
 */
import { C, type WorkOrder } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings';
import { command } from './script-commands';
import { KIT_FIRST, placeEconomyBuilding } from './three_years_economy';
import type { FortressState } from './three_years_fortress';
import { note } from './three_years_measurements';
import type { TestWorld } from './test-world';

/** A workshop as it last stood, by its key of `placedIds`; `lost` once it is gone and until its orders are given again. */
export interface StandingShop { type: string; dx: number; dy: number; orders: WorkOrder[]; worker: number; lost?: true }

function giveOrders(w: TestWorld, id: number, shop: StandingShop): void {
  const recipes = w.game.registry.table<{ id: string }>('recipes');
  for (const o of shop.orders) {
    const recipeId = recipes.byIndex(o.recipe)?.id;
    // A slab's order names a dwarf, who may have been buried since.
    if (recipeId === undefined || o.memorialDwarfId !== undefined) continue;
    command(w, { type: 'AddWorkOrder', workshopId: id, order: { recipeId, mode: o.mode, ...(o.mode === 'once' ? { remaining: o.remaining } : { threshold: o.threshold }),
      priority: o.priority, ...(o.materialFilter === null ? {} : { materialFilter: o.materialFilter }), ...(o.targetType === undefined ? {} : { targetType: o.targetType }) } });
  }
  if (shop.worker !== 0 && w.game.world.entities.alive(shop.worker)) command(w, { type: 'SetWorkshopWorker', workshopId: id, dwarfId: shop.worker }, ['not_found', 'no_labor']);
}

export function rebuildLost(w: TestWorld, state: FortressState): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const entities = w.game.world.entities;
  const shops = (state.economy.shops ??= {});
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  for (const [key, id] of Object.entries(state.placedIds)) {
    const b = id === 0 ? undefined : buildings.get(id);
    const known = shops[key];
    if (b !== undefined) {
      const shop = entities.get(id, C.Workshop);
      if (b.state !== 'built' || (shop === undefined && b.typeId !== 'trade_depot')) continue;
      if (known?.lost === true) {
        giveOrders(w, id, known);
        note('three_years_rebuilt', { day, key });
        delete shops[key];
        continue;
      }
      const at = b.footprint[Math.floor(b.footprint.length / 2)]!;
      shops[key] = { type: b.typeId, dx: w.map.xOf(at) - state.cx, dy: w.map.yOf(at) - state.cy,
        orders: (shop?.orders ?? []).map((o) => ({ ...o })), worker: shop?.assignedWorker ?? 0 };
      continue;
    }
    const move = state.economy.moving?.[key];
    if (known === undefined || move?.twin === 0) continue;
    if (move !== undefined) {
      // Its twin below is being built: that one takes the orders the lost one had.
      if (move.old === undefined) continue;
      move.orders = known.orders;
      move.worker = known.worker;
      delete move.old;
      note('three_years_lost', { day, key, below: true });
      delete shops[key];
      continue;
    }
    if (known.lost !== true) note('three_years_lost', { day, key });
    known.lost = true;
    // Nobody is sent out to build under a party.
    if (w.game.world.fortress.alert === 'hearth') continue;
    delete state.placedIds[key];
    placeEconomyBuilding(w, state, known.type, known.dx, known.dy, KIT_FIRST, key);
  }
  // One that found no site, or lost its site, is tried again.
  for (const [key, shop] of Object.entries(shops)) {
    if (shop.lost === true && state.placedIds[key] === undefined && w.game.world.fortress.alert !== 'hearth') placeEconomyBuilding(w, state, shop.type, shop.dx, shop.dy, KIT_FIRST, key);
  }
}
