import { MATERIAL_CLASSES } from '@content/schema';
import { C, type WorkOrder } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { PRIORITY_MAX, PRIORITY_MIN } from '@core/constants';
import type { EntityId } from '@core/types';
import type { JobBoard } from '@systems/jobs';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { WorkshopOperator } from './operate';

/** `12` § Work orders; `command-catalog.md` workshop commands. */
export function applyOrderCommand(op: WorkshopOperator, cmd: Command): CommandResult {
  const id = cmd['workshopId'] as EntityId;
  const global = id === 0;
  const ws = global ? undefined : op.workshop(id);
  if (!global && ws === undefined) return reject('not_found');
  const orders = global ? op.globalOrders.slice() : (ws as NonNullable<typeof ws>).orders.slice();
  const index = cmd['index'] as number;
  const board = op.ctx.world.services.jobs as JobBoard;
  const current = global ? undefined : board.jobs.get((ws as NonNullable<typeof ws>).currentJobId);
  const runningOrder = current === undefined || current.data['globalOrder'] === true ? undefined : orders[current.data['orderIndex'] as number];
  const cancelCurrent = (): void => {
    if (global) {
      const job = board.byKey(`craft:global:${orders[index]?.serial}`);
      if (job !== undefined) board.cancel(job.id, 'order_changed');
    } else if (current !== undefined && current.data['globalOrder'] !== true && current.data['orderIndex'] === index) {
      board.cancel((ws as NonNullable<typeof ws>).currentJobId, 'order_changed');
      op.save(id, { ...(ws as NonNullable<typeof ws>), currentJobId: 0 });
    }
  };
  if (cmd.type === 'AddWorkOrder') {
    const raw = cmd['order'] as Record<string, unknown> | undefined;
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return reject('precondition_failed');
    if (raw['studyId'] !== undefined) {
      const order = studyOrder(op, raw, global ? null : op.typeOf(id));
      if (order === null) return reject('precondition_failed');
      if (global) { op.ensureGlobalSerials(); order.serial = op.nextOrderSerial++; }
      orders.push(order);
      return commit();
    }
    const recipeId = raw['recipeId'] ?? raw['recipe'];
    const recipe = op.recipe(recipeId as string | number);
    // 12 § Studies: a recipe the fortress has not worked out is not ordered; a trial is ordered by its study.
    if (recipe === undefined || recipe.study !== undefined || !op.studies.knowsRecipe(recipe.id) ||
      (!global && recipe.workshop !== op.typeOf(id))) return reject('precondition_failed');
    const order = parseOrder(op, raw, recipe.id);
    if (order === 'bad_setting') return reject('bad_setting');
    if (order === null) return reject('precondition_failed');
    if (global) { op.ensureGlobalSerials(); order.serial = op.nextOrderSerial++; }
    orders.push(order);
  } else if (cmd.type === 'EditWorkOrder') {
    if (!Number.isInteger(index) || index < 0 || index >= orders.length) return reject('invalid_index');
    const patch = cmd['patch'] as Record<string, unknown> | undefined;
    if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return reject('precondition_failed');
    const before = orders[index] as WorkOrder;
    const recipe = op.recipe((patch['recipeId'] ?? patch['recipe'] ?? before.recipe) as string | number);
    // 12 § Studies: a study's order changes only its priority; no order becomes one of a recipe not worked out.
    if (recipe === undefined || (!global && recipe.workshop !== op.typeOf(id))) return reject('precondition_failed');
    if ((recipe.study !== undefined) !== (before.recipe < 0) || (recipe.study === undefined && !op.studies.knowsRecipe(recipe.id))) return reject('precondition_failed');
    const order = recipe.study !== undefined ? studyPriority(before, patch) : parseOrder(op, { ...before, ...patch, forWish: undefined }, recipe.id, before.memorialDwarfId);
    if (order === 'bad_setting') return reject('bad_setting');
    if (order === null) return reject('precondition_failed');
    if (global) { op.ensureGlobalSerials(); order.serial = before.serial as number; }
    // A tomb's standing coffin order stays the tomb's when the player edits it.
    if (before.forZoneId !== undefined) order.forZoneId = before.forZoneId;
    if (before.forWish !== undefined && order.recipe === before.recipe && order.mode === 'once') order.forWish = { ...before.forWish };
    // Another count or priority does not begin its wait again (12 § Work orders, Turns).
    if (before.waitingSince !== undefined) order.waitingSince = before.waitingSince;
    if (before.hadTurn === true) order.hadTurn = true;
    cancelCurrent();
    orders[index] = order;
  } else if (cmd.type === 'RemoveWorkOrder') {
    if (!Number.isInteger(index) || index < 0 || index >= orders.length) return reject('invalid_index');
    if (global) op.ensureGlobalSerials();
    cancelCurrent();
    orders.splice(index, 1);
  } else if (cmd.type === 'ReorderWorkOrder') {
    const from = (cmd['from'] ?? index) as number;
    const to = cmd['to'] as number;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= orders.length || to < 0 || to >= orders.length) return reject('invalid_index');
    if (global) op.ensureGlobalSerials();
    const order = orders.splice(from, 1)[0] as WorkOrder;
    orders.splice(to, 0, order);
  } else return reject('not_found');
  return commit();

  function commit(): CommandResult {
    if (global) {
      op.globalOrders.splice(0, op.globalOrders.length, ...orders);
      op.reindexGlobalJobs();
    } else {
      if (current !== undefined && board.jobs.has(current.id) && runningOrder !== undefined)
        current.data['orderIndex'] = orders.indexOf(runningOrder);
      op.save(id, { ...(op.workshop(id) as NonNullable<typeof ws>), orders });
    }
    return OK;
  }
}

