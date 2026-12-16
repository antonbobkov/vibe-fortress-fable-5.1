/**
 * T-1169 (the owner's pick, C): after Add order from a workshop the game no longer drops from the
 * workshop's cards to the plain Orders list. `Enter` goes back to the Workshop panel, its Orders rows
 * showing "+N more" and then the newest orders, the new one lit (A); the Orders panel draws each order
 * as a card like a recipe's in graphics mode, edged by its status, the new order selected (B).
 * `panels.md` §§ Orders, Add order, Workshop; 24 § Graphical interface › Graphical layouts.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import type { Rect } from '@render/cellbuffer';
import type { PanelContext } from '@ui/panels/context';
import { drawOrdersPanel, drawWorkshopPanel, OrdersPanel } from '@ui/panels/orders';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import type { WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../../scenarios/test-world';
import { press, strings, surface } from '../ui-fixture';

const Z = 25;
const COLS = 36;
const ROWS = 44;
const RECT: Rect = { col: 0, row: 0, cols: COLS, rows: ROWS };

function graphics(): Surface {
  const s = surface(COLS, ROWS);
  s.mode = 'graphics';
  return s;
}

function carpenter(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
  w.digRoom(10, 10, Z, 20, 12);
  for (let y = 9; y <= 22; y += 1) for (let x = 9; x <= 30; x += 1) w.discover(w.index(x, y, Z));
  const shop = w.build('carpenter', w.index(11, 11, Z), 'granite');
  w.spawnItem('log', 'oak', w.index(20, 15, Z), 3);
  w.step(1);
  const opened: (string | null)[] = [];
  const sent: Command[] = [];
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>(),
    submit: (cmd: Command) => { sent.push(cmd); expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    focusOn: () => {}, look: () => {}, openPanel: (id) => { opened.push(id); }, shiftClick: () => false,
  };
  const orders = new OrdersPanel();
  const reader = w.readers.of<WorkshopsReader>('12');
  /** Order a recipe at the workshop straight away, as a command. */
  const order = (recipeId: string, mode: 'once' | 'maintain' = 'once', n = 1): void => {
    ctx.submit({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId, mode, remaining: mode === 'once' ? n : 1, threshold: mode === 'maintain' ? n : 0, priority: 5, materialFilter: null } });
  };
  return { w, ctx, orders, shop, opened, sent, reader, order };
}

/** Add order from the workshop's `[n]`, the highlight moved to the recipe making `item`, and `Enter`. */
function addAtWorkshop(env: ReturnType<typeof carpenter>, item: string): void {
  env.orders.workshopAction(env.ctx, env.shop, 'new', () => {});
  env.orders.pickerKey(env.ctx, press('↓'));
  env.orders.pickerKey(env.ctx, press('↑'));
  for (let k = 0; k < 60 && env.orders.pickerRecipe(env.ctx)?.outputs[0]?.item !== item; k += 1) env.orders.pickerKey(env.ctx, press('↓'));
  expect(env.orders.pickerRecipe(env.ctx)?.outputs[0]?.item).toBe(item);
  env.orders.pickerKey(env.ctx, press('Enter'));
}

/** The row of the surface whose text contains `text`. */
const rowOf = (s: Surface, text: string): number => s.lines().findIndex((line) => line.includes(text));
const cards = (s: Surface): UiMark[] => s.marks.filter((m) => m.kind === 'card');

