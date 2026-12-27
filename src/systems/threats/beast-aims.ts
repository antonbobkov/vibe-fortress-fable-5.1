/**
 * 18 § Great beasts, what a beast wants: an aim is how it finds a thing, where it takes it from and what taking it
 * means. A row of `greatBeasts` names its aim ({@link BEAST_AIMS}); the visit itself is `beasts.ts`.
 */

import { C, ItemFlag, type BeastTook, type BeastVisit, type Hostile, type Party } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { atArmsLength } from '@core/pathfinding';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items/reader';
import type { PlantsReader } from '@systems/plants/reader';
import { chebyshevDist } from './ai';
import type { GreatBeastRow } from './beast-schedule';

/** One great beast at its think. */
export interface Beast {
  readonly ctx: TickContext;
  readonly id: EntityId;
  readonly H: Hostile;
  readonly P: Party;
  readonly visit: BeastVisit;
  readonly row: GreatBeastRow;
  readonly pos: TileIndex;
}

/** A thing the beast wants: what it is, the tile it lies on, and the tile the beast takes it from. */
export interface Meal {
  readonly id: EntityId;
  readonly tile: TileIndex;
  readonly stand: TileIndex;
}

/** How a beast goes about what it wants. A later beast's aim is one more row of {@link BEAST_AIMS}. */
export interface BeastAim {
  /** It takes this before it hunts: one whose fill is laid out for it goes with that alone. */
  readonly first?: true;
  /** What it is said to do while it takes it (`ui.threats.doing.beast.<doing>`); absent: `eat`. */
  readonly doing?: string;
  /** The nearest thing it wants, still wants today and can take from the ground it can walk; null for none. */
  find(b: Beast, ground: ReadonlySet<TileIndex>): Meal | null;
  /** Where the thing it goes for lies now, or -1 once it is no longer there to take. */
  at(b: Beast, id: EntityId): TileIndex;
  /** Where it whiles away the time when it wants nothing more, and what it does there: a tile of its ground, or -1 to sit by the gate. */
  readonly idle?: { tile(b: Beast, ground: ReadonlySet<TileIndex>): TileIndex; there(b: Beast): void };
  /** One unit of it, or one stack, is taken. */
  take(b: Beast, id: EntityId): void;
}

export const inOpen = (ctx: TickContext, tile: TileIndex): boolean => ctx.world.map.validIndex(tile) && ctx.world.map.hasFlag(tile, TileFlag.Outdoor);

/** The nine tiles round a tile on its level, itself first. */
export function* round(ctx: TickContext, tile: TileIndex): Generator<TileIndex> {
  const { map } = ctx.world;
  yield tile;
  const at = map.unpack(tile);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx !== 0 || dy !== 0) && map.inBounds(at.x + dx, at.y + dy, at.z)) yield map.index(at.x + dx, at.y + dy, at.z);
    }
  }
}

/** The tile of its ground from which it takes what lies on `tile`, itself or one beside it; -1 for none. */
export function standFor(b: Beast, tile: TileIndex, ground: ReadonlySet<TileIndex>): TileIndex {
  if (!b.ctx.world.map.validIndex(tile) || (b.H.outdoors === true && !inOpen(b.ctx, tile))) return -1;
  for (const t of round(b.ctx, tile)) if (ground.has(t) && atArmsLength(b.ctx.world.map, b.ctx.readers.pathing, t, tile)) return t;
  return -1;
}

export function count(took: readonly BeastTook[] | undefined, what: string): number {
  return (took ?? []).reduce((sum, t) => (t.what === what ? sum + (t.worth ?? t.count) : sum), 0);
}

export function add(list: BeastTook[], thing: BeastTook): void {
  const same = list.find((t) => t.what === thing.what && t.id === thing.id && t.material === thing.material);
  if (same === undefined) list.push({ ...thing });
  else {
    same.count += thing.count;
    if (thing.worth !== undefined) same.worth = (same.worth ?? 0) + thing.worth;
  }
}

/** It has taken a thing: into the visit's list and the day's, and whose it was. */
export function note(visit: BeastVisit, thing: BeastTook, owner: EntityId): void {
  add(visit.took, thing);
  add((visit.day ??= []), thing);
  if (owner !== 0 && !(visit.owners ?? []).includes(owner)) visit.owners = [...(visit.owners ?? []), owner].sort((a, b) => a - b);
}

