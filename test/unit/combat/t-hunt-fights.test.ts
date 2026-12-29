/** Faults that random play and reading found in the week's fights: 16 § Squads. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

describe('a kill order on one that a cage takes', () => {
  it('is done, wherever it stands in the queue, and an off squad goes back to work', () => {
    const w = new TestWorld({ seed: 'caged-prey', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const partyId = ent.create('party');
    ent.add(partyId, C.Party, { civ: 'hillfolk', purpose: 'bandits', members: [], leaderId: 0, state: 'loiter', goalTile: w.index(90, 20, Z), goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 2 });
    for (let k = 0; k < 2; k += 1) spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'hillfolk_bandit', 'warriors', w.index(90, 20 + k, Z), 1, false);
    const [first, second] = ent.get(partyId, C.Party)?.members as [EntityId, EntityId];
    const soldier = w.spawnDwarf({ at: w.index(20, 20, Z) });
    equip(w, soldier, w.movement.tileOf(soldier), { weapon: ['spear', 'iron'] });
    const squadId = makeSquad(w, 'The Cold Bolts', [soldier], false, w.movement.tileOf(soldier));
    expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'off' }).ok).toBe(true);
    for (const targetId of [first, second]) expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId } }).ok).toBe(true);

    const cageIt = (id: EntityId): void => {
      const tile = w.movement.tileOf(id);
      const creature = ent.get(id, C.Creature);
      const cage = w.game.world.services.spawn.item(w.game.registry.table('items').index('cage'), 0, tile, 1, 1);
      w.game.world.services.spatial?.remove(id, tile);
      ent.remove(id, C.Position);
      if (creature !== undefined) ent.add(id, C.Creature, { ...creature, cagedIn: cage });
      w.game.world.services.items?.setOccupant?.(cage, id);
      w.step(2);
    };
    cageIt(second);
    expect(ent.get(squadId, C.Squad)?.orders).toEqual([{ kind: 'kill', targetId: first }]);
    expect(ent.get(soldier, C.Soldier)?.onDuty).toBe(true);
    cageIt(first);
    expect(ent.get(squadId, C.Squad)?.orders).toEqual([]);
    expect(ent.get(soldier, C.Soldier)?.onDuty).toBe(false);
  }, 60_000);
});

describe('a patrol in a save', () => {
  it('walks on to the point it was going to, and not back to the first', () => {
    const w = new TestWorld({ seed: 'patrol-saved', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const soldier = w.spawnDwarf({ at: w.index(20, 20, Z) });
    equip(w, soldier, w.movement.tileOf(soldier), { weapon: ['spear', 'iron'] });
    const squadId = makeSquad(w, 'The Cold Bolts', [soldier], false, w.movement.tileOf(soldier));
    const tiles = [w.index(22, 20, Z), w.index(60, 20, Z)];
    expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'patrol', tiles } }).ok).toBe(true);
    const x = (game = w.game): number => game.world.entities.get(soldier, C.Position)?.x ?? 0;
    for (let k = 0; k < 400 && x() < 30; k += 1) w.step(1);
    expect(x()).toBe(30);
    const loaded = roundTrip(w.game).game;
    w.step(40);
    loaded.step(40);
    expect(x()).toBeGreaterThan(30);
    expect(x(loaded)).toBe(x());
    expect(loaded.hash()).toBe(w.game.hash());
  }, 60_000);
});
