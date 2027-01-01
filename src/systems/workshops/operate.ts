/** `12` §§ Operation, Work orders; `economy.md` § Workshop operation. */
import { C, ItemFlag, type Building, type OutOfReach, type WorkOrder, type Workshop } from '@core/components';
import { FluidType } from '@core/map3d';
import type { Registry, RegistryTable } from '@core/registry';
import type { GameEvent } from '@core/events';
import type { InitContext, JobProducer, TickContext } from '@core/system';
import type { EntityStore } from '@core/entities';
import type { EntityId, TileIndex } from '@core/types';
import type { Job, JobBoard, JobSink, ItemFilter } from '@systems/jobs';
import type { JobsReader } from '@systems/jobs';
import { BY_NAME_MATERIALS, type ItemsReader, leftByName } from '@systems/items';
import { HALF_FUELS_PER_JOB, MAGMA_POWER_LEVEL, METAL_MADE_AS } from './constants';
import { MELT_RETURN_PERCENT, ORDER_AHEAD_TICKS, OUT_OF_REACH_RETRY_TICKS } from './constants';
import { MAGMA_C } from '@systems/fluids/constants';
import { rollQuality } from './quality';
import { lacksMaterial, siteSignature } from '@systems/embark/signatures';
import type { LocalMapSpec } from '@systems/embark/spec';
import type { TerrainReader } from '@systems/terrain';
import { grantXp } from '@systems/dwarves/skills';
import { jobXp } from '@systems/dwarves/rules/skills';
import { ALCHEMY_MISHAP_PERMILLE, RUNE_SPOIL_PERMILLE } from '@systems/magic/constants';
import { keptDressings, type HospitalZones } from '@systems/health/supplies';
import { distillable } from './spirits';
import { Studies } from './studies';
import { FOOD_KEPT_DAYS_PER_UNIT, FOOD_KEPT_DRINK_DAYS_PER_UNIT, HALL_SHORT_DAYS, STUDY_KEPT_BATCHES, STUDY_TRIAL_XP } from './constants';
import { DAYS_PER_SEASON } from '@core/constants';

export interface RecipeRow {
  readonly id: string;
  readonly name: string;
  readonly workshop: string;
  readonly skill: string;
  readonly inputs: readonly {
    readonly match: string;
    readonly count: number;
    readonly material?: string;
    readonly materials?: readonly string[];
    readonly materialProperty?: 'magma_safe' | 'brewable' | 'ale_or_wine';
    readonly sameMaterial?: boolean;
    /** "(empty)": a container that holds nothing (a powder keg's barrel). */
    readonly empty?: boolean;
    readonly flagged?: 'melt';
    readonly distinct?: boolean;
  }[];
  readonly outputs: readonly {
    readonly item: string;
    readonly count: number;
    readonly permille?: number;
    readonly material:
      | { readonly from: 'input'; readonly index: number; readonly stage?: 'next' }
      | { readonly fixed: string }
      | { readonly alloy: string }
      | { readonly plantDrink: true };
    /** The output's set stone: the material of a delivered input (`25` § Channels). */
    readonly stone?: { readonly from: 'input'; readonly index: number };
  }[];
  readonly baseTicks: number;
  readonly fuel: boolean;
  readonly quality: boolean;
  readonly container?: string;
  readonly xp: number;
  /** Input 0 is kept and gains the enchantment; no outputs (`12` § Work orders, `25` § Setting stones). */
  readonly transform?: boolean;
  /** A transform recipe's `enchants` row. */
  readonly enchant?: string;
  /** A batch a low-skill worker can spoil (`25` § Draughts). */
  readonly spoilable?: boolean;
  /** Under this skill the work spoils `RUNE_SPOIL_PERMILLE` of the time, and nothing is made (`25` § The burst rune). */
  readonly spoilsUnder?: number;
  /** A study's trial recipe (`12` § Studies): the study's id. Never among its workshop's recipes. */
  readonly study?: string;
}

interface BuildingRow { readonly id: string; readonly category: string; readonly tags: readonly string[]; readonly magmaVariantOf?: string; readonly workTile?: number; readonly outputTile?: number }
interface MaterialRow { readonly id: string; readonly class: string; readonly tags?: readonly string[]; readonly meltsAtC: number; readonly nextStage?: string }
interface ItemRow { readonly id: string; readonly category?: string; readonly tags?: readonly string[]; readonly drinkable?: boolean; readonly edible?: boolean; readonly containerClass?: string }
interface PlantRow { readonly id: string; readonly brew?: string; readonly yieldMaterial?: string }

/** The items category of the blocks a workshop cuts, which a block that thaws (ice) is no stand-in for. */
const BLOCK_CATEGORY = 'stone/block';
/** `11` § Standing orders: "`autoMeltMarked` (12)". */
const AUTO_MELT = 'autoMeltMarked';

const brewsByRegistry = new WeakMap<Registry, Map<string, string>>();

/**
 * `plants.md` § Brewing summary: the drink each brewable plant material makes at the still, by the
 * material the plant yields (a crop's own, a wild shrub's fruit: `bramble_berry`, `cactus_pulp`).
 */
export function brewByMaterial(registry: Registry): ReadonlyMap<string, string> {
  const kept = brewsByRegistry.get(registry);
  if (kept !== undefined) return kept;
  const out = new Map<string, string>();
  const plants = registry.table<PlantRow>('plants');
  for (const id of plants.ids()) {
    const row = plants.byId(id);
    const material = row?.yieldMaterial ?? id;
    if (row?.brew !== undefined && !out.has(material)) out.set(material, row.brew);
  }
  brewsByRegistry.set(registry, out);
  return out;
}

/** § Studies, Trials: the materials of which `filter` finds `count` units, the least worth first, equals in table order. */
export function cheapestMaterials(registry: Registry, items: Pick<ItemsReader, 'availableByMaterial'>, filter: ItemFilter, count: number): number[] {
  const worth = (m: number): number => (registry.table('materials').byIndex(m) as { value?: number } | undefined)?.value ?? 0;
  return Array.from(items.availableByMaterial(filter)).filter(([m, units]) => m > 0 && units >= count).map(([m]) => m).sort((a, b) => worth(a) - worth(b) || a - b);
}

export function recipeInputFilter(registry: Registry, input: RecipeRow['inputs'][number], order: WorkOrder): ItemFilter {
  const items = registry.table<ItemRow>('items');
  const materials = registry.table<MaterialRow>('materials');
  const materialClass = materials.where(`class:${input.match}`, (row) => row.class === input.match).length > 0;
  const alternatives = input.match.split('|');
  const filter: ItemFilter = input.match === 'any'
    ? {}
    : alternatives.length > 1 && alternatives.every((id) => items.has(id))
      ? { types: alternatives.map((id) => items.index(id)) }
      : items.has(input.match) ? { type: items.index(input.match) }
      : materialClass ? { materialClass: input.match } : { tag: input.match };

  if (input.flagged === 'melt') {
    delete filter.tag;
    filter.materialClass = 'metal';
    filter.requiredFlags = ItemFlag.Melt;
  }

  // § Recipe columns: "(empty)" takes a container of the input's own class that holds nothing.
  if (input.empty === true && filter.type !== undefined) {
    const cls = (items.byIndex(filter.type) as { containerClass?: string } | undefined)?.containerClass;
    if (cls !== undefined) filter.emptyContainer = cls;
  }
  if (input.materials !== undefined) {
    filter.materialIds = input.materials.filter((id) => materials.has(id)).map((id) => materials.index(id));
  }
  if (input.materialProperty === 'magma_safe') {
    const safe = materials.where('magma-safe-metal', (row) => row.class === 'metal' && row.meltsAtC > MAGMA_C)
      .map((row) => materials.index(row.id));
    filter.materialIds = filter.materialIds !== undefined ? filter.materialIds.filter((id) => safe.includes(id)) : safe;
  }
  if (input.materialProperty === 'brewable') {
    const brewable = [...brewByMaterial(registry).keys()].filter((id) => materials.has(id))
      .map((id) => materials.index(id));
    filter.materialIds = filter.materialIds !== undefined ? filter.materialIds.filter((id) => brewable.includes(id)) : brewable;
  }

  // 12 § Spirits: `distill` takes a drink of the `drink/ale` or `drink/wine` group (the material's `ale` or `wine` tag).
  if (input.materialProperty === 'ale_or_wine') {
    const drinks = materials.where('distillable', distillable).map((row) => materials.index(row.id));
    filter.materialIds = filter.materialIds !== undefined ? filter.materialIds.filter((id) => drinks.includes(id)) : drinks;
  }

  if (input.material === 'flux') {
    filter.materialIds = materials.where('tag:flux', (row) => row.tags?.includes('flux') === true)
      .map((row) => materials.index(row.id));
  }

  const material = input.material !== undefined && input.material !== 'any' && input.material !== 'flux' && input.material !== 'fuel'
    ? input.material : order.materialFilter;

  if (typeof material === 'number') {
    if (filter.materialIds !== undefined) filter.materialIds = filter.materialIds.filter((id) => id === material);
    else filter.materialId = material;
  } else if (typeof material === 'string' && materials.has(material)) {
    const mid = materials.index(material);
    if (filter.materialIds !== undefined) filter.materialIds = filter.materialIds.filter((id) => id === mid);
    else filter.materialId = mid;
  } else if (typeof material === 'string') {
    if (filter.materialIds !== undefined) filter.materialIds = filter.materialIds.filter((id) => materials.byIndex(id)?.class === material);
    else filter.materialClass = material;
  }
  return filter;
}

/**
 * `12` § Operation: an item with a name of its own is no recipe's input, except a metal thing marked for melting (the
 * player's order on that very item) and the item a transform recipe keeps. The filter says so only while a named item
 * answers it, so it is the plain filter (and its kept counts) in every other case.
 */
export function leaveNamed(items: Pick<ItemsReader, 'takesNamed'>, recipe: RecipeRow, input: RecipeRow['inputs'][number], filter: ItemFilter): ItemFilter {
  if (input.flagged === 'melt' || (recipe.transform === true && recipe.inputs.indexOf(input) === 0)) return filter;
  return items.takesNamed(filter) ? { ...filter, unnamed: true } : filter;
}

/** Whether an input filter may take an item of the type, by its type, alternatives and tag (its material aside). */
function takesType(items: RegistryTable<ItemRow>, filter: ItemFilter, type: number): boolean {
  if (filter.type !== undefined && filter.type !== type) return false;
  if (filter.types !== undefined && !filter.types.includes(type)) return false;
  if (filter.emptyContainer !== undefined || filter.requiredFlags !== undefined) return false;
  if (filter.tag !== undefined && items.byIndex(type)?.tags?.includes(filter.tag) !== true) return false;
  return true;
}

type JobInput = Job['inputs'][number];

/** A recipe's input that names its material, or several of which any serves (steel's flux). */
interface NamedInput { readonly types: readonly number[]; readonly materials: readonly number[]; readonly count: number }

const NO_MATERIALS: ReadonlySet<number> = new Set();

const icesByRegistry = new WeakMap<Registry, readonly number[]>();
/** The materials that melt at 0 °C or below. An order's filter is asked for at every look at a workshop, so the table is read through once. */
function icesOf(registry: Registry): readonly number[] {
  let ices = icesByRegistry.get(registry);
  if (ices === undefined) {
    const materials = registry.table<MaterialRow>('materials');
    icesByRegistry.set(registry, ices = materials.ids().filter((id) => (materials.byId(id)?.meltsAtC ?? 1) <= 0).map((id) => materials.index(id)));
  }
  return ices;
}

export function outputFilter(registry: Registry, recipe: RecipeRow, order: WorkOrder): ItemFilter {
  const first = recipe.outputs[0];
  if (first === undefined) return {};
  const items = registry.table<ItemRow>('items');
  const filter: ItemFilter = items.has(first.item) ? { type: items.index(first.item) } : { tag: first.item };
  // 12 § Work orders: a container (a barrel, a bag, a bin, a pot) is counted only while it holds nothing.
  const containerClass = items.byId(first.item)?.containerClass;
  if (containerClass !== undefined) filter.emptyContainer = containerClass;
  const materials = registry.table<MaterialRow>('materials');
  // 12 § Work orders: an output whose material the recipe sets (deepfire, glass blocks, iron bars,
  // obsidian daggers) is counted by that material alone, whatever the order's filter.
  const made = recipeMadeMaterial(recipe, first.material);
  if (made !== undefined && materials.has(made)) {
    filter.materialId = materials.index(made);
    return filter;
  }
  const selected = typeof order.materialFilter === 'number'
    ? materials.byIndex(order.materialFilter)?.id : order.materialFilter;
  const material = typeof selected === 'string' && 'plantDrink' in first.material
    ? brewByMaterial(registry).get(selected) ?? order.materialFilter
    : order.materialFilter;
  if (typeof material === 'number') filter.materialId = material;
  else if (typeof material === 'string' && materials.has(material)) filter.materialId = materials.index(material);
  else if (typeof material === 'string') filter.materialClass = material;
  // 12 § Work orders: ice cut from a frozen mere is a block to build with, but no block a workshop makes, and fills no order for one.
  else if (items.byId(first.item)?.category === BLOCK_CATEGORY) filter.excludeMaterialIds = icesOf(registry);
  return filter;
}

/**
 * The material id an output always has, whatever is delivered: its `fixed` material, its alloy, or
 * the one material its source input names (`knap_dagger_obsidian`'s obsidian). Undefined when the
 * material comes from the input delivered (a bone from any fossil, a block of any stone).
 */
function recipeMadeMaterial(recipe: RecipeRow, rule: RecipeRow['outputs'][number]['material']): string | undefined {
  if ('fixed' in rule) return rule.fixed;
  if ('alloy' in rule) return rule.alloy;
  if ('from' in rule && rule.stage === undefined) return recipe.inputs[rule.index]?.material;
  return undefined;
}

/** `economy.md` § resolveMaterial; material indices of delivered inputs, in recipe order. */
export function resolveMaterial(registry: Registry, rule: RecipeRow['outputs'][number]['material'], inputMaterials: readonly number[]): number {
  const mats = registry.table<MaterialRow>('materials');
  if ('fixed' in rule) return mats.index(rule.fixed);
  if ('alloy' in rule) return mats.index(rule.alloy);
  const material = inputMaterials['from' in rule ? rule.index : 0] ?? 0;
  if ('plantDrink' in rule) {
    const plant = mats.byIndex(material)?.id ?? '';
    const brew = brewByMaterial(registry).get(plant);
    return brew === undefined ? material : mats.index(brew);
  }
  return material;
}

