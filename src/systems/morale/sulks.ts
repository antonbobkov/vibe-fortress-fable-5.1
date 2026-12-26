/** `15` § Sulks: trait precedence and the five nonviolent effects. */
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { SULK_DAY_HOURS, SULK_DAYS } from './mood';
import type { TraitDef } from './thoughts';

/** Crafts a hoarder looks past an artifact for. */
const HOARD_LOOKS_AT = 8;

export type SulkKind = 'day_off' | 'argue' | 'weep' | 'hoard' | 'break';

/**
 * `15` § Sulks, at `DayPassed`: a day of `SULK_DAY_HOURS` Miserable hours or more counts, a day with
 * none decays the counter by one (not below 0), and a day between leaves it; at `SULK_DAYS` the dwarf
 * sulks and the counter starts again.
 */
export function advanceSulkCounter(counter: number, miserableHours: number): { days: number; sulk: boolean } {
  const days = miserableHours >= SULK_DAY_HOURS ? counter + 1 : miserableHours === 0 ? Math.max(0, counter - 1) : counter;
  return days >= SULK_DAYS ? { days: 0, sulk: true } : { days, sulk: false };
}

export function sulkKind(registry: Registry, traits: readonly number[]): SulkKind {
  const names = new Set(traits.map((id) => registry.table<TraitDef>('personality').byIndex(id)?.id));
  if (names.has('restless')) return 'day_off';
  if (names.has('gregarious')) return 'argue';
  if (names.has('sensitive')) return 'weep';
  if (names.has('greedy')) return 'hoard';
  return 'break';
}

function distance(ctx: TickContext, a: EntityId, b: EntityId): number {
  const p = ctx.world.entities.get(a, C.Position);
  const q = ctx.world.entities.get(b, C.Position);
  return p === undefined || q === undefined ? Infinity : Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z));
}

/** The returned fields accompany `SulkHappened`; 10 and 14 own the grudge and broken tile. */
export function doSulk(kind: SulkKind, id: EntityId, ctx: TickContext, dayOffUntil: Map<EntityId, number>): Record<string, unknown> {
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const dwarves = ctx.readers.of<DwarvesReader>('10');
  if (kind === 'day_off') {
    dayOffUntil.set(id, ctx.tick + TICKS_PER_DAY);
    ctx.jobs.interrupt(id, true);
    return {};
  }
  if (kind === 'argue') {
    const other = dwarves.list().filter((candidate) => candidate !== id).sort((a, b) => distance(ctx, id, a) - distance(ctx, id, b) || a - b)[0];
    return other === undefined ? {} : { partnerId: other };
  }
  if (kind === 'weep') return { targetTile: buildings.hearthHallTiles()[0] ?? -1 };
  if (kind === 'hoard') {
    const items = ctx.readers.of<ItemsReader>('13');
    const p = ctx.world.entities.get(id, C.Position);
    // What lies free in the hall: no merchant's ware, no mug off a table, nothing in another's arms, and no artifact.
    const craft = p === undefined ? undefined : items.findItems({ category: 'craft' }, HOARD_LOOKS_AT, ctx.world.map.index(p.x, p.y, p.z), 'walker', { reservable: true })
      .find((it) => items.get(it)?.art === undefined);
    if (craft === undefined) return {};
    const item = (items.get(craft)?.count ?? 1) > 1 ? ctx.world.services.items?.split(craft, 1) ?? craft : craft;
    const room = buildings.zone(buildings.bedroomOf(id));
    const at = room?.tiles[0] ?? items.tileOf(item);
    ctx.world.services.items?.setOwner(item, id);
    if (at >= 0) ctx.world.services.items?.dropAt(item, at);
    return { itemId: item };
  }
  const items = ctx.readers.of<ItemsReader>('13');
  const furniture = ['chair', 'table', 'cabinet'].flatMap((type) => buildings.byType(type)).filter((building) => {
    const b = buildings.get(building);
    return b?.state === 'built' && b.itemId !== 0 && (items.get(b.itemId)?.quality ?? 6) <= 1;
  }).sort((a, b) => distanceTile(ctx, id, buildings.get(a)?.origin ?? -1) - distanceTile(ctx, id, buildings.get(b)?.origin ?? -1) || a - b);
  return furniture[0] === undefined ? {} : { buildingId: furniture[0] };
}

function distanceTile(ctx: TickContext, id: EntityId, tile: number): number {
  const p = ctx.world.entities.get(id, C.Position);
  if (p === undefined || tile < 0) return Infinity;
  return Math.max(Math.abs(p.x - ctx.world.map.xOf(tile)), Math.abs(p.y - ctx.world.map.yOf(tile)), Math.abs(p.z - ctx.world.map.zOf(tile)));
}
