/** Caravan cargo from the authored `caravanGoods` table. */
import { BLASTING_OIL_ITEM, OIL_CARAVAN_PERMILLE, OIL_FROM_YEAR, OIL_WAGON_LOST_PERMILLE, CARAVAN_BUNDLE_UNITS, CARAVAN_GOOD_VALUE_MIN, CARAVAN_VALUE_BASE, CARAVAN_VALUE_PER_RENOWN, CARAVAN_VALUE_PER_REP, DEEPSILVER_SALE_REP, NEVER_SOLD_ITEMS, NEVER_SOLD_MATERIALS, RARE_GOODS_REP, REQUEST_LOTS_MAX, REQUEST_MISREAD_PERMILLE, REQUEST_SHARE } from './constants';
import type { TradeRequest } from './state';
import type { Civ } from '@core/types';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import { itemValue } from '@systems/items/value';
import { beastValue, merchantPrice } from './valuation';

/** The Hillfolk's honey sundries entry, offered only when the Wildwood is the farther home. */
const HILLFOLK_HONEY = 'honey';

interface MaterialChoice { material: string; weight: number }
export interface GoodsEntry {
  item: string | string[];
  materials: MaterialChoice[];
  count: [number, number];
  weight: number;
  rare?: boolean;
  /** Drawn outside the weighted pool, past the budget, on system 25's stream. */
  extra?: { permille: number; minReputation?: number };
  /** A sundries entry (`caravan-goods.md` § Sundries): raw materials in small lots. */
  sundries?: boolean;
  /** The container a lot comes in, `units` to a container (a sundries entry's "×10 in `bag`"). */
  container?: string;
  /** Units per drawn count, in place of `CARAVAN_BUNDLE_UNITS` (a sundries entry names its own). */
  units?: number;
  /** The biomes the entry is offered in ("Camels (in `desert`, …)"); absent means every site. */
  biomes?: string[];
}
interface CivGoods { civ: Civ; entries: GoodsEntry[] }
interface ItemRow { id: string; mult: number; quality: boolean; stack?: number; tags?: string[] }
interface MaterialRow { id: string; class: string; value: number }
interface SpeciesRow { id: string; value: number }

export interface PlannedGood {
  type: number; material: number; count: number; value: number; species?: number;
  container?: number;
  companion?: { type: number; material: number; count: number };
  /** An `extra` good: it comes on top of the budget and adds no pack animal. */
  extra?: true;
  /** Units to a container, when the entry names its own (a sundries entry). */
  units?: number;
  /** § Requests: brought by a trader who misread the order. */
  misread?: true;
}

/**
 * Never in any list or request (20 § Never sold): the item types and materials of the never-sold
 * list, and deepsilver below `DEEPSILVER_SALE_REP`.
 */
export function neverSold(itemType: string, material: string | undefined, reputation: number): boolean {
  if (NEVER_SOLD_ITEMS.includes(itemType)) return true;
  if (material === undefined) return false;
  if (material === 'deepsilver') return reputation < DEEPSILVER_SALE_REP;
  return NEVER_SOLD_MATERIALS.includes(material);
}

export function caravanBudget(renown: number, reputation: number): number {
  return Math.max(0, CARAVAN_VALUE_BASE + renown * CARAVAN_VALUE_PER_RENOWN + reputation * CARAVAN_VALUE_PER_REP);
}

function entriesFor(registry: Registry, civ: Civ): GoodsEntry[] {
  return (registry.derived<readonly CivGoods[]>('caravanGoods').find((row) => row.civ === civ)?.entries ?? []);
}

/** What the site's place in the world decides about a list (`caravan-goods.md`, Hillfolk sundries). */
export interface GoodsSite {
  /** The Wildwood's home is farther from the site than the Hillfolk's: the Hillfolk bring honey. */
  readonly wildwoodFarther?: boolean;
  /** The site's biome: an entry with `biomes` is offered only in one of them (the Hillfolk's camels). */
  readonly biome?: string;
}