/** Whether it still wants a kind of thing: today's share not taken, and not yet all that sates it. */
function wants(b: Beast, what: string): boolean {
  const need = b.row.sated.find((s) => s.what === what);
  return need !== undefined && (b.visit.eaten?.[what] ?? 0) < b.row.perDay && count(b.visit.took, what) < need.count;
}

/** All its row asks for, taken: it goes at once. */
export function beastSated(visit: BeastVisit, row: GreatBeastRow): boolean {
  return row.sated.length > 0 && row.sated.every((s) => count(visit.took, s.what) >= s.count);
}

function tookOne(b: Beast, thing: BeastTook, owner: EntityId): void {
  const eaten = (b.visit.eaten ??= {});
  eaten[thing.what] = (eaten[thing.what] ?? 0) + (thing.worth ?? thing.count);
  note(b.visit, thing, owner);
}

/** The kind of an item to the larder, by its type's row: food, drink, or neither. */
function larderKind(ctx: TickContext, id: EntityId): string {
  const type = ctx.registry.table<{ id: string; edible?: boolean; drinkable?: boolean }>('items').byIndex(ctx.world.entities.get(id, C.Item)?.type ?? -1);
  return type?.edible === true ? 'food' : type?.drinkable === true ? 'drink' : '';
}

/** What of 13's a beast may take: on the map, in nobody's hands, no merchant's, no part of a building. */
function looseItem(b: Beast, items: ItemsReader, id: EntityId): TileIndex {
  const { entities } = b.ctx.world;
  const it = entities.get(id, C.Item);
  if (it === undefined || it.carriedBy !== 0 || (it.flags & (ItemFlag.Merchant | ItemFlag.Installed)) !== 0) return -1;
  if (it.containerId !== 0 && (entities.get(it.containerId, C.Item)?.carriedBy ?? 0) !== 0) return -1;
  return items.tileOf(id);
}

/** The larder: food and drink, laid in a stockpile, dropped, in a barrel or in a hive, and the crops that stand ripe. */
const LARDER: BeastAim = {
  find(b, ground) {
    const { ctx } = b;
    const { map, entities } = ctx.world;
    let best: Meal | null = null;
    let least = Infinity;
    const offer = (id: EntityId, tile: TileIndex): void => {
      if (tile < 0) return;
      const far = chebyshevDist(b.pos, tile, map);
      if (far > least || (far === least && best !== null && id > best.id)) return;
      const stand = standFor(b, tile, ground);
      if (stand < 0) return;
      best = { id, tile, stand };
      least = far;
    };
    if (ctx.readers.has('13')) {
      const items = ctx.readers.of<ItemsReader>('13');
      for (const id of entities.with(C.Item)) {
        const kind = larderKind(ctx, id);
        if (kind !== '' && wants(b, kind)) offer(id, looseItem(b, items, id));
      }
    }
    if (ctx.readers.has('07') && wants(b, 'food')) {
      const plants = ctx.readers.of<PlantsReader>('07');
      for (const id of plants.crops()) {
        const tile = plants.cropInfo(id)?.tile ?? -1;
        if (tile >= 0 && plants.cropReady(tile)) offer(id, tile);
      }
    }
    return best;
  },
  at(b, id) {
    const { ctx } = b;
    if (!ctx.world.entities.alive(id)) return -1;
    if (ctx.world.entities.has(id, C.Item)) {
      const items = ctx.readers.of<ItemsReader>('13');
      return wants(b, larderKind(ctx, id)) ? looseItem(b, items, id) : -1;
    }
    const crop = ctx.world.entities.get(id, C.Crop);
    return crop !== undefined && wants(b, 'food') && ctx.readers.of<PlantsReader>('07').cropReady(crop.tile) ? crop.tile : -1;
  },
  take(b, id) {
    const { ctx } = b;
    const it = ctx.world.entities.get(id, C.Item);
    if (it === undefined) {
      const crop = ctx.world.entities.get(id, C.Crop);
      if (crop === undefined) return;
      tookOne(b, { what: 'food', id: ctx.registry.table<{ id: string }>('plants').byIndex(crop.plant)?.id ?? '', count: 1 }, 0);
      // 07 owns the crop and pulls it.
      ctx.emit({ type: 'CropEaten', tile: crop.tile, id: b.id });
      return;
    }
    const what = larderKind(ctx, id);
    tookOne(b, { what, id: ctx.registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '',
      material: ctx.registry.table<{ id: string }>('materials').byIndex(it.material)?.id ?? '', count: 1 }, it.ownerId);
    ctx.world.services.items?.consume(id, 1);
  },
};

