/** The price asked for one of the held (`ui-screens/panels.md` § Our raids, *Held*): what it is, what the hall has of it, and what makes the rest. */

import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items/reader';
import type { HeldDwarf } from '@systems/sorties';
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

interface MakingRow {
  readonly id: string;
  readonly outputs: readonly { readonly item: string; readonly count: number; readonly material: { readonly fixed?: string; readonly from?: string; readonly stage?: string; readonly plantDrink?: boolean } }[];
}

/** The first recipe that makes a good of a material, and the choice of its material that does. */
function making(ctx: Pick<PanelContext, 'registry'>, good: string, material: string, units: number): Price['order'] {
  const materials = ctx.registry.table<{ id: string; nextStage?: string }>('materials').rows;
  // A retired row leaves a hole.
  for (const row of ctx.registry.table<MakingRow>('recipes').rows as readonly (MakingRow | undefined)[]) {
    const out = row?.outputs.find((o) => o.item === good);
    if (row === undefined || out === undefined || (out.material.fixed !== undefined && out.material.fixed !== material)) continue;
    const from = out.material.fixed !== undefined ? '' : out.material.stage === 'next' ? materials.find((m) => (m as typeof m | undefined)?.nextStage === material)?.id : material;
    if (from !== undefined) return { recipeId: row.id, quantity: Math.ceil(units / out.count), material: from };
  }
  return undefined;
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
