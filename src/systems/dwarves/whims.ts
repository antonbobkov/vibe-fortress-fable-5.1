/**
 * `10-dwarves.md` § The Thane's whim: what the Thane wishes for in a season (`personality-and-
 * thoughts.md` § Whims), whether the fortress could meet it, and whether it has. All face: 15 reads
 * only `WhimJudged`.
 */
import type { Registry } from '@core/registry';
import type { ReaderSetLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemFilter, ItemsReader } from '@systems/items';
import { C, ItemFlag, type Item, type WorkOrder } from '@core/components';
import type { EntityStore } from '@core/entities';
import { FIRST_WINTER_TIER_GAP, SMOOTH_HALL_MAX, SMOOTH_HALL_MIN, SMOOTH_ROOM_MIN } from './constants';
import type { DwarvesReader } from './reader';
import { recipeInputFilter, type RecipeRow as OperateRecipe } from '@systems/workshops/operate';
import type { WorkshopsReader } from '@systems/workshops/reader';
import { bestQuality } from '@systems/workshops/quality';

/** The whim's draw: a stream of its own, so a game without a Thane draws the same numbers. */
export const WHIMS_STREAM = '10.whims';

/** A row of `whims.json`. */
export interface WhimRow {
  readonly id: string;
  readonly kind: WhimKind;
  /** An item id (a room whim's building type, which is also its item), or `any`; none for `tier` and `engraved`. */
  readonly item?: string;
  /** A room whim's second building type, wanted beside the first. */
  readonly also?: string;
  readonly material?: string;
  readonly quality?: number;
  readonly bedding?: 'feather';
  readonly zone?: string;
  /** The zone is the Thane's own. */
  readonly thane?: boolean;
  readonly count: number;
  /** `first`: a row the first winter is drawn from; `only`: that, and drawn in winters alone; `last`: drawn in the first winter alone, when none of the others is possible. */
  readonly winter?: 'first' | 'only' | 'last';
  readonly text: string;
}

/** `stock`, `room`, `tier` (the hall a tier up), `engraved` (the Thane's bedroom engraved) and `smoothed` (the stone of the hall, or of the Thane's bedroom, smoothed). */
export type WhimKind = 'stock' | 'room' | 'tier' | 'engraved' | 'smoothed';

/** The highest room tier (royal): a `tier` whim is not possible at it. */
const TOP_ROOM_TIER = 5;

/**
 * The saved whim of the season: its row, the tick it was set and, for a `tier` whim, the tier wished
 * for (the hall's tier at the draw, plus one) (`DwarvesState.whim`).
 */
export interface Whim {
  readonly id: string;
  readonly setTick: number;
  readonly target?: number;
  /** Judged met already this season; absent: not yet, and in older saves. */
  readonly met?: true;
}

interface ItemRow { readonly id: string; readonly tags?: readonly string[]; readonly quality?: boolean }
type RecipeInput = OperateRecipe['inputs'][number];
/** A recipe row as the draw reads it: 12's, with its outputs' material rule read as one shape. */
interface RecipeRow {
  readonly id: string;
  readonly workshop: string;
  readonly skill: string;
  readonly quality: boolean;
  readonly inputs: readonly RecipeInput[];
  readonly outputs: readonly {
    readonly item: string;
    readonly material: { readonly fixed?: string; readonly alloy?: string; readonly plantDrink?: boolean; readonly from?: string; readonly index?: number; readonly stage?: string };
  }[];
}

/** The whims of the content, in registry order; [] without the table. */
export function whimRows(registry: Registry): WhimRow[] {
  if (!registry.hasTable('whims')) return [];
  const table = registry.table<WhimRow>('whims');
  return table.ids().map((id) => table.byId(id) as WhimRow);
}

