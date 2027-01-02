/**
 * T-M8-03 snapshots, export, import, storage quota handling:
 * - snapshot rotation across rolling slots
 * - c_load_snapshot confirmation
 * - export file naming
 * - import validation messages
 * - storage quota error path: danger announcement and export offer
 * - SeasonChanged produces rolling snapshot-<n> after autosave
 */

import { describe, it, expect } from 'vitest';
import { loadContent } from '@content/loader';
import {
  SaveManager,
  exportFileName,
  jsonSection,
  writeSave,
  type SaveHeader,
} from '@app/save-manager';
import { rollSaves, snapshotSlot } from '@app/save-keeping';
import { validateImport } from '@app/game-save';
import { MemoryStorage, StorageQuotaError } from '@platform/storage';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';
import { LoadScreen } from '@ui/screens/load';
import { ConfirmScreen } from '@ui/screens/confirm';
import type { FileBridge } from '@platform/files';

const registry = loadContent();

function makeHeader(id: number, kind: SaveHeader['kind'], tick: number): Omit<SaveHeader, 'formatVersion' | 'compressed'> {
  return {
    gameVersion: '0.2.0',
    seed: `s${id}`,
    fortress: 'Emberhall',
    calendar: { tick, year: 1, season: 0, day: 1 },
    contentHash: registry.contentHash,
    population: 7,
    wealth: 1234,
    playTimeSeconds: 0,
    kind,
  };
}

describe('T-M8-03 snapshot rotation and export naming', () => {
  it('export file naming matches <fortress-slug>-y<year>-<season>-d<day>.deepholm', () => {
    expect(exportFileName('Emberhall', 2, 1, 14)).toBe('emberhall-y2-1-d14.deepholm');
    expect(exportFileName('Cold-Mere Deep', 1, 0, 1)).toBe('cold-mere-deep-y1-0-d1.deepholm');
  });

  it('a snapshot takes the first free number, and the one written first goes', async () => {
    let clock = 0;
    const saves = new SaveManager(new MemoryStorage(), () => (clock += 1));
    const empty = [jsonSection('world', {})];
    const places: string[] = [];
    for (let k = 0; k < 7; k += 1) {
      const place = await snapshotSlot(saves);
      places.push(place);
      await saves.write(place, await writeSave(makeHeader(1, 'snapshot', 100 * k), empty));
      await rollSaves(saves, makeHeader(1, 'snapshot', 0));
    }
    expect(places).toEqual([0, 1, 2, 3, 4, 0, 1].map((n) => `snapshot-${n}`));
    expect((await saves.list()).map((s) => s.header.calendar.tick).sort()).toEqual([300, 400, 500, 600]);
  });

  it('prunes snapshots when keep setting is reduced', async () => {
    let clock = 0;
    const saves = new SaveManager(new MemoryStorage(), () => (clock += 1));
    const empty = [jsonSection('world', {})];
    for (let i = 0; i < 4; i += 1) await saves.write(`snapshot-${i}`, await writeSave(makeHeader(i, 'snapshot', (i + 1) * 100), empty));
    expect((await rollSaves(saves, makeHeader(3, 'snapshot', 0), 2)).sort()).toEqual(['snapshot-0', 'snapshot-1']);
  });
});

describe('T-M8-03 import validation messages', () => {
  it('refuses a save that is too short', async () => {
    await expect(validateImport(new Uint8Array(10), registry)).rejects.toThrow('too short');
  });

  it('refuses a save with bad magic', async () => {
    const badMagic = new Uint8Array(32);
    badMagic.set(new TextEncoder().encode('XXXX'), 0);
    await expect(validateImport(badMagic, registry)).rejects.toThrow('bad magic');
  });

  it('refuses a save with a format version newer than supported', async () => {
    const blob = await writeSave(makeHeader(1, 'manual', 10), [jsonSection('world', {})]);
    // Container formatVersion is at offset 4 (uint32)
    const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
    view.setUint32(4, 999, true);
    await expect(validateImport(blob, registry)).rejects.toThrow(/newer game version.*format 999/);
  });

  it('refuses a save with a truncated body', async () => {
    const blob = await writeSave(makeHeader(1, 'manual', 10), [jsonSection('world', {})]);
    const truncated = blob.subarray(0, blob.byteLength - 20);
    await expect(validateImport(truncated, registry)).rejects.toThrow(/truncated|decompress/);
  });

  it('importSave displays import validation failure on LoadScreen without crashing', async () => {
    const saves = new SaveManager(new MemoryStorage());
    let pickedBlob: Uint8Array | null = null;
    const mockFiles: FileBridge = {
      download: () => {},
      pick: async () => pickedBlob,
    };
    const game = new Game({
      canvas: new MockCanvas(),
      seed: 'test-import-val',
      registry,
      createCanvas: mockCanvasFactory(),
      width: 1280,
      height: 800,
      saves,
      files: mockFiles,
    });

    await game.openLoad();
    expect(game.topScreen).toBeInstanceOf(LoadScreen);
    const loadScreen = game.topScreen as LoadScreen;

    // Pick an invalid blob
    pickedBlob = new TextEncoder().encode('NOT A SAVE AT ALL');
    await game.importSave();

    // The load screen now has an error message
    expect(loadScreen.message).toBe('Import failed: this file is not a Deepholm save');
  });
});

