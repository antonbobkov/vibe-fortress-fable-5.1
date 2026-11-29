/**
 * T-839: marksdwarves shoot the ram (16 § Targeting; 18 § Siege breakers). A soldier with a
 * loaded launcher and no kill order takes a breaker in its shot (a ram's crew, or anyone breaking
 * a door) before the nearest foe, leaving a held target that is no breaker and not at arm's length;
 * the ram's crew carry it unarmoured, with no shield.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z;

/** A marksdwarf at (24, 30) with a crossbow and bolts, on a squad stationed there; a siege's warrior three tiles north and a trollkin of `role` eight tiles off. */
function field(seed: string, role: string): { w: TestWorld; mark: EntityId; warrior: EntityId; troll: EntityId } {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  const entities = w.game.world.entities;
  const at = w.index(24, 30, Z);
  const mark = w.spawnDwarf({ at, skills: { crossbow: 8 } });
  makeSquad(w, 'Bolts', [mark], true, at);
  w.step(1);
  equip(w, mark, at, { weapon: ['crossbow', 'oak'] });
  const quiver = w.spawnItem('bolt', 'iron', at, 40, 1);
  w.items.attachToCarrier(quiver, mark);
  w.items.setOwner(quiver, mark);
  entities.add(mark, C.Equipment, { ...entities.get(mark, C.Equipment)!, quiver });
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 2, morale: 100, breakers: ['ram'],
  });
  const rng = w.game.world.rngFor('18');
  const warrior = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_warrior', 'warriors', w.index(24, 27, Z), 2, false);
  const troll = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'trollkin', role, w.index(30, 22, Z), 2, false);
  return { w, mark, warrior, troll };
}

const targetOf = (w: TestWorld, id: EntityId): EntityId => w.game.world.entities.get(id, C.Soldier)?.targetId ?? 0;

describe('T-839 marksdwarves shoot the ram', () => {
  it('a marksdwarf shoots the ram\'s crew before a nearer warrior', () => {
    const { w, mark, troll } = field('t839-crew', 'ram');
    w.step(3);
    expect(targetOf(w, mark)).toBe(troll);
    w.step(60);
    expect(w.events('ProjectileFired').some((e) => e['shooterId'] === mark && e['targetId'] === troll)).toBe(true);
  });

  it('a plain trollkin is no breaker: the nearest foe is shot', () => {
    const { w, mark, warrior } = field('t839-plain', 'warriors');
    w.step(3);
    expect(targetOf(w, mark)).toBe(warrior);
  });

  it('the ram\'s crew carry it unarmoured, with no shield', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't839-kit', embark: 'none', surfaceWildlife: 'none' });
    const entities = w.game.world.entities;
    const partyId = entities.create('party');
    const rng = w.game.world.rngFor('18');
    const crew = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'trollkin', 'ram', w.index(10, 10, Z), 4, false);
    const plain = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'trollkin', 'warriors', w.index(12, 10, Z), 4, false);
    const eq = entities.get(crew, C.Equipment)!;
    expect(eq.shield).toBe(0);
    expect(Object.values(eq.armor).every((a) => a === 0)).toBe(true);
    expect(eq.weapon).not.toBe(0);
    expect(Object.values(entities.get(plain, C.Equipment)!.armor).some((a) => a !== 0)).toBe(true);
  });
});
