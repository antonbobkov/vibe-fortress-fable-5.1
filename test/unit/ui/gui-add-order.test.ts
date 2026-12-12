/**
 * T-NEW: Add order and the material list in graphics mode (`ui-screens/panels.md` § Add order; 24 §
 * Graphical interface › Graphical layouts). The owner's play-test: a workshop's panel draws its
 * recipes as cards with pictures, then `[n] new order` dropped into a plain text list. Add order now
 * draws its recipes as the Workshop panel's cards, its focused field brass and its values as plates,
 * and the material list pictures each option; every key and click does what it did. Glyph mode
 * draws as before (the render goldens and the panels' own tests).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import type { Rect } from '@render/cellbuffer';
import type { PanelContext } from '@ui/panels/context';
import { drawOrdersPanel, OrdersPanel } from '@ui/panels/orders';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { TestWorld } from '../../scenarios/test-world';
import { hexOf, press, strings, surface } from './ui-fixture';

const Z = 25;
const COLS = 36;
const ROWS = 40;
const RECT: Rect = { col: 0, row: 0, cols: COLS, rows: ROWS };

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
  w.spawnItem('log', 'oak', w.index(20, 15, Z), 3);
  w.step(1);
  const sent: Command[] = [];
  return { w, sent, ctx: context(w, sent), shop };
}

/** Add order opened from the workshop, as its `[n]` opens it. */
function picker(seed: string) {
  const env = carpenter(seed);
  const orders = new OrdersPanel();
  orders.workshopAction(env.ctx, env.shop, 'new', () => {});
  return { ...env, orders };
}

const icons = (s: Surface): string[] => s.marks.flatMap((m) => (m.kind === 'icon' ? [m.sprite] : []));
const cardMarks = (s: Surface): UiMark[] => s.marks.filter((m) => m.kind === 'card' || (m.kind === 'row' && m.selected && m.rect.rows > 1));

