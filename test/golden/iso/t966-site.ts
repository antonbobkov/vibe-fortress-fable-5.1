/**
 * T-966's picture goldens' fortress: the default embark, and a trade session over it. The session's
 * trade reader is the world's with the caravan, its goods and the session's people stood in (as the
 * trade session's unit tests do), so the picture needs no caravan to walk in: two hillfolk merchants
 * stand by the wagon, five of the wagon's goods are at the depot, and the merchants offer cloth, logs
 * and a steel sword.
 */

import type { Game } from '@app/game';
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { TradeReader } from '@systems/trade';
import { TradeSessionScreen } from '@ui/screens/trade_session';

/** A tile in view on the view's level that a creature or an item can stand on. */
function spot(game: Game, dx: number, dy: number): TileIndex {
  const u = game.ui;
  return game.host.readers.map.index(u.camX + 20 + dx, u.camY + 12 + dy, u.z);
}

/** The trade session screen over the fortress, with its merchants, goods and trader stood in. */
export function tradeSession(game: Game): TradeSessionScreen {
  const world = game.host.world;
  const registry = game.registry;
  const spawn = world.services.spawn;
  const items = registry.table('items');
  const materials = registry.table('materials');
  const human = registry.table('creatures').index('human');
  const merchants = [0, 1].map((k) => {
    const id = spawn.creature(human, spot(game, k, 0), 'trader:hillfolk');
    world.entities.add(id, C.Merchant, { partyId: 0, goods: [] });
    return id;
  });
  const wares: EntityId[] = [
    spawn.item(items.index('cloth'), materials.index('wool_cloth'), spot(game, 0, 2), 6, 1),
    spawn.item(items.index('log'), materials.index('oak'), spot(game, 1, 2), 4, 1),
    spawn.item(items.index('short_sword'), materials.index('steel'), spot(game, 2, 2), 1, 3),
  ];
  const ours = world.entities.with(C.Item).filter((id) => {
    const rec = world.entities.get(id, C.Item);
    return rec !== undefined && rec.containerId === 0 && !wares.includes(id);
  }).slice(0, 5);
  const trader = game.host.readers.entities.with(C.Labors)[0] ?? 0;
  const real = game.host.readers.of<TradeReader>('20');
  const session = { depotId: 0, traderId: trader, merchantId: merchants[0] as EntityId, give: [], take: [], starSteelAsked: false, woodWarning: false };
  const trade: TradeReader = {
    ...real,
    activeCaravan: () => ({ civ: 'hillfolk', state: 'atDepot', daysRemaining: 3 }),
    merchantItems: () => wares,
    depotItems: () => ours,
    reputation: () => 12,
    tradeRegard: () => 4,
    marginPercent: () => 10,
    depotHauls: () => 0,
    session: () => session as unknown as ReturnType<TradeReader['session']>,
  };
  const readers = new Proxy(game.host.readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '20' ? trade : target.of(id));
      return Reflect.get(target, key);
    },
  }) as ReaderSet;
  const screen = new TradeSessionScreen({ readers, registry, strings: game.strings, submit: () => {}, commandTick: () => {}, back: () => {} });
  // Some goods chosen on both sides, so the offer's ticks and the totals show.
  screen.setQuantity('merchant', wares[0] as EntityId, 2);
  if (ours[0] !== undefined) screen.setQuantity('fortress', ours[0], 1);
  return screen;
}

/** Three work orders at a workshop (barrels, beds, buckets kept at two), so the Orders and Jobs panels have rows. */
export function someOrders(game: Game, workshop: EntityId): void {
  const world = game.host.world;
  const orders: [string, 'once' | 'maintain', number, number][] = [['make_barrel', 'once', 2, 0], ['make_bed', 'once', 1, 0], ['make_bucket', 'maintain', 1, 2]];
  for (const [recipeId, mode, remaining, threshold] of orders) {
    const r = world.applyCommand({ type: 'AddWorkOrder', workshopId: workshop, order: { recipeId, mode, remaining, threshold, priority: 5, materialFilter: null } });
    if (!r.ok) throw new Error(`AddWorkOrder ${recipeId}: ${r.reason ?? ''}`);
  }
}
