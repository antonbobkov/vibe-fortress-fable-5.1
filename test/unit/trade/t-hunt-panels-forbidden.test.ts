/** The hunt of 2026-12-29: an order to forbid a kind of goods while a caravan trades (13 § Forbid, dump, melt, claim; 20 § The session). */
import { expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { TradeReader } from '@systems/trade/reader';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from '../ui/ui-fixture';

function trading() {
  const w = new TestWorld({ seed: 'td-wood-penalty', world: 'flat-test', embark: 'none', startTick: 59 * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
  w.game.world.fortress.reputation.hillfolk = -50;
  w.until((world) => world.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
  const trade = w.readers.of<TradeReader>('20');
  const tile = w.game.world.entities.get(depot, C.Building)?.footprint[0] as number;
  w.spawnDwarf({ at: tile });
  const rings = Array.from({ length: 10 }, () => w.spawnItem('ring', 'gold', tile));
  const flags = (id: EntityId): number => w.game.world.entities.get(id, C.Item)?.flags ?? 0;
  const send = (cmd: Command): void => { w.submit(cmd); w.step(1); };
  send({ type: 'MoveToDepot', itemIds: rings });
  w.until(() => rings.every((id) => (flags(id) & ItemFlag.AtDepot) !== 0), 600);
  send({ type: 'TradeOpen', depotId: depot });
  w.until(() => trade.sessionOpen(), 300);
  const typeOf = (id: EntityId): string => w.game.registry.table('items').idOf(w.game.world.entities.get(id, C.Item)?.type ?? 0) as string;
  const theirs = trade.merchantItems().filter((id) => w.game.world.entities.get(id, C.Item)?.containerId === depot);
  const good = [...theirs].sort((a, b) => trade.price('wildwood', a) - trade.price('wildwood', b))[0] as EntityId;
  const refusals = (): unknown[] => w.events('CommandRejected').map((e) => (e as unknown as { reason: string }).reason);
  return { w, depot, trade, rings, flags, send, typeOf, good, refusals };
}

it("a kind that the hall forbids, dumps or melts is marked in the hall's own stores, and the merchants' of that kind can still be bought", () => {
  const { w, rings, flags, send, typeOf, good, trade, refusals } = trading();
  const type = typeOf(good);
  const own = w.spawnItem(type, w.game.registry.table('materials').idOf(w.game.world.entities.get(good, C.Item)?.material ?? 0) as string, w.index(30, 30, 32));
  send({ type: 'ForbidItem', typeId: type, on: true });
  send({ type: 'DumpItem', typeId: type, on: true });
  expect(flags(own) & (ItemFlag.Forbidden | ItemFlag.Dump)).toBe(ItemFlag.Forbidden | ItemFlag.Dump);
  for (const id of trade.merchantItems()) expect(flags(id) & (ItemFlag.Forbidden | ItemFlag.Dump)).toBe(0);
  send({ type: 'ForbidItem', typeId: 'ring', on: false });
  send({ type: 'TradeOffer', give: rings.map((itemId) => ({ itemId, count: 1 })), take: [{ itemId: good, count: 1 }] });
  expect(refusals()).toEqual([]);
  expect(w.events('TradeCompleted')).toHaveLength(1);
});

it('goods at the depot that are forbidden stand apart as not for sale, spoil no offer of the others, and can be taken back', () => {
  const { w, depot, rings, flags, send, refusals } = trading();
  const screen = new TradeSessionScreen({ readers: w.readers, registry: w.game.registry, submit: (c) => { w.submit(c); }, commandTick: () => { w.step(1); }, back: () => {} });
  const lines = (): string => { const s = surface(140, 120); screen.draw(s); return s.lines().join('\n'); };
  expect(lines()).toContain('10 gold rings');
  screen.setQuantity('fortress', rings[0] as EntityId, 10);
  for (const itemId of rings.slice(0, 4)) send({ type: 'ForbidItem', itemId, on: true });
  const drawn = lines();
  expect(drawn).toContain('4 gold rings');
  expect(drawn).toContain('6 gold rings');
  expect(drawn).toContain('Forbidden: not for sale until it is allowed again.');
  expect([...screen.give.keys()]).toEqual(rings.slice(4));
  screen.setQuantity('fortress', rings[0] as EntityId, 1);
  expect(screen.notice).toBe('Forbidden: not for sale until it is allowed again.');
  screen.key({ key: 'g', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
  expect(refusals()).toEqual([]);
  expect(w.events('GiftGiven')).toHaveLength(1);
  send({ type: 'RemoveFromDepot', depotId: depot, itemIds: rings.slice(0, 4) });
  expect(refusals()).toEqual([]);
  expect(rings.slice(0, 4).map((id) => flags(id) & (ItemFlag.AtDepot | ItemFlag.Forbidden))).toEqual(Array(4).fill(ItemFlag.Forbidden));
});
