/**
 * The materials an order can be held to (`panels.md` § Orders, the material list): only what the
 * input the filter binds can be made of (12 § Work orders: the input the first output takes its
 * material from, else input 0), what is in the store first, each with its units.
 */
import type { Registry } from '@core/registry';
import type { WorkOrder } from '@core/components';
import { type ItemFilter, type ItemsReader, leftByName } from '@systems/items';
import { brewByMaterial, recipeInputFilter, type RecipeRow, type WorkshopsReader } from '@systems/workshops';
import { listText, type MessageEnv } from './messages';
import type { Strings } from './strings';
import { sortByWords } from './words-order';

export interface MaterialOption {
  /** What the order's `materialFilter` is set to: '' for any, a material class, or a material. */
  readonly id: string;
  readonly name: string;
  /** Units in the store the order could take now; absent for "any" and for a class. */
  readonly have?: number;
  /** A material the site lacks, left by an order for any material for the rest of the store (12 § Scarce materials). */
  readonly scarce?: true;
  /** A material whose bars and blocks an order takes only when it names it (12 § Scarce materials, Only by name). */
  readonly byName?: true;
  /** The drink a crop is brewed into, where the order is a brew's: "strawberry wine". */
  readonly drink?: string;
}

interface MaterialRow { readonly id: string; readonly name: string; readonly class: string; readonly tags?: readonly string[]; readonly nextStage?: string }

const NO_ORDER: WorkOrder = { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null };

/**
 * The goods whose row says `materials: any` and whose materials are nevertheless a known few. Goods
 * that are not here (meat, honey, a rune vial) offer what lies in the store. A trophy, whose
 * material has the id of its own item (a black pelt, heartwood), is no log and no bone pile.
 */
const GOODS: Readonly<Record<string, (m: MaterialRow, of: Kinds) => boolean>> = {
  bar: (m) => m.class === 'metal' && m.tags?.includes('fuel') !== true,
  log: (m) => m.class === 'wood',
  raw_stone: (m, of) => m.class === 'obsidian' || (m.class === 'stone' && !of.made.has(m.id)),
  stone_block: (m, of) => m.class === 'obsidian' || (m.class === 'stone' && !of.made.has(m.id)),
  fossil: (m) => m.id === 'giant_bone',
  rough_gem: (m) => m.class === 'gem',
  bone_pile: (m) => m.id === 'bone',
  tusk: (m) => m.id === 'ivory',
  horn: (m) => m.id === 'horn',
  skull: (m) => m.id === 'skull_bone',
  giant_skull: (m) => m.id === 'giant_bone',
  shell_piece: (m) => m.class === 'shell',
  leather_piece: (m, of) => m.id === 'leather' || (m.class === 'leather' && of.stages.has(m.id)),
  cloth: (m, of) => m.class === 'cloth' && of.stages.has(m.id) && m.nextStage === undefined,
  thread: (m, of) => m.class === 'cloth' && of.stages.has(m.id) && m.nextStage !== undefined,
};

/** Materials a recipe makes and names itself (brick, potash), and those another material turns into. */
interface Kinds { readonly made: ReadonlySet<string>; readonly stages: ReadonlySet<string> }
const kindsByRegistry = new WeakMap<Registry, Kinds>();
function kindsOf(registry: Registry): Kinds {
  let kinds = kindsByRegistry.get(registry);
  if (kinds === undefined) {
    const made = new Set<string>();
    for (const recipe of registry.table<RecipeRow & { id: string }>('recipes').rows) for (const output of recipe?.outputs ?? []) if ('fixed' in output.material) made.add(output.material.fixed);
    const stages = new Set(registry.table<MaterialRow>('materials').rows.flatMap((m) => (m?.nextStage === undefined ? [] : [m.nextStage])));
    kindsByRegistry.set(registry, kinds = { made, stages });
  }
  return kinds;
}

