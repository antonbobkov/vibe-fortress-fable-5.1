import type { ItemsReader } from '@systems/items';
import { C, type WorkOrder } from '@core/components';
import type { EntityId } from '@core/types';
import { outputFilter, type WorkshopOperator, type RecipeRow } from './operate';
import { civilianProfession, militaryTitle } from './professions';
import { mealName } from './meals';
import { Studies } from './studies';

/** `workshops.study(studyId)` (12 § Interfaces). */
export interface StudyView {
  readonly points: number;
  readonly size: number;
  readonly done: boolean;
  /** The workshop whose order names the study, 0 for a global order, null for none. */
  readonly orderedAt: EntityId | 0 | null;
}

export interface WorkshopsReader {
  ordersOf(id: EntityId): readonly WorkOrder[];
  allOrders(): readonly { workshopId: EntityId; order: WorkOrder }[];
  globalOrders(): readonly WorkOrder[];
  /** The units of any of these item types that the orders still to run take (12 § Work orders): all of a `once` order, one batch of a standing one below its count. */
  ordersNeed(types: readonly number[]): number;
  recipe(id: string | number): RecipeRow | undefined;
  recipesFor(workshopType: string): readonly RecipeRow[];
  /**
   * Whether an order of the recipe would run at the workshop, and else why (12 § Operation 2–3); with
   * `order`, that order's material filter and target type, by which its inputs and a skip out of reach go.
   */
  isRunnable(recipeId: string, workshopId: EntityId, order?: WorkOrder): { runnable: boolean; reason: string | null };
  professionOf(id: EntityId): string;
  militaryTitle(id: EntityId): string;
  /**
   * The stock a `maintain` order compares with its threshold, as the operator counts it (12 § Work
   * orders): its recipe's first output type, of the material the recipe sets, else of the order's material filter.
   */
  orderStock(order: WorkOrder): number;
  /**
   * The order that has held this one back at a workshop, and the tick since which it has waited (12 § Work
   * orders, Turns): `index` is its place in the workshop's list, or, with `global`, among the global orders.
   * Null when nothing before it could run.
   */
  waitsBehind(workshopId: EntityId, index: number, global?: boolean): { readonly order: WorkOrder; readonly global: boolean; readonly since: number } | null;
  /**
   * The units of one material another order waits for, of a same-material input this `maintain`
   * order's output fills, taking no fewer units than its threshold, while its stock holds fewer of
   * every material (12 § Work orders): such an order runs past its threshold. 0 when no order so
   * waits, and for a `once` order.
   */
  oneMaterialWait(order: WorkOrder): number;
  /** The materials the hall's orders wait for, too few of them in stock, with the ores a metal among them could be had from (03 § Discovery, Ore signs). */
  waitedMaterials(): ReadonlySet<number>;
  /** The materials the site lacks, which an input that names none leaves while it can (12 § Scarce materials). */
  scarceMaterials(): ReadonlySet<number>;
  /**
   * The edible units the fortress keeps from its `maintain` orders that turn food into what is not
   * food (12 § Food kept for eating): a season's eating, or 0 while it has fewer drinks than dwarves or less drink than food by the days each lasts.
   */
  keptFood(): number;
  /** The inputs of a recipe that take food, by index, when it turns food into what is not food (12 § Food kept for eating). */
  foodInputs(recipeId: string): readonly number[];
  isMagmaPowered(id: EntityId): boolean;
  mealName(itemId: EntityId): string | null;
  /** 12 § Studies: the fortress has a study state (it does not know everything). */
  studying(): boolean;
  /** A workshop type the fortress may place (its magma variant goes by its base); always, when it knows everything. */
  knowsWorkshop(workshopType: string): boolean;
  /** A recipe the fortress may order; always, when it knows everything. */
  knowsRecipe(recipeId: string): boolean;
  /** A study's points, size, whether it is done, and where it is ordered; undefined for no such study. */
  study(studyId: string): StudyView | undefined;
  /** The ids of the studies done at a workshop type (its magma variant goes by its base) that are not done yet, in table order. */
  studiesAt(workshopType: string): readonly string[];
  /** The trials this dwarf would need at its present levels to finish the study (0 when it is done). */
  trialsLeft(studyId: string, dwarfId: EntityId): number;
  /** The workshop types a skill at a level brings (12 § Studies, Brought), from the content alone. */
  bringsOf(skillId: string, level: number): readonly string[];
}

