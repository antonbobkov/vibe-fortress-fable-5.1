/**
 * Stockpiles: `02-systems/13-items-and-storage.md` § Stockpiles, § Containers in play, § Player-
 * facing behavior (presets), and `algorithms/jobs-and-hauling.md` § Wants-hauling (`accept`,
 * `findSlot`, slot reservations).
 *
 * A stockpile is a `stockpile` zone of 14 carrying 13's `Stockpile` component. 13 adds the
 * component the first time it meets the zone (its `ZoneChanged`, or a stockpile command in the same
 * tick) with an empty filter, and keeps `stockpileTiles` in step with the zone's tiles.
 *
 * Slot search follows 13 § Stockpiles as written: an item whose type wants a container goes into a
 * container of that class with room, or waits for a wanted container to be hauled in, and is
 * otherwise refused ("seeds need bags", `it_containers`); an item that wants no container takes the
 * first empty tile in `(y, x)` order, then an identical stack with room (D-071).
 */

import { C, ItemFlag, type Item, type Stockpile, type StockpileFilter } from '@core/components';
import type { EntityId, Priority, Quality, TileIndex } from '@core/types';
import { HAUL_PRIORITY, HAUL_PRIORITY_FOOD } from '@systems/jobs/constants';
import { HOSPITAL_DEFAULT_SUPPLIES } from '@systems/health/constants';
import type { ItemCore } from './api';
import { categoryUnder } from './facts';
import { BINS_PACK, BINS_TILES } from './bins-arm';

/** The container classes a stockpile can want (`Stockpile.containersWanted`). */
/** 13 § Stockpiles (T-665): the material tags a stockpile filter may name beside its classes. */
export const STOCKPILE_MATERIAL_TAGS: readonly string[] = Object.freeze(['flux']);

export const WANTED_CLASSES: readonly ('barrel' | 'bag' | 'bin')[] = ['barrel', 'bag', 'bin'];

/**
 * 13 § Category tree, "fixed by this design", plus `items.md`'s drink filter nodes (`drink/ale`,
 * `drink/wine`). Filters may select any node of this tree or of the item types' own paths.
 */
export const CATEGORY_TREE: readonly string[] = [
  'food', 'food/meat', 'food/meat/raw', 'food/meat/cooked', 'food/meat/cured', 'food/fish', 'food/fish/raw', 'food/fish/cured', 'food/plant', 'food/plant/raw',
  'food/plant/processed', 'food/meal', 'food/meal/easy', 'food/meal/fine', 'food/meal/lavish', 'food/meal/feast', 'food/egg', 'food/cheese',
  'food/milk', 'food/fat', 'food/tallow', 'food/salt', 'food/honey', 'food/honeycomb', 'food/wax',
  'drink', 'drink/ale', 'drink/beer', 'drink/wine', 'drink/spirits',
  'seed',
  'stone', 'stone/raw', 'stone/block', 'stone/gem_rough', 'stone/gem_cut', 'stone/soil', 'stone/fossil',
  'ore',
  'wood', 'wood/log', 'wood/block',
  'bar', 'bar/metal', 'bar/coal', 'bar/charcoal', 'bar/peat', 'bar/dung',
  'furniture', 'furniture/bed', 'furniture/table', 'furniture/chair', 'furniture/door', 'furniture/hatch', 'furniture/cabinet',
  'furniture/chest', 'furniture/coffin', 'furniture/statue', 'furniture/cage', 'furniture/mechanism', 'furniture/floodgate',
  'furniture/anvil', 'furniture/nest_box', 'furniture/weapon_rack', 'furniture/armor_stand', 'furniture/memorial_slab',
  'furniture/trap_part', 'furniture/stone_bed', 'furniture/bedding', 'furniture/pillow', 'furniture/beehive', 'furniture/lantern',
  'furniture/archery_target', 'furniture/chain',
  'container', 'container/barrel', 'container/bag', 'container/bin', 'container/bucket', 'container/pot', 'container/basket',
  'weapon', 'weapon/melee', 'weapon/ranged',
  'ammo',
  'armor', 'armor/head', 'armor/body', 'armor/arms', 'armor/legs', 'armor/feet', 'armor/shield',
  'clothing', 'clothing/body', 'clothing/legs', 'clothing/feet',
  'tool', 'tool/pick', 'tool/axe', 'tool/fishing_rod', 'tool/crutch', 'tool/candle', 'tool/firebrand', 'tool/quiver',
  'craft', 'craft/figurine', 'craft/ring', 'craft/amulet', 'craft/mug', 'craft/totem', 'craft/crown',
  'textile', 'textile/fiber', 'textile/thread', 'textile/cloth', 'textile/wool', 'textile/hide', 'textile/leather',
  'textile/bone', 'textile/shell', 'textile/skull', 'textile/horn', 'textile/tusk', 'textile/feather', 'textile/straw', 'textile/reed',
  'medical', 'medical/splint', 'medical/bandage', 'medical/brightleaf', 'medical/glowcap', 'medical/vial', 'medical/draught',
  'medical/wyrmscale', 'medical/ichor', 'medical/venom', 'medical/gland',
  'medical/soap', 'medical/salve',
  'farm', 'farm/bone_ash', 'farm/potash', 'farm/dung', 'farm/compost', 'farm/guano', 'farm/nitre',
  'powder', 'powder/blasting', 'powder/keg', 'powder/wet', 'powder/oil', 'powder/rune',
  'refuse', 'refuse/corpse', 'refuse/skeleton', 'refuse/rotten', 'refuse/part', 'refuse/bog_body',
];

/** `items.md` § Drink: "Categories for stockpile filters: `drink/ale` (…), `drink/wine` (…), `drink/spirits` (deepfire)". */
const DRINK_GROUPS: Readonly<Record<string, string>> = Object.freeze({
  ale: 'drink/ale',
  dimcap_ale: 'drink/ale',
  cavewheat_beer: 'drink/ale',
  hopped_ale: 'drink/ale',
  black_ale: 'drink/ale',
  bellwine: 'drink/wine',
  rootwine: 'drink/wine',
  strawberry_wine: 'drink/wine',
  cactus_wine: 'drink/wine',
  emberwine: 'drink/wine',
  mead: 'drink/wine',
  deepfire: 'drink/spirits',
});

/**
 * The presets of 13 § Player-facing behavior ("Food, Drink, Seeds, Stone, Ore and bars, Wood,
 * Furniture, Weapons and armor, Cloth and leather, Crafts and gems, Farm goods, Refuse, Corpses, Everything"),
 * as category nodes (D-071).
 */
