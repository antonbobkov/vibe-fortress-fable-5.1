/**
 * T-M0-12's platform layer: the canvas adapter, the input normaliser and the frame scheduler.
 *
 * The modules take their DOM surfaces as arguments (`01-architecture/architecture-overview.md`
 * § Dependency rule: "the small `platform` interfaces injected at startup"), so these run in the
 * plain Node environment against stubs.
 */

import { describe, it, expect, vi } from 'vitest';
import { CanvasSurface, domCanvasFactory, type CanvasLike } from '@platform/canvas';
import {
  InputSource,
  normalizeKey,
  swallowedByDefault,
  type EventTargetLike,
  type KeyPress,
  type Modifiers,
  type PointerAction,
  type WheelAction,
} from '@platform/input';
import {
  FrameLoop,
  browserFrameScheduler,
  browserHidden,
  browserNow,
  type FrameScheduler,
} from '@platform/realtime';
import { loadContent } from '@content/loader';
import { Keymap, type KeymapRow } from '@ui/keymap';
import { MockCanvas } from './render/canvas-mock';

describe('T-M0-12 platform: the canvas surface', () => {
  it('sizes the backing store in device pixels and the element in CSS pixels', () => {
    const canvas = new MockCanvas();
    const surface = new CanvasSurface(canvas, { devicePixelRatio: 2 });
    surface.resize(800, 600, 2);
    expect(surface.widthPx).toBe(1600);
    expect(surface.heightPx).toBe(1200);
    expect(surface.cssWidth).toBe(800);
    expect(surface.cssHeight).toBe(600);
    expect(surface.pixelRatio).toBe(2);
    expect(canvas.style.width).toBe('800px');
    expect(canvas.style.height).toBe('600px');
  });

  it('applies the CSS scale of the step-down rule without shrinking the grid', () => {
    const canvas = new MockCanvas();
    const surface = new CanvasSurface(canvas);
    surface.resize(480, 270, 1, { widthPx: 960, heightPx: 540, cssScale: 0.5 });
    expect(surface.widthPx).toBe(960);
    expect(surface.heightPx).toBe(540);
    expect(canvas.style.width).toBe('480px');
    expect(canvas.style.height).toBe('270px');
  });

  it('does not touch the backing store when the size did not change', () => {
    const canvas = new MockCanvas();
    const surface = new CanvasSurface(canvas);
    surface.resize(400, 300, 1);
    canvas.ctx.calls.length = 0;
    const before = canvas.width;
    surface.resize(400, 300, 1);
    expect(canvas.width).toBe(before);
    expect(surface.ctx).toBe(canvas.ctx);
  });

  it('refuses a canvas with no 2D context', () => {
    const blind: CanvasLike = { width: 0, height: 0, getContext: () => null };
    expect(() => new CanvasSurface(blind)).toThrow(/no 2D context/);
  });

  it('makes offscreen canvases through the document', () => {
    const created: MockCanvas[] = [];
    const doc = {
      createElement: (tag: string) => {
        expect(tag).toBe('canvas');
        const canvas = new MockCanvas();
        created.push(canvas);
        return canvas;
      },
    } as unknown as Document;
    const canvas = domCanvasFactory(doc)(64, 16);
    expect(created).toHaveLength(1);
    expect(canvas.width).toBe(64);
    expect(canvas.height).toBe(16);
  });
});

