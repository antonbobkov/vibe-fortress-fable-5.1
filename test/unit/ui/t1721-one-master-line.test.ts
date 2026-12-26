/** 10 § Skills (T-1721): a dwarf's first legendary skill has one line in the log, the later ones none, and a master of arms is named by what they do. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { SKILL_MAX_LEVEL } from '@core/constants';
import { cumulativeXp } from '@systems/dwarves/rules/skills';
import { grantXp } from '@systems/dwarves/skills';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

describe('T-1721 one line for each master', () => {
  it('tells the first skill at 20 and not the ones after it', () => {
    const w = new TestWorld({ seed: 't1721', world: 'flat-test', embark: 'none' });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const master = (name: string, ...skills: string[]): string[] => {
      const id = w.spawnDwarf({ at: w.index(10, 10, Z), name });
      const said: string[] = [];
      for (const skill of skills) grantXp(w.game.world.entities, w.game.registry, id, skill, cumulativeXp(SKILL_MAX_LEVEL), (e) => { const line = log.announce(e, w.readers, w.tick); if (line !== null) said.push(line.line.text); });
      return said;
    };
    expect(master('Oddny', 'axe', 'shield', 'dodge', 'armor_use')).toEqual(['Oddny is as good an axedwarf as a hall can have.']);
    expect(master('Bjarni', 'shield', 'axe')).toEqual(['Nobody holds a shield better than Bjarni.']);
    expect(master('Dis', 'mining', 'masonry')).toEqual(['Dis is a legendary miner: "I have mastered my craft."']);
  });
});
