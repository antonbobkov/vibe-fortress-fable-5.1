/**
 * 19 § Trap kinds, the blast trap: a powder keg or a cask of blasting oil wired through a mechanism,
 * set off by a linked lever or pressure plate. Its blast is 03's one blast (`terrain.blast`), a cube of
 * its kegs on the trap's tile, `cause` `trap`; its hazards are powder's (03 § Blasting, the hazards),
 * read from the same rules: a fire near it or the heat sets it off (`cause` `fire`), and water on its
 * tile spoils a powder keg in it (a cask is not spoiled). It is never set off by a creature stepping on
 * it. A fortress with no blast trap looks at nothing here.
 */

import { C, ItemFlag } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { BLAST_CAP_KEGS, KEG_WET_POWDER, OIL_KEGS } from '@systems/terrain/constants';
import { fireTiles, powderIgnitesAt, powderWetAt } from '@systems/terrain/powder';
import type { TrapRecord } from './state';

interface ItemRow { id: string; tags?: readonly string[] }

/** `items.md` § Powder: a keg counts 1 in a blast, a cask of blasting oil (`oil`) `OIL_KEGS`. */
function kegsOfRow(row: ItemRow | undefined): number {
  const tags = row?.tags ?? [];
  return tags.includes('oil') ? OIL_KEGS : tags.includes('keg') ? 1 : 0;
}

function itemRow(ctx: TickContext, type: number): ItemRow | undefined {
  return ctx.registry.table<ItemRow>('items').byIndex(type);
}

/** The trap's loaded items that still exist (a blast that took them in has spent them). */
export function liveLoad(ctx: TickContext, trap: TrapRecord): EntityId[] {
  return trap.loaded.filter((id) => ctx.world.entities.has(id, C.Item));
}

/** The kegs a blast trap's load counts (a cask of blasting oil, `OIL_KEGS`). */
export function trapKegs(ctx: TickContext, trap: TrapRecord): number {
  let kegs = 0;
  for (const id of liveLoad(ctx, trap)) {
    const item = ctx.world.entities.get(id, C.Item);
    if (item !== undefined) kegs += kegsOfRow(itemRow(ctx, item.type)) * Math.max(1, item.count);
  }
  return kegs;
}

/**
 * The blast trap goes off: its kegs are spent and 03 blasts a cube of them on its tile (`cause` `trap`
 * from its link, `fire` from a fire or the heat). With no keg left in it (spoiled by water, or taken by
 * another blast) nothing happens: a set-off from its link is a dud (`TrapTriggered` `outcome` `dud`).
 * The blast takes the trap's own building with it (14 removes the buildings on its tiles).
 */
export function fireBlastTrap(ctx: TickContext, trapId: EntityId, trap: TrapRecord, cause: 'trap' | 'fire'): void {
  if (trap.kind !== 'blast') return;
  const building = ctx.world.entities.get(trapId, C.Building);
  if (building?.state !== 'built') return;
  if (trap.state !== 'armed') {
    // Spent: its powder spoiled, and no mechanic has rearmed it yet.
    if (cause === 'trap') ctx.emit({ type: 'TrapTriggered', trapId, creatureId: 0, kind: 'blast', outcome: 'dud' });
    return;
  }
  const kegs = trapKegs(ctx, trap);
  if (kegs === 0) {
    // Another blast took its kegs into its chain this tick (two traps on one lever go off as one); 14
    // removes the building with that blast's tiles.
    trap.loaded = [];
    trap.state = 'spent';
    return;
  }
  const items = ctx.world.services.items;
  for (const id of liveLoad(ctx, trap)) {
    if (items !== null) items.destroy(id, cause === 'fire' ? 'ignited' : 'blasted');
    else ctx.world.entities.destroy(id);
  }
  trap.loaded = [];
  trap.state = 'spent';
  ctx.world.services.terrain.blast?.({ centre: building.origin, shape: { kind: 'cube' }, strength: Math.min(BLAST_CAP_KEGS, kegs), cause, byId: 0 }, ctx);
}

/**
 * Each tick, while the fortress has an armed blast trap: one set off by fire or heat goes off (03's
 * hazards, as a keg lying there would); else a powder keg in one whose tile holds water spoils to wet
 * powder on the trap's tile (`PowderSpoiled`), and a trap left with nothing in it is `spent`, for a
 * mechanic to rearm with a new keg. A trap whose kegs another blast spent is `spent` too.
 */
export function blastTrapHazards(ctx: TickContext, traps: ReadonlyMap<EntityId, TrapRecord>): void {
  const armed: [EntityId, TrapRecord][] = [];
  for (const [id, trap] of traps) if (trap.kind === 'blast' && trap.state === 'armed') armed.push([id, trap]);
  if (armed.length === 0) return;
  armed.sort((a, b) => a[0] - b[0]);
  const map = ctx.world.map;
  const fires = fireTiles(ctx.readers);
  for (const [id, trap] of armed) {
    // An earlier trap's blast this tick may have taken this one.
    const building = ctx.world.entities.get(id, C.Building);
    if (building?.state !== 'built' || traps.get(id) !== trap || trap.state !== 'armed') continue;
    const tile = building.origin;
    if (trapKegs(ctx, trap) > 0 && powderIgnitesAt(ctx.readers, map, tile, fires)) {
      fireBlastTrap(ctx, id, trap, 'fire');
      continue;
    }
    if (powderWetAt(ctx.readers, map, tile, true, false)) spoilLoad(ctx, trap, tile);
    trap.loaded = liveLoad(ctx, trap);
    if (trap.loaded.length === 0) {
      trap.state = 'spent';
      ctx.emit({ type: 'TrapSpent', trapId: id });
    }
  }
}

/** Water on the trap's tile: each powder keg in it spoils to `KEG_WET_POWDER` wet powder on the tile; a cask of oil does not. */
function spoilLoad(ctx: TickContext, trap: TrapRecord, tile: TileIndex): void {
  const items = ctx.world.services.items;
  const kept: EntityId[] = [];
  for (const id of liveLoad(ctx, trap)) {
    const item = ctx.world.entities.get(id, C.Item);
    const row = item === undefined ? undefined : itemRow(ctx, item.type);
    if (item === undefined || row?.tags?.includes('powder') !== true || row.tags.includes('oil')) { kept.push(id); continue; }
    const count = Math.max(1, item.count) * KEG_WET_POWDER;
    const material = item.material;
    if (items !== null) items.destroy(id, 'wet');
    else ctx.world.entities.destroy(id);
    const wet = wetType(ctx);
    if (wet !== 0) ctx.spawn.item(wet, material, tile, count);
    ctx.emit({ type: 'PowderSpoiled', tile, itemType: row.id, count });
  }
  trap.loaded = kept;
}

/** `items.md` § Powder: the item type tagged `wet_powder`, or 0. */
function wetType(ctx: TickContext): number {
  const table = ctx.registry.table<ItemRow>('items');
  for (const id of table.ids()) if (table.byId(id)?.tags?.includes('wet_powder') === true) return table.index(id);
  return 0;
}

/** 19's reader `trapLoadAt`: the items an armed blast trap on the tile holds (03's chain takes their kegs in). */
export function blastTrapLoad(ctx: { world: TickContext['world'] }, trap: TrapRecord | undefined): EntityId[] {
  if (trap === undefined || trap.kind !== 'blast' || trap.state !== 'armed') return [];
  return trap.loaded.filter((id) => {
    const item = ctx.world.entities.get(id, C.Item);
    return item !== undefined && (item.flags & ItemFlag.Installed) !== 0;
  });
}
