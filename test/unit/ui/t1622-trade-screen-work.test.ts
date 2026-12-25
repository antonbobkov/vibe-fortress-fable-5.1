/**
 * T-1622: in play-test 41 a key in the trade screen took two seconds. The screen valued every good of
 * both columns again for each row it drew, 700 goods some seventy times a key. A frame values each good
 * once, however many rows show, and Stocks and the Move goods picker read each stack a set number of
 * times. The reads are counted, not the milliseconds, so the machine's speed does not matter.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { ItemsReader } from '@systems/items';
import { preferencePercent, type TradeReader } from '@systems/trade';
import { drawStocksPanel } from '@ui/panels/stocks';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const PILE = 1300;
const KINDS = ['bone', 'pine', 'oak', 'yew'];
const WARES = ['easy_meal', 'log', 'cloth', 'rope', 'bin', 'barrel', 'chair', 'table', 'door', 'bed'];

/** Single arrows of a few materials and qualities at the depot, a caravan's goods, and every read of a good counted. */
function pile() {
  const w = new TestWorld({ seed: 't1622', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.step(1);
  const at = w.index(10, 10, Z);
  const arrows = Array.from({ length: PILE }, (_, k) => w.spawnItem('arrow', KINDS[k % KINDS.length] as string, at, 1, 1 + (Math.floor(k / 4) % 3)));
  const wares = Array.from({ length: 200 }, (_, k) => w.spawnItem(WARES[k % WARES.length] as string, 'pine', w.index(20, 10, Z), 1, 1 + (Math.floor(k / WARES.length) % 2)));
  const real = w.readers.of<TradeReader>('20');
  const items = w.readers.of<ItemsReader>('13');
  const reads = { priced: 0, valued: 0, items: 0 };
  const trade: TradeReader = {
    ...real,
    activeCaravan: () => ({ civ: 'hillfolk', state: 'atDepot', daysRemaining: 3 }),
    merchantItems: () => wares,
    depotItems: () => arrows,
    depotHauls: () => 0,
    price: (civ, id) => { reads.priced += 1; return real.price(civ, id); },
    valuation: (civ, id) => { reads.valued += 1; return real.valuation(civ, id); },
  };
  const counted: ItemsReader = {
    ...items,
    get: (id: EntityId) => { reads.items += 1; return items.get(id); },
    value: (id: EntityId) => { reads.items += 1; return items.value(id); },
  };
  const readers = new Proxy(w.readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '20' ? trade : id === '13' ? counted : target.of(id));
      return Reflect.get(target, key);
    },
  }) as ReaderSet;
  /** What one key and the frame after it read. */
  const cost = (act: () => void): typeof reads => {
    Object.assign(reads, { priced: 0, valued: 0, items: 0 });
    act();
    return { ...reads };
  };
  return { w, arrows, wares, readers, cost };
}

describe('T-1622 the trade screen with 1,300 loose arrows at the depot', () => {
  it('a key and its frame value each good once, in either column, and the arrows are a row a kind', () => {
    const f = pile();
    const screen = new TradeSessionScreen({ readers: f.readers, registry: f.w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
    const draw = (): string[] => { const s = surface(140, 64); screen.draw(s); return s.lines(); };
    const rows = draw().filter((line) => /\d+ \w+ arrows/.test(line));
    expect(rows).toHaveLength(KINDS.length * 3);
    for (const side of ['merchant', 'fortress'] as const) {
      screen.side = side;
      for (const key of ['ArrowDown', '+', 'a', '-', 'Home']) {
        const { priced, valued } = f.cost(() => { screen.key(press(key)); draw(); });
        expect({ side, key, priced, valued }).toEqual({ side, key, priced: f.wares.length, valued: PILE });
      }
    }
  });

  it('a mark, a drag and the merchant\'s line cost no valuing of their own', () => {
    const f = pile();
    const screen = new TradeSessionScreen({ readers: f.readers, registry: f.w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
    screen.draw(surface(140, 64));
    const { priced, valued } = f.cost(() => {
      screen.setQuantity('merchant', f.wares[0] as EntityId, 1);
      for (let n = 1; n <= 20; n += 1) screen.setQuantity('fortress', f.arrows[0] as EntityId, n);
      expect(screen.quantity('fortress', f.arrows[0] as EntityId)).toBe(20);
      screen.verdict();
    });
    expect({ priced, valued }).toEqual({ priced: 0, valued: 0 });
  });

  it('a people\'s preference for one kind of good is looked up once, not once a stack', () => {
    const registry = Object.create(contentRegistry()) as ReturnType<typeof contentRegistry>;
    const table = vi.spyOn(registry, 'derived');
    const percents = Array.from({ length: PILE }, () => preferencePercent(registry, 'hillfolk', 'ammo/arrow', 'bone', 'bone'));
    expect(new Set(percents)).toEqual(new Set([preferencePercent(contentRegistry(), 'hillfolk', 'ammo/arrow', 'bone', 'bone')]));
    expect(table).toHaveBeenCalledTimes(1);
    // Another people, or a caged animal, is a question of its own.
    expect(preferencePercent(registry, 'wildwood', 'furniture/chair', 'pine', 'wood')).toBe(20);
    expect(table).toHaveBeenCalledTimes(2);
  });
});

describe('T-1622 Stocks and Move goods with the same pile', () => {
  it('a key and its frame read each stack a set number of times, however many rows show', () => {
    const f = pile();
    const host: FortressHost = {
      readers: f.readers, registry: f.w.game.registry, ui: defaultUiState(Z), submit: () => {}, speed: () => 0,
      setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(140, 64, true), precondition: () => true,
      registeredPanels: () => f.w.game.world.registrations.panels, announcements: () => f.w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const screen = new FortressScreen(host, keymap, strings);
    const panel = screen.stocks;
    screen.openPanel('stocks');
    const draw = (): string[] => {
      const s = surface(40, 60);
      drawStocksPanel(s, { col: 0, row: 0, cols: 40, rows: 60 }, panel, screen.ctx);
      return s.lines();
    };
    const type = `type:${f.w.game.registry.table('items').index('arrow')}`;
    // Down to the single arrows of one kind: every row over them counts the pile again.
    for (const id of ['ammo', 'ammo/arrow', type]) panel.tree.expanded.add(id);
    const kind = panel.visibleRows(screen.ctx).find((id) => id.startsWith('stacks:')) as string;
    panel.tree.expanded.add(kind);
    panel.tree.selected = panel.visibleRows(screen.ctx).indexOf(type);
    expect(draw().filter((line) => /[►▼] ?\w+ .* 1(08|09) /.test(line)).length).toBeGreaterThan(0);
    const stacks = f.arrows.length + f.wares.length;
    const move = (delta: number): number => f.cost(() => { panel.move(delta, screen.ctx); draw(); }).items;
    expect(move(1)).toBeLessThan(10 * stacks);
    expect(move(-1)).toBeLessThan(10 * stacks);
    panel.startDepot(1);
    const pick = f.cost(() => { panel.toggleDepot(screen.ctx); draw(); }).items;
    expect(panel.depotChosen.size).toBe(PILE);
    expect(pick).toBeLessThan(25 * stacks);
    expect(move(1)).toBeLessThan(25 * stacks);
  });
});
