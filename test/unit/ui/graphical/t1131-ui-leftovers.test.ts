/**
 * Graphics play-test 6's interface leftovers (reports/audits/2026-12-12-graphics-playtest-6.md § 3–6):
 * - T-1131: a tooltip box is a framed `tooltip` mark with no brackets in graphics mode, and on the
 *   fortress screen it lies above the bars.
 * - T-1132: Help › Start, Help › Keys and the Jobs panel's rule and reason draw their keys as key caps.
 * - T-1133: on Help › Legend a wrapped row keeps a blank line before the next, and the flowers row
 *   has a picture (their specks on the grass).
 * - T-1134: the workshop panel names the orders it cannot show ("+N more: [o] its orders").
 * Glyph mode's cells are as they were, but where the work says otherwise.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { capKeyLabel, drawHelpPanel, helpLines, helpMouseRows, HelpPanel } from '@ui/panels/help';
import { drawWorkshopPanel } from '@ui/panels/orders';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { drawTooltip, label, separator } from '@ui/widgets';
import { glyphs, keymap, registry, strings, surface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);

function graphics(cols: number, rows: number): Surface {
  const s = surface(cols, rows);
  s.mode = 'graphics';
  return s;
}

function marksOf<K extends UiMark['kind']>(s: Surface, kind: K): Extract<UiMark, { kind: K }>[] {
  return s.marks.filter((m): m is Extract<UiMark, { kind: K }> => m.kind === kind);
}

/** The text of a mark's cells on one row. */
function cellsOf(s: Surface, m: UiMark): string {
  return Array.from(s.lines()[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + m.rect.cols).join('');
}

/** The text of a rectangle's cells, row by row. */
function boxText(s: Surface, r: UiMark['rect']): string[] {
  const out: string[] = [];
  for (let row = r.row; row < r.row + r.rows; row += 1) out.push(Array.from(s.lines()[row] ?? '').slice(r.col, r.col + r.cols).join(''));
  return out;
}

/** Every key cap of a surface reads as a key, and no `[` stands next to a key letter outside a cap. */
function bareKeys(s: Surface): string[] {
  const caps = marksOf(s, 'keycap');
  const out: string[] = [];
  s.lines().forEach((line, row) => {
    const chars = Array.from(line);
    for (let col = 0; col < chars.length; col += 1) {
      if (chars[col] !== '[' || !/[^\s\]]/u.test(chars[col + 1] ?? ' ')) continue;
      if (!caps.some((m) => m.rect.row === row && m.rect.col === col)) out.push(`${row}:${chars.slice(col, col + 6).join('')}`);
    }
  });
  return out;
}

