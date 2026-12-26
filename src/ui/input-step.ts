/**
 * Where a good the hall lacks comes from, one step back (`ui-screens/panels.md` § Add order): the
 * recipe that makes it and where, or, of a good no recipe makes, the butcher, the mine, the hunt or
 * the trader it comes from. Add order says it of a recipe's missing input and an idea's page (10 §
 * Inspiration) of what the idea is short of, in the same words.
 */

import type { WorkOrder } from '@core/components';
import { siteWoods } from '@systems/embark/site';
import type { ItemsReader } from '@systems/items';
import type { TerrainReader } from '@systems/terrain/reader';
import { everBrings, TRADE_CIVS, type TradeReader } from '@systems/trade';
import { leaveNamed, recipeInputFilter, type RecipeRow, type WorkshopsReader } from '@systems/workshops';
import { itemName, listText, matchName, materialItemName, studyHostOf, whereMade, withArticle, type MessageEnv } from './messages';

/** What a step is asked of: the alternatives of the good (item ids), its material where only one will do, and the recipe that lacks it. */
export interface StepOf { readonly parts: readonly string[]; readonly material?: string; readonly forRecipe?: string }

/** `made`: a recipe makes it ("render fat at a kitchen"); else where it comes from ("from butchering"). */
export interface InputStep { readonly made: boolean; readonly text: string }

interface Named { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string }

const NO_ORDER: WorkOrder = { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null };

/** The peoples whose caravans may bring one of the items, in the material when one is asked for: "from the Hillfolk: ask for it in [c]"; '' for none. */
function bringersText(env: MessageEnv, { parts, material }: StepOf): string {
  const { registry, readers, strings: s } = env;
  if (!readers.has('20')) return '';
  const trade = readers.of<TradeReader>('20');
  const peoples = TRADE_CIVS.filter((civ) => parts.some((item) => everBrings(registry, civ, trade.reputation(civ), item, material)))
    .map((civ) => registry.table<Named>('civilizations').byId(civ)?.name ?? civ);
  return peoples.length === 0 ? '' : s.get('ui.orders.pick.from_people', { peoples: listText(s, peoples, 'and') });
}

/** Where a log comes from on this site: a tree of its wood that may stand here, else the caverns' trees and the peoples that bring it, else nowhere. */
function logText(env: MessageEnv, material: string | undefined): string {
  const { registry, readers, strings: s } = env;
  const spec = readers.has('03') ? readers.of<TerrainReader>('03').spec() : null;
  const woods = spec === null ? null : siteWoods(spec, registry);
  const stands = (set: ReadonlySet<string>): boolean => (material === undefined ? set.size > 0 : set.has(material));
  if (woods === null || stands(woods.surface)) return s.get('ui.orders.pick.source.log');
  const from = [stands(woods.caverns) ? s.get('ui.orders.pick.log_caverns') : '', bringersText(env, { parts: ['log'], ...(material === undefined ? {} : { material }) })].filter((text) => text !== '');
  if (from.length === 0) return s.get('ui.orders.pick.log_nowhere');
  return from.reduce((step, next) => s.get('ui.orders.pick.or_from', { step, from: next }));
}

/** Where a raw good comes from, by the item ids that will do: null for one the strings do not name, and for several that come from different places. */
function sourceText(env: MessageEnv, parts: readonly string[], material?: string): string | null {
  if (parts.length === 1 && parts[0] === 'log') return logText(env, material);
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

/**
 * One step back from a good that is missing; null when no recipe makes it and nothing says where it
 * comes from. A good asked for in one material names the peoples that bring it too: a seam or a herd
 * of it may not be here, and the step does not know.
 */
export function inputStep(env: MessageEnv, of: StepOf): InputStep | null {
  const step = ownStep(env, of);
  if (of.material === undefined || of.parts.includes('log')) return step;
  const from = bringersText(env, of);
  if (from === '') return step;
  return step === null ? { made: false, text: from } : { made: step.made, text: env.strings.get('ui.orders.pick.or_from', { step: step.text, from }) };
}

/** How the fortress itself comes by it. */
function ownStep(env: MessageEnv, of: StepOf): InputStep | null {
  const { registry, readers, strings: s } = env;
  const { parts } = of;
  const reader = readers.has('12') ? readers.of<WorkshopsReader>('12') : null;
  const table = registry.table<RecipeRow>('recipes');
  const able = table.ids().filter((id) => id !== of.forRecipe).map((id) => table.byId(id)).filter((r): r is RecipeRow => r !== undefined && makes(r, of))
    .map((r) => reader?.recipe(r.id))
    .filter((r): r is RecipeRow => r !== undefined && (reader?.recipesFor(r.workshop).some((allowed) => allowed.id === r.id) ?? false));
  // T-1677: glass is melted at the kiln, whatever else may pass its input's material on to a block.
  const own = of.material === undefined ? [] : able.filter((r) => r.outputs.some((o) => of.parts.includes(o.item) && !('from' in o.material)));
  const makers = own.length > 0 ? own : able;
  if (makers.length === 0) {
    const from = sourceText(env, parts, of.material);
    return from === null ? null : { made: false, text: from };
  }
  if (makers.length > 1) {
    const where = whereMade(registry, parts, s, readers, own.length > 0 ? own.map((r) => r.workshop) : undefined);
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
    const from = sourceText(env, one, material === undefined ? undefined : input.material);
    return from === null ? item : s.get('ui.orders.pick.from', { item, source: from });
  });
}