/**
 * `12` § Studies, Ordering: an order naming a study (`studyId`, its id or row number), `once` with
 * `remaining` 1 until the study is done, its trial recipe's negative number as its `recipe`. Null
 * (refused) when the fortress knows everything, the study is unknown or done, its `after` study is not
 * done, another order names it, or the workshop (`type`; null for a global order) is not of its kind.
 */
function studyOrder(op: WorkshopOperator, raw: Record<string, unknown>, type: string | null): WorkOrder | null {
  const studies = op.studies;
  if (!studies.on) return null;
  const ref = raw['studyId'];
  const row = typeof ref === 'string' ? studies.row(ref) : typeof ref === 'number' ? studies.ofNumber(-ref) : undefined;
  if (row === undefined || studies.isDone(row.id)) return null;
  if (row.after !== undefined && !studies.isDone(row.after)) return null;
  if (type !== null && type !== row.at) return null;
  const recipe = -studies.number(row.id);
  const entities = op.ctx.world.entities;
  const named = (orders: readonly WorkOrder[]): boolean => orders.some((order) => order.recipe === recipe);
  if (named(op.globalOrders) || entities.with(C.Workshop).some((id) => named(op.workshop(id)?.orders ?? []))) return null;
  const priority = raw['priority'] ?? 5;
  if (!Number.isInteger(priority) || (priority as number) < PRIORITY_MIN || (priority as number) > PRIORITY_MAX) return null;
  return { recipe, remaining: 1, mode: 'once', threshold: 0, priority: priority as WorkOrder['priority'], materialFilter: null };
}

/** A study order edited: only its priority changes; null (refused) for a bad priority. */
function studyPriority(before: WorkOrder, patch: Record<string, unknown>): WorkOrder | null {
  const priority = patch['priority'] ?? before.priority;
  if (!Number.isInteger(priority) || (priority as number) < PRIORITY_MIN || (priority as number) > PRIORITY_MAX) return null;
  return { ...before, priority: priority as WorkOrder['priority'] };
}

