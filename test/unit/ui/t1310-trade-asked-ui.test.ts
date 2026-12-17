/**
 * T-1310 and T-1313 in the panels: `[t]` while the caravan walks to the depot asks for the trade
 * ahead, and the depot says so; the Civilizations panel shows a standing as a whole number.
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { TradeReader, TradeSystem } from '@systems/trade';
import { tradeBlocked, tradeWait } from '@ui/messages';
import { reputationEntryText } from '@ui/panels/civilizations';
import { strings } from './ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1310 the depot says a trade was asked for ahead', () => {
  it('lets [t] through while the caravan walks, and reads "Trade asked for: … goes when the … reach the depot"', () => {
    const w = new TestWorld({ seed: 't1310-ui', world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
    const broker = w.spawnDwarf({ at: w.index(60, 40, 32), name: 'Thurid Ironhand' });
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: broker, title: 'broker' })).toEqual({ ok: true });
    const trade = (w.game.world.scheduler.byId('20') as TradeSystem).reader();
    w.until(() => trade.activeCaravan()?.state === 'toDepot', 20 * TICKS_PER_DAY);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(tradeBlocked(env, depot)).toBeNull();
    expect(tradeWait(env, depot)).toBeNull();
    expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
    const civ = strings.get(`ui.civ.name.${trade.activeCaravan()!.civ}`);
    expect(tradeWait(env, depot)).toBe(`Trade asked for: Thurid Ironhand, the Broker, goes when the ${civ} reach the depot. [t] again forgets it.`);
  });
});

describe('T-1313 reputation reads as a whole number', () => {
  it('rounds a change in the log', () => {
    const w = new TestWorld({ seed: 't1313-ui', world: 'flat-test', embark: 'none' });
    const ctx = { readers: w.readers, registry: w.game.registry, strings } as never;
    expect(reputationEntryText(ctx, { delta: 0.528, reason: 'gift', tick: 0 })).toMatch(/^\+1 /);
    expect(reputationEntryText(ctx, { delta: -1.528, reason: 'yearly_drift', tick: 0 })).toMatch(/^-2 /);
    expect(w.readers.of<TradeReader>('20').reputation('hillfolk')).toBe(0);
  });
});
