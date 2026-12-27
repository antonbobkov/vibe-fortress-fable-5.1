/**
 * 16 § Equipment, sharing the ammunition (T-1597): a squad's shooters fill up from stock together, whoever has
 * least first, and hand on to one of them who has next to none while the others have plenty.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { AMMO_SUPPLIED, SOLDIER_AMMO } from './constants';
import { claimItemForSoldier, isAvailableItem, kitOfType, kitPool, type KitPool } from './equipment';
import { hasShotToHand } from './threats';

/** The ammunition a launcher shoots; undefined for anything else. */
export function ammoOf(entities: Pick<EntityStore, 'get'>, registry: Registry, itemId: EntityId): string | undefined {
  const item = itemId === 0 ? undefined : entities.get(itemId, C.Item);
  const row = item === undefined ? undefined : registry.table<{ id: string }>('items').byIndex(item.type);
  return row === undefined ? undefined : registry.table<{ id: string; launcher?: { ammo?: string } }>('weapons').byId(row.id)?.launcher?.ammo;
}

/**
 * How well a launcher would be supplied in this member's hands, for the choice of one: 2 with `AMMO_SUPPLIED` shots
 * or more, 1 with a few, 0 with none. It counts what the member carries and an even share of the rest of what the
 * squad has and of the free stock.
 */
export function supplyOf(ctx: TickContext, squad: Squad, soldierId: EntityId, ammo: string, pool: KitPool): 0 | 1 | 2 {
  const { entities } = ctx.world;
  const type = ctx.registry.table('items').index(ammo);
  let own = 0;
  let free = 0;
  for (const id of kitOfType(entities, pool, type)) {
    const item = entities.get(id, C.Item);
    if (item === undefined) continue;
    if (item.carriedBy === soldierId) own += item.count;
    else if (isAvailableItem(entities, id) || (item.ownerId === item.carriedBy && squad.members.includes(item.carriedBy))) free += item.count;
  }
  const shots = own + Math.floor(free / Math.max(1, squad.members.length));
  return shots >= AMMO_SUPPLIED ? 2 : shots > 0 ? 1 : 0;
}

/** Whether a member draws ammunition: one with a launcher in a ranged squad, or one that bears its launcher by order. */
function shoots(entities: EntityStore, squad: Squad, id: EntityId): boolean {
  const equip = entities.get(id, C.Equipment);
  if (equip === undefined || equip.weapon === 0 || !entities.alive(equip.weapon)) return false;
  if (entities.get(equip.weapon, C.Item)?.art?.bearerId === id) return true;
  return squad.equipment.ranged && (equip.shield === 0 || entities.get(equip.shield, C.Item)?.art?.bearerId !== id);
}

/** Whether a member of the squad draws ammunition and has none left: it looks for some each hour. */
export function lacksShots(readers: ReaderSetLike, entities: EntityStore, registry: Registry, squad: Squad): boolean {
  return squad.members.some((id) => entities.alive(id) && shoots(entities, squad, id) && !hasShotToHand(readers, entities, registry, id));
}

interface Shooter {
  readonly id: EntityId;
  readonly stacks: EntityId[];
  /** Up and in no bed: it is supplied first, and nobody hands on to one that is not. */
  readonly fit: boolean;
  /** Not in a fight: nothing is handed from or to one that is. */
  readonly free: boolean;
  count: number;
}

/** The one with fewest shots (ties by the squad's order), or undefined when all have `SOLDIER_AMMO`. */
function neediest(list: readonly Shooter[]): Shooter | undefined {
  let least: Shooter | undefined;
  for (const s of list) if (s.count < SOLDIER_AMMO && (least === undefined || s.count < least.count)) least = s;
  return least;
}

/** Hands `n` units of a stack to a shooter: a part of a larger stack, joined to one it carries when they are alike. */
function give(ctx: TickContext, stack: EntityId, n: number, to: Shooter): number {
  const { entities } = ctx.world;
  const items = ctx.world.services.items;
  const count = entities.get(stack, C.Item)?.count ?? 0;
  if (items === null || count <= 0 || n <= 0) return 0;
  const part = count > n ? items.split(stack, n) : stack;
  if (part === 0) return 0;
  claimItemForSoldier(entities, part, to.id, items);
  if (!to.stacks.some((own) => items.merge(own, part))) to.stacks.push(part);
  return Math.min(count, n);
}