describe('T-M8-03 storage quota handling', () => {
  it('on StorageQuotaError: keeps game running, adds danger announcement, and offers export', async () => {
    const mem = new MemoryStorage();
    let failQuota = false;
    // Intercept put on saves store
    const origPut = mem.put.bind(mem);
    mem.put = async (store, key, val) => {
      if (store === 'saves' && failQuota) {
        throw new StorageQuotaError('quota exceeded test');
      }
      return origPut(store, key, val);
    };

    const downloaded: { name: string; bytes: Uint8Array }[] = [];
    const mockFiles: FileBridge = {
      download: (name, bytes) => downloaded.push({ name, bytes }),
      pick: async () => null,
    };

    const game = new Game({
      canvas: new MockCanvas(),
      seed: 'test-quota',
      registry,
      createCanvas: mockCanvasFactory(),
      width: 1280,
      height: 800,
      saves: new SaveManager(mem),
      files: mockFiles,
    });

    await game.start({ embark: 'default' });
    game.host.step(20);

    // Turn on quota failure
    failQuota = true;

    // Trigger quickSave (F5)
    await game.quickSave();
    await game.settled();

    // The game must keep running
    expect(game.host.started).toBe(true);
    const tickBefore = game.host.readers.calendar.tick;
    game.host.step(10);
    expect(game.host.readers.calendar.tick).toBe(tickBefore + 10);

    // Announcement of severity danger was recorded
    const dangerLog = game.fortress.log.lines.filter((l) => l.severity === 'danger');
    expect(dangerLog.length).toBeGreaterThan(0);
    expect(dangerLog.map((l) => l.text)).toContain('The browser has no space left, so the game was not saved. You got it as a file instead. Import it on the Load screen.');

    // Export was offered via file download
    expect(downloaded.length).toBe(1);
    expect((downloaded[0] as { name: string }).name).toMatch(/^[a-z0-9-]+-y\d+-\d+-d\d+\.deepholm$/);
    expect((downloaded[0] as { bytes: Uint8Array }).bytes.byteLength).toBeGreaterThan(0);
  });
});

describe('T-M8-03 rolling snapshots on SeasonChanged', () => {
  it('saves both auto-<year>-<season> and rolling snapshot-<n> on SeasonChanged', async () => {
    const saves = new SaveManager(new MemoryStorage());
    const game = new Game({
      canvas: new MockCanvas(),
      seed: 'test-season-snap',
      registry,
      createCanvas: mockCanvasFactory(),
      width: 1280,
      height: 800,
      saves,
    });

    await game.start({ embark: 'default' });
    const calendar = game.host.readers.calendar;
    const seasonNow = calendar.season;

    // Advance to season change
    let guard = 0;
    while (game.host.readers.calendar.season === seasonNow && guard < 200_000) {
      game.host.step(100);
      guard += 100;
    }
    game.host.step(2);
    await game.settled();

    const all = await saves.list();
    const ids = all.map((s) => s.id);
    const year = game.host.readers.calendar.year;
    const season = game.host.readers.calendar.season;

    expect(ids).toContain(`auto-${year}-${season}`);
    expect(ids).toContain('snapshot-0');

    const snap = all.find((s) => s.id === 'snapshot-0');
    expect(snap?.header.kind).toBe('snapshot');

    // And verify loading a snapshot asks c_load_snapshot, with no play since the last save (else `c_load`).
    (game as unknown as { lastSaveTick: number }).lastSaveTick = game.host.readers.calendar.tick;
    await game.openLoad();
    const load = game.topScreen as LoadScreen;
    load.selected = 'snapshot-0';
    load.activate();
    expect(game.screen).toBe('confirm');
    expect((game.topScreen as ConfirmScreen).confirmId).toBe('c_load_snapshot');
  }, 120_000);
});