/** What an item of the type can be made of, as far as the tables say. */
function materialsOfItem(registry: Registry, itemId: string): MaterialRow[] {
  const rows = registry.table<MaterialRow>('materials').rows.filter((m) => m !== undefined);
  const items = registry.table<{ id: string; materials?: readonly string[] | 'any' }>('items');
  const listed = items.byId(itemId)?.materials;
  const trophy = (m: MaterialRow): boolean => items.has(m.id) && m.id !== itemId;
  if (Array.isArray(listed)) return rows.filter((m) => !trophy(m) && (listed.includes(m.class) || listed.includes(m.id)));
  const rule = GOODS[itemId];
  if (rule === undefined) return [];
  const kinds = kindsOf(registry);
  return rows.filter((m) => !trophy(m) && rule(m, kinds));
}

/** Whether a recipe can make its `item` of the material: a forge makes an iron door, a carpenter does not. */
export function canMakeOf(registry: Registry, recipe: Pick<RecipeRow, 'inputs' | 'outputs'>, item: string, material: string): boolean {
  return recipe.outputs.some((o) => {
    if (o.item !== item) return false;
    if ('fixed' in o.material) return o.material.fixed === material;
    const input = 'from' in o.material ? recipe.inputs[o.material.index] : undefined;
    return input !== undefined && input.match.split('|').some((id) => materialsOfItem(registry, id).some((m) => m.id === material));
  });
}

/** The options for a recipe: any; its classes, where it takes several; the materials in the store A to Z; the rest A to Z. `asked` is a material kept in the list whatever the rest says. */
export function orderMaterials(env: MessageEnv, recipe: RecipeRow, asked?: string): MaterialOption[] {
  const { registry, strings } = env;
  const any: MaterialOption = { id: '', name: strings.get('ui.orders.any_material') };
  const first = recipe.outputs[0];
  const input = recipe.inputs[first !== undefined && 'from' in first.material ? first.material.index : 0];
  // An input that names its own material leaves the order nothing to choose.
  if (input === undefined || (input.material !== undefined && input.material !== 'any')) return [any];
  const materials = registry.table<MaterialRow>('materials');
  const items = registry.table<{ id: string }>('items');
  const filter: ItemFilter = recipeInputFilter(registry, input, NO_ORDER);
  const brew = first !== undefined && 'plantDrink' in first.material;
  const listed = brew ? [...brewByMaterial(registry).keys()].flatMap((id) => materials.byId(id) ?? [])
    : filter.materialIds !== undefined ? filter.materialIds.flatMap((index) => materials.byIndex(index) ?? [])
      : input.match.split('|').flatMap((id) => (items.has(id) ? materialsOfItem(registry, id) : []));
  const stock = new Map<string, number>();
  if (env.readers.has('13')) for (const [index, n] of env.readers.of<ItemsReader>('13').availableByMaterial(filter)) {
    const id = materials.byIndex(index)?.id;
    if (id !== undefined && n > 0) stock.set(id, n);
  }
  const rows = new Map(listed.map((m) => [m.id, m] as const));
  // A class whose name is a material's too ("bone") is read as that material, so it is no line of its own.
  const classes = Array.from(new Set(listed.map((m) => m.class))).sort();
  const several = classes.length < 2 || brew ? [] : classes.filter((c) => !materials.has(c) && listed.filter((m) => m.class === c).length > 1);
  for (const id of [...stock.keys(), ...(asked === undefined ? [] : [asked])]) {
    const row = materials.byId(id);
    if (row !== undefined) rows.set(id, row);
  }
  const sorted = sortByWords([...rows.values()], (m) => m.name);
  const lacked = env.readers.has('12') ? env.readers.of<WorkshopsReader>('12').scarceMaterials() : new Set<number>();
  const scarce = (id: string): boolean => lacked.has(materials.index(id));
  // With nothing but what is scarce in the store an order takes that, and there is nothing to say.
  const named = new Set(env.readers.has('13') ? leftByName(registry, env.readers.of<ItemsReader>('13'), filter).map((m) => materials.byIndex(m)?.id) : []);
  const leaves = Array.from(stock.keys()).some((id) => !scarce(id) && !named.has(id));
  const drink = (id: string): string | undefined => (brew ? drinkOf(registry, id) : undefined);
  const option = (m: MaterialRow): MaterialOption => ({ id: m.id, name: m.name, have: stock.get(m.id) ?? 0, ...(drink(m.id) === undefined ? {} : { drink: drink(m.id) as string }),
    ...(named.has(m.id) ? { byName: true as const } : leaves && stock.has(m.id) && scarce(m.id) ? { scarce: true as const } : {}) });
  return [any, ...several.map((id) => ({ id, name: strings.get('ui.orders.material_class', { class: id }) })),
    ...sorted.filter((m) => stock.has(m.id)).map(option), ...sorted.filter((m) => !stock.has(m.id)).map(option)];
}

