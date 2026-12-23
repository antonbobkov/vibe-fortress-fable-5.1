/**
 * A skull, like the other hard parts of a body, is shown as bone, never as a textile: in Look's item
 * view, the Stocks tree and a container's `Holds:` lines (`ui-screens/panels.md` § Stocks). What a
 * stockpile takes and what a merchant pays keep 13's category (`textile/skull`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { CATEGORY_TREE, categoryUnder, STOCKPILE_PRESETS, type ItemsReader } from '@systems/items';
import { preferencePercent } from '@systems/trade/valuation';
import { itemSummary } from '@ui/panels/look';
import { stockIcon } from '@ui/panels/stocks';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { stocksCategory, treeCategory } from '@ui/stock-category';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, registry, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup() {
  const w = new TestWorld({ seed: 'skull-no-textile', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => w.submit(cmd), speed: () => 0, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => computeLayout(120, 60, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const skull = w.spawnItem('skull', 'bone', w.index(30, 30, z));
  w.game.world.services.items?.setName?.(skull, 'Hrolf Notchbrow');
  w.spawnItem('bone_pile', 'bone', w.index(31, 30, z));
  w.spawnItem('cloth', 'flax_cloth', w.index(32, 30, z));
  const load = w.spawnItem('soil_load', 'clay', w.index(33, 30, z));
  w.step(1);
  return { w, f: new FortressScreen(host, keymap, strings), skull, load };
}

describe('a skull is no textile', () => {
  it('Look calls it bone, and a load of soil soil', () => {
    const { w, skull, load } = setup();
    expect(itemSummary(w.readers, strings, skull)).toMatch(/^Bone · /);
    expect(itemSummary(w.readers, strings, load)).toMatch(/^Soil · /);
  });

  it('Stocks files bones and skulls under a bone row after textile, with their own picture', () => {
    const { f } = setup();
    const forest = f.stocks.visibleForest(f.ctx);
    expect(forest.map((n) => n.id)).toEqual(['soil', 'textile', 'bone']);
    expect(forest[1]?.children.map((n) => n.name)).toEqual(['cloth']);
    expect(forest[2]?.children.map((n) => n.name)).toEqual(['skull', 'bones']);
    expect(f.stocks.totals(f.ctx).totals.get('bone')?.count).toBe(2);
    expect(stockIcon(f.ctx, 'bone')?.sprite).toBe('item-cat:textile/bone');
    expect(stockIcon(f.ctx, 'bone/skull')?.sprite).toBe('item-cat:textile/skull');
    for (const node of CATEGORY_TREE) expect(treeCategory(stocksCategory(node)), node).toBe(node);
  });

  it('a bog body is shown with the skulls, and kept out of a refuse pile as before', () => {
    const { w, f } = setup();
    const body = w.spawnItem('bog_body', 'bone', w.index(34, 30, z));
    w.step(1);
    expect(itemSummary(w.readers, strings, body)).toMatch(/^Bone · /);
    expect(f.stocks.visibleForest(f.ctx).at(-1)?.children.map((n) => n.name)).toEqual(['skull', 'bog body', 'bones']);
    expect(stockIcon(f.ctx, 'bone/bog body')?.sprite).toBe('item-cat:refuse/bog_body');
    expect(w.readers.of<ItemsReader>('13').itemCategory(body)).toBe('refuse/bog_body');
  });

  it('stockpiles and merchants judge it as before', () => {
    const { w, skull } = setup();
    const category = w.readers.of<ItemsReader>('13').itemCategory(skull);
    expect(category).toBe('textile/skull');
    const takes = (preset: string): boolean => (STOCKPILE_PRESETS[preset]?.categories ?? []).some((node) => categoryUnder(category, node));
    expect(Object.keys(STOCKPILE_PRESETS).filter(takes)).toEqual(['cloth_and_leather', 'everything']);
    // `caravan-goods.md` § Preferences: the Wildwood pays 60 for anything of bone.
    const pays = (['mountainhome', 'hillfolk', 'wildwood'] as const).map((civ) => preferencePercent(registry, civ, category, 'bone', 'bone'));
    expect(pays).toEqual([100, 100, 60]);
  });
});