/** The metals of a hoard, by material id. */
const HOARD_METALS: readonly string[] = ['gold', 'silver', 'electrum'];

/** What one of a stack is worth to the hoard, in marks: a thing of gold, silver or electrum, or a cut gem; 0 for anything else. */
function hoardWorth(ctx: TickContext, items: ItemsReader, id: EntityId): number {
  const it = ctx.world.entities.get(id, C.Item);
  // An artifact is known by its name, and no thief's to sell; a bin is taken from, not taken.
  if (it === undefined || it.art !== undefined || (ctx.world.entities.get(id, C.Container)?.contents.length ?? 0) > 0) return 0;
  const material = ctx.registry.table<{ id: string }>('materials').byIndex(it.material)?.id ?? '';
  const gem = ctx.registry.table<{ id: string; category?: string }>('items').byIndex(it.type)?.category === 'stone/gem_cut';
  return gem || HOARD_METALS.includes(material) ? Math.floor(items.value(id) / Math.max(1, it.count)) : 0;
}

/** The hoard: gold, silver, electrum and cut gems, the dearest first, counted in marks. It carries them, and drops them where it dies. */
const HOARD: BeastAim = {
  first: true,
  doing: 'take',
  find(b, ground) {
    const { ctx } = b;
    if (!ctx.readers.has('13') || !wants(b, 'hoard')) return null;
    const items = ctx.readers.of<ItemsReader>('13');
    let best: Meal | null = null;
    let most = 0;
    let least = Infinity;
    for (const id of ctx.world.entities.with(C.Item)) {
      const worth = hoardWorth(ctx, items, id);
      if (worth <= 0 || worth < most) continue;
      const tile = looseItem(b, items, id);
      const far = tile < 0 ? Infinity : chebyshevDist(b.pos, tile, ctx.world.map);
      if (tile < 0 || (worth === most && far >= least)) continue;
      const stand = standFor(b, tile, ground);
      if (stand < 0) continue;
      best = { id, tile, stand };
      most = worth;
      least = far;
    }
    return best;
  },
  at(b, id) {
    const { ctx } = b;
    if (!ctx.world.entities.alive(id) || !wants(b, 'hoard')) return -1;
    const items = ctx.readers.of<ItemsReader>('13');
    return hoardWorth(ctx, items, id) > 0 ? looseItem(b, items, id) : -1;
  },
  take(b, id) {
    const { ctx } = b;
    const api = ctx.world.services.items;
    const it = ctx.world.entities.get(id, C.Item);
    const each = hoardWorth(ctx, ctx.readers.of<ItemsReader>('13'), id);
    const need = b.row.sated.find((s) => s.what === 'hoard')?.count ?? 0;
    if (api === null || it === undefined || each <= 0) return;
    // No more of a stack than fills it.
    const n = Math.max(1, Math.min(it.count, Math.ceil((need - count(b.visit.took, 'hoard')) / each)));
    const part = n < it.count ? api.split(id, n) : id;
    if (part === 0) return;
    tookOne(b, { what: 'hoard', id: ctx.registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '',
      material: ctx.registry.table<{ id: string }>('materials').byIndex(it.material)?.id ?? '', count: n, worth: n * each }, it.ownerId);
    if (part === id && it.reservedBy !== 0) ctx.world.services.jobs?.itemTaken?.(id);
    api.attachToCarrier(part, b.id);
  },
};