export const STOCKPILE_PRESETS: Readonly<Record<string, { categories: readonly string[]; allowRot: boolean }>> = Object.freeze({
  food: { categories: ['food'], allowRot: false },
  drink: { categories: ['drink'], allowRot: false },
  seeds: { categories: ['seed'], allowRot: false },
  stone: { categories: ['stone/raw', 'stone/block', 'stone/soil', 'stone/fossil'], allowRot: false },
  ore_and_bars: { categories: ['ore', 'bar'], allowRot: false },
  wood: { categories: ['wood'], allowRot: false },
  furniture: { categories: ['furniture'], allowRot: false },
  weapons_and_armor: { categories: ['weapon', 'ammo', 'armor'], allowRot: false },
  cloth_and_leather: { categories: ['textile', 'clothing'], allowRot: false },
  crafts_and_gems: { categories: ['craft', 'stone/gem_rough', 'stone/gem_cut'], allowRot: false },
  farm: { categories: ['farm'], allowRot: false },
  refuse: { categories: ['refuse/skeleton', 'refuse/rotten', 'refuse/part'], allowRot: true },
  corpses: { categories: ['refuse/corpse'], allowRot: true },
  powder: { categories: ['powder'], allowRot: false },
  everything: {
    categories: ['food', 'drink', 'seed', 'stone', 'ore', 'wood', 'bar', 'furniture', 'container', 'weapon', 'ammo', 'armor',
      'clothing', 'tool', 'craft', 'textile', 'medical', 'farm'],
    allowRot: false,
  },
  hospital: {
    categories: [
      'textile/cloth',
      'textile/thread',
      'medical/splint',
      'tool/crutch',
      'medical/brightleaf',
      'container/bucket',
    ],
    allowRot: false,
  },
});

/** 13 § The compost heap: what a heap's tiles take, rot allowed. */
export const COMPOST_CATEGORIES: readonly string[] = Object.freeze(['refuse/rotten', 'farm/dung']);

/** 17 § Patients and hospitals: supplies a hospital's chests take whatever filter its record was made with. */
const HOSPITAL_EXTRA_CATEGORIES: readonly string[] = Object.freeze(['medical/soap', 'medical/bandage', 'food/honey', 'medical/salve']);

/** A new stockpile's filter: nothing selected until the player picks (D-071). */
export function emptyFilter(): StockpileFilter {
  return { categories: [], materialClasses: 'any', minQuality: 0, maxQuality: 5, allowRot: false };
}

export function hospitalFilter(): StockpileFilter {
  return {
    categories: [
      'textile/cloth',
      'textile/thread',
      'medical/splint',
      'tool/crutch',
      'medical/brightleaf',
      'container/bucket',
    ],
    materialClasses: 'any',
    minQuality: 0,
    maxQuality: 5,
    allowRot: false,
  };
}

/** 13 § The compost heap: a heap's fixed filter. */
export function compostFilter(): StockpileFilter {
  return { categories: [...COMPOST_CATEGORIES], materialClasses: 'any', minQuality: 0, maxQuality: 5, allowRot: true };
}

export function presetFilter(name: string): StockpileFilter | null {
  // The table's own names alone: "constructor" is a name every object answers to.
  const p = Object.hasOwn(STOCKPILE_PRESETS, name) ? STOCKPILE_PRESETS[name] : undefined;
  if (p === undefined) return null;
  return { categories: [...p.categories], materialClasses: 'any', minQuality: 0, maxQuality: 5, allowRot: p.allowRot };
}

/** Shared fresh record for command/event creation and a not-yet-dispatched zone's editor. */
export function defaultStockpile(zoneType: 'stockpile' | 'hospital' | 'compost' = 'stockpile'): Stockpile {
  return {
    filter: zoneType === 'hospital' ? hospitalFilter() : zoneType === 'compost' ? compostFilter() : emptyFilter(),
    containersWanted: { barrel: 0, bag: 0, bin: 0 },
    priority: HAUL_PRIORITY as Priority,
    linkedSources: [],
  };
}

/** A slot: a tile, or a container on a tile, or an identical stack to merge into. */
export interface Slot {
  readonly tile: TileIndex;
  /** The container the item goes into, or 0. */
  readonly container: EntityId;
  /** The stack the item joins on delivery, or 0. */
  readonly merge: EntityId;
  /** The reservation key. */
  readonly key: string;
}

/**
 * What one stockpile's tiles hold for an item that goes on a tile: its first free tile, or when it has none the
 * stacks an item could join, by type, material and quality, in tile order. The answer of `findSlot` for any such
 * item follows from it (`slotInScan`) while the tiles, the items and the reservations stand as they were.
 */
export interface TileScan {
  readonly empty: TileIndex;
  readonly stacks: ReadonlyMap<string, readonly { readonly tile: TileIndex; readonly other: EntityId }[]>;
}

/**
 * What one stockpile's containers of a class hold for an item that goes into one: each container no job has
 * claimed with the room it has left after what reservations promise it, in tile order, and how many containers of
 * the class the stockpile has and expects. The answer of `findSlot` for any such item follows from it
 * (`slotInContainerScan`) while the containers and the reservations stand as they were.
 */
export interface ContainerScan {
  readonly rooms: readonly { readonly container: EntityId; readonly room: number; readonly tile: TileIndex }[];
  /** The containers of the class lying on the stockpile. */
  readonly lying: number;
  /** Those, and the ones on their way. */
  readonly present: number;
}

/** What `findSlot` read of a stockpile, kept between calls while nothing it is read from changes. */
export interface SlotMemo {
  readonly containers: Map<string, ContainerScan>;
  empty: TileIndex | null;
  /** The stacks on its tiles, once there is no empty one. */
  tiles?: TileScan;
}

/** What `findSlot` answers when a wanted container must be hauled in first. */
export interface ContainerNeeded {
  readonly needContainer: 'barrel' | 'bag' | 'bin';
}

export interface StockpileHost {
  readonly core: ItemCore;
  /** 14's zone view: the zone's type id and ascending tiles, or undefined. */
  zone(id: EntityId): { readonly type: string; readonly tiles: readonly TileIndex[]; readonly settings?: Readonly<Record<string, unknown>> } | undefined;
  /** The items lying on a tile, ascending. */
  itemsOn(i: TileIndex): EntityId[];
  /** Whether any item lies on a tile, allocating nothing; absent: `itemsOn`. */
  anyItemOn?(i: TileIndex): boolean;
  /** Each item lying on a tile, in no set order, allocating nothing; absent: `itemsOn`. */
  eachItemOn?(i: TileIndex, fn: (id: EntityId) => void): void;
  /** The building on a tile (a workshop is a link source), or 0. */
  buildingAt(i: TileIndex): EntityId;
  /**
   * A dwarf can stand on the tile: it is not solid or open terrain (a tree grown from a sapling, a wall) and no built
   * building that blocks walkers stands on it (a chest, a statue). A stockpile tile that is not offers no slot.
   */
  standable(i: TileIndex): boolean;
  /** 14's `buildings.wagon()`: the embark wagon, or 0; absent: none. */
  wagon?(): EntityId;
}

