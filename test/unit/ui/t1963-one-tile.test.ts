/**
 * T-1963: one click of a dig set a corner and the row read "Dig 1x1 (1 tiles), priority 5", which looks done; and a
 * workshop stayed in the hand, so that the next click on the map set up another (24 § Input model; fortress-screen.md
 * § Build tool).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { Mouse } from './mouse-fixture';

describe('T-1963 one tile, and one workshop', () => {
  let m: Mouse;
  beforeEach(async () => { m = await Mouse.start('t1963'); }, 60_000);
  const row = (): string => m.g.fortress.statusRow2();

  it('a corner set by a click says what is missing, and a drag and a finished box do not', () => {
    const { fortress } = m.g;
    m.click('[d] designate');
    m.click('Dig', 1, 'Designate');
    expect(fortress.tool.active).toBe(true);
    m.clickAt(40, 20);
    expect(fortress.tool.anchor).not.toBeNull();
    expect(row()).toBe('Dig: click the other corner, or this tile again for just one · [Esc] lets go');
    m.move(46, 23);
    expect(row()).toMatch(/^Dig \d+×\d+ \(\d+ tiles\), priority 5 \(normal\) · click the other corner$/);
    // Held down, the box is given when the button is let go.
    fortress.tool.anchor = null;
    m.move(40, 20);
    m.down();
    m.move(41, 20);
    expect(row()).not.toContain('click the other corner');
    fortress.tool.anchor = { x: 5, y: 5, z: Z };
    fortress.tool.end = { x: 5, y: 5, z: Z };
    expect(row()).toContain('1×1 (1 tile), priority 5');
  });

  it('a workshop leaves the hand when a click has placed it, and a wall stays; Shift keeps the workshop', () => {
    const { fortress } = m.g;
    const spots: { x: number; y: number }[] = [];
    const free = (type: string): { x: number; y: number; z: number } => {
      fortress.openPanel('build');
      for (let y = 6; y < 60; y += 4) for (let x = 6; x < 60; x += 4) {
        if (spots.some((s) => s.x === x && s.y === y)) continue;
        const p = { x, y, z: fortress.ui.z };
        if (fortress.build.ghost(fortress.ctx, p)?.reason === null) { spots.push(p); return p; }
      }
      throw new Error(`no place for a ${type}`);
    };
    const pick = (category: string, name: string): void => {
      if (fortress.build.listing) fortress.build.cancel();
      fortress.openPanel('build');
      m.g.render();
      m.click(category, 1, 'Build');
      m.click(name, 1, 'Build');
      expect(fortress.build.active).toBe(true);
    };
    const clickTile = (p: { x: number; y: number }, mods = {}): void => {
      expect(fortress.build.active).toBe(true);
      m.g.centerOn(p.x, p.y, fortress.ui.z);
      m.g.render();
      for (let r = 4; r < 60; r += 1) for (let c = 2; c < 90; c += 1) {
        const at = (fortress as unknown as { mapPointOf(q: unknown): { x: number; y: number } | null }).mapPointOf({ col: c, row: r, px: (c + 0.5) * m.g.atlas.cellPx, py: (r + 0.5) * m.g.atlas.cellPx });
        if (at?.x === p.x && at.y === p.y) { m.clickAt(c, r, mods); return; }
      }
      throw new Error('tile not on screen');
    };
    pick('Workshops', "Carpenter's workshop");
    expect(row()).toContain('click to place, Shift+click to place more');
    clickTile(free('workshop'), { shift: true });
    expect(fortress.build.active).toBe(true);
    clickTile(free('workshop'));
    expect(fortress.build.active).toBe(false);
    expect(fortress.build.listing).toBe(true);
    expect(row()).toContain("Carpenter's workshop placed");
    const count = (): number => [...m.g.host.readers.entities.with(C.Building)].length;
    const n = count();
    m.clickAt(40, 20);
    expect(count()).toBe(n);
    pick('Constructions', 'Wall');
    clickTile(free('wall'));
    expect(fortress.build.active).toBe(true);
  });
});