/**
 * One look of a squad at its ammunition, a kind at a time. The free stock goes a shot at a time to whoever has least,
 * the fit first, up to `SOLDIER_AMMO` each; a stack larger than what is due is split. Then, when a fit shooter has
 * less than half an even share of what they carry, those with most hand on until the shares are even. Even shares move
 * nothing, so a second look changes nothing.
 */
export function shareAmmunition(ctx: TickContext, squad: Squad, pooled?: KitPool): void {
  const { entities } = ctx.world;
  const kinds = new Map<string, Shooter[]>();
  for (const id of squad.members) {
    if (!entities.alive(id) || !shoots(entities, squad, id)) continue;
    const ammo = ammoOf(entities, ctx.registry, entities.get(id, C.Equipment)?.weapon ?? 0);
    if (ammo === undefined) continue;
    const down = entities.get(id, C.Body)?.conscious === false;
    const shooter: Shooter = { id, stacks: [], count: 0, fit: !down && !entities.has(id, C.Patient), free: down || (entities.get(id, C.Soldier)?.targetId ?? 0) === 0 };
    kinds.set(ammo, [...(kinds.get(ammo) ?? []), shooter]);
  }
  if (kinds.size === 0) return;
  const pool = kitPool(ctx, pooled);
  for (const [ammo, shooters] of kinds) {
    const type = ctx.registry.table('items').index(ammo);
    const by = new Map(shooters.map((s) => [s.id, s]));
    const stock: EntityId[] = [];
    let left = 0;
    for (const id of kitOfType(entities, pool, type)) {
      const item = entities.get(id, C.Item);
      if (item === undefined || item.count <= 0) continue;
      const holder = by.get(item.carriedBy);
      if (holder !== undefined) {
        holder.stacks.push(id);
        holder.count += item.count;
      } else if (isAvailableItem(entities, id)) {
        stock.push(id);
        left += item.count;
      }
    }

    // Many small stacks of its own, picked up one by one, become one.
    for (const s of shooters) {
      for (let k = s.stacks.length - 1; k > 0; k -= 1) {
        const part = s.stacks[k] as EntityId;
        if (s.stacks.slice(0, k).some((own) => ctx.world.services.items?.merge(own, part) === true)) s.stacks.splice(k, 1);
      }
    }

    const due = new Map<Shooter, number>();
    for (const group of [shooters.filter((s) => s.fit), shooters]) {
      for (let to = neediest(group); left > 0 && to !== undefined; to = neediest(group)) {
        to.count += 1;
        left -= 1;
        due.set(to, (due.get(to) ?? 0) + 1);
      }
    }
    for (const to of shooters) {
      let n = due.get(to) ?? 0;
      while (n > 0 && stock.length > 0) {
        const stack = stock[0] as EntityId;
        const given = give(ctx, stack, n, to);
        n -= given;
        // A stack used up is a shooter's now, or joined to one of its own.
        if (given === 0 || !entities.alive(stack) || !isAvailableItem(entities, stack)) stock.shift();
      }
    }

    // From hand to hand.
    const near = shooters.filter((s) => s.free);
    const takers = near.filter((s) => s.fit);
    const share = near.reduce((n, s) => n + s.count, 0) / Math.max(1, near.length);
    if (!takers.some((s) => s.count * 2 < share)) continue;
    const moves = new Map<Shooter, Map<Shooter, number>>();
    for (let to = neediest(takers); to !== undefined; to = neediest(takers)) {
      const from = near.reduce((most, s) => (s.count > most.count ? s : most));
      if (from.count - to.count <= 1) break;
      from.count -= 1;
      to.count += 1;
      const of = moves.get(from) ?? new Map<Shooter, number>();
      of.set(to, (of.get(to) ?? 0) + 1);
      moves.set(from, of);
    }
    for (const [from, to] of moves) {
      for (const [taker, n] of to) {
        let owed = n;
        while (owed > 0 && from.stacks.length > 0) {
          const stack = from.stacks[from.stacks.length - 1] as EntityId;
          // A load it only carries for a stockpile is not its own to give.
          if (entities.get(stack, C.Item)?.ownerId !== from.id) { from.stacks.pop(); continue; }
          const given = give(ctx, stack, owed, taker);
          owed -= given;
          if (given === 0 || !entities.alive(stack) || entities.get(stack, C.Item)?.carriedBy !== from.id) from.stacks.pop();
        }
      }
    }
  }
}
