/**
 * T-1378 (play-test 27, finding 9): Stocks' move-to-depot pick of the "seed" row took every turnip
 * seed the farm plot was set to sow. A pick of a row over the rows of like stacks keeps back, whole
 * stacks in ascending order, the seeds of a species' next sowing, and says so (`panels.md` § Depot);
 * a row of like stacks names its seeds and takes them all.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import type { ItemCore } from '@systems/items';
import { drawStocksPanel } from '@ui/panels/stocks';
import type { PanelContext } from '@ui/panels/context';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { surface } from './ui-fixture';

async function picker(seed: string) {
  const g = new Game({ canvas: new MockCanvas(), seed, registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  const registry = g.host.headless.registry;
  const world = g.host.world;
  const core = world.services.items as ItemCore;
  const seedType = registry.table('items').index('seed');
  // Only the seeds this test makes: the embark's go.
  for (const id of world.entities.with(C.Item)) if (world.entities.get(id, C.Item)?.type === seedType) core.destroy(id, 'consumed');
  const map = g.host.readers.map;
  const at = map.index(40, 30, g.ui.z);
  const turnip = registry.table('materials').index('turnip');
  const stacks: EntityId[] = [8, 6, 5].map((n) => core.create(seedType, turnip, at, n));
  // A plot of 10 tiles set to turnip in this season.
  const tiles: number[] = [];
  for (let dx = 0; dx < 10; dx += 1) tiles.push(map.index(36 + dx, 26, g.ui.z));
  const made = world.applyCommand({ type: 'CreateZone', zoneType: 'farm_plot', tiles });
  expect(made.ok).toBe(true);
  const plot = (made as { id?: number }).id ?? g.host.readers.of<{ zonesOfType(t: string): number[] }>('14').zonesOfType('farm_plot')[0]!;
  expect(world.applyCommand({ type: 'SetPlotCrop', zoneId: plot, season: g.host.readers.calendar.season, speciesId: 'turnip' }).ok).toBe(true);
  g.host.step(1);
  const panel = g.fortress.stocks;
  const buildings = world.scheduler.byId('14') as BuildingsSystem;
  expect(world.applyCommand({ type: 'PlaceBuilding', buildingType: 'trade_depot', origin: map.index(45, 8, g.ui.z), orientation: 0, materialChoice: 'granite' }).ok).toBe(true);
  const depot = buildings.lastPlacedBuilding;
  buildings.completeNow(depot, registry.table('materials').index('granite'), 0);
  panel.startDepot(depot);
  g.fortress.openPanel('stocks');
  const notices: string[] = [];
  const ctx: PanelContext = { ...g.fortress.ctx, submit: () => {}, openPanel: () => {}, notice: (text: string) => { notices.push(text); } };
  const draw = () => { const s = surface(60, 40); drawStocksPanel(s, { col: 0, row: 0, cols: 60, rows: 40 }, panel, ctx); return s; };
  return { g, panel, ctx, draw, stacks, notices };
}

describe('T-1378 the depot pick keeps the seeds a farm sows', () => {
  it('the seed row keeps back whole stacks for the plot\'s 10 tiles, says so, and sends the rest', async () => {
    const { panel, ctx, draw, stacks, notices } = await picker('t1378-keep');
    while (panel.selectedNode(ctx) !== 'seed') panel.move(1, ctx);
    panel.toggleDepot(ctx);
    // 19 seeds, 10 to sow: stacks stay in ascending id until 10 or more do; the rest go.
    const ordered = stacks.map((id, k) => ({ id, n: [8, 6, 5][k]! })).sort((a, b) => a.id - b.id);
    let stays = 0;
    const kept = ordered.filter((s) => { if (stays >= 10) return false; stays += s.n; return true; });
    const going = ordered.filter((s) => !kept.includes(s));
    expect(stays).toBeGreaterThanOrEqual(10);
    expect([...panel.depotChosen].sort((a, b) => a - b)).toEqual(going.map((s) => s.id));
    const n = 19 - stays;
    expect(panel.depotUnits(ctx)).toMatchObject({ n, kept: stays });
    expect(draw().lines().join('\n')).toContain(`[t] move ${n} (${stays} seeds kept)`);
    panel.confirmDepot(ctx);
    expect(notices.at(-1)).toMatch(new RegExp(`^${n} goods marked for .*\\. Kept ${stays} turnip seeds for Farm plot #1\\.$`));
  });

  it('a second Space takes the pick back, kept seeds and all', async () => {
    const { panel, ctx } = await picker('t1378-toggle');
    while (panel.selectedNode(ctx) !== 'seed') panel.move(1, ctx);
    panel.toggleDepot(ctx);
    panel.toggleDepot(ctx);
    expect(panel.depotChosen.size).toBe(0);
    expect(panel.depotUnits(ctx)).toMatchObject({ n: 0, kept: 0 });
  });

  it('the turnip row of like stacks names its seeds and takes them all', async () => {
    const { panel, ctx, stacks } = await picker('t1378-row');
    while (panel.selectedNode(ctx) !== 'seed') panel.move(1, ctx);
    panel.tree.expanded.add('seed');
    panel.move(1, ctx);
    expect(panel.selectedNode(ctx)).toMatch(/^stacks:/);
    panel.toggleDepot(ctx);
    expect([...panel.depotChosen].sort((a, b) => a - b)).toEqual([...stacks].sort((a, b) => a - b));
    expect(panel.depotUnits(ctx).kept).toBe(0);
  });
});
