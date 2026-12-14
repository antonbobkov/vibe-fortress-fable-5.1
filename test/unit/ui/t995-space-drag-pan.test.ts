/**
 * T-995: `Space` + left drag pans the map in both modes (24 § Input model, Mouse; 23 § Graphical
 * mode › Keyboard and mouse). A left press on the map while `Space` is held is a middle press: it
 * pans and opens, selects or applies nothing. Where the platform reports the key's release, `Space`
 * pauses when let go, and not when a drag came while it was held; a press with no release pauses at
 * once. The platform marks a pointer action while `Space` is down and reports releases.
 */
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { InputSource, type EventTargetLike, type KeyPress, type PointerAction } from '@platform/input';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

async function fortress(mode: 'glyphs' | 'graphics'): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't995-space-pan', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800 });
  g.changeSettings({ hints: false });
  await g.start({ embark: 'default' });
  g.render();
  if (mode === 'graphics') g.handleKey(press('F6'));
  expect(g.display).toBe(mode);
  const map = g.host.readers.map;
  g.centerOn(Math.floor(map.w / 2), Math.floor(map.h / 2), g.ui.z);
  g.host.setSpeed(1);
  g.render();
  return g;
}

/** A mouse action at canvas px (the test canvas has one device px per CSS px). */
function at(x: number, y: number, over: Partial<PointerAction> = {}): PointerAction {
  return { x, y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false, ...over };
}

/** `Space` as the browser reports it: a press whose release follows. */
const SPACE: KeyPress = press(' ', { releases: true });

/** The middle of the map rect, in canvas px. */
function middle(g: Game): { x: number; y: number } {
  const r = g.compositor.layout.map;
  const cell = g.atlas.cellPx;
  return { x: r.col * cell + Math.floor((r.cols * cell) / 2), y: r.row * cell + Math.floor((r.rows * cell) / 2) };
}

/** The view's centre in either mode: a panel opening keeps it (T-1204), so it moves only with a pan. */
function centre(g: Game): unknown {
  return g.display === 'graphics' ? g.isoViewState()?.centre : g.mapView.centre();
}

describe('T-995 Space + left drag pans the map', () => {
  for (const mode of ['glyphs', 'graphics'] as const) {
    it(`${mode}: a left drag with Space held pans, opens and selects nothing, and pauses nothing`, async () => {
      const g = await fortress(mode);
      const { x, y } = middle(g);
      const before = centre(g);
      g.handleKey(SPACE);
      // Held: the key repeats, and nothing pauses while it is held.
      g.handleKey({ ...SPACE, repeat: true });
      expect(g.host.speed()).toBe(1);
      g.pointerDown(at(x, y, { space: true }));
      g.pointerMove(at(x + 96, y + 64, { space: true }));
      g.pointerUp(at(x + 96, y + 64, { space: true }));
      g.handleKeyUp(SPACE);
      expect(centre(g)).not.toEqual(before);
      expect(g.ui.panel).toBeNull();
      expect(g.fortress.selection).toBeNull();
      expect(g.host.speed()).toBe(1);
    }, 60000);
  }

  it('Space tapped with no drag pauses on its release, and a press with no release pauses at once', async () => {
    const g = await fortress('glyphs');
    g.handleKey(SPACE);
    expect(g.host.speed()).toBe(1);
    g.handleKeyUp(SPACE);
    expect(g.host.speed()).toBe(0);
    g.handleKey(SPACE);
    g.handleKeyUp(SPACE);
    expect(g.host.speed()).toBe(1);
    g.handleKey(press(' '));
    expect(g.host.speed()).toBe(0);
  }, 60000);

  it('a left press without Space still selects in glyph mode', async () => {
    const g = await fortress('glyphs');
    const { x, y } = middle(g);
    const before = centre(g);
    // The press opens Look's sidebar over the map's right side: the drag goes left.
    g.pointerDown(at(x, y));
    g.pointerMove(at(x - 96, y - 64));
    g.pointerUp(at(x - 96, y - 64));
    expect(centre(g)).toEqual(before);
    expect(g.fortress.selection).not.toBeNull();
  }, 60000);
});

/** A DOM target that keeps its listeners, to fire events at. */
class Target implements EventTargetLike {
  readonly listeners = new Map<string, ((event: never) => void)[]>();
  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((l) => l !== listener));
  }
  fire(type: string, event: object): void {
    for (const l of this.listeners.get(type) ?? []) (l as (e: object) => void)(event);
  }
}

describe('T-995 the platform reports releases and a held Space', () => {
  it('marks a pointer action while Space is down, reports the release, and releases Space when the window loses focus', () => {
    const win = new Target();
    const canvas = new Target();
    const keys: KeyPress[] = [];
    const ups: KeyPress[] = [];
    const downs: PointerAction[] = [];
    new InputSource(win, canvas, { onKey: (k) => keys.push(k), onKeyUp: (k) => ups.push(k), onPointerDown: (p) => downs.push(p) }).attach();
    const key = (k: string): object => ({ key: k, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false });
    const mouse = { clientX: 5, clientY: 6, button: 0, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false };
    canvas.fire('mousedown', mouse);
    win.fire('keydown', key(' '));
    canvas.fire('mousedown', mouse);
    win.fire('keyup', key(' '));
    canvas.fire('mousedown', mouse);
    expect(downs.map((d) => d.space === true)).toEqual([false, true, false]);
    expect(keys[0]?.releases).toBe(true);
    expect(ups.map((u) => u.key)).toEqual([' ']);
    win.fire('keydown', key(' '));
    win.fire('blur', {});
    canvas.fire('mousedown', mouse);
    expect(ups.map((u) => u.key)).toEqual([' ', ' ']);
    expect(downs[3]?.space === true).toBe(false);
  });
});
