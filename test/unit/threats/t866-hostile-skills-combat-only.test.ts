/**
 * T-866: 18 § Party composition gives a hostile party member `Skills` with every combat skill at
 * `2 + HOSTILE_SKILL_PER_TIER × gear tier` (captains + 2): the skills with a military title or no
 * labor (weapon skills, `unarmed`, `dodge`, `shield`, `armor_use`, `runecraft`). Crafts stay at 0.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { HOSTILE_SKILL_PER_TIER } from '@systems/threats/constants';
import { isCombatSkill } from '@systems/threats/gear';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const COMBAT = ['axe', 'bow', 'crossbow', 'dagger', 'dodge', 'hammer', 'mace', 'pick', 'runecraft', 'shield', 'sling', 'spear', 'sword', 'unarmed', 'armor_use'];

/** A member of a Gloam raid at the given gear tier, made as 18 makes it. */
function spawn(seed: string, species: string, role: string, tier: number, captain: boolean): { w: TestWorld; id: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const ent = w.game.world.entities;
  const partyId = ent.create('party');
  ent.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'engage', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 1,
  });
  const id = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, species, role, w.index(20, 20, FLAT_TEST_SURFACE_Z), tier, captain);
  return { w, id };
}

describe('T-866 a hostile member has only the combat skills', () => {
  it('the combat skills are the weapon skills, unarmed, dodge, shield, armor_use and runecraft', () => {
    const { w } = spawn('t866-kinds', 'gloam_warrior', 'warriors', 2, false);
    const table = w.game.registry.table<{ id: string; labor: string | null; military: string | null }>('skills');
    const combat = table.ids().filter((sid) => isCombatSkill(table.byId(sid)));
    expect([...combat].sort()).toEqual([...COMBAT].sort());
  });

  it.each([
    ['a warrior', 'gloam_warrior', 'warriors', false],
    ['a captain', 'gloam_warrior', 'warriors', true],
    ['a hexer', 'gloam_hexer', 'hexer', false],
    ['a rockgnaw', 'rockgnaw', 'rockgnaw', false],
  ])('%s has every combat skill at 18\'s level and no craft', (_name, species, role, captain) => {
    const { w, id } = spawn(`t866-${role}-${String(captain)}`, species, role, 2, captain);
    const table = w.game.registry.table<{ id: string }>('skills');
    const skills = w.game.world.entities.get(id, C.Skills)!;
    const want = 2 + HOSTILE_SKILL_PER_TIER * 2 + (captain ? 2 : 0);
    for (const sid of table.ids()) {
      expect([sid, skills.level[table.index(sid)]]).toEqual([sid, COMBAT.includes(sid) ? want : 0]);
    }
  });
});