/** A map that counts the entries it loses or replaces and those it gains, so a reader can tell that it changed. */
export class CountedMap<K, V> extends Map<K, V> {
  /** Calls of `set`, `delete` (that removed something) and `clear`. */
  changes = 0;
  /** Calls of `delete` that removed something and of `clear`. */
  losses = 0;

  override set(key: K, value: V): this {
    this.changes += 1;
    return super.set(key, value);
  }

  override delete(key: K): boolean {
    const had = super.delete(key);
    if (had) { this.changes += 1; this.losses += 1; }
    return had;
  }

  override clear(): void {
    this.changes += 1;
    this.losses += 1;
    super.clear();
  }
}

/**
 * `slotReservations`, which also keeps, for each container, the items its slot keys (`c<container>:<item>`) promise it,
 * so that what a container is promised is read without a walk over every reservation.
 */
export class Reservations extends CountedMap<string, number> {
  private readonly promised = new Map<EntityId, Set<EntityId>>();

  /** The items reservations promise a container a place in. */
  promisedTo(c: EntityId): ReadonlySet<EntityId> | undefined {
    return this.promised.get(c);
  }

  override set(key: string, value: number): this {
    const slot = containerSlotKey(key);
    if (slot !== null) {
      const items = this.promised.get(slot.c);
      if (items === undefined) this.promised.set(slot.c, new Set([slot.item]));
      else items.add(slot.item);
    }
    return super.set(key, value);
  }

  override delete(key: string): boolean {
    const had = super.delete(key);
    const slot = had ? containerSlotKey(key) : null;
    if (slot !== null) {
      const items = this.promised.get(slot.c);
      items?.delete(slot.item);
      if (items?.size === 0) this.promised.delete(slot.c);
    }
    return had;
  }

  override clear(): void {
    this.promised.clear();
    super.clear();
  }
}

/** A container slot's key `c<container>:<item>` read, or null for another key. */
function containerSlotKey(key: string): { readonly c: EntityId; readonly item: EntityId } | null {
  if (!key.startsWith('c')) return null;
  const colon = key.indexOf(':');
  if (colon < 0) return null;
  return { c: Number(key.slice(1, colon)), item: Number(key.slice(colon + 1)) };
}

export class StockpileStore {
  readonly host: StockpileHost;
  /** `stockpileTiles: Map<TileIndex, stockpileId>`. */
  readonly tiles = new CountedMap<TileIndex, EntityId>();
  /** `slotReservations: Map<slotKey, jobId>`. */
  readonly reservations = new Reservations();
  /** Stockpiles whose priority the player set (`11`: "inherits the stockpile's priority setting if the player changes it"). */
  readonly explicitPriority: EntityId[] = [];
  /** Container hauls in flight: `containerId → stockpileId`, counted as present. */
  readonly incomingContainers = new CountedMap<EntityId, EntityId>();
  /** Counts the terrain and building changes on stockpile tiles, which can take a slot away or give one back (derived). */
  groundChanges = 0;
  /** Whether hauling could fetch the stockpile a free container of a class with room for so much now (`Hauling.canFetch`); null: it cannot tell. */
  canFetch: ((spId: EntityId, cls: ContainerNeeded['needContainer'], needs: number) => boolean) | null = null;

  constructor(host: StockpileHost) {
    this.host = host;
  }

  private get core(): ItemCore {
    return this.host.core;
  }

  private get entities(): ItemCore['host']['entities'] {
    return this.core.host.entities;
  }

  private zoneViews = new Map<EntityId, ReturnType<StockpileHost['zone']>>();
  private zoneViewsAt = -1;

  /**
   * 14's view of a zone. The host builds a fresh copy of the zone's tiles and settings on every call, which
   * costs more than the slot search that asks for it; the copy stands until a zone is written.
   */
  private zoneView(id: EntityId): ReturnType<StockpileHost['zone']> {
    const revision = this.entities.revision(C.Zone);
    if (revision !== this.zoneViewsAt) {
      this.zoneViews.clear();
      this.zoneViewsAt = revision;
    }
    let view = this.zoneViews.get(id);
    if (view === undefined) {
      view = this.host.zone(id);
      if (view !== undefined) {
        // The view is shared by every caller until a zone is written: nobody may change it.
        Object.freeze(view.tiles);
        if (view.settings !== undefined) Object.freeze(view.settings);
        Object.freeze(view);
        this.zoneViews.set(id, view);
      }
    }
    return view;
  }

  // ---------- the component ----------

  stockpile(id: EntityId): Stockpile | undefined {
    return this.entities.get(id, C.Stockpile);
  }

  /** Every stockpile, ascending id. */
  all(): EntityId[] {
    return this.entities.with(C.Stockpile);
  }

  /** Give a `stockpile`, `hospital` or `compost` zone its component and tiles if it has none yet; false when it is none of them. */
  ensure(id: EntityId): boolean {
    const zone = this.zoneView(id);
    if (zone === undefined || (zone.type !== 'stockpile' && zone.type !== 'hospital' && zone.type !== 'compost')) return false;
    if (this.stockpile(id) === undefined) {
      this.entities.add(id, C.Stockpile, defaultStockpile(zone.type));
      this.syncTiles(id);
    }
    return true;
  }

  /**
   * Re-read a stockpile's tiles from its zone (created or resized). Barrel wants that follow the
   * default (`defaultBarrels`) for the tiles it had keep following it for the tiles it has now.
   */
  syncTiles(id: EntityId): void {
    const old: TileIndex[] = [];
    for (const t of Array.from(this.tiles.keys())) if (this.tiles.get(t) === id) { this.tiles.delete(t); old.push(t); }
    const zone = this.zoneView(id);
    if (zone !== undefined) for (const t of zone.tiles) this.tiles.set(t, id);
    this.clearCompostCounts(old.filter((t) => this.tiles.get(t) !== id));
    const sp = this.stockpile(id);
    if (sp === undefined || zone === undefined || this.isCompost(id)) return;
    const was = this.defaultBarrels(sp.filter, old.length);
    const now = this.defaultBarrels(sp.filter, zone.tiles.length);
    if (sp.containersWanted.barrel === was && now !== was) this.write(id, { containersWanted: { ...sp.containersWanted, barrel: now } });
    const now2 = this.stockpile(id) as Stockpile;
    const wasBins = this.defaultBins(sp.filter, old.length);
    const nowBins = this.defaultBins(sp.filter, zone.tiles.length);
    if (now2.containersWanted.bin === wasBins && nowBins !== wasBins) this.write(id, { containersWanted: { ...now2.containersWanted, bin: nowBins } });
  }