export function eligibleGoodsEntries(registry: Registry, civ: Civ, reputation: number, site: GoodsSite = {}): GoodsEntry[] {
  return entriesFor(registry, civ).filter((entry) => {
    if (entry.materials.length === 1 && entry.materials[0]?.material === 'deepsilver') return reputation >= DEEPSILVER_SALE_REP;
    // "Honey (when the Wildwood's home is farther than the Hillfolk's)".
    if (civ === 'hillfolk' && entry.sundries === true && entry.item === HILLFOLK_HONEY) return site.wildwoodFarther === true;
    // "Camels (in `desert`, `badlands`, `savanna`)": only where the site's biome is one of them.
    if (entry.biomes !== undefined) return site.biome !== undefined && entry.biomes.includes(site.biome);
    return true;
  }).map((entry) => {
    const keys = Array.isArray(entry.item) ? entry.item : [entry.item];
    if (reputation < RARE_GOODS_REP) return entry;
    if (civ === 'mountainhome' && keys.includes('bar') && entry.materials.some((m) => m.material === 'steel')) {
      return { ...entry, materials: entry.materials.map((m) => m.material === 'steel' ? { ...m, weight: 30 } : m) };
    }
    if (civ === 'mountainhome' && keys.includes('helm')) return { ...entry, item: [...keys, 'breastplate'] };
    if (civ === 'mountainhome' && keys.includes('cut_gem')) return { ...entry, materials: [...entry.materials, { material: 'ruby', weight: 1 }, { material: 'sapphire', weight: 1 }] };
    if (civ === 'mountainhome' && keys.includes('dog')) return { ...entry, item: [...keys, 'cave_ox'] };
    if (civ === 'hillfolk' && keys.includes('easy_meal')) return { ...entry, item: [...keys, 'fine_meal'] };
    if (civ === 'hillfolk' && keys.includes('cow')) return { ...entry, item: [...keys, 'horse'] };
    if (civ === 'wildwood' && keys.includes('dog')) return { ...entry, item: [...keys, 'bear', 'lynx'] };
    return entry;
  });
}

function resolveType(registry: Registry, key: string, rng: RngStream): number {
  const types = registry.table<ItemRow>('items');
  if (types.has(key)) return types.index(key);
  const tagged = types.ids().filter((id) => types.byId(id)?.tags?.includes(key));
  return tagged.length > 0 ? types.index(rng.pick(tagged)) : 0;
}

function resolveMaterial(registry: Registry, key: string, reputation: number, rng: RngStream): number {
  const materials = registry.table<MaterialRow>('materials');
  if (materials.has(key)) return materials.index(key);
  // 20 § Never sold: a class pool (`metal` crafts) never draws a never-sold material (star steel).
  const byClass = materials.ids().filter((id) => materials.byId(id)?.class === key && (id !== 'deepsilver' || reputation >= DEEPSILVER_SALE_REP)
    && !NEVER_SOLD_MATERIALS.includes(id));
  return byClass.length > 0 ? materials.index(rng.pick(byClass)) : 0;
}