/** `materials.md` § Cloth and fiber: outputs with `stage: 'next'` advance to the material's `nextStage`. */
export function resolveOutputMaterial(registry: Registry, output: RecipeRow['outputs'][number], inputMaterials: readonly number[]): number {
  const source = resolveMaterial(registry, output.material, inputMaterials);
  if ('from' in output.material && output.material.stage === 'next') {
    const materials = registry.table<MaterialRow>('materials');
    const row = materials.byIndex(source);
    if (row?.nextStage !== undefined && materials.has(row.nextStage)) {
      return materials.index(row.nextStage);
    }
  }
  // `materials.md` § Cloth and fiber, Stages: what has a next stage of its own, of the class of the recipe's fixed output, becomes that (a hide that tans into its own leather).
  if ('fixed' in output.material) {
    const materials = registry.table<MaterialRow>('materials');
    const used = materials.byIndex(inputMaterials[0] ?? 0);
    if (used?.nextStage !== undefined && used.class === materials.byIndex(source)?.class && materials.has(used.nextStage)) return materials.index(used.nextStage);
  }
  return source;
}

/**
 * `25` § Deepsilver: a building tagged `rune_work` that consumes a metal with a positive
 * `runePressure` wakes the Hollow. Each consumed input of such a metal emits
 * `DeepsilverWorked { amount: units × runePressure, tile }`, the tile the building's origin. Any other
 * building, a forge among them, raises nothing. Reads the material before the input is consumed.
 */
class RunePressure {
  private readonly perInput = new Map<number, number>();
  private readonly runeWork: boolean;

  constructor(private readonly op: WorkshopOperator, private readonly building: Building) {
    this.runeWork = op.row(building).tags.includes('rune_work');
  }

  add(input: number, itemId: EntityId, units: number): void {
    if (!this.runeWork) return;
    const material = this.op.items.get(itemId)?.material;
    if (material === undefined) return;
    const registry = this.op.ctx.registry;
    const id = registry.table<{ id: string }>('materials').byIndex(material)?.id;
    const per = id === undefined ? 0 : registry.table<{ id: string; runePressure?: number }>('metals').byId(id)?.runePressure ?? 0;
    if (per > 0) this.perInput.set(input, (this.perInput.get(input) ?? 0) + units * per);
  }

  emit(ctx: TickContext): void {
    for (const input of Array.from(this.perInput.keys()).sort((a, b) => a - b)) {
      ctx.emit({ type: 'DeepsilverWorked', amount: this.perInput.get(input) as number, tile: this.building.origin });
    }
  }
}

/** `12` § Operation 2: the waiting reason of an order whose inputs lie out of reach, before the item ids. */
export const OUT_OF_REACH = 'out of reach';

/** `12` § Cloth kept for dressings: the waiting reason of an order that would take the fortress's last dressings. */
export const CLOTH_KEPT = 'cloth_kept';
/** `12` § Food kept for eating: the waiting reason of a `maintain` order that would take the food the fortress keeps for eating. */
export const FOOD_KEPT = 'food_kept';
/**
 * `12` § Materials kept for orders: the waiting reason of an order whose input's units are all kept
 * for another order, before the input's match, the kept material's id and the keeping recipe's id.
 */
export const MATERIAL_KEPT = 'material_kept';
/** `12` § Studies, A thing first: the waiting reason of a study whose rune vials an order for a thing takes first, before that order's recipe. */
export const THING_FIRST = 'thing_first';
/** What both wait for: items of this tag. */
const VIAL_TAG = 'rune_fuel';
/** The keeper `MATERIAL_KEPT` names for a held idea of an inspired dwarf (10 § Inspiration), before its id. */
export const KEPT_FOR_IDEA = 'inspiration:';
/** The keeper `MATERIAL_KEPT` names for a material taken only by an order that names it (§ Scarce materials, Only by name). */
export const KEPT_FOR_NAME = 'by_name';
/** The order a recipe input's own filter is read with: no material filter, no target. */
const NO_ORDER: WorkOrder = { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null };
/** The category of cloth, and of the bandages that are dressings beside it (17 § Bandages first). */
const CLOTH_CATEGORY = 'textile/cloth';
const BANDAGE_CATEGORY = 'medical/bandage';

/**
 * `12` § Operation 2: whether a remembered order out of reach is of this order's kind: the same
 * recipe, material filter and target type, so steel axes skipped leave iron axes to be tried.
 */
function sameKind(entry: OutOfReach, recipeId: string, order: WorkOrder): boolean {
  return entry.recipe === recipeId && (entry.material ?? null) === (order.materialFilter ?? null) && entry.target === order.targetType;
}

/** An order as a workshop looks at it: its own (`index` in its list), or a global one (`index` among those). */
interface Turn { readonly order: WorkOrder; readonly index: number; readonly global: boolean }

/** `12` § Fuel: the tag of a half fuel, two of which a fuel job burns in place of a bar. */
const HALF_FUEL_TAG = 'fuel_half';
/** `12` § Fuel: the tag of a fuel whose burning fills the hall with smoke (05 § Smoke). */
const SMOKY_TAG = 'smoky';

/** The fuel bars a recipe takes into its product (steel's carbon), beside the one its job burns. */
function reactionFuelOf(recipe: RecipeRow): number {
  return recipe.inputs.reduce((count, input) => count + (input.material === 'fuel' ? input.count : 0), 0);
}

export class WorkshopOperator {
  readonly ctx: InitContext;
  readonly recipes = new Map<string, RecipeRow>();
  readonly recipeNumbers = new Map<string, number>();
  readonly numberRecipes = new Map<number, RecipeRow>();
  readonly byWorkshop = new Map<string, RecipeRow[]>();
  readonly globalOrders: WorkOrder[] = [];
  nextOrderSerial = 0;
  readonly professionCache = new Map<EntityId, string>();
  /** What the fortress knows (`12` § Studies). */
  readonly studies: Studies;
  private registered = false;

  constructor(ctx: InitContext) {
    this.ctx = ctx;
    const table = ctx.registry.table<RecipeRow>('recipes');
    for (const id of table.ids()) this.addRecipe(table.byId(id) as RecipeRow, table.index(id));
    // 12 § Studies: each study's trial recipe, numbered the negative of its study's row, so an order
    // runs it as any recipe; it is not among its workshop's recipes.
    this.studies = new Studies(ctx.registry);
    for (const row of this.studies.rows) {
      const trial = this.studies.trialRecipe(row);
      const index = -this.studies.number(row.id);
      this.recipes.set(trial.id, trial);
      this.recipeNumbers.set(trial.id, index);
      this.numberRecipes.set(index, trial);
    }
  }

  private addRecipe(row: RecipeRow, index: number): void {
    if (this.recipes.has(row.id)) throw new Error(`duplicate recipe ${row.id}`);
    this.recipes.set(row.id, row);
    this.recipeNumbers.set(row.id, index);
    this.numberRecipes.set(index, row);
    const list = this.byWorkshop.get(row.workshop) ?? [];
    list.push(row);
    this.byWorkshop.set(row.workshop, list);
  }

  mergeRegistered(): void {
    if (this.registered) return;
    this.registered = true;
    const sets = (this.ctx.register as { recipeSets?: readonly { recipes: readonly unknown[] }[] }).recipeSets ?? [];
    let index = this.ctx.registry.table<RecipeRow>('recipes').size + 1;
    for (const set of sets) for (const raw of set.recipes) this.addRecipe(raw as RecipeRow, index++);
  }

  /** Upgrade legacy identities only on use, preserving the immediate loaded hash. */
  ensureGlobalSerials(): void {
    if (this.globalOrders.every((order) => order.serial !== undefined)) return;
    for (const order of this.globalOrders) if (order.serial !== undefined)
      this.nextOrderSerial = Math.max(this.nextOrderSerial, order.serial + 1);
    for (const order of this.globalOrders) if (order.serial === undefined)
      order.serial = this.nextOrderSerial++;
    const board = this.ctx.world.services.jobs as JobBoard;
    for (const id of board.ids) {
      const job = board.jobs.get(id) as Job;
      if (job.data['globalOrder'] !== true || job.data['orderSerial'] !== undefined) continue;
      const order = this.globalOrders[job.data['orderIndex'] as number];
      if (order !== undefined) job.data['orderSerial'] = order.serial;
    }
  }

  reindexGlobalJobs(): void {
    const board = this.ctx.world.services.jobs as JobBoard;
    for (const id of board.ids) {
      const job = board.jobs.get(id) as Job;
      if (job.data['globalOrder'] !== true) continue;
      const index = this.globalOrders.findIndex((order) => order.serial === job.data['orderSerial']);
      if (index >= 0) job.data['orderIndex'] = index;
    }
  }

  private globalOrderIndex(job: Job): number {
    return job.data['orderSerial'] === undefined ? job.data['orderIndex'] as number
      : this.globalOrders.findIndex((order) => order.serial === job.data['orderSerial']);
  }

  get items(): ItemsReader { return this.ctx.readers.of<ItemsReader>('13'); }

  recipe(id: string | number): RecipeRow | undefined {
    if (typeof id === 'number') return this.numberRecipes.get(id);
    return this.recipes.get(id);
  }

  recipeIndex(id: string): number { return this.recipeNumbers.get(id) ?? 0; }

  recipesForType(type: string): RecipeRow[] {
    const base = this.ctx.registry.table<BuildingRow>('buildings').byId(type)?.magmaVariantOf ?? type;
    return this.byWorkshop.get(base) ?? [];
  }

  row(b: Building): BuildingRow { return this.ctx.registry.table<BuildingRow>('buildings').byIndex(b.type) as BuildingRow; }

  workshop(id: EntityId): Workshop | undefined { return this.ctx.world.entities.get(id, C.Workshop); }

  save(id: EntityId, w: Workshop): void { this.ctx.world.entities.add(id, C.Workshop, w); }

  ensure(id: EntityId): void {
    const b = this.ctx.world.entities.get(id, C.Building);
    if (b === undefined || b.state !== 'built' || this.row(b).category !== 'workshop' || this.workshop(id) !== undefined) return;
    this.save(id, { orders: [], currentJobId: 0, suspended: false, assignedWorker: 0, magmaPowered: false, lastBlockedReason: null });
  }

  isMagmaPowered(id: EntityId): boolean {
    const b = this.ctx.world.entities.get(id, C.Building);
    if (b === undefined || !this.row(b).tags.includes('magma')) return false;
    const map = this.ctx.world.map;
    return b.footprint.some((t) => {
      const below = map.below(t);
      return below >= 0 && map.fluidTypeAt(below) === FluidType.Magma && map.fluidLevelAt(below) >= MAGMA_POWER_LEVEL;
    });
  }

  typeOf(id: EntityId): string {
    const b = this.ctx.world.entities.get(id, C.Building);
    if (b === undefined) return '';
    const row = this.row(b);
    return row.magmaVariantOf ?? row.id;
  }

  /** Null when runnable; otherwise the panel's waiting reason. */
  problem(order: WorkOrder, id: EntityId): string | null {
    const ws = this.workshop(id);
    const recipe = this.recipe(order.recipe);
    if (ws === undefined || recipe === undefined || recipe.workshop !== this.typeOf(id)) return 'not_found';
    if (ws.suspended) return 'workshop_suspended';
    // 12 § Studies: a study done (or its workshop brought) has nothing left to try.
    if (recipe.study !== undefined && this.studies.isDone(recipe.study)) return 'complete';
    if (order.mode === 'once' && order.remaining <= 0) return 'complete';
    if (order.mode === 'maintain') {
      // § Work orders: a keep-level reached still makes more while another order waits on its output for want of one material.
      const stock = outputFilter(this.ctx.registry, recipe, order);
      if (this.items.countAvailable(stock) >= order.threshold && this.oneMaterialWait(recipe, order.threshold, stock) === 0) return 'stocked';
    }
    if (ws.assignedWorker !== 0 && !this.ctx.world.entities.alive(ws.assignedWorker)) return 'no_worker';
    if (order.forWish !== undefined && !this.ctx.readers.of<JobsReader>('11').laborEnabled(order.forWish.by, this.laborFor(recipe))) return 'no_worker';
    if (this.row(this.ctx.world.entities.get(id, C.Building) as Building).magmaVariantOf && !this.isMagmaPowered(id)) return 'no_magma';
    const first = recipe.study === undefined ? null : this.thingFirst(recipe, order, id, ws);
    if (first !== null) return `${THING_FIRST} ${first.id}`;
    for (const input of recipe.inputs) {
      const filter = this.inputFilter(recipe, input, order);
      if (filter === null || this.items.countAvailable(filter) < input.count) {
        // 12 § Cloth kept for dressings: an input that the kept cloth alone would fill says so; and
        // § Materials kept for orders: one that the units kept for another order would fill names them.
        const whole = this.inputFilter(recipe, input, order, false);
        if (whole === null || this.items.countAvailable(whole) < input.count) return `waiting for ${input.match}`;
        // Units of one material, and the only one with enough of them is spent by name alone: asked of all of them.
        const all = input.sameMaterial === true ? this.inputFilter(recipe, input, order, true, false) : null;
        const byName = all?.excludeMaterialIds?.some((m) => BY_NAME_MATERIALS.includes(this.ctx.registry.table<MaterialRow>('materials').byIndex(m)?.id ?? '')) === true;
        const loose = byName ? all : filter;
        const kept = loose?.excludeMaterialIds;
        if (loose !== null && kept !== undefined) {
          const unkept = { ...loose };
          delete unkept.excludeMaterialIds;
          if (this.items.countAvailable(unkept) >= input.count) {
            const material = kept.find((m) => this.items.countAvailable({ ...unkept, materialId: m }) > 0) ?? kept[0] as number;
            const materialId = this.ctx.registry.table<MaterialRow>('materials').byIndex(material)?.id ?? '';
            const keeper = this.keptMaterials(recipe, whole, order).get(material)?.recipe ?? (BY_NAME_MATERIALS.includes(materialId) ? KEPT_FOR_NAME : '');
            // Too little of it to do with it alone: naming it would not help.
            if (keeper === KEPT_FOR_NAME && this.items.countAvailable({ ...unkept, materialId: material }) < input.count) return `waiting for ${input.match}`;
            return `${MATERIAL_KEPT} ${input.match} ${materialId} ${keeper}`;
          }
        }
        return this.foodKept(recipe, input, order) ? FOOD_KEPT : CLOTH_KEPT;
      }
      if (input.distinct === true) {
        const b = this.ctx.world.entities.get(id, C.Building) as Building;
        const tile = this.workTile(b);
        if (this.items.findItems(filter, input.count, tile, 'walker', { reservable: true }).length < input.count) return `waiting for ${input.match}`;
      }
    }
    if (recipe.fuel && !this.isMagmaPowered(id) && this.fuelInput(reactionFuelOf(recipe)) === null) return 'missing_input';
    if (recipe.container && this.items.countAvailable({ emptyContainer: recipe.container }) < 1) return `waiting for ${recipe.container}`;
    // 12 § Operation 2: an order whose inputs lay out of reach at its last look is skipped until then.
    const tick = this.ctx.world.calendar.tick;
    const far = ws.outOfReach?.find((entry) => entry.until > tick && sameKind(entry, recipe.id, order));
    if (far !== undefined) return `${OUT_OF_REACH} ${far.input}`;
    return null;
  }

