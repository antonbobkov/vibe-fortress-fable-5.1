import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { TradeReader } from '@systems/trade/reader';
import { REP_DISLIKED_GOOD, REP_DISLIKED_OFFER_STACKS } from '@systems/trade/constants';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1333 one offer of many wooden goods costs the Wildwood at most −6', () => {
  it('eight chairs in one offer cost −6; two more in a later offer −4; offered again, nothing', () => {
    const w = new TestWorld({ seed: 'td-wood-penalty', world: 'flat-test', embark: 'none', startTick: 59 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
    w.game.world.fortress.reputation.hillfolk = -50;
    w.until((world) => world.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const trade = w.readers.of<TradeReader>('20');
    expect(trade.activeCaravan()?.civ).toBe('wildwood');
    const tile = w.game.world.entities.get(depot, C.Building)?.footprint[0] as number;
    w.spawnDwarf({ at: tile });
    const chairs = Array.from({ length: 10 }, () => w.spawnItem('chair', 'oak', tile));
    w.submit({ type: 'MoveToDepot', itemIds: chairs });
    const atDepot = (id: EntityId): boolean => ((w.game.world.entities.get(id, C.Item)?.flags ?? 0) & ItemFlag.AtDepot) !== 0;
    w.until(() => chairs.every(atDepot), 600);
    w.submit({ type: 'TradeOpen', depotId: depot });
    w.until(() => trade.sessionOpen(), 300);
    const selected = trade.merchantItems().filter((id) => w.game.world.entities.get(id, C.Item)?.containerId === depot)
      .sort((a, b) => trade.price('wildwood', b) - trade.price('wildwood', a))[0] as EntityId;
    const offer = (give: readonly EntityId[]): void => {
      w.submit({ type: 'TradeOffer', give: give.map((itemId) => ({ itemId, count: 1 })), take: [{ itemId: selected, count: 1 }] });
      w.step(1);
    };
    const offence = (): number => trade.reputationLog('wildwood').filter((e) => e.reason === 'wood_offered').reduce((sum, e) => sum + e.delta, 0);
    expect(REP_DISLIKED_GOOD * REP_DISLIKED_OFFER_STACKS).toBe(-6);
    offer(chairs.slice(0, 8));
    expect(w.events('TradeRefused')).toHaveLength(1);
    expect(offence()).toBe(-6);
    expect(trade.reputation('wildwood')).toBe(-6);
    // The warning stands, and all eight count as offered.
    expect(trade.session()?.woodWarning).toBe(true);
    expect(trade.session()?.woodOffered).toHaveLength(8);
    offer(chairs);
    expect(offence()).toBe(-10);
    offer(chairs);
    expect(offence()).toBe(-10);
  });
});
