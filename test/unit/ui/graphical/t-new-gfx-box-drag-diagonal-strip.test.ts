/**
 * T-NEW gfx-box-drag-diagonal-strip (play-test 12): in graphics mode a box dragged with a tool is
 * the map-aligned rectangle whose opposite corners are the tiles under the press and under the
 * release, whatever way the drag runs on the screen; the box drawn while dragging is that rectangle
 * (23 § Graphical mode › Keyboard and mouse). On the diagonal view a drag down the screen gives a
 * diamond, one along a tile edge (the play-test's top-left to bottom-right) a strip along that axis.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import type { Command } from '@core/commands';
import type { TilePoint } from '@render/map-view';
import { rectTiles } from '@ui/panels/designate';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press } from '../ui-fixture';

const registry = loadContent();

async function forest(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't-new-drag', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080 });
  g.changeSettings({ hints: false, graphicsZoom: 2 });
  await g.startPlayground('forest');
  g.startDisplay('graphics');
  g.render();
  // Designate › Traffic: a box takes every tile, so the command names the box whole.
  g.handleKey(press('d'));
  g.handleKey(press('f'));
  g.render();
  return g;
}

const ptr = (g: Game, x: number, y: number): { x: number; y: number; button: number; clicks: number; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean } => {
  const c = g.cssPx(x, y);
  return { x: c.x, y: c.y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
};

/** Drags from one canvas px to another; returns the box drawn just before the release and the tiles the box sent. */
function drag(g: Game, x0: number, y0: number, x1: number, y1: number): { drawn: { a: TilePoint; b: TilePoint } | null; sent: number[] } {
  const sent: Command[] = [];
  const submit = g.host.submit.bind(g.host);
  g.host.submit = (c: Command): boolean => { sent.push(c); return submit(c); };
  g.pointerDown(ptr(g, x0, y0));
  for (let k = 1; k <= 8; k += 1) g.pointerMove(ptr(g, x0 + ((x1 - x0) * k) / 8, y0 + ((y1 - y0) * k) / 8));
  g.render();
  const box = g.fortress.mapMarks().find((m) => m.kind === 'box');
  const drawn = box !== undefined && box.kind === 'box' ? { a: box.a, b: box.b } : null;
  g.pointerUp(ptr(g, x1, y1));
  g.host.submit = submit;
  const traffic = sent.find((c) => c.type === 'SetTraffic') as { tiles: number[] } | undefined;
  return { drawn, sent: traffic === undefined ? [] : [...traffic.tiles].sort((p, q) => p - q) };
}

describe('T-NEW gfx-box-drag-diagonal-strip a graphics drag is the box between the tiles under its ends', () => {
  const drags: readonly [string, number, number, number, number][] = [
    ['top-left to bottom-right', 250, 240, 830, 660],
    ['bottom-right to top-left', 830, 660, 250, 240],
    ['top-right to bottom-left', 900, 200, 300, 640],
    ['straight down the screen', 530, 110, 530, 760],
  ];
  for (const [name, x0, y0, x1, y1] of drags) {
    it(`${name}: the box drawn and the box sent have the tiles under the press and the release as corners`, async () => {
      const g = await forest();
      const a = g.mapView.tileAt(x0, y0);
      const b = g.mapView.tileAt(x1, y1);
      expect(a).not.toBeNull();
      expect(b).not.toBeNull();
      const { drawn, sent } = drag(g, x0, y0, x1, y1);
      expect(drawn).toEqual({ a, b: { x: b?.x, y: b?.y, z: a?.z } });
      const want = rectTiles(g.host.readers.map, a as TilePoint, b as TilePoint).sort((p, q) => p - q);
      expect(sent).toEqual(want);
    }, 120_000);
  }

  it('a drag along a tile edge is a strip and one down the screen a square, as the box drawn shows', async () => {
    const g = await forest();
    const along = { a: g.mapView.tileAt(250, 240) as TilePoint, b: g.mapView.tileAt(830, 660) as TilePoint };
    const down = { a: g.mapView.tileAt(530, 110) as TilePoint, b: g.mapView.tileAt(530, 760) as TilePoint };
    // The view's tile edges: one world axis runs down-right on the screen, so the first drag keeps one row.
    expect(Math.min(Math.abs(along.a.x - along.b.x), Math.abs(along.a.y - along.b.y))).toBeLessThanOrEqual(1);
    expect(Math.abs(Math.abs(down.a.x - down.b.x) - Math.abs(down.a.y - down.b.y))).toBeLessThanOrEqual(1);
  }, 120_000);
});
