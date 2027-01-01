/**
 * The hall's drink against what it drinks, and its food by the food hint's mark (24 § Announcements
 * and the log, Drink runs low; `fortress-screen.md`, the stock bar): what the stock bar colours and
 * the drink line tells. Read-only: every reader it calls is a pure query.
 *
 * The hall is the walker region (22) most of the living dwarves stand in. Its drink is the units lying
 * there that it may drink: not those behind a locked door or a wall, forbidden, or at the trade depot. A
 * hall with water to drink in reach (a working well, a brook that has not frozen) is low only when none
 * is left: ale is then a comfort, and its want a walk to the water and no danger. Late in autumn water that
 * winter freezes is no such water: the hall is told while there is still time to brew.
 */
import { C, ItemFlag, type WorkOrder } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { RecipeRow, WorkshopsReader } from '@systems/workshops';
import { DRINK_FROST_DAY, DRINK_LOW_DAYS, HINT_FOOD_DAYS } from './constants';
import { drinkFor, drinkGone, foodFor } from './larder-days';
import { buildingName, inputLack, lackItemName, matchName, waitingFor, workshopBlockText, type MessageEnv } from './messages';
import type { Strings } from './strings';

/** The hall's drink: the units it may drink, those it may not get at, and the dwarves who drink them. */
export interface DrinkStock {
  readonly left: number;
  /** Units of the fortress's own that are locked away, forbidden or at the trade depot. */
  readonly away: number;
  readonly dwarves: number;
  /** Where the hall drinks water instead, and how far that is; absent with no water in reach. */
  readonly water?: { readonly at: TileIndex; readonly tiles: number };
  /** The water in reach freezes in winter, and winter is near: the drink has to last. */
  readonly freezes?: true;
}

/** The season's index. */
const AUTUMN = 2;

/** The units `DRINK_LOW_DAYS` days of drinking take. */
function drinkMark(dwarves: number): number {
  return drinkFor(dwarves, DRINK_LOW_DAYS);
}

/** The walker label most of the living dwarves stand in, with a tile of it to search from; null with none. */
function hallOf(readers: ReaderSet, dwarves: readonly EntityId[]): { label: number; from: TileIndex } | null {
  if (!readers.has('pathing')) return null;
  const counts = new Map<number, { n: number; from: TileIndex }>();
  for (const id of dwarves) {
    const p = readers.entities.get(id, C.Position);
    if (p === undefined) continue;
    const from = readers.map.index(p.x, p.y, p.z);
    const label = readers.pathing.labelOf(from, 'walker');
    if (label === 0) continue;
    const entry = counts.get(label);
    if (entry === undefined) counts.set(label, { n: 1, from });
    else entry.n += 1;
  }
  let best: { label: number; n: number; from: TileIndex } | null = null;
  for (const [label, { n, from }] of counts) if (best === null || n > best.n || (n === best.n && label < best.label)) best = { label, n, from };
  return best;
}

