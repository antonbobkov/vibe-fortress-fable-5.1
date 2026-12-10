/**
 * T-926: a caravan's good packed in a container (a barrel of 20 ale, a bag of 10 seed) stays in it
 * through the unload at the depot: the container is the one good on offer, priced and valued with
 * what it holds, and bought or sold whole, its contents changing owner with it (20 § Party).
 */
import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { Registrations, type TickContext } from '@core/system';
import type { ItemsReader } from '@systems/items';
import { CARAVAN_LEAVE_DAYS, CARAVAN_STAY_DAYS, merchantPrice, type TradeReader, type TradeSystem } from '@systems/trade';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from '../ui/ui-fixture';

const Z = 32;

function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
    spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
}

describe('T-926 a packed good is unloaded, offered and bought in its container', () => {
  it('keeps the drink in its barrel at the depot, prices the barrel with it, and sells both together', () => {
    const w = new TestWorld({ seed: 't926-packed', world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    expect(w.events('CaravanAtDepot')).toHaveLength(1);
    const ent = w.game.world.entities;
    const items = w.readers.of<ItemsReader>('13');
    const reader = w.readers.of<TradeReader>('20');
    const civ = reader.activeCaravan()!.civ;
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    const goods = trade.serialize().activeCaravan!.goods;

    // Every good the merchants packed is still in its container; the containers lie in the depot.
    const containers = goods.filter((id) => items.inContainer(id).length > 0);
    expect(containers.length, 'the caravan brought packed goods').toBeGreaterThan(0);
    for (const id of containers) {
      expect(ent.get(id, C.Item)?.containerId).toBe(depot);
      for (const inner of items.inContainer(id)) expect(ent.get(inner, C.Item)?.containerId).toBe(id);
    }
    // The trade screen's list holds the container, not what is packed in it.
    const listed = reader.merchantItems();
    for (const id of containers) {
      expect(listed).toContain(id);
      for (const inner of items.inContainer(id)) expect(listed).not.toContain(inner);
    }

    // The container is valued and priced with what it holds.
    const barrel = containers[0] as EntityId;
    const inside = items.inContainer(barrel);
    const own = (id: EntityId): number => reader.valuation(civ, id) - items.inContainer(id).reduce((s, i) => s + reader.valuation(civ, i), 0);
    expect(own(barrel)).toBeGreaterThan(0);
    const whole = reader.valuation(civ, barrel);
    expect(whole).toBeCloseTo(own(barrel) + inside.reduce((s, i) => s + reader.valuation(civ, i), 0), 6);
    expect(whole).toBeGreaterThan(own(barrel));
    // Its price is the markup over the whole, and more where a part is scarce here (§ The scarcity price).
    const price = reader.price(civ, barrel);
    expect(price).toBeGreaterThanOrEqual(merchantPrice(whole) - 1e-6);
    expect(price).toBeGreaterThan(merchantPrice(own(barrel)));

    // A trader buys it with gold bars put at the depot.
    const command = w.game.world.applyCommand.bind(w.game.world);
    const trader = w.spawnDwarf({ at: w.index(46, 12, Z), name: 'Vali Hawktongue' });
    expect(command({ type: 'SetLabor', dwarfId: trader, labor: 'trading', on: true })).toEqual({ ok: true });
    const bars: EntityId[] = [];
    for (let k = 0; k < 4; k += 1) {
      const bar = w.spawnItem('bar', 'gold', w.index(50 + k, 12, Z), 10);
      expect(w.game.world.services.items?.putIn(bar, depot)).toBe(true);
      w.game.world.services.items?.setFlag(bar, ItemFlag.AtDepot, true);
      bars.push(bar);
    }
    expect(command({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
    w.until(() => reader.sessionOpen(), 2 * TICKS_PER_DAY);
    expect(reader.sessionOpen()).toBe(true);
    expect(command({ type: 'TradeOffer', give: bars, take: [barrel] })).toEqual({ ok: true });
    w.step(1);
    expect(w.events('TradeCompleted')).toHaveLength(1);
    expect(w.events('TradeCompleted')[0]?.['receivedValue']).toBeCloseTo(price, 6);
    for (const id of [barrel, ...inside]) expect((ent.get(id, C.Item)!.flags & ItemFlag.Merchant), 'the fortress owns the barrel and its drink').toBe(0);

    // The caravan leaves; the barrel stays with its drink in it, the fortress's.
    const state = trade.serialize();
    state.activeCaravan!.stateSince = w.tick - CARAVAN_STAY_DAYS * TICKS_PER_DAY;
    trade.deserialize(state, context(w));
    w.until(() => w.events('CaravanDeparted').length > 0, (CARAVAN_LEAVE_DAYS + 1) * TICKS_PER_DAY);
    expect(w.events('CaravanDeparted')).toHaveLength(1);
    expect(ent.alive(barrel)).toBe(true);
    for (const inner of inside) {
      expect(ent.alive(inner)).toBe(true);
      expect(ent.get(inner, C.Item)?.containerId).toBe(barrel);
    }
  }, 60_000);

  it('names a packed good on the trade screen by what it holds, one row per kind of contents', () => {
    const w = new TestWorld({ seed: 't926-packed', world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const trader = w.spawnDwarf({ at: w.index(46, 12, Z), name: 'Vali Hawktongue' });
    expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: trader, labor: 'trading', on: true })).toEqual({ ok: true });
    expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
    const reader = w.readers.of<TradeReader>('20');
    w.until(() => reader.sessionOpen(), 2 * TICKS_PER_DAY);
    expect(reader.sessionOpen()).toBe(true);
    const screen = new TradeSessionScreen({ readers: w.readers, registry: w.game.registry, strings, submit: () => {}, commandTick: () => {}, back: () => {} });
    const s = surface(100, 60);
    screen.draw(s);
    const lines = s.lines().join(' ').replace(/\s+/g, ' ');
    // Every packed good on offer has a row naming its container and its contents.
    const items = w.readers.of<ItemsReader>('13');
    const packed = reader.merchantItems().filter((id) => items.inContainer(id).length > 0);
    expect(packed.length).toBeGreaterThan(0);
    for (const id of packed) {
      const inner = items.get(items.inContainer(id)[0]!)!;
      expect(lines).toMatch(new RegExp(`pine (barrel|bag)s? of ${inner.count} `));
    }
    // Containers holding different goods are separate rows: as many rows as kinds of contents.
    const kinds = new Set(packed.map((id) => items.inContainer(id).map((i) => { const r = items.get(i)!; return `${r.type}:${r.material}:${r.count}`; }).join('/')));
    expect((lines.match(/pine (barrel|bag)s? of /g) ?? []).length).toBe(kinds.size);
  }, 60_000);
});