/** The stock a whim counts: its item type, of its material and quality when it names them. */
function stockFilter(registry: Registry, row: WhimRow): ItemFilter | null {
  if (row.item === undefined) return null;
  const items = registry.table<ItemRow>('items');
  const materials = registry.table('materials');
  const filter: ItemFilter = {};
  if (row.item !== 'any') {
    if (!items.has(row.item)) return null;
    filter.type = items.index(row.item);
  }
  if (row.material !== undefined) {
    if (!materials.has(row.material)) return null;
    filter.materialId = materials.index(row.material);
  }
  if (row.quality !== undefined) filter.minQuality = row.quality;
  return filter;
}

/**
 * The built buildings that answer a room whim: of its type and material, made up as it says, of its
 * quality or better (the building's item), in its zone; with a second type, the fewer of the two.
 */
function roomMatches(readers: ReaderSetLike, registry: Registry, row: WhimRow, thaneId: EntityId): number {
  return Math.min(...whimPieces(readers, registry, row, thaneId).map((piece) => piece.inPlace));
}

/** One building type a room whim asks for: how many answer it in its zone, and those that would but stand somewhere else. */
export interface WhimPiece {
  /** The building type, which is also its item type. */
  readonly item: string;
  readonly inPlace: number;
  readonly elsewhere: readonly EntityId[];
}

/** `10` § The Thane's whim: the types a `room` whim asks for (one or two), each with what stands of it. */
export function whimPieces(readers: ReaderSetLike, registry: Registry, row: WhimRow, thaneId: EntityId): WhimPiece[] {
  return [row.item ?? '', ...(row.also === undefined ? [] : [row.also])].map((type) => roomPiece(readers, registry, row, type, thaneId));
}

/** A building stands where a room whim wants it. A dining hall's furniture counts in the hearth hall too, where a young hall eats, zoned or only the hearth's square. */
function inWhimZone(b14: BuildingsReader, row: WhimRow, footprint: readonly TileIndex[], thaneId: EntityId): boolean {
  const zones = new Set(footprint.flatMap((t) => b14.zonesAt(t)));
  if (Array.from(zones).some((z) => (row.zone === undefined || b14.zone(z)?.type === row.zone) && (row.thane !== true || (thaneId !== 0 && b14.ownerOf(z) === thaneId)))) return true;
  if (row.zone !== 'dining_hall') return false;
  if (Array.from(zones).some((z) => b14.zone(z)?.type === 'hearth_hall')) return true;
  const hall = b14.hearthHallTiles();
  return footprint.some((t) => hall.includes(t));
}

function roomPiece(readers: ReaderSetLike, registry: Registry, row: WhimRow, type: string, thaneId: EntityId): WhimPiece {
  const none: WhimPiece = { item: type, inPlace: 0, elsewhere: [] };
  if (!readers.has('14')) return none;
  const b14 = readers.of<BuildingsReader>('14');
  const items13 = readers.has('13') ? readers.of<ItemsReader>('13') : null;
  const materials = registry.table('materials');
  const material = row.material === undefined ? -1 : materials.has(row.material) ? materials.index(row.material) : -2;
  if (material === -2) return none;
  let inPlace = 0;
  const elsewhere: EntityId[] = [];
  for (const id of b14.byType(type)) {
    const b = b14.get(id);
    if (b === undefined || b.state !== 'built') continue;
    if (material >= 0 && b.material !== material) continue;
    if (row.quality !== undefined && (b.itemId === 0 || (items13?.get(b.itemId)?.quality ?? 0) < row.quality)) continue;
    if (row.bedding !== undefined && b14.bedding(id) !== row.bedding) continue;
    if (inWhimZone(b14, row, b.footprint, thaneId)) inPlace += 1;
    else elsewhere.push(id);
  }
  return { item: type, inPlace, elsewhere };
}

/**
 * `10` § The Thane's whim, judged: a `stock` whim has at least `count` units of its item in stock
 * (available: not forbidden, reserved, owned or installed); a `room` whim has `count` built buildings
 * of its type in a zone of its type (the Thane's own when it says so); a `tier` whim's hall is of the
 * tier wished for or above; an `engraved` whim's bedroom has every smoothed tile engraved.
 */