  /**
   * `12` § Studies, A thing first: of a study whose trial takes rune vials, the recipe of the first `once` order for a
   * thing at this workshop that takes them too, is no less urgent, and runs or wants for nothing but the vials; else null.
   * What lies out of the workshop's reach it wants for: a study would wait for a thing that nobody can make.
   */
  private thingFirst(trial: RecipeRow, order: WorkOrder, id: EntityId, ws: Workshop): RecipeRow | null {
    const items = this.ctx.registry.table<ItemRow>('items');
    const vials = (of: RecipeRow): RecipeRow['inputs'][number] | undefined => of.inputs.find((input) => items.byId(input.match)?.tags?.includes(VIAL_TAG) === true);
    if (vials(trial) === undefined) return null;
    const board = this.ctx.world.services.jobs as JobBoard;
    const from = this.workTile(this.ctx.world.entities.get(id, C.Building) as Building);
    for (const other of [...ws.orders, ...this.globalOrders]) {
      const recipe = this.recipe(other.recipe);
      if (recipe === undefined || recipe.study !== undefined || other.mode !== 'once' || other.priority > order.priority) continue;
      const wanted = recipe.workshop === trial.workshop ? vials(recipe) : undefined;
      if (wanted === undefined) continue;
      if (other.serial !== undefined && board.byKey(`craft:global:${other.serial}`) !== undefined) continue;
      const lack = this.problem(other, id);
      if (lack !== null && lack !== `waiting for ${wanted.match}`) continue;
      const rest = recipe.inputs.every((input) => {
        const filter = input === wanted ? undefined : this.inputFilter(recipe, input, other);
        return filter === undefined || (filter !== null && this.items.countAvailable(filter) >= input.count && this.unitsInReach(filter, input.count, from) >= input.count);
      });
      if (rest) return recipe;
    }
    return null;
  }

  /**
   * `12` § Operation 2: whether the inputs an order counts as available lie within reach of the
   * workshop's work tile (13 `findItems`, the walker's connectivity), as the job's claim will look
   * for them: each recipe input, the fuel it burns with the fuel its product takes, and the empty
   * container. Null when they do; otherwise the item ids of the first input that does not reach,
   * '|'-joined, and the workshop remembers the order as out of reach for `OUT_OF_REACH_RETRY_TICKS`,
   * emitting `WorkOrderSkipped` when it did not remember an order of its kind already.
   * Called only for an order that is otherwise runnable, when the workshop would start it.
   */
  checkReach(ctx: TickContext, id: EntityId, order: WorkOrder): string | null {
    const tick = ctx.tick;
    const b = this.ctx.world.entities.get(id, C.Building);
    const recipe = this.recipe(order.recipe);
    if (b === undefined || recipe === undefined) return null;
    const from = this.workTile(b);
    const needs: { filter: ItemFilter; count: number; name: string }[] = [];
    for (const input of recipe.inputs) {
      const filter = this.inputFilter(recipe, input, order, true, true, from);
      if (filter !== null) needs.push({ filter, count: input.count, name: input.match });
    }
    if (recipe.fuel && !this.isMagmaPowered(id)) {
      const reaction = reactionFuelOf(recipe);
      const fuel = this.fuelInput(reaction);
      if (fuel !== null) needs.push({ filter: fuel.filter, count: fuel.count + (fuel.filter.tag === 'fuel' ? reaction : 0), name: fuel.filter.tag ?? 'fuel' });
    }
    if (recipe.container) needs.push({ filter: { emptyContainer: recipe.container }, count: 1, name: recipe.container });
    for (const need of needs) {
      if (this.unitsInReach(need.filter, need.count, from) >= need.count) continue;
      const input = this.unreached(need.filter, from) ?? need.name;
      const ws = this.workshop(id) as Workshop;
      const known = ws.outOfReach?.some((entry) => sameKind(entry, recipe.id, order)) === true;
      const kept = (ws.outOfReach ?? []).filter((entry) => !sameKind(entry, recipe.id, order));
      const entry: OutOfReach = { recipe: recipe.id,
        ...(order.materialFilter === null || order.materialFilter === undefined ? {} : { material: order.materialFilter }),
        ...(order.targetType === undefined ? {} : { target: order.targetType }),
        input, until: tick + OUT_OF_REACH_RETRY_TICKS };
      this.save(id, { ...ws, outOfReach: [...kept, entry] });
      // The skip is told once, until an order of its kind starts (12 § Registrations).
      if (!known) ctx.emit({ type: 'WorkOrderSkipped', workshopId: id, recipeId: recipe.id, input });
      return input;
    }
    return null;
  }

  /** The units of the `count` items a filter finds within reach of `from`. */
  private unitsInReach(filter: ItemFilter, count: number, from: TileIndex): number {
    return this.items.findItems(filter, count, from, 'walker', { reservable: true }).reduce((sum, item) => sum + (this.items.get(item)?.count ?? 1), 0);
  }

  /**
   * The item types a filter matches that are in stock and of which none lies within reach of `from`,
   * '|'-joined in table order (the fuel's `charcoal_bar`); null when the filter names no type or a
   * tag no type carries.
   */
  private unreached(filter: ItemFilter, from: TileIndex): string | null {
    const table = this.ctx.registry.table<ItemRow>('items');
    const types = filter.type !== undefined ? [filter.type]
      : filter.types !== undefined ? filter.types.slice()
        : filter.tag !== undefined ? table.where(`tag:${filter.tag}`, (row) => row.tags?.includes(filter.tag as string) === true).map((row) => table.index(row.id))
          : [];
    const stocked = types.filter((type) => {
      const one: ItemFilter = { ...filter, type };
      delete one.types;
      if (filter.tag !== undefined) delete one.tag;
      return this.items.countAvailable(one) > 0;
    });
    const far = stocked.filter((type) => {
      const one: ItemFilter = { ...filter, type };
      delete one.types;
      if (filter.tag !== undefined) delete one.tag;
      return this.items.findItems(one, 1, from, 'walker', { reservable: true }).length === 0;
    });
    const named = (far.length > 0 ? far : stocked).sort((a, b) => a - b).map((type) => table.byIndex(type)?.id).filter((x): x is string => x !== undefined);
    return named.length > 0 ? named.join('|') : null;
  }

  /**
   * A door, hatch or bridge changed (12 § Operation 2): every remembered order out of reach is looked
   * at again at the next start, its time over; the entries stay, so a skip that goes on is not told again.
   */
  clearOutOfReach(): void {
    const tick = this.ctx.world.calendar.tick;
    for (const id of this.ctx.world.entities.with(C.Workshop)) {
      const ws = this.workshop(id);
      if (ws?.outOfReach === undefined || ws.outOfReach.every((entry) => entry.until <= tick)) continue;
      this.save(id, { ...ws, outOfReach: ws.outOfReach.map((entry) => entry.until > tick ? { ...entry, until: tick } : entry) });
    }
  }

  /**
   * Drops the remembered orders out of reach whose time is over and of whose kind no order is left
   * (the workshop's own, or a global one); the field goes when none is left.
   */
  private pruneOutOfReach(id: EntityId, tick: number, orders: readonly WorkOrder[]): void {
    const ws = this.workshop(id);
    if (ws?.outOfReach === undefined || ws.outOfReach.every((entry) => entry.until > tick)) return;
    const kept = ws.outOfReach.filter((entry) => entry.until > tick ||
      orders.some((order) => sameKind(entry, this.recipe(order.recipe)?.id ?? '', order)));
    if (kept.length === ws.outOfReach.length) return;
    const { outOfReach: _gone, ...rest } = ws;
    this.save(id, kept.length > 0 ? { ...rest, outOfReach: kept } : rest);
  }

  /** An order of this kind starts: the skip of its kind is over (12 § Operation 2). */
  private withoutOutOfReach(ws: Workshop, recipeId: string, order: WorkOrder): Workshop {
    if (ws.outOfReach === undefined || !ws.outOfReach.some((entry) => sameKind(entry, recipeId, order))) return ws;
    const kept = ws.outOfReach.filter((entry) => !sameKind(entry, recipeId, order));
    const { outOfReach: _gone, ...rest } = ws;
    return kept.length > 0 ? { ...rest, outOfReach: kept } : rest;
  }

  /**
   * `12` § Fuel: what a fuel job burns: one item tagged `fuel` (a coal or charcoal bar) beyond the
   * `reaction` bars the recipe takes into its product, or, when there is none, two items tagged
   * `fuel_half` (a peat brick, a dung cake); null when neither is available.
   */
  /**
   * `12` § Fuel (T-659): adds the fuel a job burns to its inputs. A bar goes into the recipe's own fuel
   * input when the recipe takes fuel into its product (steel's carbon, whose filter is the same), and
   * that input's index is returned (the job's `data.fuelWith`); otherwise the fuel is an input of its
   * own, after the recipe's, and -1 is returned. A half fuel is never steel's carbon, so it is always
   * an input of its own.
   */
  addFuel(recipe: RecipeRow, inputs: { filter: ItemFilter; count: number }[]): number {
    const fuel = this.fuelInput(reactionFuelOf(recipe)) as { filter: ItemFilter; count: number };
    const at = recipe.inputs.findIndex((input) => input.material === 'fuel');
    const carbon = at >= 0 ? inputs[at] : undefined;
    if (carbon !== undefined && JSON.stringify(carbon.filter) === JSON.stringify(fuel.filter)) {
      inputs[at] = { ...carbon, count: carbon.count + fuel.count };
      return at;
    }
    inputs.push(fuel);
    return -1;
  }

  /**
   * The units of a job's input `k` that its completion consumes: the recipe's count, or the job's own
   * for the fuel it burns, and for the recipe's fuel input that took the burned bar in (`fuelWith`)
   * unless the workshop is magma-powered by now.
   */
  private unitsOf(job: Job, recipe: RecipeRow, k: number, fuelIndex: number, powered: boolean): number {
    if (k === fuelIndex) return job.inputs[k]?.count ?? 1;
    if (k === job.data['fuelWith'] && !powered) return job.inputs[k]?.count ?? 0;
    return recipe.inputs[k]?.count ?? 0;
  }

  fuelInput(reaction = 0): { filter: ItemFilter; count: number } | null {
    if (this.items.countAvailable({ tag: 'fuel' }) >= reaction + 1) return { filter: { tag: 'fuel' }, count: 1 };
    if (this.items.countAvailable({ tag: HALF_FUEL_TAG }) >= HALF_FUELS_PER_JOB) return { filter: { tag: HALF_FUEL_TAG }, count: HALF_FUELS_PER_JOB };
    return null;
  }

  /**
   * Alternatives and same-species inputs specified in content data beyond RecipeDef. With `keep`
   * (the default), an input that may be cloth takes none while the cloth is kept for dressings
   * (§ Cloth kept for dressings): its other alternatives only, or null when it has none. `from` is
   * the work tile when the inputs are about to be fetched: what is scarce is then left only while the rest can be walked to.
   */
  inputFilter(recipe: RecipeRow, input: RecipeRow['inputs'][number], order: WorkOrder, keep = true, oneMaterial = true, from?: TileIndex): ItemFilter | null {
    const registry = this.ctx.registry;
    const firstOutput = recipe.outputs[0];
    const targetIndex = firstOutput !== undefined && 'from' in firstOutput.material ? firstOutput.material.index : 0;
    const inputIndex = recipe.inputs.indexOf(input);
    const filterOrder = inputIndex === targetIndex ? order : { ...order, materialFilter: null };
    const filter = leaveNamed(this.items, recipe, input, recipeInputFilter(registry, input, filterOrder));
    if (keep) {
      // § Food kept for eating: a `maintain` order's food input takes none of the food kept for eating.
      if (this.foodKept(recipe, input, order)) return null;
      const cloth = this.clothTypes();
      const takesCloth = filter.type !== undefined ? cloth.includes(filter.type) : filter.types?.some((type) => cloth.includes(type)) === true;
      if (takesCloth && order.takesKept !== true && this.clothKept(recipe, input.count)) {
        const others = filter.type !== undefined ? [] : (filter.types ?? []).filter((type) => !cloth.includes(type));
        if (others.length === 0) return null;
        filter.types = others;
      }
      // § Materials kept for orders: an input that names no material leaves the units another order names.
      const unnamed = filter.materialId === undefined && filter.materialIds === undefined && filter.materialClass === undefined;
      const excluded: number[] = [];
      if (unnamed) {
        for (const [material, kept] of this.keptMaterials(recipe, filter, order)) {
          if (this.items.countAvailable({ ...filter, materialId: material }) - input.count < kept.units) excluded.push(material);
        }
      }
      // § Scarce materials, Only by name: nor does one take what is spent by name alone.
      excluded.push(...leftByName(registry, this.items, filter).filter((m) => !excluded.includes(m)));
      if (excluded.length > 0) filter.excludeMaterialIds = excluded;
      if (unnamed) {
        // A stone is set into the best piece there is, whatever it is made of.
        const scarce = recipe.transform === true && inputIndex === 0 ? [] : this.scarceLeft(filter, input, oneMaterial, from);
        if (scarce.length > 0) filter.excludeMaterialIds = [...excluded, ...scarce];
      }
    }
    // A transform recipe's kept input takes only an item with no enchantment, of the order's target
    // type when it names one of the alternatives.
    if (recipe.transform === true && inputIndex === 0) {
      filter.noEnchant = true;
      const target = order.targetType;
      if (target !== undefined && filter.types !== undefined && filter.types.includes(target)) {
        delete filter.types;
        filter.type = target;
      }
      if (input.count === 1) return this.bestToSet(filter);
    }

    if (input.sameMaterial === true && oneMaterial) return this.oneMaterialOf(filter, input.count);
    return filter;
  }

  private scarceCache: { spec: LocalMapSpec; materials: number; ids: ReadonlySet<number> } | null = null;