/** One lot of an entry, as a caravan of the people brings it; null when the tables hold nothing of the kind. */
export function drawGood(registry: Registry, entry: GoodsEntry, reputation: number, rng: RngStream, requested?: TradeRequest, exactly?: number): PlannedGood | null {
  const keys = Array.isArray(entry.item) ? entry.item : [entry.item];
  const packaged = entry.container !== undefined || keys.includes('drink') || keys.includes('seed') || keys.includes('flour');
  const units = (id: string): number => entry.units ?? CARAVAN_BUNDLE_UNITS[id] ?? 1;
  const paired = keys.includes('crossbow') || keys.includes('bandage');
  const key = requested?.itemType ?? (packaged || paired ? keys[0] as string : rng.pick(keys));
  if (!keys.includes(key)) return null;
  const species = registry.table<SpeciesRow>('creatures');
  if (species.has(key) && entry.materials.length === 0) {
    const cage = registry.table<ItemRow>('items').byId('cage');
    const pine = registry.table<MaterialRow>('materials').byId('pine');
    const kind = species.byId(key);
    if (!cage || !pine || !kind) return null;
    const count = (exactly ?? rng.int(entry.count[0], entry.count[1])) * units(key);
    return {
      type: registry.table('items').index('cage'), material: registry.table('materials').index('pine'),
      species: species.index(key), count,
      value: (kind.value + itemValue(pine.value, cage.mult, 1, cage.quality, 1)) * count,
    };
  }
  const type = resolveType(registry, key, rng);
  if (type === 0) return null;
  const materials = registry.table<MaterialRow>('materials');
  const materialKey = requested?.material ?? (key === 'bandage' ? 'flax_cloth' : entry.materials.length > 0
    ? rng.weighted(entry.materials.map((choice): readonly [string, number] => [choice.material, choice.weight]))
    : '');
  const material = materialKey ? resolveMaterial(registry, materialKey, reputation, rng) : 0;
  if (material === 0) return null;
  const row = registry.table<ItemRow>('items').byIndex(type);
  const mat = materials.byIndex(material);
  if (!row || !mat) return null;
  const count = (exactly ?? rng.int(entry.count[0], entry.count[1])) * units(key);
  let value = itemValue(mat.value, row.mult, 1, row.quality, count);
  const containerKey = entry.container ?? (packaged ? keys[1] : undefined);
  const container = containerKey ? registry.table('items').index(containerKey) : undefined;
  if (container) {
    const containerRow = registry.table<ItemRow>('items').byIndex(container);
    const pine = registry.table<MaterialRow>('materials').byId('pine');
    if (containerRow && pine) value += itemValue(pine.value, containerRow.mult, 1, containerRow.quality, Math.ceil(count / units(key)));
  }
  let companion: PlannedGood['companion'];
  if (paired) {
    const other = keys[1];
    if (other) {
      const otherType = registry.table('items').index(other);
      const otherMat = other === 'splint' ? registry.table('materials').index('pine') : material;
      const otherCount = other === 'bolt' ? 50 : count;
      companion = { type: otherType, material: otherMat, count: otherCount };
      const otherRow = registry.table<ItemRow>('items').byIndex(otherType);
      const otherMaterial = materials.byIndex(otherMat);
      if (otherRow && otherMaterial) value += itemValue(otherMaterial.value, otherRow.mult, 1, otherRow.quality, otherCount);
    }
  }
  // 20 § Party, Goods: a good worth nothing (sand, clay) counts `CARAVAN_GOOD_VALUE_MIN`
  // a unit in the draw and the requests; it stays worth nothing in the fortress and at the depot.
  if (value <= 0) value = count * CARAVAN_GOOD_VALUE_MIN;
  return { type, material, count, value, ...(container ? { container } : {}), ...(companion ? { companion } : {}), ...(entry.units !== undefined ? { units: entry.units } : {}) };
}

/** `caravan-goods.md`: what a beast a people sells was trained for. */
export function soldTrained(civ: Civ, species: string): 'none' | 'war' | 'hunting' {
  return civ !== 'wildwood' ? 'none' : species === 'bear' ? 'war' : species === 'dog' ? 'hunting' : 'none';
}

/**
 * § Requests: roughly what a request's good costs, for the requests panel ("anvil: about 270 ☼"):
 * the merchants' price (`MERCHANT_MARKUP`) of the smallest lot one draw brings (`count`, a bundle's
 * units for goods sold in bundles), common quality, the material the request names, else the
 * entry's likeliest material (the mean value of a class pool). Preference and scarcity are left out.
 * `null` when no entry sells it.
 */
