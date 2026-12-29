/** What is left of a wound once it has healed (17 § Wound creation, § Bleeding, pain, consciousness; found by the audit of raids after, 2026-12-28). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { HealthReader } from '@systems/health/reader';
import { TestWorld } from '../../scenarios/test-world';

describe('a lost limb', () => {
  it('leaves a cut that closes, and no pain for life', () => {
    const w = new TestWorld({ seed: 'stump', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.forceWeather('clear');
    const id = w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, part: 'left_arm', damageType: 'edge', amount: 60, attackerId: 0 });
    w.step(5);
    const body = w.game.world.entities.get(id, C.Body)!;
    const arm = body.parts[2]!;
    expect(arm).toMatchObject({ destroyed: true, hp: 0 });
    expect(arm.wounds).toHaveLength(1);
    // Bandaged, and all but healed.
    Object.assign(arm.wounds[0]!, { bleed: 0, bandaged: true, healRemaining: 50 });
    w.step(200);
    expect(w.game.world.entities.get(id, C.Body)!.parts[2]).toMatchObject({ destroyed: true, hp: 0, wounds: [] });
    expect(w.game.world.entities.get(id, C.Body)!.pain).toBe(0);
    expect(w.readers.of<HealthReader>('17').canWield(id, 2)).toBe(false);
  });
});

describe('the last wound', () => {
  it('takes its pain with it when it closes', () => {
    const w = new TestWorld({ seed: 'last-wound', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.forceWeather('clear');
    const id = w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, part: 'torso', damageType: 'blunt', amount: 5, attackerId: 0 });
    w.step(15);
    const body = (): { pain: number; parts: { wounds: { healRemaining: number }[] }[] } => w.game.world.entities.get(id, C.Body)!;
    expect(body().pain).toBeGreaterThan(0);
    for (const wound of body().parts[1]!.wounds) wound.healRemaining = 20;
    w.step(100);
    expect(body().parts[1]!.wounds).toEqual([]);
    expect(body().pain).toBe(0);
  });
});
