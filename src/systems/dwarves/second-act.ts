/**
 * `10` § The lingering, *After its habit*, *The line of the week* and *The last of the hall* (T-1619): once its
 * habit's nights are over a lingerer stands by what it wishes for; one line a week tells of the dead that stay;
 * and the last dwarf of a hall is not left alone. None of it is of use to the hall, and none of it hurts.
 */
import { C, type Lingering, type LingerSeek, type Needs } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { liesAsleep } from '@core/movement';
import type { TickContext } from '@core/system';
import type { EntityReader } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { HealthReader } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import { COMPANY_RELIEF, HABIT_NEAR, LINGER_HABIT_DAYS, LINGER_LINE_DAYS } from './constants';
import { habitOf, near, nightsOf, tell } from './habits';
import { bedTile, tradeShop } from './places';

/** The deeds of a week, the best to tell first; then those that only stand. */
const BEST = ['rattles_a_door', 'weeps', 'takes_its_share', 'keeps_company', 'moves_a_mug', 'puts_away', 'keeps_its_room', 'walks', 'keeps_watch'] as const;
/** The habits that send no `HabitDone`: told as done while they are kept. */
const SILENT: readonly string[] = ['walks', 'keeps_watch'];
/** The deed of one that has none: it stands by something, or only stands. */
const STANDS = 'stands';

function tileOf(ctx: TickContext, id: EntityId): TileIndex {
  return ctx.world.services.movement?.tileOf(id) ?? -1;
}

/**
 * The tile beside what stands on `footprint`: one that can be stood on, seen and with no other lingerer, a cardinal
 * one first, then the lowest index; -1 for none.
 */
export function besideTile(ctx: TickContext, footprint: readonly TileIndex[], self: EntityId): TileIndex {
  const map = ctx.world.map;
  const own = new Set(footprint);
  const taken = new Set(ctx.world.entities.with(C.Lingering).filter((id) => id !== self).map((id) => tileOf(ctx, id)));
  const sides: { tile: TileIndex; far: number }[] = [];
  for (const at of footprint) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    const tile = map.offset(at, dx, dy, 0);
    if (tile < 0 || own.has(tile) || taken.has(tile) || !map.hasFlag(tile, TileFlag.Discovered) || !ctx.readers.pathing.passable(tile, 'walker')) continue;
    sides.push({ tile, far: dx === 0 || dy === 0 ? 0 : 1 });
  }
  return sides.sort((a, b) => a.far - b.far || a.tile - b.tile)[0]?.tile ?? -1;
}

/** The built building of `ids` nearest to `from` (levels count as tiles), the lowest id of equals. */
function nearestOf(ctx: TickContext, ids: readonly EntityId[], from: TileIndex): readonly TileIndex[] {
  const map = ctx.world.map;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(from)), Math.abs(map.yOf(t) - map.yOf(from)), Math.abs(map.zOf(t) - map.zOf(from)));
  return ids.map((id) => buildings.get(id)).filter((b) => b?.state === 'built').map((b) => b?.footprint ?? [])
    .sort((a, b) => far(a[0] ?? 0) - far(b[0] ?? 0))[0] ?? [];
}

/** What it stands by tonight, its habit's nights being over: the thing of its wish; null while it has nights left, or when there is no such thing or no room by it. */
export function seekOf(ctx: TickContext, id: EntityId, l: Lingering): LingerSeek | null {
  if (nightsOf(l, ctx.tick) <= LINGER_HABIT_DAYS) return null;
  const by = (kind: LingerSeek['kind'], footprint: readonly TileIndex[], more: Partial<LingerSeek> = {}): LingerSeek | null => {
    const tile = footprint.length === 0 ? -1 : besideTile(ctx, footprint, id);
    return tile < 0 ? null : { kind, tile, ...more };
  };
  const from = l.places[l.haunt]?.tile ?? 0;
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  if (l.wishDwarf !== undefined) {
    const bed = bedTile(ctx, l.wishDwarf);
    const at = tileOf(ctx, l.wishDwarf);
    return (bed < 0 ? null : by('bed', [bed], { who: l.wishDwarf })) ?? (at < 0 ? null : by('dwarf', [at], { who: l.wishDwarf }));
  }
  if (l.wish === 'my_work' && buildings !== null) {
    const trade = ctx.registry.table<{ id: string }>('skills').byIndex(l.wishSkill ?? 0)?.id ?? '';
    const shop = tradeShop(ctx, trade, from);
    return shop === 0 ? null : by('work', buildings.get(shop)?.footprint ?? [], { buildingId: shop });
  }
  if (l.wish === 'my_killer' && buildings !== null) {
    // Without a rack, where the squads train.
    const yard = buildings.zonesOfType('barracks')[0];
    return by('weapons', nearestOf(ctx, buildings.byType('weapon_rack'), from)) ?? by('barracks', yard === undefined ? [] : (buildings.zone(yard)?.tiles ?? []).slice(0, 1));
  }
  // A grave: its own body while it lies somewhere, else the graves of the others.
  const lies = l.corpseId !== 0 && ctx.world.entities.has(l.corpseId, C.Corpse) && ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').tileOf(l.corpseId) : -1;
  if (lies >= 0) return by('body', [lies]);
  return buildings === null ? null : by('tomb', nearestOf(ctx, [...buildings.byType('coffin'), ...buildings.byType('memorial_slab')], from));
}

