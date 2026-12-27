/**
 * T-1233 (play-test 13, finding 3): in graphics mode a panel laid over the map that would reach the
 * corner boxes (the camera bar, the level gauge, the minimap) stops two rows above them, a row of
 * map between, and is drawn into those rows: its lists scroll, the cursor keeping the chosen row in
 * view. The boxes never move for a laid-over panel (before, they stepped left of it, into the middle
 * of the map, over the stockpile just made). A panel that does not reach them is as before
 * (24 § Fortress screen layout, § The minimap and the level gauge).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import type { EntityId, TileIndex } from '@core/types';
import { press, registry } from '../ui-fixture';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';

interface Zoner { readonly lastCreatedZone: EntityId }

async function fortress(width = 1920, height = 1080): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1233-boxes', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width, height });
  g.changeSettings({ hints: false, zoom: 1 }); // Interface size 1: the 120 × 67 grid of 16 px this was written for (graphics Auto is 14 px there since 2026-12-19).
  g.startDisplay('graphics');
  await g.start({ embark: 'default' });
  g.host.step(2);
  g.render();
  expect(g.display).toBe('graphics');
  return g;
}

/** A new, empty stockpile of 3 × 2 tiles by the wagon, its editor open (as `z`, `s` and a drag leave it). */
function newStockpile(g: Game): EntityId {
  const world = g.host.world;
  const map = g.host.readers.map;
  const c = g.mapView.centre();
  const z = g.ui.z;
  const tiles: TileIndex[] = [];
  for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 3; dx += 1) tiles.push(map.index(Math.floor(c.x) + 3 + dx, Math.floor(c.y) + 3 + dy, z) as TileIndex);
  const r = world.applyCommand({ type: 'CreateZone', zoneType: 'stockpile', tiles });
  if (!r.ok) throw new Error(r.reason ?? 'CreateZone');
  const id = (world.scheduler.byId('14') as unknown as Zoner).lastCreatedZone;
  g.fortress.openPanel('zones');
  g.fortress.zones.selectZone(id);
  g.render();
  return id;
}

/** The corner boxes' rects and the highest row of them. */
function boxes(g: Game): { rects: Rect[]; top: number } {
  const l = g.fortress.minimap.layout();
  if (l === null) throw new Error('no minimap');
  const rects = [l.box, l.gauge, ...(l.camera === null ? [] : [l.camera.box])];
  return { rects, top: Math.min(...rects.map((r) => r.row)) };
}

/** The `row` marks of the stockpile's category tiles in the sidebar, the chosen one's index among them. */
function tiles(g: Game): { rows: Rect[]; chosen: number } {
  const s = g.uiSurface;
  const side = g.compositor.layout.sidebar;
  if (s === null || side === null) throw new Error('no panel');
  const marks = s.marks.filter((m): m is Extract<typeof m, { kind: 'row' }> => m.kind === 'row' && m.rect.rows === 2 && m.rect.col >= side.col);
  return { rows: marks.map((m) => m.rect), chosen: marks.findIndex((m) => m.selected) };
}

const ptrAt = (g: Game, col: number, row: number): { x: number; y: number } => {
  const cell = g.atlas.cellPx;
  return g.cssPx(col * cell + cell / 2, row * cell + cell / 2);
};

