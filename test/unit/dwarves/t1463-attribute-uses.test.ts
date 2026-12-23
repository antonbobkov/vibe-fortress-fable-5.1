import { describe, expect, it } from 'vitest';
import { heavyCarry } from '@systems/dwarves';
import { HEAVY_ITEM_DENSITY } from '@systems/dwarves/constants';
import { griefFactor, type ThoughtDef } from '@systems/morale';

const def = (id: string, group: string): ThoughtDef =>
  ({ id, text: '', value: -15, hours: 336, decay: 'halflife', cap: 2, group, trigger: {}, announce: false });

describe('T-1463 Strength carries, Willpower resists grief', () => {
  it('a corpse that halves a Strength-50 hauler\'s speed leaves a Strength-100 hauler at full pace', () => {
    const size = 60;
    const weight = HEAVY_ITEM_DENSITY * size + 1;
    expect(heavyCarry(weight, size, 50)).toBe(true);
    expect(heavyCarry(weight, size, 100)).toBe(false);
    expect(heavyCarry(HEAVY_ITEM_DENSITY * size, size, 50)).toBe(false);
    expect(heavyCarry(weight * 1.6, size, 100)).toBe(true);
  });

  it('two dwarves differing only in Willpower grieve a friend by (250 − Willpower) / 200; relief is not scaled', () => {
    const grief = def('friend_died', 'loss');
    expect(griefFactor(grief, -15, 50)).toBe(1);
    expect(griefFactor(grief, -15, 100)).toBe(0.75);
    expect(griefFactor(grief, -15, 0)).toBe(1.25);
    expect(griefFactor(def('buried_friend', 'loss'), 8, 100)).toBe(1);
    expect(griefFactor(def('argued', 'social'), -5, 100)).toBe(1);
  });
});
