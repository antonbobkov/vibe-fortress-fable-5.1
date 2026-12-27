/**
 * An artifact given to one dwarf (`02-systems/16-combat.md` § Bearing an artifact): who may bear it and
 * why not, what they put down for it, and the order itself.
 */

import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C, ItemFlag, type Equipment, type Item } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { EntityStore } from '@core/entities';
import { TileFlag } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { HealthReader } from '@systems/health/reader';
import type { ItemsReader } from '@systems/items';
import { HAUL_PRIORITY } from '@systems/jobs/constants';
import { itemEffect } from '@systems/items/item-effects';
import { isChannelRow } from '@systems/magic/cast';
import { claimItemForSoldier, inFoesArms, inVault, notHeld, reequipSoldier, type ArmorDefRow, type ItemDefRow, type WeaponDefRow } from './equipment';
import { getSkill } from './melee';

/** Why a dwarf may not bear an artifact, as `SetBearer` refuses it. */
export type BearerRefusal = 'not_artifact' | 'not_ours' | 'bad_dwarf' | 'no_hands' | 'no_caster' | 'jealous' | 'too_proud';

/** What the rules read: the tick's context has it all, and so has the reader's. */
export interface BearerView {
  readonly world: { readonly entities: EntityStore; readonly map: TickContext['world']['map'] };
  readonly registry: Registry;
  readonly readers: TickContext['readers'];
}

type Place =
  | { readonly in: 'weapon' | 'shield' }
  | { readonly in: 'armor'; readonly slot: keyof Equipment['armor'] }
  | { readonly in: 'clothing'; readonly slot: keyof Equipment['clothing'] };

function itemRow(v: BearerView, itemId: EntityId): ItemDefRow | undefined {
  const item = v.world.entities.get(itemId, C.Item);
  return item === undefined ? undefined : v.registry.table<ItemDefRow>('items').byIndex(item.type);
}

function weaponRow(v: BearerView, itemId: EntityId): WeaponDefRow | undefined {
  return v.registry.table<WeaponDefRow>('weapons').byId(itemRow(v, itemId)?.id ?? '');
}

/** Where a thing is borne: a weapon or a tool in the weapon hand, a shield or a crutch in the other, armor and clothes in their slots, a body garment over another. */
function placeOf(v: BearerView, itemId: EntityId, dwarfId: EntityId): Place | null {
  const row = itemRow(v, itemId);
  if (row === undefined) return null;
  if (weaponRow(v, itemId) !== undefined) return { in: 'weapon' };
  const armor = v.registry.table<ArmorDefRow>('armor').byId(row.id);
  if (armor !== undefined) return armor.armorSlot === 'shield' ? { in: 'shield' } : { in: 'armor', slot: armor.armorSlot };
  if (row.category === 'tool/crutch') return { in: 'shield' };
  const [group, slot] = row.category.split('/');
  if (group !== 'clothing') return null;
  const body = v.world.entities.get(dwarfId, C.Equipment)?.clothing.body ?? 0;
  return { in: 'clothing', slot: slot === 'body' && body !== 0 && body !== itemId ? 'over' : slot as keyof Equipment['clothing'] };
}

/** The gear with the item in its place: what a bearer wears once it has put down what the item takes the place of. */
function inPlace(equip: Equipment | undefined, place: Place, itemId: EntityId): Equipment {
  const out = equip ?? { weapon: 0, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 };
  if (place.in === 'armor') out.armor[place.slot] = itemId;
  else if (place.in === 'clothing') out.clothing[place.slot] = itemId;
  else out[place.in] = itemId;
  return out;
}

/** The dwarf's gear as it would be with the artifact borne, a copy; null for an artifact with no place. */
export function gearWith(v: BearerView, itemId: EntityId, dwarfId: EntityId): Equipment | null {
  const place = placeOf(v, itemId, dwarfId);
  if (place === null) return null;
  const down = putsDown(v, itemId, dwarfId);
  const keep = (id: EntityId): EntityId => (down.includes(id) ? 0 : id);
  const was = v.world.entities.get(dwarfId, C.Equipment);
  const copy: Equipment | undefined = was === undefined ? undefined : { ...was, weapon: keep(was.weapon), shield: keep(was.shield), armor: { ...was.armor }, clothing: { ...was.clothing } };
  return inPlace(copy, place, itemId);
}

/** The artifact's bearer by order, or 0. */
export function bearerOf(entities: Pick<EntityStore, 'get'>, itemId: EntityId): EntityId {
  return itemId === 0 ? 0 : entities.get<Item>(itemId, C.Item)?.art?.bearerId ?? 0;
}

/** The artifacts a dwarf bears by order, ascending: they are among what it carries. */
export function borneBy(v: BearerView, dwarfId: EntityId): EntityId[] {
  if (!v.readers.has('13')) return [];
  return v.readers.of<ItemsReader>('13').carriedItems(dwarfId).filter((id) => bearerOf(v.world.entities, id) === dwarfId).sort((a, b) => a - b);
}