export function whimMet(readers: ReaderSetLike, registry: Registry, row: WhimRow, thaneId: EntityId, whim?: Whim): boolean {
  const p = whimProgress(readers, registry, row, thaneId, whim);
  return p.count > 0 && p.have >= p.count;
}

/** The Thane's bedroom, or 0. */
function thaneBedroom(readers: ReaderSetLike, thaneId: EntityId): EntityId {
  return thaneId === 0 || !readers.has('14') ? 0 : readers.of<BuildingsReader>('14').bedroomOf(thaneId);
}

/** The hearth hall's zone, or 0 while the hall is only the hearth's square. */
function hallZone(readers: ReaderSetLike): EntityId {
  if (!readers.has('14')) return 0;
  const b14 = readers.of<BuildingsReader>('14');
  const tile = b14.hearthHallTiles()[0];
  const zone = tile === undefined ? 0 : b14.zoneAt(tile);
  return zone !== 0 && b14.zone(zone)?.type === 'hearth_hall' ? zone : 0;
}

/** What the walls and floors of a `smoothed` whim's room are, the hearth hall's zone or the Thane's bedroom, or undefined without one. */
function smoothDiagnostics(readers: ReaderSetLike, row: WhimRow, thaneId: EntityId): ReturnType<BuildingsReader['roomDiagnostics']> {
  const hall = row.thane === true ? thaneBedroom(readers, thaneId) : hallZone(readers);
  return hall === 0 ? undefined : readers.of<BuildingsReader>('14').roomDiagnostics(hall);
}

/**
 * How much of a whim the fortress has now, against what it asks, as the judgement counts them: units
 * of its item in stock (available) for a `stock` whim, built buildings that answer it for a `room`
 * whim, the hall's tier against the tier wished for for a `tier` whim, and the engraved tiles against
 * the engraved and smoothed ones of the Thane's bedroom for an `engraved` whim (0 of 0 without one),
 * and the worked tiles of the room's natural stone against all of it for a `smoothed` one.
 */
export function whimProgress(readers: ReaderSetLike, registry: Registry, row: WhimRow, thaneId: EntityId, whim?: Whim): { have: number; count: number } {
  if (row.kind === 'room') return { have: roomMatches(readers, registry, row, thaneId), count: row.count };
  if (row.kind === 'tier') {
    const have = readers.has('14') ? readers.of<BuildingsReader>('14').hearthHallTier() : 0;
    return { have, count: whim?.target ?? Math.min(TOP_ROOM_TIER, have + 1) };
  }
  if (row.kind === 'smoothed') {
    const d = smoothDiagnostics(readers, row, thaneId);
    return d === undefined ? { have: 0, count: 0 } : { have: d.plainSmoothed + d.engraved, count: d.rough + d.plainSmoothed + d.engraved };
  }
  if (row.kind === 'engraved') {
    const room = thaneBedroom(readers, thaneId);
    const d = room === 0 ? undefined : readers.of<BuildingsReader>('14').roomDiagnostics(room);
    return d === undefined ? { have: 0, count: 0 } : { have: d.engraved, count: d.engraved + d.plainSmoothed };
  }
  const filter = stockFilter(registry, row);
  if (filter === null || !readers.has('13')) return { have: 0, count: row.count };
  return { have: readers.of<ItemsReader>('13').countAvailable(filter), count: row.count };
}

/** The item types whose id or tags answer a recipe input's `match` (alternatives split on `|`). */
function answering(registry: Registry, match: string): number[] {
  const items = registry.table<ItemRow>('items');
  const names = match.split('|');
  return items.ids().filter((id) => names.includes(id) || (items.byId(id)?.tags ?? []).some((t) => names.includes(t)))
    .map((id) => items.index(id));
}

