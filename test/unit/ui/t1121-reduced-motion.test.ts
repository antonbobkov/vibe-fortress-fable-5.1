/**
 * T-1121: Reduced motion follows the system's `prefers-reduced-motion` until the player chooses, the
 * intro shows its title still with it on, and an alert marks its log line with a steady `!` in
 * place of the strip's flash (24 § Accessibility and comfort, § Settings).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { prefersReducedMotion } from '@platform/motion';
import { SettingsStore } from '@app/settings-store';
import type { DeepIntroDef } from '@content/schema';
import { MemoryStorage } from '@platform/storage';
import { DEFAULT_USER_SETTINGS } from '@ui/settings';
import { deepFilm } from '@ui/screens/intro_deep';
import { IntroScreen } from '@ui/screens/intro';
import { INTRO_STILL_MS } from '@ui/constants';
import { computeLayout } from '@render/cellbuffer';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { cellRows, registry, strings, surface } from './ui-fixture';

const holder = globalThis as { matchMedia?: unknown };

function stubSystem(reduce: boolean): void {
  holder.matchMedia = (query: string) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' });
}

afterEach(() => {
  delete holder.matchMedia;
  vi.restoreAllMocks();
});

function game(store: SettingsStore, reducedMotion = false): Game {
  return new Game({ canvas: new MockCanvas(), seed: 't1121', registry, createCanvas: mockCanvasFactory(), width: 1280, height: 800, settingsStore: store, reducedMotion });
}

describe('T-1121 Reduced motion from the system', () => {
  it('reads prefers-reduced-motion, false without matchMedia', () => {
    expect(prefersReducedMotion()).toBe(false);
    stubSystem(true);
    expect(prefersReducedMotion()).toBe(true);
    stubSystem(false);
    expect(prefersReducedMotion()).toBe(false);
  });

  it('with an empty store the setting is the system\'s; a stored choice wins; a reset gives the system\'s back', async () => {
    stubSystem(true);
    const storage = new MemoryStorage();
    const g = game(new SettingsStore(storage));
    await g.loadSettings();
    expect(g.userSettings.reducedMotion).toBe(true);
    g.changeSettings({ reducedMotion: false });
    await g.settled();
    const again = game(new SettingsStore(storage));
    await again.loadSettings();
    expect(again.userSettings.reducedMotion).toBe(false);
    again.resetSettings();
    expect(again.userSettings.reducedMotion).toBe(true);
    stubSystem(false);
    const plain = game(new SettingsStore(new MemoryStorage()));
    await plain.loadSettings();
    expect(plain.userSettings.reducedMotion).toBe(DEFAULT_USER_SETTINGS.reducedMotion);
  });
});

describe('T-1121 the intro with Reduced motion', () => {
  const film = deepFilm(registry.derived<DeepIntroDef>('deepIntro'), strings);

  function frames(still: boolean, at: readonly number[]): { pictures: string[][][]; done: number } {
    let now = 0;
    let done = 0;
    const screen = new IntroScreen({ now: () => now, done: () => { done += 1; }, still: () => still }, film);
    const pictures = at.map((ms) => {
      now = ms;
      const s = surface(80, 45);
      screen.draw(s);
      return cellRows(s);
    });
    return { pictures, done };
  }

  it('shows the title still: two moments are the same picture, the title before its closing fade', () => {
    const { pictures, done } = frames(true, [0, 1500, 2900]);
    expect(pictures[1]).toEqual(pictures[0]);
    expect(pictures[2]).toEqual(pictures[0]);
    expect(done).toBe(0);
    const title = surface(80, 45);
    film.frame(title, film.still ?? -1);
    expect(pictures[0]).toEqual(cellRows(title));
    // The title is there, not faded out: its picture has more kinds of cell than the faded last frame.
    const last = surface(80, 45);
    film.frame(last, film.total - 1);
    const inked = (rows: string[][]): number => new Set(rows.flat()).size;
    expect(inked(cellRows(title))).toBeGreaterThan(inked(cellRows(last)));
    // Without it the film moves.
    const moving = frames(false, [0, 1500]);
    expect(moving.pictures[1]).not.toEqual(moving.pictures[0]);
  });

  it('goes on to the main menu after INTRO_STILL_MS, or at a key, as the film does', () => {
    expect(frames(true, [INTRO_STILL_MS - 1]).done).toBe(0);
    expect(frames(true, [INTRO_STILL_MS]).done).toBe(1);
  });

  it('the app\'s intro is still when the setting is on', () => {
    stubSystem(true);
    const g = game(new SettingsStore(new MemoryStorage()));
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    g.openIntro();
    const first = g.textRows().join('\n');
    vi.spyOn(Date, 'now').mockReturnValue(1_002_000);
    g.render();
    expect(g.screen).toBe('intro');
    expect(g.textRows().join('\n')).toBe(first);
    expect(first).toContain('a hall beneath the world');
  });
});

describe('T-1121 an alert with Reduced motion', () => {
  /** The log strip, a beat after a rejected command's alert: its text and its cells' backgrounds. */
  async function strip(reduce: boolean, at: number): Promise<{ text: string[]; bg: string[] }> {
    const g = game(new SettingsStore(new MemoryStorage()));
    await g.start({ embark: 'default' });
    g.changeSettings({ reducedMotion: reduce, hints: false });
    const t0 = 5_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(t0);
    g.host.submit({ type: 'RenameFortress', name: 'x'.repeat(33) });
    g.host.step(1);
    g.render();
    vi.spyOn(Date, 'now').mockReturnValue(t0 + at);
    g.render();
    const buffer = g.cellBuffer();
    if (buffer === null) throw new Error('no frame');
    const log = computeLayout(g.viewCols, g.viewRows, false).log;
    const bg: string[] = [];
    for (let row = log.row; row < log.row + log.rows; row += 1) {
      for (let col = 0; col < log.cols; col += 1) bg.push(String(buffer.get(col, row).bg));
    }
    return { text: g.textRows().slice(log.row, log.row + log.rows), bg };
  }

  it('the strip flashes without it, and with it is the same at 0 and 500 ms as after: its line\'s own `!` marks it', async () => {
    const flash = await strip(false, 0);
    const after = await strip(false, 1500);
    expect(flash.bg).not.toEqual(after.bg);
    const still0 = await strip(true, 0);
    const still500 = await strip(true, 500);
    expect(still500).toEqual(still0);
    expect(still0).toEqual(after);
    expect(still0.text.find((row) => row.includes('32'))).toMatch(/^ ! /);
  });
});