  /** 13 § The compost heap: an item on a tile no heap covers any more loses its count. */
  private clearCompostCounts(tiles: readonly TileIndex[]): void {
    for (const t of tiles) {
      for (const itemId of this.host.itemsOn(t)) if ((this.core.get(itemId)?.compostAt ?? 0) > 0) this.core.setCompostAt(itemId, 0);
    }
  }

  /** A stockpile's zone went away: its tiles, reservations and links go with it. */
  removed(id: EntityId): void {
    const old: TileIndex[] = [];
    for (const t of Array.from(this.tiles.keys())) if (this.tiles.get(t) === id) { this.tiles.delete(t); old.push(t); }
    this.clearCompostCounts(old);
    const at = this.explicitPriority.indexOf(id);
    if (at >= 0) this.explicitPriority.splice(at, 1);
    for (const other of this.all()) {
      const sp = this.stockpile(other) as Stockpile;
      if (sp.linkedSources.includes(id)) this.write(other, { linkedSources: sp.linkedSources.filter((x) => x !== id) });
    }
  }

  write(id: EntityId, patch: Partial<Stockpile>): void {
    const sp = this.stockpile(id);
    if (sp === undefined) return;
    this.entities.add(id, C.Stockpile, { ...sp, ...patch });
  }

  /** The tiles of a stockpile, ascending (`(z, y, x)` order, which is `(y, x)` on one level). */
  tilesOf(id: EntityId): readonly TileIndex[] {
    return this.zoneView(id)?.tiles ?? [];
  }

  stockpileAt(i: TileIndex): EntityId {
    return this.tiles.get(i) ?? 0;
  }

  /**
   * The most barrels a stockpile may have by default (13 § Stockpiles): one a tile while its filter selects only
   * food and drink, else none. Wants equal to it follow it when the filter or the tiles change.
   */
  defaultBarrels(filter: StockpileFilter, tiles: number): number {
    const cats = filter.categories;
    return cats.length > 0 && cats.every((c) => categoryUnder(c, 'food') || categoryUnder(c, 'drink')) ? tiles : 0;
  }

  private binGoods: readonly string[] | null = null;

  /** The arm: the most bins a stockpile may have by default: one for `BINS_TILES` tiles when it takes goods that go into bins, food's tallow and wax apart. */
  defaultBins(filter: StockpileFilter, tiles: number): number {
    if (BINS_TILES <= 0) return 0;
    this.binGoods ??= this.core.host.facts.types.filter((t) => t?.container === 'bin' && !t.category.startsWith('food')).map((t) => t?.category ?? '');
    const goods = this.binGoods;
    return filter.categories.some((c) => goods.some((g) => categoryUnder(g, c))) ? Math.ceil(tiles / BINS_TILES) : 0;
  }

  /** A filter that selects food only gets `HAUL_PRIORITY_FOOD` by default (13 § Stockpiles). */
  defaultPriority(filter: StockpileFilter): Priority {
    const cats = filter.categories;
    const food = cats.length > 0 && cats.every((c) => categoryUnder(c, 'food'));
    return (food ? HAUL_PRIORITY_FOOD : HAUL_PRIORITY) as Priority;
  }

  // ---------- accept ----------

  /** The category an item files under: its type's path, a drink by its material's group. */
  categoryOf(it: Item): string {
    const facts = this.core.host.facts;
    const cat = facts.row(it.type).category;
    if (cat === 'drink') return DRINK_GROUPS[facts.materialIdOf(it.material)] ?? cat;
    return cat;
  }

  /**
   * `spFilterAccepts`' answers by stockpile and by the item's kind (type, material, quality, whether rotted), which is all
   * it reads of the item past the artifact setting, kept while no stockpile and no zone is written.
   */
  private filterKept: { readonly key: number; readonly bySp: Map<EntityId, Map<number, boolean>> } | null = null;

  /** The filter part of `accept` for a stockpile: its filter, and a hospital's supplies added after its record was made. */
  private spFilterAccepts(spId: EntityId, filter: StockpileFilter, it: Item): boolean {
    const sp = this.stockpile(spId);
    if (sp?.artifacts !== undefined && (sp.artifacts === 'only') !== (it.art !== undefined)) return false;
    // (Kept only for the stockpile's own filter, and for a kind one number holds apart.)
    if (it.material < 0 || it.material >= 65536 || it.quality < 0 || it.quality >= 8 || sp?.filter !== filter) {
      return this.spFilterAccepts1(spId, filter, it);
    }
    const key = this.entities.revision(C.Stockpile) + this.entities.revision(C.Zone);
    if (this.filterKept === null || this.filterKept.key !== key) this.filterKept = { key, bySp: new Map() };
    let answers = this.filterKept.bySp.get(spId);
    if (answers === undefined) {
      answers = new Map();
      this.filterKept.bySp.set(spId, answers);
    }
    const kind = ((it.type * 65536 + it.material) * 8 + it.quality) * 2 + (it.rotStage >= 2 ? 1 : 0);
    let ok = answers.get(kind);
    if (ok === undefined) {
      ok = this.spFilterAccepts1(spId, filter, it);
      answers.set(kind, ok);
    }
    return ok;
  }

  private spFilterAccepts1(spId: EntityId, filter: StockpileFilter, it: Item): boolean {
    if (this.filterAccepts(filter, it)) return true;
    if (!this.isHospital(spId)) return false;
    const cat = this.categoryOf(it);
    return HOSPITAL_EXTRA_CATEGORIES.some((node) => categoryUnder(cat, node));
  }

  /** The filter part of `accept`: category, material class, quality range, rot. */
  private filterAccepts(filter: StockpileFilter, it: Item): boolean {
    const facts = this.core.host.facts;
    const cat = this.categoryOf(it);
    if (!filter.categories.some((node) => categoryUnder(cat, node))) return false;
    // A material passes when its class is allowed or it carries a tag the filter names (T-665: flux stone alone).
    if (filter.materialClasses !== 'any' && !filter.materialClasses.includes(facts.materialClass(it.material)) &&
      !(filter.materialTags ?? []).some((tag) => facts.materialHasTag(it.material, tag))) return false;
    // A type that bears no quality has none to range over (D-071).
    if (facts.row(it.type).quality && (it.quality < filter.minQuality || it.quality > filter.maxQuality)) return false;
    if (it.rotStage >= 2 && !filter.allowRot) return false;
    return true;
  }

