import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { BodySlot, EntityId } from '@core/types';
import { createWound, type HealthReader } from '@systems/health';
import { BADLY_HEALED_TORSO_BLOOD_PERCENT } from '@systems/health/constants';
import { TestWorld } from '../../scenarios/test-world';

const SLOT: Record<string, number> = { head: 0, torso: 1 };

/** A dwarf with one wound about to heal on `part`, registered with 17 by a 1-point bruise there. */
function nearlyHealed(seed: string, part: BodySlot, type: 'fracture' | 'cut', severity: 'light' | 'serious'): { w: TestWorld; id: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const id = w.spawnDwarf({ at: w.index(10, 10, FLAT_TEST_SURFACE_Z) });
  const b = w.game.world.entities.get(id, C.Body)!;
  const wound = createWound(type, severity, 10, w.tick);
  wound.healRemaining = 10;
  wound.bleed = 0;
  wound.bandaged = true;
  wound.cleaned = true;
  b.parts[SLOT[part]!]!.wounds.push(wound);
  b.parts[SLOT[part]!]!.hp -= 10;
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, part, damageType: 'blunt', amount: 1, attackerId: 0 });
  return { w, id };
}

describe('T-1418 the permanent marks of 17 § Permanent injuries', () => {
  it('a torso fracture healed unsplinted lowers max blood by BADLY_HEALED_TORSO_BLOOD_PERCENT', () => {
    const { w, id } = nearlyHealed('t1418-torso', 'torso', 'fracture', 'light');
    const before = w.game.world.entities.get(id, C.Body)!.maxBlood;
    w.step(60);
    const health = w.readers.of<HealthReader>('17');
    expect(health.permanent(id)).toContain('badly_healed_torso');
    const b = w.game.world.entities.get(id, C.Body)!;
    expect(b.maxBlood).toBe(before - Math.floor((before * BADLY_HEALED_TORSO_BLOOD_PERCENT) / 100));
    expect(b.blood).toBeLessThanOrEqual(b.maxBlood);
  });

  it('a serious head wound that heals leaves scarred_head; a light one does not', () => {
    const serious = nearlyHealed('t1418-scar', 'head', 'cut', 'serious');
    serious.w.step(60);
    expect(serious.w.readers.of<HealthReader>('17').permanent(serious.id)).toContain('scarred_head');
    const light = nearlyHealed('t1418-no-scar', 'head', 'cut', 'light');
    light.w.step(60);
    expect(light.w.readers.of<HealthReader>('17').permanent(light.id)).not.toContain('scarred_head');
  });
});