/** What the draw reads beyond the readers: the dwarves' skills and the stuffing of the fortress's items. */
export interface WhimFacts {
  /** The highest level of a skill among the fortress's dwarves (0 with none). */
  bestSkill(skillId: string): number;
  /** Units of an item type stuffed with a material (`Item.stuffing`) in stock (available). */
  stuffedInStock(type: number, material: number): number;
  /**
   * Units that answer `match` lying in the fortress: in stock (available) or held there for the
   * moment (forbidden, reserved by a job, at the trade depot); not carried, owned, installed, a
   * merchant's or foreign.
   */
  lyingInStock(match: (it: Item) => boolean): number;
}

/** Not in stock (available). */
export const HELD = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed;
/** Not the fortress's to count as lying in its stock: a dwarf's own, installed, a merchant's or foreign. */
const NOT_LYING = ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed;

/** The draw's facts from the dwarves' reader and the entities. */
export function whimFacts(dwarves: Pick<DwarvesReader, 'list' | 'skill'>, entities: Pick<EntityStore, 'with' | 'get'>): WhimFacts {
  return {
    bestSkill: (skillId) => dwarves.list().reduce((best, id) => Math.max(best, dwarves.skill(id, skillId)), 0),
    stuffedInStock: (type, material) => {
      let n = 0;
      for (const id of entities.with(C.Item)) {
        const it = entities.get(id, C.Item);
        if (it === undefined || it.type !== type || it.stuffing !== material || (it.flags & HELD) !== 0 || it.carriedBy !== 0) continue;
        n += it.count;
      }
      return n;
    },
    lyingInStock: (match) => {
      let n = 0;
      for (const id of entities.with(C.Item)) {
        const it = entities.get(id, C.Item);
        if (it === undefined || it.carriedBy !== 0 || (it.flags & NOT_LYING) !== 0 || !match(it)) continue;
        n += it.count;
      }
      return n;
    },
  };
}

/**
 * `10` § The Thane's whim, the draw: the fortress already has what a row asks, so it is no wish. A
 * `stock` row counts its units lying in the fortress (`WhimFacts.lyingInStock`): those in stock as
 * the judgement counts them, and those held there for the moment, forbidden, reserved by a job or at
 * the trade depot, which are the fortress's all the same. Any other row has it as its judgement says.
 */
export function whimHad(readers: ReaderSetLike, registry: Registry, row: WhimRow, thaneId: EntityId, facts: WhimFacts): boolean {
  if (whimMet(readers, registry, row, thaneId)) return true;
  if (row.kind !== 'stock') return false;
  const filter = stockFilter(registry, row);
  if (filter === null) return false;
  const items = registry.table<ItemRow>('items');
  const have = facts.lyingInStock((it) => (filter.type === undefined || it.type === filter.type)
    && (filter.materialId === undefined || it.material === filter.materialId)
    && (filter.minQuality === undefined || (items.byIndex(it.type)?.quality === true && it.quality >= filter.minQuality)));
  return have >= row.count;
}

/** An order for nothing in particular: a recipe input's filter with no material chosen. */
const NO_ORDER: WorkOrder = { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null };

/** One look at the fortress for the draw: its stock, its built workshops' recipes and its dwarves. */
interface Hand {
  readonly registry: Registry;
  readonly items: ItemsReader;
  readonly recipes: readonly RecipeRow[];
  readonly facts: WhimFacts;
}

/** The recipes the fortress knows at its built workshops (a magma variant counts as its workshop), in registry order. */
function builtRecipes(readers: ReaderSetLike, registry: Registry): RecipeRow[] {
  const b14 = readers.of<BuildingsReader>('14');
  const builtTypes = new Set<string>();
  for (const type of b14.types()) {
    if (type.category !== 'workshop') continue;
    if (!b14.byType(type.id).some((id) => b14.get(id)?.state === 'built')) continue;
    builtTypes.add(type.id);
    const variantOf = (type as { magmaVariantOf?: string }).magmaVariantOf;
    if (variantOf !== undefined) builtTypes.add(variantOf);
  }
  if (builtTypes.size === 0) return [];
  const recipes = registry.table<RecipeRow>('recipes');
  // 12 § Studies: the Thane wishes only for what the fortress has worked out how to make.
  const known = readers.has('12') ? readers.of<WorkshopsReader>('12') : null;
  return recipes.ids().map((id) => recipes.byId(id) as RecipeRow).filter((r) => builtTypes.has(r.workshop) && (known === null || known.knowsRecipe(r.id)));
}