function newGame(mode: 'glyphs' | 'graphics', seed: string): Game {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed, registry, createCanvas: factory, devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

describe('T-1131 a tooltip box in graphics mode', () => {
  const caption = 'A long recipe name that does not fit · 2 bars';

  it('graphics: hovering a cut row gives a tooltip mark and no bracket cells in the box', () => {
    const s = graphics(60, 12);
    label(s, 4, 6, caption, { width: 12, keys: false });
    drawTooltip(s, { col: 6, row: 6 });
    const tips = marksOf(s, 'tooltip');
    expect(tips).toHaveLength(1);
    const box = (tips[0] as UiMark).rect;
    expect(box).toEqual({ col: 4, row: 5, cols: Array.from(caption).length + 2, rows: 1 });
    const text = boxText(s, box).join('');
    expect(text).toContain(caption);
    expect(text).not.toMatch(/[[\]]/u);
    expect(marksOf(s, 'cover')).toEqual([]);
  });

  it('glyph mode keeps its brackets and its cover', () => {
    const s = surface(60, 12);
    label(s, 4, 6, caption, { width: 12, keys: false });
    drawTooltip(s, { col: 6, row: 6 });
    expect(s.lines()[5]).toContain(`[${caption}]`);
    expect(marksOf(s, 'tooltip')).toEqual([]);
    expect(marksOf(s, 'cover')).toHaveLength(1);
  });

  it('a box lies above its floor: a hover on the bars puts it in the rows above them', () => {
    const s = surface(60, 12);
    label(s, 50, 11, caption, { width: 8, keys: false });
    drawTooltip(s, { col: 52, row: 11 }, 9, 9);
    const row = s.lines().findIndex((line) => line.includes(`[${caption}]`));
    expect(row).toBe(8);
  });

  it('graphics: a hover on the strip\'s ≡ more puts the box above the status row', async () => {
    const game = newGame('graphics', 't1131-more');
    await game.start({ embark: 'none' });
    game.render();
    const lines = (game.fortress as unknown as { last: Surface }).last.lines();
    // The last row with `≡`: the stock bar's wood picture is the log's glyph `≡` too (T-1193).
    const keyRow = lines.length - 1 - [...lines].reverse().findIndex((line) => line.includes('≡'));
    expect(keyRow).toBeGreaterThan(0);
    const status = lines.findIndex((line) => line.includes('Day '));
    const date = lines[status];
    const col = Array.from(lines[keyRow] as string).indexOf('≡');
    const cell = game.atlas.cellPx;
    game.pointerMove({ x: col * cell + 2, y: keyRow * cell + 2, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    game.render();
    const s = (game.fortress as unknown as { last: Surface }).last;
    const tip = marksOf(s, 'tooltip');
    expect(tip).toHaveLength(1);
    const map = game.compositor.layout.map;
    const box = (tip[0] as UiMark).rect;
    expect(box.row + box.rows).toBeLessThanOrEqual(map.row + map.rows);
    // The status row keeps its date whole: the box is not over it.
    expect(status).toBeGreaterThanOrEqual(map.row + map.rows);
    expect(s.lines()[status]).toBe(date);
  });
});

describe('T-1132 Help and the Jobs panel draw their keys as key caps in graphics mode', () => {
  const rect = { col: 0, row: 0, cols: 36, rows: 60 };

  it('Help › Start: every key a step names is a key cap', () => {
    const panel = new HelpPanel(registry, keymap, strings);
    panel.setTab(2);
    const s = graphics(rect.cols, rect.rows);
    drawHelpPanel(s, rect, panel);
    const caps = marksOf(s, 'keycap').filter((m) => m.rect.row > 0).map((m) => cellsOf(s, m));
    for (const key of ['[d]', '[z]', '[b]', '[o]', '[e]', '[m]', '[?]']) expect(caps).toContain(key);
    expect(bareKeys(s)).toEqual([]);
  });

  it('Help › Keys: each key is a cap, a chord a cap per part', () => {
    expect(capKeyLabel('d')).toBe('[d]');
    expect(capKeyLabel('Ctrl+S')).toBe('[Ctrl]+[S]');
    expect(capKeyLabel('Shift+F1')).toBe('[Shift]+[F1]');
    expect(capKeyLabel('+')).toBe('[+]');
    expect(capKeyLabel('[S-d]')).toBe('[S-d]');
    const panel = new HelpPanel(registry, keymap, strings);
    panel.setTab(0);
    panel.scroll = helpLines(helpMouseRows(strings, true), rect.cols - 2, strings).length;
    const s = graphics(rect.cols, rect.rows);
    drawHelpPanel(s, rect, panel);
    const caps = marksOf(s, 'keycap').filter((m) => m.rect.row > 0).map((m) => cellsOf(s, m));
    expect(caps).toContain('[d]');
    expect(caps).toContain('[Esc]');
    expect(caps).toContain('[Ctrl]');
    expect(caps).toContain('[Space]');
    // Every key the first page shows is a cap, so no `[` stands bare beside a key's letter.
    expect(bareKeys(s)).toEqual([]);
    // Every Fortress panels row starts with its key's cap.
    const rows = panel.rows((g) => glyphs.char(g), true).filter((row) => row.category === 'fortress_panel' && row.heading !== true);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.every((row) => /^\[[^\]]+\] {2}/u.test(row.text))).toBe(true);
  });

  it('glyph mode\'s Keys rows are as they were', () => {
    const panel = new HelpPanel(registry, keymap, strings);
    const rows = panel.rows((g) => glyphs.char(g), false).filter((row) => row.category === 'fortress_panel' && row.heading !== true);
    expect(rows[0]?.text).toMatch(/^d {2}/u);
  });

  it('a rule\'s title marks its key as a cap on the rule (Jobs\' "Orders waiting (1) [Tab]")', () => {
    const title = strings.get('ui.jobs.orders_waiting', { n: 1 });
    const s = graphics(36, 2);
    separator(s, 0, 0, 34, title);
    const caps = marksOf(s, 'keycap').map((m) => cellsOf(s, m));
    expect(caps).toEqual(['[Tab]']);
    const glyph = surface(36, 2);
    separator(glyph, 0, 0, 34, title);
    expect(marksOf(glyph, 'keycap')).toEqual([]);
    expect(glyph.lines()[0]).toBe(s.lines()[0]);
  });

  it('the Jobs panel: the rule and the reason\'s keys are caps', async () => {
    const game = newGame('graphics', 't1132-jobs');
    await game.start({ embark: 'default' });
    game.handleKey({ key: 'j', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    game.render();
    const s = (game.fortress as unknown as { last: Surface }).last;
    expect(s.lines().join('\n')).toContain('Jobs');
    expect(bareKeys(s)).toEqual([]);
  });
});

describe('T-1133 Help › Legend in graphics mode', () => {
  const rect = { col: 0, row: 0, cols: 36, rows: 200 };

  it('80 columns: no two legend rows\' words stand on adjacent rows, a wrapped tree row included', () => {
    const panel = new HelpPanel(registry, keymap, strings);
    panel.setTab(1);
    const rows = panel.rows((g) => glyphs.char(g), true);
    const lines = helpLines(rows, rect.cols - 2, strings);
    const trees = lines.findIndex((line) => line.text.includes('ironwood'));
    expect(trees).toBeGreaterThan(0);
    // The wrapped tree row's last words, then a blank line before the next row's words.
    expect(lines[trees + 1]?.text).toBe('');
    // Every row with a map picture: its words, then a blank before the next row.
    lines.forEach((line, k) => {
      if (line.pictures?.some((p) => !p.sprite.startsWith('icon:')) !== true) return;
      let end = k + 1;
      while (end < lines.length && lines[end]?.text !== '' && lines[end]?.pictures === undefined && lines[end]?.heading !== true) end += 1;
      expect(lines[end]?.text ?? '', `after "${line.text}"`).toBe('');
    });
    const s = graphics(rect.cols, rect.rows);
    drawHelpPanel(s, rect, panel);
    const text = s.lines();
    const ironwood = text.findIndex((line) => line.includes('ironwood'));
    expect(text[ironwood + 1]?.trim()).toBe('');
  });

  it('the flowers row has a picture: the grass with the flowers\' specks over it', () => {
    const panel = new HelpPanel(registry, keymap, strings);
    panel.setTab(1);
    const s = graphics(rect.cols, rect.rows);
    drawHelpPanel(s, rect, panel);
    const row = s.lines().findIndex((line) => line.includes(strings.get('ui.help.legend.flowers')));
    expect(row).toBeGreaterThan(0);
    const icon = marksOf(s, 'icon').find((m) => m.rect.row === row);
    expect(icon?.sprite).toBe('tile:floor/grass');
    expect(icon?.over?.map((o) => o.sprite)).toContain('tile:flowers/small');
    expect(icon?.over?.[0]?.tint).toBe(s.color('flower_yellow'));
  });
});

describe('T-1134 the workshop panel names the orders it cannot show', () => {
  it('five orders whose rows fill the area: "+N more" on the last row, and a click opens its orders', async () => {
    for (const mode of ['glyphs', 'graphics'] as const) {
      const g = newGame(mode, 't1134-orders');
      await g.start({ embark: 'default' });
      const map = g.host.readers.map;
      const reader = g.host.readers.of<BuildingsReader>('14');
      const system = g.host.world.scheduler.byId('14') as BuildingsSystem;
      let mason = 0;
      for (let y = 12; y < map.h - 12 && mason === 0; y += 1) for (let x = 12; x < map.w - 12 && mason === 0; x += 1) {
        const origin = map.index(x, y, g.ui.z);
        if (reader.ghost('mason', origin, 0).reason !== null) continue;
        const placed = g.host.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'mason', origin, orientation: 0, materialChoice: 0 });
        if (!placed.ok) continue;
        mason = system.lastPlacedBuilding;
        system.completeNow(mason, registry.table('materials').index('granite'));
      }
      expect(mason).toBeGreaterThan(0);
      g.host.step(1);
      for (let k = 0; k < 5; k += 1) {
        expect(g.host.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_stone_block', mode: 'once', remaining: 1 + k, threshold: 0, priority: 5 } })).toEqual({ ok: true });
      }
      g.host.step(1);
      const s = mode === 'graphics' ? graphics(36, 40) : surface(36, 40);
      let acted: string | null = null;
      drawWorkshopPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, mason, g.fortress.orders, g.fortress.ctx, (action) => { acted = action; });
      const lines = s.lines();
      const rule = lines.findIndex((line) => line.includes('Orders (5)'));
      expect(rule).toBeGreaterThan(0);
      const more = lines.findIndex((line) => line.includes('+3 more: [o] its orders'));
      expect(more, lines.join('\n')).toBe(rule + 3);
      // Two orders above it, one row each.
      expect(lines[rule + 1]).toMatch(/x1 /u);
      expect(lines[rule + 2]).toMatch(/x2 /u);
      s.hitAt(2, more)?.action();
      expect(acted).toBe('orders');
    }
  });
});
