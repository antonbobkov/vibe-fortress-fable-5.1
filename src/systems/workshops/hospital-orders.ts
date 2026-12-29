/**
 * 12 § Work orders, For the hospital: while the fortress has fewer bandages, splints or crutches than its hospitals want,
 * and no order makes them, a standing order for them stands at a workshop that can start it now. Looked at each day.
 */
import { C, type WorkOrder } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { hospitalWantsOf } from '@systems/health/supplies';
import { applyOrderCommand } from './orders';
import type { RecipeRow, WorkshopOperator } from './operate';
import { bestPlace } from './tomb-orders';

/** What a workshop makes of a hospital's supplies: the setting's name, and the item. */
const MADE: readonly (readonly [string, string])[] = [['bandages', 'bandage'], ['splints', 'splint'], ['crutches', 'crutch']];

/** The recipes the fortress knows that make an item without fuel, in table order. */
function recipesOf(op: WorkshopOperator, item: string): RecipeRow[] {
  const out = [...op.byWorkshop.values()].flat().filter((recipe) => !recipe.fuel && op.studies.knowsRecipe(recipe.id) && recipe.outputs.some((o) => o.item === item));
  return [...new Set(out)].sort((a, b) => op.recipeIndex(a.id) - op.recipeIndex(b.id));
}

export function keepHospitalOrders(op: WorkshopOperator): void {
  const { readers, registry, world } = op.ctx;
  if (!readers.has('14') || !readers.has('13')) return;
  const buildings = readers.of<BuildingsReader>('14');
  const items = registry.table('items');
  const zones = buildings.zonesOfType('hospital');
  if (zones.length === 0) return;
  for (const [supply, item] of MADE) {
    if (!items.has(item)) continue;
    const makes = (order: WorkOrder): boolean => op.recipe(order.recipe)?.outputs.some((o) => o.item === item) === true;
    const ours: { id: EntityId; index: number }[] = [];
    let another = op.globalOrders.some(makes);
    for (const id of world.entities.with(C.Workshop)) {
      (op.workshop(id)?.orders ?? []).forEach((order, index) => {
        if (!makes(order)) return;
        // One the player has made a keep-in-stock order of is his.
        if (order.forZoneId !== undefined && order.mode === 'once') ours.push({ id, index });
        else another = true;
      });
    }
    const wants = zones.map((id) => hospitalWantsOf(buildings, id)[supply] ?? 0);
    const lack = wants.reduce((n, want) => n + want, 0) - op.items.countAvailable({ type: items.index(item) });
    const crafts = (recipe: RecipeRow): number => Math.ceil(lack / Math.max(1, recipe.outputs.find((o) => o.item === item)?.count ?? 1));
    let stands = false;
    for (const { id, index } of ours.reverse()) {
      const ws = op.workshop(id);
      const order = ws?.orders[index];
      const recipe = order === undefined ? undefined : op.recipe(order.recipe);
      if (ws === undefined || order === undefined || recipe === undefined) continue;
      const begun = world.services.jobs.exists(`craft:${id}:${index}`);
      if (another || lack <= 0 || stands || (!begun && op.problem(order, id) !== null)) {
        applyOrderCommand(op, { type: 'RemoveWorkOrder', workshopId: id, index });
        continue;
      }
      stands = true;
      if (order.remaining !== crafts(recipe)) {
        const orders = ws.orders.slice();
        orders[index] = { ...order, remaining: crafts(recipe) };
        op.save(id, { ...ws, orders });
      }
    }
    if (another || lack <= 0 || stands) continue;
    const zoneId = zones[wants.findIndex((want) => want > 0)] as EntityId;
    const at = buildings.zone(zoneId)?.tiles[0] as TileIndex | undefined;
    const place = at === undefined ? null : bestPlace(op, recipesOf(op, item), zoneId, at, 1);
    const ws = place === null || !place.runnable ? undefined : op.workshop(place.id);
    const recipe = place === null ? undefined : op.recipe(place.order.recipe);
    // An order nobody can start is no help, and would say every day that its workshop is idle.
    if (place === null || ws === undefined || recipe === undefined) continue;
    op.save(place.id, { ...ws, orders: [...ws.orders, { ...place.order, remaining: crafts(recipe) }] });
  }
}