/** `kept`: the dead dwarf an edited order names already, whom it may go on naming. */
function parseOrder(op: WorkshopOperator, raw: Record<string, unknown>, recipeId: string, kept?: EntityId): WorkOrder | null | 'bad_setting' {
  const mode = raw['mode'] ?? 'once';
  const remaining = raw['remaining'] ?? raw['count'] ?? 1;
  const threshold = raw['threshold'] ?? 0;
  const priority = raw['priority'] ?? 5;
  if (mode !== 'once' && mode !== 'maintain') return null;
  if (!Number.isInteger(remaining) || (remaining as number) < 1 || (remaining as number) > 999) return null;
  if (!Number.isInteger(threshold) || (mode === 'maintain' && ((threshold as number) < 1 || (threshold as number) > 999))) return null;
  if (!Number.isInteger(priority) || (priority as number) < PRIORITY_MIN || (priority as number) > PRIORITY_MAX) return null;
  let filter = raw['materialFilter'] ?? null;
  const materials = op.ctx.registry.table('materials');
  if (typeof filter === 'number') {
    if (!Number.isInteger(filter) || materials.byIndex(filter) === undefined) return 'bad_setting';
  } else if (typeof filter === 'string') {
    if (materials.has(filter)) filter = materials.index(filter);
    else if (!MATERIAL_CLASSES.includes(filter as (typeof MATERIAL_CLASSES)[number])) return 'bad_setting';
  } else if (filter !== null) return 'bad_setting';
  // 14 § Burial, A name on a slab: one slab for one dead dwarf.
  const named = raw['memorialDwarfId'] ?? undefined;
  if (named !== undefined && (recipeId !== 'make_memorial_slab' || typeof named !== 'number' || mode !== 'once' || remaining !== 1 ||
    (named !== kept && !op.ctx.readers.of<BuildingsReader>('14').memorialFree(named)))) return null;
  // 12 § Work orders: a transform recipe makes nothing to count, so its order is `once` only; its
  // target type is one of input 0's alternatives.
  const recipe = op.recipe(recipeId);
  const transform = recipe?.transform === true;
  if (transform && mode !== 'once') return null;
  const target = targetTypeOf(op, raw['targetType'], transform ? recipe?.inputs[0]?.match ?? '' : null);
  if (target === 'bad_setting') return 'bad_setting';
  const wish = raw['forWish'] as WorkOrder['forWish'];
  if (wish !== undefined && !wishOrderOk(op, wish, recipeId, mode)) return null;
  return { recipe: op.recipeIndex(recipeId), remaining: remaining as number, mode, threshold: threshold as number,
    priority: priority as WorkOrder['priority'], materialFilter: filter as WorkOrder['materialFilter'],
    ...(wish === undefined ? {} : { forWish: { by: wish.by, quality: wish.quality } }),
    ...(named === undefined ? {} : { memorialDwarfId: named as EntityId }),
    ...(target === undefined ? {} : { targetType: target }),
    ...(raw['takesKept'] === true ? { takesKept: true as const } : {}) };
}

/**
 * An order's target type, normalised to its item index: absent or null is none; an item id or index
 * must be one of the transform recipe's input 0 alternatives (`match`), and any other recipe takes none.
 */
function targetTypeOf(op: WorkshopOperator, raw: unknown, match: string | null): number | undefined | 'bad_setting' {
  if (raw === undefined || raw === null) return undefined;
  if (match === null) return 'bad_setting';
  const items = op.ctx.registry.table('items');
  const index = typeof raw === 'string' && items.has(raw) ? items.index(raw)
    : typeof raw === 'number' && Number.isInteger(raw) && items.byIndex(raw) !== undefined ? raw : 0;
  if (index <= 0 || !match.split('|').includes(items.idOf(index))) return 'bad_setting';
  return index;
}

