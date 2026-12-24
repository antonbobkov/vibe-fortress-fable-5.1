/**
 * T-1565: the raiders are goblins wherever a player reads; `gloam` stays in ids alone
 * (`03-content/creatures.md` § Column key).
 */
import { describe, expect, it } from 'vitest';
import { rawTables } from '@content/loader';
import { UI_STRINGS, Strings } from '../../src/ui/strings';
import { artifactFrom } from '../../src/ui/panels/look-artifact';

const { oldNameIssues } = await import(new URL('../../scripts/lib/old-name.mjs', import.meta.url).href) as {
  oldNameIssues(data: Record<string, unknown>): string[];
};

describe('T-1565 the raiders are goblins', () => {
  it('no name, text or UI string says Gloam', () => {
    expect(oldNameIssues({ ...rawTables(), UI_STRINGS })).toEqual([]);
  });

  it('the check names a text with the old name and passes ids', () => {
    expect(oldNameIssues({
      creatures: [{ id: 'gloam_warrior', name: 'gloam warrior', factionDefault: 'hostile:gloam' }],
      strings: { 'ui.civ.name.gloam': 'Goblins', 'announce.x': 'The Gloam come.' },
    })).toEqual([
      'creatures[gloam_warrior].name: "gloam warrior" names the Gloam; a player reads "goblin"',
      'strings.announce.x: "The Gloam come." names the Gloam; a player reads "goblin"',
    ]);
  });

  it("an old save's captain's artifact is from a goblin captain", () => {
    expect(artifactFrom(new Strings(), { road: 'captain', from: 'a gloam captain' })).toBe('a goblin captain');
    expect(artifactFrom(new Strings(), { road: 'inspired', from: 'Brynja Coldhammer' })).toBe('Brynja Coldhammer');
  });
});