export function requestEstimate(registry: Registry, civ: Civ, reputation: number, request: Pick<TradeRequest, 'itemType' | 'material'>, site: GoodsSite = {}): { count: number; price: number } | null {
  const entry = requestedEntry(eligibleGoodsEntries(registry, civ, reputation, site), { ...request, priority: 1 });
  if (entry === undefined) return null;
  const units = entry.units ?? CARAVAN_BUNDLE_UNITS[request.itemType] ?? 1;
  const count = (comesSingly(registry, entry, request.itemType) ? 1 : entry.count[0]) * units;
  const species = registry.table<SpeciesRow>('creatures').byId(request.itemType);
  const types = registry.table<ItemRow>('items');
  const materials = registry.table<MaterialRow>('materials');
  if (species !== undefined && entry.materials.length === 0) {
    const cage = types.byId('cage');
    const pine = materials.byId('pine');
    if (!cage || !pine) return null;
    return { count, price: Math.round(merchantPrice((beastValue(species.value, { trained: soldTrained(civ, request.itemType), juvenileUntil: 0 }, 0) + itemValue(pine.value, cage.mult, 1, cage.quality, 1)) * count)) };
  }
  const row = types.byId(request.itemType) ?? types.byId(types.ids().find((id) => types.byId(id)?.tags?.includes(request.itemType)) ?? '');
  if (row === undefined) return null;
  const likeliest = [...entry.materials].sort((a, b) => b.weight - a.weight)[0]?.material;
  const key = request.material ?? likeliest;
  if (key === undefined) return null;
  const pool = materials.has(key) ? [materials.byId(key) as MaterialRow]
    : materials.ids().filter((id) => materials.byId(id)?.class === key && !NEVER_SOLD_MATERIALS.includes(id) && (id !== 'deepsilver' || reputation >= DEEPSILVER_SALE_REP)).map((id) => materials.byId(id) as MaterialRow);
  if (pool.length === 0) return null;
  const value = pool.reduce((sum, mat) => sum + itemValue(mat.value, row.mult, 1, row.quality, count), 0) / pool.length;
  return { count, price: Math.round(merchantPrice(value)) };
}

/** § Requests: whether a thing asked for comes one by one (an animal, or an item that does not stack and is in no bundle), not in lots. */
function comesSingly(registry: Registry, entry: GoodsEntry, itemType: string): boolean {
  if (entry.materials.length === 0 && registry.table<SpeciesRow>('creatures').has(itemType)) return true;
  if ((entry.units ?? CARAVAN_BUNDLE_UNITS[itemType] ?? 1) !== 1 || entry.container !== undefined) return false;
  const types = registry.table<ItemRow>('items');
  const row = types.byId(itemType) ?? types.byId(types.ids().find((id) => types.byId(id)?.tags?.includes(itemType)) ?? '');
  return (row?.stack ?? 1) === 1;
}

/** The entry's goods: one item key or several. */
function keysOf(entry: GoodsEntry): string[] {
  return Array.isArray(entry.item) ? entry.item : [entry.item];
}

/**
 * The entry a request names (20 § Requests): one of the entry's items, and, when the request names a
 * material, preferably an entry whose material pool holds it; else the first entry of that item.
 */
export function requestedEntry(entries: readonly GoodsEntry[], request: TradeRequest): GoodsEntry | undefined {
  const ofItem = entries.filter((e) => keysOf(e).includes(request.itemType));
  if (request.material === undefined) return ofItem[0];
  return ofItem.find((e) => e.materials.some((m) => m.material === request.material)) ?? ofItem[0];
}

/**
 * § Requests: whether some caravan of the people can bring what a request asks for, in `material` when
 * one is named (a class pool holds every material of its class but the never-sold). An entry that waits on
 * the site (`GoodsSite`) counts, since who asks may not know the site, and so does the oil no list holds
 * (§ Blasting oil); so `false` is sure.
 */
export function everBrings(registry: Registry, civ: Civ, reputation: number, itemType: string, material?: string): boolean {
  if (itemType === BLASTING_OIL_ITEM) return true;
  if (material !== undefined && neverSold(itemType, material, reputation)) return false;
  const cls = material === undefined ? undefined : registry.table<MaterialRow>('materials').byId(material)?.class;
  const types = registry.table<ItemRow>('items');
  const tags = types.has(itemType) ? types.byId(itemType)?.tags ?? [] : [];
  const holds = (e: GoodsEntry): boolean => keysOf(e).some((key) => key === itemType || tags.includes(key)) &&
    (material === undefined || e.materials.some((m) => m.material === material || m.material === cls));
  return eligibleGoodsEntries(registry, civ, reputation, { wildwoodFarther: true }).some(holds) ||
    entriesFor(registry, civ).some((e) => e.biomes !== undefined && holds(e));
}

