/**
 * The goods the Depot panel offers to send, a digit key each (`panels.md` § Depot): what a hall makes
 * to sell, by kind, the kind worth most first, and never what the hall needs itself.
 */
import { ItemFlag, type Item } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { keptDressings } from '@systems/health/supplies';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs/reader';
import type { TradeReader } from '@systems/trade';
import { DAYS_PER_SEASON } from '@core/constants';
import { dayOfSeasonOf, seasonOf } from '@core/calendar';
import { DEPOT_OFFERS, DEPOT_OFFER_CATEGORIES, DEPOT_OFFER_DAYS, DEPOT_OFFER_DRESSINGS_PER_DWARF, DEPOT_OFFER_MIN_VALUE } from './constants';
import { goodsAsked, type GoodsAsked } from './goods-asked';
import { drinkFor, foodFor } from './larder-days';
import { foodInStock, materialItemName } from './messages';
import { whileWorldStands, type PanelContext } from './panels/context';

/** One kind of goods on offer: its stacks, the lowest id first. */
export interface DepotOffer {
  /** Its kind: the item type, and for food and drink the material. */
  readonly kind: string;
  readonly ids: readonly EntityId[];
  readonly name: string;
  readonly count: number;
  readonly value: number;
}

interface ItemRow { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string; readonly edible?: boolean }

/** What never goes to the depot: a merchant's, a dwarf's own, installed, forbidden, or there already. */
export const NOT_FOR_DEPOT = ItemFlag.Merchant | ItemFlag.Owned | ItemFlag.Installed | ItemFlag.Forbidden | ItemFlag.AtDepot;

const under = (category: string, node: string): boolean => category === node || category.startsWith(`${node}/`);

const CLOTH = 'textile/cloth';
const BANDAGE = 'medical/bandage';

/** What these counts read of the hall: a panel's context, or the trade screen's. */
type Hall = Pick<PanelContext, 'readers' | 'registry' | 'strings'>;

const dwarves = (ctx: Pick<PanelContext, 'readers'>): number => (ctx.readers.has('10') ? ctx.readers.of<{ population(): number }>('10').population() : 0);

/** The bandages and cloth the hall keeps for wounds: one a dwarf (`DEPOT_OFFER_DRESSINGS_PER_DWARF`), and no fewer than its hospitals keep. */
export function dressingsKept(ctx: Pick<PanelContext, 'readers'>): number {
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  return Math.max(keptDressings(buildings), dwarves(ctx) * DEPOT_OFFER_DRESSINGS_PER_DWARF);
}

/** Some of the hall's goods of which only what is `left` may go: a stack goes when every hold on it has that many units over. */
interface Hold {
  /** Why it is kept, for the trade screen's line (`ui.trade.kept.<why>`). */
  readonly why: 'food' | 'cloth' | 'asked';
  readonly on: (rec: Item, row: ItemRow, id: EntityId) => boolean;
  left: number;
}

function holdsOf(ctx: Hall, items: ItemsReader, asked: readonly GoodsAsked[], days: number): Hold[] {
  const { readers } = ctx;
  const mouths = dwarves(ctx);
  const cloth = ctx.registry.table<ItemRow>('items');
  const dressed = items.countAvailable({ category: BANDAGE }) + items.countAvailable({ category: CLOTH });
  // 10 § The midwinter feast, What it takes: the good meals and the drink of a feast to come, a Thane's supper too.
  const supper = readers.has('10') ? readers.of<Partial<DwarvesReader>>('10').setAside?.() ?? null : null;
  // What waits for cloth waits beside the wounds.
  const clothAsked = asked.filter((a) => a.type !== undefined && a.material === undefined && cloth.byIndex(a.type)?.category === CLOTH).reduce((n, a) => n + a.count, 0);
  return [
    { why: 'food', on: (_rec, row) => under(row.category ?? '', 'food'), left: foodInStock(ctx) - foodFor(mouths, days) },
    { why: 'food', on: (_rec, row) => row.category === 'drink', left: items.countAvailable({ category: 'drink' }) - drinkFor(mouths, days) - (supper?.ale ?? 0) },
    { why: 'cloth', on: (_rec, row) => row.category === CLOTH || row.category === BANDAGE, left: dressed - dressingsKept(ctx) - clothAsked },
    ...(supper === null ? [] : [{ why: 'food' as const, on: (_rec: Item, _row: ItemRow, id: EntityId) => supper.ids.has(id), left: supper.spare }]),
    ...asked.map((a): Hold => ({
      why: 'asked',
      on: (rec) => (a.type === undefined || rec.type === a.type) && (a.material === undefined || rec.material === a.material)
        && (a.minQuality === undefined || (items.def(rec.type)?.quality === true && rec.quality >= a.minQuality)),
      left: items.countAvailable({ ...(a.type === undefined ? {} : { type: a.type }), ...(a.material === undefined ? {} : { materialId: a.material }), ...(a.minQuality === undefined ? {} : { minQuality: a.minQuality }) }) - a.count,
    })),
  ];
}

