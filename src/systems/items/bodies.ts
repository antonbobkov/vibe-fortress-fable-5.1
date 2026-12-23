/**
 * 13 § Corpses, Bodies a bone-caller can raise: which corpses can be raised (25 § Summons, The risen),
 * how many of them lie in the open, and what a risen leaves when it falls.
 */

import { C, type Corpse, type Item, type Risen } from '@core/components';
import type { EntityReader } from '@core/readers';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { TileFlag } from '@core/map3d';
import type { ItemCore } from './api';
import { RAISE_MAX_SIZE } from './constants';

interface BodyRow {
  readonly id: string;
  readonly plan: string;
  readonly size: number;
  readonly flags?: { readonly mindless?: boolean; readonly summoned?: boolean };
  readonly bones?: { readonly item: string; readonly count: number };
}

/** Why the item is destroyed when its body is raised (`ItemDestroyed.reason`): 14 knows by it that the dead walks. */
export const RAISED = 'raised';

/** A corpse that can be raised, wherever it is: fresh enough to be a corpse, humanoid, not too large, nothing that has been dead before, no dwarf's child. */
function raisableCorpse(core: ItemCore, registry: Registry, item: Item, corpse: Corpse): boolean {
  if (core.host.facts.row(item.type).category !== 'refuse/corpse') return false;
  const row = registry.table<BodyRow>('creatures').byIndex(corpse.species);
  if (row === undefined || row.plan !== 'humanoid' || row.size > RAISE_MAX_SIZE) return false;
  if (row.flags?.mindless === true || row.flags?.summoned === true) return false;
  return !(corpse.dwarfName !== null && corpse.juvenile === true);
}

/** `items.raisable(itemId)`: the tile a raisable body lies on, loose on the ground; -1 for anything else. */
export function raisableAt(core: ItemCore, registry: Registry, entities: EntityReader | EntityStore, itemId: EntityId): TileIndex {
  const item = core.get(itemId);
  const corpse = entities.get(itemId, C.Corpse);
  if (item === undefined || corpse === undefined || item.carriedBy !== 0 || item.containerId !== 0) return -1;
  return raisableCorpse(core, registry, item, corpse) ? core.tileOf(itemId) : -1;
}

/** The raisable bodies on the ground, ascending by item id. */
export function raisableBodies(core: ItemCore, registry: Registry, entities: EntityStore): EntityId[] {
  return entities.with(C.Corpse).filter((id) => raisableAt(core, registry, entities, id) >= 0).sort((a, b) => a - b);
}

/** `items.bodiesInTheOpen()`: how many raisable bodies lie under the sky. */
export function bodiesInTheOpen(core: ItemCore, registry: Registry, entities: EntityStore, outdoor: (tile: TileIndex) => boolean): number {
  return raisableBodies(core, registry, entities).filter((id) => outdoor(core.tileOf(id))).length;
}

/** Whether a tile lies under the sky. */
export function outdoorTile(map: { hasFlag(tile: TileIndex, flag: number): boolean }, tile: TileIndex): boolean {
  return tile >= 0 && map.hasFlag(tile, TileFlag.Outdoor);
}

/**
 * `items.raiseBody(corpseId, risenId)`: what the body wore and carried passes to the risen, and the
 * body is gone (`ItemDestroyed`, reason `raised`). The items passed, ascending.
 */
export function raiseBody(core: ItemCore, entities: EntityStore, corpseId: EntityId, risenId: EntityId): EntityId[] {
  const corpse = entities.get(corpseId, C.Corpse);
  if (corpse === undefined) return [];
  const worn = Array.from(new Set(corpse.wornItems)).filter((id) => core.get(id)?.carriedBy === corpseId).sort((a, b) => a - b);
  entities.add(corpseId, C.Corpse, { ...corpse, wornItems: [] });
  for (const id of worn) core.attachToCarrier(id, risenId);
  core.destroy(corpseId, RAISED);
  return worn;
}

/**
 * A risen has fallen, whatever felled it: what it wore and carried lies on its tile. A dwarf leaves
 * its own skeleton, with its name and the tick it first died, and `CorpseCreated` names the dwarf, so
 * 14 buries it as any other; anyone else leaves the `bones` of the risen's row. Emits `RisenFell`.
 */
export function risenRemains(ctx: TickContext, core: ItemCore, id: EntityId, risen: Risen, species: number, tile: TileIndex, worn: readonly EntityId[], cause: string): void {
  if (!ctx.world.map.validIndex(tile)) return;
  for (const itemId of new Set([...worn, ...core.carriedItems(id)])) {
    const it = core.get(itemId);
    if (it !== undefined && (it.carriedBy === 0 || it.carriedBy === id) && it.containerId === 0) core.dropAt(itemId, tile);
  }
  const items = ctx.registry.table('items');
  const materials = ctx.registry.table('materials');
  let itemId = 0;
  if (risen.name !== undefined) {
    itemId = ctx.world.services.spawn.item(items.index('skeleton'), materials.index('skull_bone'), tile, 1);
    core.setRot(itemId, 3);
    ctx.world.entities.add<Corpse>(itemId, C.Corpse, {
      species: risen.fromSpecies, diedTick: risen.diedTick, wornItems: [], dwarfName: risen.name,
      weight: ctx.registry.table<BodyRow>('creatures').byIndex(risen.fromSpecies)?.size ?? 0,
    });
    if (risen.dwarfId !== undefined) ctx.emit({ type: 'CorpseCreated', id: itemId, itemId, creatureId: risen.dwarfId, species: risen.fromSpecies });
  } else {
    const bones = ctx.registry.table<BodyRow>('creatures').byIndex(species)?.bones;
    if (bones !== undefined) itemId = ctx.world.services.spawn.item(items.index(bones.item), materials.index('bone'), tile, bones.count);
  }
  ctx.emit({ type: 'RisenFell', id, dwarfId: risen.dwarfId ?? 0, name: risen.name ?? '', tile, cause, itemId });
}

/** The stones whose spell only the hall's foes may cast (`spells.wielder`, 25 § Channels): each splits at its holder's death. */
export function foeStones(registry: Registry): ReadonlySet<number> {
  const out = new Set<number>();
  if (!registry.hasTable('spells')) return out;
  const materials = registry.table('materials');
  for (const row of registry.table<{ id: string; stone: string; wielder?: string }>('spells').rows) {
    if (row?.wielder === 'hostile') out.add(materials.index(row.stone));
  }
  return out;
}
