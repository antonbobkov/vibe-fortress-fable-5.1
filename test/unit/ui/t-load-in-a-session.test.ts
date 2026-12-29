/**
 * 24 § State: a load on a screen in use shows the game that was loaded: a trading session's screen, the stock's figures and
 * the map's selection are not those of the game before, though the clocks of both may read the same.
 */
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { saveGame } from '@app/game-save';
import { Game } from '@app/game';
import { nullCanvasFactory } from '@app/screenshot';
import { TICKS_PER_DAY } from '@core/constants';
import { ItemFlag } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { TradeSystem } from '@systems/trade';
import { noCompressor } from '@platform/compress';
import type { PanelContext } from '@ui/panels/context';
import type { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

const shell = (): Game => new Game({ canvas: nullCanvasFactory(1, 1), seed: 'load', registry, createCanvas: nullCanvasFactory, devicePixelRatio: 1, width: 1920, height: 1080 } as never);
const save = (w: TestWorld): Promise<Uint8Array> => saveGame(w.game, { kind: 'manual', compress: noCompressor });

describe('a load on a screen in use', () => {
  it('opens the trading session of the loaded game, not the one of the game before', async () => {
    const w = new TestWorld({ seed: 'load-session', world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
    const broker = w.spawnDwarf({ at: w.index(50, 14, 32) });
    w.step(1);
    const command = w.game.world.applyCommand.bind(w.game.world);
    command({ type: 'AssignTitle', dwarfId: broker, title: 'broker' });
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    command({ type: 'TradeOpen', depotId: depot });
    w.until(() => trade.reader().sessionOpen(), TICKS_PER_DAY);
    const before = await save(w);
    const good = w.spawnItem('cloth', 'flax_cloth', w.index(46, 12, 32), 3);
    w.game.world.services.items!.putIn(good, depot);
    w.game.world.services.items!.setFlag(good, ItemFlag.AtDepot, true);
    const after = await save(w);

    const game = shell();
    const onScreen = (): number => {
      game.render();
      const top = (game as unknown as { top(): unknown }).top() as TradeSessionScreen;
      return top.totals === undefined ? -1 : (top as unknown as { host: { readers: ReaderSet } }).host.readers.of<{ depotItems(): number[] }>('20').depotItems().length;
    };
    game.enterLoaded(await game.host.load(before));
    expect(onScreen()).toBe(0);
    game.enterLoaded(await game.host.load(after));
    expect(onScreen()).toBe(1);
  });

  it('counts the stock of the loaded game, and holds no tiles selected', async () => {
    const make = (logs: number): TestWorld => {
      const w = new TestWorld({ seed: `load-stock-${logs}`, world: 'flat-test', embark: 'none' });
      w.spawnDwarf({ at: w.index(50, 14, 32) });
      w.spawnItem('log', 'oak', w.index(46, 12, 32), logs);
      w.step(1);
      return w;
    };
    const [few, many] = [await save(make(3)), await save(make(7))];
    const game = shell();
    const ctx = (): PanelContext => ({ readers: game.host.readers, registry, strings }) as unknown as PanelContext;
    const wood = (): number[] => [game.fortress.stocks.totals(ctx()).totals.get('wood')?.count ?? 0, game.fortress.build.units(ctx(), 'log')];
    game.enterLoaded(await game.host.load(few));
    const [stock, toBuild] = wood();
    expect([stock, (toBuild as number) > 0]).toEqual([3, true]);
    const tick = game.host.readers.calendar.tick;
    game.fortress.selection = { a: { x: 4, y: 4, z: 32 }, b: { x: 6, y: 6, z: 32 } };
    game.enterLoaded(await game.host.load(many));
    expect(game.host.readers.calendar.tick).toBe(tick);
    expect(wood()[0]).toBe(7);
    expect(wood()[1]).toBeGreaterThan(toBuild as number);
    expect(game.fortress.selection).toBeNull();
  });
});