function work(ctx: PanelContext): readonly DepotOffer[] {
  const { readers } = ctx;
  if (!readers.has('13') || !readers.has('20') || !readers.has('11')) return [];
  const registry: Registry = ctx.registry;
  const items = readers.of<ItemsReader>('13');
  const trade = readers.of<TradeReader>('20');
  const jobs = readers.of<JobsReader>('11');
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const civ = trade.activeCaravan()?.civ;
  const table = registry.table<ItemRow>('items');
  const holds = holdsOf(ctx, items, goodsAsked(ctx), DEPOT_OFFER_DAYS);
  // What is marked for the depot and not fetched yet still counts in the stores: it is as good as gone.
  for (const job of jobs.list()) {
    if (!job.key.startsWith('depot:')) continue;
    const rec = items.get(job.target.ref);
    const row = rec === undefined ? undefined : table.byIndex(rec.type);
    if (rec === undefined || row === undefined || rec.carriedBy !== 0 || (rec.flags & (NOT_FOR_DEPOT | ItemFlag.Reserved)) !== 0) continue;
    for (const hold of holds) if (hold.on(rec, row, job.target.ref)) hold.left -= rec.count;
  }
  const inHospital = (id: EntityId): boolean => buildings !== null && items.tileOf(id) >= 0 && buildings.zonesAt(items.tileOf(id)).some((zone) => buildings.zone(zone)?.type === 'hospital');
  const kinds = new Map<string, { type: number; materials: Set<number>; ids: EntityId[]; value: number }>();
  table.ids().forEach((id) => {
    const type = table.index(id);
    const category = table.byIndex(type)?.category ?? '';
    if (!DEPOT_OFFER_CATEGORIES.some((node) => under(category, node))) return;
    const larder = under(category, 'drink') || under(category, 'food');
    for (const item of items.ofTypes([type])) {
      const rec = items.get(item);
      if (rec === undefined || rec.carriedBy !== 0 || (rec.flags & NOT_FOR_DEPOT) !== 0 || rec.art !== undefined || rec.rotStage >= 1) continue;
      if (jobs.stateByKey(`depot:${item}`) !== null || (civ !== undefined && trade.dislikes(civ, item))) continue;
      // The hospital's own cloth stays in its chest.
      if (category === CLOTH && inHospital(item)) continue;
      // Food and drink are named by what they are of; crafts of any stone are one kind.
      const key = larder ? `${type}:${rec.material}` : `${type}`;
      let kind = kinds.get(key);
      if (kind === undefined) kinds.set(key, kind = { type, materials: new Set(), ids: [], value: 0 });
      kind.ids.push(item);
      kind.value += civ === undefined ? items.value(item) : trade.valuation(civ, item);
    }
  });
  const out: DepotOffer[] = [];
  for (const [name, kind] of [...kinds].sort(([, a], [, b]) => b.value - a.value || a.type - b.type)) {
    const row = table.byIndex(kind.type) as ItemRow;
    // Only what the hall does not need itself, whole stacks.
    const ids: EntityId[] = [];
    let count = 0;
    let value = 0;
    for (const id of kind.ids.sort((a, b) => a - b)) {
      const rec = items.get(id) as Item;
      const on = holds.filter((hold) => hold.on(rec, row, id));
      // A stack that some job has in hand is in no count of what is left.
      if (on.length > 0 && (rec.flags & ItemFlag.Reserved) !== 0) continue;
      if (on.some((hold) => rec.count > hold.left)) continue;
      for (const hold of on) hold.left -= rec.count;
      ids.push(id);
      kind.materials.add(rec.material);
      count += rec.count;
      value += civ === undefined ? items.value(id) : trade.valuation(civ, id);
    }
    if (value < DEPOT_OFFER_MIN_VALUE) continue;
    const material = kind.materials.size > 1 ? '' : registry.table<{ id: string; name: string }>('materials').byIndex([...kind.materials][0] ?? 0)?.name ?? '';
    out.push({ kind: name, ids, name: materialItemName(material, row, count), count, value });
  }
  return out.sort((a, b) => b.value - a.value);
}

