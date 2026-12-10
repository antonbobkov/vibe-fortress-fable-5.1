/**
 * T-1095: every material class of the content has its `ui.stockpile.class.<class>` name (wardstone's
 * `ward` had none, so the stockpile editor's materials checklist showed the raw key), and
 * `strings:check` fails on a class with no name, which a template prefix alone cannot tell.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { PanelContext } from '@ui/panels/context';
import { drawStockpileEditor, StockpileEditor } from '@ui/panels/stockpile-editor';
// @ts-expect-error -- a plain .mjs script without type declarations
import { check as stringsCheck, keyedMissing, uiStringKeys } from '../../../scripts/strings-check.mjs';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from './ui-fixture';

describe('T-1095 every material class has its name', () => {
  it('each class of the materials table has a ui.stockpile.class string', () => {
    const classes = new Set(registry.table<{ id: string; class: string }>('materials').rows.slice(1).map((row) => row.class));
    expect(classes.has('ward')).toBe(true);
    for (const id of classes) {
      expect(strings.has(`ui.stockpile.class.${id}`), id).toBe(true);
      expect(strings.get(`ui.stockpile.class.${id}`)).not.toMatch(/^ui\./);
    }
    expect(strings.get('ui.stockpile.class.ward')).toBe('Wardstone');
  });

  it('the materials checklist and the Materials line show no raw key', () => {
    const z = FLAT_TEST_SURFACE_Z;
    const w = new TestWorld({ seed: 't1095-classes', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const pile = w.zone('stockpile', [w.index(30, 30, z), w.index(31, 30, z)]);
    w.step(1);
    const ctx: PanelContext = {
      readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>(),
      submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
      focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
    };
    const editor = new StockpileEditor();
    // Allow only wardstone (Any off, then its row): the Materials line names it.
    editor.toggleMaterial(ctx, pile, 0);
    editor.toggleMaterial(ctx, pile, 1 + editor.classes(ctx).indexOf('ward'));
    const main = surface(40, 60);
    drawStockpileEditor(main, { col: 0, row: 0, cols: 40, rows: 60 }, editor, ctx, pile, 2);
    expect(main.lines().join('\n')).not.toMatch(/ui\.stockpile/);
    editor.materialsOpen = true;
    const list = surface(40, 60);
    drawStockpileEditor(list, { col: 0, row: 0, cols: 40, rows: 60 }, editor, ctx, pile, 2);
    const text = list.lines().join('\n');
    expect(text).toContain('Wardstone');
    expect(main.lines().join('\n')).toContain('Wardstone');
    expect(text).not.toMatch(/ui\.stockpile/);
  });

  it('strings:check names a material class with no string, and passes over the repository', () => {
    const keys = new Set(uiStringKeys(readFileSync('src/ui/strings.ts', 'utf8')) as string[]);
    expect(keyedMissing(keys)).toEqual([]);
    keys.delete('ui.stockpile.class.ward');
    expect(keyedMissing(keys)).toEqual(['materials class "ward" has no strings key "ui.stockpile.class.ward"']);
    expect((stringsCheck() as { mismatched: string[] }).mismatched).toEqual([]);
  });
});
