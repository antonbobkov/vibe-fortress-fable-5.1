/**
 * T-1818: when most things are fine, fine means nothing. A level above 10 adds less to the quality
 * roll (`12` § Quality) and kitchen work teaches less than the slow crafts, so a master is still
 * plainly better than a journeyman and a masterwork stays rare.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { jobXp, levelForXp } from '@systems/dwarves/rules/skills';
import { bestQuality, qualityForIdea, qualityForRoll } from '@systems/workshops/quality';

const DRAWS = 41;
/** Of the 41 draws, those that reach the tier. */
const reach = (level: number, tier: number): number =>
  Array.from({ length: DRAWS }, (_, d) => qualityForRoll(level, d)).filter((q) => q >= tier).length;

describe('T-1818 12 § Quality: a master, a journeyman and a legend', () => {
  it('up to level 10 the roll is level × 5 and the draw', () => {
    const tier = (roll: number): number => [30, 55, 75, 90, 105].filter((bound) => roll >= bound).length;
    for (let level = 0; level <= 10; level += 1) for (let d = 0; d < DRAWS; d += 1) expect(qualityForRoll(level, d)).toBe(tier(level * 5 + d));
  });

  it('each level is at least as good as the one below, and a level 15 makes superior work at least twice as often as a level 8', () => {
    for (let level = 1; level <= 20; level += 1) for (let d = 0; d < DRAWS; d += 1) expect(qualityForRoll(level, d)).toBeGreaterThanOrEqual(qualityForRoll(level - 1, d));
    expect(reach(15, 3)).toBeGreaterThanOrEqual(2 * reach(8, 3));
    expect(reach(20, 4)).toBeGreaterThan(reach(15, 4));
  });

  it('a masterwork comes from level 18, and to a legend about one time in seven', () => {
    expect(bestQuality(17)).toBe(4);
    expect(bestQuality(18)).toBe(5);
    expect(reach(20, 5)).toBe(6);
  });

  it('an idea counts every level whole (10 § Inspiration): a level 16 with the bonus of 20 makes nothing under exceptional', () => {
    expect([0, 4, 5, 40].map((d) => qualityForIdea(16, 20 + d))).toEqual([4, 4, 5, 5]);
    expect(qualityForIdea(8, 60)).toBe(4);
    expect(qualityForIdea(9, 60)).toBe(5);
  });
});

describe('T-1818 workshops-and-recipes.md: what the kitchen teaches', () => {
  const rows = contentRegistry().table<{ id: string; skill: string; xp: number; baseTicks: number }>('recipes');
  const cooking = rows.ids().map((id) => rows.byId(id)).filter((r) => r?.skill === 'cooking');

  it('every kitchen job teaches something, and less for its time than masonry does', () => {
    const block = rows.byId('cut_blocks') ?? rows.ids().map((id) => rows.byId(id)).find((r) => r?.skill === 'masonry');
    expect(cooking.length).toBeGreaterThan(10);
    for (const r of cooking) {
      expect(jobXp(r?.xp ?? 0, 25), r?.id).toBeGreaterThanOrEqual(1);
      expect((r?.xp ?? 0) / (r?.baseTicks ?? 1), r?.id).toBeLessThan((block?.xp ?? 0) / (block?.baseTicks ?? 1));
    }
  });

  it('a cook who does 500 lavish jobs a year alone for five years is a good cook and no legend', () => {
    const level = levelForXp(500 * 5 * jobXp(rows.byId('cook_lavish_meal')?.xp ?? 0, 50));
    expect(level).toBeGreaterThanOrEqual(10);
    expect(level).toBeLessThan(18);
  });
});
