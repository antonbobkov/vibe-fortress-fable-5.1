/** T-1613: small lines of play-test 40: the melt question, the depot's peoples, the raw stone, ice and blocks, the food alert, the frozen mere, the made artifact, the squad's name; T-1614: the year's standing in one line. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C, ItemFlag, type WorkOrder } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { FLUID_FROZEN_BIT, TileFlag } from '@core/map3d';
import type { ItemsReader } from '@systems/items';
import type { TradeSystem } from '@systems/trade';
import { STANDING_DAY } from '@systems/trade/constants';
import type { WorkshopsReader } from '@systems/workshops';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { drinkWords, lowStocks, type FoodTold } from '@ui/drink-low';
import { inspirationParams } from '@ui/inspiration';
import { tradeBlocked } from '@ui/messages';
import type { PanelContext } from '@ui/panels/context';
import { StocksPanel } from '@ui/panels/stocks';
import { stockEntries } from '@ui/stock-bar';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const world = (seed: string, startTick = 2 * TICKS_PER_DAY): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
const env = (w: TestWorld) => ({ readers: w.readers, registry: w.game.registry, strings });

describe('T-1613 Stocks, melt', () => {
  function axes(n: number) {
    const w = world(`t1613-melt-${n}`);
    const ids = Array.from({ length: n }, () => w.spawnItem('axe', 'iron', w.index(30, 30, Z)));
    const asked: Record<string, unknown>[] = []; const notes: string[] = []; const sent: Command[] = [];
    const ctx = { ...env(w), submit: (c: Command) => sent.push(c), notice: (text: string) => notes.push(text),
      confirm: (_id: string, params: Record<string, unknown>, run: () => void) => { asked.push(params); run(); } } as unknown as PanelContext;
    const panel = new StocksPanel();
    const rows: string[] = [];
    const walk = (nodes: Readonly<ReturnType<StocksPanel['visibleForest']>>): void => { for (const node of nodes) { rows.push(node.id); panel.tree.expanded.add(node.id); walk(node.children); } };
    walk(panel.visibleForest(ctx));
    panel.tree.selected = rows.indexOf('tool/axe');
    const own = (id: number): void => { const it = w.game.world.entities.get(id, C.Item)!; w.game.world.entities.add(id, C.Item, { ...it, flags: it.flags | ItemFlag.Owned }); };
    return { ids, asked, notes, sent, own, melt: () => panel.flag(ctx, 'MeltItem') };
  }

  it('counts the free units and marks them alone; with none free it asks nothing and says why', () => {
    const f = axes(3);
    f.own(f.ids[0]!);
    f.melt();
    expect(f.asked).toMatchObject([{ n: 2 }]);
    expect(f.sent.map((c) => c['itemId'])).toEqual(f.ids.slice(1));
    const g = axes(2);
    g.ids.forEach(g.own);
    g.melt();
    expect([g.asked, g.sent]).toEqual([[], []]);
    expect(g.notes).toEqual(['None of these can be melted now: 2 owned.']);
  });
});

describe('T-1613 the depot names the peoples that stay away', () => {
  it('until a year, or while the standing is too low', () => {
    const w = world('t1613-depot');
    const depot = w.build('trade_depot', w.index(40, 40, Z), 'granite');
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    const line = (): string => tradeBlocked(env(w), depot)!;
    expect(line()).toMatch(/^No caravan is at the depot\. Caravans come: .*Wildwood in autumn/);
    (trade as unknown as { scheduleState: Record<string, { banUntilYear: number }> }).scheduleState['wildwood']!.banUntilYear = 3;
    expect(line()).toMatch(/Caravans come: Hillfolk in \w+, Mountainhome in \w+\. The Wildwood stay away until Year 4\.$/);
    w.game.world.fortress.reputation['wildwood'] = -100;
    expect(line()).toMatch(/The Wildwood stay away while our standing with them is this low\.$/);
  });
});

describe('T-1613 stone', () => {
  it('the stock bar counts raw stone alone, and ice fills no order for blocks', () => {
    const w = world('t1613-stone');
    w.spawnItem('raw_stone', 'granite', w.index(30, 30, Z), 4);
    w.spawnItem('stone_block', 'ice', w.index(31, 30, Z), 28);
    w.spawnItem('stone_block', 'granite', w.index(32, 30, Z), 2);
    expect(stockEntries(w.readers, w.game.registry, strings).find((e) => e.key === 'stone')).toMatchObject({ word: 'Rock', n: 4 });
    const recipe = w.game.registry.table('recipes').index('make_stone_block');
    const order = { recipe, mode: 'maintain', threshold: 12, remaining: 0 } as unknown as WorkOrder;
    expect(w.readers.of<WorkshopsReader>('12').orderStock(order)).toBe(2);
  });
});

describe('T-1613 the food a standing order eats', () => {
  it('is told once, again when half of it is gone, and anew after plenty or a season; the telling is saved', () => {
    const w = world('t1613-food');
    for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(10 + k, 10, Z) });
    const still = w.build('still', w.index(30, 30, Z), 'granite');
    const type = w.game.registry.table('items').index('plant_food');
    const count = (n: number): void => {
      for (const id of [...w.readers.of<ItemsReader>('13').ofTypes([type])]) w.items.destroy(id, 'eaten');
      w.spawnItem('plant_food', 'sweetroot', w.index(40, 40, Z), n);
      w.step(1);
    };
    count(40);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'maintain', threshold: 220 } })).toMatchObject({ ok: true });
    w.step(1);
    const log = new AnnouncementLog(strings, w.game.registry);
    let ui: { foodTold: FoodTold | null } = defaultUiState(Z);
    const told = (day: number): boolean => log.foodOrderAlert(w.readers, day * TICKS_PER_DAY, ui) !== null;
    expect([told(3), told(4), told(5)]).toEqual([true, false, false]);
    const loaded = defaultUiState(Z);
    fromSaved(loaded, toSaved(ui as ReturnType<typeof defaultUiState>, []));
    ui = loaded;
    count(21);
    expect(told(6)).toBe(false);
    count(20);
    expect([told(7), told(8)]).toEqual([true, false]);
    // Seven dwarves eat 49 a season: twice that is plenty, and what runs low after it is news.
    count(98);
    expect(told(9)).toBe(false);
    count(40);
    expect([told(10), told(11), told(10 + DAYS_PER_SEASON)]).toEqual([true, false, true]);
  });
});

describe('T-1613 words', () => {
  it('no drink and a frozen mere: the line says that ice is no drink', () => {
    const w = world('t1613-frozen');
    for (let k = 0; k < 4; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
    w.step(1);
    const words = (): string => drinkWords(env(w), lowStocks(w.readers).drink!).text;
    expect(words()).toMatch(/^There is no drink left for 4 dwarves, and no water in reach\. /);
    const tile = w.index(30, 30, Z);
    w.map.fluid[tile] = 7 | FLUID_FROZEN_BIT;
    w.map.setFlag(tile, TileFlag.Discovered, true);
    expect(words()).toMatch(/^There is no drink left for 4 dwarves, and no water in reach: what lies outside is frozen, and cut ice makes no drink\. /);
  });

  it('an artifact is "a masterwork bronze helm"', () => {
    const w = world('t1613-artifact');
    const maker = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Dain Pinehammer' });
    const helm = w.spawnItem('helm', 'bronze', w.index(21, 20, Z));
    const params = inspirationParams(env(w), { type: 'ArtifactMade', itemId: helm, makerId: maker, quality: 5 });
    expect(strings.get('announce.artifact.made', { ...params, name: 'Goldtongue', lines: '' })).toBe('Dain Pinehammer has made Goldtongue, a masterwork bronze helm. ');
  });

  it('a squad\'s name takes either number', () => {
    expect(strings.get('announce.squad_gave_ground', { squad: 'The Cold Bolts', foe: 'a troll', help: '' })).toMatch(/^The Cold Bolts had to give ground: a troll strikes/);
  });
});

describe('T-1614 the year\'s standing', () => {
  it('fades at the turn of the year in silence, and one line tells it on a day of its own', () => {
    const w = world('t1614-standing', TICKS_PER_YEAR - 5);
    Object.assign(w.game.world.fortress.reputation, { hillfolk: 12, mountainhome: 8, wildwood: -30 });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    w.step(10);
    const drift = w.events('ReputationChanged').filter((e) => e['reason'] === 'yearly_drift');
    expect(drift.length).toBe(3);
    for (const e of drift) expect(log.announce(e, w.readers, w.tick)).toBeNull();
    expect(w.events('StandingFaded')).toEqual([]);
    w.step((STANDING_DAY - 1) * TICKS_PER_DAY);
    const faded = w.events('StandingFaded');
    expect(faded).toHaveLength(1);
    expect(lineText(log.announce(faded[0]!, w.readers, w.tick)!.line, strings)).toBe('Our standing with the Hillfolk and the Mountainhome has faded a little: a year has gone by.');
  });
});