  /** Whether `accepts` of a stockpile follows from an item's flags, its contents and its kind (type, material, quality, rot): it has no linked sources. */
  acceptsByKind(spId: EntityId): boolean {
    const sp = this.stockpile(spId);
    return sp !== undefined && sp.linkedSources.length === 0;
  }

  /**
   * The filter's part of `accepts` for an item without contents (a hospital's supplies too), which reads the item's kind
   * and the stockpile's settings and zone alone: `acceptsKind` without a hospital's supply count, and what any stockpile
   * needs, linked sources or not.
   */
  filterTakesKind(spId: EntityId, it: Item): boolean {
    const sp = this.stockpile(spId);
    return sp !== undefined && this.spFilterAccepts(spId, sp.filter, it);
  }

  /** `accepts` of an item without contents or the Forbidden flag, for a stockpile `acceptsByKind` names: the filter, and a hospital's supply. */
  acceptsKind(spId: EntityId, it: Item): boolean {
    const sp = this.stockpile(spId);
    if (sp === undefined || !this.spFilterAccepts(spId, sp.filter, it)) return false;
    return this.hospitalAccepts(spId, it);
  }

  /**
   * 13 § Stockpiles (T-1865): a container holds goods while one of them has not rotted. One with nothing but rot left in it
   * is taken nowhere for its rot: it stays on the stockpile it is on till the rot is gone, but for a Refuse one (`refuseOnly`).
   */
  holdsGoods(contents: readonly EntityId[]): boolean {
    return contents.some((id) => {
      const it = this.core.get(id);
      return it === undefined || this.core.host.facts.row(it.type).category !== 'refuse/rotten';
    });
  }

  /** The stockpile takes refuse and nothing else: a container on it only takes the room of what it is for (T-1865). */
  refuseOnly(spId: EntityId): boolean {
    const kinds = this.stockpile(spId)?.filter.categories ?? [];
    return kinds.length > 0 && kinds.every((k) => categoryUnder(k, 'refuse'));
  }

  /**
   * `accepts(stockpile, item)`: "the item's category is under a selected node, its material class is
   * allowed, its quality is in range, it is not forbidden, and (if `linkedSources` is non-empty) the
   * item currently sits in one of those stockpiles or a workshop". A container with contents is
   * accepted for its contents ("barrels of ale still accepted (they are containers)").
   */
  accepts(spId: EntityId, itemId: EntityId): boolean {
    const sp = this.stockpile(spId);
    const it = this.core.get(itemId);
    if (sp === undefined || it === undefined) return false;
    if ((it.flags & ItemFlag.Forbidden) !== 0) return false;
    const c = this.core.container(itemId);
    if (c !== undefined && this.holdsGoods(c.contents)) {
      // 13 § The compost heap: a heap takes loose items, never a container.
      if (this.isCompost(spId)) return false;
      for (const inner of c.contents) {
        const x = this.core.get(inner);
        if (x === undefined || !this.spFilterAccepts(spId, sp.filter, x)) return false;
      }
    } else if (!this.spFilterAccepts(spId, sp.filter, it)) {
      return false;
    }
    if (sp.linkedSources.length > 0) {
      const t = this.core.tileOf(itemId);
      if (t < 0) return false;
      const pile = this.stockpileAt(t);
      const building = this.host.buildingAt(t);
      if (!sp.linkedSources.includes(pile) && !sp.linkedSources.includes(building)) return false;
    }
    return this.hospitalAccepts(spId, it);
  }

  /**
   * 13 § Stockpiles (T-677): the stockpile's filter takes the item (a container that holds goods for any of them: one turnip
   * gone bad sends no barrel out of the larder; an empty container it wants), whatever its linked sources and a hospital's supply limits say. An item that does not belong on
   * the stockpile it lies on is moved off it.
   */
  belongs(spId: EntityId, itemId: EntityId): boolean {
    const sp = this.stockpile(spId);
    const it = this.core.get(itemId);
    if (sp === undefined || it === undefined) return false;
    const c = this.core.container(itemId);
    if (c !== undefined && this.holdsGoods(c.contents)) {
      if (this.isCompost(spId)) return false;
      return c.contents.some((inner) => {
        const x = this.core.get(inner);
        return x !== undefined && this.spFilterAccepts(spId, sp.filter, x);
      });
    }
    if (c !== undefined && c.contents.length > 0 && !this.refuseOnly(spId)) return true;
    if (c !== undefined && (sp.containersWanted[c.classId as 'barrel' | 'bag' | 'bin'] ?? 0) > 0) return true;
    return this.spFilterAccepts(spId, sp.filter, it);
  }

  /** A hospital takes an item its supply wants and has not yet reached; any other stockpile has no such limit. */
  private hospitalAccepts(spId: EntityId, it: Item): boolean {
    const zone = this.zoneView(spId);
    if (zone?.type === 'hospital') {
      const wants = (zone.settings?.['desired supplies'] ?? zone.settings?.['wants'] ?? HOSPITAL_DEFAULT_SUPPLIES) as Record<string, number>;
      const facts = this.core.host.facts;
      const typeId = facts.row(it.type).id;
      const wantKey = typeId === 'splint' ? 'splints' : typeId === 'crutch' ? 'crutches' : typeId === 'bucket' ? 'buckets' :
        typeId === 'bandage' ? 'bandages' : typeId;
      const maxWanted = wants[wantKey] ?? wants[typeId] ?? 0;
      if (maxWanted <= 0) return false;
      const current = this.countInStockpile(spId, it.type);
      if (current >= maxWanted) return false;
    }
    return true;
  }

  containerTile(cId: EntityId): TileIndex {
    const t = this.core.tileOf(cId);
    if (t >= 0) return t;
    for (const bId of this.entities.with(C.Building)) {
      const b = this.entities.get(bId, C.Building);
      if (b && b.itemId === cId) return b.origin;
    }
    return -1;
  }

  /** What `countInStockpile` reads: equal values mean none of it has changed. */
  private countsKey(): number {
    const e = this.entities;
    return e.revision(C.Item) + e.revision(C.Container) + e.revision(C.Position) + e.revision(C.Building) + e.revision(C.Zone)
      + this.reservations.changes + this.tiles.changes;
  }

  private counted: { readonly key: number; readonly counts: Map<string, number> } | null = null;

  /** The units of a type on a stockpile's tiles, in containers there and promised to them; kept while nothing it reads changes. */
  countInStockpile(spId: EntityId, itemType: number): number {
    const key = this.countsKey();
    if (this.counted === null || this.counted.key !== key) this.counted = { key, counts: new Map() };
    const at = `${spId}:${itemType}`;
    let count = this.counted.counts.get(at);
    if (count === undefined) {
      count = this.countAfresh(spId, itemType);
      this.counted.counts.set(at, count);
    }
    return count;
  }