  /** `12` § Scarce materials: the materials the site lacks (02 § What a site has and lacks), as 20 prices them. */
  scarceMaterials(): ReadonlySet<number> {
    const spec = this.ctx.readers.has('03') ? this.ctx.readers.of<TerrainReader>('03').spec() : null;
    if (spec === null) return NO_MATERIALS;
    const { rows } = this.ctx.registry.table<MaterialRow>('materials');
    // Every new animal makes the table longer.
    if (this.scarceCache?.spec !== spec || this.scarceCache.materials !== rows.length) {
      const signature = siteSignature(spec, this.ctx.registry);
      const ids = new Set<number>();
      for (let m = 1; m < rows.length; m += 1) if (lacksMaterial(signature, this.ctx.registry, m)) ids.add(m);
      this.scarceCache = { spec, materials: rows.length, ids };
    }
    return this.scarceCache.ids;
  }

  /**
   * `12` § Scarce materials: the scarce materials in stock that an input which names no material leaves, ascending: all
   * of them while the rest of what the filter takes has units enough (of one material for a same-material input, and
   * within reach of `from` when it is given), else none.
   */
  private scarceLeft(filter: ItemFilter, input: RecipeRow['inputs'][number], oneMaterial: boolean, from: TileIndex | undefined): number[] {
    const scarce = this.scarceMaterials();
    if (scarce.size === 0 || input.distinct === true || (filter.type === undefined && filter.types === undefined)) return [];
    const left: number[] = [];
    let rest = 0;
    for (const [material, units] of this.items.availableByMaterial(filter)) {
      if (scarce.has(material)) left.push(material);
      else rest = input.sameMaterial === true && oneMaterial ? Math.max(rest, units) : rest + units;
    }
    if (left.length === 0 || rest < input.count) return [];
    left.sort((a, b) => a - b);
    if (from !== undefined) {
      let units = 0;
      const others: ItemFilter = { ...filter, excludeMaterialIds: [...filter.excludeMaterialIds ?? [], ...left] };
      for (const item of this.items.findItems(others, input.count, from, 'walker', { reservable: true })) units += this.items.get(item)?.count ?? 1;
      if (units < input.count) return [];
    }
    return left;
  }

  /** 18 § Cavern monsters, Keep out: whether a tile lies where nobody goes to now; null while there is no such place. */
  private keptGround(): ((tile: TileIndex) => boolean) | null {
    const { readers } = this.ctx;
    if (!readers.has('18')) return null;
    const threats = readers.of<{ keptOutOf?(): readonly number[]; keptOut(tile: TileIndex): boolean }>('18');
    return (threats.keptOutOf?.().length ?? 0) === 0 ? null : (tile) => threats.keptOut(tile);
  }

  /**
   * § Studies, Trials: whether a trial set aside because its one material lies in a cavern that is kept out of (11's
   * `kept_out`) would find another where the hall may go. Nothing has been brought to it yet.
   */
  private trialElsewhere(id: EntityId, job: Job, order: WorkOrder): boolean {
    const b = this.ctx.world.entities.get(id, C.Building);
    const recipe = this.recipe(String(job.data['recipe']));
    if (b === undefined || recipe?.study === undefined || job.data['keptInput'] !== true || job.progress > 0 || job.inputs.some((input) => input.delivered.length > 0)) return false;
    const from = this.workTile(b);
    const found = recipe.inputs.map((input) => {
      const filter = this.inputFilter(recipe, input, order, true, true, from);
      return filter === null ? undefined : this.trialFilter(recipe, input.count, filter, from).materialId;
    });
    return found.every((m) => m !== undefined) && found.some((m, k) => m !== job.inputs[k]?.filter.materialId);
  }

  /** § Studies, Trials: a trial takes the cheapest material within reach that has units enough, of what lies where the hall may go; any other recipe's filter as it is. */
  private trialFilter(recipe: RecipeRow, count: number, filter: ItemFilter, from: TileIndex): ItemFilter {
    if (recipe.study === undefined || filter.type === undefined || filter.materialId !== undefined) return filter;
    const kept = this.keptGround();
    for (const materialId of cheapestMaterials(this.ctx.registry, this.items, filter, count)) {
      const choice: ItemFilter = { ...filter, materialId };
      let units = 0;
      for (const item of this.items.findItems(choice, count, from, 'walker', { reservable: true, ...(kept === null ? {} : { allowedTile: (tile: TileIndex) => !kept(tile) }) })) units += this.items.get(item)?.count ?? 1;
      if (units >= count) return choice;
    }
    return filter;
  }

  /**
   * 25 § Runeforge, Settings: a stone and its vials go into the best free piece the order allows, the one of the most
   * worth, the first of equals by number, and not into the nearest. The filter as it is when none is free.
   */
  private bestToSet(filter: ItemFilter): ItemFilter {
    const types = filter.type !== undefined ? [filter.type] : filter.types ?? [];
    const pieces = this.items.ofTypes(types).map((id) => ({ id, worth: this.items.value(id) })).sort((a, b) => b.worth - a.worth || a.id - b.id);
    for (const { id } of pieces) {
      const it = this.items.get(id);
      if (it === undefined || (filter.materialId !== undefined && it.material !== filter.materialId) || filter.materialIds?.includes(it.material) === false) continue;
      const choice: ItemFilter = { ...filter, type: it.type, materialId: it.material, minQuality: Math.max(filter.minQuality ?? 0, it.quality) };
      delete choice.types;
      delete choice.materialIds;
      if (this.items.countAvailable(choice) > 0) return choice;
    }
    return filter;
  }

  /** The filter narrowed to the first material (in table order) of which `count` units are available, or null when none has so many. */
  private oneMaterialOf(filter: ItemFilter, count: number): ItemFilter | null {
    // Each material's filter matches a part of what the filter matches: with fewer units in all, none has enough (T-1433).
    if (this.items.countAvailable(filter) < count) return null;
    // T-1595: only the materials in stock are looked at, not the whole table, which every new animal makes longer.
    let materialId = 0;
    for (const [m, units] of this.items.availableByMaterial(filter)) if (m > 0 && units >= count && (materialId === 0 || m < materialId)) materialId = m;
    if (materialId === 0) return null;
    const choice = { ...filter, materialId };
    delete choice.materialIds;
    return choice;
  }

  /** Per item type: whether some recipe's same-material input may take it (built once; the recipe table does not change in play). */
  private oneMaterialTypeCache: { recipes: number; types: Set<number> } | null = null;

  private oneMaterialTypes(): Set<number> {
    if (this.oneMaterialTypeCache?.recipes === this.recipes.size) return this.oneMaterialTypeCache.types;
    const items = this.ctx.registry.table<ItemRow>('items');
    const types = new Set<number>();
    for (const id of Array.from(this.recipes.keys()).sort()) {
      for (const input of (this.recipes.get(id) as RecipeRow).inputs) {
        if (input.sameMaterial !== true) continue;
        const filter = recipeInputFilter(this.ctx.registry, input, NO_ORDER);
        for (const item of items.ids()) if (takesType(items, filter, items.index(item))) types.add(items.index(item));
      }
    }
    this.oneMaterialTypeCache = { recipes: this.recipes.size, types };
    return types;
  }

  /**
   * `12` § Work orders: the units of one material that another order of the fortress waits for, of
   * a same-material input that the stock of a `maintain` order (`stock`, its counted output; its
   * `threshold` no more than those units) fills, while that stock holds fewer of every one material;
   * 0 when no order so waits. An order waits so when it would run by its count (`remaining > 0`, or
   * its own stock under its threshold) and its input has enough units in stock but too few of any
   * one material ("2 thread (same material)" with one nettle, one wool and one flax thread). Orders
   * of a suspended workshop do not wait.
   */
  oneMaterialWait(recipe: RecipeRow, threshold: number, stock: ItemFilter): number {
    const type = stock.type;
    if (type === undefined || !this.oneMaterialTypes().has(type)) return 0;
    const items = this.ctx.registry.table<ItemRow>('items');
    const waiting = (order: WorkOrder): number => {
      const other = this.recipe(order.recipe);
      if (other === undefined || other.id === recipe.id || !other.inputs.some((input) => input.sameMaterial === true)) return 0;
      if (order.mode === 'once' && order.remaining <= 0) return 0;
      if (order.mode === 'maintain' && this.items.countAvailable(outputFilter(this.ctx.registry, other, order)) >= order.threshold) return 0;
      for (const input of other.inputs) {
        if (input.sameMaterial !== true) continue;
        const filter = this.inputFilter(other, input, order, true, false);
        // A keep-level above what the input takes of one material is a stock kept for itself, not a feeder.
        if (input.count < threshold || filter === null || !takesType(items, filter, type)) continue;
        if (this.items.countAvailable(filter) < input.count || this.oneMaterialOf(filter, input.count) !== null) continue;
        // The stock already holds as many of one material: what it makes more of would not be taken.
        if (this.oneMaterialOf(stock, input.count) !== null) continue;
        return input.count;
      }
      return 0;
    };
    for (const id of this.ctx.world.entities.with(C.Workshop)) {
      const ws = this.workshop(id);
      if (ws === undefined || ws.suspended) continue;
      for (const order of ws.orders) {
        const n = waiting(order);
        if (n > 0) return n;
      }
    }
    for (const order of this.globalOrders) {
      const n = waiting(order);
      if (n > 0) return n;
    }
    return 0;
  }

  /**
   * `03` § Discovery, ore signs (T-1811): the materials the orders of the hall wait for, too few of them in stock: those an
   * input names, by its recipe or by the order, and, for a metal's bars, what smelting or alloying them would take and the
   * stock has not, unless one way to make them lacks nothing. Material indices. An order done, at its level or of a
   * suspended workshop waits for nothing.
   */
  waitedMaterials(): ReadonlySet<number> {
    const registry = this.ctx.registry;
    const materials = registry.table<MaterialRow>('materials');
    const out = new Set<number>();
    const lacks = (recipe: RecipeRow, order: WorkOrder): number[] => recipe.inputs.flatMap((input) => {
      const filter = this.inputFilter(recipe, input, order, false, false);
      const named = filter?.materialId ?? 0;
      return filter === null || named === 0 || this.items.countAvailable(filter) >= input.count ? [] : [named];
    });
    const add = (order: WorkOrder): void => {
      const recipe = this.recipe(order.recipe);
      if (recipe === undefined || (order.mode === 'once' && order.remaining <= 0)) return;
      if (order.mode === 'maintain' && this.items.countAvailable(outputFilter(registry, recipe, order)) >= order.threshold) return;
      for (const m of lacks(recipe, order)) out.add(m);
    };
    for (const id of this.ctx.world.entities.with(C.Workshop)) {
      const ws = this.workshop(id);
      if (ws !== undefined && !ws.suspended) for (const order of ws.orders) add(order);
    }
    for (const order of this.globalOrders) add(order);
    // A set grows while it is walked: bronze asks for tin, and tin for cassiterite.
    for (const m of out) {
      const metal = materials.byIndex(m);
      if (metal?.class !== 'metal') continue;
      const ways = Array.from(this.recipes.values()).filter((r) => r.outputs.some((o) => o.item === METAL_MADE_AS && recipeMadeMaterial(r, o.material) === metal.id)).map((r) => lacks(r, NO_ORDER));
      if (ways.every((way) => way.length > 0)) for (const way of ways) for (const next of way) out.add(next);
    }
    return out;
  }

  /** Per recipe id: its inputs that name their material by the recipe (`material: <id>`, or `flux` for any flux stone), with their item types. */
  private namedInputCache = new Map<string, readonly NamedInput[]>();

  private namedInputs(recipe: RecipeRow): readonly NamedInput[] {
    const known = this.namedInputCache.get(recipe.id);
    if (known !== undefined) return known;
    const materials = this.ctx.registry.table<MaterialRow>('materials');
    const out: NamedInput[] = [];
    for (const input of recipe.inputs) {
      if (input.material === undefined || !(materials.has(input.material) || input.material === 'flux')) continue;
      const filter = recipeInputFilter(this.ctx.registry, input, NO_ORDER);
      const types = filter.type !== undefined ? [filter.type] : filter.types ?? [];
      const named = input.material === 'flux' ? filter.materialIds ?? [] : [materials.index(input.material)];
      if (types.length > 0 && named.length > 0) out.push({ types, materials: named, count: input.count });
    }
    this.namedInputCache.set(recipe.id, out);
    return out;
  }

  private namedTypeCache: { recipes: number; types: Set<number> } | null = null;

  /** The item types some recipe's input names a material of: the only inputs that can find units kept. */
  private namedTypes(): Set<number> {
    if (this.namedTypeCache?.recipes === this.recipes.size) return this.namedTypeCache.types;
    const types = new Set<number>();
    for (const id of Array.from(this.recipes.keys()).sort()) for (const named of this.namedInputs(this.recipes.get(id) as RecipeRow)) for (const type of named.types) types.add(type);
    this.namedTypeCache = { recipes: this.recipes.size, types };
    return types;
  }

  /**
   * `12` § Materials kept for orders: per material, the units the standing orders of the fortress keep
   * of it from an input of `filter`'s item types that names no material (each other recipe's input that
   * names the material, times the order's `remaining`, or once for a `maintain` order; orders of a
   * suspended workshop and orders of the same recipe keep none), with the first keeping recipe's id.
   * An order for a study keeps what the recipes it opens name: one batch, `STUDY_KEPT_BATCHES` of a scarce material.
   */
  keptMaterials(recipe: RecipeRow, filter: ItemFilter, self: WorkOrder): Map<number, { units: number; recipe: string }> {
    const out = new Map<number, { units: number; recipe: string }>();
    const types = filter.type !== undefined ? [filter.type] : filter.types ?? [];
    this.keptForIdeas(types, out);
    if (!types.some((type) => this.namedTypes().has(type))) return out;
    const add =(order: WorkOrder): void => {
      if (order.mode === 'once' && order.remaining <= 0) return;
      const other = this.recipe(order.recipe);
      if (other === undefined || other.id === recipe.id || self.recipe === order.recipe) return;
      const keep = (units: ReadonlyMap<number, number>, keeper: string): void => {
        for (const [material, n] of units) {
          const had = out.get(material);
          out.set(material, { units: (had?.units ?? 0) + n, recipe: had?.recipe ?? keeper });
        }
      };
      keep(this.namedUnits(other, types, () => (order.mode === 'once' ? order.remaining : 1)), other.id);
      if (other.study === undefined) return;
      // The recipes of a study take the same things by several ways: the way that takes the most of each.
      const most = new Map<number, number>();
      for (const id of this.studies.row(other.study)?.recipes ?? []) {
        const opened = this.recipe(id);
        if (opened === undefined || opened.id === recipe.id) continue;
        for (const [material, n] of this.namedUnits(opened, types, (m) => (this.scarceMaterials().has(m) ? STUDY_KEPT_BATCHES : 1))) most.set(material, Math.max(most.get(material) ?? 0, n));
      }
      keep(most, other.id);
    };
    for (const id of this.ctx.world.entities.with(C.Workshop)) {
      const ws = this.workshop(id);
      if (ws === undefined || ws.suspended) continue;
      for (const order of ws.orders) add(order);
    }
    for (const order of this.globalOrders) add(order);
    return out;
  }

