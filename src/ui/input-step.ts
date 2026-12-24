/**
 * Where a good the hall lacks comes from, one step back (`ui-screens/panels.md` § Add order): the
 * recipe that makes it and where, or, of a good no recipe makes, the butcher, the mine, the hunt or
 * the trader it comes from. Add order says it of a recipe's missing input and an idea's page (10 §
 * Inspiration) of what the idea is short of, in the same words.
 */

import type { WorkOrder } from '@core/components';
import type { ItemsReader } from '@systems/items';
import { leaveNamed, recipeInputFilter, type RecipeRow, type WorkshopsReader } from '@systems/workshops';
import { itemName, matchName, materialItemName, studyHostOf, whereMade, withArticle, type MessageEnv } from './messages';

/** What a step is asked of: the alternatives of the good (item ids), its material where only one will do, and the recipe that lacks it. */
export interface StepOf { readonly parts: readonly string[]; readonly material?: string; readonly forRecipe?: string }

/** `made`: a recipe makes it ("render fat at a kitchen"); else where it comes from ("from butchering"). */
export interface InputStep { readonly made: boolean; readonly text: string }

interface Named { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string }

const NO_ORDER: WorkOrder = { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null };

/** Where a raw good comes from, by the item ids that will do: null for one the strings do not name, and for several that come from different places. */
function sourceText(env: MessageEnv, parts: readonly string[]): string | null {
  const told = new Set(parts.map((id) => `ui.orders.pick.source.${id}`).filter((key) => env.strings.has(key)).map((key) => env.strings.get(key)));
  return told.size === 1 ? [...told][0] as string : null;
}

/** Whether a recipe makes one of the items, in the material when one is asked for; melting down is no way to come by a metal. */
function makes(recipe: RecipeRow, { parts, material }: StepOf): boolean {
  return recipe.outputs.some((o) => {
    if (!parts.includes(o.item)) return false;
    if (material === undefined) return true;
    if ('fixed' in o.material) return o.material.fixed === material;
    if ('alloy' in o.material) return o.material.alloy === material;
    const input = 'from' in o.material ? recipe.inputs[o.material.index] : undefined;
    return input !== undefined && input.flagged === undefined;
  });
}

/** One step back from a good that is missing; null when no recipe makes it and nothing says where it comes from. */
export function inputStep(env: MessageEnv, of: StepOf): InputStep | null {
  const { registry, readers, strings: s } = env;
  const { parts } = of;
  const reader = readers.has('12') ? readers.of<WorkshopsReader>('12') : null;
  const table = registry.table<RecipeRow>('recipes');
  const makers = table.ids().filter((id) => id !== of.forRecipe).map((id) => table.byId(id)).filter((r): r is RecipeRow => r !== undefined && makes(r, of))
    .map((r) => reader?.recipe(r.id))
    .filter((r): r is RecipeRow => r !== undefined && (reader?.recipesFor(r.workshop).some((allowed) => allowed.id === r.id) ?? false));
  if (makers.length === 0) {
    const from = sourceText(env, parts);
    return from === null ? null : { made: false, text: from };
  }
  if (makers.length > 1) {
    const where = whereMade(registry, parts, s, readers);
    return where === '' ? null : { made: true, text: s.get('ui.orders.pick.made_at', { where }) };
  }
  const maker = makers[0] as RecipeRow;
  const workshop = (registry.table<Named>('buildings').byId(maker.workshop)?.name ?? maker.workshop.replace(/_/g, ' ')).toLowerCase();
  // 12 § Studies: a workshop the fortress has not worked out says where it is worked out.
  const host = studyHostOf(registry, readers, maker.workshop, s);
  const where = host === null ? withArticle(s, workshop) : s.get('ui.study.worked_out_at', { workshop: withArticle(s, workshop), host });
  // A recipe named for what it makes ("Totem") is no verb: "made at a craftsdwarf's workshop".
  const thing = parts.some((id) => [1, 2].some((n) => itemName(registry, s, id, n) === maker.name.toLowerCase()));
  const recipe = thing ? s.get('ui.orders.pick.made') : maker.name.charAt(0).toLowerCase() + maker.name.slice(1);
  const needs = makerNeeds(env, maker);
  return { made: true, text: needs.length === 0 ? s.get('ui.orders.pick.make_at', { recipe, where })
    : s.get('ui.orders.pick.make_at_needs', { recipe, where, needs: needs.join(s.get('ui.orders.pick.and')) }) };
}

/** What the maker's own inputs lack, as the whim's "at hand" counts stock: the units in stock (available), of what the recipe takes. */
function makerNeeds(env: MessageEnv, maker: RecipeRow): string[] {
  const { registry, strings: s } = env;
  if (!env.readers.has('13')) return [];
  const items = env.readers.of<ItemsReader>('13');
  const itemTable = registry.table<Named>('items');
  const materials = registry.table<Named>('materials');
  return maker.inputs.filter((input) => input.match.split('|').some((part) => itemTable.has(part)) &&
    items.countAvailable(leaveNamed(items, maker, input, recipeInputFilter(registry, input, NO_ORDER))) < input.count,
  ).map((input) => {
    const one = input.match.split('|');
    const id = one[0] as string;
    const row = one.length > 1 ? undefined : itemTable.byId(id);
    const material = input.material === undefined || !materials.has(input.material) ? undefined : materials.byId(input.material)?.name;
    const item = one.length > 1 ? matchName(registry, input.match, 1, s) : material === undefined || row === undefined ? itemName(registry, s, id) : materialItemName(material, row).toLowerCase();
    const from = sourceText(env, one);
    return from === null ? item : s.get('ui.orders.pick.from', { item, source: from });
  });
}
