/** T-1955: the browser is asked to keep the saves, and in Safari the Load screen says that it deletes them. */

import { describe, expect, it } from 'vitest';
import { isChromium, isMac, isSafari, type NavigatorLike } from '@platform/browser';
import { MemoryStorage, StoreKeeper, type StoreBrowser } from '@platform/storage';
import { jsonSection, SaveManager, writeSave } from '@app/save-manager';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const KIT = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
const BROWSERS: Readonly<Record<string, NavigatorLike>> = {
  safari: { userAgent: `${MAC} ${KIT} Version/27.2 Safari/605.1.15`, platform: 'MacIntel', vendor: 'Apple Computer, Inc.' },
  iphone: { userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${KIT} Version/27.0 Mobile/15E148 Safari/604.1`, platform: 'iPhone', vendor: 'Apple Computer, Inc.' },
  'chrome on an iPhone': { userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${KIT} CriOS/144.0.0.0 Mobile/15E148 Safari/604.1`, platform: 'iPhone', vendor: 'Apple Computer, Inc.' },
  'chrome on a Mac': { userAgent: `${MAC} AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36`, platform: 'MacIntel', vendor: 'Google Inc.' },
  edge: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0', platform: 'Win32', vendor: 'Google Inc.' },
  'firefox on a Mac': { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:147.0) Gecko/20100101 Firefox/147.0', platform: 'MacIntel', vendor: '' },
  'the engine of Safari on Linux': { userAgent: `Mozilla/5.0 (X11; Linux x86_64) ${KIT} Version/26.0 Safari/605.1.15`, platform: 'Linux x86_64', vendor: 'Apple Computer, Inc.' },
};

/** A browser that writes down what it is asked. */
function browser(given: Partial<StoreBrowser>, kept: boolean, grants: boolean): { browser: StoreBrowser; asked: string[] } {
  const asked: string[] = [];
  let now = kept;
  const storage = {
    persisted: () => { asked.push('persisted'); return Promise.resolve(now); },
    persist: () => { asked.push('persist'); now ||= grants; return Promise.resolve(now); },
  };
  return { browser: { silent: true, forgets: false, storage, ...given }, asked };
}

const aSave = (): Promise<Uint8Array> => writeSave({ gameVersion: '1', seed: 's', fortress: 'Emberhall', calendar: { tick: 0, year: 1, season: 0, day: 1 }, contentHash: '', population: 7, wealth: 0, playTimeSeconds: 0, kind: 'manual' }, [jsonSection('world', {})]);

describe('T-1955 the store is kept', () => {
  it('knows Safari, Chrome\'s engine and a Mac by their names', () => {
    const which = (is: (at: NavigatorLike) => boolean): string[] => Object.keys(BROWSERS).filter((name) => is(BROWSERS[name] as NavigatorLike));
    expect(which(isSafari)).toEqual(['safari', 'iphone']);
    expect(which(isChromium)).toEqual(['chrome on a Mac', 'edge']);
    expect(which(isMac)).toEqual(['safari', 'chrome on a Mac', 'firefox on a Mac']);
  });

  it('is asked for after the first save that was written, and not at the next', async () => {
    const { browser: page, asked } = browser({}, false, false);
    const keeper = new StoreKeeper(page);
    const waits: Promise<void>[] = [];
    const saves = new SaveManager(new MemoryStorage(), undefined, null, () => void waits.push(keeper.saved()));
    const blob = await aSave();
    await saves.list();
    expect(asked).toEqual([]);
    await saves.write('manual-1', blob);
    await saves.write('manual-2', blob);
    await Promise.all(waits);
    expect(waits).toHaveLength(2);
    expect(asked).toEqual(['persisted', 'persist']);
  });

  it('is not asked for where the player would be, nor where it is kept already, nor where nobody can be asked', async () => {
    const firefox = browser({ silent: false }, false, true);
    await new StoreKeeper(firefox.browser).saved();
    expect(firefox.asked).toEqual([]);
    const kept = browser({}, true, true);
    await new StoreKeeper(kept.browser).saved();
    expect(kept.asked).toEqual(['persisted']);
    await expect(new StoreKeeper({ silent: true, forgets: true }).saved()).resolves.toBeUndefined();
    const broken = { persisted: () => Promise.reject(new Error('no')), persist: () => Promise.reject(new Error('no')) };
    await expect(new StoreKeeper({ silent: true, forgets: true, storage: broken }).saved()).resolves.toBeUndefined();
  });

  it('may be forgotten in Safari alone, until it has promised to keep it', async () => {
    expect(await new StoreKeeper(browser({}, false, false).browser).mayForget()).toBe(false);
    expect(await new StoreKeeper({ silent: true, forgets: true }).mayForget()).toBe(true);
    const refused = new StoreKeeper(browser({ forgets: true }, false, false).browser);
    await refused.saved();
    expect(await refused.mayForget()).toBe(true);
    const granted = new StoreKeeper(browser({ forgets: true }, false, true).browser);
    expect(await granted.mayForget()).toBe(true);
    await granted.saved();
    expect(await granted.mayForget()).toBe(false);
  });

  it('is said on the Load screen, over the buttons, when there is a save and the browser may delete it', async () => {
    const LINE = 'Safari deletes saves after a week without playing. Export them to keep them.';
    const load = async (forgets: boolean, save: boolean): Promise<string[]> => {
      const saves = new SaveManager(new MemoryStorage());
      if (save) await saves.write('manual-1', await aSave());
      const game = new Game({ canvas: new MockCanvas(), seed: 'keep', createCanvas: mockCanvasFactory(), width: 1920, height: 1080, saves, keeper: { mayForget: () => Promise.resolve(forgets) } });
      await game.openLoad();
      return game.textRows();
    };
    const rows = await load(true, true);
    const at = rows.findIndex((row) => row.includes(LINE));
    expect(rows[at + 1]).toContain('[e] Export');
    expect((await load(false, true)).join('\n')).not.toContain('Safari');
    expect((await load(true, false)).join('\n')).not.toContain('Safari');
  });
});
