/**
 * T-NEW (owner, workshop list room): in graphics mode the minimap, the level gauge and the camera bar
 * at the map view's bottom right cut a workshop's panel and Build's Workshops list short, so their
 * lists showed few rows. They are not drawn while those are open, and the lists run down to the
 * view's bottom (24 § The minimap and the level gauge). The Workshop panel lists its locked (`○`)
 * recipes toward the bottom: categories with a recipe it can make first, and inside each category
 * the `●` recipes first (`ui-screens/panels.md` § Workshop).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { MemoryStorage } from '@platform/storage';
import type { Rect } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { WorkshopsReader } from '@systems/workshops';
import type { PanelContext } from '@ui/panels/context';
import { OrdersPanel, type RecipeGroupRow } from '@ui/panels/orders';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { TestWorld } from '../../../scenarios/test-world';
import { press, registry, strings } from '../ui-fixture';


const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

async function fortress(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 'owner-ws-room', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1920, height: 1080, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false, graphicsZoom: 2, zoom: 1 }); // Interface size 1: the 120 × 67 grid of 16 px this was written for (graphics Auto is 14 px there since 2026-12-19).
  g.startDisplay('graphics');
  g.render();
  return g;
}

/** The save's built kitchen. */
function kitchen(g: Game): EntityId {
  const buildings = g.host.readers.of<BuildingsReader>('14');
  for (const id of g.host.readers.entities.with(C.Workshop)) {
    if (buildings.get(id)?.state === 'built' && buildings.get(id)?.typeId === 'kitchen') return id;
  }
  throw new Error('no built kitchen');
}

describe('T-NEW the corner boxes give way to a workshop\'s lists', () => {
  it('a workshop\'s panel at 1920 × 1080: no minimap, gauge or camera bar, the panel down to the view\'s last rows; back on Esc', async () => {
    const g = await fortress();
    const boxes = g.fortress.minimap.layout();
    expect(boxes).not.toBeNull();
    const top = Math.min(boxes?.box.row ?? 0, boxes?.gauge.row ?? 0, boxes?.camera?.box.row ?? Infinity);
    g.fortress.openBuilding(kitchen(g));
    g.render();
    expect(g.ui.panel).toBe('workshop');
    expect(g.fortress.minimap.layout()).toBeNull();
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    const side = l.sidebar as Rect;
    // Before, it ended two rows above the boxes; now it runs on past where they stood, to the view's bottom.
    expect(side.row + side.rows).toBeGreaterThan(top);
    expect(side.row + side.rows).toBeGreaterThanOrEqual(l.map.row + l.map.rows - 2);
    g.handleKey(press('Esc'));
    g.render();
    expect(g.ui.panel).toBeNull();
    expect(g.fortress.minimap.layout()?.box).toEqual(boxes?.box);
  });

  it('Build › Workshops hides them too; Build › Furniture keeps them', async () => {
    const g = await fortress();
    g.handleKey(press('b'));
    g.handleKey(press('w'));
    g.render();
    expect(g.fortress.minimap.layout()).toBeNull();
    const side = g.compositor.layout.sidebar as Rect;
    expect(side.row + side.rows).toBeGreaterThanOrEqual(g.compositor.layout.map.row + g.compositor.layout.map.rows - 2);
    g.handleKey(press('Backspace'));
    g.handleKey(press('f'));
    g.render();
    expect(g.ui.panel).toBe('build');
    expect(g.fortress.minimap.layout()).not.toBeNull();
  });
});

describe('T-NEW the Workshop panel lists its locked recipes toward the bottom', () => {
  const Z = 25;
  function carpenter() {
    const w = new TestWorld({ seed: 'owner-ws-locked', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
    w.digRoom(10, 10, Z, 20, 12);
    for (let y = 9; y <= 22; y += 1) for (let x = 9; x <= 30; x += 1) w.discover(w.index(x, y, Z));
    const ctx: PanelContext = {
      readers: w.readers, registry: w.game.registry, strings,
      submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
      focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
    };
    const shop = w.build('carpenter', w.index(11, 11, Z), 'granite');
    w.step(1);
    // One log: what takes one log can be made, a cabinet (two logs) and a shield (a bar) cannot.
    w.spawnItem('log', 'oak', w.index(20, 15, Z), 1);
    return { ctx, shop, orders: new OrdersPanel(), reader: w.readers.of<WorkshopsReader>('12') };
  }

  /** The categories in order, each with whether each recipe can be made, in order. */
  function shape(rows: readonly RecipeGroupRow[], can: (id: string) => boolean): { heading: string; can: boolean[] }[] {
    const out: { heading: string; can: boolean[] }[] = [];
    for (const row of rows) {
      if ('heading' in row) out.push({ heading: row.heading, can: [] });
      else out[out.length - 1]?.can.push(can(row.recipe.id));
    }
    return out;
  }

  it('a carpenter\'s with one log: ● before ○ in every category, the categories with nothing to make last', () => {
    const { ctx, shop, orders, reader } = carpenter();
    const can = (id: string): boolean => reader.isRunnable(id, shop).runnable;
    // In content order some category lists a `○` recipe before a `●` one (a cabinet before a chair).
    const plain = shape(orders.groupRecipes(ctx, orders.workshopRecipes(ctx, shop)), can);
    expect(plain.some((c) => c.can.some((x, k) => !x && c.can.slice(k).includes(true)))).toBe(true);
    const listed = shape(orders.workshopGroups(ctx, shop), can);
    expect(listed.map((c) => c.heading).sort()).toEqual(plain.map((c) => c.heading).sort());
    for (const c of listed) expect(c.can).toEqual([...c.can].sort((a, b) => Number(b) - Number(a)));
    const open = listed.map((c) => c.can.includes(true));
    expect(open).toEqual([...open].sort((a, b) => Number(b) - Number(a)));
    // The open categories and the closed ones each keep alphabetical order.
    const heads = (o: boolean): string[] => listed.filter((_, k) => open[k] === o).map((c) => c.heading);
    expect(heads(true)).toEqual([...heads(true)].sort());
    expect(heads(false)).toEqual([...heads(false)].sort());
    // The keys walk the same order: the first recipe the cursor reaches can be made.
    const first = orders.workshopGroups(ctx, shop).find((r) => 'recipe' in r);
    expect(first !== undefined && 'recipe' in first && can(first.recipe.id)).toBe(true);
  });
});
