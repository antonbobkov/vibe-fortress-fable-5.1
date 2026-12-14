/**
 * T-1206: a panel opened by a key keeps the map cursor in the map view it leaves (24 § Panels). The
 * view keeps its centre as a side panel opens, so the map view's left and right parts leave the
 * screen: a cursor there was left off the map view until an arrow scrolled it back. Now the view
 * moves once, as the cursor's own scroll moves it, so the cursor is at least `CURSOR_SCROLL_MARGIN`
 * tiles inside, in both display modes and at Interface sizes 1 and 1.5 on 1920 × 1080.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderSettled, screenOfSave, screenshotKey } from '@app/screenshot';
import type { Game } from '@app/game';
import { loadContent } from '@content/loader';
import type { TilePoint } from '@render/map-view';
import { CURSOR_SCROLL_MARGIN } from '@ui/constants';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

function press(g: Game, spec: string): void {
  const k = screenshotKey(spec);
  g.handleKey({ key: k.key, repeat: false, shift: k.shift, ctrl: k.ctrl, alt: false, meta: false });
  renderSettled(g);
}

/**
 * The tile nearest the map view's left or right edge, on its middle row, that the cursor may stand
 * on without the view scrolling: as far out as the arrows take it before the view follows. Not
 * within `CURSOR_SCROLL_MARGIN` of the map's own edge, where the camera's clamp holds the view (at
 * Interface size 1 the glyph view is wider than the played map).
 */
function farTile(g: Game, side: 'left' | 'right'): TilePoint {
  const map = g.compositor.layout.map;
  const cell = g.atlas.cellPx;
  const y = (map.row + map.rows / 2) * cell;
  const x0 = map.col * cell;
  const x1 = (map.col + map.cols) * cell;
  for (let k = 0; k < x1 - x0; k += 1) {
    const t = g.mapView.tileAt(side === 'left' ? x0 + k : x1 - 1 - k, y);
    if (t === null) continue;
    const m = g.host.readers.map;
    if (t.x < CURSOR_SCROLL_MARGIN || t.y < CURSOR_SCROLL_MARGIN || t.x > m.w - 1 - CURSOR_SCROLL_MARGIN || t.y > m.h - 1 - CURSOR_SCROLL_MARGIN) continue;
    const pan = g.mapView.marginPan(t, CURSOR_SCROLL_MARGIN);
    if (pan.dx === 0 && pan.dy === 0) return t;
  }
  throw new Error(`no tile at the ${side}`);
}

describe('T-1206 a panel opened by a key keeps the map cursor in the map view', () => {
  for (const zoom of [1, 1.5]) {
    for (const mode of ['glyphs', 'graphics'] as const) {
      for (const side of ['left', 'right'] as const) {
        it(`${mode}, Interface size ${zoom} on 1920 × 1080: the cursor at the view's far ${side}, the Designate and Zones panels opened by their keys`, async () => {
          for (const key of ['d', 'z']) {
            const { game: g } = await screenOfSave(blob, mode === 'graphics' ? { registry, font, display: mode } : { registry });
            g.changeSettings({ zoom });
            g.resize(1920, 1080, 1);
            renderSettled(g);
            expect(g.display).toBe(mode);
            // Dig armed, then the sidebar hidden with `Tab`: the cursor shows over the whole width of the map.
            press(g, 'd');
            press(g, 'd');
            press(g, 'Tab');
            expect(g.ui.sidebar).toBe(false);
            const map = g.host.readers.map;
            g.centerOn(Math.floor(map.w / 2), Math.floor(map.h / 2), g.ui.z, true);
            renderSettled(g);
            const t = farTile(g, side);
            g.ui.cursor = { x: t.x, y: t.y };
            renderSettled(g);
            press(g, key);
            expect(g.ui.sidebar).toBe(true);
            const c = g.ui.cursor as { x: number; y: number } | null;
            expect(c, key).toEqual({ x: t.x, y: t.y });
            const at = { x: t.x, y: t.y, z: g.ui.z };
            expect(g.mapView.screenOf(at), key).not.toBeNull();
            expect(g.mapView.marginPan(at, CURSOR_SCROLL_MARGIN), key).toEqual({ dx: 0, dy: 0 });
          }
        }, 120_000);
      }
    }
  }
});
