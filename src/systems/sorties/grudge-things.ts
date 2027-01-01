/**
 * What the hall lost, kept where it lies: `02-systems/27-sorties.md` § The grudge book, The things
 * themselves. A thing is written down whole as it leaves, its name, its maker, its wear and the stone set in
 * it, and made again from that on the day it comes home. An animal keeps its entity and is off the map, as one
 * is that went with a raid of ours; an artifact is in 13's list of artifacts all the while.
 */

import { C, ItemFlag, type Corpse, type Item } from '@core/components';
import { idsToStrings } from '@core/id-fields';
import type { Registry } from '@core/registry';
import { serializeValue } from '@core/serialize';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ItemsReader } from '@systems/items/reader';
import { revived, stepOff, stepOn } from './away';
import { GRUDGE_KEPT, GRUDGE_QUALITY } from './constants';

export interface LostThing {
  readonly kind: 'item' | 'artifact' | 'animal' | 'body';
  /** An item's type or an animal's species, by content id. */
  readonly type: string;
  readonly material?: string;
  readonly count: number;
  readonly quality?: number;
  /** A name of its own; a body's: whose it is. */
  readonly name?: string;
  /** In marks, as it was. */
  readonly worth: number;
  readonly ownerId?: EntityId;
  readonly owner?: string;
  readonly makerId?: EntityId;
  readonly maker?: string;
  /** The animal, off the map; or the dead dwarf whose body it is. */
  readonly who?: EntityId;
  /** The item, or a body's own part, as a save has it: what it is made again from. Gone once it is home. */
  item?: unknown;
  corpse?: unknown;
  /** When it came home. */
  home?: Tick;
}

interface Row { readonly id: string; readonly category: string }

/** Worth a line whatever it costs: a thing with a name, an owner, or a masterwork's quality; an animal, a body. */
export const dear = (thing: LostThing): boolean => thing.kind !== 'item' || thing.name !== undefined || thing.owner !== undefined || (thing.quality ?? 0) >= GRUDGE_QUALITY;

const dearness = (t: LostThing): number => (t.kind === 'body' ? 2 : dear(t) ? 1 : 0);
/** The bodies first, then what is worth a line by itself, each the dearest first. */
export const byDearness = (a: LostThing, b: LostThing): number => dearness(b) - dearness(a) || b.worth - a.worth;

const nameOf = (ctx: TickContext, id: EntityId): string => (id === 0 ? '' : ctx.world.entities.get(id, C.Creature)?.name ?? '');

/** What is written of an item; null for what is no loss of the hall's, or too small to write down. */
export function thingOf(ctx: TickContext, id: EntityId): LostThing | 'small' | null {
  const { entities } = ctx.world;
  const item = entities.get(id, C.Item);
  if (item === undefined || (item.flags & (ItemFlag.Foreign | ItemFlag.Merchant)) !== 0) return null;
  const type = ctx.registry.table<Row>('items').byIndex(item.type) as Row;
  const corpse = entities.get(id, C.Corpse);
  if (corpse !== undefined && corpse.dwarfName === null) return null;
  const worth = ctx.readers.of<ItemsReader>('13').value(id);
  if (corpse !== undefined) {
    const who = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').deadOf(id) : 0;
    return { kind: 'body', type: type.id, count: 1, name: corpse.dwarfName ?? '', worth, ...(who === 0 ? {} : { who }), corpse: serializeValue(idsToStrings(C.Corpse.name, { ...corpse, wornItems: [] }, ctx.registry)) };
  }
  const material = ctx.registry.table<{ id: string }>('materials').byIndex(item.material)?.id ?? '';
  const owner = nameOf(ctx, item.ownerId);
  const maker = nameOf(ctx, item.crafterId);
  const facts = {
    type: type.id, material, count: item.count, quality: item.quality, worth, ...(item.name === undefined ? {} : { name: item.name }),
    ...(owner === '' ? {} : { ownerId: item.ownerId, owner }), ...(maker === '' ? {} : { makerId: item.crafterId, maker }),
  };
  if (item.art !== undefined) return { kind: 'artifact', ...facts };
  if (item.name === undefined && !GRUDGE_KEPT.some((c) => type.category === c || type.category.startsWith(`${c}/`))) return 'small';
  return { kind: 'item', ...facts, item: saved(ctx.registry, item) };
}

const saved = (registry: Registry, item: Item): unknown => {
  // Whose hands, chest or cell it was in is over.
  const { occupantId: _held, compostAt: _heap, returning: _barrow, ...rest } = item;
  return serializeValue(idsToStrings(C.Item.name, rest, registry));
};

