/** T-1714: the menu that is up before the game has come (`01-architecture/architecture-overview.md` § The parts of the page). */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { Front, type FrontOptions } from '@app/front';
import { Game } from '@app/game';
import { addressIn, loadPart, PART_RETRY_MS, PartError, type PageNow } from '@app/parts';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { firstContent } from '@content/first';
import { loadContent } from '@content/loader';
import type { DisplayMode } from '@render/map-view';
import { DEFAULT_USER_SETTINGS } from '@ui/settings';
import { press } from './ui/ui-fixture';

const registry = loadContent();
const masks = fontMasksByChar(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), registry);
const [width, height] = [1280, 800];

function front(display: DisplayMode, over: Partial<FrontOptions> = {}): { front: Front; canvas: RasterCanvas; reload: ReturnType<typeof vi.fn> } {
  const canvas = new RasterCanvas(width, height, masks);
  const reload = vi.fn();
  const made = new Front({ canvas, createCanvas: rasterCanvasFactory(masks), width, height, devicePixelRatio: 1, registry: firstContent(), settings: { ...DEFAULT_USER_SETTINGS, display }, keymapOverrides: [], newest: null, reload, ...over });
  made.render();
  return { front: made, canvas, reload };
}
const words = (f: Front): string => { f.render(); return f.text().join(' ').replace(/\s+/g, ' '); };

describe('T-1714 the front', () => {
  it.each(['graphics', 'glyphs'] as const)('draws the menu as the game does, to the pixel (%s)', async (display) => {
    const canvas = new RasterCanvas(width, height, masks);
    const game = new Game({ canvas, seed: 't1714', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width, height, reducedMotion: true });
    game.startDisplay(display);
    await game.displayReady();
    await game.showMainMenu({ newestLine: null, menu: { selected: 'settings' } });
    const { front: f, canvas: before } = front(display);
    f.menu.selected = 'settings';
    f.render();
    // The game here has no store: Load and Legends are dim in it, and lit in the front.
    const rows = f.text();
    const lines = rows.map((r, k) => (/Load|Legends/.test(r) ? k : -1)).filter((k) => k >= 0);
    expect(game.display).toBe(display);
    expect(rows.join('\n')).toBe(game.textRows().join('\n'));
    const cell = height / rows.length;
    let differ = 0;
    for (let k = 0; k < canvas.data.length; k += 1) if (canvas.data[k] !== before.data[k] && !lines.includes(Math.floor(Math.floor(k / 4 / width) / cell))) differ += 1;
    expect(differ).toBe(0);
  });

  it('keeps what is chosen before the game has come, says so, and the game goes on from there', async () => {
    const { front: f } = front('glyphs', { newest: { fortress: 'Emberhall', year: 2 } });
    expect(words(f)).toContain('Emberhall · Year 2');
    f.key(press('F6'));
    f.key(press('o'));
    f.key(press('x'));
    expect(f.chosen).toBe('settings');
    expect(f.keys.map((k) => k.key)).toEqual(['F6']);
    expect(words(f)).toContain('Settings: one moment, the rest of the game is still on its way.');
    const game = new Game({ canvas: new RasterCanvas(width, height, masks), seed: 't1714', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width, height, reducedMotion: true });
    await game.showMainMenu(f);
    expect(game.textRows().join(' ')).toContain('Emberhall · Year 2');
    game.goOnFrom(f);
    expect(game.display).toBe('graphics');
    expect(game.screen).toBe('settings');
  });

  it('says why the game has not come, with a way on, and takes it back when it has', () => {
    const { front: f, reload } = front('glyphs');
    f.key(press('n'));
    f.trouble('newer');
    expect(words(f)).toMatch(/\[r\] Load the page again .*A newer release of the game came out/);
    f.key(press('r'));
    expect(reload).toHaveBeenCalledTimes(1);
    // Nothing else can be had from this page: any other choice points at that one.
    f.key(press('l'));
    f.key(press('Enter'));
    expect(reload).toHaveBeenCalledTimes(2);
    for (const why of ['offline', 'broken', 'slow'] as const) { f.trouble(why); expect(words(f)).toMatch(/Load the page again .*The rest of the game/); }
    f.trouble(null);
    expect(words(f)).not.toContain('Load the page again');
    expect(words(f)).toContain('Load: one moment');
  });

  it('plays the intro first, and the game is set up after it', async () => {
    let now = 0;
    const intro = registry.derived<Record<string, string>>('strings')['deep_intro.descent'] as string;
    const { front: f } = front('graphics', { now: () => now });
    f.playIntro();
    expect(words(f)).toContain('Any key or click to skip');
    now = 1200;
    expect(words(f)).toContain(intro);
    let quiet = false;
    void f.quiet().then(() => { quiet = true; });
    await Promise.resolve();
    expect(quiet).toBe(false);
    now = 1e9;
    expect(words(f)).toContain('New world');
    expect(f.moving).toBe(false);
    await f.quiet();
    expect(quiet).toBe(true);
  });
});

