/**
 * `10` § The lingering, habits: the one small thing a lingerer does at hour 0, by its first trait
 * (`personality-and-thoughts.md` § Habits). `walks` is its haunt's, `keeps_watch` 18's spotting, and
 * `keeps_company` waits for a sitter; the rest are here. A habit that finds nothing to do says nothing.
 */
import { C, ItemFlag, type Item, type Lingering, type Needs } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { liesAsleep } from '@core/movement';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { HealthReader } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import { COMPANY_RELIEF, HABIT_NEAR, HABIT_RADIUS, LINGER_HABIT_DAYS, RATTLE_RADIUS, WEEP_RADIUS } from './constants';

/** The `ItemDestroyed` reason of the mug a greedy one takes. */
const UNACCOUNTED = 'unaccounted';
const MUG = 'mug';
const DRINK = 'drink';
/** Items that are not the hall's to put away or to drink now. */
const TAKEN = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Installed | ItemFlag.Foreign;

/** A row of the habits table. */
export interface HabitRow { readonly id: string; readonly trait: string; readonly text: string }

/** The nights it has lingered, the one it began in included. */
export function nightsOf(l: Lingering, tick: number): number {
  return Math.floor((tick - l.since) / TICKS_PER_DAY) + 1;
}

/** The habit of its first trait; undefined when that trait has none. `left` is the nights it still keeps it, tonight's included. */
export function habitOf(registry: Registry, l: Lingering, tick: number): { readonly row: HabitRow; readonly left: number } | undefined {
  const trait = l.traits[0] === undefined ? undefined : registry.table<{ id: string }>('personality').byIndex(l.traits[0])?.id;
  const rows = registry.table<HabitRow>('habits');
  const row = trait === undefined ? undefined : rows.ids().map((id) => rows.byId(id) as HabitRow).find((h) => h.trait === trait);
  return row === undefined ? undefined : { row, left: Math.max(0, LINGER_HABIT_DAYS + 1 - nightsOf(l, tick)) };
}

/** Whether it keeps the habit `id` tonight. */
export function keepsHabit(registry: Registry, l: Lingering, tick: number, id: string): boolean {
  const habit = habitOf(registry, l, tick);
  return habit !== undefined && habit.row.id === id && habit.left > 0;
}

/** Whether two tiles are on one level and within `radius` of each other. */
export function near(ctx: TickContext, a: TileIndex, b: TileIndex, radius: number): boolean {
  const map = ctx.world.map;
  return a >= 0 && b >= 0 && map.zOf(a) === map.zOf(b) &&
    Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b))) <= radius;
}

function tileOf(ctx: TickContext, id: EntityId): TileIndex {
  return ctx.world.services.movement?.tileOf(id) ?? -1;
}

/** The dwarves awake and conscious within `radius` of a tile, who hear what a habit does there. */
export function awakeNear(ctx: TickContext, dwarves: readonly EntityId[], tile: TileIndex, radius: number): EntityId[] {
  const health = ctx.readers.has('17') ? ctx.readers.of<HealthReader>('17') : null;
  return dwarves.filter((id) => near(ctx, tileOf(ctx, id), tile, radius) && !liesAsleep(ctx.world.entities, ctx.world.map, id) && health?.isConscious(id) !== false);
}

/** Who has the thought of a habit done: everyone awake within hearing, or the one dwarf it touched. */
export function habitThoughts(ctx: TickContext, habit: string, tile: TileIndex, byId: EntityId, dwarves: readonly EntityId[]): { thoughtId: string; id: EntityId }[] {
  if (habit === 'rattles_a_door') return awakeNear(ctx, dwarves, tile, RATTLE_RADIUS).map((id) => ({ thoughtId: 'heard_the_door', id }));
  if (habit === 'weeps') return awakeNear(ctx, dwarves, tile, WEEP_RADIUS).map((id) => ({ thoughtId: 'heard_weeping', id }));
  if (!dwarves.includes(byId)) return [];
  if (habit === 'keeps_company') return [{ thoughtId: 'talked_at_the_dead', id: byId }];
  return habit === 'keeps_its_room' ? [{ thoughtId: 'slept_by_the_dead', id: byId }] : [];
}