  private countAfresh(spId: EntityId, itemType: number): number {
    let count = 0;
    for (const t of this.tilesOf(spId)) {
      for (const id of this.host.itemsOn(t)) {
        const item = this.core.get(id);
        if (item && item.type === itemType) count += item.count;
        const cont = this.core.container(id);
        if (cont) {
          for (const inId of cont.contents) {
            const inner = this.core.get(inId);
            if (inner && inner.type === itemType) count += inner.count;
          }
        }
      }
      const bId = this.host.buildingAt(t);
      if (bId !== 0) {
        const building = this.entities.get(bId, C.Building);
        if (building && building.itemId !== 0) {
          const cont = this.core.container(building.itemId);
          if (cont) {
            for (const inId of cont.contents) {
              const inner = this.core.get(inId);
              if (inner && inner.type === itemType) count += inner.count;
            }
          }
        }
      }
    }
    for (const key of Array.from(this.reservations.keys())) {
      if (key.startsWith('c')) {
        const colon = key.indexOf(':');
        if (colon > 0) {
          const cId = Number(key.slice(1, colon));
          const itId = Number(key.slice(colon + 1));
          const cTile = this.containerTile(cId);
          if (this.tilesOf(spId).includes(cTile)) {
            const pendingIt = this.core.get(itId);
            if (pendingIt && pendingIt.type === itemType) count += pendingIt.count;
          }
        }
      }
    }
    return count;
  }

  // ---------- slots ----------

  private tileKey(t: TileIndex): string {
    return `t${t}`;
  }

  private containerKey(c: EntityId, itemId: EntityId): string {
    return `c${c}:${itemId}`;
  }

  /** Units (or items, for bins) already promised to a container by reservations. */
  private pendingIn(c: EntityId, cls: string): number {
    let n = 0;
    for (const itemId of this.reservations.promisedTo(c) ?? []) n += this.core.needs(itemId, cls);
    return n;
  }

  /**
   * What `containersIn` reads: the stockpiles' tiles, what lies on them (an item comes, goes or is made or destroyed
   * there only with its `Position`), the containers, and the buildings there. Equal values mean none of it has changed.
   */
  private containersKey(): number {
    const e = this.entities;
    return e.revision(C.Position) + e.revision(C.Container) + e.revision(C.Building) + e.revision(C.Zone) + this.tiles.changes;
  }

  private lyingKept: { readonly key: number; readonly lists: Map<string, readonly EntityId[]> } | null = null;

  /** The containers of a class lying on a stockpile's tiles, in tile order (each tile's ascending); kept while nothing it reads changes. */
  containersIn(spId: EntityId, cls: string): EntityId[] {
    const key = this.containersKey();
    if (this.lyingKept === null || this.lyingKept.key !== key) this.lyingKept = { key, lists: new Map() };
    const at = `${spId}:${cls}`;
    let list = this.lyingKept.lists.get(at);
    if (list === undefined) {
      list = this.containersInAfresh(spId, cls);
      this.lyingKept.lists.set(at, list);
    }
    return list.slice();
  }

  private containersInAfresh(spId: EntityId, cls: string): EntityId[] {
    const out: EntityId[] = [];
    const each = this.host.eachItemOn;
    const take = (id: EntityId): void => {
      if (this.core.container(id)?.classId === cls) out.push(id);
    };
    for (const t of this.tilesOf(spId)) {
      if (each === undefined) {
        for (const id of this.host.itemsOn(t)) take(id);
      } else {
        const from = out.length;
        each(t, take);
        if (out.length - from > 1) out.push(...out.splice(from).sort((a, b) => a - b));
      }
      const bId = this.host.buildingAt(t);
      if (bId !== 0) {
        const building = this.entities.get(bId, C.Building);
        if (building && building.itemId !== 0) {
          if (this.core.container(building.itemId)?.classId === cls && !out.includes(building.itemId)) {
            out.push(building.itemId);
          }
        }
      }
    }
    return out;
  }

  /**
   * The most room any unreserved container of a class on a stockpile has, after what reservations promise it: no
   * stockpile can take an item that needs more (`findSlot`'s container search), and -1 when there is no container.
   */
  maxFreeRoom(cls: string): number {
    let best = -1;
    for (const sp of this.all()) {
      for (const c of this.containersIn(sp, cls)) {
        // (As `scanContainers` reads them.)
        if (((this.core.get(c)?.flags ?? 0) & ItemFlag.Reserved) !== 0 || this.incomingContainers.has(c)) continue;
        best = Math.max(best, this.core.room(c) - this.pendingIn(c, cls));
      }
    }
    return best;
  }

  /** Whether a stockpile is a hospital. */
  isHospital(spId: EntityId): boolean {
    return this.zoneView(spId)?.type === 'hospital';
  }

  /** Whether a stockpile is a compost heap (13 § The compost heap). */
  isCompost(spId: EntityId): boolean {
    return spId !== 0 && this.zoneView(spId)?.type === 'compost';
  }

  /** Containers of a class present, counting those on their way in. */
  containersPresent(spId: EntityId, cls: string): number {
    return this.containersIn(spId, cls).length + this.incomingCount(spId, cls);
  }

  /** The containers of a class on their way to a stockpile that wants them. */
  private incomingCount(spId: EntityId, cls: string): number {
    let n = 0;
    for (const c of Array.from(this.incomingContainers.keys())) {
      if (this.incomingContainers.get(c) === spId && this.core.container(c)?.classId === cls) n += 1;
    }
    return n;
  }

  /** Whether any item lies on the tile. */
  anyItemOn(i: TileIndex): boolean {
    return this.host.anyItemOn?.(i) ?? this.host.itemsOn(i).length > 0;
  }

  /** An empty tile no reservation holds and a dwarf can stand on, in `(y, x)` order, or -1. */
  emptyTile(spId: EntityId): TileIndex {
    for (const t of this.tilesOf(spId)) {
      if (this.reservations.has(this.tileKey(t))) continue;
      if (!this.anyItemOn(t) && this.host.standable(t)) return t;
    }
    return -1;
  }

  /** Empty, unreserved tiles a dwarf can stand on. */
  freeSlots(spId: EntityId): number {
    let n = 0;
    for (const t of this.tilesOf(spId)) {
      if (!this.reservations.has(this.tileKey(t)) && !this.anyItemOn(t) && this.host.standable(t)) n += 1;
    }
    return n;
  }

  /** The hospital stockpiles, ascending. */
  hospitals(): EntityId[] {
    return this.all().filter((sp) => this.isHospital(sp));
  }