  /**
   * What a recipe's inputs of these item types that name their material take of each in `batches` batches. Of an input
   * that several materials serve (flux), each keeps what the others in stock do not cover, so the last of the kind stays.
   */
  private namedUnits(recipe: RecipeRow, types: readonly number[], batches: (material: number) => number): Map<number, number> {
    const out = new Map<number, number>();
    for (const named of this.namedInputs(recipe)) {
      if (!named.types.some((type) => types.includes(type))) continue;
      const stock = named.materials.length < 2 ? null : this.items.availableByMaterial({ types: named.types, materialIds: named.materials });
      const all = stock === null ? 0 : Array.from(stock.values()).reduce((n, units) => n + units, 0);
      for (const material of named.materials) {
        const units = named.count * batches(material) - (stock === null ? 0 : all - (stock.get(material) ?? 0));
        if (units > 0 && (stock === null || stock.has(material))) out.set(material, (out.get(material) ?? 0) + units);
      }
    }
    return out;
  }

  /** The ideas the hall holds (10 § Inspiration), and the `inspired_work` job made for a bench. */
  private ideas(): { keptByInspirations?(): readonly { id: number; filter: ItemFilter; count: number }[]; inspiredJob?(benchId: EntityId): number } | null {
    return this.ctx.readers.has('10') ? this.ctx.readers.of('10') : null;
  }

  /**
   * `12` § Materials kept for orders: what the held ideas keep, a line that names a material as an order's input
   * does. Of a line that names none, each material keeps what the others do not cover, so the last of the kind stays.
   */
  private keptForIdeas(types: readonly number[], out: Map<number, { units: number; recipe: string }>): void {
    for (const line of this.ideas()?.keptByInspirations?.() ?? []) {
      const wanted = line.filter.type !== undefined ? [line.filter.type] : line.filter.types ?? [];
      if (!wanted.some((type) => types.includes(type))) continue;
      const materials = line.filter.materialId !== undefined ? [line.filter.materialId]
        : [...new Set(this.items.ofTypes(wanted).map((id) => this.items.get(id)?.material ?? 0))].filter((m) => m !== 0).sort((a, b) => a - b);
      const all = line.filter.materialId === undefined ? this.items.countAvailable(line.filter) : 0;
      for (const material of materials) {
        const units = line.filter.materialId !== undefined ? line.count : line.count - all + this.items.countAvailable({ ...line.filter, materialId: material });
        if (units <= 0) continue;
        const had = out.get(material);
        out.set(material, { units: (had?.units ?? 0) + units, recipe: had?.recipe ?? `${KEPT_FOR_IDEA}${line.id}` });
      }
    }
  }

  /**
   * `12` § Operation, a work of inspiration: a bench chosen for one takes no order. The craft job in hand is finished,
   * or let go when nobody has begun it; then the `inspired_work` job is the bench's current job. Whether it is waited for.
   */
  private yieldToIdea(ctx: TickContext, id: EntityId, ws: Workshop): boolean {
    const board = ctx.world.services.jobs as JobBoard;
    const wanted = this.ideas()?.inspiredJob?.(id) ?? 0;
    const job = board.jobs.get(ws.currentJobId);
    if (wanted === 0) {
      // The bench is free again once the work is done or let go.
      if (ws.currentJobId !== 0 && job === undefined) this.save(id, { ...ws, currentJobId: 0 });
      return false;
    }
    if (ws.currentJobId === wanted) return true;
    if (job !== undefined && (job.workerId !== 0 || job.progress > 0 || job.inputs.some((input) => input.delivered.length > 0))) return true;
    if (job !== undefined) board.cancel(job.id, 'inspired_work');
    this.save(id, { ...this.workshop(id) as Workshop, currentJobId: wanted, lastBlockedReason: null });
    return true;
  }

  private clothTypeCache: readonly number[] | null = null;

  /** The item types of cloth (category `textile/cloth`). */
  private clothTypes(): readonly number[] {
    if (this.clothTypeCache === null) {
      const items = this.ctx.registry.table<ItemRow>('items');
      this.clothTypeCache = items.ids().filter((id) => items.byId(id)?.category === CLOTH_CATEGORY).map((id) => items.index(id));
    }
    return this.clothTypeCache;
  }

  /**
   * `12` § Cloth kept for dressings: whether `count` units of cloth taken by the recipe would leave
   * fewer dressings (cloth and bandages to be had) than the fortress keeps (17's hospitals' `cloth`
   * and `bandages`, or a default hospital's while there is none). A recipe that makes dressings
   * (bandages) is never held: it turns one cloth into several.
   */
  clothKept(recipe: RecipeRow, count: number): boolean {
    const items = this.ctx.registry.table<ItemRow>('items');
    if (recipe.outputs.some((output) => items.byId(output.item)?.category === BANDAGE_CATEGORY)) return false;
    const kept = keptDressings(this.ctx.readers.has('14') ? this.ctx.readers.of<HospitalZones>('14') : null);
    if (kept <= 0) return false;
    const had = this.items.countAvailable({ category: CLOTH_CATEGORY }) + this.items.countAvailable({ category: BANDAGE_CATEGORY });
    return had - count < kept;
  }

  /** Per recipe: the indices of its inputs that take food, when it turns food into what is not food (§ Food kept for eating). */
  private readonly foodInputCache = new Map<string, readonly number[]>();

  /**
   * `12` § Food kept for eating: the inputs of a recipe that turns food into what is not food (an
   * input whose alternatives, by item or by tag, name an edible item type, and no edible output: a
   * brew, a draught); none for a recipe with an edible output (a meal) or no edible input.
   */
  foodInputs(recipe: RecipeRow): readonly number[] {
    const known = this.foodInputCache.get(recipe.id);
    if (known !== undefined) return known;
    const items = this.ctx.registry.table<ItemRow>('items');
    const edible = (id: string): boolean => items.byId(id)?.edible === true;
    const eats = (match: string): boolean => match.split('|').some((part) => (items.has(part)
      ? edible(part)
      : items.ids().some((id) => items.byId(id)?.tags?.includes(part) === true && edible(id))));
    // An input of plants no one eats (flax, sporecloth: 07's `edible: false`) takes no food.
    const plants = this.ctx.registry.table<{ id: string; edible?: boolean }>('plants');
    const eatenPlant = (material: string): boolean => plants.byId(material)?.edible !== false;
    const named = (input: RecipeRow['inputs'][number]): readonly string[] => (input.material !== undefined ? [input.material] : input.materials ?? []);
    const found = recipe.outputs.some((output) => edible(output.item)) ? []
      : recipe.inputs.flatMap((input, k) => (eats(input.match) && (named(input).length === 0 || named(input).some(eatenPlant)) ? [k] : []));
    this.foodInputCache.set(recipe.id, found);
    return found;
  }

  /**
   * `12` § Food kept for eating: the edible units the fortress keeps from its `maintain` orders, a
   * season's eating for its dwarves (`DAYS_PER_SEASON` days, one unit a dwarf each
   * `FOOD_KEPT_DAYS_PER_UNIT` days); 0 while it has fewer drinks than dwarves, or its drink would run out before its food (`FOOD_KEPT_DRINK_DAYS_PER_UNIT` days a drink), when a hall brews its food.
   */
  keptFood(): number {
    if (!this.ctx.readers.has('10')) return 0;
    const population = this.ctx.readers.of<{ population(): number }>('10').population();
    if (population <= 0) return 0;
    // Thirst kills sooner than hunger: a dry hall, or one whose drink would run out before its food, brews it.
    const drinks = this.items.countAvailable({ drinkable: true });
    if (drinks < population || drinks * FOOD_KEPT_DRINK_DAYS_PER_UNIT < this.items.countAvailable({ edible: true }) * FOOD_KEPT_DAYS_PER_UNIT) return 0;
    return Math.ceil((population * DAYS_PER_SEASON) / FOOD_KEPT_DAYS_PER_UNIT);
  }

  /**
   * `12` § Food kept for eating: whether a `maintain` order's input that takes food would leave fewer
   * edible units to be had than the fortress keeps for eating ({@link keptFood}).
   */
  foodKept(recipe: RecipeRow, input: RecipeRow['inputs'][number], order: WorkOrder): boolean {
    if (order.mode !== 'maintain' || !this.foodInputs(recipe).includes(recipe.inputs.indexOf(input))) return false;
    const kept = this.keptFood();
    return kept > 0 && this.items.countAvailable({ edible: true }) - input.count < kept;
  }

  /**
   * `12` § Work orders, Turns: the orders a workshop works at, in the order it looks at them: the most
   * urgent first, and of one priority its own list, then the global orders of its kind, a `once` order
   * before the standing ones; none goes past a standing one that keeps its place ({@link keepsPlace}).
   */
  private turns(id: EntityId, ws: Workshop): Turn[] {
    const type = this.typeOf(id);
    const list = [...ws.orders.map((order, index) => ({ order, index, global: false })), ...this.globalOrders.map((order, index) => ({ order, index, global: true }))]
      .filter(({ order }) => this.recipe(order.recipe)?.workshop === type);
    const out: Turn[] = [];
    const keeps = new Map<Turn, (once: RecipeRow) => boolean>();
    let wants: readonly JobInput[] | undefined;
    for (const turn of list) {
      let at = out.length;
      const recipe = this.recipe(turn.order.recipe) as RecipeRow;
      for (; at > 0; at -= 1) {
        const above = out[at - 1] as Turn;
        const standing = above.order.mode === 'maintain';
        if (above.order.priority < turn.order.priority || (above.order.priority === turn.order.priority && (turn.order.mode !== 'once' || !standing))) break;
        if (!standing) continue;
        let keep = keeps.get(above);
        if (keep === undefined) keeps.set(above, keep = this.keepsPlace(this.recipe(above.order.recipe) as RecipeRow, () => (wants ??= this.sitesWant())));
        if (keep(recipe)) break;
      }
      out.splice(at, 0, turn);
    }
    return out;
  }

  /**
   * `12` § Work orders, Turns: the orders as a workshop that starts one tries them: a standing order that
   * has had its turn comes after the others, while a less urgent one is among them, but not after one that
   * it keeps its place before ({@link keepsPlace}). With every order of one priority, the turns as they are.
   */
  private letThrough(turns: readonly Turn[]): readonly Turn[] {
    const last = Math.max(...turns.map((turn) => turn.order.priority));
    const had = (turn: Turn): boolean => turn.order.hadTurn === true && turn.order.priority < last;
    if (!turns.some(had)) return turns;
    let wants: readonly JobInput[] | undefined;
    const out: Turn[] = [];
    let after: { turn: Turn; keep: (other: RecipeRow) => boolean }[] = [];
    for (const turn of turns) {
      if (had(turn)) {
        after.push({ turn, keep: this.keepsFrom(turn.order, () => (wants ??= this.sitesWant())) });
        continue;
      }
      if (after.some(({ keep }) => keep(this.recipe(turn.order.recipe) as RecipeRow))) {
        out.push(...after.map((one) => one.turn));
        after = [];
      }
      out.push(turn);
    }
    return [...out, ...after.map((one) => one.turn)];
  }

  /** Before which recipes an order keeps its place: a `once` order before none, a standing one by {@link keepsPlace}. */
  private keepsFrom(order: WorkOrder, wants: () => readonly JobInput[]): (other: RecipeRow) => boolean {
    return order.mode === 'maintain' ? this.keepsPlace(this.recipe(order.recipe) as RecipeRow, wants) : () => false;
  }

  /** `12` § Work orders, Turns: whether a less urgent order than this one, and one it lets through, could run at the workshop now. */
  private lessUrgentRuns(id: EntityId, turns: readonly Turn[], order: WorkOrder): boolean {
    if (!turns.some((turn) => turn.order.priority > order.priority)) return false;
    const board = this.ctx.world.services.jobs as JobBoard;
    const keep = this.keepsFrom(order, () => this.sitesWant());
    return turns.some((turn) => turn.order.priority > order.priority && !keep(this.recipe(turn.order.recipe) as RecipeRow)
      && !(turn.global && board.byKey(`craft:global:${turn.order.serial}`) !== undefined) && this.problem(turn.order, id) === null);
  }

  /**
   * `12` § Work orders, Turns: whether a standing order of this recipe keeps its place before a `once`
   * order of another: it is against a want of food or drink, or makes what a planned workshop waits for.
   */
  private keepsPlace(recipe: RecipeRow, wants: () => readonly JobInput[]): (once: RecipeRow) => boolean {
    const need = this.shortOf(recipe);
    if (need !== null) return (once) => !this.feeds(once, need);
    if (!this.siteWaitsFor(recipe, wants())) return () => false;
    return (once) => !once.outputs.some((made) => recipe.outputs.some((output) => output.item === made.item));
  }

  /** Whether a planned workshop waits for something this recipe makes ({@link sitesWant}), and the fortress has too few to spare for it. */
  private siteWaitsFor(recipe: RecipeRow, wants: readonly JobInput[]): boolean {
    const items = this.ctx.registry.table<ItemRow>('items');
    // An output may be a kind ("a craft") and no item: nothing is built of one.
    const made = recipe.outputs.filter((output) => items.has(output.item)).map((output) => items.index(output.item));
    return wants.some((input) => input.filter.types?.some((type) => made.includes(type)) === true && this.items.countAvailable(input.filter) < input.count);
  }

  /** What the planned workshops have not been brought yet. All buildings are gone through for it: once in a look at a workshop's orders. */
  private sitesWant(): JobInput[] {
    const board = this.ctx.world.services.jobs as JobBoard;
    return this.ctx.world.entities.with(C.Building).flatMap((site) => {
      const b = this.ctx.world.entities.get(site, C.Building) as Building;
      if ((b.state !== 'planned' && b.state !== 'constructing') || this.row(b).category !== 'workshop') return [];
      return board.byKey(`build:${site}`)?.inputs.filter((input) => input.reserved.length === 0 && input.delivered.length === 0) ?? [];
    });
  }