describe('T-1169 A: Enter in Add order from a workshop goes back to the Workshop panel, the new order lit', () => {
  it('Enter closes Add order back to the workshop, and its Orders rows light the new order (both modes)', () => {
    const env = carpenter('t1169-a-back');
    addAtWorkshop(env, 'barrel');
    expect(env.orders.picker.open).toBe(false);
    expect(env.opened).toEqual(['orders', 'workshop']);
    expect(env.reader.ordersOf(env.shop)).toHaveLength(1);
    // Glyph mode: the order's row is inverted (the focus); graphics mode: a brass row over it.
    const glyph = surface(COLS, ROWS);
    drawWorkshopPanel(glyph, RECT, env.shop, env.orders, env.ctx);
    const at = rowOf(glyph, 'Barrel · queued');
    expect(at).toBeGreaterThan(0);
    expect(glyph.cells.get(1, at).bg).toEqual(glyph.theme.text);
    const s = graphics();
    drawWorkshopPanel(s, RECT, env.shop, env.orders, env.ctx);
    const row = rowOf(s, 'Barrel · queued');
    expect(s.marks.find((m) => m.kind === 'row' && m.selected && m.rect.row === row && m.rect.rows === 1)).toBeDefined();
    // A workshop opened afresh lights none.
    env.orders.added = null;
    const plain = graphics();
    drawWorkshopPanel(plain, RECT, env.shop, env.orders, env.ctx);
    expect(plain.marks.some((m) => m.kind === 'row' && m.selected && m.rect.row === rowOf(plain, 'Barrel · queued'))).toBe(false);
  });

  it('with more orders than the rows hold: "+N more" first, then the newest orders, the new one last and lit', () => {
    const env = carpenter('t1169-a-more');
    for (const id of ['make_chair_wood', 'make_table_wood', 'make_bucket', 'make_bin']) env.order(id);
    const before = surface(COLS, ROWS);
    drawWorkshopPanel(before, RECT, env.shop, env.orders, env.ctx);
    // Before an order is added the rows start at the oldest, "+N more" last.
    const foot = rowOf(before, 'Orders (4)');
    expect(before.lines()[foot + 1]).toContain('Chair');
    expect(before.lines()[foot + 3]).toContain('+2 more');
    addAtWorkshop(env, 'barrel');
    expect(env.reader.ordersOf(env.shop)).toHaveLength(5);
    const s = graphics();
    drawWorkshopPanel(s, RECT, env.shop, env.orders, env.ctx);
    const lines = s.lines();
    const head = rowOf(s, 'Orders (5)');
    expect(lines[head + 1]).toContain('+3 more');
    expect(lines[head + 2]).toContain('Bin');
    expect(lines[head + 3]).toContain('Barrel');
    expect(s.marks.find((m) => m.kind === 'row' && m.selected && m.rect.row === head + 3)).toBeDefined();
    expect(lines.join('\n')).not.toContain('Chair');
    // "+3 more" opens the workshop's orders, as before.
    let action = '';
    const clicks = graphics();
    drawWorkshopPanel(clicks, RECT, env.shop, env.orders, env.ctx, (a) => { action = a; });
    clicks.hitAt(3, head + 1)?.action();
    expect(action).toBe('orders');
  });

  it('[o] its orders from there selects the lit order in the Orders list', () => {
    const env = carpenter('t1169-a-its-orders');
    for (const id of ['make_chair_wood', 'make_table_wood', 'make_bucket']) env.order(id);
    addAtWorkshop(env, 'barrel');
    env.orders.workshopAction(env.ctx, env.shop, 'orders', () => {});
    const row = env.orders.selectedRow(env.ctx);
    expect(row?.kind === 'live' ? env.reader.recipe(row.entry.order.recipe)?.id : '').toBe('make_barrel');
  });
});

