/**
 * T-1372 (play-test 27): a Broker opened the trade screen with nothing in the depot, closed it to mark
 * goods, and the open session kept "the caravan leaves tomorrow" quiet; the caravan left with its 56
 * goods and no word. An open session alone no longer keeps the warning back: only a trade job still
 * waiting, or the fortress's goods at the depot, do (20 § The session).
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { ItemFlag } from '@core/components';
import type { JobsReader } from '@systems/jobs';
import { CARAVAN_STAY_DAYS, type TradeSystem } from '@systems/trade';
import { TestWorld } from '../../scenarios/test-world';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
  const broker = w.spawnDwarf({ at: w.index(50, 14, 32) });
  w.step(1);
  const command = w.game.world.applyCommand.bind(w.game.world);
  expect(command({ type: 'AssignTitle', dwarfId: broker, title: 'broker' })).toEqual({ ok: true });
  const trade = w.game.world.scheduler.byId('20') as TradeSystem;
  const jobs = w.readers.of<JobsReader>('11');
  /** The caravan at the depot and a session open with it, its screen closed (`Esc` only hides it). */
  const openSession = (): number => {
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const arrived = trade.serialize().activeCaravan!.stateSince;
    expect(command({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
    w.until(() => trade.reader().sessionOpen(), TICKS_PER_DAY);
    expect(trade.reader().sessionOpen()).toBe(true);
    expect(jobs.byKey(`trade:${depot}`)).toBeUndefined();
    return arrived;
  };
  return { w, depot, trade, openSession };
}

describe('T-1372 an open trade session with an empty depot does not hide CaravanLeaving', () => {
  it('raises it the day before the caravan leaves, with a session open, nothing at the depot and no trade job', () => {
    const { w, trade, openSession } = setup('t1372-open-empty');
    const arrived = openSession();
    expect(trade.reader().depotItems()).toEqual([]);
    w.until(() => w.events('CaravanLeaving').length > 0, CARAVAN_STAY_DAYS * TICKS_PER_DAY);
    expect(trade.reader().sessionOpen()).toBe(true);
    expect(Math.floor((w.tick - arrived) / TICKS_PER_DAY)).toBe(CARAVAN_STAY_DAYS - 1);
    expect(w.events('CaravanLeaving')).toHaveLength(1);
    expect(trade.reader().activeCaravan()?.state).toBe('atDepot');
  });

  it('says nothing while the depot holds goods brought for trade', () => {
    const { w, depot, trade, openSession } = setup('t1372-open-goods');
    openSession();
    const good = w.spawnItem('cloth', 'flax_cloth', w.index(46, 12, 32), 3);
    const items = w.game.world.services.items!;
    items.putIn(good, depot);
    items.setFlag(good, ItemFlag.AtDepot, true);
    expect(trade.reader().depotItems()).toEqual([good]);
    w.until(() => trade.reader().activeCaravan()?.state === 'leave', (CARAVAN_STAY_DAYS + 1) * TICKS_PER_DAY);
    expect(w.events('CaravanLeaving')).toHaveLength(0);
  });
});
