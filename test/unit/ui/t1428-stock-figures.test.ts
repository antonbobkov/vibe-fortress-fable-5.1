/**
 * T-1428: one stock, one number. The stock bar's Rock counts the raw stone, a part of Stocks' stone row (T-1613), its
 * metal entry is called Metal (Stocks' bar row also counts charcoal), counts of 1,000 or more have
 * their commas on the bar and in Orders as in Stocks, and Animals › Wild counts the wild animals
 * Units › All counts: those the map draws.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { Strings } from '@ui/strings';
import { stockEntries } from '@ui/stock-bar';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

const registry = loadContent();
const strings = new Strings(registry);

async function load(fixture: string): Promise<Game> {
  const blob = new Uint8Array(readFileSync(resolve(`test/fixtures/${fixture}.deepholm`)));
  const g = new Game({ canvas: new MockCanvas(), seed: 't1428', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.render();
  return g;
}

/** The figure a Stocks top row shows, by its name (`► stone  12,613  28,374 ☼`). */
function stocksRow(g: Game, name: string): string {
  const row = g.textRows().find((r) => new RegExp(`[►▼] ${name} `).test(r)) ?? '';
  return /[►▼] \S+\s+(?:\[.\]\s+)?([\d,]+)/.exec(row.slice(row.indexOf('│')))?.[1] ?? '';
}

describe('T-1428 one stock, one number', () => {
  it('played halls: the bar\'s Rock names the raw stone alone, and Metal the metal bars alone', async () => {
    const g = await load('played-halls');
    const entries = stockEntries(g.host.readers, g.registry, strings);
    const stone = entries.find((e) => e.key === 'stone');
    const metal = entries.find((e) => e.key === 'bars');
    expect(metal?.word).toBe('Metal');
    expect(metal?.n).toBe(30);
    g.fortress.openPanel('stocks');
    g.render();
    expect(stocksRow(g, 'stone')).toBe('144');
    expect([stone?.word, stone?.n]).toEqual(['Rock', 112]);
    // Stocks' bar row counts the charcoal as well: the bar's word is not that row's.
    expect(stocksRow(g, 'bar')).toBe('70');
    const top = g.textRows()[0] ?? '';
    expect(top).toContain('Rock 112  Metal 30');
    expect(top).not.toContain('Bars');
  });

  it('reference fortress: the bar and Orders write 1,000 or more with commas, as Stocks does', async () => {
    const g = await load('reference-fortress');
    const top = g.textRows()[0] ?? '';
    expect(top).toMatch(/Food \d{1,3},\d{3} {2}Drink \d{1,3},\d{3} /);
    expect(top).toContain('Rock 9,465');
    expect(top).not.toMatch(/\d{4}/);
    g.fortress.openPanel('stocks');
    g.render();
    expect(stocksRow(g, 'stone')).toBe('12,613');
    g.fortress.openPanel('orders');
    g.render();
    const text = g.textRows().join('\n');
    expect(text).toMatch(/stocked \(\d{1,3},\d{3}\)/);
    expect(text).toMatch(/stocked \(\d{1,3},\d{3} empty/);
    expect(text).not.toMatch(/stocked \(\d{4}/);
  });

  it('played halls: Animals › Wild counts the wild animals Units › All counts, those the map draws', async () => {
    const g = await load('played-halls');
    g.fortress.openPanel('units');
    g.fortress.units.setTab(1);
    g.render();
    const units = /(\d+) wild/.exec(g.textRows().join('\n'))?.[1];
    expect(units).toBe('11');
    g.fortress.openPanel('animals');
    g.fortress.animals.tab = 1;
    g.render();
    expect(g.textRows().join('\n')).toContain('[2] Wild (11)');
    // Each species row's count is of those drawn too: the rows add up to the tab's count (the glyph set draws × as x).
    const rows = g.textRows().join('\n').match(/ [×x](\d+) /g) ?? [];
    expect(rows.reduce((sum, r) => sum + Number(r.replace(/\D/g, '')), 0)).toBe(11);
  });
});