describe('T-1169 B: the Orders panel draws each order as a card in graphics mode', () => {
  it('each order a card one row tall (T-1255): its output\'s picture one cell square, edged by its status, its inputs in its tooltip; glyph mode keeps its rows', () => {
    const env = carpenter('t1169-b-cards');
    env.order('make_barrel');
    // Kept at 1 with none in stock waits for nothing: a bed lacks its cloth, so it waits.
    env.order('make_bed');
    env.w.spawnItem('bucket', 'oak', env.w.index(21, 15, Z), 2);
    env.order('make_bucket', 'maintain', 1);
    env.w.step(1);
    env.orders.workshopId = env.shop;
    const kinds = env.orders.rows(env.ctx).map((row) => env.orders.status(env.ctx, row).kind);
    expect(kinds[0]).toMatch(/^(queued|in_progress)$/);
    expect(kinds[1]).not.toMatch(/^(queued|in_progress|stocked|done)$/);
    expect(kinds[2]).toBe('stocked');

    const glyph = surface(COLS, ROWS);
    drawOrdersPanel(glyph, RECT, env.orders, env.ctx);
    expect(glyph.marks.some((m) => m.kind === 'card' || m.kind === 'icon')).toBe(false);
    const barrel = rowOf(glyph, 'Barrel');
    expect(glyph.lines()[barrel + 1]).toContain('Bed');

    const s = graphics();
    drawOrdersPanel(s, RECT, env.orders, env.ctx);
    // The first order is selected (brass); the others are cards in their status's tone.
    const top = rowOf(s, 'Barrel');
    expect(s.marks.find((m) => m.kind === 'row' && m.selected)).toMatchObject({ rect: { row: top, rows: 1 } });
    const bed = rowOf(s, 'Bed');
    const bucket = rowOf(s, 'Bucket');
    expect(bed).toBe(top + 1);
    expect(cards(s).find((m) => m.rect.row === bed)).toMatchObject({ tone: 'danger' });
    expect(cards(s).find((m) => m.rect.row === bucket)).toMatchObject({ tone: 'note' });
    // Pictures: each order's output one cell square at its left; its input (a log) is named in its tooltip, not drawn.
    const icons = s.marks.filter((m): m is Extract<UiMark, { kind: 'icon' }> => m.kind === 'icon');
    expect(icons.find((m) => m.rect.row === top && m.rect.col === 1)).toMatchObject({ sprite: 'item:barrel', rect: { cols: 1, rows: 1 } });
    expect(icons.some((m) => m.sprite === 'item:log')).toBe(false);
    expect(s.tooltipAt(4, top)?.text.toLowerCase()).toContain('log');
    // No lock on an order's card, and no picture in the blank cell before the list.
    expect(icons.some((m) => m.sprite === 'icon:ui/lock')).toBe(false);
    expect(icons.some((m) => m.rect.col === 0 && m.rect.row > 0)).toBe(false);
    // Selecting another order makes its card brass, and the first a card in its own tone.
    env.orders.move(1, env.ctx);
    const next = graphics();
    drawOrdersPanel(next, RECT, env.orders, env.ctx);
    expect(cards(next).find((m) => m.rect.row === top)).toMatchObject({ tone: 'trade' });
    expect(next.marks.find((m) => m.kind === 'row' && m.selected)).toMatchObject({ rect: { row: bed } });
  });

  it('Enter in Add order opened from the Orders list selects the new order there', () => {
    const env = carpenter('t1169-b-select');
    for (const id of ['make_chair_wood', 'make_table_wood', 'make_bucket']) env.order(id);
    env.orders.workshopAction(env.ctx, env.shop, 'orders', () => {});
    expect(env.orders.list.selected).toBe(0);
    env.orders.key(env.ctx, press('n'));
    expect(env.orders.picker.open).toBe(true);
    for (let k = 0; k < 60 && env.orders.pickerRecipe(env.ctx)?.outputs[0]?.item !== 'barrel'; k += 1) env.orders.pickerKey(env.ctx, press('↓'));
    env.orders.pickerKey(env.ctx, press('Enter'));
    // No way back to the workshop: the list stays, the new order selected.
    expect(env.opened).toEqual(['orders']);
    const row = env.orders.selectedRow(env.ctx);
    expect(row?.kind === 'live' ? env.reader.recipe(row.entry.order.recipe)?.id : '').toBe('make_barrel');
    expect(env.orders.list.selected).toBe(3);
  });

  it('a running game adds the order at the next tick: the list selects it once it stands in the queue', () => {
    const env = carpenter('t1169-b-later');
    env.order('make_chair_wood');
    const queued: Command[] = [];
    const ctx: PanelContext = { ...env.ctx, submit: (cmd) => { queued.push(cmd); } };
    env.orders.workshopAction(ctx, env.shop, 'orders', () => {});
    env.orders.key(ctx, press('n'));
    for (let k = 0; k < 60 && env.orders.pickerRecipe(ctx)?.outputs[0]?.item !== 'barrel'; k += 1) env.orders.pickerKey(ctx, press('↓'));
    env.orders.pickerKey(ctx, press('Enter'));
    expect(env.orders.list.selected).toBe(0);
    for (const cmd of queued) expect(env.w.game.world.applyCommand(cmd)).toMatchObject({ ok: true });
    drawOrdersPanel(graphics(), RECT, env.orders, ctx);
    expect(env.orders.list.selected).toBe(1);
  });
});
