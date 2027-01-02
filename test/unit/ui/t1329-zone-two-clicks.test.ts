/**
 * T-1329 (play-test 23, finding 7): dig takes two clicks, so a new player drew a stockpile with two
 * clicks too, and each click made a one-tile zone. A zone is now drawn as a dig box is (24 § Input
 * model): a drag, or a click at one corner and a click at the other; one tile is two clicks on it.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import type { BuildingsReader } from '@systems/buildings';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

async function paused(seed: string): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed, registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  return g;
}

function cell(g: Game, col: number, row: number): { x: number; y: number; button: number; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean } {
  const c = g.cellCenter(col, row);
  return { x: c.x, y: c.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
}

function click(g: Game, at: [number, number]): void {
  g.pointerDown(cell(g, at[0], at[1]));
  g.pointerUp(cell(g, at[0], at[1]));
}

function rectFor(g: Game, type: string, w: number, h: number): { x: number; y: number } {
  const map = g.host.readers.map;
  const z = g.ui.z;
  for (let y = g.ui.camY + 2; y < g.ui.camY + 40; y += 1) {
    for (let x = g.ui.camX + 2; x < g.ui.camX + 40; x += 1) {
      let ok = true;
      for (let dy = 0; dy < h && ok; dy += 1) for (let dx = 0; dx < w && ok; dx += 1) ok = g.fortress.zones.tileOk(g.fortress.ctx, type, map.index(x + dx, y + dy, z));
      if (ok) return { x, y };
    }
  }
  throw new Error(`no ${w}x${h} rectangle for ${type}`);
}

describe('T-1329 a zone takes two clicks, as dig does', () => {
  it('a click at A and a click at B make one zone over A to B; the first click says to click the other corner', async () => {
    const g = await paused('t1329-two-clicks');
    g.handleKey(press('z'));
    g.handleKey(press('S', { shift: true }));
    const at = rectFor(g, 'stockpile', 4, 3);
    const a: [number, number] = [at.x - g.ui.camX, at.y - g.ui.camY];
    const b: [number, number] = [a[0] + 3, a[1] + 2];
    const zones = (): readonly number[] => g.host.readers.of<BuildingsReader>('14').zonesOfType('stockpile');
    click(g, a);
    expect(zones()).toHaveLength(0);
    expect(g.fortress.statusRow2()).toBe('Stockpile 1×1 (1 tile, 1 qualifies) · click the other corner, or drag · [Esc] lets go');
    click(g, b);
    expect(zones()).toHaveLength(1);
    expect(g.fortress.statusRow2()).toMatch(/^Stockpile #1 made: 12 tiles/);
  });

  it('two clicks on one tile make a zone of that tile', async () => {
    const g = await paused('t1329-one-tile');
    g.handleKey(press('z'));
    g.handleKey(press('S', { shift: true }));
    const at = rectFor(g, 'stockpile', 1, 1);
    const a: [number, number] = [at.x - g.ui.camX, at.y - g.ui.camY];
    click(g, a);
    click(g, a);
    expect(g.fortress.statusRow2()).toMatch(/^Stockpile #1 made: 1 tile/);
  });
});
