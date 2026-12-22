/**
 * T-1414: `skill_milestone` comes at levels 5, 10, 15 and 20 (10 § Skills and experience; 15 §
 * Thoughts): `thoughts.ts` reads `THOUGHT_LEVELS`, so reaching Legendary is a milestone too.
 */

import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { HeadlessGame } from '@app/headless';
import { THOUGHT_LEVELS } from '@systems/dwarves';
import type { MoraleReader } from '@systems/morale/reader';
import { eventPredicate } from '@systems/morale/thoughts';

describe('T-1414: the skill milestone thought', () => {
  it('SkillLevelUp gives skill_milestone at exactly 5, 10, 15 and 20', () => {
    const game = new HeadlessGame({ seed: 't1414', world: 'flat-test', embark: 'none' });
    const def = game.world.readers.of<MoraleReader>('15').def('skill_milestone');
    expect(def).toBeDefined();
    const registry = contentRegistry();
    const fires = (level: number): boolean => eventPredicate(def!, { type: 'SkillLevelUp', id: 1, skill: 'mining', level }, registry);
    expect(THOUGHT_LEVELS).toEqual([5, 10, 15, 20]);
    expect([4, 5, 9, 10, 15, 19, 20].filter(fires)).toEqual([5, 10, 15, 20]);
  });
});
