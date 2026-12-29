/** Faults that random play and reading found in the week's fights: 18 § Party AI. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

describe('a raider let out of its cage when its party is long over', () => {
  /** One of a band of one, caught by a cage trap as the band went home; its party is forgotten when this returns. */
  const caught = (quiet: boolean): { w: TestWorld; id: EntityId; cage: EntityId } => {
    const w = new TestWorld({ seed: 'let-out', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const partyId = ent.create('party');
    const at = w.index(40, 40, Z);
    ent.add(partyId, C.Party, { civ: 'hillfolk', purpose: 'bandits', members: [], leaderId: 0, state: 'retreat', goalTile: at, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 1 });
    w.build('cage_trap', at, 'iron');
    spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'hillfolk_bandit', 'warriors', w.index(40, 42, Z), 1, false);
    const [id] = ent.get(partyId, C.Party)?.members as [EntityId];
    // One of a band whose captain was answered keeps the truce as it goes.
    if (quiet) ent.add(id, C.Hostile, { ...ent.get(id, C.Hostile)!, quiet: true });
    w.movement.teleport(id, at);
    w.step(2);
    const cage = ent.get(id, C.Creature)?.cagedIn ?? 0;
    expect(cage).not.toBe(0);
    w.step(2 * TICKS_PER_DAY);
    expect(ent.alive(partyId)).toBe(false);
    return { w, id, cage };
  };
  const letOut = (w: TestWorld, cage: EntityId): void => { expect(w.game.world.applyCommand({ type: 'ReleaseCaged', cageId: cage }).ok).toBe(true); };

  it('goes home, with nobody there to fight', () => {
    const { w, id, cage } = caught(false);
    letOut(w, cage);
    w.step(TICKS_PER_DAY);
    expect(w.game.world.entities.alive(id)).toBe(false);
  }, 60_000);

  it.each([false, true])('fights whom it finds beside the cage (caught under a truce: %s)', (quiet) => {
    const { w, id, cage } = caught(quiet);
    const dwarf = w.spawnDwarf({ at: w.index(42, 40, Z), ageYears: 30 });
    letOut(w, cage);
    w.step(20);
    expect(w.game.world.services.combat?.targetOf(id)).toBe(dwarf);
  }, 60_000);
});