/**
 * An extra good's roll (`caravan-goods.md` § Extra goods): its permille, raised when a request names
 * it (the entry `requestedEntry` finds for the request among `entries`: "seed: glowcap", "rune vial",
 * not a bare "seed"): to 1000 at high priority, by half of the rest at medium.
 */
export function extraPermille(entry: GoodsEntry, requests: readonly TradeRequest[], entries: readonly GoodsEntry[]): number {
  const base = entry.extra?.permille ?? 0;
  let asked = 0;
  for (const request of requests) {
    if (requestedEntry(entries, request) === entry) asked = Math.max(asked, request.priority);
  }
  return asked === 3 ? 1000 : asked === 2 ? base + Math.floor((1000 - base) / 2) : base;
}

/**
 * Requests spend their separate share first: each brings one to `REQUEST_LOTS_MAX` of what it asks, but the one a trader
 * misread, which comes last and until the share is spent. Ordinary weighted draws spend the remainder, what the requests
 * left of their share too. `asked` is the stream of how many and of the misreading, taken only by a caravan with a request. Each
 * `extra` entry then rolls once on `extraRng` (raised when a request names it) and adds one good past
 * the budget, so the budget and the ordinary draws are what they would be without it.
 */
export function generateGoods(registry: Registry, civ: Civ, renown: number, reputation: number, requests: readonly TradeRequest[], rng: RngStream, extraRng: RngStream, site: GoodsSite = {},
  afford = Number.POSITIVE_INFINITY, asked: () => RngStream = () => rng): PlannedGood[] {
  const entries = eligibleGoodsEntries(registry, civ, reputation, site);
  const result: PlannedGood[] = [];
  const budget = caravanBudget(renown, reputation);
  let requestRemaining = Math.floor(budget * REQUEST_SHARE / 100);
  const wanted = [...requests].sort((a, b) => b.priority - a.priority).flatMap((request) => {
    // A never-sold good is refused when it is asked for; one asked for earlier is not brought.
    if (neverSold(request.itemType, request.material, reputation)) return [];
    // A request that names an extra good is honoured by the extra's roll, not from the share.
    const entry = requestedEntry(entries, request);
    return entry === undefined || entry.extra !== undefined ? [] : [{ request, entry }];
  });
  const bring = (entry: GoodsEntry, request: TradeRequest, exactly?: number): PlannedGood | null => {
    const good = drawGood(registry, entry, reputation, rng, request, exactly);
    if (!good || good.value <= 0 || good.value > requestRemaining * 1.2) return null;
    result.push(good);
    requestRemaining -= good.value;
    return good;
  };
  const orders = wanted.length === 0 ? null : asked();
  const wrong = orders?.chance(REQUEST_MISREAD_PERMILLE) === true ? orders.pick(wanted) : null;
  for (const want of wanted) {
    if (want === wrong) continue;
    const many = (orders as RngStream).int(1, REQUEST_LOTS_MAX);
    if (comesSingly(registry, want.entry, want.request.itemType)) {
      // § Requests: one dearer than the fortress's last year of trade comes once; as many as the share still pays for.
      const first = bring(want.entry, want.request, 1);
      if (first !== null && merchantPrice(first.value) <= afford) for (let n = 1; n < many; n += 1) if (bring(want.entry, want.request, 1) === null) break;
    } else for (let n = 0; n < many; n += 1) {
      const lot = bring(want.entry, want.request);
      if (lot === null || merchantPrice(lot.value) > afford) break;
    }
  }
  if (wrong !== null) for (let n = 0; n < 20 && requestRemaining > 0; n += 1) {
    const good = bring(wrong.entry, wrong.request);
    if (good === null) break;
    good.misread = true;
    if (merchantPrice(good.value) > afford) break;
  }

  let remaining = budget - result.reduce((sum, good) => sum + good.value, 0);
  // A `rare` flag on a base row denotes the extra variant in its W3 prose. The base
  // entry remains in the draw pool; the deepsilver row itself is rare (D-184).
  const pool = entries.filter((e) => e.extra === undefined);
  let misses = 0;
  while (pool.length > 0 && remaining > 0 && misses < 20) {
    const entry = rng.weighted(pool.map((e): readonly [GoodsEntry, number] => [e, e.weight]));
    const good = drawGood(registry, entry, reputation, rng);
    if (!good || good.value <= 0 || good.value > remaining * 1.2) { misses += 1; continue; }
    result.push(good);
    remaining -= good.value;
    misses = 0;
  }
  for (const entry of entries) {
    if (entry.extra === undefined || reputation < (entry.extra.minReputation ?? reputation)) continue;
    if (!extraRng.chance(extraPermille(entry, requests, entries))) continue;
    const good = drawGood(registry, entry, reputation, extraRng);
    if (good) result.push({ ...good, extra: true });
  }
  return result;
}

