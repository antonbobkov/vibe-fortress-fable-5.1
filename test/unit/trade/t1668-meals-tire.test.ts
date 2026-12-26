/**
 * T-1668, `20-trade-and-caravans.md` § Meals: a caravan pays the first thirty meals of a visit in full and
 * half for the rest; the trade screen says so before any is marked, and its sum is the traders'.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command, CommandResult } from '@core/commands';
import { ItemFlag } from '@core/components';
import { Registrations, type TickContext } from '@core/system';
import type { Civ, EntityId } from '@core/types';
import { mealsTired, type TradeReader } from '@systems/trade';
import type { TradeSession, TradeStateV1 } from '@systems/trade/state';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from '../ui/ui-fixture';

interface Inner { serialize(): TradeStateV1; applyCommand(cmd: Command, ctx: TickContext): CommandResult; arrive(ctx: TickContext, civ: Civ): void; unload(ctx: TickContext, a: unknown): void; active: { depotId: EntityId } | null; sessionState: TradeSession | null }

it('halves what is past the first thirty of the visit, the dearest paid first', () => {
  expect(mealsTired([{ unit: 10, count: 30 }], 0)).toBe(0);
  expect(mealsTired([{ unit: 10, count: 210 }], 0)).toBe(180 * 5);
  expect(mealsTired([{ unit: 2, count: 30 }, { unit: 10, count: 20 }], 0)).toBe(20 * 1);
  expect(mealsTired([{ unit: 10, count: 10 }], 25)).toBe(5 * 5);
  expect(mealsTired([{ unit: 10, count: 10 }], 90)).toBe(50);
});

describe('at the depot', () => {
  it('the screen warns beside the meals and reckons as the traders do; the next offer remembers', () => {
    const w = new TestWorld({ seed: 't1668', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
    const trade = w.game.world.scheduler.byId('20') as unknown as Inner;
    const events: { type: string }[] = [];
    const ctx = (): TickContext => ({ world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
      rng: w.game.world.rngFor('20'), register: new Registrations(), jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
      spawn: w.game.world.services.spawn, emit: (event) => { events.push(event); w.game.world.emit(event); } });
    trade.arrive(ctx(), 'hillfolk');
    trade.unload(ctx(), trade.active);
    w.step(1);
    const spawn = (type: string, material: string, count: number): EntityId => {
      const id = w.spawnItem(type, material, { containerId: depot }, count);
      w.items.setFlag(id, ItemFlag.AtDepot, true);
      return id;
    };
    const meals = [10, 10, 10, 10, 10, 10].map((n) => spawn('fine_meal', 'turnip', n));
    trade.sessionState = { depotId: depot, traderId: 0, merchantId: 0, give: [], take: [], woodOffered: [], woodWarning: false };
    const reader = w.readers.of<TradeReader>('20');
    const unit = reader.valuation('hillfolk', meals[0]!) / 10;
    const screen = new TradeSessionScreen({ readers: w.readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
    const text = (): string => { const s = surface(200, 40); screen.draw(s); return s.lines().join('\n'); };
    expect(text()).toContain('full price for the first 30, then half');
    expect(text()).not.toContain('We cannot eat them all');
    screen.setQuantity('fortress', meals[0]!, 60);
    expect(text()).toContain('We cannot eat them all before they spoil.');
    expect(screen.totals().give).toBeCloseTo(unit * 45);
    // They take the forty for one of theirs, and pay thirty-five for them.
    const cheap = reader.merchantItems().slice().sort((a, b) => reader.price('hillfolk', a) - reader.price('hillfolk', b))[0]!;
    expect(trade.applyCommand({ type: 'TradeOffer', give: meals.slice(0, 4), take: [{ itemId: cheap, count: 1 }] }, ctx()).ok).toBe(true);
    const done = events.find((e) => e.type === 'TradeCompleted') as unknown as { givenValue: number; meals?: number };
    expect(done.givenValue).toBeCloseTo(unit * 35);
    expect(done.meals).toBe(40);
    expect(trade.serialize().activeCaravan?.mealsTaken).toBe(40);
    screen.setQuantity('fortress', meals[4]!, 0);
    expect(text()).toContain('they have had their fill: half price');
  });
});
