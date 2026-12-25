/**
 * Being off the map: `02-systems/27-sorties.md` § Being away.
 *
 * A dwarf who steps off keeps its entity, and with it all that others know of it. What a system finds one *to
 * work on* by (a body to tend, needs, a brain, labors, a mood, kit, a soldier's post) is put away in its `Away`,
 * so that a loop over the hall's people does not meet it and no system has to ask. The few that must still count
 * the away ask for them by name (10's `away()`).
 */

import { C, type Equipment, type Item } from '@core/components';
import type { ComponentType } from '@core/entities';
import { idsToStrings, stringsToIds } from '@core/id-fields';
import type { CrossingRow } from '@core/pocket';
import type { Registry } from '@core/registry';
import { deserializeValue, serializeValue } from '@core/serialize';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';

/** What is put away while one is off the map. */
const PUT_AWAY = [
  C.Motion, C.Body, C.Needs, C.Brain, C.Labors, C.Worker, C.Mood, C.Equipment, C.Soldier, C.Tame, C.Rune, C.Spellbound,
] as unknown as readonly ComponentType<unknown>[];

const byName = new Map(PUT_AWAY.map((type) => [type.name, type]));

/** The save's form of a component; run over a form that a load has half undone, the same again. */
const plain = (value: unknown): unknown => serializeValue(value);

/** A component as the save has it, live again. */
export const revived = <T>(name: string, saved: unknown, registry: Registry): T => stringsToIds(name, deserializeValue(plain(saved)), registry) as T;

/** Off the map with all it carries. It keeps its entity. */
export function stepOff(ctx: TickContext, id: EntityId, sortieId: number): void {
  const { entities, services } = ctx.world;
  services.combat?.clearTarget(id);
  const { movement } = services;
  const tile = movement?.tileOf(id) ?? -1;
  movement?.stopWalking(id);
  if (tile >= 0) services.spatial?.remove(id, tile);
  entities.remove(id, C.Position);
  const kept: Record<string, string> = {};
  for (const type of PUT_AWAY) {
    const value = entities.get(id, type);
    if (value === undefined) continue;
    kept[type.name] = JSON.stringify(plain(idsToStrings(type.name, value, ctx.registry)));
    entities.remove(id, type);
  }
  entities.add(id, C.Away, { sortieId, kept });
}

/** Back on the map, on `tile`, as it went but for what `now` says of it. */
export function stepOn(ctx: TickContext, id: EntityId, tile: TileIndex, now?: CrossingRow): void {
  const { entities, services } = ctx.world;
  const away = entities.get(id, C.Away);
  if (away === undefined) return;
  entities.remove(id, C.Away);
  const kept = { ...away.kept };
  if (now !== undefined) {
    for (const name of [C.Body.name, C.Equipment.name, C.Rune.name, C.Spellbound.name]) {
      const changed = now.components[name];
      if (changed === undefined) delete kept[name];
      else kept[name] = JSON.stringify(plain(changed));
    }
    const skills = now.components[C.Skills.name];
    if (skills !== undefined) entities.add(id, C.Skills, revived(C.Skills.name, skills, ctx.registry));
  }
  for (const [name, saved] of Object.entries(kept)) {
    const type = byName.get(name);
    if (type !== undefined) entities.add(id, type, revived(name, JSON.parse(saved), ctx.registry));
  }
  settle(ctx, id);
  services.movement?.teleport(id, tile);
}

/** As `now` says of one who is still away: what a fight changed of him he has when he is back. */
export function keepAs(ctx: TickContext, id: EntityId, now: CrossingRow): void {
  const { entities } = ctx.world;
  const away = entities.get(id, C.Away);
  if (away === undefined) return;
  const kept = { ...away.kept };
  for (const name of [C.Body.name, C.Equipment.name]) if (now.components[name] !== undefined) kept[name] = JSON.stringify(plain(now.components[name]));
  entities.add(id, C.Away, { ...away, kept });
  const skills = now.components[C.Skills.name];
  if (skills !== undefined) entities.add(id, C.Skills, revived(C.Skills.name, skills, ctx.registry));
}

/** The clothes on him by a fight's row. */
export function clothesOf(now: CrossingRow, registry: Registry): EntityId[] {
  const kit = now.components[C.Equipment.name];
  return kit === undefined ? [] : Object.values(revived<Equipment>(C.Equipment.name, kit, registry).clothing).filter((id) => id !== 0);
}

