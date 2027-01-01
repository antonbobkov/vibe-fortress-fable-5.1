/**
 * T-1427: a fact (a count, a value, a reason, a level, a quality) is never cut with `»` at the
 * sidebar's width (24 § Input model): it wraps under itself, or the name beside it is cut first.
 */
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { MemoryStorage } from '@platform/storage';
import type { BuildingsReader } from '@systems/buildings';
import { cavernMonstersText } from '@ui/panels/threats';
import { dropdown } from '@ui/widgets/dropdown';
import { cutKeepingBrackets } from '@ui/widgets/label';
import { tableRow } from '@ui/widgets/table';
import { tree } from '@ui/widgets/tree';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, registry, surface } from './ui-fixture';

async function load(fixture: string, display: 'glyphs' | 'graphics' = 'glyphs'): Promise<Game> {
  const blob = new Uint8Array(readFileSync(resolve(`test/fixtures/${fixture}.deepholm`)));
  const g = new Game({ canvas: new MockCanvas(), seed: 't1427', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  if (display === 'graphics') g.handleKey(press('F6'));
  g.render();
  return g;
}

/** The sidebar's rows as drawn: the screen's text right of the sidebar's left edge. */
function side(g: Game): string[] {
  g.render();
  const bar = g.compositor.layout.sidebar;
  const lines = g.display === 'graphics' ? (g.uiSurface?.lines() ?? []) : g.textRows();
  return lines.map((l) => Array.from(l).slice(bar?.col ?? 0).join(''));
}

/** The sidebar's words in one line, its rows joined and its frame and spaces collapsed. */
function words(g: Game): string {
  return side(g).map((l) => l.replace(/[│┤├]/g, ' ')).join(' ').replace(/\s+/g, ' ');
}

const cut = (l: string): boolean => /»\s*│?\s*$/.test(l);

describe('T-1427 a fact is never cut at the sidebar\'s width', () => {
  it('a table cell keeps its count, a list row its quality word: the name before it is cut', () => {
    const cols = [{ title: 'Species', width: 12, mark: true, keepLast: true }, { title: 'Hunt', width: 5 }];
    expect(tableRow(cols, ['glow beetle ×6', 'no'], 17)).toBe('glow be» ×6 no   ');
    expect(tableRow(cols, ['deer ×15', 'yes'], 17)).toBe('deer ×15    yes  ');
    expect(cutKeepingBrackets('1 granite mechanism (common)', 26)).toBe('1 granite mechan» (common)');
    expect(cutKeepingBrackets('1 pine bed (common)', 26)).toBe('1 pine bed (common)');
  });

  it('a dropdown option whose reason does not fit after its name has it on a row of its own', () => {
    const s = surface(40, 12);
    const used = dropdown(s, 0, 0, 18, 'barley', [
      { id: 'a', label: 'nettle (no seeds)', detail: 'hot at noon', dim: true, detailBad: true },
      { id: 'b', label: 'rye', detail: 'too hot', dim: true, detailBad: true },
    ], { open: true, highlighted: 1 }, () => undefined, () => undefined, 25);
    const lines = s.lines();
    expect(lines[1]?.trimEnd()).toBe('  nettle (no seeds)');
    expect(lines[2]?.trimEnd()).toBe('  hot at noon');
    expect(lines[3]?.trimEnd()).toMatch(/^[▶►] rye too hot$/);
    expect(used).toBe(4);
  });

  it('a name before a box keeps a blank cell before it', () => {
    const s = surface(34, 4);
    const node = { id: 'x', name: 'cavewheat flour sack', children: [] };
    tree(s, { col: 0, row: 0, cols: 34, rows: 2 }, [node], { selected: 0, scroll: 0, expanded: new Set() }, () => 'none', {}, () => ['36', '   72 ☼']);
    const line = s.lines()[0] ?? '';
    expect(line).toMatch(/» \[/);
  });

  for (const display of ['glyphs', 'graphics'] as const) {
    it(`${display}: Threats' cavern line wraps whole; Units keeps each activity whole`, async () => {
      const g = await load('played-halls', display);
      g.fortress.openPanel('threats');
      for (let k = 0; k < 4; k += 1) g.handleKey(press('PageDown'));
      const threats = g.host.readers.has('18') ? g.host.readers.of<import('@systems/threats').ThreatsReader>('18') : null;
      const text = cavernMonstersText(g.fortress.ctx, threats, 1);
      expect(words(g)).toContain(text);
      expect(side(g).filter((l) => l.includes('monsters') && cut(l))).toEqual([]);
      g.fortress.openPanel('units');
      const activities = side(g).filter((l) => /☺|☻/.test(l));
      expect(activities.length).toBeGreaterThan(3);
      expect(activities.filter(cut)).toEqual([]);
    });

    it(`${display}: the worker picker keeps each dwarf's skill level; the depot each value; Animals › Wild each count`, async () => {
      const g = await load('played-halls', display);
      const b = g.host.readers.of<BuildingsReader>('14');
      const shop = b.byType('carpenter')[0] as EntityId;
      g.fortress.openBuilding(shop);
      g.handleKey(press('w'));
      const rows = side(g);
      const title = rows.find((l) => l.includes('Worker:')) ?? '';
      expect(cut(title)).toBe(false);
      expect(title).toContain('Esc back');
      const skill = rows.filter((l) => /Carpentry/.test(l));
      expect(skill.length).toBeGreaterThan(3);
      expect(skill.every((l) => /Carpentry \d+/.test(l))).toBe(true);
      expect(rows.filter(cut)).toEqual([]);
      g.handleKey(press('Escape'));
      g.fortress.openBuilding(b.depots()[0] as EntityId);
      const goods = side(g).filter((l) => /\d ☼/.test(l));
      expect(goods.length).toBeGreaterThan(0);
      expect(goods.filter(cut)).toEqual([]);
      g.fortress.openPanel('animals');
      g.fortress.animals.tab = 1;
      const wild = side(g).filter((l) => / (yes|no|bow\?) /.test(l) && !/hall has|crossbow/.test(l));
      expect(wild.length).toBeGreaterThan(0);
      expect(wild.every((l) => /[×x]\d+ /.test(l))).toBe(true);
    });
  }

  it('glyphs: the Orders detail says the whole status; graphics: an order row wraps, never cut', async () => {
    const g = await load('reference-fortress');
    g.fortress.openPanel('orders');
    const orders = g.fortress.orders;
    const rows = orders.rows(g.fortress.ctx);
    const barrel = rows.findIndex((r) => orders.status(g.fortress.ctx, r).short.includes('empty of'));
    expect(barrel).toBeGreaterThanOrEqual(0);
    orders.list.selected = barrel;
    expect(words(g)).toContain(orders.status(g.fortress.ctx, rows[barrel] as (typeof rows)[number]).long);
    const gfx = await load('reference-fortress', 'graphics');
    gfx.fortress.openPanel('orders');
    const list = side(gfx).filter((l) => /^\S*\s*[≥×]\d/.test(l.replace(/^[│\s]+/, '')));
    expect(list.length).toBeGreaterThan(5);
    expect(side(gfx).filter((l) => /[≥×]\d/.test(l) && cut(l))).toEqual([]);
    expect(words(gfx)).toMatch(/stocked \(\d{1,3},\d{3}\)/);
  });

  it('glyphs: Civilizations\' Last brought wraps its goods; a dwarf\'s skill line keeps what it makes', async () => {
    const g = await load('played-halls');
    g.fortress.openPanel('civilizations');
    for (let k = 0; k < 4; k += 1) {
      const lines = side(g);
      const at = lines.findIndex((l) => l.includes('Last brought:'));
      expect(at).toBeGreaterThanOrEqual(0);
      expect(cut(lines[at] ?? '')).toBe(false);
      expect(cut(lines[at + 1] ?? '')).toBe(false);
      g.handleKey(press('↓'));
    }
    const dwarves = g.host.readers.of<{ list(): EntityId[] }>('10').list();
    g.fortress.openPanel('look');
    let checked = 0;
    for (const id of dwarves.slice(0, 12)) {
      g.fortress.openTarget({ kind: 'creature', id });
      const lines = side(g);
      const skills = lines.filter((l) => /\((Novice|Adequate|Competent|Skilled|Proficient|Talented|Adept|Expert|Professional|Accomplished|Great|Master|High master|Grand master|Legendary)\)/.test(l));
      checked += skills.length;
      expect(skills.filter(cut)).toEqual([]);
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('glyphs: Look\'s list of what is on a tile keeps each quality word', async () => {
    const g = await load('reference-fortress');
    const b = g.host.readers.of<BuildingsReader>('14');
    const wagon = b.wagon();
    expect(wagon).not.toBe(0);
    const tile = b.holderTile(wagon);
    const p = g.host.readers.map.unpack(tile);
    g.fortress.focusOn(tile);
    g.fortress.look({ x: p.x, y: p.y, z: p.z });
    const lines = side(g);
    const quality = lines.filter((l) => /\((common|fine|superior|exceptional|masterwork|poor)\)/.test(l) || /\(comm/.test(l));
    expect(quality.length).toBeGreaterThan(3);
    expect(lines.filter((l) => /\(\w*»/.test(l))).toEqual([]);
    expect(g.host.readers.entities.has(wagon, C.Building)).toBe(true);
  });
});
