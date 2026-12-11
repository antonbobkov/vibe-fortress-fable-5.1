/**
 * T-961: the workshop, the stockpile editor and the building panels in graphics mode (24 §
 * Graphical interface › Graphical layouts). A recipe is a card with its output's and inputs'
 * pictures that says what its glyph row says; a stockpile's categories are toggle tiles whose box
 * sends the command the tree's box sends; what a stockpile holds is a grid of pictures and counts;
 * the building and depot panels put their goods' pictures before their lines. Glyph mode draws as
 * before (the render goldens and the panels' own tests).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { Rect } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { WorkshopsReader } from '@systems/workshops';
import type { PanelContext } from '@ui/panels/context';
import { BuildingPanel, drawBuildingPanel, matchIcon } from '@ui/panels/building';
import { drawWorkshopPanel, OrdersPanel } from '@ui/panels/orders';
import { drawStockpileEditor, StockpileEditor, stockpileHolds } from '@ui/panels/stockpile-editor';
import { matchName } from '@ui/messages';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const Z = 25;
const ROWS = 40;

function graphics(cols: number, rows: number): Surface {
  const s = surface(cols, rows);
  s.mode = 'graphics';
  return s;
}

function context(w: TestWorld, sent: Command[] = []): PanelContext {
  return {
    readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>(),
    submit: (cmd: Command) => { sent.push(cmd); expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
}

function carpenter(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
  w.digRoom(10, 10, Z, 20, 12);
  for (let y = 9; y <= 22; y += 1) for (let x = 9; x <= 30; x += 1) w.discover(w.index(x, y, Z));
  const shop = w.build('carpenter', w.index(11, 11, Z), 'granite');
  // Logs, so some recipes can be made and others (a bed's straw) cannot.
  w.spawnItem('log', 'oak', w.index(20, 15, Z), 3);
  w.step(1);
  return { w, ctx: context(w), shop, orders: new OrdersPanel() };
}

/** The words of a rectangle's cells, its lines joined and its blanks folded. */
function words(s: Surface, r: Rect): string {
  const lines = s.lines();
  const out: string[] = [];
  for (let row = r.row; row < r.row + r.rows; row += 1) out.push(Array.from(lines[row] ?? '').slice(r.col, r.col + r.cols).join(''));
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

const inside = (m: UiMark, r: Rect): boolean => m.rect.col >= r.col && m.rect.row >= r.row && m.rect.col + m.rect.cols <= r.col + r.cols && m.rect.row + m.rect.rows <= r.row + r.rows;

describe('T-961 the graphical workshop, stockpile and building panels', () => {
  it('each recipe card names its recipe and the glyph row\'s note, and pictures its output and inputs', () => {
    const { w, ctx, shop, orders } = carpenter('t961-cards');
    const glyph = surface(36, ROWS);
    drawWorkshopPanel(glyph, { col: 0, row: 0, cols: 36, rows: ROWS }, shop, orders, ctx);
    const glyphRows = glyph.lines().map((line) => line.slice(1).replace(/\s*[│█]\s*$/, '').trim()).filter((line) => /^[•○] /.test(line));
    expect(glyphRows.length).toBeGreaterThan(3);
    expect(glyph.marks.some((m) => m.kind === 'card' || m.kind === 'icon')).toBe(false);

    const s = graphics(36, ROWS);
    drawWorkshopPanel(s, { col: 0, row: 0, cols: 36, rows: ROWS }, shop, orders, ctx);
    // The workshop's own picture before its name.
    expect(s.marks.find((m) => m.kind === 'icon' && m.rect.row === 0)).toMatchObject({ sprite: 'building:carpenter' });
    const cards = s.marks.filter((m) => m.kind === 'card' || (m.kind === 'row' && m.selected));
    expect(cards.length).toBeGreaterThan(3);
    const reader = w.readers.of<WorkshopsReader>('12');
    const recipes = reader.recipesFor('carpenter');
    let seen = 0;
    let locked = 0;
    for (const card of cards) {
      const text = words(s, card.rect);
      // The longest name the card says ("Bed (straw)" before "Bed").
      const recipe = [...recipes].sort((a, b) => b.name.length - a.name.length).find((r) => text.includes(`• ${r.name}`) || text.includes(`○ ${r.name}`));
      expect(recipe, text).toBeDefined();
      if (recipe === undefined) continue;
      // The card says what the glyph row says.
      const row = glyphRows.find((g) => g === `• ${recipe.name}` || g === `○ ${recipe.name}` || g.startsWith(`• ${recipe.name} · `) || g.startsWith(`○ ${recipe.name} · `));
      expect(row, recipe.name).toBeDefined();
      expect(text).toContain((row as string).replace(/\s+/g, ' '));
      // Its pictures: the output's first, then each input's; its tooltip names the inputs.
      const icons = s.marks.filter((m) => m.kind === 'icon' && inside(m, card.rect)).map((m) => (m.kind === 'icon' ? m.sprite : ''));
      const output = recipe.outputs[0]?.item;
      if (output !== undefined) expect(icons).toContain(`item:${output}`);
      // The last card may be cut by the list's edge above its inputs' lines.
      if (card !== cards[cards.length - 1]) for (const input of recipe.inputs) expect(icons).toContain(matchIcon(ctx.registry, input.match).sprite);
      const tip = s.tooltipAt(card.rect.col + 1, card.rect.row)?.text ?? '';
      expect(tip).toContain(recipe.name);
      for (const input of recipe.inputs) expect(tip).toContain(matchName(ctx.registry, input.match, input.count, ctx.strings));
      // A recipe that cannot be made is locked, its reason in the tooltip.
      if (!reader.isRunnable(recipe.id, shop).runnable) {
        locked += 1;
        expect(icons).toContain('icon:ui/lock');
        expect(tip.length).toBeGreaterThan(recipe.name.length + 2);
      } else expect(icons).not.toContain('icon:ui/lock');
      seen += 1;
    }
    expect(seen).toBe(cards.length);
    expect(locked).toBeGreaterThan(0);
  });

  it('a click on a card does what a click on its glyph row does', () => {
    const { ctx, shop } = carpenter('t961-card-click');
    const opened: (string | undefined)[][] = [];
    for (const mode of ['glyphs', 'graphics'] as const) {
      const orders = new OrdersPanel();
      const s = mode === 'graphics' ? graphics(36, ROWS) : surface(36, ROWS);
      const got: (string | undefined)[] = [];
      drawWorkshopPanel(s, { col: 0, row: 0, cols: 36, rows: ROWS }, shop, orders, ctx, (action, recipeId) => got.push(`${action}:${recipeId ?? ''}`));
      const row = s.lines().findIndex((line) => / • /.test(line) || /^.• /.test(line));
      s.hitAt(5, row)?.action();
      opened.push(got);
    }
    expect(opened[0]?.length).toBe(1);
    expect(opened[1]).toEqual(opened[0]);
  });

  it('the worker picker shows each dwarf with a portrait beside the glyph row\'s words', () => {
    const { w, ctx, shop, orders } = carpenter('t961-workers');
    const dwarf = w.spawnDwarf({ at: w.index(15, 15, Z), name: 'Urist Plank' });
    w.step(1);
    orders.openWorkerPick(ctx, shop);
    const s = graphics(36, ROWS);
    drawWorkshopPanel(s, { col: 0, row: 0, cols: 36, rows: ROWS }, shop, orders, ctx);
    const portrait = s.marks.find((m) => m.kind === 'portrait');
    expect(portrait).toMatchObject({ creature: dwarf, rect: { cols: 2, rows: 2 } });
    const row = orders.workerRows(ctx, shop).find((r) => r.dwarfId === dwarf);
    const name = row?.text.split(' · ')[0] ?? '';
    expect(name).toContain('Urist');
    expect(s.lines().join('\n')).toContain(name);
    // A click on the row chooses the dwarf, as in glyph mode.
    s.hitAt(10, portrait?.rect.row ?? 0)?.action();
    expect(w.readers.entities.get(shop, C.Workshop)?.assignedWorker).toBe(dwarf);
  });

  it('toggling a category tile sends the same command as its tree row, and the stockpile\'s goods are a grid', () => {
    const z = FLAT_TEST_SURFACE_Z;
    const run = (mode: 'glyphs' | 'graphics'): { cmd: Command | undefined; s: Surface } => {
      const w = new TestWorld({ seed: 't961-tiles', world: 'flat-test', embark: 'none' });
      const pile = w.zone('stockpile', [w.index(30, 30, z), w.index(31, 30, z)]);
      w.spawnItem('log', 'oak', w.index(30, 30, z), 1);
      w.spawnItem('stone_block', 'granite', w.index(31, 30, z), 1);
      w.step(1);
      const sent: Command[] = [];
      const ctx = context(w, sent);
      const editor = new StockpileEditor();
      const s = mode === 'graphics' ? graphics(36, ROWS) : surface(36, ROWS);
      drawStockpileEditor(s, { col: 0, row: 0, cols: 36, rows: ROWS }, editor, ctx, pile, 2);
      // The box of the "Wood" row or tile.
      const lines = s.lines();
      const row = lines.findIndex((line) => line.includes('Wood'));
      const chars = Array.from(lines[row] as string);
      const at = chars.findIndex((ch, k) => ch === '[' && k > chars.join('').indexOf('Wood'));
      s.hitAt(at + 1, row)?.action();
      if (mode === 'graphics') {
        const held = stockpileHolds(ctx, pile);
        expect(held.map((h) => h.count)).toEqual([1, 1]);
        const icons = s.marks.filter((m) => m.kind === 'icon').map((m) => (m.kind === 'icon' ? m.sprite : ''));
        expect(icons).toEqual(expect.arrayContaining(['item-cat:wood', 'item:log', 'item:stone_block']));
        expect(s.marks.some((m) => m.kind === 'toggle')).toBe(true);
      }
      return { cmd: sent[0], s };
    };
    const glyph = run('glyphs');
    const tiles = run('graphics');
    expect(glyph.cmd).toBeDefined();
    expect(tiles.cmd).toEqual(glyph.cmd);
  });

  it('the building panel pictures the building and its held goods; glyph mode records no icons', () => {
    const { w, ctx } = carpenter('t961-building');
    const chest = w.build('chest', w.index(25, 12, Z), 'oak');
    const box = w.readers.of<BuildingsReader>('14').get(chest)?.itemId ?? 0;
    w.spawnItem('log', 'oak', { containerId: (box === 0 ? chest : box) as EntityId }, 1);
    w.step(1);
    const panel = new BuildingPanel();
    panel.open(chest);
    const glyph = surface(36, ROWS);
    drawBuildingPanel(glyph, { col: 0, row: 0, cols: 36, rows: ROWS }, panel, ctx);
    expect(glyph.marks.filter((m) => m.kind === 'icon')).toEqual([]);
    const s = graphics(36, ROWS);
    drawBuildingPanel(s, { col: 0, row: 0, cols: 36, rows: ROWS }, panel, ctx);
    const icons = s.marks.filter((m) => m.kind === 'icon').map((m) => (m.kind === 'icon' ? m.sprite : ''));
    expect(icons[0]).toBe('building:chest');
    expect(icons).toContain('item-cat:wood');
    // Every word of the glyph layout is still there.
    const fold = (t: Surface): string => t.lines().join(' ').replace(/\s+/g, ' ');
    for (const line of panel.lines(ctx)) expect(fold(s)).toContain(line.text.split(' ')[0] as string);
    expect(fold(glyph)).toContain(panel.lines(ctx)[0]?.text ?? '?');
  });
});