  /**
   * The item types one of these hospitals might accept, by category alone (its filter's nodes and a hospital's
   * supplies; a drink by any of its groups): no item of another type is ever accepted by them. Ascending.
   */
  hospitalTypes(hospitals: readonly EntityId[]): number[] {
    const nodes: string[] = [...HOSPITAL_EXTRA_CATEGORIES];
    for (const sp of hospitals) nodes.push(...(this.stockpile(sp)?.filter.categories ?? []));
    const facts = this.core.host.facts;
    const drinkCats = ['drink', ...new Set(Object.values(DRINK_GROUPS))];
    const types: number[] = [];
    for (let type = 1; type <= facts.typeCount; type += 1) {
      const cat = facts.row(type).category;
      const cats = cat === 'drink' ? drinkCats : [cat];
      if (cats.some((c) => nodes.some((node) => categoryUnder(c, node)))) types.push(type);
    }
    return types;
  }

  /** A hospital's chest with room for the item, after what reservations promise it. None for a container (a bucket), which goes in no other. */
  private chestSlot(spId: EntityId, itemId: EntityId): Slot | null {
    if (this.core.container(itemId) !== undefined) return null;
    for (const c of this.containersIn(spId, 'chest')) {
      if (((this.core.get(c)?.flags ?? 0) & ItemFlag.Reserved) !== 0) continue;
      const room = this.core.room(c) - this.pendingIn(c, 'chest');
      if (room >= this.core.needs(itemId, 'chest')) {
        const t = this.containerTile(c);
        if (t >= 0) return { tile: t, container: c, merge: 0, key: this.containerKey(c, itemId) };
      }
    }
    return null;
  }

  /**
   * Whether one of these hospitals would give the item a chest slot now: it accepts the item (its supply limit is not
   * reached) and a chest has room. A hospital the item already lies in keeps it.
   */
  hospitalHasSlot(hospitals: readonly EntityId[], itemId: EntityId): boolean {
    const here = this.stockpileAt(this.core.tileOf(itemId));
    for (const sp of hospitals) {
      if (sp === here || !this.accepts(sp, itemId)) continue;
      if (this.chestSlot(sp, itemId) !== null) return true;
    }
    return false;
  }

  /**
   * 13 § Stockpiles (T-676): goods whose type wants a container that find none with room on a stockpile, and no wanted
   * one to wait for, lie loose there (an empty tile, or a loose stack of theirs to join), as they lay in the wagon. Drink,
   * which is drunk only from a barrel, never lies loose, and goods inside an item container (a bag's seed) leave it only
   * for another container; an artifact leaves its bin for any place in a strongroom. A hospital keeps its supplies in its
   * chests (`findSlot`).
   */
  /**
   * A wait for a wanted barrel that none is on its way to fill and none can be fetched for (13 § Stockpiles, Barrels by
   * default): there is no free barrel to bring with room for the item, or no empty tile to set one on. Goods that may
   * lie loose do not wait for it (a Food stockpile in a fortress with no barrel yet). A wanted bag or bin, which only
   * the player sets, is waited for as before.
   */
  waitsInVain(spId: EntityId, itemId: EntityId, slot: Slot | ContainerNeeded, scan: ContainerScan): boolean {
    return this.noneComing(slot, scan) && this.canFetch?.(spId, (slot as ContainerNeeded).needContainer, this.core.needs(itemId, (slot as ContainerNeeded).needContainer)) !== true;
  }

  /** The item waits for a barrel, and none is on its way to the stockpile. */
  noneComing(slot: Slot | ContainerNeeded, scan: ContainerScan): boolean {
    return 'needContainer' in slot && (slot.needContainer === 'barrel' || (BINS_TILES > 0 && slot.needContainer === 'bin')) && scan.present === scan.lying;
  }

  /**
   * 13 § Stockpiles, One empty container: the containers of a class that stand empty on a stockpile's tiles, with
   * nothing on its way into them, in tile order. One that a job has reserved (a brew's barrel) stands there until it
   * is taken; one that another stockpile is fetching is none of its own any more.
   */
  emptiesIn(spId: EntityId, cls: string): EntityId[] {
    return this.containersIn(spId, cls).filter((c) => this.core.container(c)?.contents.length === 0 && (this.reservations.promisedTo(c)?.size ?? 0) === 0 && !this.incomingContainers.has(c));
  }

  mayLieLoose(itemId: EntityId): boolean {
    const it = this.core.get(itemId);
    if (it === undefined || this.core.host.facts.row(it.type).category.startsWith('drink')) return false;
    return it.containerId === 0 || it.art !== undefined || !this.core.isItem(it.containerId);
  }

  /**
   * 13 § Stockpiles, the wagon's larder: goods that rot, lying in the embark wagon (loose in its own container; a barrel
   * there is hauled with what it holds), keep there as in a container on a stockpile (§ Rot), so they leave it only for a
   * container on a stockpile with room. Where a stockpile that takes them has none, they wait in the wagon as for a wanted
   * container (`{ needContainer }`), whether or not one is wanted or on its way; null for any other goods.
   */
  wagonWait(itemId: EntityId, cls: string): ContainerNeeded | null {
    if (cls !== 'barrel' && cls !== 'bag' && cls !== 'bin') return null;
    const it = this.core.get(itemId);
    if (it === undefined || it.containerId === 0) return null;
    const wagon = this.host.wagon?.() ?? 0;
    if (wagon === 0 || it.containerId !== wagon || this.core.host.facts.row(it.type).rotDays <= 0) return null;
    return { needContainer: cls };
  }

  /**
   * `findSlot(sp, it)` of the algorithm, with 13's wait when a wanted container is missing. A caller asking for several
   * items while nothing changes passes a `memo` of the same stockpile, and its container scans, empty tile and stacks are read once.
   */
  findSlot(spId: EntityId, itemId: EntityId, memo?: SlotMemo): Slot | ContainerNeeded | null {
    const sp = this.stockpile(spId);
    const it = this.core.get(itemId);
    if (sp === undefined || it === undefined) return null;
    const facts = this.core.host.facts;
    if (this.isHospital(spId)) {
      const chest = this.chestSlot(spId, itemId);
      if (chest !== null) return chest;
    }
    // 13 § The compost heap: one item to a tile, whatever container its type wants, and no stack to join.
    const compost = this.isCompost(spId);
    const cls = compost || this.core.container(itemId) !== undefined ? 'none' : facts.row(it.type).container;
    if (cls !== 'none') {
      let scan = memo?.containers.get(cls);
      if (scan === undefined) {
        scan = this.scanContainers(spId, cls);
        memo?.containers.set(cls, scan);
      }
      const slot = this.slotInContainerScan(spId, itemId, cls, scan);
      if ((slot !== null && !this.waitsInVain(spId, itemId, slot, scan)) || this.isHospital(spId) || !this.mayLieLoose(itemId)) return slot;
      const wait = this.wagonWait(itemId, cls);
      if (wait !== null) return wait;
    }
    const t = memo?.empty ?? this.emptyTile(spId);
    if (memo !== undefined) memo.empty = t;
    if (t >= 0) return { tile: t, container: 0, merge: 0, key: this.tileKey(t) };
    if (compost) return null;
    const scan = memo?.tiles ?? this.scanTiles(spId);
    if (memo !== undefined) memo.tiles = scan;
    return this.slotInScan(scan, itemId);
  }

