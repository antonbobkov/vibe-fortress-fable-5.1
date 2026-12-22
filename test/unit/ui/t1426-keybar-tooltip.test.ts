/**
 * T-1426: in glyph mode the sidebar shares the map view's last row, so the key bar's tooltip box
 * (drawn above the bars, on that row) covered the open panel's foot. A box outside the open panel
 * that would meet it keeps to the columns left of it (24 § Input model, Hover).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function halls(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1426', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false });
  g.render();
  return g;
}

function at(g: Game, col: number, row: number): PointerAction {
  const c = g.cellCenter(col, row);
  return { x: c.x, y: c.y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

describe('T-1426 the key bar\'s tooltip and the open panel\'s foot (glyph mode)', () => {
  it('with Civilizations open and the pointer on `[≡] more`, the sidebar\'s last row still reads its keys, and the box lies left of the sidebar', async () => {
    const g = await halls();
    expect(g.display).toBe('glyphs');
    const rows0 = g.textRows();
    const keyRow = rows0.findIndex((r) => r.includes('[≡] more'));
    const more = (rows0[keyRow] ?? '').indexOf('[≡] more');
    expect(more).toBeGreaterThanOrEqual(0);
    g.handleKey(press('c'));
    g.render();
    expect(g.ui.panel).toBe('civilizations');
    const side = g.compositor.layout.sidebar;
    expect(side).not.toBeNull();
    if (side === null) return;
    const footRow = side.row + side.rows - 1;
    const footBefore = (g.textRows()[footRow] ?? '').slice(side.col);
    expect(footBefore).toContain('[d] depot');
    g.pointerMove(at(g, more + 1, keyRow));
    g.render();
    const rows = g.textRows();
    // The box is on screen (its opening bracket on the map's last row) ...
    const mapLast = g.compositor.layout.map.row + g.compositor.layout.map.rows - 1;
    const boxStart = (rows[mapLast] ?? '').indexOf('[Every panel');
    expect(boxStart).toBeGreaterThanOrEqual(0);
    // ... every row of it left of the sidebar, and the panel's foot unchanged.
    for (let r = 0; r <= mapLast; r += 1) {
      const line = rows[r] ?? '';
      expect(line.slice(side.col).includes('Every panel'), `row ${r}`).toBe(false);
    }
    expect((rows[footRow] ?? '').slice(side.col)).toBe(footBefore);
  });
});