/** § Requests: what a trader misread and how much of it he brings; null when nobody did, or no more came than a request may bring. */
export function misreadOrder(registry: Registry, civ: Civ, reputation: number, goods: readonly PlannedGood[], site: GoodsSite = {}): { itemType: string; material: string; count: number } | null {
  const wrong = goods.filter((g) => g.misread === true);
  const first = wrong[0];
  if (first === undefined) return null;
  const itemType = first.species !== undefined ? registry.table('creatures').idOf(first.species) : registry.table('items').idOf(first.type);
  const material = first.species !== undefined ? '' : registry.table('materials').idOf(first.material);
  const count = wrong.reduce((sum, g) => sum + g.count, 0);
  const entry = requestedEntry(eligibleGoodsEntries(registry, civ, reputation, site), { itemType, ...(material === '' ? {} : { material }), priority: 1 });
  const lots = entry !== undefined && comesSingly(registry, entry, itemType) ? count / (entry.units ?? CARAVAN_BUNDLE_UNITS[itemType] ?? 1) : wrong.length;
  return lots > REQUEST_LOTS_MAX ? { itemType, material, count } : null;
}

/**
 * 20 § Blasting oil: whether this caravan brings a cask (`carried`), lost it with its wagon on the road
 * (`lost`) or has none. From `OIL_FROM_YEAR` it draws on `oilRng`, its own stream (`OIL_STREAM`), so the
 * goods of `generateGoods` and every other stream are drawn as they were; before it, it asks for no
 * stream and draws nothing.
 */
export function rollBlastingOil(year: number, oilRng: () => RngStream): 'none' | 'carried' | 'lost' {
  if (year < OIL_FROM_YEAR) return 'none';
  const rng = oilRng();
  if (!rng.chance(OIL_CARAVAN_PERMILLE)) return 'none';
  return rng.chance(OIL_WAGON_LOST_PERMILLE) ? 'lost' : 'carried';
}

/** 20 § Blasting oil: the cask, one `blasting_oil` of its material, an extra good on top of the budget (no pack animal). */
export function blastingOilGood(registry: Registry): PlannedGood | null {
  const types = registry.table<ItemRow>('items');
  const materials = registry.table<MaterialRow>('materials');
  if (!types.has(BLASTING_OIL_ITEM) || !materials.has(BLASTING_OIL_ITEM)) return null;
  const row = types.byId(BLASTING_OIL_ITEM) as ItemRow;
  const mat = materials.byId(BLASTING_OIL_ITEM) as MaterialRow;
  return {
    type: types.index(BLASTING_OIL_ITEM), material: materials.index(BLASTING_OIL_ITEM), count: 1,
    value: itemValue(mat.value, row.mult, 1, row.quality, 1), extra: true,
  };
}
