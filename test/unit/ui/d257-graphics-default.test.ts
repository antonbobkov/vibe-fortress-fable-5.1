/**
 * D-257: graphics is the default display (23 § Graphical mode › The mode; `ui-keymap-and-screens.md`
 * § Settings). A player with nothing stored starts in graphics mode, a stored display (either mode)
 * is kept, and a graphics start that fails leaves the game in glyphs with no error thrown and
 * nothing saved.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { SpriteAtlas } from '@render/sprites/atlas';
import { DEFAULT_USER_SETTINGS, readSettings } from '@ui/settings';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

function game(store: SettingsStore): Game {
  return new Game({ canvas: new MockCanvas(), seed: 'd257-default', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: store });
}

/** A launch as `boot` makes it: the settings, then graphics mode's code, then the first screen. */
async function launch(store: SettingsStore): Promise<Game> {
  const g = game(store);
  await g.loadSettings();
  await g.displayReady();
  await g.showMainMenu();
  return g;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('D-257 graphics is the default display', () => {
  it('is the default, and a stored row without a display reads as it', () => {
    expect(DEFAULT_USER_SETTINGS.display).toBe('graphics');
    expect(readSettings({}).display).toBe('graphics');
    expect(readSettings({ hints: false }).display).toBe('graphics');
    expect(readSettings({ display: 'glyphs' }).display).toBe('glyphs');
  });

  it('a fresh profile starts in graphics, before its first screen, and nothing is saved', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const g = game(store);
    // Before the settings are loaded nothing of graphics mode is drawn.
    expect(g.display).toBe('glyphs');
    await g.loadSettings();
    await g.displayReady();
    expect(g.display).toBe('graphics');
    await g.showMainMenu();
    expect(g.display).toBe('graphics');
    expect(g.textRows().join('\n')).toContain('New world');
    await g.settled();
    expect(await store.load()).toBeNull();
  });

  it('a stored glyph choice starts in glyphs; a stored graphics choice in graphics', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const first = await launch(store);
    first.handleKey(press('F6'));
    expect(first.display).toBe('glyphs');
    await first.settled();
    expect((await store.load())?.preferences.display).toBe('glyphs');
    const second = await launch(store);
    expect(second.display).toBe('glyphs');
    expect(second.userSettings.display).toBe('glyphs');
    second.handleKey(press('F6'));
    await second.settled();
    expect((await launch(store)).display).toBe('graphics');
  });

  it('a test build\'s start mode wins over a fresh profile, unsaved', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const g = game(store);
    await g.loadSettings('glyphs');
    await g.displayReady();
    expect(g.display).toBe('glyphs');
    expect(g.userSettings.display).toBe('glyphs');
    await g.settled();
    expect(await store.load()).toBeNull();
  });

  it('a graphics start that fails falls back to glyphs with no error, and is not saved', async () => {
    vi.spyOn(SpriteAtlas, 'build').mockImplementation(() => {
      throw new Error('no canvas for the art');
    });
    const store = new SettingsStore(new MemoryStorage());
    const g = await launch(store);
    expect(g.display).toBe('glyphs');
    expect(g.userSettings.display).toBe('glyphs');
    expect(() => g.render()).not.toThrow();
    expect(g.textRows().join('\n')).toContain('New world');
    await g.settled();
    expect(await store.load()).toBeNull();
    // Once the art can be drawn, the display key tries again.
    vi.restoreAllMocks();
    g.handleKey(press('F6'));
    expect(g.display).toBe('graphics');
  });
});