describe('T-M0-12 platform: input normalisation', () => {
  interface Listener {
    type: string;
    fn: (event: unknown) => void;
  }

  function target(): EventTargetLike & { listeners: Listener[]; fire(type: string, event: unknown): void } {
    const listeners: Listener[] = [];
    return {
      listeners,
      addEventListener(type: string, fn: (event: never) => void): void {
        listeners.push({ type, fn: fn as (event: unknown) => void });
      },
      removeEventListener(type: string, fn: (event: never) => void): void {
        const at = listeners.findIndex((l) => l.type === type && l.fn === fn);
        if (at >= 0) listeners.splice(at, 1);
      },
      fire(type: string, event: unknown): void {
        for (const l of listeners.filter((x) => x.type === type)) l.fn(event);
      },
    };
  }

  it('spells keys the way the keymap table does', () => {
    expect(normalizeKey('Escape')).toBe('Esc');
    expect(normalizeKey('ArrowLeft')).toBe('←');
    expect(normalizeKey('ArrowDown')).toBe('↓');
    expect(normalizeKey('>')).toBe('>');
    expect(normalizeKey('F5')).toBe('F5');
  });

  it('forwards keys with their modifiers and swallows the ones the game uses', () => {
    const keys: KeyPress[] = [];
    const dom = target();
    const source = new InputSource(dom, dom, { onKey: (key) => keys.push(key) });
    source.attach();
    const prevented = vi.fn();
    dom.fire('keydown', {
      key: 'ArrowUp',
      shiftKey: true,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: prevented,
    });
    dom.fire('keydown', {
      key: '>',
      shiftKey: false,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      repeat: true,
      preventDefault: prevented,
    });
    expect(keys).toEqual([
      // T-995: a key the platform reports releases as well.
      { key: '↑', repeat: false, shift: true, ctrl: false, alt: false, meta: false, releases: true },
      { key: '>', repeat: true, shift: false, ctrl: false, alt: false, meta: false, releases: true },
    ]);
    expect(prevented).toHaveBeenCalledTimes(1);
  });

  it('keeps / and \' from Firefox, which opens its search in the page on them', () => {
    const keys: string[] = [];
    const dom = target();
    new InputSource(dom, dom, { onKey: (key) => keys.push(key.key) }).attach();
    const prevented = vi.fn();
    for (const key of ['/', "'", 'Backspace']) dom.fire('keydown', { key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, preventDefault: prevented });
    expect(keys).toEqual(['/', "'", 'Backspace']);
    expect(prevented).toHaveBeenCalledTimes(3);
  });

  it('takes the wheel turned with Shift, which a Mac and WebKit turn sideways, and no swipe to the side', () => {
    const turns: number[] = [];
    const dom = target();
    new InputSource(dom, dom, { onWheel: (w) => turns.push(w.dy) }).attach();
    const wheel = (deltaX: number, deltaY: number, shiftKey: boolean): void => dom.fire('wheel', { clientX: 0, clientY: 0, deltaX, deltaY, shiftKey, ctrlKey: false, altKey: false, metaKey: false });
    wheel(81, 0, true);
    wheel(-81, 0, true);
    wheel(0, 120, true);
    wheel(40, 0, false);
    wheel(40, 3, false);
    expect(turns).toEqual([81, -81, 120, 3]);
  });

  it('maps pointer and wheel events into the canvas', () => {
    const downs: PointerAction[] = [];
    const moves: PointerAction[] = [];
    const ups: PointerAction[] = [];
    const wheels: WheelAction[] = [];
    const dom = target();
    const source = new InputSource(
      dom,
      dom,
      {
        onPointerDown: (a) => downs.push(a),
        onPointerMove: (a) => moves.push(a),
        onPointerUp: (a) => ups.push(a),
        onWheel: (a) => wheels.push(a),
      },
      { toLocal: (x, y) => ({ x: x - 10, y: y - 20 }) },
    );
    source.attach();
    const base = { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false };
    dom.fire('mousedown', { ...base, clientX: 50, clientY: 60, button: 2 });
    dom.fire('mousemove', { ...base, clientX: 50, clientY: 60 });
    dom.fire('mouseup', { ...base, clientX: 50, clientY: 60, button: 0 });
    dom.fire('wheel', { ...base, ctrlKey: true, clientX: 10, clientY: 20, deltaY: -120 });
    expect(downs[0]).toEqual({ x: 40, y: 40, button: 2, clicks: 1, shift: false, ctrl: false, alt: false, meta: false });
    expect(moves[0]?.x).toBe(40);
    expect(ups[0]?.button).toBe(0);
    // T-M7-09: `MouseEvent.detail` is the click count, which § Mouse's double-click row needs.
    dom.fire('mousedown', { ...base, clientX: 50, clientY: 60, button: 0, detail: 2 });
    expect(downs[1]?.clicks).toBe(2);
    expect(wheels[0]).toEqual({ x: 0, y: 0, dx: 0, dy: -120, shift: false, ctrl: true, alt: false, meta: false });
  });

  it('T-1034: a release off the canvas after a press on it reaches onPointerUp, at the last position on the canvas, once', () => {
    const ups: PointerAction[] = [];
    const win = target();
    const canvas = target();
    new InputSource(win, canvas, { onPointerUp: (a) => ups.push(a) }, { toLocal: (x, y) => ({ x: x - 10, y: y - 20 }) }).attach();
    const base = { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false };
    // A release over the window with no press on the canvas is not the game's.
    win.fire('mouseup', { ...base, clientX: 500, clientY: 500, button: 0 });
    expect(ups).toEqual([]);
    canvas.fire('mousedown', { ...base, clientX: 50, clientY: 60, button: 1 });
    canvas.fire('mousemove', { ...base, clientX: 70, clientY: 80 });
    win.fire('mouseup', { ...base, clientX: 900, clientY: -5, button: 1, shiftKey: true });
    expect(ups).toEqual([{ x: 60, y: 60, button: 1, clicks: 1, shift: true, ctrl: false, alt: false, meta: false }]);
    // Once released, a second release outside is nothing.
    win.fire('mouseup', { ...base, clientX: 900, clientY: -5, button: 1 });
    expect(ups).toHaveLength(1);
    // A release on the canvas that bubbles to the window is forwarded once.
    canvas.fire('mousedown', { ...base, clientX: 50, clientY: 60, button: 0 });
    const event = { ...base, clientX: 55, clientY: 65, button: 0 };
    canvas.fire('mouseup', event);
    win.fire('mouseup', event);
    expect(ups).toHaveLength(2);
    expect(ups[1]).toMatchObject({ x: 45, y: 45, button: 0 });
  });

  describe('T-1956: on a Mac', () => {
    const none = { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false };
    /** The keys the game hears and those it keeps from the browser, with the game's own keymap, which binds `Ctrl+Z`. */
    function typed(mac: boolean, presses: readonly (Partial<typeof none> & { key: string })[]): { heard: string[]; kept: string[] } {
      const keymap = Keymap.fromRows(loadContent().derived<readonly KeymapRow[]>('keymap'));
      const [heard, kept]: [string[], string[]] = [[], []];
      const dom = target();
      const spell = (k: { key: string } & Modifiers): string => `${k.ctrl ? 'Ctrl+' : ''}${k.meta ? 'Cmd+' : ''}${k.alt ? 'Alt+' : ''}${k.shift ? 'Shift+' : ''}${k.key}`;
      new InputSource(dom, dom, { onKey: (key) => heard.push(spell(key)) }, { mac, swallow: (key) => swallowedByDefault(key) || (key.ctrl && keymap.binds(key)) }).attach();
      for (const press of presses) dom.fire('keydown', { ...none, ...press, preventDefault: () => kept.push(press.key) });
      return { heard, kept };
    }
    const cmd = (...keys: string[]): { key: string; metaKey: true }[] => keys.map((key) => ({ key, metaKey: true as const }));
    const GAMES = cmd('z', 's', 'a', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown');
    const THEIRS = [...cmd('w', 'q', 't', 'r', 'l', 'Tab', 'c', 'v', 'x', 'n', 'm', 'h', 'f', 'p', ',', '`', '/', ' ', '1', '0', '+', '-', '=', 'Backspace', 'F5', 'b'), { key: 'Z', metaKey: true, shiftKey: true }, { key: 'M', metaKey: true, shiftKey: true }, { key: 'ArrowLeft', metaKey: true, altKey: true }, { key: 'f', metaKey: true, ctrlKey: true }];

    it('takes Cmd for Ctrl with the keys the game knows, and leaves the system and the browser theirs', () => {
      expect(typed(true, GAMES)).toEqual({ heard: ['Ctrl+z', 'Ctrl+s', 'Ctrl+a', 'Ctrl+←', 'Ctrl+→', 'Ctrl+↑', 'Ctrl+↓'], kept: GAMES.map((press) => press.key) });
      // Nor does the game act on them: Cmd+1 goes to a tab, and sets no speed.
      expect(typed(true, THEIRS)).toEqual({ heard: [], kept: [] });
      expect(typed(true, [{ key: 'z', ctrlKey: true }, { key: 'z' }, { key: 'Meta', metaKey: true }]).heard).toEqual(['Ctrl+z', 'z', 'Cmd+Meta']);
    });

    it('elsewhere every key with the Windows key is as it was', () => {
      const all = [...GAMES, ...THEIRS];
      const { heard, kept } = typed(false, all);
      expect(heard).toHaveLength(all.length);
      expect(heard.slice(0, 4)).toEqual(['Cmd+z', 'Cmd+s', 'Cmd+a', 'Cmd+←']);
      expect(kept).toEqual(all.map((press) => press.key).filter((key) => swallowedByDefault({ key: normalizeKey(key), shift: false, ctrl: false, alt: false, meta: true, repeat: false })));
    });

    it('takes Space as let go when Cmd is, as a Mac tells of no key let go while it is held', () => {
      const up = (mac: boolean): string[] => {
        const ups: string[] = [];
        const dom = target();
        new InputSource(dom, dom, { onKeyUp: (key) => ups.push(key.key) }, { mac }).attach();
        dom.fire('keydown', { ...none, key: ' ' });
        dom.fire('keyup', { ...none, key: 'Meta' });
        return ups;
      };
      expect([up(true), up(false)]).toEqual([[' ', 'Meta'], ['Meta']]);
    });

    it('takes Ctrl + click for a right click, wherever and however it is let go', () => {
      const click = (mac: boolean): unknown[] => {
        const seen: unknown[] = [];
        const [win, canvas] = [target(), target()];
        const say = (what: string) => (p: PointerAction) => seen.push([what, p.button, p.ctrl]);
        new InputSource(win, canvas, { onPointerDown: say('down'), onPointerUp: say('up') }, { mac }).attach();
        const at = { ...none, clientX: 1, clientY: 1, button: 0 };
        canvas.fire('mousedown', { ...at, ctrlKey: true });
        canvas.fire('mouseup', at);
        canvas.fire('mousedown', { ...at, ctrlKey: true });
        win.fire('mouseup', { ...at, ctrlKey: true });
        canvas.fire('mousedown', at);
        canvas.fire('mouseup', at);
        return seen;
      };
      expect(click(true)).toEqual([['down', 2, false], ['up', 2, false], ['down', 2, false], ['up', 2, false], ['down', 0, false], ['up', 0, false]]);
      expect(click(false)).toEqual([['down', 0, true], ['up', 0, false], ['down', 0, true], ['up', 0, true], ['down', 0, false], ['up', 0, false]]);
    });

    it('zooms the map with a pinch in Safari and with Cmd + wheel, and keeps the page from it', () => {
      const look = (mac: boolean): { turns: unknown[]; kept: number } => {
        const turns: unknown[] = [];
        const dom = target();
        const kept = vi.fn();
        new InputSource(dom, dom, { onWheel: (w) => turns.push([w.x, w.dy, w.ctrl, w.meta]) }, { mac, toLocal: (x, y) => ({ x: x - 10, y }) }).attach();
        const at = { ...none, clientX: 50, clientY: 60, preventDefault: kept };
        dom.fire('gesturestart', { ...at, scale: 1 });
        for (const scale of [1.1, 1.3, 1.5, 2.1, 1.6, 1.35, 1.2]) dom.fire('gesturechange', { ...at, scale });
        dom.fire('gestureend', { ...at, scale: 1.2 });
        // The next pinch begins anew.
        dom.fire('gesturestart', { ...at, scale: 1 });
        dom.fire('gesturechange', { ...at, scale: 0.7 });
        dom.fire('wheel', { ...at, metaKey: true, deltaY: 120 });
        return { turns, kept: kept.mock.calls.length };
      };
      // In at 1.4 and 1.96, out at 1.4 and 1; then out at 1/1.4; the wheel last.
      expect(look(true)).toEqual({ turns: [[40, -1, true, false], [40, -1, true, false], [40, 1, true, false], [40, 1, true, false], [40, 120, true, false]], kept: 12 });
      expect(look(false)).toEqual({ turns: [[40, 120, false, true]], kept: 0 });
    });
  });

  it('removes every listener it added', () => {
    const dom = target();
    const source = new InputSource(dom, dom, {});
    source.attach();
    // T-995: `keyup` and `blur` too.
    expect(dom.listeners.length).toBe(8);
    source.dispose();
    expect(dom.listeners.length).toBe(0);
  });
});

describe('T-M0-12 platform: the frame loop', () => {
  function scheduler(): FrameScheduler & { run(ms: number): void; cancelled: number[] } {
    let next = 1;
    const pending = new Map<number, (ms: number) => void>();
    const cancelled: number[] = [];
    return {
      cancelled,
      request(callback): number {
        const handle = next;
        next += 1;
        pending.set(handle, callback);
        return handle;
      },
      cancel(handle): void {
        cancelled.push(handle);
        pending.delete(handle);
      },
      run(ms: number): void {
        const due = Array.from(pending.entries());
        pending.clear();
        for (const [, callback] of due) callback(ms);
      },
    };
  }

  it('reschedules itself until it is stopped and reports the hidden tab', () => {
    const sched = scheduler();
    let hidden = false;
    const loop = new FrameLoop({ scheduler: sched, hidden: () => hidden });
    const frames: { ms: number; hidden: boolean }[] = [];
    loop.start((ms, isHidden) => frames.push({ ms, hidden: isHidden }));
    expect(loop.running).toBe(true);
    sched.run(16);
    hidden = true;
    sched.run(32);
    expect(frames).toEqual([
      { ms: 16, hidden: false },
      { ms: 32, hidden: true },
    ]);
    loop.stop();
    expect(loop.running).toBe(false);
    expect(sched.cancelled).toHaveLength(1);
    sched.run(48);
    expect(frames).toHaveLength(2);
  });

  it('start is idempotent and stop before start is harmless', () => {
    const sched = scheduler();
    const loop = new FrameLoop({ scheduler: sched });
    loop.stop();
    const frames: number[] = [];
    loop.start((ms) => frames.push(ms));
    loop.start(() => frames.push(-1));
    sched.run(8);
    expect(frames).toEqual([8]);
    loop.stop();
  });

  it('reads the clock, the scheduler and the visibility from the environment', () => {
    const g = globalThis as Record<string, unknown>;
    expect(browserNow()()).toBeGreaterThanOrEqual(0);
    expect(browserHidden()()).toBe(false);
    expect(() => browserFrameScheduler()).toThrow(/requestAnimationFrame/);

    const saved = { raf: g['requestAnimationFrame'], caf: g['cancelAnimationFrame'], doc: g['document'] };
    try {
      const calls: number[] = [];
      g['requestAnimationFrame'] = (cb: (ms: number) => void): number => {
        cb(4);
        return 7;
      };
      g['cancelAnimationFrame'] = (handle: number): void => {
        calls.push(handle);
      };
      g['document'] = { hidden: true };
      const sched = browserFrameScheduler();
      let seen = 0;
      expect(sched.request((ms) => (seen = ms))).toBe(7);
      expect(seen).toBe(4);
      sched.cancel(7);
      expect(calls).toEqual([7]);
      expect(browserHidden()()).toBe(true);
    } finally {
      if (saved.raf === undefined) delete g['requestAnimationFrame'];
      else g['requestAnimationFrame'] = saved.raf;
      if (saved.caf === undefined) delete g['cancelAnimationFrame'];
      else g['cancelAnimationFrame'] = saved.caf;
      if (saved.doc === undefined) delete g['document'];
      else g['document'] = saved.doc;
    }
  });
});
