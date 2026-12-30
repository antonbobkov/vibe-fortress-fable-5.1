/**
 * The hunt of 2026-12-29 in the panels: lists and picks left open while time runs (the labors, the goods picked for
 * the depot, the trade screen's marks), and Stocks' one key on a whole row.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C, ItemFlag } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { TradeReader } from '@systems/trade';
import { ArtifactTab } from '@ui/panels/stocks-artifacts';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { LaborManagerScreen } from '@ui/screens/labor_manager';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(120, 60, true);
const NAMES = ['Asa Forgehall', 'Bera Oakhand', 'Dagny Coalbeard', 'Eir Stonebrow', 'Finn Marblefoot'];

function hall(seed: string, child = false) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dwarves = NAMES.map((name, k) => w.spawnDwarf({ at: w.index(20 + k, 30, Z), name, ageYears: child && k === 1 ? 3 : 30 }));
  const sent: Command[] = [];
  const told: string[] = [];
  const focus: (EntityId | undefined)[] = [];
  const submit = (cmd: Command): void => { sent.push(cmd); w.game.world.applyCommand(cmd); };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit,
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
    laborManager: (open) => { focus.push(open.focus); },
  };
  const f = new FortressScreen(host, keymap, strings);
  const notice = f.notice.bind(f);
  f.notice = (text: string, ...rest: never[]) => { told.push(text); notice(text, ...rest); };
  const text = (): string => { const s = surface(120, 60); f.draw(s); return s.lines().join('\n'); };
  const keys = (...all: string[]): void => { for (const k of all) f.key(press(k)); };
  const dies = (id: EntityId): void => {
    killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), id, 'killed');
    w.step(1);
  };
  return { w, f, dwarves, sent, told, focus, submit, text, keys, dies };
}

describe('the labors, left open while a dwarf dies', () => {
  it('the quick panel: [a] and Enter are for the dwarf the cursor was put on', () => {
    const h = hall('panels-labors');
    h.f.openPanel('labors');
    h.keys('ArrowDown', 'ArrowDown');
    h.text();
    h.dies(h.dwarves[0] as EntityId);
    h.keys('a');
    expect(new Set(h.sent.map((c) => c['dwarfId']))).toEqual(new Set([h.dwarves[2]]));
    h.keys('Enter');
    expect(h.focus).toEqual([h.dwarves[2]]);
  });

  it('the labor manager: Enter sets the labor of the dwarf the cursor was put on', () => {
    const h = hall('panels-manager');
    const screen = new LaborManagerScreen({ readers: h.w.readers, registry: h.w.game.registry, strings, submit: h.submit, back: () => {} });
    const draw = (): void => screen.draw(surface(120, 60));
    draw();
    screen.key(press('ArrowDown'));
    screen.key(press('ArrowDown'));
    draw();
    h.dies(h.dwarves[1] as EntityId);
    screen.key(press('Enter'));
    expect(h.sent.at(-1)).toMatchObject({ type: 'SetLabor', dwarfId: h.dwarves[2] });
    draw();
    h.dies(h.dwarves[0] as EntityId);
    screen.key(press('t'));
    screen.key(press('1'));
    expect(new Set(h.sent.map((c) => c['dwarfId']))).toEqual(new Set([h.dwarves[2]]));
  });

  it('a column with a child in the hall is turned on and off again, and nothing is asked of the child', () => {
    const h = hall('panels-child', true);
    const { labors } = h.f;
    for (const on of [false, true]) {
      const commands = labors.toggleColumn(h.f.ctx, 'masonry');
      expect(commands.map((c) => c['dwarfId'])).toEqual(h.dwarves.filter((_, k) => k !== 1));
      expect(new Set(commands.map((c) => c['on']))).toEqual(new Set([on]));
      for (const c of commands) expect(h.w.game.world.applyCommand(c)).toEqual({ ok: true });
    }
    labors.selectedRow = 1;
    expect(labors.toggleRow(h.f.ctx)).toEqual([]);
  });
});

function goods(seed: string) {
  const h = hall(seed);
  const at = h.w.index(40, 30, Z);
  const chairs = [...Array.from({ length: 3 }, () => h.w.spawnItem('chair', 'pine', at, 1, 1)), ...Array.from({ length: 2 }, () => h.w.spawnItem('chair', 'willow', at, 1, 1))];
  const tables = [h.w.spawnItem('table', 'pine', at, 1, 1), h.w.spawnItem('table', 'pine', at, 1, 1)];
  h.w.step(1);
  const panel = h.f.stocks;
  h.f.openPanel('stocks');
  h.text();
  const to = (node: string): void => { for (let n = 0; n < 200 && panel.selectedNode(h.f.ctx) !== node; n += 1) panel.move(1, h.f.ctx); expect(panel.selectedNode(h.f.ctx)).toBe(node); };
  const flags = (id: EntityId): number => h.w.readers.entities.get(id, C.Item)?.flags ?? 0;
  return { ...h, chairs, tables, panel, to, flags };
}

describe('Stocks, one key on a whole row', () => {
  it('[f] on a category with one kind forbidden and one not forbids both, and again allows both', () => {
    const h = goods('panels-forbid-category');
    const chair = h.w.game.registry.table('items').index('chair');
    h.submit({ type: 'ForbidItem', typeId: chair, on: true });
    h.w.step(1);
    h.to('furniture');
    h.keys('f');
    for (const id of [...h.chairs, ...h.tables]) expect(h.flags(id) & ItemFlag.Forbidden).not.toBe(0);
    h.w.step(1);
    h.keys('f');
    for (const id of [...h.chairs, ...h.tables]) expect(h.flags(id) & ItemFlag.Forbidden).toBe(0);
  });

  it('[f] under a filter says how many units it forbade: all of the type, not those the filter shows', () => {
    const h = goods('panels-forbid-filter');
    h.panel.filter.value = 'willow';
    h.text();
    h.to('furniture/chair');
    h.keys('f');
    expect(h.chairs.filter((id) => (h.flags(id) & ItemFlag.Forbidden) !== 0)).toHaveLength(5);
    expect(h.told.at(-1)).toContain('5 units');
  });
});

describe('goods picked for the depot while time runs', () => {
  const pick = (seed: string) => {
    const h = goods(seed);
    const depot = h.w.build('trade_depot', h.w.index(50, 30, Z), 'granite');
    h.w.step(1);
    h.panel.startDepot(depot);
    h.f.openPanel('stocks');
    h.text();
    h.to('furniture');
    h.keys('Space');
    expect(h.panel.depotChosen.size).toBe(7);
    return { ...h, depot };
  };

  it('one stack forbidden and one used up meanwhile: the others go, and the count is of what goes', () => {
    const h = pick('panels-depot-pick');
    h.submit({ type: 'ForbidItem', itemId: h.chairs[0], on: true });
    const core = h.w.game.world.services.items as unknown as { destroy(id: EntityId): void };
    core.destroy(h.chairs[1] as EntityId);
    h.w.step(1);
    h.keys('t');
    const last = h.sent.at(-1) as Command;
    expect(last.type).toBe('MoveToDepot');
    expect(last['itemIds']).toHaveLength(5);
    expect(h.w.readers.of<TradeReader>('20').depotHauls(h.depot)).toBe(5);
    expect(h.told.at(-1)).toMatch(/^5 goods marked for/);
  });

  it('all of them forbidden meanwhile: it says that nothing goes', () => {
    const h = pick('panels-depot-none');
    for (const itemId of [...h.chairs, ...h.tables]) h.submit({ type: 'ForbidItem', itemId, on: true });
    const n = h.sent.length;
    h.keys('t');
    expect(h.sent).toHaveLength(n);
    expect(h.told.at(-1)).toContain('Nothing goes to the depot');
  });
});

describe('the trade screen, hidden while time runs', () => {
  function session(seed: string) {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.step(1);
    const chairs = [w.spawnItem('chair', 'pine', w.index(10, 10, Z), 1, 1), w.spawnItem('table', 'pine', w.index(10, 10, Z), 1, 1)];
    const wares = [w.spawnItem('bed', 'oak', w.index(20, 10, Z), 1, 1), w.spawnItem('door', 'oak', w.index(20, 10, Z), 1, 1)];
    const real = w.readers.of<TradeReader>('20');
    const items = w.readers.of<ItemsReader>('13');
    const trade = { ...real, activeCaravan: () => ({ civ: 'hillfolk', state: 'atDepot', daysRemaining: 3 }),
      merchantItems: () => wares.filter((id) => items.get(id) !== undefined), depotItems: () => chairs.filter((id) => items.get(id) !== undefined), depotHauls: () => 0 } as unknown as TradeReader;
    const readers = new Proxy(w.readers, { get: (target, key) => (key === 'of' ? (id: string) => (id === '20' ? trade : target.of(id)) : Reflect.get(target, key)) }) as ReaderSet;
    const sent: Command[] = [];
    const screen = new TradeSessionScreen({ readers, registry: w.game.registry, submit: (c) => { sent.push(c); }, commandTick: () => {}, back: () => {} });
    const lines = (): string[] => { const s = surface(140, 64); screen.draw(s); return s.lines(); };
    const gone = (id: EntityId): void => { (w.game.world.services.items as unknown as { destroy(id: EntityId): void }).destroy(id); };
    return { screen, sent, lines, gone, chairs, wares };
  }

  it('a good marked that is gone when it opens again is marked no more: [g] gives what is left', () => {
    const h = session('panels-trade-gone');
    h.lines();
    h.screen.setQuantity('merchant', h.wares[0] as EntityId, 1);
    h.screen.setQuantity('fortress', h.chairs[0] as EntityId, 1);
    h.screen.setQuantity('fortress', h.chairs[1] as EntityId, 1);
    h.gone(h.wares[0] as EntityId);
    h.gone(h.chairs[0] as EntityId);
    h.lines();
    expect([...h.screen.take.keys()]).toEqual([]);
    expect([...h.screen.give.keys()]).toEqual([h.chairs[1]]);
    h.screen.key(press('g'));
    expect(h.sent).toEqual([{ type: 'TradeOffer', give: [{ itemId: h.chairs[1], count: 1 }], take: [] }]);
  });

  it('a mark by [a] or by a click clears the line that said why the last key sent nothing', () => {
    const h = session('panels-trade-notice');
    h.lines();
    h.screen.key(press('Enter'));
    const why = h.screen.notice;
    expect(why).not.toBeNull();
    h.screen.key(press('a'));
    expect(h.screen.notice).toBeNull();
    h.screen.key(press('Home'));
    h.screen.key(press('Enter'));
    expect(h.screen.notice).toBe(why);
    const lines = h.lines();
    const row = lines.findIndex((l) => l.includes('[+]'));
    h.screen.pointerDown({ col: (lines[row] as string).indexOf('[+]') + 1, row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    expect(h.screen.notice).toBeNull();
  });

  it('a click on [+] chooses its row, so [a] all after it marks that good and not another', () => {
    const h = session('panels-trade-focus');
    const lines = h.lines();
    const rows = lines.flatMap((l, row) => (l.includes('[+]') ? [row] : []));
    const row = rows[1] as number;
    h.screen.pointerDown({ col: (lines[row] as string).lastIndexOf('[+]') + 1, row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    expect([...h.screen.give.keys()]).toHaveLength(1);
    h.lines();
    h.screen.key(press('Home'));
    expect([...h.screen.give.values()].reduce((a, b) => a + b, 0)).toBe(0);
    h.screen.key(press('a'));
    expect(h.screen.take.size).toBe(0);
    expect([...h.screen.give.values()]).toEqual([1]);
  });
});

describe('the orders, while one of them is done', () => {
  const RECIPES = ['make_door_wood', 'make_table_wood', 'make_chair_wood'];
  function orders(seed: string) {
    const h = hall(seed);
    const shop = h.w.build('carpenter', h.w.index(15, 15, Z));
    h.w.step(1);
    for (const recipeId of RECIPES) h.submit({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId, mode: 'once', threshold: 0, remaining: 2, priority: 5 } });
    h.submit({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'make_bed', mode: 'once', threshold: 0, remaining: 2, priority: 5 } });
    h.w.step(1);
    /** The order of a recipe is done, and off its queue. */
    const done = (recipeId: string): void => {
      const at = h.f.orders.entries(h.f.ctx, 0).find((e) => h.f.orders.reader(h.f.ctx)?.recipe(e.order.recipe)?.id === recipeId);
      h.w.game.world.applyCommand({ type: 'RemoveWorkOrder', workshopId: at?.workshopId ?? 0, index: at?.index ?? -1 });
      h.w.step(1);
    };
    const chosen = (): string | undefined => h.f.orders.selectedRecipe(h.f.ctx)?.id;
    return { ...h, shop, done, chosen };
  }

  it('the material list of an order closes with it, and Enter gives the next order no material', () => {
    const h = orders('panels-order-material');
    h.f.openPanel('orders');
    h.text();
    expect(h.chosen()).toBe('make_bed');
    h.keys('f');
    expect(h.f.orders.materialOpen).toBe(true);
    h.keys('ArrowDown');
    h.done('make_bed');
    h.sent.length = 0;
    h.keys('Enter');
    expect(h.sent).toEqual([]);
    expect(h.f.orders.materialOpen).toBe(false);
    expect(h.told.at(-1)).toContain('That order is done');
    // Drawn, it closes too.
    h.keys('f');
    expect(h.f.orders.materialOpen).toBe(true);
    h.done(RECIPES[0] as string);
    expect(h.text()).not.toContain('Material for');
    expect(h.f.orders.materialOpen).toBe(false);
  });

  it('Orders waiting in Jobs: the cursor keeps its order when the one before it is done', () => {
    const h = orders('panels-jobs-waiting');
    h.f.openPanel('jobs');
    h.keys('Tab', 'ArrowDown');
    h.text();
    h.done('make_bed');
    h.keys('Enter');
    expect(h.f.ui.panel).toBe('orders');
    expect(h.chosen()).toBe(RECIPES[0]);
  });

  it('Orders waiting in Jobs lists the whole fortress after a workshop\'s own orders were shown, and Enter opens the one at the cursor', () => {
    const h = orders('panels-jobs-workshop');
    h.f.orders.workshopAction(h.f.ctx, h.shop, 'orders', () => {});
    h.text();
    expect(h.chosen()).toBe('make_bed');
    h.f.openPanel('jobs');
    expect(h.text()).toContain('Orders waiting (4)');
    const list = h.f.orders.waiting(h.f.ctx);
    const at = list.findIndex((o) => o.text.includes('able'));
    h.keys('Tab', ...Array.from({ length: at }, () => 'ArrowDown'), 'Enter');
    expect(h.chosen()).toBe('make_table_wood');
  });
});

