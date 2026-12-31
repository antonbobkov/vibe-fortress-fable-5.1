/** The price asked for one of the held (`ui-screens/panels.md` § Our raids, *Held*): what it is, what the hall has of it, and what makes the rest. */

import type { EntityId } from '@core/types';
import type { WorkOrder } from '@core/components';
import { type ItemsReader, leaveByName } from '@systems/items';
import type { HeldDwarf } from '@systems/sorties';
import { brewByMaterial, recipeInputFilter, type RecipeRow } from '@systems/workshops';
import { orderMaterials } from '../order-materials';
import type { PanelContext } from '../panels/context';
import { placeGoodText } from '../place-lines';

export interface Price {
  readonly id: EntityId;
  /** "50 linen cloth". */
  readonly goods: string;
  readonly has: number;
  /** Units the hall lacks. */
  readonly short: number;
  /** "4 linen cloth"; `''` while nothing is short. */
  readonly missing: string;
  /** The order that makes what is short, where a workshop makes it. */
  readonly order?: { readonly recipeId: string; readonly quantity: number; readonly material: string };
}

/** The choice of an order's material with which the recipe makes a good of `material`: '' where it makes no other, undefined where it never does. */
function choiceFor(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>, recipe: RecipeRow, good: string, material: string): string | undefined {
  const { registry } = ctx;
  // What comes only now and then (the silver in galena) is no way to so many.
  const rule = recipe.outputs.find((o) => o.item === good && o.permille === undefined)?.material;
  if (rule === undefined) return undefined;
  if ('fixed' in rule) return rule.fixed === material ? '' : undefined;
  if ('alloy' in rule) return rule.alloy === material ? '' : undefined;
  const makes = (id: string): boolean => ('plantDrink' in rule ? brewByMaterial(registry).get(id) === material
    : rule.stage === 'next' ? registry.table<{ id: string; nextStage?: string }>('materials').byId(id)?.nextStage === material : id === material);
  // What the store has most of, of all that can be made into it.
  const from = orderMaterials(ctx, recipe).filter((o) => registry.table('materials').has(o.id) && makes(o.id));
  return from.sort((x, y) => (y.have ?? 0) - (x.have ?? 0))[0]?.id;
}

/** The recipe that makes a good of a material, and the choice of its material that does: the first the store has the makings of, else the first. */
function making(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>, good: string, material: string, units: number): Price['order'] {
  const items = ctx.readers.of<ItemsReader>('13');
  const ways: { readonly order: NonNullable<Price['order']>; readonly stocked: boolean }[] = [];
  // A retired row leaves a hole.
  for (const row of ctx.registry.table<RecipeRow>('recipes').rows as readonly (RecipeRow | undefined)[]) {
    const choice = row === undefined ? undefined : choiceFor(ctx, row, good, material);
    if (row === undefined || choice === undefined) continue;
    const order: WorkOrder = { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: choice === '' ? null : choice };
    // The choice binds the input the good takes its material from, the others take what they take (12 § Work orders).
    const rule = row.outputs[0]?.material;
    const bound = rule !== undefined && 'from' in rule ? rule.index : 0;
    ways.push({ order: { recipeId: row.id, quantity: Math.ceil(units / (row.outputs.find((o) => o.item === good)?.count ?? 1)), material: choice },
      stocked: row.inputs.every((input, k) => items.countAvailable(leaveByName(ctx.registry, items, recipeInputFilter(ctx.registry, input, k === bound ? order : { ...order, materialFilter: null }))) >= input.count) });
  }
  return (ways.find((w) => w.stocked) ?? ways[0])?.order;
}

/** The price asked for him; undefined while none is, or once it is paid. */
export function priceOf(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>, held: HeldDwarf): Price | undefined {
  if (held.ransom === undefined || held.due !== undefined) return undefined;
  const { readers, registry, strings } = ctx;
  const { good, material, count } = held.ransom;
  const has = readers.of<ItemsReader>('13').countAvailable({ type: registry.table('items').index(good), materialId: registry.table('materials').index(material) });
  const short = Math.max(0, count - has);
  const words = (n: number): string => placeGoodText(strings, registry, { what: 'item', good, material, count: n }, true);
  const order = short === 0 ? undefined : making(ctx, good, material, short);
  return { id: held.id, goods: words(count), has, short, missing: short === 0 ? '' : words(short), ...(order === undefined ? {} : { order }) };
}
