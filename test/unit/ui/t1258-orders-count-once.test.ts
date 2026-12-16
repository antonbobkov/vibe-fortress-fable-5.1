/**
 * T-1258: with Orders open, an 80-dwarf fortress ran at 33 ms a frame, even paused (play-test 17,
 * finding 1). Every frame asked each order's status several times (its row, its colour, the Jobs
 * panel's waiting rows), and each asking counted the stock again (`inputLack`'s units at the depot
 * and reserved). A panel now keeps an order's status while the world's stamp holds: a paused frame
 * counts nothing again, and a tick or a command counts afresh.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import { computeLayout } from '@render/cellbuffer';
import type { ItemsReader } from '@systems/items';
import { drawOrdersPanel } from '@ui/panels/orders';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const Z = 25;
const RECT = { col: 0, row: 0, cols: 48, rows: 40 };

function setup(stamped: boolean) {
  const w = new TestWorld({ seed: 't1258', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
  w.digRoom(10, 10, Z, 20, 12);
  for (let y = 9; y <= 22; y += 1) for (let x = 9; x <= 30; x += 1) w.discover(w.index(x, y, Z));
  let commands = 0;
  const host: FortressHost = {
    readers: w.readers,
    registry: w.game.registry,
    ui: defaultUiState(Z),
    submit: (cmd: Command) => { commands += 1; w.submit(cmd); },
    speed: () => 0,
    setSpeed: () => {},
    pan: () => {},
    changeZ: () => {},
    centerOn: () => {},
    home: () => {},
    zoom: () => {},
    layout: () => computeLayout(120, 60, true),
    precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements,
    now: () => 1000,
    ...(stamped ? { worldStamp: () => `${w.readers.calendar.tick}:${commands}` } : {}),
  };
  const screen = new FortressScreen(host, keymap, strings);
  // Two anvils short of iron or steel bars: each order's line counts the bars in stock, at the
  // depot and reserved (13 `countAvailable`, `countMatching`).
  const forge = w.build('forge', w.index(11, 11, Z), 'granite');
  w.spawnItem('bar', 'iron', w.index(22, 15, Z), 1);
  w.spawnItem('bar', 'steel', w.index(23, 15, Z), 2);
  w.step(1);
  for (const recipeId of ['forge_anvil', 'forge_anvil']) {
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: forge, order: { recipeId, mode: 'once', count: 1 } })).toMatchObject({ ok: true });
  }
  w.step(1);
  // Count the items reader's counts.
  const items = w.readers.of<ItemsReader>('13');
  const counted = { n: 0 };
  const available = items.countAvailable.bind(items);
  const matching = items.countMatching.bind(items);
  (items as { countAvailable: ItemsReader['countAvailable'] }).countAvailable = (filter) => { counted.n += 1; return available(filter); };
  (items as { countMatching: ItemsReader['countMatching'] }).countMatching = (filter) => { counted.n += 1; return matching(filter); };
  const draw = (): void => drawOrdersPanel(surface(RECT.cols, RECT.rows), RECT, screen.orders, screen.ctx);
  return { w, screen, counted, draw, submit: (cmd: Command) => screen.ctx.submit(cmd) };
}

describe('T-1258 Orders counts the stock once a tick, not once a frame', () => {
  it('a second paused frame counts nothing; the Jobs panel\'s waiting rows reuse the same statuses', () => {
    const { screen, counted, draw } = setup(true);
    draw();
    const first = counted.n;
    expect(first).toBeGreaterThan(0);
    expect(screen.orders.rows(screen.ctx).map((row) => screen.orders.rowText(screen.ctx, row)))
      .toEqual(['×1 Anvil · needs 5 iron or steel bars, 3 in stock', '×1 Anvil · needs 5 iron or steel bars, 3 in stock']);
    draw();
    draw();
    screen.orders.waiting(screen.ctx);
    expect(counted.n).toBe(first);
  });

  it('a tick or a command counts afresh, and the words follow the stock', () => {
    const { w, screen, counted, draw } = setup(true);
    draw();
    const first = counted.n;
    w.step(1);
    draw();
    expect(counted.n).toBeGreaterThan(first);
    // A command applied while paused (no tick) is seen at once: the bars are forbidden.
    const before = counted.n;
    const bars = w.readers.of<ItemsReader>('13').ofTypes([w.game.registry.table('items').index('bar')]);
    for (const id of bars) screen.ctx.submit({ type: 'ForbidItem', itemId: id, on: true });
    w.game.world.commandPhase(true);
    draw();
    expect(counted.n).toBeGreaterThan(before);
    expect(screen.orders.rowText(screen.ctx, screen.orders.rows(screen.ctx)[0] as never)).toBe('×1 Anvil · waiting for iron or steel bar (0)');
  });

  it('without a world stamp (a bare host) nothing is kept', () => {
    const { counted, draw } = setup(false);
    draw();
    const first = counted.n;
    draw();
    expect(counted.n).toBe(first * 2);
  });
});