describe('the pasture picker, left open while time runs', () => {
  function pastures(seed: string) {
    const h = hall(seed);
    const zone = (y: number): EntityId => {
      const tiles = Array.from({ length: 64 }, (_, k) => h.w.index(4 + (k % 32), y + Math.floor(k / 32), Z));
      for (const tile of tiles) h.w.map.setFlag(tile, TileFlag.Grass, true);
      return h.w.zone('pasture', tiles);
    };
    const zones = [zone(4), zone(10), zone(16)];
    const cows = [0, 1, 2].map((k) => h.w.spawnTame('cow', h.w.index(40 + k, 40, Z)));
    h.f.openPanel('animals');
    h.f.animals.list.selected = h.f.animals.groups(h.f.ctx).findIndex((ids) => ids.includes(cows[0] as EntityId));
    h.keys('p');
    return { ...h, zones, cows };
  }

  it('a pasture taken away above the one at the cursor: Enter is for the one it was put on', () => {
    const h = pastures('panels-pasture-gone');
    h.keys('ArrowDown', 'ArrowDown');
    h.text();
    h.submit({ type: 'RemoveZone', zoneId: h.zones[0] as EntityId });
    h.w.step(1);
    h.sent.length = 0;
    h.keys('Enter');
    expect(h.sent.map((c) => [c.type, c['zoneId']])).toEqual(h.cows.map(() => ['AssignPasture', h.zones[1]]));
  });

  it('a cow that dies meanwhile is neither sent nor counted, and the picker stays for the others', () => {
    const h = pastures('panels-pasture-dead');
    expect(h.text()).toContain('Pasture for 3 cows');
    h.keys('ArrowDown');
    h.dies(h.cows[0] as EntityId);
    expect(h.text()).toContain('Pasture for 2 cows');
    h.sent.length = 0;
    h.keys('Enter');
    expect(h.sent.map((c) => c['animalId'])).toEqual(h.cows.slice(1));
    expect(h.told.at(-1)).toMatch(/^2 cows to Pasture #1/);
  });

  it('an animal whose mark for slaughter is taken off goes back to its pasture', () => {
    const h = pastures('panels-pasture-back');
    h.keys('ArrowDown', 'Enter');
    const pasture = (): (number | undefined)[] => h.cows.map((id) => h.w.game.world.entities.get(id, C.Tame)?.pastureId);
    expect(new Set(pasture())).toEqual(new Set([h.zones[0]]));
    const mark = { ...press('s'), shift: true };
    const row = (): void => { h.f.animals.list.selected = h.f.animals.groups(h.f.ctx).findIndex((ids) => ids.includes(h.cows[0] as EntityId)); };
    row();
    h.f.key(mark);
    h.keys('3', 'Enter');
    expect(new Set(pasture())).toEqual(new Set([0]));
    row();
    h.f.key(mark);
    expect(h.cows.map((id) => h.w.game.world.entities.get(id, C.Tame)?.slaughter)).toEqual([false, false, false]);
    expect(new Set(pasture())).toEqual(new Set([h.zones[0]]));
  });
});

describe('goods that cannot go to the depot, among those that can', () => {
  it('a rectangle with a forbidden stone in it: [t] sends the rest', () => {
    const h = hall('panels-rectangle');
    h.w.build('trade_depot', h.w.index(50, 30, Z), 'granite');
    const rings = [0, 1, 2].map((k) => h.w.spawnItem('ring', 'gold', h.w.index(30 + k, 34, Z), 1, 1));
    const stone = h.w.spawnItem('raw_stone', 'granite', h.w.index(31, 35, Z), 1, 1);
    const bar = h.w.spawnItem('ring', 'silver', h.w.index(32, 35, Z), 1, 1);
    h.submit({ type: 'ForbidItem', itemId: stone, on: true });
    h.sent.length = 0;
    h.f.selection = { a: { x: 30, y: 34, z: Z }, b: { x: 33, y: 35, z: Z } };
    h.keys('t');
    h.w.step(1);
    expect(h.sent).toEqual([{ type: 'MoveToDepot', itemIds: [...rings, bar] }]);
    const jobs = h.w.readers.of<JobsReader>('11').list().filter((j) => j.key.startsWith('depot:'));
    expect(jobs).toHaveLength(4);
  });

  it('a request that a people no longer grants does not hold up the others', () => {
    const h = hall('panels-requests');
    const trade = h.w.readers.of<TradeReader>('20');
    const ask = (entries: { itemType: string; material?: string; priority: 1 | 2 | 3 }[]): void => h.submit({ type: 'SetRequests', civ: 'mountainhome', entries });
    h.w.game.world.fortress.reputation.mountainhome = 80;
    ask([{ itemType: 'bar', material: 'deepsilver', priority: 1 }]);
    h.w.game.world.fortress.reputation.mountainhome = 60;
    ask([...trade.requests('mountainhome'), { itemType: 'anvil', priority: 1 }]);
    expect(trade.requests('mountainhome').map((r) => r.itemType)).toEqual(['bar', 'anvil']);
    ask([{ itemType: 'anvil', priority: 1 }]);
    // Taken off, it is not to be had again.
    ask([{ itemType: 'anvil', priority: 1 }, { itemType: 'bar', material: 'deepsilver', priority: 1 }]);
    expect(trade.requests('mountainhome').map((r) => r.itemType)).toEqual(['anvil']);
  });
});

describe('the artifacts in Stocks, while they change hands', () => {
  it('the cursor keeps its artifact when another is taken up and goes to the top', () => {
    const h = hall('panels-artifacts');
    const items = h.w.readers.of<ItemsReader>('13');
    const ids = [0, 1, 2].map((k) => h.w.spawnItem('axe', 'iron', h.w.index(30 + k, 30, Z), 1, 1));
    const records = ids.map((itemId, k) => ({ itemId, name: ['Ashbite', 'Brightedge', 'Coldmark'][k], held: true, had: true }));
    (items as unknown as { artifactList: () => unknown }).artifactList = () => records;
    const looked: EntityId[] = [];
    const ctx = Object.assign(Object.create(h.f.ctx) as typeof h.f.ctx, { inspectItem: (id: EntityId) => { looked.push(id); } });
    const tab = new ArtifactTab();
    tab.setTab(1);
    tab.move(1, ctx);
    tab.look(ctx);
    // One made since stands before them by its strength; the cursor's is still the one meant.
    const strength = items.artifactParts.bind(items);
    (items as unknown as { artifactParts: (id: EntityId) => unknown }).artifactParts = (id) => (id === ids[2] ? { strength: 900 } : strength(id));
    tab.look(ctx);
    expect(looked).toEqual([ids[1], ids[1]]);
  });
});