describe('T-NEW Add order and the material list in graphics mode', () => {
  it('Add order from a workshop draws its recipes as the Workshop panel\'s cards, under the workshop\'s picture', () => {
    const { orders, ctx } = picker('gui-add-order-cards');
    const glyph = surface(COLS, ROWS);
    drawOrdersPanel(glyph, RECT, orders, ctx);
    // Glyph mode: the list as before, no cards and no pictures.
    expect(glyph.marks.some((m) => m.kind === 'card' || m.kind === 'icon')).toBe(false);
    expect(glyph.lines()[0]).toContain('Add order');

    const s = graphics(COLS, ROWS);
    drawOrdersPanel(s, RECT, orders, ctx);
    // The workshop's picture before the title, the title two cells in.
    expect(s.marks.find((m) => m.kind === 'icon' && m.rect.row === 0)).toMatchObject({ sprite: 'building:carpenter', rect: { col: 1 } });
    expect(s.lines()[0]?.slice(3)).toMatch(/^Add order/);
    // Cards, three lines at least, each with its output's picture two cells square and its inputs'.
    const cards = cardMarks(s);
    expect(cards.length).toBeGreaterThan(3);
    for (const card of cards) expect(card.rect.rows).toBeGreaterThanOrEqual(3);
    const twoSquare = s.marks.filter((m) => m.kind === 'icon' && m.rect.cols === 2 && m.rect.rows === 2);
    expect(twoSquare.length).toBeGreaterThan(cards.length);
    expect(icons(s)).toEqual(expect.arrayContaining(['item:barrel', 'item:log']));
    // A recipe that cannot be made is locked.
    expect(icons(s)).toContain('icon:ui/lock');
    // The selected recipe's card is brass.
    expect(s.marks.some((m) => m.kind === 'row' && m.selected && m.rect.rows >= 3)).toBe(true);
  });

  it('the focused field is a brass row in place of its ▶, and the values are plates', () => {
    const { orders, ctx } = picker('gui-add-order-fields');
    orders.pickerKey(ctx, press('Tab'));
    orders.pickerKey(ctx, press('Tab'));
    expect(orders.picker.field).toBe('mode');
    const glyph = surface(COLS, ROWS);
    drawOrdersPanel(glyph, RECT, orders, ctx);
    // The glyph set draws `▶` as `►`.
    const modeRow = glyph.lines().findIndex((line) => /[▶►] Mode/.test(line));
    expect(modeRow).toBeGreaterThan(0);

    const s = graphics(COLS, ROWS);
    drawOrdersPanel(s, RECT, orders, ctx);
    const lines = s.lines();
    const row = lines.findIndex((line) => line.includes('Mode') && line.includes('once'));
    expect(row).toBe(modeRow);
    expect(lines.join('\n')).not.toMatch(/[▶►]/);
    expect(s.marks.find((m) => m.kind === 'row' && m.rect.row === row && m.rect.rows === 1)).toMatchObject({ selected: true });
    // The mode's and the material's values are plates; the workshop's, fixed here, is greyed.
    const plates = s.marks.filter((m) => m.kind === 'button' && m.rect.row > row - 2);
    expect(plates.filter((m) => m.kind === 'button' && m.state === 'normal').length).toBeGreaterThanOrEqual(2);
    expect(plates.some((m) => m.kind === 'button' && m.state === 'disabled' && lines[m.rect.row]?.includes('Where'))).toBe(true);
    // A click on the mode's plate steps it, as a click on its row does in glyph mode.
    const plate = plates.find((m) => m.rect.row === row);
    expect(plate).toBeDefined();
    s.hitAt((plate as UiMark).rect.col + 1, row)?.action();
    expect(orders.picker.mode).toBe('maintain');
  });

  it('a click on a card selects it and a second click adds the order; PageDown moves by the cards a screen holds', () => {
    const { orders, ctx, sent, shop } = picker('gui-add-order-click');
    const s = graphics(COLS, ROWS);
    drawOrdersPanel(s, RECT, orders, ctx);
    const cards = cardMarks(s);
    const second = cards[1] as UiMark;
    s.hitAt(second.rect.col + 6, second.rect.row + 1)?.action();
    expect(orders.picker.list.selected).toBe(1);
    expect(orders.picker.chosen).toBe(true);
    const again = graphics(COLS, ROWS);
    drawOrdersPanel(again, RECT, orders, ctx);
    const chosen = cardMarks(again)[1] as UiMark;
    again.hitAt(chosen.rect.col + 6, chosen.rect.row)?.action();
    expect(sent.find((c) => c.type === 'AddWorkOrder')).toMatchObject({ workshopId: shop });
    expect(orders.picker.open).toBe(false);

    // A page is the cards a screen holds, not its rows.
    orders.workshopAction(ctx, shop, 'new', () => {});
    const page = graphics(COLS, ROWS);
    drawOrdersPanel(page, RECT, orders, ctx);
    const shown = cardMarks(page).length;
    orders.pickerKey(ctx, press('PageDown'));
    expect(orders.picker.list.selected).toBeGreaterThan(0);
    expect(orders.picker.list.selected).toBeLessThanOrEqual(shown);
  });

  it('the material list pictures each option: the order\'s picture in that material\'s colour', () => {
    const { w, orders, ctx, shop } = picker('gui-add-order-materials');
    // Pick the barrel and add it, then open its material list as the workshop's `[f]` does.
    while (orders.pickerRecipe(ctx)?.outputs[0]?.item !== 'barrel') orders.pickerKey(ctx, press('↓'));
    orders.pickerAdd(ctx);
    orders.workshopAction(ctx, shop, 'material', () => {});
    expect(orders.materialOpen).toBe(true);
    const options = orders.materialOptions(ctx);
    const oak = options.findIndex((o) => o.id === 'oak');
    expect(oak).toBeGreaterThan(0);

    const glyph = surface(COLS, ROWS);
    drawOrdersPanel(glyph, RECT, orders, ctx);
    expect(glyph.marks.some((m) => m.kind === 'icon')).toBe(false);

    const s = graphics(COLS, ROWS);
    drawOrdersPanel(s, RECT, orders, ctx);
    // The order's picture before the title, and one before each option shown, in the blank cell.
    expect(s.marks.find((m) => m.kind === 'icon' && m.rect.row === 0)).toMatchObject({ sprite: 'item:barrel' });
    const rows = s.marks.filter((m) => m.kind === 'icon' && m.rect.col === 0 && m.rect.row >= 1);
    expect(rows.length).toBe(Math.min(options.length, ROWS - 3));
    expect(rows.every((m) => m.kind === 'icon' && m.sprite === 'item:barrel')).toBe(true);
    // The oak row's picture is in oak's colour; any material's in the barrel's own.
    const oakColour = w.game.registry.table<{ id: string; color?: string }>('materials').byId('oak')?.color as string;
    const fgAt = (row: number): string => hexOf(s.cells.get(0, row).fg);
    expect(fgAt(1 + oak)).toBe(hexOf(s.color(oakColour)));
    expect(fgAt(1)).not.toBe(fgAt(1 + oak));
    // Enter on a row chooses it, as in glyph mode.
    orders.materials.selected = oak;
    orders.materialKey(ctx, press('Enter'));
    expect(orders.materialOpen).toBe(false);
  });
});