/** `count` units answering a recipe input are in stock (available), of one material when it asks for the same. */
function inStock(hand: Hand, input: RecipeInput): boolean {
  const filter = recipeInputFilter(hand.registry, input, NO_ORDER);
  if (input.sameMaterial !== true) return hand.items.countAvailable(filter) >= input.count;
  const materials = hand.registry.table('materials');
  const ids = filter.materialIds ?? (filter.materialId !== undefined ? [filter.materialId] : materials.ids().map((id) => materials.index(id)));
  const one: ItemFilter = { ...filter };
  delete one.materialIds;
  return ids.some((m) => hand.items.countAvailable({ ...one, materialId: m }) >= input.count);
}

/** The material ids an item filter takes (its material, materials or class), or null for any. */
function filterMaterials(registry: Registry, filter: ItemFilter): number[] | null {
  const materials = registry.table<{ id: string; class: string }>('materials');
  let ids: number[] | null = null;
  const keep = (next: number[]): void => { ids = ids === null ? next : ids.filter((m) => next.includes(m)); };
  if (filter.materialId !== undefined) keep([filter.materialId]);
  if (filter.materialIds !== undefined) keep([...filter.materialIds]);
  if (filter.materialClass !== undefined) keep(materials.ids().filter((id) => materials.byId(id)?.class === filter.materialClass).map((id) => materials.index(id)));
  return ids;
}

/**
 * A recipe's output answers an input: its type answers the match, and its material is one the input
 * takes. The recipe as it must run for that: unchanged when it fixes the output's material or the
 * input takes any; with its source input held to the materials the input takes when the output's
 * material comes from it; a brew's drink, the plant's, is taken as it is. Null when it does not answer.
 */
function madeFor(hand: Hand, recipe: RecipeRow, out: RecipeRow['outputs'][number], input: RecipeInput): RecipeRow | null {
  const registry = hand.registry;
  const items = registry.table<ItemRow>('items');
  if (!items.has(out.item) || !answering(registry, input.match).includes(items.index(out.item))) return null;
  const takes = filterMaterials(registry, recipeInputFilter(registry, input, NO_ORDER));
  if (takes === null) return recipe;
  const materials = registry.table('materials');
  const fixed = out.material.fixed ?? out.material.alloy;
  if (fixed !== undefined) return materials.has(fixed) && takes.includes(materials.index(fixed)) ? recipe : null;
  if (out.material.plantDrink === true) return recipe;
  if (out.material.from !== 'input' || out.material.stage !== undefined) return null;
  const index = out.material.index ?? 0;
  const source = recipe.inputs[index];
  if (source === undefined) return null;
  const own = filterMaterials(registry, recipeInputFilter(registry, source, NO_ORDER));
  const allowed = own === null ? takes : takes.filter((m) => own.includes(m));
  if (allowed.length === 0) return null;
  const held: RecipeInput = { match: source.match, count: source.count, materials: allowed.map((m) => materials.byIndex(m)?.id ?? ''), ...(source.sameMaterial === undefined ? {} : { sameMaterial: source.sameMaterial }) };
  return { ...recipe, inputs: recipe.inputs.map((i, k) => (k === index ? held : i)) };
}

/** An input is at hand: in stock, or (`depth` 1) made at a built workshop by a recipe whose own inputs are in stock. */
function inputAtHand(hand: Hand, input: RecipeInput, depth: number): boolean {
  if (inStock(hand, input)) return true;
  if (depth === 0) return false;
  return hand.recipes.some((r) => r.outputs.some((out) => {
    const made = madeFor(hand, r, out, input);
    return made !== null && recipeAtHand(hand, made, depth - 1);
  }));
}

