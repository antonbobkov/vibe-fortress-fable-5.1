/** 18 § The revenant: his skull sold to a caravan leaves with it, and he with his skull: no rising, no axe. */
import { expect } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { CARAVAN_STAY_DAYS } from '@systems/trade';
import type { TradeReader } from '@systems/trade/reader';
import { CAPTAIN, layNamedSkull, revenant, surface } from './old-battlefield';
import type { Scenario } from './runner';

const scenario: Scenario = {
  id: 'rev_gone', milestone: 7, seed: 'rev-gone', world: { region: { traits: ['old_battlefield'], temper: 2, relief: 0 } }, embark: 'none',
  startTick: 31 * TICKS_PER_DAY,
  run: (w) => {
    const world = w.game.world;
    const depot = w.build('trade_depot', surface(w, 45, 8), 'granite');
    const skull = layNamedSkull(w, surface(w, 60, 30));
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const tile = world.entities.get(depot, C.Building)?.footprint[0] as number;
    const broker = w.spawnDwarf({ at: tile });
    w.submit({ type: 'AssignTitle', dwarfId: broker, title: 'broker' });
    w.step(1);
    world.services.items?.putIn(skull, depot);
    world.services.items?.setFlag(skull, ItemFlag.AtDepot, true);
    w.submit({ type: 'TradeOpen', depotId: depot });
    const trade = w.readers.of<TradeReader>('20');
    w.until(() => trade.sessionOpen(), 300);
    w.submit({ type: 'TradeOffer', give: [{ itemId: skull, count: 1 }], take: [] });
    w.step(1);
    expect((world.entities.get(skull, C.Item)?.flags ?? 0) & ItemFlag.Merchant).toBeTruthy();
    expect(revenant(w)?.state, 'still here, at the depot').toBe('unburied');
    w.submit({ type: 'TradeCancel' });
    w.until(() => w.events('CaravanDeparted').length > 0, (CARAVAN_STAY_DAYS + 3) * TICKS_PER_DAY);
    w.step(1);
    expect(w.events('RevenantGone')).toMatchObject([{ name: CAPTAIN, reason: 'sold', civ: 'hillfolk' }]);
    expect(revenant(w)).toMatchObject({ state: 'gone', due: null });
  },
};
export default scenario;