/** What it was doing is over, and what it was bound to may be gone. */
function settle(ctx: TickContext, id: EntityId): void {
  const { entities } = ctx.world;
  const alive = (other: EntityId): EntityId => (other !== 0 && entities.alive(other) ? other : 0);
  const motion = entities.get(id, C.Motion);
  if (motion !== undefined) entities.add(id, C.Motion, { ...motion, pathId: 0, stepIndex: 0, progress: 0, repathCount: 0, waitUntil: 0 });
  const worker = entities.get(id, C.Worker);
  if (worker !== undefined) entities.add(id, C.Worker, { ...worker, jobId: 0, phase: 0, carrying: 0, toolId: alive(worker.toolId) });
  const brain = entities.get(id, C.Brain);
  if (brain !== undefined) {
    const { watchSince: _since, watchLeft: _left, shelterSince: _in, shelterLeft: _out, ...rest } = brain;
    entities.add(id, C.Brain, { ...rest, behavior: 'idle', activity: '', targetTile: -1, behaviorUntil: ctx.tick });
  }
  const tame = entities.get(id, C.Tame);
  if (tame !== undefined) entities.add(id, C.Tame, { ...tame, petOf: alive(tame.petOf), assignedTo: alive(tame.assignedTo), pastureId: alive(tame.pastureId) });
  // A slot names a thing in its hands: what it took up there and what it left there is no thing of the hall's.
  const kit = entities.get(id, C.Equipment);
  if (kit !== undefined) {
    const mine = (item: EntityId): EntityId => (entities.get(item, C.Item)?.carriedBy === id ? item : 0);
    const slots = <T extends object>(worn: T): T => Object.fromEntries(Object.entries(worn).map(([slot, item]) => [slot, mine(item as EntityId)])) as T;
    entities.add(id, C.Equipment, { ...kit, weapon: mine(kit.weapon), shield: mine(kit.shield), quiver: mine(kit.quiver), armor: slots(kit.armor), clothing: slots(kit.clothing) });
  }
  const soldier = entities.get(id, C.Soldier);
  if (soldier !== undefined) {
    if (entities.get(soldier.squadId, C.Squad)?.members.includes(id) === true) entities.add(id, C.Soldier, { ...soldier, targetId: 0, cooldownUntil: 0, lastShiftTick: ctx.tick });
    else entities.remove(id, C.Soldier);
  }
}

/** What each of `owners` carries and what is in that, each thing once, ascending. */
export function carriedBy(ctx: TickContext, owners: readonly EntityId[]): EntityId[] {
  const { entities } = ctx.world;
  const out = new Set<EntityId>();
  const take = (id: EntityId): void => {
    if (out.has(id)) return;
    out.add(id);
    for (const inside of entities.get(id, C.Container)?.contents ?? []) take(inside);
  };
  const items = ctx.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13');
  for (const owner of owners) for (const id of items.carriedItems(owner)) take(id);
  return [...out].sort((a, b) => a - b);
}

/** The items of a fight's rows, live, by id. */
function itemsNow(ctx: TickContext, rows: readonly CrossingRow[]): Map<EntityId, Item> {
  const now = new Map<EntityId, Item>();
  for (const row of rows) {
    const saved = row.components[C.Item.name];
    if (row.kind === 'item' && saved !== undefined) now.set(row.id, revived<Item>(C.Item.name, saved, ctx.registry));
  }
  return now;
}

const holderIn = (now: ReadonlyMap<EntityId, Item>, item: Item | undefined): EntityId =>
  item === undefined ? 0 : item.containerId !== 0 ? holderIn(now, now.get(item.containerId)) : item.carriedBy;

/** The things that `owner` has by a fight's rows. */
export function heldBy(ctx: TickContext, rows: readonly CrossingRow[], owner: EntityId): EntityId[] {
  const now = itemsNow(ctx, rows);
  return [...now].filter(([, item]) => holderIn(now, item) === owner).map(([id]) => id);
}

/**
 * What the raid did to the hall's own things that come home with `owners`: spent, worn, renamed. What one took up
 * that another went with is laid down on `depot`, nobody's. Called before the owners step on, whose kit names them.
 */
export function writeThings(ctx: TickContext, rows: readonly CrossingRow[], owners: readonly EntityId[], depot: TileIndex): void {
  const now = itemsNow(ctx, rows);
  const items = ctx.world.services.items;
  for (const [id, item] of now) {
    const here = ctx.world.entities.get(id, C.Item);
    // A thing that was not the hall's when they left is `loot.ts`'s to lay down.
    if (here === undefined || !owners.includes(holderIn(now, item))) continue;
    items?.cameBack?.(id, item);
    if (item.containerId === 0 && here.containerId === 0 && item.carriedBy !== here.carriedBy) {
      items?.setOwner(id, 0);
      items?.dropAt(id, depot);
    }
  }
}
