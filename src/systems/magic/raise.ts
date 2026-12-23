/**
 * The risen: `02-systems/25-runecraft.md` § Summons, The risen, and § Hexers, The bone-caller.
 *
 * A foe's `raise` channel gets a dead body up. The body's item is gone (13's `raiseBody`), what it
 * wore stands on the risen, and the risen is a summon of its caller and a hostile of no party: 18
 * walks it, 16 fights it, and 25 lets it fade at its day's end, or within the hour once its caller
 * is dead, caged or gone. 13 lays down what it leaves. Nothing here draws.
 */

import { C, type Equipment, type Hostile, type Risen, type Summoned } from '@core/components';
import { MAX_CREATURES } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { SpellDef } from '@content/generate';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { ItemsReader } from '@systems/items';
import { BONECALLER_RUNE, MAX_SUMMONS_PER_CASTER, SUMMON_TICKS } from './constants';
import { MILLI } from './rune';
import { freeTileBeside, livingAt, summonsOf } from './summon';

/** The role of a raised body (18 § Party AI). */
export const RISEN_ROLE = 'risen';

/** The states of a party in which its bone-caller raises: at grips, or waiting before a shut hall. */
const RAISING_STATES: ReadonlySet<string> = new Set(['engage', 'loiter']);

/** Ticks since its death in which a body cannot be raised yet. */
const RAISE_AFTER_DEATH = 1;

/** What a Raise will get up, and where it will stand. */
export interface RaisePlan {
  readonly corpseId: EntityId;
  readonly species: number;
  /** The body's tile. */
  readonly from: TileIndex;
  /** Where the risen stands: the body's tile, or a free one beside it. */
  readonly tile: TileIndex;
  /** The caller's first of its raid: its rune is whole. */
  readonly first: boolean;
}

/** `magic.risenOf(casterId)`: the risen a bone-caller has standing, ascending. */
export function risenOf(entities: EntityStore, casterId: EntityId): EntityId[] {
  return summonsOf(entities, casterId).filter((id) => entities.has(id, C.Risen));
}

/**
 * § Spells, Raise: cast while the caster's party is at grips or waits, with fewer than
 * `MAX_SUMMONS_PER_CASTER` standing, the creature count under `MAX_CREATURES`, and a raisable body
 * within the spell's range in the caster's line of sight: the nearest, then the lowest item id, of
 * those the risen has a tile to stand on. Null when it is not cast.
 */
export function planRaise(ctx: TickContext, casterId: EntityId, spell: SpellDef, range: number, sees: (from: TileIndex, to: TileIndex) => boolean): RaisePlan | null {
  const entities = ctx.world.entities;
  const pos = entities.get(casterId, C.Position);
  if (pos === undefined || spell.summon === undefined || !ctx.readers.has('13')) return null;
  const party = entities.get(entities.get(casterId, C.Hostile)?.partyId ?? 0, C.Party);
  if (party === undefined || !RAISING_STATES.has(party.state)) return null;
  if (summonsOf(entities, casterId).length >= MAX_SUMMONS_PER_CASTER || entities.with(C.Creature).length >= MAX_CREATURES) return null;
  const species = ctx.registry.table('creatures').index(spell.summon);
  if (species <= 0) return null;
  const map = ctx.world.map;
  const items = ctx.readers.of<ItemsReader>('13');
  const at = map.index(pos.x, pos.y, pos.z);
  const near: { id: EntityId; tile: TileIndex; dist: number }[] = [];
  for (const id of entities.with(C.Corpse)) {
    const p = entities.get(id, C.Position);
    if (p === undefined) continue;
    const dist = Math.max(Math.abs(p.x - pos.x), Math.abs(p.y - pos.y)) + Math.abs(p.z - pos.z) * 2;
    // 14 hears whose body it is (`CorpseCreated`) in the tick after the death: raised sooner, a dwarf would be no one.
    if (dist > range || ctx.tick - (entities.get(id, C.Corpse)?.diedTick ?? 0) <= RAISE_AFTER_DEATH) continue;
    const tile = items.raisableAt(id);
    if (tile >= 0) near.push({ id, tile, dist });
  }
  near.sort((a, b) => a.dist - b.dist || a.id - b.id);
  for (const body of near) {
    if (body.tile !== at && !sees(at, body.tile)) continue;
    const own = ctx.readers.pathing.passable(body.tile, 'walker') && !livingAt(ctx, body.tile);
    const tile = own ? body.tile : freeTileBeside(ctx, body.tile, species);
    if (tile < 0) continue;
    return { corpseId: body.id, species, from: body.tile, tile, first: (entities.get(casterId, C.Rune)?.current ?? 0) >= BONECALLER_RUNE * MILLI };
  }
  return null;
}

