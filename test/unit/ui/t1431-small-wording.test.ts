/**
 * T-1431: small wording fixes from UI sweep 2: the templates title's plural, the dump and melt
 * confirmations' units and row, the depot pick's `[Esc] back`, the melt recipe's input words,
 * Units' empty idle list and its sleep row with no dwarf, the testing preset's line and the
 * designation key's words.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import type { RecipeRow as WorkshopRecipe } from '@systems/workshops';
import { inputLack, lackText } from '@ui/messages';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { keymap, press, strings } from './ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function halls(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1431', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false });
  g.render();
  return g;
}

describe('T-1431 small wording fixes', () => {
  it('the templates title counts one dwarf or several', () => {
    expect(strings.get('ui.labor_manager.templates_title', { n: 1 })).toBe('Apply a template to 1 dwarf');
    expect(strings.get('ui.labor_manager.templates_title', { n: 2 })).toBe('Apply a template to 2 dwarves');
  });

  it('the dump and melt confirmations name the units and the row', () => {
    expect(strings.get('confirm.c_dump_items', { n: 119, what: 'plant' })).toMatch(/^Mark 119 units of plant for dumping\?/);
    expect(strings.get('confirm.c_melt_items', { n: 1, what: 'iron pick' })).toMatch(/^Mark 1 unit of iron pick for melting\?/);
  });

  it('Stocks\' [S-d] on a row asks with the units it covers', async () => {
    const g = await halls();
    g.handleKey(press('s'));
    g.render();
    expect(g.ui.panel).toBe('stocks');
    g.handleKey(press('D', { shift: true }));
    g.render();
    const text = g.textRows().join('\n');
    expect(text).toMatch(/Mark \d+ units? of \w[\w ]* for dumping\?/);
  });

  it('no depot pick line ends with a bare key', () => {
    for (const key of ['ui.stocks.depot_pick', 'ui.stocks.depot_pick_left', 'ui.stocks.depot_pick_kept', 'ui.stocks.depot_pick_left_kept']) {
      const text = strings.get(key, { n: 3, left: 2, kept: 4 });
      expect(text, key).not.toMatch(/\[[^\]]+\]$/);
    }
    expect(strings.get('ui.stocks.depot_pick_keys')).toMatch(/\[Esc\] back$/);
  });

  it('the designation key reads as the menu does: cut ice', () => {
    const row = registry.derived<readonly { context: string; key: string; action: string }[]>('keymap').find((r) => r.context === 'designate_panel' && r.key === '[q]');
    expect(row?.action).toBe('cut ice');
    expect(strings.get('ui.tool.designate.harvest_ice')).toBe('Cut ice');
    expect(keymap.resolve('designate_panel', press('q'))?.id).toBe('harvest_ice');
  });

  it('the testing preset reads "· no budget" where the others have a total', () => {
    expect(strings.get('ui.embark.testing_preset_detail')).toBe('· no budget');
  });

  it('the study hint quotes no heading as a verb', () => {
    const text = strings.get('hint.hint_study');
    expect(text).not.toContain('Under To work out,');
    expect(text).toContain('headed To work out:');
  });

  it('a fortress with no metal marked to melt: the melt recipe lacks "metal item marked to melt", and says where to mark it', async () => {
    const g = await halls();
    const recipe = g.registry.table<WorkshopRecipe & { id: string }>('recipes').byId('melt_metal_item') as WorkshopRecipe;
    const lack = inputLack(g.fortress.ctx, recipe, 'waiting for any');
    expect(lack).not.toBeNull();
    if (lack === null) return;
    expect(lack.item).toBe('metal item marked to melt');
    expect(lack.units(2)).toBe('2 metal items marked to melt');
    expect(lackText(strings, { ...lack, have: 0, depot: 0, reserved: 0 })).toBe('no metal item marked to melt ([S-m] in Stocks)');
  });

  it('Units: the idle filter with none idle says so, and the sleep row with no dwarf asks for one', async () => {
    const g = await halls();
    g.handleKey(press('u'));
    g.render();
    expect(g.ui.panel).toBe('units');
    // Everyone busy: the filter shows nothing.
    const units = g.fortress.units;
    units.idleOnly = true;
    g.render();
    // played-halls has every dwarf at work, and no dwarf selected under the filter.
    expect(units.rows(g.fortress.ctx)).toHaveLength(0);
    const text = g.textRows().join('\n');
    expect(text).toContain('No idle dwarves.');
    expect(text).toContain('sleep: pick a dwarf');
    expect(text).not.toContain('sleep --h');
  });
});
