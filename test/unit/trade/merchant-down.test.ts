/** 20 § The session: nobody trades with a merchant who lies unconscious; another of the caravan's trades, or the request waits until one wakes. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import type { TradeSystem } from '@systems/trade';
import { CARAVAN_STAY_DAYS } from '@systems/trade/constants';
import { AnnouncementLog } from '@ui/announcements';
import { tradeWait } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

function atDepot(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
  const broker = w.spawnDwarf({ at: w.index(60, 30, 32), name: 'Thurid Ironhand' });
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: broker, title: 'broker' })).toEqual({ ok: true });
  const trade = w.game.world.scheduler.byId('20') as TradeSystem;
  const step = (n: number, done: () => boolean = () => false): void => {
    for (let k = 0; k < n && !done(); k += 1) { for (const need of NEEDS) w.setNeed(broker, need, 0); w.step(1); }
  };
  step(30 * TICKS_PER_DAY, () => w.events('CaravanAtDepot').length > 0);
  const caravan = trade.serialize().activeCaravan!;
  expect(caravan.state).toBe('atDepot');
  const stun = (ids: readonly EntityId[], ticks: number): void => {
    for (const id of ids) w.game.world.emit({ type: 'CreatureStunned', id, until: w.tick + ticks });
    step(2);
    for (const id of ids) expect(w.game.world.entities.get(id, C.Body)?.conscious).toBe(false);
  };
  const open = (): void => expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
  const says = (): string | null => tradeWait({ readers: w.readers, registry: w.game.registry, strings }, depot);
  const job = () => w.readers.of<JobsReader>('11').byKey(`trade:${depot}`);
  const down = `No trade yet, the ${strings.get(`ui.civ.name.${caravan.civ}`)} merchants lie unconscious: Thurid Ironhand, the Broker, goes when one wakes. [t] again forgets it.`;
  return { w, trade: trade.reader(), merchants: caravan.merchants, civ: caravan.civ, step, stun, open, says, job, down };
}

describe('a trade with the merchants down', () => {
  it('another merchant trades in the place of one who lies unconscious, also when he falls with the session open', () => {
    const s = atDepot('merchant-one-down');
    s.open();
    s.step(TICKS_PER_DAY, () => s.trade.sessionOpen());
    const first = s.trade.session()!.merchantId;
    s.stun([first], TICKS_PER_DAY);
    const second = s.trade.session()!.merchantId;
    expect(second).not.toBe(first);
    expect(s.w.game.world.applyCommand({ type: 'TradeCancel' })).toEqual({ ok: true });
    s.open();
    s.step(TICKS_PER_DAY / 2, () => s.trade.sessionOpen());
    expect(s.trade.session()?.merchantId).toBe(second);
  }, 60_000);

  it('with every one of them unconscious it does not open, the panel says why, and the trader goes when one wakes', () => {
    const s = atDepot('merchant-all-down');
    s.stun(s.merchants, 400);
    s.open();
    expect(s.says()).toBe(s.down);
    s.step(300);
    expect(s.trade.sessionOpen()).toBe(false);
    expect(s.job()).toBeUndefined();
    expect(roundTrip(s.w.game).game.hash()).toBe(s.w.game.hash());
    s.step(TICKS_PER_DAY, () => s.trade.sessionOpen());
    expect(s.trade.sessionOpen()).toBe(true);
    expect(s.trade.activeCaravan()?.tradeAsked).toBe(false);
  }, 60_000);

  it('a trader on the way is called back when they fall, an open session closes, and [t] again forgets the request', () => {
    const s = atDepot('merchant-falls');
    s.open();
    s.step(20);
    expect(s.job()).toBeDefined();
    s.stun(s.merchants, 200);
    expect(s.job()).toBeUndefined();
    expect(s.says()).toBe(s.down);
    s.step(TICKS_PER_DAY, () => s.trade.sessionOpen());
    expect(s.trade.sessionOpen()).toBe(true);
    s.stun(s.merchants, 200);
    expect(s.trade.sessionOpen()).toBe(false);
    expect(s.says()).toBe(s.down);
    expect(s.w.game.world.applyCommand({ type: 'TradeCancel' })).toEqual({ ok: true });
    s.step(600);
    expect(s.trade.sessionOpen()).toBe(false);
    expect(s.job()).toBeUndefined();
  }, 60_000);

  it('T-NEW they sleep out the stay: the alert of the day before does not offer [t], and the leaving says the trade was missed', () => {
    const s = atDepot('merchant-sleeps-on');
    const log = new AnnouncementLog(strings, s.w.game.registry);
    log.register(s.w.game.world.registrations.announcements);
    const line = (type: 'CaravanLeaving' | 'TradeMissed'): (string | undefined)[] => s.w.events(type).map((e) => log.announce(e, s.w.readers, s.w.tick)?.line.text);
    const civ = strings.get(`ui.civ.name.${s.civ}`);
    s.stun(s.merchants, CARAVAN_STAY_DAYS * TICKS_PER_DAY);
    s.open();
    s.step(CARAVAN_STAY_DAYS * TICKS_PER_DAY, () => s.trade.activeCaravan()?.state !== 'atDepot');
    expect(line('CaravanLeaving')).toEqual([`The ${civ} caravan leaves tomorrow, and its merchants lie unconscious: no trade unless one wakes before then.`]);
    expect(line('TradeMissed')).toEqual([`The ${civ} caravan is leaving without trading. Its merchants lay unconscious, and none woke in time.`]);
    // The request is over with the stay: nothing goes on saying that the trader waits.
    expect(s.says()).toBeNull();
  }, 60_000);
});
