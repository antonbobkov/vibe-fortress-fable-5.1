/**
 * T-1239: in graphics mode a panel laid over the map is cut two rows above the corner boxes
 * (T-1233). A cut panel that stopped drawing at its last row without scrolling lost its last lines:
 * Threats lost its caverns. Now Threats scrolls as a whole (the keys, the wheel, a scrollbar in its
 * last column), and a panel that does not scroll stands beside the map rather than be cut
 * (24 § Fortress screen layout; `ui-screens/panels.md` § Threats).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { press, registry } from '../ui-fixture';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';

const save = readFileSync('test/fixtures/played-fortress.deepholm');

/** The played fixture in graphics mode, with `raids` goblin raids of six arrived from the east (as the golden `gui-alert`). */
async function fortress(width: number, height: number, raids: number): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1239-cut', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width, height });
  g.changeSettings({ hints: false, zoom: 1 }); // Interface size 1: the 120 × 67 grid of 16 px this was written for (graphics Auto is 14 px there since 2026-12-19).
  g.startDisplay('graphics');
  g.enterLoaded(await g.host.load(new Uint8Array(save)));
  const world = g.host.world;
  for (let k = 0; k < raids; k += 1) {
    const rng = world.rngFor('18');
    const { pendingSpawns } = arriveParty(world as never, g.registry, rng, 'raid', 'gloam', 6, 'e', world.readers.calendar.tick, 0, 1, false);
    for (const p of pendingSpawns) spawnHostileMember(world as never, g.registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
  }
  g.host.step(1);
  g.render();
  expect(g.display).toBe('graphics');
  return g;
}

/** The sidebar's rect and its lines (its own columns). */
function panel(g: Game): { side: Rect; lines: string[] } {
  const side = g.compositor.layout.sidebar;
  const s = g.uiSurface;
  if (side === null || s === null) throw new Error('no panel');
  return { side, lines: s.lines().slice(side.row, side.row + side.rows).map((line) => line.slice(side.col, side.col + side.cols)) };
}

/** The highest row of the corner boxes. */
function boxesTop(g: Game): number {
  const l = g.fortress.minimap.layout();
  if (l === null) throw new Error('no minimap');
  return Math.min(...[l.box, l.gauge, ...(l.camera === null ? [] : [l.camera.box])].map((r) => r.row));
}

const CAVERNS = ['1: ', '2: ', '3: '];

/** Which cavern lines the panel shows now. */
function caverns(g: Game): string[] {
  const { lines } = panel(g);
  return CAVERNS.filter((c) => lines.some((line) => line.slice(1).trimStart().startsWith(c) && /sealed|open/.test(line)));
}

const ptrAt = (g: Game, col: number, row: number): { x: number; y: number } => {
  const cell = g.atlas.cellPx;
  return g.cssPx(col * cell + cell / 2, row * cell + cell / 2);
};

describe('T-1239 a cut panel scrolls, or stands beside the map', () => {
  it('Threats of 41–45 rows at 1920 × 1080 is cut above the boxes and scrolls to its caverns with the keys', async () => {
    const g = await fortress(1920, 1080, 4);
    const top = boxesTop(g);
    g.handleKey(press('t'));
    g.render();
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    const { side } = panel(g);
    expect(side.row + side.rows - 1).toBeLessThanOrEqual(top - 2);
    // Cut: the caverns are below the fold, and a scrollbar says so.
    const view = g.fortress.threats.view;
    expect(view.lines).toBeGreaterThan(view.visible);
    expect(caverns(g)).not.toContain('3: ');
    expect(g.uiSurface?.marks.some((m) => m.kind === 'scrollbar' && m.rect.col >= side.col)).toBe(true);
    // `↓` scrolls a line at a time to the last; every cavern line is reached on the way.
    const seen = new Set(caverns(g));
    for (let k = 0; k < view.lines; k += 1) {
      g.handleKey(press('ArrowDown'));
      g.render();
      for (const c of caverns(g)) seen.add(c);
    }
    expect([...seen].sort()).toEqual(CAVERNS);
    expect(view.scroll).toBe(view.lines - view.visible);
    expect(caverns(g)).toContain('3: ');
    // Still laid over the map, and the boxes in their corner.
    expect(g.compositor.layout.over).toBe(true);
    expect(boxesTop(g)).toBe(top);
    // `PageUp` back to the top.
    for (let k = 0; k < 10; k += 1) g.handleKey(press('PageUp'));
    g.render();
    expect(view.scroll).toBe(0);
    expect(caverns(g)).not.toContain('3: ');
  }, 60_000);

  it('and with the wheel over the panel', async () => {
    const g = await fortress(1920, 1080, 4);
    g.handleKey(press('t'));
    g.render();
    const { side } = panel(g);
    const at = ptrAt(g, side.col + 10, side.row + 8);
    for (let k = 0; k < 10; k += 1) {
      g.wheel({ ...at, dx: 0, dy: 100, shift: false, ctrl: false, alt: false, meta: false });
      g.render();
    }
    expect(caverns(g)).toEqual(CAVERNS);
  }, 60_000);

  it('the golden gui-alert\'s moment at 1280 × 800: every cavern line can be reached', async () => {
    const g = await fortress(1280, 800, 1);
    g.handleKey(press('t'));
    g.render();
    expect(g.compositor.layout.over).toBe(true);
    const seen = new Set(caverns(g));
    for (let k = 0; k < 5; k += 1) {
      g.handleKey(press('PageDown'));
      g.render();
      for (const c of caverns(g)) seen.add(c);
    }
    expect([...seen].sort()).toEqual(CAVERNS);
  }, 60_000);

  it('a Threats panel that fits shows no scrollbar and leaves the arrows to the map', async () => {
    const g = await fortress(1920, 1080, 0);
    g.handleKey(press('t'));
    g.render();
    const { side } = panel(g);
    expect(caverns(g)).toEqual(CAVERNS);
    expect(g.uiSurface?.marks.some((m) => m.kind === 'scrollbar' && m.rect.col >= side.col)).toBe(false);
    // The panel does not take the arrows: they keep their global meaning.
    expect(g.fortress.threats.key({} as never, press('ArrowDown'))).toBe(false);
    expect(g.fortress.threats.key({} as never, press('PageDown'))).toBe(false);
    expect(g.fortress.threats.view.scroll).toBe(0);
  }, 60_000);

  it('a panel that does not scroll, Overlays at 1280 × 640, stands beside the map with all its rows rather than be cut', async () => {
    const g = await fortress(1280, 640, 0);
    g.handleKey(press('f'));
    g.render();
    expect(g.compositor.layout.over).not.toBe(true);
    // Its last row, as a window tall enough draws it, is shown.
    const tall = await fortress(1280, 1080, 0);
    tall.handleKey(press('f'));
    tall.render();
    expect(tall.compositor.layout.over).toBe(true);
    const want = panel(tall).lines.map((line) => line.trimEnd()).filter((line) => line.trim() !== '');
    const have = panel(g).lines.map((line) => line.trimEnd());
    for (const line of want) expect(have).toContain(line);
  }, 60_000);
});
