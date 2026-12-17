/**
 * T-1318: the move-to-depot picker marks what is picked, a click puts its cursor on the row (and
 * leaves the filter field), and under a filter a row counts and picks only its matching stacks.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import type { ItemCore } from '@systems/items';
import { drawStocksPanel } from '@ui/panels/stocks';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, surface } from './ui-fixture';

async function picker(seed: string) {
  const g = new Game({ canvas: new MockCanvas(), seed, registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  const registry = g.host.headless.registry;
  const core = g.host.world.services.items as ItemCore;
  const at = g.host.readers.map.index(40, 30, g.ui.z);
  const log = registry.table('items').index('log');
  const willow = Array.from({ length: 4 }, () => core.create(log, registry.table('materials').index('willow'), at));
  g.host.step(1);
  const panel = g.fortress.stocks;
  panel.startDepot(1);
  g.fortress.openPanel('stocks');
  const draw = () => { const s = surface(36, 32); drawStocksPanel(s, { col: 0, row: 0, cols: 36, rows: 32 }, panel, g.fortress.ctx); return s; };
  return { g, panel, draw, willow };
}

describe('T-1318 the move-to-depot picker', () => {
  it('Space marks the row with a filled box, its parent with a part-box', async () => {
    const { g, panel, draw, willow } = await picker('t1318-marks');
    panel.tree.expanded.add('wood');
    while (panel.selectedNode(g.fortress.ctx) !== 'wood') panel.move(1, g.fortress.ctx);
    expect(draw().lines().find((l) => l.includes('wood'))).toContain('[ ]');
    g.fortress.key(press('Space'));
    expect(panel.depotChosen.size).toBeGreaterThan(0);
    const lines = draw().lines();
    expect(lines.find((l) => l.includes('wood'))).toContain('[■]');
    // One stack of the branch picked: the part-box.
    panel.depotChosen.clear();
    panel.depotChosen.add(willow[0]!);
    expect(panel.depotMark(g.fortress.ctx, 'wood')).toBe('partial');
  });

  it('a click puts the cursor on the row, and a filter field it leaves keeps it there', async () => {
    const { g, panel, draw } = await picker('t1318-click');
    panel.filter.focused = true;
    const s = draw();
    const row = s.lines().findIndex((l) => / wood /.test(l));
    s.hitAt(3, row)?.action();
    expect(panel.selectedNode(g.fortress.ctx)).toBe('wood');
    expect(panel.filter.focused).toBe(false);
    panel.filter.focused = true;
    g.fortress.key(press('Enter'));
    expect(panel.selectedNode(g.fortress.ctx)).toBe('wood');
  });

  it('under a filter a parent counts and picks only its matching stacks', async () => {
    const { g, panel, draw, willow } = await picker('t1318-filter');
    panel.filter.value = 'willow';
    const lines = draw().lines();
    const wood = lines.find((l) => / wood /.test(l)) ?? '';
    expect(wood).toMatch(/ wood +.* 4 /);
    while (panel.selectedNode(g.fortress.ctx) !== 'wood') panel.move(1, g.fortress.ctx);
    panel.toggleDepot(g.fortress.ctx);
    expect([...panel.depotChosen].sort()).toEqual([...willow].sort());
  });
});