/** The raising is answered: the body is gone and the risen stands, in what the body wore (`Raised`). */
export function answerRaise(ctx: TickContext, casterId: EntityId, plan: RaisePlan): EntityId {
  const entities = ctx.world.entities;
  const corpse = entities.get(plan.corpseId, C.Corpse);
  const caster = entities.get(casterId, C.Creature);
  const items = ctx.world.services.items;
  if (corpse === undefined || caster === undefined || items?.raiseBody === undefined) return 0;
  const name = corpse.dwarfName ?? undefined;
  const dwarfId = name === undefined || !ctx.readers.has('14') ? 0 : ctx.readers.of<BuildingsReader>('14').deadOf(plan.corpseId);
  const id = ctx.world.services.spawn.creature(plan.species, plan.tile, caster.faction, name === undefined ? undefined : { name });
  if (id === 0) return 0;
  entities.add<Summoned>(id, C.Summoned, { summonerId: casterId, fadesAt: ctx.tick + SUMMON_TICKS });
  entities.add<Hostile>(id, C.Hostile, {
    partyId: 0, role: RISEN_ROLE, behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0,
  });
  entities.add<Risen>(id, C.Risen, {
    fromSpecies: corpse.species, diedTick: corpse.diedTick,
    ...(dwarfId === 0 ? {} : { dwarfId }), ...(name === undefined ? {} : { name }),
  });
  wear(ctx, id, items.raiseBody(plan.corpseId, id));
  ctx.emit({
    type: 'Raised', id, casterId, corpseItemId: plan.corpseId, fromSpecies: corpse.species, dwarfId, name: name ?? '', tile: plan.from, first: plan.first,
  });
  return id;
}

/** The risen wears the body's armor and clothes, a slot each; its weapon, shield and the rest it only bears along. */
function wear(ctx: TickContext, id: EntityId, borne: readonly EntityId[]): void {
  const types = ctx.registry.table<{ id: string; category?: string }>('items');
  const armor = ctx.registry.table<{ id: string; armorSlot?: string }>('armor');
  const equip: Equipment = {
    weapon: 0, shield: 0, quiver: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 },
  };
  let worn = false;
  for (const itemId of borne) {
    const row = types.byIndex(ctx.world.entities.get(itemId, C.Item)?.type ?? 0);
    if (row === undefined) continue;
    const slot = armor.byId(row.id)?.armorSlot;
    const cloth = row.category?.startsWith('clothing/') === true ? row.category.slice('clothing/'.length) : undefined;
    if (slot !== undefined && slot in equip.armor) {
      const at = slot as keyof Equipment['armor'];
      if (equip.armor[at] !== 0) continue;
      equip.armor[at] = itemId;
    } else if (cloth !== undefined && cloth in equip.clothing) {
      const own = cloth as keyof Equipment['clothing'];
      const at = equip.clothing[own] === 0 ? own : own === 'body' ? 'over' : null;
      if (at === null || equip.clothing[at] !== 0) continue;
      equip.clothing[at] = itemId;
    } else continue;
    worn = true;
  }
  if (worn) ctx.world.entities.add<Equipment>(id, C.Equipment, equip);
}

/**
 * Nothing raised stands more than an hour without a living caller at large: the risen of a caller
 * that has died (`dead`, its `CreatureDied`), sits in a cage or is no longer on the map fade at the
 * next `HourPassed`, and `RisenReleased` says so once a caller.
 */
export function releaseRisen(ctx: TickContext, dead: EntityId = 0): void {
  const entities = ctx.world.entities;
  if (entities.store(C.Risen).size === 0) return;
  const loosed = new Map<EntityId, { count: number; reason: string }>();
  for (const id of entities.with(C.Risen)) {
    const summoned = entities.get(id, C.Summoned);
    if (!entities.alive(id) || summoned === undefined || summoned.fadesAt <= ctx.tick) continue;
    const caller = summoned.summonerId;
    if (dead !== 0 && caller !== dead) continue;
    const reason = dead !== 0 ? 'caller_died'
      : !entities.alive(caller) ? 'caller_left'
        : (entities.get(caller, C.Creature)?.cagedIn ?? 0) !== 0 ? 'caller_caged' : null;
    if (reason === null) continue;
    entities.add<Summoned>(id, C.Summoned, { ...summoned, fadesAt: ctx.tick });
    loosed.set(caller, { count: (loosed.get(caller)?.count ?? 0) + 1, reason });
  }
  for (const [casterId, { count, reason }] of loosed) ctx.emit({ type: 'RisenReleased', casterId, count, reason });
}