/** `12` § Work orders, For the Thane's wish: a `once` order of a recipe whose work has a quality, for a living dwarf of the fortress. */
function wishOrderOk(op: WorkshopOperator, wish: unknown, recipeId: string, mode: unknown): boolean {
  if (wish === null || typeof wish !== 'object' || mode !== 'once' || op.recipe(recipeId)?.quality !== true) return false;
  const { by, quality } = wish as { by?: unknown; quality?: unknown };
  if (typeof by !== 'number' || !Number.isInteger(quality) || (quality as number) < 1 || (quality as number) > 5) return false;
  const entities = op.ctx.world.entities;
  return entities.alive(by) && entities.get(by, C.Creature)?.faction === 'fortress';
}

/** `12` § Work orders, For the Thane's wish: the orders for it go, the one being worked at too; those of one dwarf (`by`) or all. */
export function dropWishOrders(op: WorkshopOperator, by?: EntityId): void {
  dropOrders(op, (order) => order.forWish !== undefined && (by === undefined || order.forWish.by === by));
}

/** 14 § Burial, A name on a slab: the dwarf is at rest, so the orders for a slab in its name go, the one being worked at too. */
export function dropMemorialOrders(op: WorkshopOperator, dwarfId: EntityId): void {
  dropOrders(op, (order) => order.memorialDwarfId === dwarfId);
}

/** Every order that answers goes, global and at the workshops. */
function dropOrders(op: WorkshopOperator, gone: (order: WorkOrder) => boolean): void {
  const at = (orders: readonly WorkOrder[]): number => orders.findIndex(gone);
  for (const id of [0, ...op.ctx.world.entities.with(C.Workshop)]) {
    for (let index = at(id === 0 ? op.globalOrders : op.workshop(id)?.orders ?? []); index >= 0; index = at(id === 0 ? op.globalOrders : op.workshop(id)?.orders ?? [])) {
      if (!applyOrderCommand(op, { type: 'RemoveWorkOrder', workshopId: id, index }).ok) break;
    }
  }
}

export function applyWorkerCommand(op: WorkshopOperator, cmd: Command): CommandResult {
  const id = cmd['workshopId'] as EntityId;
  const ws = op.workshop(id);
  if (ws === undefined) return reject('not_found');
  if (cmd.type === 'SuspendWorkshop') {
    if (typeof cmd['on'] !== 'boolean') return reject('precondition_failed');
    if (cmd['on'] && ws.currentJobId !== 0) (op.ctx.world.services.jobs as JobBoard).cancel(ws.currentJobId, 'workshop_suspended');
    op.save(id, { ...ws, suspended: cmd['on'], currentJobId: cmd['on'] ? 0 : ws.currentJobId });
    return OK;
  }
  if (cmd.type === 'SetWorkshopWorker') {
    const dwarf = cmd['dwarfId'] as EntityId;
    if (typeof dwarf !== 'number') return reject('precondition_failed');
    if (dwarf !== 0) {
      const entities = op.ctx.world.entities;
      if (!entities.alive(dwarf) || entities.get(dwarf, C.Creature)?.faction !== 'fortress') return reject('not_found');
      const board = op.ctx.world.services.jobs as JobBoard;
      const skills = op.ctx.registry.table<{ id: string; labor: string | null }>('skills');
      const labors = op.byWorkshop.get(op.typeOf(id))?.map((recipe) => skills.byId(recipe.skill)?.labor).filter((labor): labor is string => typeof labor === 'string') ?? [];
      if (!labors.some((labor) => board.laborEnabled(dwarf, board.laborOf(labor)))) return reject('no_labor');
    }
    // A work of inspiration is its maker's, whoever works the bench (10 § Inspiration).
    const board = op.ctx.world.services.jobs as JobBoard;
    const theirs = (board.jobs.get(ws.currentJobId)?.producer ?? 'workshops') !== 'workshops';
    if (ws.currentJobId !== 0 && !theirs) board.cancel(ws.currentJobId, 'worker_changed');
    op.save(id, { ...ws, assignedWorker: dwarf, currentJobId: theirs ? ws.currentJobId : 0 });
    return OK;
  }
  return reject('not_found');
}
