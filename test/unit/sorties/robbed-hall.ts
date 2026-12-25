/** A hall that is robbed (T-1656): `raidHall` with the camps of wave 2 switched on, and parties that leave the map with what they are given. */

import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Item } from '@core/components';
import type { EntityId } from '@core/types';
import type { TickContext } from '@core/system';
import type { GameEvent } from '@core/events';
import { spawnHostileMember } from '@systems/threats/parties';
import { raidHall, type RaidHall } from './raid-hall';

export interface RobbedHall extends RaidHall {
  /** A thing of the hall's on the floor, with what is said of it besides. */
  thing(type: string, material: string, more?: Partial<Item>, count?: number): EntityId;
  /** A party of `purpose` stands at the map's edge with `takes` in its hands, has killed `kills`, and goes home. */
  rob(purpose: 'thief' | 'raid' | 'siege' | 'bandits', takes: readonly EntityId[], kills?: readonly EntityId[], more?: { readonly leads?: readonly EntityId[]; readonly caught?: true }): void;
  ctx(): TickContext;
}

export function robbedHall(options: Parameters<typeof raidHall>[0] & { readonly wave?: number } = {}): RobbedHall {
  const h = raidHall({ near: ['goblin_camp', 'bandit_camp'], ...options });
  const { w } = h;
  h.system().wave = options.wave ?? 2;
  const world = () => w.game.world;
  const { reload } = h;
  return {
    ...h,
    reload: () => { reload(); h.system().wave = options.wave ?? 2; },
    ctx: () => ({
      world: world(), tick: w.game.tick, registry: w.game.registry, readers: w.readers, spawn: world().services.spawn, emit: (e: GameEvent) => world().events.emit(e as never),
    }) as unknown as TickContext,
    thing: (type, material, more = {}, count = 1) => {
      const id = w.spawnItem(type, material, w.index(30, 30, Z), count, more.quality ?? 1);
      world().entities.add(id, C.Item, { ...world().entities.get(id, C.Item)!, ...more });
      if (more.ownerId !== undefined) world().services.items!.setOwner(id, more.ownerId);
      return id;
    },
    rob: (purpose, takes, kills = [], more = {}) => {
      const e = world().entities;
      const partyId = e.create('party');
      const thief = purpose === 'thief';
      e.add(partyId, C.Party, { civ: purpose === 'bandits' ? 'hillfolk' : 'gloam', purpose, members: [], leaderId: 0, state: 'retreat', outcome: 'repelled',
        goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [], edge: 'n', size: 1 });
      const species = thief ? 'gloam_snatcher' : purpose === 'bandits' ? 'hillfolk_bandit' : 'gloam_captain';
      // Inland, until all it did here is done.
      const member = spawnHostileMember(world(), w.game.registry, world().rngFor('18'), partyId, species, thief ? 'thief' : 'warriors', w.index(60, 6, Z), 1, false);
      for (const id of kills) world().emit({ type: 'DamageDealt', defenderId: id, attackerId: member, part: 'head', damageType: 'slash', amount: 10_000 });
      if (kills.length > 0) w.step(2);
      if (more.caught === true) { world().emit({ type: 'DamageDealt', defenderId: member, attackerId: 0, part: 'head', damageType: 'slash', amount: 10_000 }); w.step(60); return; }
      for (const id of takes) world().services.items!.attachToCarrier(id, member);
      const party = e.get(partyId, C.Party)!;
      party.loot = [...takes, ...(more.leads ?? [])];
      if (more.leads !== undefined) party.animalCarriers = Object.fromEntries(more.leads.map((id) => [id, member]));
      world().services.movement!.teleport(member, w.index(60, 0, Z));
      w.until(() => !e.alive(member), 400);
      w.step(1);
      if (e.alive(member)) throw new Error('the robber is still here');
    },
  };
}
