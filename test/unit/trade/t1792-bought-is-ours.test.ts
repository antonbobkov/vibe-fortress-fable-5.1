/** T-1792: what is bought is the hall's ordinary stock at once (20 § Moving goods to the depot). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { TradeSession } from '@systems/trade/state';
import { TestWorld } from '../../scenarios/test-world';

interface Inner { active: { depotId: EntityId; state: string; goods: EntityId[] } | null; sessionState: TradeSession | null; tick(ctx: TickContext): void }

describe('T-1792 what is bought', () => {
  it('is ordinary stock on the day it is paid for: cloth for a bed, and raw meat in the larder', () => {
    const w = new TestWorld({ seed: 't1792', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
    const larder = w.zone('stockpile', [[52, 8], [53, 8], [54, 8]].map(([x, y]) => w.index(x as number, y as number, Z)));
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: larder, filter: 'food' });
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    for (let i = 0; i < 2; i += 1) w.spawnDwarf({ at: w.index(50, 10 + i, Z) });
    const inner = w.game.world.scheduler.byId('20') as unknown as Inner;
    const lay = (type: string, material: string, count: number, flag: number): EntityId => {
      const id = w.spawnItem(type, material, w.index(46, 9, Z), count);
      w.items.putIn(id, depot);
      w.items.setFlag(id, flag, true);
      return id;
    };
    const cloth = lay('cloth', 'flax_cloth', 9, ItemFlag.Merchant);
    const meat = lay('raw_meat', 'boar_meat', 4, ItemFlag.Merchant);
    inner.active!.goods.push(cloth, meat);
    const bars = lay('bar', 'gold', 60, ItemFlag.AtDepot);
    const items = w.readers.of<ItemsReader>('13');
    inner.sessionState = { depotId: depot, traderId: 0, merchantId: 0, give: [], take: [], woodOffered: [], woodWarning: false };
    expect(w.game.world.applyCommand({ type: 'TradeOffer', give: [bars], take: [cloth, meat] })).toEqual({ ok: true });
    expect(w.events('TradeRefused')).toEqual([]);
    expect(w.game.world.entities.get(cloth, C.Item)!.flags & (ItemFlag.AtDepot | ItemFlag.Merchant)).toBe(0);
    expect(items.countAvailable({ type: items.get(cloth)!.type })).toBe(9);
    expect(items.tileOf(cloth)).toBe(w.readers.of<BuildingsReader>('14').holderTile(depot));
    w.step(TICKS_PER_DAY);
    expect(items.stockpileAt(items.tileOf(meat)), 'the meat is in the larder, the caravan still here').toBe(larder);
    expect(inner.active?.state).toBe('atDepot');
    // Bought by mistake, it goes back to the depot like any good.
    expect(w.game.world.applyCommand({ type: 'MoveToDepot', depotId: depot, itemIds: [cloth] })).toEqual({ ok: true });
  });
});
