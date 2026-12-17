/**
 * T-1310: a trade asked for while the caravan walks to the depot is remembered and sent when it
 * arrives (`[t]` again forgets it), and a caravan nothing was traded with says the day before it
 * leaves (20 § The session).
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { Registrations, type TickContext } from '@core/system';
import type { JobsReader } from '@systems/jobs';
import { CARAVAN_STAY_DAYS, type TradeSystem } from '@systems/trade';
import { TestWorld } from '../../scenarios/test-world';

function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
    spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
}

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
  const broker = w.spawnDwarf({ at: w.index(60, 40, 32) });
  w.step(1);
  const command = w.game.world.applyCommand.bind(w.game.world);
  expect(command({ type: 'AssignTitle', dwarfId: broker, title: 'broker' })).toEqual({ ok: true });
  const trade = w.game.world.scheduler.byId('20') as TradeSystem;
  const jobs = w.readers.of<JobsReader>('11');
  const pending = () => jobs.byKey(`trade:${depot}`);
  return { w, depot, broker, trade, command, pending };
}

describe('T-1310 a trade asked for before the caravan reaches the depot', () => {
  it('is remembered while the caravan walks, and its job is made for the Broker when it arrives', () => {
    const { w, depot, broker, trade, command, pending } = setup('t1310-asked');
    w.until(() => trade.reader().activeCaravan()?.state === 'toDepot', 20 * TICKS_PER_DAY);
    expect(command({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
    expect(trade.reader().activeCaravan()?.tradeAsked).toBe(true);
    expect(pending()).toBeUndefined();
    w.until(() => w.events('CaravanAtDepot').length > 0, 10 * TICKS_PER_DAY);
    expect(pending()?.data['assignedWorker']).toBe(broker);
    expect(trade.reader().activeCaravan()?.tradeAsked).toBe(false);
  });

  it('is forgotten by TradeCancel before the caravan arrives, and is saved with the caravan', () => {
    const { w, depot, trade, command, pending } = setup('t1310-forgotten');
    w.until(() => trade.reader().activeCaravan()?.state === 'toDepot', 20 * TICKS_PER_DAY);
    expect(command({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
    const saved = trade.serialize();
    expect(saved.activeCaravan?.tradeAsked).toBe(true);
    expect(command({ type: 'TradeCancel' })).toEqual({ ok: true });
    expect(trade.reader().activeCaravan()?.tradeAsked).toBe(false);
    expect(command({ type: 'TradeCancel' })).toEqual({ ok: false, reason: 'no_session' });
    w.until(() => w.events('CaravanAtDepot').length > 0, 10 * TICKS_PER_DAY);
    expect(pending()).toBeUndefined();
  });
});

describe('T-1310 a caravan about to leave untraded says so the day before', () => {
  it('raises CaravanLeaving once, a day before the stay ends, when nothing was traded', () => {
    const { w, trade } = setup('t1310-leaving');
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const state = trade.serialize();
    const arrived = state.activeCaravan!.stateSince;
    w.until(() => w.events('CaravanLeaving').length > 0, CARAVAN_STAY_DAYS * TICKS_PER_DAY);
    expect(Math.floor((w.tick - arrived) / TICKS_PER_DAY)).toBe(CARAVAN_STAY_DAYS - 1);
    expect(w.events('CaravanLeaving')).toEqual([expect.objectContaining({ civ: trade.reader().activeCaravan()!.civ })]);
    expect(trade.reader().activeCaravan()?.state).toBe('atDepot');
    w.until(() => trade.reader().activeCaravan()?.state === 'leave', 2 * TICKS_PER_DAY);
    expect(w.events('CaravanLeaving')).toHaveLength(1);
  });

  it('says nothing when the fortress traded with it this stay', () => {
    const { w, trade } = setup('t1310-traded');
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const state = trade.serialize();
    state.activeCaravan!.boughtValue = 120;
    trade.deserialize(state, context(w));
    w.until(() => trade.reader().activeCaravan()?.state === 'leave', (CARAVAN_STAY_DAYS + 1) * TICKS_PER_DAY);
    expect(w.events('CaravanLeaving')).toHaveLength(0);
  });
});
