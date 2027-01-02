/**
 * T-1961: with the mouse a number went up one click at a time ("keep 20 drinks" was 22 clicks), and each kind of goods
 * was marked by itself in the trade. A `[-]` or `[+]` held down goes on by itself, faster after a second, and `all of
 * ours` marks every good at the depot that the hall can spare (24 § Input model; 20 § The session).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Registrations, type TickContext } from '@core/system';
import type { Civ, EntityId } from '@core/types';
import type { TradeReader } from '@systems/trade';
import type { TradeSession } from '@systems/trade/state';
import { HOLD_DELAY_MS, HOLD_FAST_AFTER_MS, HOLD_FAST_MS, HOLD_STEP_MS } from '@ui/constants';
import { HeldButton } from '@ui/hold';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { Mouse } from './mouse-fixture';
import { press, strings, surface } from './ui-fixture';

describe('T-1961 a button held down', () => {
  it('waits, steps, and steps faster after a second; a slow frame makes up for nothing', () => {
    const held = new HeldButton('x', 0);
    const steps: number[] = [];
    for (let t = 0; t <= HOLD_DELAY_MS + HOLD_FAST_AFTER_MS + 300; t += 1) if (held.due(t)) steps.push(t);
    expect(steps[0]).toBe(HOLD_DELAY_MS);
    expect(steps[1]! - steps[0]!).toBe(HOLD_STEP_MS);
    expect(steps.at(-1)! - steps.at(-2)!).toBe(HOLD_FAST_MS);
    expect(held.due(60_000)).toBe(true);
    expect(held.due(60_001)).toBe(false);
  });

  describe('with the mouse', () => {
    let m: Mouse;
    beforeEach(async () => { m = await Mouse.start('t1961'); vi.useFakeTimers({ toFake: ['Date'] }); }, 60_000);
    afterEach(() => { vi.useRealTimers(); });

    it('an order of 20 is five clicks, and the button let go, left or at its end stops', () => {
      let clicks = 0;
      const click = (text: string, off = 1, after = ''): void => { clicks += 1; m.click(text, off, after); };
      click('[o] orders');
      click('[n] new', 1, 'Orders');
      click('Arrowheads');
      const picker = m.g.fortress.orders.picker;
      const before = picker.quantity;
      const plus = m.find('[+]');
      clicks += 1;
      m.move(plus.col + 1, plus.row);
      m.down();
      expect(picker.quantity).toBe(before + 1);
      for (let k = 0; k < 400 && picker.quantity < 20; k += 1) m.frames(16);
      m.up();
      expect(picker.quantity).toBe(20);
      m.frames(3000);
      expect(picker.quantity).toBe(20);
      click('[Enter] add');
      expect(clicks).toBeLessThanOrEqual(5);
      expect(m.g.fortress.ui.panel).toBe('orders');
      // Off the button it waits, and goes on when the pointer comes back.
      const count = (): number => Number(/Count \[-\] +(\d+)/.exec(m.text)![1]);
      const at = m.find('20 [+]');
      m.move(at.col + 4, at.row);
      m.down();
      m.g.render();
      expect(count()).toBe(21);
      m.move(at.col + 4, at.row - 3);
      m.frames(1500);
      expect(count()).toBe(21);
      m.move(at.col + 4, at.row);
      m.frames(500);
      expect(count()).toBeGreaterThan(21);
      m.up();
      const minus = m.find('Count [-]');
      m.hold(minus.col + 7, minus.row, 20_000);
      expect(count()).toBe(1);
    });
  });
});

interface Inner { arrive(ctx: TickContext, civ: Civ): void; unload(ctx: TickContext, a: unknown): void; active: unknown; sessionState: TradeSession | null }

function atDepot(civ: Civ, day = 0, seed = 't1961-trade') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: day * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
  const trade = w.game.world.scheduler.byId('20') as unknown as Inner;
  const ctx = (): TickContext => ({ world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick, rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain, spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) });
  for (let k = 0; k < 4; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
  trade.arrive(ctx(), civ);
  trade.unload(ctx(), trade.active);
  w.step(1);
  trade.sessionState = { depotId: depot, traderId: 0, merchantId: 0, give: [], take: [], woodOffered: [], woodWarning: false };
  const put = (type: string, material: string, count: number, where: 'depot' | 'store' = 'depot'): EntityId => {
    const id = w.spawnItem(type, material, where === 'depot' ? { containerId: depot } : w.index(30, 30, Z), count);
    if (where === 'depot') w.items.setFlag(id, ItemFlag.AtDepot, true);
    return id;
  };
  const screen = new TradeSessionScreen({ readers: w.readers, registry: w.game.registry, strings, submit: () => {}, commandTick: () => {}, back: () => {} });
  const draw = () => { const s = surface(137, 60); screen.draw(s); return s; };
  const click = (text: string): void => {
    const s = draw();
    const row = s.lines().findIndex((l) => l.includes(text));
    expect(row, text).toBeGreaterThan(0);
    s.hitAt((s.lines()[row] as string).indexOf(text) + 1, row)!.action();
  };
  return { w, depot, put, screen, draw, click, reader: w.readers.of<TradeReader>('20') };
}

describe('T-1961 all of ours', () => {
  it('what it marked is not given away by one more click: a gift and a dear price ask, and marks by hand do not', () => {
    const { w, put, screen, click } = atDepot('hillfolk');
    const goods = [put('figurine', 'granite', 5), put('cut_gem', 'quartz', 4)];
    const asked: { id: string; yes: (answer: boolean) => void }[] = [];
    const sent: string[] = [];
    const host = (screen as unknown as { host: { submit: (c: { type: string }) => void; confirm?: unknown } }).host;
    host.submit = (c) => { sent.push(c.type); };
    host.confirm = (id: string, _params: unknown, yes: (answer: boolean) => void) => { asked.push({ id, yes }); };
    click('all of ours');
    screen.key(press('g'));
    expect(asked.map((a) => a.id)).toEqual(['c_gift_all']);
    expect(sent).toEqual([]);
    asked[0]!.yes(false);
    expect(screen.quantity('fortress', goods[0]!)).toBe(5);
    expect(sent).toEqual([]);
    // For one small thing of theirs it asks as well.
    const theirs = (screen as unknown as { goods(side: string): { id: EntityId; value: number; count: number }[] }).goods('merchant').slice().sort((a, b) => a.value / a.count - b.value / b.count)[0]!;
    screen.setQuantity('merchant', theirs.id, 1);
    screen.key(press('Enter'));
    expect(asked.map((a) => a.id)).toEqual(['c_gift_all', 'c_trade_overpaid']);
    asked[1]!.yes(true);
    expect(sent).toEqual(['TradeOffer']);
    // By hand as ever.
    screen.take.clear();
    screen.give.clear();
    click('all of ours');
    click('none of ours');
    screen.setQuantity('fortress', goods[0]!, 5);
    screen.key(press('g'));
    expect(asked).toHaveLength(2);
    expect(sent).toEqual(['TradeOffer', 'TradeOffer']);
    void w;
  });

  it('one click marks every good at the depot, and another takes the marks off', () => {
    const { put, screen, click, draw } = atDepot('hillfolk');
    const goods = [put('figurine', 'granite', 5), put('amulet', 'andesite', 3), put('cut_gem', 'quartz', 4)];
    click('all of ours');
    for (const [k, n] of [5, 3, 4].entries()) expect(screen.quantity('fortress', goods[k]!)).toBe(n);
    expect(screen.notice).toBeNull();
    expect(draw().lines().join('\n')).toContain('none of ours');
    click('none of ours');
    expect(screen.give.size).toBe(0);
    expect(screen.key(press('o'))).toBe(true);
    expect(screen.quantity('fortress', goods[0]!)).toBe(5);
  });

  it('leaves out an artifact, the food and the dressings the hall lacks, and says so', () => {
    const { w, put, screen, click, depot } = atDepot('hillfolk');
    const figurine = put('figurine', 'granite', 3);
    const meal = put('easy_meal', 'turnip', 5);
    const cloth = put('cloth', 'wool', 3);
    const art = w.items.layArtifact!({ type: 'pick', material: 'steel', traits: ['rock_eager'], name: 'Hearthwall' }, 3, { containerId: depot }, { road: 'vault', how: 'vault' });
    w.items.setFlag(art, ItemFlag.AtDepot, true);
    click('all of ours');
    expect(screen.quantity('fortress', figurine)).toBe(3);
    for (const id of [meal, cloth, art]) expect(screen.quantity('fortress', id)).toBe(0);
    expect(screen.notice).toBe('Left out: artifacts, food and drink we need, cloth for wounds. Mark them yourself to sell them.');
    // By hand they can be marked as ever, and the button clears them too.
    screen.setQuantity('fortress', meal, 5);
    click('none of ours');
    expect(screen.give.size).toBe(0);
    // With plenty in the stores the meals go too.
    for (let k = 0; k < 40; k += 1) put('easy_meal', 'turnip', 5, 'store');
    for (let k = 0; k < 8; k += 1) put('cloth', 'wool', 5, 'store');
    w.step(1);
    click('all of ours');
    expect(screen.quantity('fortress', meal)).toBe(5);
    expect(screen.quantity('fortress', cloth)).toBe(3);
  });

  it('keeps the food of a whole Winter in Autumn, and only part of a stack when that is enough', () => {
    const need = (day: number, store: number): number => {
      const { w, put, screen, click } = atDepot('hillfolk', day, `t1961-food-${day}`);
      put('easy_meal', 'turnip', store, 'store');
      w.step(1);
      const meal = Array.from({ length: 40 }, () => put('easy_meal', 'turnip', 5))[0]!;
      click('all of ours');
      return 200 - screen.quantity('fortress', meal) + store;
    };
    const spring = need(3, 5);
    expect(spring).toBeGreaterThan(5);
    expect(need(60, 5)).toBeGreaterThan(spring);
  });

  it('leaves out wood for the Wildwood', () => {
    const { put, screen, click } = atDepot('wildwood');
    const wood = put('figurine', 'pine', 3);
    const stone = put('figurine', 'granite', 3);
    click('all of ours');
    expect(screen.quantity('fortress', wood)).toBe(0);
    expect(screen.quantity('fortress', stone)).toBe(3);
    expect(screen.notice).toBe('Left out: what they dislike. Mark them yourself to sell them.');
  });
});