  /** The tiles of a stockpile as `findSlot` reads them for an item that goes on a tile. */
  scanTiles(spId: EntityId): TileScan {
    const empty = this.emptyTile(spId);
    const stacks = new Map<string, { tile: TileIndex; other: EntityId }[]>();
    if (empty >= 0) return { empty, stacks };
    for (const tile of this.tilesOf(spId)) {
      if (this.reservations.has(this.tileKey(tile))) continue;
      const on = this.host.itemsOn(tile);
      if (on.length !== 1 || !this.host.standable(tile)) continue;
      const other = on[0] as EntityId;
      const x = this.core.get(other);
      if (x === undefined || (x.flags & ItemFlag.Reserved) !== 0 || this.core.container(other) !== undefined) continue;
      const kind = `${x.type}:${x.material}:${x.quality}:${x.age ?? 0}`;
      const list = stacks.get(kind);
      if (list === undefined) stacks.set(kind, [{ tile, other }]);
      else list.push({ tile, other });
    }
    return { empty, stacks };
  }

  /** The containers of a class on a stockpile as `findSlot` reads them for an item that goes into one. */
  scanContainers(spId: EntityId, cls: string): ContainerScan {
    const rooms: { container: EntityId; room: number; tile: TileIndex }[] = [];
    const lying = this.containersIn(spId, cls);
    for (const c of lying) {
      // (One that another stockpile is fetching takes no more here.)
      if (((this.core.get(c)?.flags ?? 0) & ItemFlag.Reserved) !== 0 || this.incomingContainers.has(c)) continue;
      rooms.push({ container: c, room: this.core.room(c) - this.pendingIn(c, cls), tile: this.core.tileOf(c) });
    }
    return { rooms, lying: lying.length, present: lying.length + this.incomingCount(spId, cls) };
  }

  /** `findSlot(spId, itemId)` for an item that goes into a container of a class, from a scan of the stockpile. */
  slotInContainerScan(spId: EntityId, itemId: EntityId, cls: string, scan: ContainerScan): Slot | ContainerNeeded | null {
    const sp = this.stockpile(spId);
    if (sp === undefined) return null;
    const needs = this.core.needs(itemId, cls);
    for (const r of scan.rooms) {
      if (r.room >= needs) return { tile: r.tile, container: r.container, merge: 0, key: this.containerKey(r.container, itemId) };
    }
    const wanted = sp.containersWanted[cls as 'barrel' | 'bag' | 'bin'] ?? 0;
    const incoming = scan.present - scan.lying;
    // A wanted container still to be hauled in, or one on its way: the item waits for it.
    if ((wanted > scan.present || incoming > 0) && (cls === 'barrel' || cls === 'bag' || cls === 'bin')) {
      return { needContainer: cls };
    }
    return null;
  }

  /** `findSlot(spId, itemId)` for an item that goes on a tile (no container class), from a scan of the stockpile. */
  slotInScan(scan: TileScan, itemId: EntityId): Slot | null {
    const it = this.core.get(itemId);
    if (it === undefined) return null;
    if (scan.empty >= 0) return { tile: scan.empty, container: 0, merge: 0, key: this.tileKey(scan.empty) };
    const stack = this.core.host.facts.row(it.type).stack;
    for (const c of scan.stacks.get(`${it.type}:${it.material}:${it.quality}:${it.age ?? 0}`) ?? []) {
      const x = this.core.get(c.other);
      if (x === undefined || x.count + it.count > stack) continue;
      return { tile: c.tile, container: 0, merge: c.other, key: this.tileKey(c.tile) };
    }
    return null;
  }

  /** A slot for an empty container being hauled in because the stockpile wants it: an empty tile. */
  containerSlot(spId: EntityId, cls = ''): Slot | null {
    let t = this.emptyTile(spId);
    // The arm: on a full stockpile a bin is set down where one thing lies that goes into it, and packed (`packBins`).
    if (t < 0 && BINS_PACK && cls === 'bin') {
      t = this.tilesOf(spId).find((x) => {
        const on = this.host.itemsOn(x);
        const it = on.length === 1 ? this.core.get(on[0] as EntityId) : undefined;
        return it !== undefined && this.core.container(on[0] as EntityId) === undefined && (it.flags & ItemFlag.Reserved) === 0 && this.core.host.facts.row(it.type).container === 'bin' &&
          !this.reservations.has(this.tileKey(x)) && this.host.standable(x);
      }) ?? -1;
    }
    return t < 0 ? null : { tile: t, container: 0, merge: 0, key: this.tileKey(t) };
  }

  reserve(slot: Slot, jobId: number): void {
    this.reservations.set(slot.key, jobId);
  }

  releaseKey(key: string): void {
    this.reservations.delete(key);
  }

  /** True when the item sits in an accepting slot of a stockpile (it needs no hauling). */
  isStored(itemId: EntityId): boolean {
    const it = this.core.get(itemId);
    if (it === undefined) return false;
    const holder = it.containerId !== 0 ? it.containerId : itemId;
    const t = this.core.tileOf(holder);
    if (t < 0 || this.core.get(holder)?.carriedBy !== 0) return false;
    const sp = this.stockpileAt(t);
    return sp !== 0 && this.accepts(sp, holder);
  }

  // ---------- validation for the commands ----------

  /** Every category node a filter may name: the tree and every prefix of an item type's path. */
  categoryNodes(): Set<string> {
    const nodes = new Set<string>(CATEGORY_TREE);
    const facts = this.core.host.facts;
    for (let t = 1; t <= facts.typeCount; t += 1) {
      const cat = facts.types[t]?.category;
      if (cat === undefined) continue;
      const parts = cat.split('/');
      for (let k = 1; k <= parts.length; k += 1) nodes.add(parts.slice(0, k).join('/'));
    }
    return nodes;
  }

  qualityOf(raw: unknown, fallback: Quality): Quality | null {
    if (raw === undefined) return fallback;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > 5) return null;
    return raw as Quality;
  }
}