describe('T-1714 a part of the page', () => {
  const page = (read: () => Promise<string>): PageNow & { waits: number[] } => { const waits: number[] = []; return { waits, script: 'index-abc.js', read, wait: (ms) => { waits.push(ms); return Promise.resolve(); } }; };
  const failing = (times: number): (() => Promise<string>) => { let k = 0; return () => { k += 1; return k > times ? Promise.resolve('here') : Promise.reject(new TypeError('Failed to fetch')); }; };

  it('is asked for again after a moment', async () => {
    const at = page(() => Promise.reject(new Error('no line')));
    expect(await loadPart(failing(2), at)).toBe('here');
    expect(at.waits).toEqual(PART_RETRY_MS);
  });

  it('is asked for by another name once the browser has given its own up', async () => {
    const at = page(() => Promise.reject(new Error('no line')));
    const asked: string[] = [];
    const gone = (url: string): Error => new TypeError(`Failed to fetch dynamically imported module: ${url}`);
    const from = (url: string): Promise<unknown> => { asked.push(url); return asked.length < 2 ? Promise.reject(gone(url)) : Promise.resolve('here'); };
    expect(await loadPart(() => Promise.reject(gone('https://x.test/assets/game-abc.js')), at, from)).toBe('here');
    expect(asked.map((url) => url.replace(/\d+$/, ''))).toEqual(Array(2).fill('https://x.test/assets/game-abc.js?'));
    expect(new Set(asked).size).toBe(2);
  });

  it('is asked for by another name where the browser does not say which script did not come, as Safari', async () => {
    const at = page(() => Promise.reject(new Error('no line')));
    // What the build makes of `() => import('./game')`.
    const load = new Function('fetched', 'return () => fetched(() => import("./game-abc.js"), [0, 1])')(() => Promise.reject(new TypeError('Importing a module script failed.'))) as () => Promise<string>;
    expect(addressIn(load, 'https://x.test/assets/index-def.js')).toBe('https://x.test/assets/game-abc.js');
    const asked: string[] = [];
    expect(await loadPart(load, at, (url) => { asked.push(url); return Promise.resolve('here'); }, 'https://x.test/assets/index-def.js')).toBe('here');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/\/game-abc\.js\?\d+$/);
  });

  it('that does not come says whether it is the line, a newer release or neither', async () => {
    const why = async (read: () => Promise<string>): Promise<string> => loadPart(failing(9), page(read)).then(() => 'came', (e: unknown) => (e as PartError).trouble);
    expect(await why(() => Promise.reject(new Error('no line')))).toBe('offline');
    expect(await why(() => Promise.resolve('<script src="./assets/index-abc.js">'))).toBe('broken');
    expect(await why(() => Promise.resolve('<script src="./assets/index-def.js">'))).toBe('newer');
  });
});
