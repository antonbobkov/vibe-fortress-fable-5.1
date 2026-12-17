/**
 * T-1313: standing with a people grows with trade. A trade over 100 ☼ gives +2, a gift's
 * value / 100 rounds up, favours fade 1 a year and grudges 3 (20 § Reputation effects).
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { Registrations, type TickContext } from '@core/system';
import { giftReputation, REP_DRIFT_FAVOUR_PER_YEAR, REP_DRIFT_GRUDGE_PER_YEAR, tradeReputation, type TradeSystem } from '@systems/trade';
import { TestWorld } from '../../scenarios/test-world';

function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
    spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
}

describe('T-1313 a trade and a gift move standing by whole points', () => {
  it('gives +1 for a small trade, +2 over 100 ☼, and value / 500 up to +5 above that', () => {
    expect(tradeReputation(60)).toBe(1);
    expect(tradeReputation(100)).toBe(1);
    expect(tradeReputation(101)).toBe(2);
    expect(tradeReputation(300)).toBe(2);
    expect(tradeReputation(1600)).toBe(3);
    expect(tradeReputation(9000)).toBe(5);
  });

  it('rounds a gift up: 53 ☼ of statues gives +1, still capped at +10 a caravan', () => {
    expect(giftReputation(53, 0)).toBe(1);
    expect(giftReputation(101, 0)).toBe(2);
    expect(giftReputation(950, 4)).toBe(6);
  });
});

describe('T-1313 favours fade slowly, grudges faster', () => {
  it('drifts a favour by 1 a year and a grudge by 3, and four yearly trades of 300 ☼ leave the standing above 0', () => {
    const w = new TestWorld({ seed: 't1313-drift', world: 'flat-test', embark: 'none' });
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    const fortress = w.game.world.fortress;
    const year = (): void => trade.handle({ type: 'YearPassed' } as never, context(w));
    fortress.reputation['hillfolk'] = 2;
    fortress.reputation['wildwood'] = -20;
    year();
    expect(fortress.reputation['hillfolk']).toBe(2 - REP_DRIFT_FAVOUR_PER_YEAR);
    expect(fortress.reputation['wildwood']).toBe(-20 + REP_DRIFT_GRUDGE_PER_YEAR);
    // Four years of one 300 ☼ trade with the Hillfolk each, then the year's drift.
    fortress.reputation['hillfolk'] = 0;
    for (let y = 0; y < 4; y += 1) {
      fortress.reputation['hillfolk'] = (fortress.reputation['hillfolk'] ?? 0) + tradeReputation(300);
      w.step(TICKS_PER_DAY);
      year();
    }
    expect(fortress.reputation['hillfolk']).toBe(4);
    expect(trade.reader().reputation('hillfolk')).toBeGreaterThan(0);
  });
});