  /**
   * Whether a recipe gives the hall more to eat, or to drink: a drink, or the container a drink is
   * brewed into; but not one that takes the drink it makes from other drink (spirits).
   */
  private feeds(recipe: RecipeRow, need: 'hunger' | 'thirst'): boolean {
    const items = this.ctx.registry.table<ItemRow>('items');
    if (need === 'hunger') return recipe.outputs.some((output) => items.byId(output.item)?.edible === true);
    if (recipe.inputs.some((input) => input.match.split('|').some((id) => items.byId(id)?.drinkable === true))) return false;
    return recipe.outputs.some((output) => {
      const row = items.byId(output.item);
      return row?.drinkable === true || (row?.containerClass !== undefined && this.drinkContainers().has(row.containerClass));
    });
  }

  private drinkContainerCache: { readonly recipes: number; readonly classes: ReadonlySet<string> } | null = null;

  /** The container classes some drink is brewed into. */
  private drinkContainers(): ReadonlySet<string> {
    if (this.drinkContainerCache?.recipes === this.recipes.size) return this.drinkContainerCache.classes;
    const items = this.ctx.registry.table<ItemRow>('items');
    const classes = new Set<string>();
    for (const id of Array.from(this.recipes.keys()).sort()) {
      const recipe = this.recipes.get(id) as RecipeRow;
      if (recipe.container !== undefined && recipe.outputs.some((output) => items.byId(output.item)?.drinkable === true)) classes.add(recipe.container);
    }
    this.drinkContainerCache = { recipes: this.recipes.size, classes };
    return classes;
  }

  /** What this recipe is against, food or drink, when the hall has under `HALL_SHORT_DAYS` days of it: its standing order keeps its place. */
  private shortOf(recipe: RecipeRow): 'hunger' | 'thirst' | null {
    if (!this.ctx.readers.has('10')) return null;
    const mouths = this.ctx.readers.of<{ population(): number }>('10').population() * HALL_SHORT_DAYS;
    if (this.feeds(recipe, 'hunger') && this.items.countAvailable({ edible: true }) * FOOD_KEPT_DAYS_PER_UNIT < mouths) return 'hunger';
    if (this.feeds(recipe, 'thirst') && this.items.countAvailable({ drinkable: true }) * FOOD_KEPT_DRINK_DAYS_PER_UNIT < mouths) return 'thirst';
    return null;
  }

  /**
   * `12` § Work orders, Turns: a workshop started `started`, so each other order it might have worked
   * at waits from now, if it did not wait already; one with its stock full waits for nothing. Those it
   * went before have let one through.
   */
  private markWaiting(id: EntityId, turns: readonly Turn[], started: Turn, tick: number): void {
    const board = this.ctx.world.services.jobs as JobBoard;
    const since = new Map<WorkOrder, number | undefined>();
    const given = started.order.mode === 'maintain' && this.lessUrgentRuns(id, turns, started.order);
    const turnOver = new Map<WorkOrder, boolean>();
    let passed = false;
    for (const turn of turns) {
      const { order } = turn;
      passed ||= turn === started;
      const had = turn === started ? given : order.hadTurn === true && passed && turns.some((other) => other.order.priority > order.priority);
      if (had !== (order.hadTurn === true)) {
        if (!turn.global) turnOver.set(order, had);
        else if (had) order.hadTurn = true;
        else delete order.hadTurn;
      }
      let from: number | undefined = order.waitingSince ?? tick;
      if (turn === started || (turn.global && board.byKey(`craft:global:${order.serial}`) !== undefined)) from = undefined;
      else if (order.mode === 'maintain' && this.items.countAvailable(outputFilter(this.ctx.registry, this.recipe(order.recipe) as RecipeRow, order)) >= order.threshold) from = undefined;
      if (from === order.waitingSince) continue;
      if (!turn.global) since.set(order, from);
      else if (from === undefined) delete order.waitingSince;
      else order.waitingSince = from;
    }
    if (since.size === 0 && turnOver.size === 0) return;
    const ws = this.workshop(id) as Workshop;
    this.save(id, { ...ws, orders: ws.orders.map((order) => {
      if (!since.has(order) && !turnOver.has(order)) return order;
      const { waitingSince, hadTurn, ...rest } = order;
      const from = since.has(order) ? since.get(order) : waitingSince;
      return { ...rest, ...(from === undefined ? {} : { waitingSince: from }), ...((turnOver.get(order) ?? hadTurn === true) ? { hadTurn: true as const } : {}) };
    }) });
  }

  /**
   * `12` § Work orders, Turns: the order this one waits behind at a workshop, and since when: the
   * first before it that could run there, or that the workshop is at work on; null when none is.
   */
  waitsBehind(id: EntityId, index: number, global: boolean): { readonly order: WorkOrder; readonly global: boolean; readonly since: number } | null {
    const ws = this.workshop(id);
    if (ws === undefined) return null;
    const turns = this.turns(id, ws);
    const at = turns.findIndex((turn) => turn.index === index && turn.global === global);
    const since = turns[at]?.order.waitingSince;
    if (since === undefined) return null;
    const job = (this.ctx.world.services.jobs as JobBoard).jobs.get(ws.currentJobId);
    const ahead = turns.slice(0, at).find((turn) =>
      (job !== undefined && job.data['orderIndex'] === turn.index && (job.data['globalOrder'] === true) === turn.global) || this.problem(turn.order, id) === null);
    return ahead === undefined ? null : { order: ahead.order, global: ahead.global, since };
  }

  workTile(b: Building): TileIndex {
    return b.footprint[this.row(b).workTile ?? 4] ?? b.origin;
  }

  outputTile(b: Building): TileIndex {
    return b.footprint[this.row(b).outputTile ?? 7] ?? b.origin;
  }

  /** 11 polls this producer after 12 has registered it. */
  producer(): JobProducer {
    return {
      id: 'workshops',
      produce: (ctx, raw) => this.produce(ctx, raw as JobSink),
      onComplete: (raw, ctx) => this.complete(raw as Job, ctx),
      onJobEvent: (event) => this.onJobEvent(event),
      // 11 § Standing orders: with the melting off, the melts of it that nobody has begun on go at once.
      onStandingOrder: (name, on) => {
        if (name !== AUTO_MELT || on) return;
        for (const id of this.operableBuildings(this.ctx.world.entities as EntityStore)) this.dropUnmarkedMelt(this.ctx, this.workshop(id) as Workshop);
      },
      workCentiTicks: (raw) => this.recipe((raw as Job).data['recipe'] as string)?.baseTicks ?
        (this.recipe((raw as Job).data['recipe'] as string) as RecipeRow).baseTicks * 100 : undefined,
      canComplete: (raw) => {
        const job = raw as Job;
        const recipe = this.recipe(job.data['recipe'] as string);
        if (recipe === undefined || !recipe.container) return true;
        const container = job.inputs[job.inputs.length - 1]?.delivered[0] ?? 0;
        return this.items.room(container) >= this.intoContainer(recipe.outputs[0]?.count ?? 0, container);
      },
    };
  }

  /**
   * `12` § Operation: an output made into a container is as much as the container holds, at most the
   * recipe's count (a pot of 10 takes half a brew of 20).
   */
  private intoContainer(count: number, container: EntityId): number {
    const capacity = this.items.containerRecord(container)?.capacity;
    return capacity === undefined ? count : Math.min(count, capacity);
  }

  /** The built buildings that have recipes, in entity order; rebuilt when any building changes (derived, never saved). */
  private operable: { readonly store: EntityStore; readonly revision: number; readonly ids: readonly EntityId[] } | null = null;

  /**
   * The buildings a producer tick looks at. A building becomes a workshop in the one moment it is built
   * (`ensure` gives it its `Workshop` record then), and a building record is rewritten for every change of
   * its state, so the list stands until the building store's revision moves.
   */
  private operableBuildings(entities: EntityStore): readonly EntityId[] {
    const revision = entities.revision(C.Building);
    const cached = this.operable;
    if (cached !== null && cached.store === entities && cached.revision === revision) return cached.ids;
    const ids: EntityId[] = [];
    for (const id of entities.with(C.Building)) {
      this.ensure(id);
      const b = entities.get(id, C.Building);
      if (b === undefined || this.workshop(id) === undefined || b.state !== 'built' ||
        this.recipesForType(this.typeOf(id)).length === 0) continue;
      ids.push(id);
    }
    this.operable = { store: entities, revision, ids };
    return ids;
  }

  produce(ctx: TickContext, sink: JobSink): void {
    this.mergeRegistered();
    this.ensureGlobalSerials();
    const entities = ctx.world.entities;
    this.placeGlobalStudies(ctx, sink, this.operableBuildings(entities));
    for (const id of this.operableBuildings(entities)) {
      const b = entities.get(id, C.Building);
      let ws = this.workshop(id);
      if (b === undefined || ws === undefined || b.state !== 'built' || ws.suspended ||
        this.recipesForType(this.typeOf(id)).length === 0) continue;
      const powered = this.isMagmaPowered(id);
      const magmaVariant = this.row(b).magmaVariantOf !== undefined;
      if (powered !== ws.magmaPowered) this.save(id, { ...ws, magmaPowered: powered });
      if (magmaVariant && !powered) {
        const board = ctx.world.services.jobs as JobBoard;
        const job = board.jobs.get(ws.currentJobId);
        if (job !== undefined && job.state !== 'blocked') board.unclaim(job, 'no_magma');
        if (ws.lastBlockedReason !== 'no_magma') {
          ctx.emit({ type: 'WorkshopBlocked', workshopId: id, reason: 'no_magma' });
          this.save(id, { ...this.workshop(id) as Workshop, lastBlockedReason: 'no_magma' });
        }
        continue;
      }
      if (ws.lastBlockedReason === 'no_magma') this.save(id, { ...this.workshop(id) as Workshop, lastBlockedReason: null });
      if (this.yieldToIdea(ctx, id, this.workshop(id) as Workshop)) continue;
      ws = this.workshop(id) as Workshop;
      if (ws.currentJobId !== 0) {
        // 12 § Operation: a job blocked on a missing input whose order is no longer runnable is let go,
        // and a job nobody has taken gives way to a runnable order ahead of it (T-527).
        if (!this.dropUnmarkedMelt(ctx, ws) && !this.dropHeldForLabor(ctx, ws) && !this.dropUnrunnableJob(ctx, id, ws) && !this.yieldToOrderAhead(ctx, id, ws)) continue;
        ws = this.workshop(id) as Workshop;
      }
      const turns = this.turns(id, ws);
      const choices = this.letThrough(turns);
      if (ws.outOfReach !== undefined) {
        this.pruneOutOfReach(id, ctx.tick, choices.map((choice) => choice.order));
        ws = this.workshop(id) as Workshop;
      }
      let started = false;
      let reason: string | null = null;
      let missingContainer: string | null = null;
      let missingInput: string | null = null;
      for (const choice of choices) {
        const recipe = this.recipe(choice.order.recipe);
        if (recipe === undefined) continue;
        if (choice.global && sink.exists(`craft:global:${choice.order.serial}`)) continue;
        let problem = this.problem(choice.order, id);
        // 12 § Operation 2: an order whose inputs are all out of reach is skipped for the next one.
        if (problem === null) {
          const far = this.checkReach(ctx, id, choice.order);
          if (far !== null) problem = `${OUT_OF_REACH} ${far}`;
        }
        if (problem !== null) {
          if (reason === null && problem !== 'stocked' && problem !== 'complete' && !problem.startsWith(THING_FIRST)) {
            // 12 § Operation 3: a wait for an empty container is its own reason and names the container class.
            const container = recipe.container !== undefined && problem === `waiting for ${recipe.container}` ? recipe.container : null;
            const far = problem.startsWith(`${OUT_OF_REACH} `);
            const kept = problem.startsWith(`${MATERIAL_KEPT} `);
            reason = container !== null ? 'no_empty_container' : problem.startsWith('waiting for ') ? 'missing_input' : far ? 'out_of_reach' : kept ? MATERIAL_KEPT : problem;
            missingContainer = container;
            if (reason === 'missing_input') missingInput = problem === 'missing_input' ? 'fuel' : problem.slice('waiting for '.length);
            if (far) missingInput = problem.slice(OUT_OF_REACH.length + 1);
            if (kept) missingInput = problem.split(' ')[1] ?? null;
          }
          continue;
        }
        const inputs = recipe.inputs.map((input) => ({
          filter: this.trialFilter(recipe, input.count, this.inputFilter(recipe, input, choice.order, true, true, this.workTile(b)) as ItemFilter, this.workTile(b)),
          count: input.count,
          ...(input.flagged !== undefined ? { wholeItem: true as const } : {}),
        }));
        // 12 § Fuel (T-659): the bar a job burns is asked for with the bars its product takes (steel's
        // carbon), one input of their units, so one stack of two comes in one trip.
        const fuelWith = recipe.fuel && !powered ? this.addFuel(recipe, inputs) : -1;
        if (recipe.container) inputs.push({ filter: { emptyContainer: recipe.container }, count: 1 });
        const key = choice.global ? `craft:global:${choice.order.serial}` : `craft:${id}:${choice.index}`;
        const labor = this.laborFor(recipe);
        const jobId = sink.create(key, { type: 'craft', target: { kind: 'building', ref: id }, workTile: this.workTile(b),
          priority: choice.order.priority, inputs, data: { recipe: recipe.id, orderIndex: choice.index, globalOrder: choice.global,
            ...(choice.global ? { orderSerial: choice.order.serial } : {}),
            ...(fuelWith >= 0 ? { fuelWith } : {}),
            ...(choice.order.memorialDwarfId === undefined ? {} : { memorialDwarfId: choice.order.memorialDwarfId }),
            labor, skill: recipe.skill, assignedWorker: choice.order.forWish?.by ?? this.holderFor(ctx, ws, labor), workshopWorker: ws.assignedWorker,
            inputUnits: true,
            ...(this.noHurry(recipe, choice.order) ? { noHurry: true } : {}),
            anchorTile: this.workTile(b) } });
        this.save(id, { ...this.withoutOutOfReach(this.workshop(id) as Workshop, recipe.id, choice.order), currentJobId: jobId, lastBlockedReason: null });
        this.markWaiting(id, turns, choice, ctx.tick);
        started = true;
        break;
      }
      if (!started) {
        const meltRecipe = ctx.readers.of<JobsReader>('11').standingOrder(AUTO_MELT)
          ? this.recipesForType(this.typeOf(id)).find((r) => r.inputs.some((i) => i.flagged === 'melt'))
          : undefined;
        if (meltRecipe !== undefined) {
          const meltInput = meltRecipe.inputs.find((i) => i.flagged === 'melt');
          if (meltInput === undefined) continue;
          const order: WorkOrder = { recipe: this.recipeIndex(meltRecipe.id), remaining: 1,
            mode: 'once', threshold: 0, priority: 5, materialFilter: null };
          const filter = this.inputFilter(meltRecipe, meltInput, order);
          const item = filter === null ? 0 : this.items.findItem(filter, this.workTile(b), 'walker', { reservable: true });
          const fuel = powered || !meltRecipe.fuel ? null : this.fuelInput();
          if (item !== 0 && (powered || !meltRecipe.fuel || fuel !== null)) {
            const inputs: { filter: ItemFilter; count: number; wholeItem?: true }[] = [
              { filter: { ...filter, itemId: item }, count: 1, wholeItem: true },
            ];
            if (fuel !== null) inputs.push({ filter: fuel.filter, count: fuel.count });
            const labor = ctx.registry.table<{ id: string; labor: string | null }>('skills').byId(meltRecipe.skill)?.labor ?? meltRecipe.skill;
            const jobId = sink.create(`craft:auto-melt:${id}`, { type: 'craft', target: { kind: 'building', ref: id },
              workTile: this.workTile(b), priority: 5, inputs,
              data: { recipe: meltRecipe.id, orderIndex: -1, globalOrder: false, labor,
                skill: meltRecipe.skill, assignedWorker: this.holderFor(ctx, ws, labor), workshopWorker: ws.assignedWorker,
                inputUnits: true, anchorTile: this.workTile(b) } });
            this.save(id, { ...this.workshop(id) as Workshop, currentJobId: jobId, lastBlockedReason: null });
            continue;
          }
        }
        if (reason !== null && reason !== ws.lastBlockedReason) {
          ctx.emit({ type: 'WorkshopBlocked', workshopId: id, reason, ...(missingContainer === null ? {} : { container: missingContainer }), ...(missingInput === null ? {} : { input: missingInput }) });
        }
        if (reason === null && ws.lastBlockedReason !== null) ctx.emit({ type: 'WorkshopIdle', workshopId: id });
        if (reason !== ws.lastBlockedReason) this.save(id, { ...this.workshop(id) as Workshop, lastBlockedReason: reason });
      }
    }
  }

