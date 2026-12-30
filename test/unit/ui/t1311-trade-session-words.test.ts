/**
 * The trade session's words (play-test 22): a wooden good marked for the Wildwood is disliked before
 * the offer (T-1311); rows name their quality (T-1312); a cage names its animal (T-1315); the verdict
 * reads the marks, and a hidden session's marks stay (T-1316); reputation is a whole number (T-1313).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { ItemCore } from '@systems/items';
import { C } from '@core/components';
import type { TradeReader } from '@systems/trade';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { press, surface } from './ui-fixture';

function session(civ: 'hillfolk' | 'wildwood', ours: (w: TestWorld) => EntityId[], theirs: (w: TestWorld) => EntityId[], rep = 0) {
  const w = new TestWorld({ seed: `t1311-${civ}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.step(1);
  const depot = ours(w);
  const merchant = theirs(w);
  const trade = w.readers.of<TradeReader>('20');
  const mocked: TradeReader = {
    ...trade,
    activeCaravan: () => ({ civ, state: 'atDepot', daysRemaining: 3 }),
    merchantItems: () => merchant,
    depotItems: () => depot,
    reputation: () => rep,
    marginPercent: () => 10,
    price: () => 100,
    valuation: () => 60,
    depotHauls: () => 0,
  };
  const readers = new Proxy(w.readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '20' ? mocked : target.of(id));
      return Reflect.get(target, key);
    },
  }) as ReaderSet;
  const screen = new TradeSessionScreen({ readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
  const lines = (): string[] => { const s = surface(100, 28); screen.draw(s); return s.lines().map((l) => l.trimEnd()); };
  return { w, screen, depot, merchant, lines };
}

const at = (w: TestWorld, k: number) => w.index(10 + 2 * k, 10, Z);

describe('T-1311 a wooden good for the Wildwood is disliked before the offer', () => {
  it('marks the row "they dislike wood" and starts the verdict with the dislike once it is marked, with no reputation lost', () => {
    const f = session('wildwood', (w) => [w.spawnItem('log', 'pine', at(w, 0), 3, 1), w.spawnItem('figurine', 'granite', at(w, 1), 2, 1)], (w) => [w.spawnItem('cloth', 'wool_cloth', at(w, 2), 5, 1)]);
    const logRow = f.lines().find((l) => l.includes('they dislike wood'));
    expect(logRow).toBeDefined();
    expect(f.lines().join('\n')).not.toContain('We do not care for wooden things.');
    f.screen.side = 'fortress';
    f.screen.setQuantity('fortress', f.depot[0]!, 1);
    expect(f.lines().join('\n')).toContain('We do not care for wooden things.');
    expect(f.w.readers.of<TradeReader>('20').reputation('wildwood')).toBe(0);
  });
});

describe('T-1312 trade rows name their quality', () => {
  it('two qualities are two rows whose names differ by the quality word', () => {
    const f = session('hillfolk', (w) => [w.spawnItem('amulet', 'andesite', at(w, 0), 5, 1), w.spawnItem('amulet', 'andesite', at(w, 1), 5, 2), w.spawnItem('amulet', 'andesite', at(w, 2), 5, 3)], () => []);
    const text = f.lines().join('\n');
    expect(text).toMatch(/5 andesite amulets +60/);
    expect(text).toContain('5 andesite amulets (fine)');
    expect(text).toContain('5 andesite amulets (superior)');
  });
});

describe('T-1315 a caravan cage names its animal', () => {
  it('reads "1 pine cage of a sheep" and "2 pine cages of goats"', () => {
    const cage = (w: TestWorld, k: number, species: string): EntityId => {
      const id = w.spawnItem('cage', 'pine', at(w, k), 1, 1);
      const animal = w.spawnTame(species, w.index(40 + k, 40, Z));
      (w.game.world.services.items as ItemCore).setOccupant(id, animal);
      return id;
    };
    const f = session('hillfolk', () => [], (w) => [cage(w, 0, 'sheep'), cage(w, 1, 'goat'), cage(w, 2, 'goat')]);
    const text = f.lines().join('\n');
    expect(text).toContain('1 pine cage of a sheep');
    expect(text).toContain('2 pine cages of goats');
  });

  it('a creature that still has an artifact is a row of its own, with it (T-1631)', () => {
    const f = session('hillfolk', (w) => [0, 1].map((k) => {
      const id = w.spawnItem('cage', 'pine', at(w, k), 1, 1);
      const captive = w.spawnCreature('gloam_captain', w.index(40 + k, 40, Z), 'hostile:gloam');
      const core = w.game.world.services.items as ItemCore;
      core.setOccupant(id, captive);
      if (k === 1) core.attachToCarrier(core.layArtifact({ type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Mirebrow' }, 2, at(w, 5), { road: 'captain', from: 'a goblin captain', how: 'taken' }), captive);
      return id;
    }), () => []);
    const text = f.lines().join('\n');
    expect(text).toMatch(/1 pine cage of a goblin captain +60/);
    expect(text).toMatch(/1 pine cage of a goblin captain wi/);
  });
});

describe('T-1316 the verdict reads the marks', () => {
  function offer() {
    return session('hillfolk', (w) => [w.spawnItem('figurine', 'granite', at(w, 0), 5, 1)], (w) => [w.spawnItem('cloth', 'wool_cloth', at(w, 2), 2, 1)]);
  }

  it('asks for goods with nothing marked, offers a gift with only ours, says short, fair, and an overpay', () => {
    const f = offer();
    expect(f.lines().join('\n')).toContain('Mark goods to trade');
    f.screen.setQuantity('fortress', f.depot[0]!, 2);
    expect(f.screen.verdict().text).toContain('[g] gives our 24 ☼ of goods as a gift');
    // Their cloth: 100 for 2, so 50 a unit; asked 55 with the margin. Our figurines are 12 a unit.
    f.screen.setQuantity('merchant', f.merchant[0]!, 1);
    expect(f.screen.verdict().text).toContain('Not enough. Add 31 ☼ of goods.');
    f.screen.setQuantity('fortress', f.depot[0]!, 5);
    expect(f.screen.verdict().text).toContain('A fair offer.');
    f.screen.setQuantity('merchant', f.merchant[0]!, 0);
    f.screen.setQuantity('merchant', f.merchant[0]!, 1);
    expect(f.screen.verdict().text).toBe('A fair offer.');
  });

  it('says by how much an offer overpays when one of our goods could stay', () => {
    const f = session('hillfolk', (w) => [w.spawnItem('figurine', 'granite', at(w, 0), 5, 1), w.spawnItem('ring', 'granite', at(w, 1), 5, 1)], (w) => [w.spawnItem('cloth', 'wool_cloth', at(w, 2), 2, 1)]);
    f.screen.setQuantity('merchant', f.merchant[0]!, 1);
    f.screen.setQuantity('fortress', f.depot[0]!, 5);
    f.screen.setQuantity('fortress', f.depot[1]!, 5);
    expect(f.screen.verdict().text).toBe('A fair offer, and 65 ☼ more than they ask: some of our goods could stay.');
  });

  it('keeps its marks when Esc hides it and the same screen shows again', () => {
    const f = offer();
    f.screen.setQuantity('fortress', f.depot[0]!, 3);
    expect(f.screen.key(press('Escape'))).toBe(true);
    expect(f.screen.quantity('fortress', f.depot[0]!)).toBe(3);
  });
});

describe('T-1313 the trade title shows reputation as a whole number', () => {
  it('reads "Reputation +2" for a standing of 1.528', () => {
    const f = session('hillfolk', () => [], () => [], 1.528);
    expect(f.lines()[1]).toMatch(/Reputation \+2 · Leaving in 3 days$/);
  });
});

describe('T-1316 the game keeps a hidden session\'s screen', () => {
  it('shows the same screen, its marks kept, when [t] asks for it again; a closed session drops it', async () => {
    const { Game } = await import('@app/game');
    const { loadContent } = await import('@content/loader');
    const { MockCanvas, mockCanvasFactory } = await import('../render/canvas-mock');
    const game = new Game({ canvas: new MockCanvas(), seed: 't1316-hide', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await game.start({ embark: 'default' });
    const reader = game.host.readers.of<TradeReader>('20') as { sessionOpen: () => boolean; depotItems: () => readonly number[] };
    const good = [...game.host.world.entities.with(C.Item)].find((id) => (game.host.world.entities.get(id, C.Item)?.count ?? 0) >= 3) as number;
    reader.depotItems = () => [good];
    let open = true;
    reader.sessionOpen = () => open;
    const stack = (game as unknown as { stack: unknown[] }).stack;
    game.render();
    const first = stack.at(-1) as TradeSessionScreen;
    expect(first).toBeInstanceOf(TradeSessionScreen);
    first.give.set(good, 3);
    game.handleKey(press('Escape'));
    game.render();
    expect(stack.at(-1)).not.toBe(first);
    game.fortress.ctx.submit({ type: 'TradeOpen', depotId: 0 });
    game.render();
    expect(stack.at(-1)).toBe(first);
    expect(first.give.get(good)).toBe(3);
    game.handleKey(press('Escape'));
    open = false;
    game.render();
    open = true;
    game.fortress.ctx.submit({ type: 'TradeOpen', depotId: 0 });
    game.render();
    expect(stack.at(-1)).not.toBe(first);
  });
});