/** Of the goods at the depot, what may be sold without the hall missing it ({@link spareAtDepot}). */
export interface Spare {
  /** The units of each stack that may go; a stack of which nothing may is not in it. */
  readonly units: ReadonlyMap<EntityId, number>;
  /** Why some were left out. */
  readonly kept: ReadonlySet<Hold['why']>;
}

/**
 * Of `ids`, goods that lie at the depot, what the hall can spare, the dearest first: the food and drink its stores lack
 * for a season, and in Autumn until the end of Winter, its dressings for wounds and what something in it waits for
 * ({@link goodsAsked}) stay out. A container goes with all it holds, or not at all.
 */
export function spareAtDepot(ctx: Hall, ids: readonly EntityId[], worth: (id: EntityId) => number): Spare {
  const items = ctx.readers.of<ItemsReader>('13');
  const table = ctx.registry.table<ItemRow>('items');
  const { tick } = ctx.readers.calendar;
  const winter = seasonOf(tick) < 2 ? 0 : (4 - seasonOf(tick)) * DAYS_PER_SEASON - dayOfSeasonOf(tick);
  const goods = ids.flatMap((id) => {
    const inside = items.inContainer(id);
    const parts = [id, ...inside].flatMap((part) => { const rec = items.get(part); const row = rec === undefined ? undefined : table.byIndex(rec.type); return rec === undefined || row === undefined ? [] : [{ id: part, rec, row }]; });
    return parts.length === 0 ? [] : [{ id, count: items.get(id)?.count ?? 0, whole: inside.length > 0, parts }];
  });
  const types = [...new Set(goods.flatMap((g) => g.parts.map((p) => p.rec.type)))];
  // The holds count the stores, which goods at a depot are no part of.
  const holds = types.length === 0 ? [] : holdsOf(ctx, items, goodsAsked(ctx, types), Math.max(DEPOT_OFFER_DAYS, winter));
  for (const good of goods) for (const part of good.parts) for (const hold of holds) if (hold.on(part.rec, part.row, part.id)) hold.left += part.rec.count;
  const units = new Map<EntityId, number>();
  const kept = new Set<Hold['why']>();
  for (const good of goods.sort((a, b) => worth(b.id) / Math.max(1, b.count) - worth(a.id) / Math.max(1, a.count) || a.id - b.id)) {
    const on = good.parts.flatMap((part) => holds.filter((hold) => hold.on(part.rec, part.row, part.id)).map((hold) => ({ hold, n: part.rec.count })));
    const room = Math.min(good.count, ...on.map(({ hold, n }) => (good.whole ? (hold.left >= n ? good.count : 0) : Math.max(0, Math.floor(hold.left)))));
    if (room < good.count) for (const { hold, n } of on) if (hold.left < n) kept.add(hold.why);
    if (room <= 0) continue;
    for (const { hold, n } of on) hold.left -= good.whole ? n : room;
    units.set(good.id, room);
  }
  return { units, kept };
}

/** All the kinds the hall has to send to a depot now, worth most first. */
function depotKinds(ctx: PanelContext): readonly DepotOffer[] {
  return whileWorldStands(ctx, 'depot-offers', () => work(ctx));
}

/** What the hall has to send to a depot now, at most `DEPOT_OFFERS` kinds, worth most first. */
export function depotOffers(ctx: PanelContext): readonly DepotOffer[] {
  return depotKinds(ctx).slice(0, DEPOT_OFFERS);
}

/** A digit of the Depot panel: the kind it stands for, and what there is of it to send now, null for nothing. */
export interface OfferSlot {
  readonly kind: string;
  /** What it was called when there was some. */
  readonly name: string;
  readonly offer: DepotOffer | null;
}

/**
 * The digits of the Depot panel, which stay with their kinds while it is open: `before` as they stand, each with
 * what there is of its kind now, and new kinds after them while there are digits. A kind that is sent leaves its
 * digit empty, so the same key pressed again never sends another.
 */
export function offerSlots(ctx: PanelContext, before: readonly OfferSlot[]): OfferSlot[] {
  const now = new Map(depotKinds(ctx).map((offer) => [offer.kind, offer]));
  const slots = before.map((slot): OfferSlot => {
    const offer = now.get(slot.kind) ?? null;
    return { kind: slot.kind, name: offer?.name ?? slot.name, offer };
  });
  const held = new Set(before.map((slot) => slot.kind));
  for (const offer of now.values()) {
    if (slots.length >= DEPOT_OFFERS) break;
    if (!held.has(offer.kind)) slots.push({ kind: offer.kind, name: offer.name, offer });
  }
  return slots;
}
