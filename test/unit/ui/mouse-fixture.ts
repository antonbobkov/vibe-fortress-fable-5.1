/** A game played with mouse events alone, at 1920x1080 in graphics: what the tests of the mouse press. */
import { vi } from 'vitest';
import '@app/graphics-kit';
import { Game } from '@app/game';
import { SaveManager } from '@app/save-manager';
import { SettingsStore } from '@app/settings-store';
import type { PointerAction } from '@platform/input';
import { MemoryStorage } from '@platform/storage';
import type { Surface } from '@ui/surface';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, registry } from './ui-fixture';

export class Mouse {
  private constructor(readonly g: Game, private at: PointerAction = { x: 0, y: 0, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false }) {}

  static async start(seed: string, embark: 'default' | 'none' = 'default'): Promise<Mouse> {
    const g = new Game({ canvas: new MockCanvas(), seed, registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, saves: new SaveManager(new MemoryStorage()), settingsStore: new SettingsStore(new MemoryStorage()) });
    await g.start({ embark });
    g.render();
    g.handleKey(press('F6'));
    g.render();
    return new Mouse(g);
  }

  /** The surface drawn last, of the fortress or the screen over it. */
  get surface(): Surface { return (this.g as unknown as { lastSurface: Surface }).lastSurface; }
  get text(): string { return this.surface.lines().join('\n'); }

  move(col: number, row: number, mods: Partial<PointerAction> = {}): void {
    const cell = this.g.atlas.cellPx;
    this.at = { x: (col + 0.5) * cell, y: (row + 0.5) * cell, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false, ...mods };
    this.g.pointerMove(this.at);
    this.g.render();
  }

  down(): void { this.g.pointerDown(this.at); }
  up(): void { this.g.pointerUp(this.at); this.g.render(); }

  clickAt(col: number, row: number, mods: Partial<PointerAction> = {}): void {
    this.move(col, row, mods);
    this.down();
    this.up();
  }

  /** Where `text` stands, from column `from` on, in the last row that has it after a row with `after`. */
  find(text: string, after = '', from = 0): { col: number; row: number } {
    const rows = this.surface.lines();
    const first = after === '' ? 0 : rows.findIndex((r) => r.includes(after));
    for (let row = rows.length - 1; row >= Math.max(0, first); row -= 1) {
      const col = (rows[row] as string).indexOf(text, from);
      if (col >= 0 && first >= 0) return { col, row };
    }
    throw new Error(`not on screen: ${text}\n${rows.join('\n')}`);
  }

  /** Click the cell `off` into `text`. */
  click(text: string, off = 1, after = '', mods: Partial<PointerAction> = {}): void {
    // A notice stands in the strip's place for a while.
    this.g.fortress.clearNotice();
    this.g.render();
    const at = this.find(text, after);
    this.clickAt(at.col + off, at.row, mods);
  }

  wheel(dy: number): void { this.g.wheel({ x: this.at.x, y: this.at.y, dx: 0, dy, shift: false, ctrl: false, alt: false, meta: false }); this.g.render(); }

  /** Hold the left button on a cell for `ms`, in frames of 16 ms; needs `vi.useFakeTimers`. */
  hold(col: number, row: number, ms: number): void {
    this.move(col, row);
    this.down();
    this.frames(ms);
    this.up();
  }

  frames(ms: number): void {
    for (let t = 0; t < ms; t += 16) {
      vi.advanceTimersByTime(16);
      (this.g as unknown as { drawFrame(): void }).drawFrame();
    }
  }
}