/** What the dwarf puts down to take the artifact up: what is in its place, and what two hands cannot hold beside it. */
export function putsDown(v: BearerView, itemId: EntityId, dwarfId: EntityId): EntityId[] {
  const { entities } = v.world;
  const equip = entities.get(dwarfId, C.Equipment);
  const place = placeOf(v, itemId, dwarfId);
  if (place === null) return [];
  const out: EntityId[] = [];
  const put = (id: EntityId | undefined): void => { if (id !== undefined && id !== 0 && id !== itemId && entities.alive(id) && !out.includes(id)) out.push(id); };
  if (place.in === 'armor') put(equip?.armor[place.slot]);
  else if (place.in === 'clothing') put(equip?.clothing[place.slot]);
  else {
    put(equip?.[place.in]);
    if (place.in === 'weapon' && weaponRow(v, itemId)?.hands === 2) put(equip?.shield);
    if (place.in === 'shield' && weaponRow(v, equip?.weapon ?? 0)?.hands === 2) put(equip?.weapon);
    // The tool or the crutch it works or walks with, where this takes its place.
    const tool = entities.get(dwarfId, C.Worker)?.toolId ?? 0;
    const category = itemRow(v, itemId)?.category;
    if (tool !== 0 && itemRow(v, tool)?.category === category) put(tool);
  }
  return out;
}

/** Whether the artifact is the fortress's to give: no trader's, not at the depot, not a foe's, not forbidden, and seen. */
function ours(v: BearerView, itemId: EntityId, item: Item): boolean {
  const vaults = inVault(item) && notHeld(v.readers).has(itemId);
  if ((item.flags & (ItemFlag.Merchant | ItemFlag.AtDepot | (vaults ? 0 : ItemFlag.Foreign) | ItemFlag.Forbidden)) !== 0 || inFoesArms(v.world.entities, item)) return false;
  if (item.carriedBy !== 0) return true;
  const tile = v.readers.has('13') ? v.readers.of<ItemsReader>('13').tileOf(itemId) : -1;
  return tile >= 0 && v.world.map.hasFlag(tile, TileFlag.Discovered);
}

/** § Bearing an artifact, rule 4: why the dwarf may not bear it, or null. */
export function bearerRefusal(v: BearerView, itemId: EntityId, dwarfId: EntityId): BearerRefusal | null {
  const { entities } = v.world;
  const item = entities.get(itemId, C.Item);
  if (item?.art === undefined) return 'not_artifact';
  if (!ours(v, itemId, item)) return 'not_ours';
  const creature = entities.get(dwarfId, C.Creature);
  const alive = creature !== undefined && entities.alive(dwarfId) && v.readers.of<{ adults(): EntityId[] }>('10').adults().includes(dwarfId);
  if (!alive || creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR || (creature.cagedIn ?? 0) !== 0 || !entities.has(dwarfId, C.Position)) return 'bad_dwarf';
  const place = placeOf(v, itemId, dwarfId);
  if (place === null) return 'not_artifact';
  const weapon = weaponRow(v, itemId);
  const hands = place.in === 'shield' || weapon?.hands === 2 ? 2 : 1;
  if ((place.in === 'weapon' || place.in === 'shield') && v.readers.has('17') && !v.readers.of<HealthReader>('17').canWield(dwarfId, hands)) return 'no_hands';
  if (weapon !== undefined && isChannelRow(weapon) && getSkill(entities, v.registry, dwarfId, 'runecraft') < 1) return 'no_caster';
  // A quirk that asks something of its bearer (`sole_artifact`, `min_skill`), read by its effect.
  const sole = (id: EntityId): boolean => itemEffect(entities, v.registry, id, 'sole_artifact') > 0;
  const down = putsDown(v, itemId, dwarfId);
  const others = borneBy(v, dwarfId).filter((id) => id !== itemId && !down.includes(id));
  if (others.length > 0 && (sole(itemId) || others.some(sole))) return 'jealous';
  const least = itemEffect(entities, v.registry, itemId, 'min_skill');
  if (least > 0 && weapon !== undefined && getSkill(entities, v.registry, dwarfId, weapon.skill) < least) return 'too_proud';
  return null;
}

/** § Bearing an artifact, Fetched first: the key of the job that brings the hall one that is nobody's yet. */
export function fetchKey(itemId: EntityId): string {
  return `fetch_artifact:${itemId}`;
}

type JobLook = { byKey(key: string): { readonly id: number; readonly data: Readonly<Record<string, unknown>> } | undefined };

/** The order to fetch the artifact: its job and the dwarf it is for; null with none. */
function fetchOrder(v: Pick<BearerView, 'readers'>, itemId: EntityId): { readonly jobId: number; readonly dwarfId: EntityId } | null {
  const job = v.readers.has('11') ? v.readers.of<JobLook>('11').byKey(fetchKey(itemId)) : undefined;
  const dwarfId = job?.data['bearerId'];
  return job === undefined || typeof dwarfId !== 'number' ? null : { jobId: job.id, dwarfId };
}