/** Whether what it waits by is there still: the dwarf may have died, or the workshop been taken down, since the evening that chose it. */
export function seekHolds(entities: Pick<EntityReader, 'has'>, seek: LingerSeek | undefined): seek is LingerSeek {
  return seek !== undefined && (seek.who === undefined || entities.has(seek.who, C.Creature)) && (seek.buildingId === undefined || entities.has(seek.buildingId, C.Building));
}

/** The dwarf a hall is down to, or 0. */
export function lastOf(dwarves: readonly EntityId[]): EntityId {
  return dwarves.length === 1 ? dwarves[0] as EntityId : 0;
}

/** Who keeps the last dwarf company tonight: the one that waits for her, then a friend of hers, then the lowest id, of those that stand; 0 for none. */
export function companionOf(ctx: TickContext, lingerers: readonly EntityId[], last: EntityId): EntityId {
  const friends = ctx.world.entities.get(last, C.Relationships)?.friends ?? [];
  const rank = (id: EntityId): number => {
    const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
    return l.wishDwarf === last ? 0 : friends.includes(l.dwarfId) ? 1 : 2;
  };
  return lingerers.filter((id) => ctx.world.entities.has(id, C.Position)).sort((a, b) => rank(a) - rank(b) || a - b)[0] ?? 0;
}

/** Each hour of the night, for the last dwarf of a hall: one lingerer stands by her, and once a night she has had a talk of it. */
export function sitWithTheLast(ctx: TickContext, id: EntityId, last: EntityId): void {
  const { entities, map, services } = ctx.world;
  const at = tileOf(ctx, last);
  if (at < 0) return;
  if (!near(ctx, tileOf(ctx, id), at, HABIT_NEAR)) {
    const tile = besideTile(ctx, [at], id);
    if (tile < 0) return;
    services.movement?.teleport(id, tile);
    entities.add(id, C.Lingering, { ...(entities.get(id, C.Lingering) as Lingering), seek: { kind: 'dwarf', tile, who: last } });
  }
  const l = entities.get(id, C.Lingering) as Lingering;
  const needs = entities.get(last, C.Needs);
  const awake = !liesAsleep(entities, map, last) && (!ctx.readers.has('17') || ctx.readers.of<HealthReader>('17').isConscious(last));
  if (l.company === true || needs === undefined || !awake) return;
  entities.add(last, C.Needs, { ...needs, social: Math.max(0, needs.social - COMPANY_RELIEF) } as Needs);
  // The log says it once for a dwarf, whoever comes.
  const told = entities.with(C.Lingering).some((other) => entities.get(other, C.Lingering)?.satWithLast === last);
  entities.add(id, C.Lingering, { ...l, company: true, ...(told ? {} : { satWithLast: last, toldTick: ctx.tick }) });
  tell(ctx, id, 'keeps_company', tileOf(ctx, id), { byId: last, ...(told ? {} : { tell: 'sits_with_the_last' }) });
}

/**
 * Sunrise under a calm alert, `LINGER_LINE_DAYS` since the log last spoke of the dead: one line for all of them. It
 * is about the one told of longest ago, of equals the one with the best deed of the week. Returns whether it was said.
 */
export function lineOfTheWeek(ctx: TickContext, lingerers: readonly EntityId[], quietSince: number): boolean {
  if (ctx.tick - quietSince < LINGER_LINE_DAYS * TICKS_PER_DAY) return false;
  const entities = ctx.world.entities;
  const rows = lingerers.map((id) => {
    const l = entities.get(id, C.Lingering) as Lingering;
    const habit = habitOf(ctx.registry, l, ctx.tick);
    const silent = habit !== undefined && habit.left > 0 && SILENT.includes(habit.row.id) ? { habit: habit.row.id, nights: LINGER_LINE_DAYS } : undefined;
    const deed = l.lately ?? silent;
    const rank = deed === undefined ? BEST.length + (seekHolds(entities, l.seek) ? 0 : 1) : BEST.indexOf(deed.habit as typeof BEST[number]);
    return { id, l, deed, rank };
  }).sort((a, b) => (a.l.weekTick ?? 0) - (b.l.weekTick ?? 0) || a.rank - b.rank || a.id - b.id);
  const best = rows[0];
  if (best === undefined) return false;
  const { id, l, deed } = best;
  ctx.emit({ type: 'LingererWeek', id, dwarfId: l.dwarfId, name: entities.get(id, C.Creature)?.name ?? '',
    deed: deed?.habit ?? (seekHolds(entities, l.seek) ? `by_${l.seek.kind}` : STANDS), n: deed?.nights ?? nightsOf(l, ctx.tick), tile: l.seek?.tile ?? l.places[l.haunt]?.tile ?? -1,
    ...(l.lately?.byId === undefined ? {} : { byId: l.lately.byId }), ...(l.lately?.doorId === undefined ? {} : { doorId: l.lately.doorId }) });
  for (const row of rows) {
    const { lately: _lately, ...rest } = row.l;
    if (row.id === id || row.l.lately !== undefined) entities.add(row.id, C.Lingering, row.id === id ? { ...rest, weekTick: ctx.tick } : rest);
  }
  return true;
}
