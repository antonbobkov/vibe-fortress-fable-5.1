/**
 * The goods the Depot panel offers to send, a digit key each (`panels.md` § Depot): what a hall makes
 * to sell, by kind, the kind worth most first.
 */
import { ItemFlag } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs/reader';
import type { TradeReader } from '@systems/trade';
import { DEPOT_OFFERS, DEPOT_OFFER_CATEGORIES, DEPOT_OFFER_DAYS, DEPOT_OFFER_MIN_VALUE } from './constants';
import { drinkFor, foodFor } from './larder-days';
import { foodInStock, materialItemName } from './messages';
import { whileWorldStands, type PanelContext } from './panels/context';

/** One kind of goods on offer: its stacks, the lowest id first. */
export interface DepotOffer {
  readonly ids: readonly EntityId[];
  readonly name: string;
  readonly count: number;
  readonly value: number;
}

type ItemRow = { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string };

/** What never goes to the depot: a merchant's, a dwarf's own, installed, forbidden, or there already. */
export const NOT_FOR_DEPOT = ItemFlag.Merchant | ItemFlag.Owned | ItemFlag.Installed | ItemFlag.Forbidden | ItemFlag.AtDepot;

const under = (category: string, node: string): boolean => category === node || category.startsWith(`${node}/`);

/** The units of food (`edible`) or drink the hall keeps for itself: `DEPOT_OFFER_DAYS` days of its eating or drinking. */
function spare(ctx: PanelContext, items: ItemsReader, drink: boolean): number {
  const mouths = ctx.readers.has('10') ? ctx.readers.of<{ population(): number }>('10').population() : 0;
  return drink
    ? items.countAvailable({ category: 'drink' }) - drinkFor(ctx.readers, mouths, DEPOT_OFFER_DAYS)
    : foodInStock(ctx) - foodFor(ctx.readers, mouths, DEPOT_OFFER_DAYS);
}

function work(ctx: PanelContext): readonly DepotOffer[] {
  const { readers } = ctx;
  if (!readers.has('13') || !readers.has('20') || !readers.has('11')) return [];
  const registry: Registry = ctx.registry;
  const items = readers.of<ItemsReader>('13');
  const trade = readers.of<TradeReader>('20');
  const jobs = readers.of<JobsReader>('11');
  const civ = trade.activeCaravan()?.civ;
  const table = registry.table<ItemRow>('items');
  const left = { food: spare(ctx, items, false), drink: spare(ctx, items, true) };
  const kinds = new Map<string, { type: number; materials: Set<number>; ids: EntityId[]; count: number; value: number; larder: 'food' | 'drink' | null }>();
  table.ids().forEach((id) => {
    const type = table.index(id);
    const category = table.byIndex(type)?.category ?? '';
    if (!DEPOT_OFFER_CATEGORIES.some((node) => under(category, node))) return;
    const larder = under(category, 'drink') ? 'drink' : under(category, 'food') ? 'food' : null;
    for (const item of items.ofTypes([type])) {
      const rec = items.get(item);
      if (rec === undefined || rec.carriedBy !== 0 || (rec.flags & NOT_FOR_DEPOT) !== 0 || rec.art !== undefined || rec.rotStage >= 1) continue;
      if (jobs.stateByKey(`depot:${item}`) !== null || (civ !== undefined && trade.dislikes(civ, item))) continue;
      // Food and drink are named by what they are of; crafts of any stone are one kind.
      const key = larder === null ? `${type}` : `${type}:${rec.material}`;
      let kind = kinds.get(key);
      if (kind === undefined) kinds.set(key, kind = { type, materials: new Set(), ids: [], count: 0, value: 0, larder });
      kind.ids.push(item);
      kind.materials.add(rec.material);
      kind.count += rec.count;
      kind.value += civ === undefined ? items.value(item) : trade.valuation(civ, item);
    }
  });
  const out: DepotOffer[] = [];
  for (const kind of [...kinds.values()].sort((a, b) => b.value - a.value || a.type - b.type)) {
    let { ids, count, value } = kind;
    if (kind.larder !== null) {
      // Only what the hall does not need itself, whole stacks.
      ids = [];
      count = 0;
      value = 0;
      for (const id of kind.ids.sort((a, b) => a - b)) {
        const n = items.get(id)?.count ?? 0;
        if (n > left[kind.larder]) continue;
        left[kind.larder] -= n;
        ids.push(id);
        count += n;
        value += civ === undefined ? items.value(id) : trade.valuation(civ, id);
      }
    }
    if (value < DEPOT_OFFER_MIN_VALUE) continue;
    const row = table.byIndex(kind.type) as ItemRow;
    const material = kind.materials.size > 1 ? '' : registry.table<{ id: string; name: string }>('materials').byIndex([...kind.materials][0] ?? 0)?.name ?? '';
    out.push({ ids: [...ids].sort((a, b) => a - b), name: materialItemName(material, row, count), count, value });
  }
  return out.sort((a, b) => b.value - a.value).slice(0, DEPOT_OFFERS);
}

/** What the hall has to send to a depot now, at most `DEPOT_OFFERS` kinds, worth most first. */
export function depotOffers(ctx: PanelContext): readonly DepotOffer[] {
  return whileWorldStands(ctx, 'depot-offers', () => work(ctx));
}