describe('T-1233 a laid-over panel stops above the corner boxes, which never move', () => {
  it('the new stockpile\'s editor at 1920 × 1080 ends two rows above the camera bar; the boxes keep the corner', async () => {
    const g = await fortress();
    const shut = boxes(g);
    newStockpile(g);
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    const side = l.sidebar as Rect;
    // Its last row (the frame's foot) two rows above the boxes' top: a row of map between.
    expect(side.row + side.rows - 1).toBeLessThanOrEqual(shut.top - 2);
    const open = boxes(g);
    // The boxes where they are with no panel: the view's bottom right corner (before, they stepped left of the panel).
    expect(open.rects).toEqual(shut.rects);
    for (const b of open.rects) expect(b.col).toBeGreaterThan(side.col);
    // The panel's settings and its keys stay: its last line of keys is drawn.
    const s = g.uiSurface;
    expect(s?.lines().slice(side.row, side.row + side.rows).some((line) => line.slice(side.col).includes('remove zone'))).toBe(true);
    // The category grid shows fewer lines than it has: some are below the fold.
    expect(g.fortress.zones.stockpile.tree.selected).toBe(0);
    const t = tiles(g);
    expect(t.rows.length).toBeGreaterThan(4);
    expect(t.rows.every((r) => r.row + r.rows <= side.row + side.rows)).toBe(true);
  }, 60_000);

  it('the category grid scrolls to its hidden rows with the keyboard, the chosen tile in view', async () => {
    const g = await fortress();
    newStockpile(g);
    const editor = g.fortress.zones.stockpile;
    editor.focus = 'tree';
    const shown = tiles(g).rows.length;
    for (let k = 0; k < 40; k += 1) {
      g.handleKey(press('ArrowDown'));
      g.render();
      const t = tiles(g);
      expect(t.chosen, `after ${k + 1} presses`).toBeGreaterThanOrEqual(0);
      const side = g.compositor.layout.sidebar as Rect;
      const r = t.rows[t.chosen] as Rect;
      expect(r.row + r.rows).toBeLessThanOrEqual(side.row + side.rows);
    }
    // At the end of the grid: its last tile is shown, which was hidden at the top.
    expect(editor.tree.selected).toBeGreaterThanOrEqual(shown);
    expect(editor.tree.scroll).toBeGreaterThan(0);
    // And back up, the chosen tile in view all the way.
    for (let k = 0; k < 40; k += 1) {
      g.handleKey(press('ArrowUp'));
      g.render();
      expect(tiles(g).chosen).toBeGreaterThanOrEqual(0);
    }
    expect(editor.tree.scroll).toBe(0);
  }, 60_000);

  it('and with the wheel over the panel', async () => {
    const g = await fortress();
    newStockpile(g);
    const editor = g.fortress.zones.stockpile;
    editor.focus = 'tree';
    const side = g.compositor.layout.sidebar as Rect;
    const at = ptrAt(g, side.col + 10, side.row + 8);
    for (let k = 0; k < 10; k += 1) {
      g.wheel({ ...at, dx: 0, dy: 100, shift: false, ctrl: false, alt: false, meta: false });
      g.render();
      expect(tiles(g).chosen).toBeGreaterThanOrEqual(0);
    }
    expect(editor.tree.scroll).toBeGreaterThan(0);
    // The boxes stayed in the corner all the while.
    const b = boxes(g);
    for (const r of b.rects) expect(r.col).toBeGreaterThan(side.col);
  }, 60_000);

  // 976 rows of pixels since T-1795: Help's second row of tabs (T-1665) and Start's step on ore take it past the share of an 800 px window, where it stands beside the map.
  it('another panel that would reach them, Help at 1280 × 976, stops above them and scrolls with the wheel and the keys', async () => {
    const g = await fortress(1280, 976);
    const shut = boxes(g);
    g.handleKey(press('?'));
    g.render();
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    const side = l.sidebar as Rect;
    expect(side.row + side.rows - 1).toBeLessThanOrEqual(shut.top - 2);
    expect(boxes(g).rects).toEqual(shut.rects);
    const lines = (): string[] => (g.uiSurface?.lines() ?? []).slice(side.row + 1, side.row + side.rows).map((line) => line.slice(side.col));
    const first = lines();
    const at = ptrAt(g, side.col + 10, side.row + 5);
    g.wheel({ ...at, dx: 0, dy: 100, shift: false, ctrl: false, alt: false, meta: false });
    g.render();
    expect(g.fortress.help.scroll).toBeGreaterThan(0);
    expect(lines()).not.toEqual(first);
    for (let k = 0; k < 3; k += 1) g.handleKey(press('ArrowUp'));
    g.render();
    expect(g.fortress.help.scroll).toBe(0);
    expect(lines()).toEqual(first);
    expect(boxes(g).rects).toEqual(shut.rects);
  }, 60_000);

  it('Military with a squad at 1280 × 800 stays over the map, its squad\'s lines scrolling in the rows above the boxes (T-1254)', async () => {
    const g = await fortress(1280, 800);
    g.fortress.openPanel('military');
    g.render();
    const shut = g.compositor.layout.map;
    g.handleKey(press('+'));
    g.render();
    g.render();
    const l = g.compositor.layout;
    // It stood beside the map whole before T-1254: past the cap it drew its barracks past its foot.
    expect(l.over).toBe(true);
    expect(l.map).toEqual(shut);
    const side = l.sidebar as Rect;
    expect(side.row + side.rows).toBeLessThan(boxes(g).top);
    const barracks = (): boolean => (g.uiSurface?.marks ?? []).some((m) => m.kind === 'icon' && m.rect.col >= side.col && m.sprite === 'icon:zone/barracks');
    for (let k = 0; k < 4 && !barracks(); k += 1) {
      g.handleKey(press('PageDown'));
      g.render();
    }
    expect(barracks()).toBe(true);
    expect(g.compositor.layout.map).toEqual(shut);
  }, 60_000);

  it('a short panel is laid out as before, over the map with every row it takes', async () => {
    const g = await fortress();
    g.handleKey(press('d'));
    g.render();
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    const side = l.sidebar as Rect;
    expect(side.row + side.rows).toBeLessThan(boxes(g).top - 2);
  }, 60_000);
});