/** The hall's drink now, or null when there is no one to drink or nothing to read. */
export function drinkStock(readers: ReaderSet): DrinkStock | null {
  if (!readers.has('10') || !readers.has('13')) return null;
  const list = readers.of<DwarvesReader>('10').list();
  if (list.length === 0) return null;
  const items = readers.of<ItemsReader>('13');
  const hall = hallOf(readers, list);
  let left = 0;
  let away = 0;
  for (const id of items.ofTypes(items.stockedTypes().filter((type) => items.def(type)?.drinkable === true))) {
    const it = items.get(id);
    if (it === undefined || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
    const tile = items.tileOf(id);
    const label = hall === null || tile < 0 ? 0 : readers.pathing.labelOf(tile, 'walker');
    // A unit a hauler or a drinker holds is still the hall's; so is one on a tile no region covers.
    if ((it.flags & (ItemFlag.Forbidden | ItemFlag.AtDepot)) !== 0 || (label !== 0 && label !== hall?.label)) away += it.count;
    else left += it.count;
  }
  return { left, away, dwarves: list.length };
}

/** The water the hall has to drink in reach: from the hearth (the wagon), when it stands with the hall, or from where a dwarf of it is; null for none. `inWinter`: only water that does not freeze then. */
function hallWater(readers: ReaderSet, inWinter = false): DrinkStock['water'] | null {
  const dwarves = readers.of<DwarvesReader>('10');
  const hall = hallOf(readers, dwarves.list());
  if (hall === null) return null;
  const { map } = readers;
  const waterFrom = (from: TileIndex): DrinkStock['water'] | null => {
    const at = dwarves.drinkingWater(from, inWinter);
    if (at < 0) return null;
    const [a, b] = [map.unpack(from), map.unpack(at)];
    return { at, tiles: Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) + Math.abs(a.z - b.z) };
  };
  if (readers.has('14')) {
    const buildings = readers.of<BuildingsReader>('14');
    const home = buildings.get(buildings.hearth() || buildings.wagon());
    const { pathing } = readers;
    const at = home === undefined ? undefined : map.unpack(home.origin);
    for (let dy = -1; at !== undefined && dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (!map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
      const tile = map.index(at.x + dx, at.y + dy, at.z);
      if (pathing.labelOf(tile, 'walker') === hall.label && pathing.passable(tile, 'walker')) return waterFrom(tile) ?? waterFrom(hall.from);
    }
  }
  return waterFrom(hall.from);
}

/** What the last look found: whether the food is low, and the hall's drink while it is low. */
export interface LowStocks {
  readonly food: boolean;
  readonly drink: DrinkStock | null;
}

const NONE: LowStocks = { food: false, drink: null };

/** Looks at the stores now. Nothing is low on the fortress's first day, before the wagon is unpacked. */
export function lowStocks(readers: ReaderSet): LowStocks {
  if (readers.calendar.tick < TICKS_PER_DAY || !readers.has('10') || !readers.has('13')) return NONE;
  const population = readers.of<DwarvesReader>('10').population();
  if (population <= 0) return NONE;
  const food = readers.of<ItemsReader>('13').countMatching({ edible: true }) < foodFor(population, HINT_FOOD_DAYS);
  const stock = drinkStock(readers);
  if (stock === null || stock.left >= drinkMark(stock.dwarves)) return { food, drink: null };
  const water = hallWater(readers);
  if (water === null || water === undefined) return { food, drink: stock };
  const { season, dayOfSeason } = readers.calendar;
  if (season === AUTUMN && dayOfSeason >= DRINK_FROST_DAY && hallWater(readers, true) === null) return { food, drink: { ...stock, freezes: true, ...(stock.left === 0 ? { water } : {}) } };
  return { food, drink: stock.left === 0 ? { ...stock, water } : null };
}

/** {@link lowStocks} as the bar asks it, each frame: looked at once a game hour. Presentation state, not saved. */
export class StockWatch {
  private hour = -1;
  private of: ReaderSet | null = null;
  private found: LowStocks = NONE;

  low(readers: ReaderSet): LowStocks {
    const hour = Math.floor(readers.calendar.tick / TICKS_PER_HOUR);
    if (hour !== this.hour || readers !== this.of) {
      this.hour = hour;
      this.of = readers;
      this.found = lowStocks(readers);
    }
    return this.found;
  }
}

/** The line of the food a standing order eats, as last told (saved in the UI state): the food there was, and when. */
export interface FoodTold {
  readonly food: number;
  readonly tick: number;
}

/** The drink line last told (saved in the UI state): 0 that none is left but there is water, 1 that it runs low, 2 that none is left, and when. */
export interface DrinkTold {
  readonly level: 0 | 1 | 2;
  readonly tick: number;
}

/**
 * What the drink line has to tell now, given what it told last: once that the drink runs low, once more when
 * none is left, and then nothing until the hall has held twice the mark, or a season has gone by. A hall with
 * water in reach is told once, when none is left; should its water go, or be about to freeze, the other two are still news.
 */
export function drinkNews(readers: ReaderSet, low: LowStocks, told: DrinkTold | null): { told: DrinkTold | null; tell: DrinkStock | null } {
  const tick = readers.calendar.tick;
  if (low.drink === null) {
    if (told === null) return { told, tell: null };
    const stock = drinkStock(readers);
    return { told: stock !== null && stock.left >= 2 * drinkMark(stock.dwarves) ? null : told, tell: null };
  }
  const { water, freezes, left } = low.drink;
  const level = freezes === true ? 1 : water !== undefined ? 0 : left === 0 ? 2 : 1;
  if (told !== null && level <= told.level && tick - told.tick < DAYS_PER_SEASON * TICKS_PER_DAY) return { told, tell: null };
  return { told: { level, tick }, tell: low.drink };
}

/** The workshop type that makes drink. */
const STILL = 'still';

/**
 * Why no more drink is on its way, or that it is, in a sentence: the brew under way, the brew nobody has
 * taken (under a Hearth alert nobody will, which it says), then the first standing brew order's own reason, no order, or no still. `focus` is the still it is about.
 */
export function brewWords(env: MessageEnv): { key?: string; text: string; focus: TileIndex | undefined } {
  const { readers, strings } = env;
  const say = (key: string, still?: EntityId, params: Readonly<Record<string, string | number>> = {}): { key: string; text: string; focus: TileIndex | undefined } => ({
    key,
    text: strings.get(`announce.drink_low.${key}`, { still: still === undefined ? '' : buildingName(env, still), ...params }),
    focus: still === undefined ? undefined : readers.of<BuildingsReader>('14').get(still)?.footprint[0],
  });
  if (!readers.has('12') || !readers.has('14')) return { text: '', focus: undefined };
  const buildings = readers.of<BuildingsReader>('14');
  const stills = buildings.byType(STILL).filter((id) => buildings.get(id)?.state === 'built');
  const first = stills[0];
  if (first === undefined) return say('no_still');
  const workshops = readers.of<WorkshopsReader>('12');
  const brews = new Map(workshops.recipesFor(STILL).filter((recipe) => makesDrink(env.registry, recipe)).map((recipe) => [recipe.id, recipe]));
  const jobs = !readers.has('11') ? [] : readers.of<JobsReader>('11').list()
    .filter((job) => job.state !== 'blocked' && job.target.kind === 'building' && stills.includes(job.target.ref) && brews.has(String(job.data['recipe'])));
  const working = jobs.find((job) => job.state !== 'open');
  if (working !== undefined) return say('brewing', working.target.ref);
  if (jobs[0] !== undefined) return say(readers.has('16') && readers.of<CombatReader>('16').alert() === 'hearth' ? 'no_brewer_hearth' : 'no_brewer', jobs[0].target.ref);
  let small: { order: WorkOrder; still: EntityId } | null = null;
  let held: { still: EntityId; recipe: RecipeRow; order: WorkOrder; reason: string } | null = null;
  for (const { workshopId, order } of workshops.allOrders()) {
    const recipe = workshops.recipe(order.recipe);
    if (recipe === undefined || !brews.has(recipe.id) || (order.mode === 'once' && order.remaining <= 0)) continue;
    for (const still of workshopId === 0 ? stills : stills.filter((id) => id === workshopId)) {
      if (order.mode === 'maintain' && workshops.orderStock(order) >= order.threshold) { small ??= { order, still }; continue; }
      const { reason } = workshops.isRunnable(recipe.id, still, order);
      if (reason === null) return say('ordered', still);
      held ??= { still, recipe, order, reason };
    }
  }
  if (held === null) return small === null ? say('no_order', first) : say('small_order', small.still, { n: small.order.threshold });
  const lack = inputLack(env, held.recipe, held.reason, held.order);
  if (lack !== null) return say('no_input', held.still, { input: lackItemName(env, { ...lack }), have: lack.have, need: lack.need });
  if (held.recipe.container !== undefined && waitingFor(env, held.reason)?.match === held.recipe.container) return say('no_container', held.still, { container: matchName(env.registry, held.recipe.container, 1, strings) });
  return say('reason', held.still, { reason: workshopBlockText(env, held.reason, held.recipe, held.order).replace(/\.$/, '') });
}

/** A recipe that adds to the drink: it makes some, and takes none (a distilling makes ten of twenty). */
export function makesDrink(registry: Registry, recipe: RecipeRow): boolean {
  const items = registry.table<{ id: string; drinkable?: boolean }>('items');
  const drink = (match: string): boolean => match.split('|').some((id) => items.byId(id)?.drinkable === true);
  return recipe.outputs.some((output) => drink(output.item)) && !recipe.inputs.some((input) => drink(input.match));
}

/** Water the player has seen under the open sky is frozen: a mere or a brook that the hall drank from. */
export function outsideFrozen(readers: ReaderSet): boolean {
  if (!readers.has('04')) return false;
  const { map } = readers;
  const fluids = readers.of<{ isFrozen(i: TileIndex): boolean }>('04');
  for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
    const top = map.columnSurfaceZ(x, y);
    for (const z of [top, top - 1, top + 1]) {
      if (!map.inBounds(x, y, z)) continue;
      const tile = map.index(x, y, z);
      if ((map.flagsAt(tile) & TileFlag.Discovered) !== 0 && fluids.isFrozen(tile)) return true;
    }
  }
  return false;
}

/** The drink line's words and place: "Drink is running low: 24 left, about 2 days for 39 dwarves. The still has no plants to brew." */
export function drinkWords(env: MessageEnv, stock: DrinkStock): { text: string; key: string; focus: TileIndex | undefined } {
  const s: Strings = env.strings;
  const days = Math.round(drinkGone(stock.left, stock.dwarves));
  const { water } = stock;
  const key = water !== undefined ? 'announce.drink_water' : stock.left === 0 ? (outsideFrozen(env.readers) ? 'announce.drink_out_frozen' : 'announce.drink_out') : days === 0 ? 'announce.drink_low_today' : 'announce.drink_low';
  const brew = brewWords(env);
  const place = water === undefined ? {} : { ...env.readers.map.unpack(water.at), tiles: water.tiles };
  const head = s.get(key, { left: stock.left, days, n: stock.dwarves, ...place });
  const away = stock.away === 0 ? '' : ` ${s.get('announce.drink_low.away', { away: stock.away })}`;
  const frost = stock.freezes === true ? ` ${s.get('announce.drink_low.freezes')}` : '';
  return { text: `${head}${frost}${away}${brew.text === '' ? '' : ` ${brew.text}`}`, key, focus: brew.focus ?? water?.at };
}