/** The dwarf it is to be fetched for, 0 for none. */
export function fetchedFor(v: Pick<BearerView, 'readers'>, itemId: EntityId): EntityId {
  return fetchOrder(v, itemId)?.dwarfId ?? 0;
}

/** The hall has the artifact now: whoever it was fetched for bears it, unless they may no longer; then it is free stock where it lies. */
export function artifactFetched(ctx: TickContext, itemId: EntityId): void {
  const order = fetchOrder(ctx, itemId);
  if (order === null) return;
  ctx.jobs.cancel(order.jobId, 'bearer');
  setBearer(ctx, { type: 'SetBearer', itemId, dwarfId: order.dwarfId } as Command);
}

function reequipIfSoldier(ctx: TickContext, id: EntityId): void {
  const squadId = ctx.world.entities.get(id, C.Soldier)?.squadId ?? 0;
  const squad = squadId === 0 ? undefined : ctx.world.entities.get(squadId, C.Squad);
  if (squad !== undefined) reequipSoldier(ctx, squad, id);
}

/**
 * `SetBearer { itemId, dwarfId }`: it is the dwarf's at once, as a kit claim is; with 0 it is put down where its
 * bearer stands. One that is nobody's yet is fetched first, by any hauler, and the order waits for that.
 */
export function setBearer(ctx: TickContext, cmd: Command): CommandResult {
  const { entities, map } = ctx.world;
  const items = ctx.world.services.items;
  const itemId = cmd['itemId'];
  const dwarfId = cmd['dwarfId'];
  const item = typeof itemId === 'number' ? entities.get(itemId, C.Item) : undefined;
  if (typeof itemId !== 'number' || item?.art === undefined || items?.setBearer === undefined) return reject('not_artifact');
  if (typeof dwarfId !== 'number') return reject('bad_dwarf');
  const before = item.art.bearerId ?? 0;
  const order = fetchOrder(ctx, itemId);
  if (order !== null) {
    if (dwarfId === order.dwarfId) return OK;
    if (dwarfId === 0) { ctx.jobs.cancel(order.jobId, 'bearer'); return OK; }
  }
  if (before === dwarfId) return OK;
  const tileOf = (id: EntityId): TileIndex => {
    const p = entities.get(id, C.Position);
    return p === undefined ? -1 : map.index(p.x, p.y, p.z);
  };
  // 27 § Being away: what is off the map with a raid is in nobody's hands here.
  if (entities.has(item.carriedBy, C.Away) || entities.has(dwarfId, C.Away)) return reject('on_sortie');
  if (dwarfId === 0) {
    items.setBearer(itemId, 0);
    items.setOwner(itemId, 0);
    const tile = tileOf(before);
    if (tile >= 0) items.dropAt(itemId, tile);
    reequipIfSoldier(ctx, before);
    return OK;
  }
  const refused = bearerRefusal(ctx, itemId, dwarfId);
  if (refused !== null) return reject(refused);
  if (item.carriedBy === 0 && notHeld(ctx.readers).has(itemId)) {
    if (order !== null) ctx.jobs.cancel(order.jobId, 'bearer');
    ctx.jobs.create(fetchKey(itemId), { type: 'fetch_artifact', priority: HAUL_PRIORITY, target: { kind: 'entity', ref: itemId }, workTile: 'adjacent',
      inputs: [{ filter: { itemId }, count: 1, wholeItem: true }], data: { bearerId: dwarfId, anchorTile: ctx.readers.of<ItemsReader>('13').tileOf(itemId) } });
    return OK;
  }

  // Whoever was to carry, melt or dump it lets it go.
  if (item.reservedBy !== 0) ctx.world.services.jobs?.cancel(item.reservedBy, 'bearer');
  items.setFlag(itemId, ItemFlag.Melt | ItemFlag.Dump, false);
  const wearer = entities.get(itemId, C.Item)?.carriedBy ?? 0;
  const tile = tileOf(dwarfId);
  for (const id of putsDown(ctx, itemId, dwarfId)) {
    items.setBearer(id, 0);
    items.setOwner(id, 0);
    items.dropAt(id, tile);
    const worker = entities.get(dwarfId, C.Worker);
    if (worker?.toolId === id) entities.add(dwarfId, C.Worker, { ...worker, toolId: 0 });
  }
  items.setBearer(itemId, dwarfId);
  claimItemForSoldier(entities, itemId, dwarfId, items);
  const place = placeOf(ctx, itemId, dwarfId) as Place;
  entities.add(dwarfId, C.Equipment, inPlace(entities.get(dwarfId, C.Equipment), place, itemId));
  if (wearer !== 0 && wearer !== dwarfId) reequipIfSoldier(ctx, wearer);
  reequipIfSoldier(ctx, dwarfId);
  return OK;
}
