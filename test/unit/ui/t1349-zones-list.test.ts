/**
 * T-1349: a Year-4 fortress had 71 zones; the Zones list showed 26 and the wheel did not scroll it, and the
 * hearth hall was the 63rd press of Tab. The wheel over the list scrolls it, and `/` filters it by name:
 * `/`, "hearth", `Enter`, `Enter` opens the hearth hall (panels.md § Zones).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import type { BuildingsReader } from '@systems/buildings';
import type { TileIndex } from '@core/types';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

/** A paused fortress at 1920 x 1080 with 70 one-tile stockpiles and a hearth hall below them in the list. */
async function manyZones(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1349', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080 });
  await g.start({ embark: 'default' });
  const map = g.host.readers.map;
  const z = g.ui.z;
  const free: TileIndex[] = [];
  for (let y = g.ui.camY + 2; y < g.ui.camY + 40 && free.length < 80; y += 1) {
    for (let x = g.ui.camX + 2; x < g.ui.camX + 40 && free.length < 80; x += 1) {
      const tile = map.index(x, y, z);
      if (g.fortress.zones.tileOk(g.fortress.ctx, 'stockpile', tile)) free.push(tile);
    }
  }
  for (let k = 0; k < 70; k += 1) g.host.submit({ type: 'CreateZone', zoneType: 'stockpile', tiles: [free[k]!] });
  g.host.submit({ type: 'CreateZone', zoneType: 'meeting_area', tiles: free.slice(70, 79) });
  g.host.step(1);
  const b = g.host.readers.of<BuildingsReader>('14');
  expect(b.zonesOfType('stockpile')).toHaveLength(70);
  expect(b.zonesOfType('meeting_area')).toHaveLength(1);
  return g;
}

function rows(g: Game): string[] {
  g.render();
  return g.textRows();
}

describe('T-1349 the Zones list of a late fortress', () => {
  it('the wheel over the list scrolls it, and back', async () => {
    const g = await manyZones();
    g.handleKey(press('z'));
    let shown = rows(g);
    expect(shown.join('\n')).toContain('Zones (71)');
    const first = shown.findIndex((line) => line.includes('Stockpile #1 ') || / Stockpile #1\b/.test(line));
    expect(first).toBeGreaterThan(0);
    const rect = g.fortress.zones.listRect!;
    expect(rect.rows).toBeGreaterThan(20);
    // Every row the panel has under the list is a zone's: the list shows as many as fit.
    expect(rect.row + rect.rows).toBeGreaterThan(shown.length - 8);
    const c = g.cellCenter(rect.col + 4, rect.row + 2);
    g.wheel({ x: c.x, y: c.y, dx: 0, dy: 100, shift: false, ctrl: false, alt: false, meta: false });
    expect(g.fortress.zones.listScroll).toBe(3);
    for (let k = 0; k < 30; k += 1) g.wheel({ x: c.x, y: c.y, dx: 0, dy: 100, shift: false, ctrl: false, alt: false, meta: false });
    expect(g.fortress.zones.listScroll).toBe(71 - rect.rows);
    shown = rows(g);
    expect(shown.join('\n')).toContain('Meeting area #1');
    g.wheel({ x: c.x, y: c.y, dx: 0, dy: -100, shift: false, ctrl: false, alt: false, meta: false });
    expect(g.fortress.zones.listScroll).toBe(71 - rect.rows - 3);
    // The level did not change: the wheel was the list's.
    expect(g.ui.panel).toBe('zones');
  });

  it('/ filters the list by name: "meet", Enter, Enter opens the meeting area', async () => {
    const g = await manyZones();
    const z = g.ui.z;
    g.handleKey(press('z'));
    rows(g);
    g.handleKey(press('/'));
    for (const ch of 'meet') g.handleKey(press(ch));
    // Typed into the filter, not the menu's kind letters (`m` is the meeting area's kind).
    expect(g.fortress.zones.kind).toBeNull();
    const shown = rows(g).join('\n');
    expect(shown).toContain('Meeting area #1');
    expect(shown).not.toContain('Stockpile #1 ');
    expect(shown).toContain('Zones · 1 of 71 · filter: meet');
    g.handleKey(press('Enter'));
    expect(g.fortress.zones.filter.focused).toBe(false);
    g.handleKey(press('Enter'));
    const b = g.host.readers.of<BuildingsReader>('14');
    expect(g.fortress.zones.selected).toBe(b.zonesOfType('meeting_area')[0]);
    expect(g.ui.z).toBe(z);
    // A text with no zone says so; the filter ends with the panel.
    g.handleKey(press('Esc'));
    g.handleKey(press('/'));
    for (const ch of 'qqq') g.handleKey(press(ch));
    expect(rows(g).join('\n')).toContain('No zone of that name.');
    g.handleKey(press('Esc'));
    g.handleKey(press('Esc'));
    expect(g.ui.panel).not.toBe('zones');
    g.handleKey(press('z'));
    expect(g.fortress.zones.filter.value).toBe('');
  });
});