export function makeReader(op: WorkshopOperator): WorkshopsReader {
  const entities = op.ctx.world.entities;
  const registry = op.ctx.registry;
  const readers = op.ctx.readers;
  return {
    ordersOf: (id) => op.workshop(id)?.orders.map((o) => ({ ...o })) ?? [],
    allOrders: () => [
      ...entities.with(C.Workshop).flatMap((id) => (op.workshop(id)?.orders ?? []).map((order) => ({ workshopId: id, order: { ...order } }))),
      ...op.globalOrders.map((order) => ({ workshopId: 0, order: { ...order } })),
    ],
    globalOrders: () => op.globalOrders.map((o) => ({ ...o })),
    ordersNeed: (types) => {
      const ids = new Set(types.map((t) => registry.table<{ id: string }>('items').byIndex(t)?.id ?? ''));
      const need = (order: WorkOrder): number => {
        const recipe = op.recipe(order.recipe);
        const per = (recipe?.inputs ?? []).filter((i) => i.match.split('|').some((part) => ids.has(part))).reduce((n, i) => n + i.count, 0);
        if (per === 0) return 0;
        if (order.mode === 'once') return per * order.remaining;
        const made = registry.table<{ id: string }>('items').ids().indexOf(recipe?.outputs[0]?.item ?? '');
        return made >= 0 && readers.has('13') && readers.of<ItemsReader>('13').count(made) >= order.threshold ? 0 : per;
      };
      return [...entities.with(C.Workshop).flatMap((id) => op.workshop(id)?.orders ?? []), ...op.globalOrders].reduce((n, order) => n + need(order), 0);
    },
    recipe: (id) => op.recipe(id),
    recipesFor: (type) => op.recipesForType(type),
    isRunnable: (recipeId, workshopId, of) => {
      const recipe = op.recipe(recipeId);
      if (recipe === undefined) return { runnable: false, reason: 'not_found' };
      // A `maintain` order is asked as one under its level, so the food it keeps (12 § Food kept for eating) is told.
      const keep = of?.mode === 'maintain';
      const order: WorkOrder = { recipe: op.recipeIndex(recipeId), remaining: 1, mode: keep ? 'maintain' : 'once', threshold: keep ? Number.MAX_SAFE_INTEGER : 0, priority: of?.priority ?? 5,
        materialFilter: of?.materialFilter ?? null, ...(of?.targetType === undefined ? {} : { targetType: of.targetType }) };
      const reason = op.problem(order, workshopId);
      return { runnable: reason === null, reason };
    },
    professionOf: (id) => {
      if (entities.get(id, C.Soldier)?.onDuty) return militaryTitle(entities, registry, id);
      return civilianProfession(entities, registry, id);
    },
    militaryTitle: (id) => militaryTitle(entities, registry, id),
    orderStock: (order) => {
      const recipe = op.recipe(order.recipe);
      return recipe === undefined ? 0 : op.items.countAvailable(outputFilter(registry, recipe, order));
    },
    waitsBehind: (id, index, global = false) => op.waitsBehind(id, index, global),
    oneMaterialWait: (order) => {
      const recipe = op.recipe(order.recipe);
      return recipe === undefined || order.mode !== 'maintain' ? 0 : op.oneMaterialWait(recipe, order.threshold, outputFilter(registry, recipe, order));
    },
    waitedMaterials: () => op.waitedMaterials(),
    scarceMaterials: () => op.scarceMaterials(),
    keptFood: () => op.keptFood(),
    foodInputs: (id) => {
      const recipe = op.recipe(id);
      return recipe === undefined ? [] : op.foodInputs(recipe);
    },
    isMagmaPowered: (id) => op.isMagmaPowered(id),
    mealName: (id) => mealName(entities, registry, id),
    studying: () => op.studies.on,
    knowsWorkshop: (type) => op.studies.knowsWorkshop(type),
    knowsRecipe: (id) => op.studies.knowsRecipe(id),
    study: (id) => {
      const row = op.studies.row(id);
      if (row === undefined) return undefined;
      const recipe = -op.studies.number(id);
      const local = entities.with(C.Workshop).find((ws) => op.workshop(ws)?.orders.some((order) => order.recipe === recipe) === true);
      const orderedAt = local !== undefined ? local : op.globalOrders.some((order) => order.recipe === recipe) ? 0 : null;
      return { points: op.studies.pointsOf(id), size: row.size, done: op.studies.isDone(id), orderedAt };
    },
    studiesAt: (type) => {
      const base = registry.table<{ id: string; magmaVariantOf?: string }>('buildings').byId(type)?.magmaVariantOf ?? type;
      return op.studies.rows.filter((row) => row.at === base && !op.studies.isDone(row.id)).map((row) => row.id);
    },
    trialsLeft: (id, dwarf) => {
      const row = op.studies.row(id);
      if (row === undefined || op.studies.isDone(id)) return 0;
      const per = Studies.pointsFor(op.studies.bestSkill(row, entities, dwarf).level);
      return Math.ceil(Math.max(0, row.size - op.studies.pointsOf(id)) / per);
    },
    bringsOf: (skill, level) => op.studies.bringsOf(skill, level),
  };
}
