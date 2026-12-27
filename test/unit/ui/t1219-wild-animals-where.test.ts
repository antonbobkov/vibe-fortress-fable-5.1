/**
 * T-1219 (play-test 12): each row of the Animals panel's Wild tab says where its
 * animal is, its distance and compass point from the hearth (the wagon with no hearth) and the
 * levels between them, and a click on the row or `Enter` chooses it and centres the view on the
 * animal, on its level (`panels.md` § Animals). The beast hints say what the tab does.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import type { AnimalsReader } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import { drawAnimalsPanel, wildWhere } from '@ui/panels/animals';
import type { Surface } from '@ui/surface';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, surface } from './ui-fixture';

const registry = loadContent();

/** A new fortress with a bear `dx`, `dy` tiles from the wagon on the surface, out of view. */
async function withBear(dx: number, dy: number): Promise<{ g: Game; bear: number; at: { x: number; y: number; z: number } }> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't-new-wild-where', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080 });
  await g.start({ embark: 'default' });
  g.changeSettings({ hints: false });
  const b = g.host.readers.of<BuildingsReader>('14');
  expect(b.hearth()).toBe(0);
  const map = g.host.readers.map;
  const wagon = map.unpack(b.get(b.wagon())?.origin ?? 0);
  const x = wagon.x + dx;
  const y = wagon.y + dy;
  const z = map.columnSurfaceZ(x, y);
  const bear = g.host.world.services.spawn.creature(registry.table('creatures').index('bear'), map.index(x, y, z), 'wild');
  g.host.step(1);
  expect(g.host.readers.of<AnimalsReader>('08').wildList()).toContain(bear);
  const p = g.host.readers.entities.get(bear, C.Position);
  if (p === undefined) throw new Error('no bear');
  // The view on the map's corner farthest from the bear, a level up: the bear is out of view.
  g.centerOn(p.x < map.w / 2 ? map.w - 1 : 0, p.y < map.h / 2 ? map.h - 1 : 0, p.z + 1, true);
  return { g, bear, at: { x: p.x, y: p.y, z: p.z } };
}

/** Whether a tile is drawn in the map view, clear of the open panel. */
function inView(g: Game, at: { x: number; y: number; z: number }): boolean {
  if (g.ui.z !== at.z) return false;
  const p = g.mapView.screenOf(at);
  const side = g.compositor.layout.sidebar;
  return p !== null && (side === null || p.x < side.col * g.atlas.cellPx);
}

function wildRows(g: Game): string[] {
  const s: Surface = surface(36, 32);
  g.fortress.animals.tab = 1;
  drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows: 32 }, g.fortress.animals, g.fortress.ctx);
  return s.lines().map((line) => line.trimEnd().replace(/^ /, ''));
}

describe('T-1219 the Wild tab says where each animal is and goes to it', () => {
  it('a row names its distance and compass point from the wagon, and the levels between', async () => {
    const { g, bear, at } = await withBear(-20, 20);
    const wagonZ = g.host.readers.map.unpack(g.host.readers.of<BuildingsReader>('14').get(g.host.readers.of<BuildingsReader>('14').wagon())?.origin ?? 0).z;
    const dz = at.z - wagonZ;
    const where = `28 SW${dz > 0 ? ` ↑${dz}` : dz < 0 ? ` ↓${-dz}` : ''}`;
    expect(wildWhere(g.fortress.ctx, bear)).toBe(where);
    const rows = wildRows(g);
    expect(rows[2]).toMatch(/^Species +Hunt +Where +Doing$/u);
    const row = rows.find((line) => line.startsWith('bear'));
    expect(row, rows.join('\n')).toContain(where);
    expect(rows.join('\n')).toContain('[h] hunt toggle  [Enter] go to it');
  });

  it('a name has the room Where and Doing leave: which of the cave beasts it is can be read', async () => {
    const { g, at } = await withBear(-20, 20);
    const map = g.host.readers.map;
    for (const [k, id] of ['cave_crab', 'wild_horse', 'mountain_goat'].entries()) {
      g.host.world.services.spawn.creature(registry.table('creatures').index(id), map.index(at.x + k, at.y + 2, map.columnSurfaceZ(at.x + k, at.y + 2)), 'wild');
    }
    const rows = wildRows(g).join('\n');
    expect(rows).toMatch(/cave crab x\d/);
    expect(rows).toMatch(/wild horse x\d/);
    expect(rows).toMatch(/mountain » x\d/);
  });

  it('the compass points: north up the map, east to its right', async () => {
    const { g, bear } = await withBear(0, -12);
    expect(wildWhere(g.fortress.ctx, bear)).toMatch(/^12 N( [↑↓]\d+)?$/u);
    const map = g.host.readers.map;
    const p = g.host.readers.entities.get(bear, C.Position);
    if (p === undefined) throw new Error('no bear');
    // Moved east of the wagon (its column's surface), the bear reads east.
    const wagon = map.unpack(g.host.readers.of<BuildingsReader>('14').get(g.host.readers.of<BuildingsReader>('14').wagon())?.origin ?? 0);
    const east = g.host.world.services.spawn.creature(registry.table('creatures').index('bear'), map.index(wagon.x + 9, wagon.y + 1, map.columnSurfaceZ(wagon.x + 9, wagon.y + 1)), 'wild');
    expect(wildWhere(g.fortress.ctx, east)).toMatch(/^9 E( [↑↓]\d+)?$/u);
  });

  it('`n`, `2`, `Enter` centres the view on the animal, on its level', async () => {
    const { g, at } = await withBear(-30, 25);
    expect(inView(g, at)).toBe(false);
    g.handleKey(press('n'));
    g.handleKey(press('2'));
    g.render();
    expect(g.fortress.animals.tab).toBe(1);
    g.handleKey(press('Enter'));
    g.render();
    expect(g.ui.panel).toBe('animals');
    expect(g.ui.z).toBe(at.z);
    expect(inView(g, at)).toBe(true);
  });

  it('a click on a Wild row chooses it and centres the view on its animal', async () => {
    const { g, at } = await withBear(25, 22);
    expect(inView(g, at)).toBe(false);
    g.handleKey(press('n'));
    g.handleKey(press('2'));
    g.render();
    const lines = (g.fortress as unknown as { last: Surface }).last.lines();
    const row = lines.findIndex((line) => /bear x1/u.test(line));
    expect(row, lines.join('\n')).toBeGreaterThan(0);
    const col = (lines[row] as string).indexOf('bear');
    const cell = g.atlas.cellPx;
    const css = g.cssPx((col + 1.5) * cell, (row + 0.5) * cell);
    const click = { x: css.x, y: css.y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
    g.pointerDown(click);
    g.pointerUp(click);
    g.render();
    expect(g.ui.z).toBe(at.z);
    expect(inView(g, at)).toBe(true);
  });

  it('the beast hints say what the Wild tab does', () => {
    const hints = registry.table<{ id: string; text: string }>('hints');
    for (const id of ['hint_predator', 'hint_predator_open']) expect(hints.byId(id)?.text).toContain('[n] then [2] says where it is; a click on its row shows it.');
  });
});
