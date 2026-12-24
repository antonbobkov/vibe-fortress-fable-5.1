/**
 * T-1549, `20-trade-and-caravans.md` § Reputation effects: a visit's trades raise a people's regard by
 * their share of what the caravan brought, together and with a cap; and the player reads what an offer
 * adds and what the next band opens.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command, CommandResult } from '@core/commands';
import { ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { Registrations, type TickContext } from '@core/system';
import type { Civ, EntityId } from '@core/types';
import { nextBand, REP_DRIFT_FAVOUR_PER_YEAR, reputationBands, TRADE_REPUTATION_CAP, tradeReputation } from '@systems/trade';
import { BANDIT_REPUTATION_LIMIT } from '@systems/threats/constants';
import type { TradeReader } from '@systems/trade/reader';
import type { ActiveCaravan, TradeSession } from '@systems/trade/state';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { regardNext } from '@ui/regard';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from '../ui/ui-fixture';

interface Inner { reader(): TradeReader; applyCommand(cmd: Command, ctx: TickContext): CommandResult; arrive(ctx: TickContext, civ: Civ): void; unload(ctx: TickContext, a: unknown): void; active: ActiveCaravan | null; sessionState: TradeSession | null }
const trade = (w: TestWorld): Inner => w.game.world.scheduler.byId('20') as unknown as Inner;
function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
    spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
}

/** The Hillfolk's caravan unloaded at a depot, a trade open, and bars of ours beside it. */
function visit(): { w: TestWorld; ours: EntityId; offer: (take: EntityId[]) => number } {
  const w = new TestWorld({ seed: 't1549', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (DAYS_PER_YEAR + 1) * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
  trade(w).arrive(context(w), 'hillfolk');
  trade(w).unload(context(w), trade(w).active);
  w.step(1);
  const bars = (): EntityId => {
    const id = w.spawnItem('bar', 'deepsilver', { containerId: depot }, 5);
    w.items.setFlag(id, ItemFlag.AtDepot, true);
    return id;
  };
  const ours = bars();
  trade(w).sessionState = { depotId: depot, traderId: 0, merchantId: 0, give: [], take: [], woodOffered: [], woodWarning: false };
  const offer = (take: EntityId[]): number => {
    const before = trade(w).reader().reputation('hillfolk');
    expect(trade(w).applyCommand({ type: 'TradeOffer', give: [bars()], take }, context(w))).toEqual({ ok: true });
    return trade(w).reader().reputation('hillfolk') - before;
  };
  return { w, ours, offer };
}

describe('T-1549 a visit\'s trades count together, by their share of what was brought', () => {
  it('gives by the share, says beforehand what an offer adds, and stops at the cap', () => {
    const { w, offer } = visit();
    const reader = trade(w).reader();
    const brought = trade(w).active!.broughtPrice!;
    const goods = reader.merchantItems().filter((id) => reader.price('hillfolk', id) > 0);
    expect(brought).toBe(Math.round(goods.reduce((sum, id) => sum + reader.price('hillfolk', id), 0)));
    let [taken, given] = [0, 0];
    for (const id of goods) {
      const price = reader.price('hillfolk', id);
      taken += price;
      const adds = reader.tradeRegard(price);
      expect(offer([id])).toBe(adds);
      given += adds;
      // Piece by piece it comes to what one offer of all of it gives.
      expect(given).toBe(tradeReputation(taken, brought));
    }
    expect(given).toBe(TRADE_REPUTATION_CAP);
    expect(reader.reputation('hillfolk')).toBe(TRADE_REPUTATION_CAP);
    // A gift still adds to it.
    expect(offer([])).toBe(reader.reputation('hillfolk') - TRADE_REPUTATION_CAP);
    expect(reader.reputation('hillfolk')).toBeGreaterThan(TRADE_REPUTATION_CAP);
  });

  it('reaches 75 at the sixth yearly great trade and never by small ones', () => {
    const year = (share: number, years: number): number => {
      let rep = 0;
      for (let y = 0; y < years; y += 1) rep = Math.max(0, rep - (y === 0 ? 0 : REP_DRIFT_FAVOUR_PER_YEAR)) + tradeReputation(share * 20_000, 20_000);
      return rep;
    };
    expect(year(0.25, 5)).toBeLessThan(75);
    expect(year(0.25, 6)).toBeGreaterThanOrEqual(75);
    expect(year(0.02, 10)).toBeLessThan(20);
  });
});

describe('T-1549 what the next band opens', () => {
  it('goes band by band, each with its words', () => {
    const strings = new Strings();
    expect(nextBand('mountainhome', 0)).toEqual({ at: 5, id: 'old_work' });
    expect(nextBand('mountainhome', 20)).toEqual({ at: 50, id: 'rare.mountainhome' });
    expect(nextBand('mountainhome', 60)).toEqual({ at: 75, id: 'deepsilver' });
    expect(nextBand('hillfolk', BANDIT_REPUTATION_LIMIT - 1)).toEqual({ at: BANDIT_REPUTATION_LIMIT, id: 'rare.hillfolk' });
    expect(nextBand('wildwood', 50)).toBeNull();
    for (const civ of ['mountainhome', 'hillfolk', 'wildwood'] as const) for (const band of reputationBands(civ)) expect(strings.get(`ui.trade.band.${band.id}`)).not.toContain('ui.trade');
    expect(regardNext(strings, 'mountainhome', 60)).toMatch(/^Trade and gifts raise reputation; at 75: bars of deepsilver\.$/);
  });

  it('stands on the trade screen, with what the marked goods add', () => {
    const { w, ours } = visit();
    const screen = new TradeSessionScreen({ readers: w.readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
    const text = (): string => { const s = surface(200, 40); screen.draw(s); return s.lines().join('\n'); };
    expect(text()).toContain('Trade and gifts raise reputation; at 5: now and then old work to sell.');
    screen.setQuantity('fortress', ours, 1);
    expect(text()).toMatch(/As a gift: \+\d+\. Trade and gifts/);
    const reader = trade(w).reader();
    const good = reader.merchantItems().find((id) => reader.price('hillfolk', id) > 0) as EntityId;
    screen.setQuantity('merchant', good, 1);
    expect(text()).toMatch(/This trade: \+\d+\. Trade and gifts/);
  });
});