/** What a crop is brewed into, in words: "strawberry wine" of sunfruit; undefined of one that makes no drink. */
export function drinkOf(registry: Registry, crop: string): string | undefined {
  const drink = brewByMaterial(registry).get(crop);
  return drink === undefined ? undefined : (registry.table<MaterialRow>('materials').byId(drink)?.name ?? drink.replace(/_/g, ' ')).toLowerCase();
}

/** The crops brewed into a drink that is not among `known`, in the store, or that there is seed for: "barley (ale)". */
export function cropsForOther(env: Pick<MessageEnv, 'readers' | 'registry' | 'strings'>, known: readonly string[], item: 'plant_food' | 'seed'): string[] {
  const { readers, registry, strings } = env;
  const items = registry.table<{ id: string }>('items');
  if (!readers.has('13') || !items.has(item)) return [];
  const held = readers.of<ItemsReader>('13').availableByMaterial({ types: [items.index(item)] });
  const materials = registry.table<MaterialRow>('materials');
  return [...brewByMaterial(registry)].filter(([crop, drink]) => !known.includes(drink) && (held.get(materials.index(crop)) ?? 0) > 0)
    .map(([crop]) => strings.get('ui.harvest.crop_drink', { crop: (materials.byId(crop)?.name ?? crop).toLowerCase(), drink: drinkOf(registry, crop) ?? '' })).sort();
}

/** An option as a list shows it: "lanternwood (12)", "dolomite (5) · scarce here", "sunfruit (105): strawberry wine", and the bare name of one there is none of. */
export function materialOptionText(strings: Strings, option: MaterialOption): string {
  const text = held(strings, option);
  return option.drink === undefined ? text : strings.get('ui.orders.material_drink', { material: text, drink: option.drink });
}

function held(strings: Strings, option: MaterialOption): string {
  return (option.have ?? 0) === 0 ? option.name
    : strings.get(option.byName === true ? 'ui.orders.material_by_name' : option.scarce === true ? 'ui.orders.material_scarce' : 'ui.orders.material_have', { name: option.name, n: option.have as number });
}

/** The filter of an order that names no material, by its options: "any material but dolomite" while it leaves what is scarce here for the rest of the store, or what is taken only by name. */
export function anyMaterialText(strings: Strings, options: readonly MaterialOption[]): string {
  const scarce = options.filter((o) => o.scarce === true);
  const named = options.filter((o) => o.byName === true).map((o) => o.name);
  if (named.length > 0) {
    const rest = scarce.length === 0 ? [] : [scarce.length === 1 ? scarce[0]?.name ?? '' : strings.get('ui.orders.the_scarce')];
    return strings.get('ui.orders.any_material_but', { material: listText(strings, [...named, ...rest], 'and') });
  }
  if (scarce.length === 0) return strings.get('ui.orders.any_material');
  return scarce.length === 1 ? strings.get('ui.orders.any_material_but', { material: scarce[0]?.name ?? '' }) : strings.get('ui.orders.any_material_but_scarce');
}