export function tell(ctx: TickContext, id: EntityId, habit: string, tile: TileIndex, fields: Readonly<Record<string, unknown>> = {}): void {
  const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
  // For the line of the week: the nights it was done, and the last dwarf or door it touched.
  const { byId, doorId } = fields as { byId?: EntityId; doorId?: EntityId };
  const nights = (l.lately?.nights ?? 0) + (l.lately?.tick === ctx.tick ? 0 : 1);
  ctx.world.entities.add(id, C.Lingering, { ...l, lately: { habit, nights, tick: ctx.tick, ...(byId === undefined ? {} : { byId }), ...(doorId === undefined ? {} : { doorId }) } });
  ctx.emit({ type: 'HabitDone', id, dwarfId: l.dwarfId, name: ctx.world.entities.get(id, C.Creature)?.name ?? '', habit, tile, ...fields });
}

/** The log tells of it: marks the tick, and gives the event's `tell`. */
function told(ctx: TickContext, id: EntityId, habit: string): { tell: string } {
  const entities = ctx.world.entities;
  entities.add(id, C.Lingering, { ...(entities.get(id, C.Lingering) as Lingering), toldTick: ctx.tick });
  return { tell: habit };
}

/** One loose thing within reach that hauling would store, the lowest id, goes to its place in a stockpile. */
function putAway(ctx: TickContext, id: EntityId, at: TileIndex): void {
  const api = ctx.world.services.items;
  if (api === undefined || api === null || !ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13');
  const map = ctx.world.map;
  const loose: EntityId[] = [];
  for (let dy = -HABIT_RADIUS; dy <= HABIT_RADIUS; dy += 1) for (let dx = -HABIT_RADIUS; dx <= HABIT_RADIUS; dx += 1) {
    const tile = map.offset(at, dx, dy, 0);
    if (tile < 0) continue;
    for (const it of items.at(tile)) {
      // A haul nobody has taken up yet is cancelled by the move (13); one on its way has its item reserved.
      const state = items.haulState(it);
      // An artifact is no clutter: it goes to its strongroom by a haul (13 § Stockpiles).
      if (items.get(it)?.art !== undefined) continue;
      if (((items.get(it)?.flags ?? TAKEN) & (TAKEN | ItemFlag.Dump)) === 0 && (state === 'wants' || state === 'job')) loose.push(it);
    }
  }
  const stockpiles = ctx.world.entities.with(C.Stockpile);
  for (const it of loose.sort((a, b) => a - b)) {
    for (const sp of stockpiles) {
      if (!items.stockpileAccepts(sp, it)) continue;
      const slot = items.findSlot(sp, it);
      if (slot === null || !('tile' in slot)) continue;
      const from = items.tileOf(it);
      if (slot.container !== 0) { if (!api.putIn(it, slot.container)) continue; }
      else {
        api.dropAt(it, slot.tile);
        if (slot.merge !== 0) api.merge(slot.merge, it);
      }
      const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
      tell(ctx, id, 'puts_away', from, { itemId: it, ...(l.toldTick === undefined ? told(ctx, id, 'puts_away') : {}) });
      return;
    }
  }
}

/** A mug the nearest table within reach holds is off it, on the table's tile. */
function moveMug(ctx: TickContext, id: EntityId, at: TileIndex): void {
  const api = ctx.world.services.items;
  if (api?.uninstall === undefined || !ctx.readers.has('14')) return;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const type = ctx.registry.table<{ id: string }>('items').index(MUG);
  const mugOf = (table: EntityId): EntityId => buildings.held(table).find((it) => ctx.world.entities.get(it, C.Item)?.type === type) ?? 0;
  const table = nearest(ctx, at, buildings, buildings.byType('table').filter((b) => mugOf(b) !== 0));
  if (table === null) return;
  const itemId = mugOf(table.id);
  api.uninstall(itemId, table.tile);
  // The table holds it no more, and wants another (14 § Building wants).
  const b = ctx.world.entities.get(table.id, C.Building);
  if (b !== undefined) ctx.world.entities.add(table.id, C.Building, { ...b, held: (b.held ?? []).filter((it) => it !== itemId) });
  tell(ctx, id, 'moves_a_mug', table.tile, { itemId });
}

/** The building of `ids` nearest `at` within `HABIT_RADIUS` on its level (the lowest id of equals), with its nearest tile. */
function nearest(ctx: TickContext, at: TileIndex, buildings: BuildingsReader, ids: readonly EntityId[]): { id: EntityId; tile: TileIndex } | null {
  const map = ctx.world.map;
  let best: { id: EntityId; tile: TileIndex; far: number } | null = null;
  for (const id of ids) {
    const b = buildings.get(id);
    if (b?.state !== 'built') continue;
    for (const tile of b.footprint) {
      if (!near(ctx, at, tile, HABIT_RADIUS)) continue;
      const far = Math.max(Math.abs(map.xOf(at) - map.xOf(tile)), Math.abs(map.yOf(at) - map.yOf(tile)));
      if (best === null || far < best.far) best = { id, tile, far };
    }
  }
  return best;
}

/** One unit of the cheapest drink in stock is gone, the lowest id of equals; its material by id, or '' when there is none. */
export function spendDrink(ctx: TickContext, reason: string): string {
  const api = ctx.world.services.items;
  if (api === undefined || api === null || !ctx.readers.has('13')) return '';
  const items = ctx.readers.of<ItemsReader>('13');
  const worth = (id: EntityId, it: Item): number => items.value(id) / Math.max(1, it.count);
  let best: { id: EntityId; it: Item; worth: number } | null = null;
  for (const id of items.ofTypes([ctx.registry.table<{ id: string }>('items').index(DRINK)])) {
    const it = items.get(id);
    if (it === undefined || (it.flags & TAKEN) !== 0 || it.carriedBy !== 0) continue;
    if (best === null || worth(id, it) < best.worth) best = { id, it, worth: worth(id, it) };
  }
  if (best === null) return '';
  api.destroy(best.it.count > 1 ? api.split(best.id, 1) : best.id, reason);
  return ctx.registry.table<{ id: string }>('materials').byIndex(best.it.material)?.id ?? '';
}

/** Hour 0 of a night it stands in: its habit, for `LINGER_HABIT_DAYS` nights. */
export function keepHabit(ctx: TickContext, id: EntityId, dwarves: readonly EntityId[]): void {
  const l = ctx.world.entities.get(id, C.Lingering);
  const at = tileOf(ctx, id);
  if (l === undefined || at < 0) return;
  const habit = habitOf(ctx.registry, l, ctx.tick);
  if (habit === undefined || habit.left === 0) return;
  switch (habit.row.id) {
    case 'puts_away': putAway(ctx, id, at); return;
    case 'moves_a_mug': moveMug(ctx, id, at); return;
    case 'keeps_its_room':
      for (const byId of dwarves) {
        if (near(ctx, tileOf(ctx, byId), at, HABIT_NEAR) && liesAsleep(ctx.world.entities, ctx.world.map, byId)) tell(ctx, id, habit.row.id, at, { byId });
      }
      return;
    case 'rattles_a_door': {
      const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
      const door = buildings === null ? null : nearest(ctx, at, buildings, buildings.byTag('door'));
      if (door !== null) tell(ctx, id, habit.row.id, door.tile, { doorId: door.id });
      return;
    }
    case 'takes_its_share': {
      const material = spendDrink(ctx, UNACCOUNTED);
      if (material === '') return;
      // Once a season it is missed.
      const said = l.toldTick !== undefined && season(l.toldTick) === season(ctx.tick);
      tell(ctx, id, habit.row.id, at, { material, ...(said ? {} : told(ctx, id, habit.row.id)) });
      return;
    }
    case 'weeps': tell(ctx, id, habit.row.id, at); return;
    default:
  }
}

function season(tick: number): number {
  return Math.floor(tick / (DAYS_PER_SEASON * TICKS_PER_DAY));
}

/** `Sat`: the first of the night to sit by a `gregarious` one has had a talk of it. */
export function keepCompany(ctx: TickContext, lingerers: readonly EntityId[], byId: EntityId): void {
  const entities = ctx.world.entities;
  for (const id of lingerers) {
    const l = entities.get(id, C.Lingering) as Lingering;
    const needs = entities.get(byId, C.Needs);
    if (l.company === true || needs === undefined || !keepsHabit(ctx.registry, l, ctx.tick, 'keeps_company') || !near(ctx, tileOf(ctx, id), tileOf(ctx, byId), HABIT_NEAR)) continue;
    entities.add(id, C.Lingering, { ...l, company: true });
    entities.add(byId, C.Needs, { ...needs, social: Math.max(0, needs.social - COMPANY_RELIEF) } as Needs);
    tell(ctx, id, 'keeps_company', tileOf(ctx, id), { byId });
    return;
  }
}
