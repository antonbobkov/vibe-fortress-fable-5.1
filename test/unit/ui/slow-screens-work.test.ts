/**
 * Slow screens (reports/audits/2026-12-25-slow-screens.md): in a hall of fifty dwarves a key in "Add
 * order" took a tenth of a second, and Jobs, Build and Mood took more of a running frame than the map,
 * because every row drawn asked the whole hall the same thing again. Each test counts what a key and
 * its frame ask, not the milliseconds, so the machine's speed does not matter.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader, ThoughtView } from '@systems/morale';
import type { WorkshopsReader } from '@systems/workshops';
import { drawBuildPanel } from '@ui/panels/build';
import { categoryIcon, matchIcon } from '@ui/panels/building';
import { whileWorldStands } from '@ui/panels/context';
import { drawMoodPanel } from '@ui/panels/mood';
import { drawOrdersPanel, drawWorkshopPanel } from '@ui/panels/orders';
import { fitName } from '@ui/panels/units';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { wrapHang } from '@ui/widgets/label';
import { byWords, sortByWords } from '@ui/words-order';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const RECT = { col: 0, row: 0, cols: 40, rows: 60 };

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = { stamp: 'one' };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c), speed: () => 0,
    setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(140, 64, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, worldStamp: () => world.stamp,
  };
  return { w, world, screen: new FortressScreen(host, keymap, strings) };
}

describe('a panel keeps what it found while the world stands', () => {
  it('works a thing out once for a stamp, and again for the next; without a stamp every time', () => {
    const { w } = setup('stands');
    const make = vi.fn(() => undefined);
    const at = (stamp: string) => ({ readers: w.readers, worldStamp: () => stamp });
    for (const stamp of ['1:0', '1:0', '1:1', '2:1', '2:1']) whileWorldStands(at(stamp), 'a', make);
    expect(make).toHaveBeenCalledTimes(3);
    whileWorldStands(at('2:1'), 'b', make);
    expect(make).toHaveBeenCalledTimes(4);
    for (let k = 0; k < 2; k += 1) whileWorldStands({ readers: w.readers }, 'a', make);
    expect(make).toHaveBeenCalledTimes(6);
  });
});

describe('Add order', () => {
  it('a letter and its frame ask each workshop about each recipe once, and count the food once', () => {
    const { w, world, screen } = setup('add-order');
    for (const [k, type] of ['kitchen', 'still', 'mason', 'mason', 'forge'].entries()) w.build(type, w.index(10 + k * 4, 10, Z), 'granite');
    w.spawnDwarf({ at: w.index(8, 8, Z), name: 'Ketil Ironvein', ageYears: 30 });
    w.step(1);
    const reader = w.readers.of<WorkshopsReader>('12');
    const items = w.readers.of<ItemsReader>('13');
    const asked: string[] = [];
    const runs = reader.isRunnable.bind(reader);
    (reader as { isRunnable: WorkshopsReader['isRunnable'] }).isRunnable = (id, at, of) => { asked.push(`${id}@${at}`); return runs(id, at, of); };
    let fed = 0;
    const available = items.countAvailable.bind(items);
    (items as { countAvailable: ItemsReader['countAvailable'] }).countAvailable = (filter) => { if (filter.edible === true) fed += 1; return available(filter); };
    const ctx = screen.ctx;
    const draw = (): string[] => { const s = surface(RECT.cols, RECT.rows); drawOrdersPanel(s, RECT, screen.orders, ctx); return s.lines(); };
    screen.orders.openPicker(ctx);
    draw();
    for (const key of ['e', 'r', 'ArrowDown', 'Backspace']) {
      world.stamp = `key ${key}`;
      asked.length = 0;
      fed = 0;
      screen.orders.pickerKey(ctx, press(key));
      const kept = draw();
      expect(asked.length).toBeGreaterThan(0);
      expect(new Set(asked).size).toBe(asked.length);
      expect(fed).toBeLessThanOrEqual(1);
      // What was kept is what the world says: worked out afresh, the panel reads the same.
      world.stamp = `again ${key}`;
      expect(draw()).toEqual(kept);
    }
  });
});

describe('a workshop\'s panel', () => {
  it('works out where a missing input comes from once for each recipe, however often its row is measured', () => {
    const { w, screen } = setup('workshop-notes');
    const id = w.build('kitchen', w.index(10, 10, Z), 'granite');
    w.step(1);
    const steps: string[] = [];
    const told = new Proxy(strings, { get: (target, key) => {
      const own = Reflect.get(target, key) as unknown;
      if (typeof own !== 'function') return own;
      return (...args: unknown[]): unknown => {
        if (key === 'get' && /^ui\.orders\.pick\.no_input_(make|from)$/.test(String(args[0]))) steps.push(JSON.stringify(args));
        return (own as (...a: unknown[]) => unknown).apply(target, args);
      };
    } });
    const ctx = new Proxy(screen.ctx, { get: (target, key) => (key === 'strings' ? told : Reflect.get(target, key) as unknown) });
    const draw = (): string[] => { const s = surface(RECT.cols, RECT.rows); drawWorkshopPanel(s, RECT, id, screen.orders, ctx); return s.lines(); };
    const first = draw();
    const recipes = w.readers.of<WorkshopsReader>('12').recipesFor('kitchen').length;
    expect(steps.length).toBeGreaterThan(1);
    expect(steps.length).toBeLessThanOrEqual(recipes);
    steps.length = 0;
    expect(draw()).toEqual(first);
    expect(steps).toEqual([]);
  });
});

describe('Build', () => {
  it('a frame of a category lists the building types once, not once a row', () => {
    const { w, world, screen } = setup('build-rows');
    w.step(1);
    const reader = w.readers.of<BuildingsReader>('14');
    const types = vi.spyOn(reader, 'types');
    screen.build.choose('w');
    const ctx = screen.ctx;
    const draw = (): number => { types.mockClear(); world.stamp += '+'; drawBuildPanel(surface(RECT.cols, RECT.rows), RECT, screen.build, ctx); return types.mock.calls.length; };
    const rows = screen.build.rows(ctx).length;
    expect(rows).toBeGreaterThan(10);
    expect(draw()).toBeLessThan(5);
  });
});

describe('Mood', () => {
  it('a key and its frame read each dwarf\'s thoughts once', () => {
    const { w, world, screen } = setup('mood-once');
    const ids: EntityId[] = Array.from({ length: 30 }, (_, k) => w.spawnDwarf({ at: w.index(10 + (k % 15), 10 + Math.floor(k / 15), Z), name: `Dwarf${String.fromCharCode(97 + (k % 26))} Ironvein`, ageYears: 30 }));
    w.step(1);
    const thought = (text: string, value: number): ThoughtView => ({ id: text, text, value, remainingHours: null });
    const morale = w.readers.of<MoraleReader>('15');
    const thoughts = vi.spyOn(morale, 'thoughts').mockImplementation((id) => [thought('Had a chat.', 3), ...(ids.indexOf(id) % 2 === 0 ? [thought('I am tired.', -3)] : [])]);
    const ctx = screen.ctx;
    const draw = (): void => drawMoodPanel(surface(RECT.cols, RECT.rows), RECT, screen.mood, ctx);
    draw();
    world.stamp = 'two';
    thoughts.mockClear();
    screen.mood.move(1, ctx);
    draw();
    expect(thoughts).toHaveBeenCalledTimes(ids.length);
  });
});

describe('the lists\' own work', () => {
  it('a sort by words makes no collator a pair, and orders as before', () => {
    const names = ['Éclair', 'zinc bar', 'Anvil', 'anvil', "mason's block", 'Masonry', 'eel', 'Bed', 'bed frame', 'ale'];
    const before = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    for (const a of names) for (const b of names) expect(Math.sign(byWords(a, b))).toBe(Math.sign(a.localeCompare(b, 'en', { sensitivity: 'base' })));
    const compare = vi.spyOn(String.prototype, 'localeCompare');
    const sorted = sortByWords(names, (n) => n);
    const calls = compare.mock.calls.length;
    compare.mockRestore();
    expect(sorted).toEqual(before);
    expect(calls).toBe(0);
  });

  it('a list of names shortened to fit is read through once, whatever its rows', () => {
    const list = Array.from({ length: 60 }, (_, k) => `${['Ketil', 'Kari', 'Orm'][k % 3] as string} Ironvein${k < 6 ? '' : String.fromCharCode(97 + (k % 26), 97 + Math.floor(k / 26))}`);
    let read = 0;
    const names = new Proxy(list, { get: (target, key, self) => { if (typeof key === 'string' && /^\d+$/.test(key)) read += 1; return Reflect.get(target, key, self) as unknown; } });
    const shown = list.map((name) => fitName(name, 13, names));
    expect(read).toBeLessThanOrEqual(list.length);
    // Ketil and Kari shorten alike, so their names are cut whole; Orm's is his own.
    expect(shown.slice(0, 3)).toEqual(['Ketil Ironve»', 'Kari Ironvein', 'Orm Ironvein']);
    expect(fitName('Ketil Ironvein', 12, ['Ketil Ironvein', 'Orm Ironvein'])).toBe('K. Ironvein');
    expect(fitName('Ketil Ironvein', 12, ['Ketil Ironvein', 'Kari Ironvein', 'Ketil Ironvein'])).toBe('Ketil Ironv»');
  });

  it('a wrapped line is wrapped once, and a caller may change its own copy', () => {
    const text = 'Helps: a coffin [b > Furniture] in a tomb zone [z] for each body';
    const first = wrapHang(text, 21, 2);
    expect(first).toEqual(['Helps: a coffin [b >', '  Furniture] in a', '  tomb zone [z] for', '  each body']);
    first[0] = 'mine';
    const split = vi.spyOn(String.prototype, 'split');
    const second = wrapHang(text, 21, 2);
    const calls = split.mock.calls.length;
    split.mockRestore();
    expect(calls).toBe(0);
    expect(second[0]).toBe('Helps: a coffin [b >');
    expect(wrapHang(text, 40, 2)[0]).toBe('Helps: a coffin [b > Furniture] in a');
  });

  it('a category\'s and an input\'s picture are looked up in the items table once', () => {
    const { w } = setup('icons');
    let tables = 0;
    const real = w.game.registry;
    const registry = new Proxy(real, { get: (target, key) => (key === 'table' ? (name: string) => { tables += 1; return real.table(name); } : Reflect.get(target, key) as unknown) });
    const look = () => [categoryIcon(registry, 'food'), matchIcon(registry, 'fuel'), matchIcon(registry, 'log')];
    const icons = look();
    expect(tables).toBeGreaterThan(0);
    tables = 0;
    expect(look()).toEqual(icons);
    expect(tables).toBe(0);
  });

  it('one item asked for by its id is looked at alone, not among all the items', () => {
    const { w } = setup('one-item');
    const at = w.index(10, 10, Z);
    const arrows = Array.from({ length: 40 }, () => w.spawnItem('arrow', 'pine', at, 3));
    const items = w.readers.of<ItemsReader>('13');
    const every = vi.spyOn(w.game.world.entities, 'with');
    expect(items.countAvailable({ itemId: arrows[7] as EntityId })).toBe(3);
    expect(items.countAvailable({ itemId: 999_999 })).toBe(0);
    expect(every.mock.calls.filter(([type]) => type === C.Item)).toEqual([]);
    expect(items.countAvailable({ minQuality: 0 })).toBeGreaterThanOrEqual(120);
  });
});
