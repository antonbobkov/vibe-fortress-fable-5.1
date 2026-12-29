/**
 * 12 § Work orders, Coffins for a tomb: while a tomb is short of coffins that stock cannot give (14's
 * `tombShortfalls`), one standing coffin order for it stands at the nearest workshop that makes
 * coffins without fuel, marked for the tomb (`forZoneId`). Looked at each day.
 */
import { C, type WorkOrder } from '@core/components';
import { PRIORITY_DEFAULT } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { applyOrderCommand } from './orders';
import type { RecipeRow, WorkshopOperator } from './operate';

/** The recipes the fortress knows that make the item a coffin building is placed from, burning no fuel, in table order. */
function coffinRecipes(op: WorkshopOperator, buildings: BuildingsReader): RecipeRow[] {
  const match = buildings.types().find((row) => row.tags.includes('coffin'))?.inputs[0]?.match;
  if (match === undefined) return [];
  const items = op.ctx.registry.table('items');
  const types = new Set(buildings.inputTypes(match));
  const out: RecipeRow[] = [];
  for (const type of [...op.byWorkshop.keys()].sort()) {
    for (const recipe of op.byWorkshop.get(type) ?? []) {
      // 12 § Studies: only a recipe the fortress knows (the coffins of wood, stone and bone always are).
      if (!recipe.fuel && op.studies.knowsRecipe(recipe.id) && recipe.outputs.some((o) => items.has(o.item) && types.has(items.index(o.item)))) out.push(recipe);
    }
  }
  return out.sort((a, b) => op.recipeIndex(a.id) - op.recipeIndex(b.id));
}

/** The inputs of a recipe the stock cannot fill for one craft. */
function inputsLacking(op: WorkshopOperator, recipe: RecipeRow, order: WorkOrder): number {
  let lack = 0;
  for (const input of recipe.inputs) {
    const filter = op.inputFilter(recipe, input, order);
    if (filter === null || op.items.countAvailable(filter) < input.count) lack += 1;
  }
  return lack;
}

/** A place for a standing order: a workshop, the order as it would stand there, and whether it could start now. */
interface Place { readonly id: EntityId; readonly order: WorkOrder; readonly runnable: boolean; readonly lack: number; readonly distance: number }

/**
 * The nearest workshop whose order of one of `recipes` could start now; else the order whose inputs the stock comes nearest to
 * giving (the fewest times short), the nearest first.
 */
export function bestPlace(op: WorkshopOperator, recipes: readonly RecipeRow[], zoneId: EntityId, at: TileIndex, need: number): Place | null {
  const map = op.ctx.world.map;
  const entities = op.ctx.world.entities;
  let best: Place | null = null;
  for (const id of entities.with(C.Workshop)) {
    const ws = op.workshop(id);
    const b = entities.get(id, C.Building);
    if (ws === undefined || b === undefined || b.state !== 'built' || ws.suspended) continue;
    const type = op.typeOf(id);
    const distance = Math.abs(map.xOf(b.origin) - map.xOf(at)) + Math.abs(map.yOf(b.origin) - map.yOf(at)) + Math.abs(map.zOf(b.origin) - map.zOf(at));
    for (const recipe of recipes) {
      if (recipe.workshop !== type) continue;
      const order: WorkOrder = { recipe: op.recipeIndex(recipe.id) as WorkOrder['recipe'], remaining: need, mode: 'once', threshold: 0,
        priority: PRIORITY_DEFAULT as WorkOrder['priority'], materialFilter: null, forZoneId: zoneId };
      const runnable = op.problem(order, id) === null;
      const lack = runnable ? 0 : inputsLacking(op, recipe, order);
      if (best === null || (runnable && !best.runnable) || (runnable === best.runnable && (lack < best.lack ||
        (lack === best.lack && (distance < best.distance || (distance === best.distance && id < best.id)))))) {
        best = { id, order, runnable, lack, distance };
      }
      if (runnable) break;
    }
  }
  return best;
}

/**
 * A tomb's order that cannot start where it stands (the logs it was given for are gone, its workshop is suspended), as
 * it was made and with no craft begun: it moves when another place could start it now. One the player has edited is his.
 */
function moves(op: WorkshopOperator, id: EntityId, index: number, order: WorkOrder, place: () => Place | null): boolean {
  if (order.mode !== 'once' || order.priority !== PRIORITY_DEFAULT || order.materialFilter !== null || order.targetType !== undefined) return false;
  if (op.ctx.world.services.jobs.exists(`craft:${id}:${index}`) || op.problem(order, id) === null) return false;
  return place()?.runnable === true;
}

export function keepTombOrders(op: WorkshopOperator): void {
  const readers = op.ctx.readers;
  if (!readers.has('14') || !readers.has('13')) return;
  const buildings = readers.of<BuildingsReader>('14');
  const short = new Map(buildings.tombShortfalls().map((s) => [s.zoneId, s.short] as const));
  const workshops = op.ctx.world.entities.with(C.Workshop);
  const kept = new Set<EntityId>();
  const recipes = coffinRecipes(op, buildings);
  const placeFor = (zoneId: EntityId, need: number): Place | null => {
    const at = buildings.zone(zoneId)?.tiles[0];
    return at === undefined ? null : bestPlace(op, recipes, zoneId, at, need);
  };
  // The orders standing for a tomb: kept at its shortfall, or taken back when it is short of none or another place can start one.
  for (const id of workshops) {
    for (let i = (op.workshop(id)?.orders.length ?? 0) - 1; i >= 0; i -= 1) {
      const ws = op.workshop(id);
      const order = ws?.orders[i];
      if (ws === undefined || order?.forZoneId === undefined) continue;
      const zoneId = order.forZoneId;
      // A hospital's order is kept by `hospital-orders.ts`; one of a zone that is gone goes here.
      if (buildings.zone(zoneId)?.type === 'hospital') continue;
      const need = short.get(zoneId) ?? 0;
      if (need <= 0 || kept.has(zoneId) || moves(op, id, i, order, () => placeFor(zoneId, need))) {
        applyOrderCommand(op, { type: 'RemoveWorkOrder', workshopId: id, index: i });
        continue;
      }
      kept.add(zoneId);
      if (order.mode === 'once' && order.remaining !== need) {
        const orders = ws.orders.slice();
        orders[i] = { ...order, remaining: need };
        op.save(id, { ...ws, orders });
      }
    }
  }
  for (const [zoneId, need] of short) {
    if (kept.has(zoneId)) continue;
    const best = placeFor(zoneId, need);
    const ws = best === null ? undefined : op.workshop(best.id);
    if (best === null || ws === undefined) continue;
    op.save(best.id, { ...ws, orders: [...ws.orders, best.order] });
  }
}
