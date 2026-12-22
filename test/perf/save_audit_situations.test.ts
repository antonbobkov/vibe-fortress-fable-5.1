/**
 * Save audit (2026-12-22, reports/audits/2026-12-22-save-load.md): the reproductions of the audit's
 * findings still open. A finding's test asserts the contract (the load continues as the unbroken game
 * does) and fails until the finding is fixed; it runs only with SAVE_AUDIT_REPRO=1. The built
 * situations and the reproductions of T-1448 and T-1449 are unit tests since T-1455
 * (`test/unit/t1455-save-situations-play-on.test.ts`, `combat/t1448-…`, `fluids/t1449-…`).
 *
 *   SAVE_AUDIT_REPRO=1 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_situations.test.ts
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TestWorld } from '../scenarios/test-world';

const REPRO = process.env['SAVE_AUDIT_REPRO'] === '1';
const Z = 25;

describe('save audit: reproductions (fail until fixed)', () => {
  it.skipIf(!REPRO)('threats: an autumn night on an old battlefield raises its dead once, also across a load', () => {
    // Autumn, day 1, 17:00: dusk comes within the next hours.
    const start = 2 * DAYS_PER_SEASON * TICKS_PER_DAY + 17 * TICKS_PER_HOUR;
    const w = new TestWorld({ seed: 'save-audit-restless', world: 'flat-test', embark: 'none', startTick: start,
      spec: { ...FLAT_TEST_SPEC, traits: ['old_battlefield'] } });
    w.spawnDwarf({ at: w.index(30, 30, Z) });
    const dead = (g: HeadlessGame): number => {
      const species = g.registry.table('creatures').index('restless_dead');
      return g.world.entities.with(C.Creature).filter((id) => g.world.entities.get(id, C.Creature)?.species === species).length;
    };
    w.until((v) => dead(v.game) > 0, 8 * TICKS_PER_HOUR);
    w.step(TICKS_PER_HOUR);
    const b = roundTrip(w.game).game;
    w.step(2 * TICKS_PER_HOUR);
    b.step(2 * TICKS_PER_HOUR);
    console.log(`[save-audit] restless dead: unbroken ${dead(w.game)}, loaded ${dead(b)}`);
    expect(dead(b)).toBe(dead(w.game));
    expect(b.hash()).toBe(w.hash());
  });
});