/** Every input of a recipe is at hand; `stuffing`, a material its last input (the stuffing, 12 § Operation) must be of. */
function recipeAtHand(hand: Hand, recipe: RecipeRow, depth: number, stuffing?: string): boolean {
  const last = recipe.inputs.length - 1;
  return recipe.inputs.every((input, i) => {
    if (stuffing === undefined || i !== last) return inputAtHand(hand, input, depth);
    const stuffed: RecipeInput = { match: input.match, count: input.count, material: stuffing, ...(input.sameMaterial === undefined ? {} : { sameMaterial: input.sameMaterial }) };
    return inputAtHand(hand, stuffed, depth);
  });
}

/** A row of a quality takes a quality recipe and a dwarf whose highest roll there reaches it (`12` § Quality). */
function skilled(hand: Hand, recipe: RecipeRow, quality: number | undefined): boolean {
  if (quality === undefined) return true;
  return recipe.quality && bestQuality(hand.facts.bestSkill(recipe.skill)) >= quality;
}

/**
 * A room whim made up with a stuffing (a featherbed): each item its building wants (a bedding, a
 * pillow) is in stock stuffed with it, or a built workshop makes it from inputs at hand, its stuffing
 * of that material.
 */
function stuffingAtHand(hand: Hand, readers: ReaderSetLike, row: WhimRow): boolean {
  if (row.bedding === undefined) return true;
  const materials = hand.registry.table('materials');
  if (!materials.has(row.bedding)) return false;
  const stuffing = materials.index(row.bedding);
  const items = hand.registry.table<ItemRow>('items');
  const type = readers.of<BuildingsReader>('14').types().find((t) => t.id === row.item) as { wants?: readonly { match: string; count: number }[] } | undefined;
  return (type?.wants ?? []).every((want) => {
    if (!items.has(want.match)) return false;
    if (hand.facts.stuffedInStock(items.index(want.match), stuffing) >= want.count) return true;
    return hand.recipes.some((r) => r.outputs.some((out) => out.item === want.match) && recipeAtHand(hand, r, 1, row.bedding));
  });
}

/**
 * `10` § The Thane's whim, possible: its item type is in the content, and one such item (of its
 * material and quality) is in stock, or a built workshop has a recipe that makes the type, of the
 * named material when there is one (the recipe fixes its output's material to it, or makes it from an
 * input of which an item of that material is in stock), whose inputs are at hand: each in stock, or
 * made at a built workshop from what is in stock. `any` item takes any quality recipe; a row of a
 * quality takes a quality recipe and a dwarf whose skill could roll that quality. A room whim made up
 * with a stuffing also needs the bedding and pillow of that stuffing at hand, and a bed already built
 * counts as its bed.
 */
export function whimPossible(readers: ReaderSetLike, registry: Registry, row: WhimRow, facts: WhimFacts, thaneId: EntityId = 0): boolean {
  if (!readers.has('14')) return false;
  if (row.kind === 'tier') {
    const b14 = readers.of<BuildingsReader>('14');
    return b14.hearthHallTiles().length > 0 && b14.hearthHallTier() < TOP_ROOM_TIER;
  }
  if (row.kind === 'smoothed') {
    const rough = smoothDiagnostics(readers, row, thaneId)?.rough ?? 0;
    return rough >= (row.thane === true ? SMOOTH_ROOM_MIN : SMOOTH_HALL_MIN) && rough <= SMOOTH_HALL_MAX;
  }
  if (row.kind === 'engraved') {
    const room = thaneBedroom(readers, thaneId);
    return room !== 0 && (readers.of<BuildingsReader>('14').roomDiagnostics(room)?.plainSmoothed ?? 0) > 0;
  }
  if (row.also !== undefined && !itemPossible(readers, registry, { ...row, item: row.also }, facts)) return false;
  return itemPossible(readers, registry, row, facts);
}