/** The dwarf's own body, where nobody has made one of it: it fell far from here. */
export function bodyThing(ctx: TickContext, id: EntityId): LostThing {
  return { kind: 'body', type: 'skeleton', count: 1, name: nameOf(ctx, id), worth: 0, who: id };
}

/** An animal led off: it is off the map from now on, and the same animal comes home. */
export function animalThing(ctx: TickContext, id: EntityId): LostThing | null {
  const creature = ctx.world.entities.get(id, C.Creature);
  const tame = ctx.world.entities.get(id, C.Tame);
  if (creature === undefined || tame === undefined) return null;
  const species = ctx.registry.table<{ id: string; name: string }>('creatures').byIndex(creature.species);
  const named = creature.name !== '' && creature.name !== species?.name && creature.name !== species?.id;
  const owner = nameOf(ctx, tame.petOf);
  stepOff(ctx, id, 0);
  return { kind: 'animal', type: species?.id ?? '', count: 1, worth: 0, who: id, ...(named ? { name: creature.name } : {}), ...(owner === '' ? {} : { ownerId: tame.petOf, owner }) };
}

/** Lays a thing down at home as it was, its owner's again while he lives; the entity, or 0 for an artifact that is not there now. */
export function layThing(ctx: TickContext, thing: LostThing, tile: TileIndex): EntityId {
  const { entities, services } = ctx.world;
  const { items } = services;
  if (items === null) return 0;
  if (thing.kind === 'artifact') {
    const kept = ctx.readers.of<ItemsReader>('13').artifacts().find((r) => r.name === thing.name && r.away !== undefined)?.away?.item;
    return kept === undefined ? 0 : items.layArtifact?.(kept.design, kept.quality, tile, { ...kept, how: 'regained' }) ?? 0;
  }
  if (thing.kind === 'animal') {
    if (thing.who === undefined || !entities.alive(thing.who)) return 0;
    stepOn(ctx, thing.who, tile);
    return thing.who;
  }
  if (thing.kind === 'body') return layBones(ctx, thing, tile);
  const item = revived<Item>(C.Item.name, thing.item, ctx.registry);
  const id = ctx.spawn.item(item.type, item.material, tile, thing.count, item.quality);
  items.cameBack?.(id, { ...item, count: thing.count });
  if (thing.ownerId !== undefined && entities.alive(thing.ownerId) && !entities.has(thing.ownerId, C.Away)) items.setOwner(id, thing.ownerId);
  return id;
}

/** A dwarf's bones, with his name on them: 14 buries them as any other's, unless a stone stands for him already. */
function layBones(ctx: TickContext, thing: LostThing, tile: TileIndex): EntityId {
  const { registry } = ctx;
  const { entities, services } = ctx.world;
  const creatures = registry.table<{ id: string; size: number }>('creatures');
  const species = creatures.index('dwarf') as Corpse['species'];
  const id = ctx.spawn.item(registry.table('items').index('skeleton'), registry.table('materials').index('skull_bone'), tile, 1);
  const item = entities.get(id, C.Item) as Item;
  services.items?.cameBack?.(id, { ...item, rotStage: 3 });
  const corpse: Corpse = thing.corpse !== undefined ? revived<Corpse>(C.Corpse.name, thing.corpse, registry)
    : { species, diedTick: ctx.tick, wornItems: [], dwarfName: thing.name ?? '', weight: creatures.byIndex(species)?.size ?? 0 };
  const who = thing.who ?? 0;
  const atRest = who === 0 || (ctx.readers.has('14') && ctx.readers.of<BuildingsReader>('14').remembered().some((r) => r.dwarfId === who));
  entities.add<Corpse>(id, C.Corpse, { ...corpse, ...(atRest ? { memorialized: true } : {}) });
  if (!atRest) ctx.emit({ type: 'CorpseCreated', id, itemId: id, creatureId: who, species: corpse.species });
  return id;
}

/** The friends of one, and who is married to him, ascending. */
export const friendsOf = (ctx: TickContext, id: EntityId): EntityId[] => {
  const { entities } = ctx.world;
  const hall = ctx.readers.of<DwarvesReader>('10');
  return [...hall.list(), ...hall.away()].filter((other) => {
    const ties = entities.get(other, C.Relationships);
    return other !== id && ties !== undefined && (ties.friends.includes(id) || ties.spouse === id);
  }).sort((a, b) => a - b);
};