/** What grows: every crop under the open sky, young or ripe, each one rooted up; and with the day's fill taken, the wild shrubs. */
const CROPS: BeastAim = {
  doing: 'root',
  find(b, ground) {
    const { ctx } = b;
    if (!ctx.readers.has('07') || !wants(b, 'crops')) return null;
    let best: Meal | null = null;
    let least = Infinity;
    for (const id of ctx.world.entities.with(C.Crop)) {
      const tile = ctx.world.entities.get(id, C.Crop)?.tile ?? -1;
      const far = tile < 0 ? Infinity : chebyshevDist(b.pos, tile, ctx.world.map);
      if (far >= least) continue;
      const stand = standFor(b, tile, ground);
      if (stand < 0) continue;
      best = { id, tile, stand };
      least = far;
    }
    return best;
  },
  at(b, id) {
    const crop = b.ctx.world.entities.alive(id) ? b.ctx.world.entities.get(id, C.Crop) : undefined;
    return crop !== undefined && wants(b, 'crops') ? crop.tile : -1;
  },
  take(b, id) {
    const crop = b.ctx.world.entities.get(id, C.Crop);
    if (crop === undefined) return;
    tookOne(b, { what: 'crops', id: b.ctx.registry.table<{ id: string }>('plants').byIndex(crop.plant)?.id ?? '', count: 1 }, 0);
    // 07 owns the crop and pulls it.
    b.ctx.emit({ type: 'CropEaten', tile: crop.tile, id: b.id });
  },
  idle: {
    tile(b, ground) {
      const { ctx } = b;
      if (!ctx.readers.has('07')) return -1;
      const plants = ctx.readers.of<PlantsReader>('07');
      let best = -1;
      let least = Infinity;
      for (const t of ground) {
        if (ctx.world.map.kindAt(t) !== TileKind.Shrub || !plants.shrubReady(t)) continue;
        const far = chebyshevDist(b.pos, t, ctx.world.map);
        if (far < least || (far === least && t < best)) { best = t; least = far; }
      }
      return best;
    },
    there(b) {
      const { ctx, pos } = b;
      // A grazed shrub is 07's to set growing again (08 § Grazing shrubs).
      if (ctx.world.map.kindAt(pos) === TileKind.Shrub && ctx.readers.of<PlantsReader>('07').shrubReady(pos)) ctx.emit({ type: 'ShrubGrazed', tile: pos });
    },
  },
};

/** Whether an item is a log. */
function isLog(ctx: TickContext, id: EntityId): boolean {
  return ctx.registry.table<{ id: string; category?: string }>('items').byIndex(ctx.world.entities.get(id, C.Item)?.type ?? -1)?.category === 'wood/log';
}

/** Wood: the logs that lie about, the nearest first. It carries them, and drops them where it dies. */
const WOOD: BeastAim = {
  doing: 'gather',
  find(b, ground) {
    const { ctx } = b;
    if (!ctx.readers.has('13') || !wants(b, 'wood')) return null;
    const items = ctx.readers.of<ItemsReader>('13');
    let best: Meal | null = null;
    let least = Infinity;
    for (const id of ctx.world.entities.with(C.Item)) {
      if (!isLog(ctx, id)) continue;
      const tile = looseItem(b, items, id);
      const far = tile < 0 ? Infinity : chebyshevDist(b.pos, tile, ctx.world.map);
      if (far >= least) continue;
      const stand = standFor(b, tile, ground);
      if (stand < 0) continue;
      best = { id, tile, stand };
      least = far;
    }
    return best;
  },
  at(b, id) {
    return b.ctx.world.entities.alive(id) && wants(b, 'wood') && isLog(b.ctx, id) ? looseItem(b, b.ctx.readers.of<ItemsReader>('13'), id) : -1;
  },
  take(b, id) {
    const { ctx } = b;
    const api = ctx.world.services.items;
    const it = ctx.world.entities.get(id, C.Item);
    if (api === null || it === undefined) return;
    const part = it.count > 1 ? api.split(id, 1) : id;
    if (part === 0) return;
    tookOne(b, { what: 'wood', id: ctx.registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '',
      material: ctx.registry.table<{ id: string }>('materials').byIndex(it.material)?.id ?? '', count: 1 }, 0);
    if (part === id && it.reservedBy !== 0) ctx.world.services.jobs?.itemTaken?.(id);
    api.attachToCarrier(part, b.id);
  },
};

/** The herd: animals alone, pastured or wild, which its `livestock` rule hunts (`beasts.ts`). Nothing lies about that it wants. */
const HERD: BeastAim = { find: () => null, at: () => -1, take: () => undefined };

/** The aims a row of `greatBeasts` may name. */
export const BEAST_AIMS: ReadonlyMap<string, BeastAim> = new Map([['larder', LARDER], ['hoard', HOARD], ['crops', CROPS], ['herd', HERD], ['wood', WOOD]]);