  /**
   * 12 § Studies, Ordering (T-1246): a global study order goes to the head of the orders of a built,
   * unsuspended workshop of its kind once one stands (a magma variant with its magma), the first in
   * entity order with no job, else the first, so a busy workshop's own orders do not hold it back
   * forever and the player sees it there and may move it down. One whose global job is made stays
   * global until the job ends. A running job of the workshop keeps its order, one place lower.
   */
  private placeGlobalStudies(ctx: TickContext, sink: JobSink, ids: readonly EntityId[]): void {
    if (!this.globalOrders.some((order) => order.recipe < 0)) return;
    const entities = ctx.world.entities;
    for (const order of this.globalOrders.slice()) {
      if (order.recipe >= 0 || sink.exists(`craft:global:${order.serial}`)) continue;
      const type = this.recipe(order.recipe)?.workshop;
      let host = 0;
      for (const id of ids) {
        const b = entities.get(id, C.Building);
        const ws = this.workshop(id);
        if (b === undefined || ws === undefined || b.state !== 'built' || ws.suspended || this.typeOf(id) !== type) continue;
        if (this.row(b).magmaVariantOf !== undefined && !this.isMagmaPowered(id)) continue;
        if (ws.currentJobId === 0) { host = id; break; }
        if (host === 0) host = id;
      }
      if (host === 0) continue;
      const ws = this.workshop(host) as Workshop;
      const job = (ctx.world.services.jobs as JobBoard).jobs.get(ws.currentJobId);
      const index = job?.data['orderIndex'];
      if (job !== undefined && job.data['globalOrder'] !== true && typeof index === 'number' && index >= 0) job.data['orderIndex'] = index + 1;
      const { serial: _serial, ...local } = order;
      this.globalOrders.splice(this.globalOrders.indexOf(order), 1);
      this.save(host, { ...ws, orders: [local, ...ws.orders] });
      this.reindexGlobalJobs();
    }
  }

  /** 11 § Assignment, *A bench keeps its hand*: an order that keeps a stock up is in no hurry while half of it is there. */
  private noHurry(recipe: RecipeRow, order: WorkOrder): boolean {
    return order.mode === 'maintain' && this.items.countAvailable(outputFilter(this.ctx.registry, recipe, order)) * 2 >= order.threshold;
  }

  /** The labor a recipe's jobs go by: its skill's. */
  private laborFor(recipe: RecipeRow): string {
    return this.ctx.registry.table<{ id: string; labor: string | null }>('skills').byId(recipe.skill)?.labor ?? 'crafts';
  }

  /**
   * 12 § Operation: the worker a job of this labor is held for. The assigned worker holds the jobs of
   * the labors he has enabled; a job of a labor he lacks (the mason's memorial slab, engraving under
   * `crafts`, while the builder has masonry) is open to every worker with it, as at a workshop with no
   * assigned worker, rather than held for a worker who cannot take it (T-912).
   */
  private holderFor(ctx: TickContext, ws: Workshop, labor: string): EntityId {
    if (ws.assignedWorker === 0) return 0;
    return ctx.readers.of<JobsReader>('11').laborEnabled(ws.assignedWorker, labor) ? ws.assignedWorker : 0;
  }

  /**
   * 12 § Operation, step 1: a current job held for the assigned worker that he can no longer take (its
   * labor turned off since it was made), unclaimed, with no progress and nothing delivered, is cancelled
   * (`no_labor`), and step 2 makes it again in the same tick, open to the workers with the labor; true when it was.
   */
  private dropHeldForLabor(ctx: TickContext, ws: Workshop): boolean {
    const board = ctx.world.services.jobs as JobBoard;
    const job = board.jobs.get(ws.currentJobId);
    if (job === undefined || job.workerId !== 0 || (job.state !== 'open' && job.state !== 'blocked')) return false;
    const held = job.data['assignedWorker'];
    const labor = job.data['labor'];
    if (typeof held !== 'number' || held === 0 || typeof labor !== 'string') return false;
    if (job.progress > 0 || job.inputs.some((input) => input.delivered.length > 0)) return false;
    if (!ctx.world.entities.alive(held) || ctx.readers.of<JobsReader>('11').laborEnabled(held, labor)) return false;
    board.cancel(job.id, 'no_labor');
    return true;
  }

  /**
   * Cancels the current job when it is `blocked: missing_input` and its order is not runnable
   * (`order_not_runnable`), or, looked at every `ORDER_AHEAD_TICKS` after its creation, when its
   * order's inputs lie out of reach of the work tile (`out_of_reach`; 12 § Operation 1); true when it did.
   * As often, a trial that is `kept_out` for its material while another will do ({@link trialElsewhere}), and a
   * job set aside while a less urgent order could run ({@link asideGivesWay}).
   */
  private dropUnrunnableJob(ctx: TickContext, id: EntityId, ws: Workshop): boolean {
    const board = ctx.world.services.jobs as JobBoard;
    const job = board.jobs.get(ws.currentJobId);
    if (job === undefined || job.state !== 'blocked' || (job.blockedReason !== 'missing_input' && job.blockedReason !== 'kept_out' && job.blockedReason !== 'death_place')) return false;
    const index = job.data['orderIndex'];
    if (typeof index !== 'number' || index < 0) return false;
    const order = job.data['globalOrder'] === true ? this.globalOrders[this.globalOrderIndex(job)] : ws.orders[index];
    if (order === undefined) return false;
    if (job.blockedReason !== 'missing_input') {
      if ((ctx.tick - job.createdTick) % ORDER_AHEAD_TICKS !== 0) return false;
      if (!(job.blockedReason === 'kept_out' && this.trialElsewhere(id, job, order)) && !this.asideGivesWay(id, ws, job, order)) return false;
      board.cancel(job.id, 'out_of_reach');
      return true;
    }
    const problem = this.problem(order, id);
    if (problem !== null) {
      board.cancel(job.id, problem.startsWith(`${OUT_OF_REACH} `) ? 'out_of_reach' : 'order_not_runnable');
      return true;
    }
    const waited = ctx.tick - job.createdTick;
    if (waited <= 0 || waited % ORDER_AHEAD_TICKS !== 0 || this.checkReach(ctx, id, order) === null) return false;
    board.cancel(job.id, 'out_of_reach');
    return true;
  }

  /**
   * `12` § Work orders, Turns: whether a job set aside for a beast (`kept_out`, `death_place`), nothing of it begun, is
   * of an order that a less urgent one here could run in place of. It lets that one through, as one that had its turn.
   */
  private asideGivesWay(id: EntityId, ws: Workshop, job: Job, order: WorkOrder): boolean {
    if (job.workerId !== 0 || job.progress > 0 || job.inputs.some((input) => input.delivered.length > 0)) return false;
    const turns = this.turns(id, ws);
    const own = turns.find((turn) => turn.order === order);
    if (own === undefined || !this.lessUrgentRuns(id, turns, order)) return false;
    if (own.global) order.hadTurn = true;
    else this.save(id, { ...ws, orders: ws.orders.map((o) => (o === order ? { ...o, hadTurn: true as const } : o)) });
    return true;
  }

  /**
   * 13 § Item flags, `melt`: a melt whose item the player has taken the mark off is called off, under way or not, and
   * so is one of the standing order (11) that nobody has taken up once the order is off.
   */
  private dropUnmarkedMelt(ctx: Pick<TickContext, 'world' | 'readers'>, ws: Workshop): boolean {
    const board = ctx.world.services.jobs as JobBoard;
    const job = board.jobs.get(ws.currentJobId);
    if (job === undefined || job.state === 'completing') return false;
    const input = job.inputs.find((i) => ((i.filter.requiredFlags ?? 0) & ItemFlag.Melt) !== 0);
    if (input === undefined) return false;
    const named = [...(input.filter.itemId === undefined ? [] : [input.filter.itemId]), ...input.reserved, ...input.delivered];
    const unmarked = named.some((item) => { const it = this.items.get(item); return it !== undefined && (it.flags & ItemFlag.Melt) === 0; });
    const off = job.workerId === 0 && job.key.startsWith('craft:auto-melt:') && !ctx.readers.of<JobsReader>('11').standingOrder(AUTO_MELT);
    if (!unmarked && !off) return false;
    board.cancel(job.id, 'target_invalid');
    return true;
  }

  /**
   * 12 § Operation, step 1: every `ORDER_AHEAD_TICKS` after its creation, a current job that no worker
   * holds, with no progress and nothing delivered, is cancelled (`order_ahead`) when an order ahead of
   * its own in the workshop's turns is runnable, so a job of a less urgent order that the workers pass over for
   * more urgent work does not hold the workshop's one job from the orders the player put first.
   * An automatic melt (order index -1) comes after every order.
   */
  private yieldToOrderAhead(ctx: TickContext, id: EntityId, ws: Workshop): boolean {
    const board = ctx.world.services.jobs as JobBoard;
    const job = board.jobs.get(ws.currentJobId);
    if (job === undefined || job.workerId !== 0 || (job.state !== 'open' && job.state !== 'blocked')) return false;
    const waited = ctx.tick - job.createdTick;
    if (waited <= 0 || waited % ORDER_AHEAD_TICKS !== 0) return false;
    if (job.progress > 0 || job.inputs.some((input) => input.delivered.length > 0)) return false;
    const index = job.data['orderIndex'];
    if (typeof index !== 'number') return false;
    const global = job.data['globalOrder'] === true;
    const turns = this.turns(id, ws);
    const own = index < 0 ? turns.length : turns.findIndex((turn) => turn.global === global && turn.index === (global ? this.globalOrderIndex(job) : index));
    for (const { order, global: shared } of turns.slice(0, Math.max(0, own))) {
      if (shared && board.byKey(`craft:global:${order.serial}`) !== undefined) continue;
      if (this.problem(order, id) !== null || this.checkReach(ctx, id, order) !== null) continue;
      board.cancel(job.id, 'order_ahead');
      return true;
    }
    return false;
  }

  private onJobEvent(event: GameEvent): void {
    if (event.type !== 'JobCancelled' && event.type !== 'JobCompleted') return;
    const id = event['target'] as EntityId;
    const ws = this.workshop(id);
    if (ws !== undefined && ws.currentJobId === event['jobId']) this.save(id, { ...ws, currentJobId: 0 });
  }

  private materialOf(out: RecipeRow['outputs'][number], job: Job): number {
    const inputs = job.inputs.slice(0, this.recipe(job.data['recipe'] as string)?.inputs.length ?? 0)
      .map((input) => this.items.get(input.delivered[0] ?? 0)?.material ?? 0);
    return resolveOutputMaterial(this.ctx.registry, out, inputs);
  }

  /** The metal bars in an authored item, as a rational number for stackable outputs. */
  private barCost(type: number): { bars: number; units: number } {
    const items = this.ctx.registry.table<ItemRow>('items');
    const row = items.byIndex(type);
    if (row === undefined || row.category === 'bar/metal') return { bars: 1, units: 1 };
    const typeId = row.id;
    for (const tableId of ['weapons', 'armor'] as const) {
      const entry = this.ctx.registry.table<{ id: string; bars?: number }>(tableId).byId(typeId);
      if (entry?.bars !== undefined && entry.bars > 0) return { bars: entry.bars, units: 1 };
    }
    for (const recipe of Array.from(this.recipes.values()).sort((a, b) => a.id.localeCompare(b.id))) {
      const output = recipe.outputs.find((out) => out.item === typeId || row.tags?.includes(out.item));
      if (output === undefined) continue;
      const barInput = recipe.inputs.find((input) => items.byId(input.match)?.category === 'bar/metal');
      if (barInput !== undefined && barInput.count > 0) return { bars: barInput.count, units: output.count };
    }
    return { bars: 1, units: 1 };
  }

  /**
   * `12` § Operation: the seasonings among a job's ingredients, the materials of its delivered inputs
   * (not the fuel, not the container) that carry the tag `seasoning`, ascending and once each. Read
   * before the inputs are consumed.
   */
  private seasoningsOf(job: Job, recipe: RecipeRow, fuelIndex: number): number[] {
    const materials = this.ctx.registry.table<{ id: string; tags?: readonly string[] }>('materials');
    const out: number[] = [];
    for (let k = 0; k < job.inputs.length && k < recipe.inputs.length; k += 1) {
      if (k === fuelIndex) continue;
      for (const item of job.inputs[k]?.delivered ?? []) {
        const material = this.items.get(item)?.material ?? 0;
        if (material === 0 || out.includes(material)) continue;
        if (materials.byIndex(material)?.tags?.includes('seasoning') === true) out.push(material);
      }
    }
    return out.sort((a, b) => a - b);
  }