/** The room score the hearth hall lacks of its next tier; no end of it for a hall not zoned, or one zoned that does not count as a hearth hall yet. */
function tierGap(readers: ReaderSetLike, registry: Registry): number {
  const b14 = readers.of<BuildingsReader>('14');
  const hall = hallZone(readers);
  const score = hall === 0 ? undefined : b14.roomScore(hall);
  const tiers = registry.table<{ id: string; tier: number; score: number }>('roomTiers');
  const next = tiers.ids().map((id) => tiers.byId(id)).find((t) => t?.tier === b14.hearthHallTier() + 1);
  return score === undefined || next === undefined || score.tier !== b14.hearthHallTier() ? Infinity : next.score - score.score;
}

/**
 * `10` § The Thane's whim, the rows a season is drawn from. In the winter of Year 1 they are the rows
 * marked for it, which stone, wood and work indoors meet, a hall's next tier only when it is near; while
 * there is none of them, the row that takes nothing but work, or none. In every other season they are all that are
 * possible, without that row, and without a winter's own outside winter. A row
 * the hall has already is no wish. Last season's row is left out while another is possible, and one not
 * met then is left out in any case, but for the first winter's.
 */
export function whimsToDraw(readers: ReaderSetLike, registry: Registry, facts: WhimFacts, thaneId: EntityId, when: { readonly winter: boolean; readonly first: boolean }, last: { readonly id: string | null; readonly missed: boolean }): WhimRow[] {
  const rows = whimRows(registry);
  const wanted = rows.filter((row) => whimPossible(readers, registry, row, facts, thaneId) && !whimHad(readers, registry, row, thaneId, facts));
  const others = (all: readonly WhimRow[]): WhimRow[] => all.filter((row) => row.id !== last.id);
  if (when.winter && when.first) {
    const near = wanted.filter((row) => row.winter !== undefined && row.winter !== 'last' && (row.kind !== 'tier' || tierGap(readers, registry) <= FIRST_WINTER_TIER_GAP));
    if (near.length > 0) return others(near).length > 0 ? others(near) : near;
    return wanted.filter((row) => row.winter === 'last');
  }
  const all = wanted.filter((row) => row.winter !== 'last' && (when.winter || row.winter !== 'only'));
  return last.missed || all.length > 1 ? others(all) : all;
}

/** A `stock` or `room` row's item could be had: in stock, or made from what is at hand. */
function itemPossible(readers: ReaderSetLike, registry: Registry, row: WhimRow, facts: WhimFacts): boolean {
  const filter = stockFilter(registry, row);
  if (filter === null || !readers.has('13') || !readers.has('14')) return false;
  const items13 = readers.of<ItemsReader>('13');
  const b14 = readers.of<BuildingsReader>('14');
  const hand: Hand = { registry, items: items13, recipes: builtRecipes(readers, registry), facts };
  if (!stuffingAtHand(hand, readers, row)) return false;
  if (items13.countAvailable(filter) > 0) return true;
  if (row.bedding !== undefined && b14.byType(row.item ?? '').some((id) => b14.get(id)?.state === 'built')) return true;
  const materials = registry.table('materials');
  for (const recipe of hand.recipes) {
    if (!skilled(hand, recipe, row.quality)) continue;
    if (row.item === 'any') {
      if (recipe.quality && recipeAtHand(hand, recipe, 1)) return true;
      continue;
    }
    for (const out of recipe.outputs) {
      if (out.item !== row.item) continue;
      let ofMaterial = row.material === undefined || out.material.fixed === row.material;
      if (!ofMaterial && row.material !== undefined && out.material.from === 'input' && materials.has(row.material)) {
        const input = recipe.inputs[out.material.index ?? 0];
        const types = input === undefined ? [] : answering(registry, input.match);
        ofMaterial = types.length > 0 && items13.countAvailable({ types, materialId: materials.index(row.material) }) > 0;
      }
      if (ofMaterial && recipeAtHand(hand, recipe, 1)) return true;
    }
  }
  return false;
}