  /** Every consumed input (and the fuel and the container, when the recipe has them) is still there. */
  private holdsInputs(job: Job, recipe: RecipeRow, fuelIndex: number, container: EntityId, powered = false): boolean {
    if (recipe.container && this.items.get(container) === undefined) return false;
    for (let k = 0; k < job.inputs.length; k += 1) {
      if (recipe.container && k === job.inputs.length - 1) continue;
      if (k !== fuelIndex && k >= recipe.inputs.length) continue;
      const needed = this.unitsOf(job, recipe, k, fuelIndex, powered);
      let held = 0;
      for (const item of job.inputs[k]?.delivered ?? []) held += this.items.get(item)?.count ?? 0;
      if (held < needed) return false;
    }
    return true;
  }

  private complete(job: Job, ctx: TickContext): void {
    const id = job.target.ref;
    const b = ctx.world.entities.get(id, C.Building);
    const ws = this.workshop(id);
    const recipe = this.recipe(job.data['recipe'] as string);
    if (b === undefined || ws === undefined || recipe === undefined) return;
    if (recipe.transform === true) {
      this.completeTransform(job, ctx, recipe, b);
      return;
    }
    const isMelt = recipe.inputs.some((input) => input.flagged === 'melt');
    const melted = isMelt ? this.items.get(job.inputs[0]?.delivered[0] ?? 0) : undefined;
    const meltCost = melted === undefined ? { bars: 0, units: 1 } : this.barCost(melted.type);
    const meltCount = melted === undefined ? 0 : Math.floor(melted.count * meltCost.bars * MELT_RETURN_PERCENT /
      (meltCost.units * 100));
    const materials = recipe.outputs.map((out) => this.materialOf(out, job));
    // Read before the inputs are consumed, as the materials are.
    const stones = recipe.outputs.map((out) => out.stone === undefined ? undefined
      : this.items.get(job.inputs[out.stone.index]?.delivered[0] ?? 0)?.material);
    const container = recipe.container ? (job.inputs[job.inputs.length - 1]?.delivered[0] ?? 0) : 0;
    // 12 § Fuel (T-659): the burned bar is an input of its own, or within the recipe's fuel input (`fuelWith`).
    const powered = this.isMagmaPowered(id);
    const fuelWith = typeof job.data['fuelWith'] === 'number' ? job.data['fuelWith'] : -1;
    const fuelIndex = recipe.fuel && !powered && fuelWith < 0 ? recipe.inputs.length : -1;
    const seasoned = this.seasoningsOf(job, recipe, fuelIndex);
    // `12` § Operation: a `stuffed` output records its stuffing, the material of the recipe's last input.
    const stuffing = recipe.inputs.length > 1 ? (this.items.get(job.inputs[recipe.inputs.length - 1]?.delivered[0] ?? 0)?.material ?? 0) : 0;
    const itemsApi = ctx.world.services.items;
    // F-17b (`12` § Operation, onComplete: "consume inputs ... spawn outputs"): a job whose
    // delivered inputs no longer cover the recipe makes nothing. 11 revalidates before it gets
    // here, so this is the last line: no output is ever spawned from inputs that are not consumed.
    if (!this.holdsInputs(job, recipe, fuelIndex, container, powered)) return;
    // 12 § Fuel: a job that burns an item tagged `smoky` fills the hall (05 § Smoke). Read before the fuel is consumed.
    const burned = fuelIndex >= 0 ? fuelIndex : recipe.fuel && !powered ? fuelWith : -1;
    const smoky = burned >= 0 && (job.inputs[burned]?.delivered ?? []).some((item) => this.tagged(item, SMOKY_TAG));
    const pressure = new RunePressure(this, b);
    for (let k = 0; k < job.inputs.length; k += 1) {
      if (recipe.container && k === job.inputs.length - 1) continue;
      if (k === fuelIndex || k < recipe.inputs.length) {
        let remaining = this.unitsOf(job, recipe, k, fuelIndex, powered);
        for (const item of job.inputs[k]?.delivered ?? []) {
          if (remaining <= 0) break;
          const take = Math.min(remaining, this.items.get(item)?.count ?? 0);
          if (take > 0) {
            if (k !== fuelIndex) pressure.add(k, item, take);
            if (recipe.inputs[k]?.flagged === 'melt') itemsApi?.destroy(item, 'melted');
            else itemsApi?.consume(item, take);
          }
          remaining -= take;
        }
      }
    }
    pressure.emit(ctx);
    const skills = ctx.world.entities.get(job.workerId, C.Skills);
    const skill = skills?.level[ctx.registry.table('skills').index(recipe.skill)] ?? 0;
    // 25 § The burst rune: a worker under the recipe's `spoilsUnder` skill spoils the stone
    // `RUNE_SPOIL_PERMILLE` of the time: the inputs are spent and nothing is made. Only such a recipe draws.
    if (recipe.spoilsUnder !== undefined && skill < recipe.spoilsUnder && this.ctx.rng.chance(RUNE_SPOIL_PERMILLE)) {
      ctx.emit({ type: 'RecipeSpoiled', workshopId: id, dwarfId: job.workerId, recipeId: recipe.id });
      this.finishOrder(job, ctx, recipe, id, ws);
      return;
    }
    const quality = recipe.quality ? rollQuality(skill, this.ctx.rng) : 1;
    const outAt = this.outputTile(b);
    const itemTable = ctx.registry.table<ItemRow>('items');
    // 25 § Draughts: a spoilable batch spoils at `ALCHEMY_MISHAP_PERMILLE − 10 × skill` per mille, and
    // every output is then the spoiled draught (its draught row is never drunk). Only such a recipe draws.
    const spoiledAs = recipe.spoilable === true && this.ctx.rng.chance(Math.max(0, ALCHEMY_MISHAP_PERMILLE - 10 * skill))
      ? ctx.registry.table<{ id: string; trigger: string }>('draughts').rows.find((row) => row?.trigger === 'never')?.id
      : undefined;
    for (let k = 0; k < recipe.outputs.length; k += 1) {
      const out = recipe.outputs[k] as RecipeRow['outputs'][number];
      if (out.permille !== undefined && !this.ctx.rng.chance(out.permille)) continue;
      const options = itemTable.where(`tag:${out.item}`, (row) => row.tags?.includes(out.item) === true);
      const made = itemTable.has(out.item) ? out.item : options.length > 0 ? options[this.ctx.rng.int(0, options.length - 1)]?.id : undefined;
      const type = made === undefined ? undefined : spoiledAs ?? made;
      if (type === undefined) continue;
      const count = isMelt ? meltCount : container === 0 ? out.count : this.intoContainer(out.count, container);
      if (count <= 0) continue;
      const itemId = ctx.spawn.item(itemTable.index(type), materials[k] as number, container === 0 ? outAt : { containerId: container }, count, quality);
      if (typeof job.data['memorialDwarfId'] === 'number') {
        const item = ctx.world.entities.get(itemId, C.Item);
        if (item !== undefined) ctx.world.entities.add(itemId, C.Item, { ...item, memorialDwarfId: job.data['memorialDwarfId'] as EntityId });
      }
      const stone = stones[k];
      if (stone !== undefined) {
        const item = ctx.world.entities.get(itemId, C.Item);
        if (item !== undefined) ctx.world.entities.add(itemId, C.Item, { ...item, stone });
      }
      // `12` § Operation: a meal records the seasonings among its ingredients (`Item.seasoned`).
      if (seasoned.length > 0 && (itemTable.byIndex(itemTable.index(type))?.category ?? '').startsWith('food/meal')) {
        const item = ctx.world.entities.get(itemId, C.Item);
        if (item !== undefined) ctx.world.entities.add(itemId, C.Item, { ...item, seasoned: seasoned.slice() });
      }
      if (stuffing !== 0 && itemTable.byIndex(itemTable.index(type))?.tags?.includes('stuffed') === true) itemsApi?.setStuffing?.(itemId, stuffing);
      itemsApi?.setCrafter?.(itemId, job.workerId);
      ctx.emit({ type: 'ItemCrafted', itemId, quality, crafterId: job.workerId, workshopId: id, recipeId: recipe.id });
      if (quality === 5) ctx.emit({ type: 'MasterworkCreated', itemId, crafterId: job.workerId });
    }
    if (smoky) ctx.emit({ type: 'SmokyFuelBurned', workshopId: id, tile: b.footprint[4] ?? b.origin });
    this.finishOrder(job, ctx, recipe, id, ws, quality);
  }

  /** The item's type carries the tag. */
  private tagged(itemId: EntityId, tag: string): boolean {
    const type = this.items.get(itemId)?.type;
    return type !== undefined && this.ctx.registry.table<ItemRow>('items').byIndex(type)?.tags?.includes(tag) === true;
  }

  /**
   * `25` § Setting stones: a transform recipe consumes every input but the first; the delivered items
   * of input 0 gain the enchantment at the quality roll's tier and are left at the output tile. No
   * `ItemCrafted`; one `StoneSet` per item.
   */
  private completeTransform(job: Job, ctx: TickContext, recipe: RecipeRow, b: Building): void {
    const id = job.target.ref;
    const ws = this.workshop(id) as Workshop;
    if (!this.holdsInputs(job, recipe, -1, 0)) return;
    const enchants = ctx.registry.hasTable('enchants') ? ctx.registry.table<{ id: string }>('enchants') : null;
    const enchantId = recipe.enchant ?? '';
    if (enchants === null || !enchants.has(enchantId)) return;
    const itemsApi = ctx.world.services.items;
    const pressure = new RunePressure(this, b);
    for (let k = 1; k < recipe.inputs.length; k += 1) {
      let remaining = recipe.inputs[k]?.count ?? 0;
      for (const item of job.inputs[k]?.delivered ?? []) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, this.items.get(item)?.count ?? 0);
        if (take > 0) {
          pressure.add(k, item, take);
          itemsApi?.consume(item, take);
        }
        remaining -= take;
      }
    }
    pressure.emit(ctx);
    const skills = ctx.world.entities.get(job.workerId, C.Skills);
    const skill = skills?.level[ctx.registry.table('skills').index(recipe.skill)] ?? 0;
    const tier = recipe.quality ? rollQuality(skill, this.ctx.rng) : 1;
    const outAt = this.outputTile(b);
    const enchant = { id: enchants.index(enchantId), tier };
    for (const itemId of job.inputs[0]?.delivered ?? []) {
      if (this.items.get(itemId) === undefined) continue;
      itemsApi?.setEnchant?.(itemId, enchant);
      itemsApi?.dropAt(itemId, outAt);
      ctx.emit({ type: 'StoneSet', itemId, enchantId, tier, smithId: job.workerId });
    }
    this.finishOrder(job, ctx, recipe, id, ws);
  }

  /**
   * `12` § Studies, Trials and Done: a trial adds `STUDY_POINTS_BASE + STUDY_POINTS_PER_LEVEL × level`
   * (the worker's best of the study's skills as the job ends) and `STUDY_TRIAL_XP` in that skill; at
   * the study's size the study is done, its order removed, and what it opens known.
   */
  private finishTrial(job: Job, ctx: TickContext, recipe: RecipeRow, id: EntityId, ws: Workshop): void {
    const study = this.studies.row(recipe.study as string);
    const global = job.data['globalOrder'] === true;
    const index = global ? this.globalOrderIndex(job) : job.data['orderIndex'] as number;
    const orders = global ? this.globalOrders : ws.orders;
    if (study !== undefined && this.studies.on && !this.studies.isDone(study.id)) {
      const entities = ctx.world.entities;
      const best = this.studies.bestSkill(study, entities, job.workerId);
      const added = Studies.pointsFor(best.level);
      const points = this.studies.addPoints(study.id, added);
      ctx.emit({ type: 'StudyAdvanced', studyId: study.id, workshopId: id, dwarfId: job.workerId, added, points });
      const attrs = entities.get(job.workerId, C.Attributes);
      grantXp(entities, ctx.registry, job.workerId, best.skill, jobXp(STUDY_TRIAL_XP, attrs?.wit ?? 0), (e) => ctx.emit(e));
      if (points >= study.size) {
        this.studies.complete(study.id);
        if (orders[index]?.recipe === this.recipeIndex(recipe.id)) {
          orders.splice(index, 1);
          ctx.emit({ type: 'WorkOrderCompleted', workshopId: id, recipeId: recipe.id });
        }
        ctx.emit({ type: 'StudyCompleted', studyId: study.id, workshopId: id, dwarfId: job.workerId,
          opens: study.workshop === undefined ? 'recipes' : 'workshop', workshopType: study.workshop ?? study.at });
      }
    }
    if (global) this.reindexGlobalJobs();
    this.save(id, { ...ws, orders: ws.orders.slice(), currentJobId: 0 });
  }

  /** Experience for the work, and the order counted down (removed when a `once` order is done). */
  private finishOrder(job: Job, ctx: TickContext, recipe: RecipeRow, id: EntityId, ws: Workshop, quality = 0): void {
    if (recipe.study !== undefined) {
      this.finishTrial(job, ctx, recipe, id, ws);
      return;
    }
    const attrs = ctx.world.entities.get(job.workerId, C.Attributes);
    grantXp(ctx.world.entities, ctx.registry, job.workerId, recipe.skill, jobXp(recipe.xp, attrs?.wit ?? 0), (e) => ctx.emit(e));
    const global = job.data['globalOrder'] === true;
    const index = global ? this.globalOrderIndex(job) : job.data['orderIndex'] as number;
    const orders = global ? this.globalOrders : ws.orders;
    const order = orders[index];
    if (order !== undefined && order.recipe === this.recipeIndex(recipe.id) && order.mode === 'once') {
      // 12 § Work orders, For the Thane's wish: only a piece as good as the wish counts.
      const counts = order.forWish === undefined || quality >= order.forWish.quality;
      const next = { ...order, remaining: order.remaining - (counts ? 1 : 0) };
      if (next.remaining <= 0) {
        orders.splice(index, 1);
        ctx.emit({ type: 'WorkOrderCompleted', workshopId: id, recipeId: recipe.id, ...(order.memorialDwarfId === undefined ? {} : { memorialDwarfId: order.memorialDwarfId }) });
      } else orders[index] = next;
    }
    if (global) this.reindexGlobalJobs();
    this.save(id, { ...ws, orders: ws.orders.slice(), currentJobId: 0 });
  }
}
