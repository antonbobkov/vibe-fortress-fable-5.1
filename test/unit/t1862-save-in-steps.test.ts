/**
 * T-1862, `persistence.md` § Autosave and snapshots: a save is taken a small piece at a time while the game stands still.
 * The pieces are the bytes the whole would be, two saves of one moment are taken and packed once, no tick runs in the
 * middle, and what never changes is turned to text once.
 */

import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { worldHash } from '@app/headless';
import { gameSections, loadGame } from '@app/game-save';
import { SaveManager, readJsonSection, readSave } from '@app/save-manager';
import { FrameDriver, InProcessHost } from '@app/sim-host';
import { deserializeJson, jsonPieces, serializeJson } from '@core/serialize';
import { compressor as platformCompressor, type Compressor } from '@platform/compress';
import { MemoryStorage } from '@platform/storage';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';

const registry = loadContent();
const decoder = new TextDecoder();

async function hall(): Promise<InProcessHost> {
  const host = new InProcessHost();
  await host.newGame({ seed: 'save-in-steps', embark: 'default' });
  host.step(60);
  return host;
}

/** A platform's compressor that counts how often it packs. */
function counting(): Compressor & { packed: number } {
  return {
    packed: 0,
    available: true,
    deflateRaw(bytes) { this.packed += 1; return platformCompressor.deflateRaw(bytes); },
    inflateRaw: (bytes) => platformCompressor.inflateRaw(bytes),
  };
}

describe('T-1862 the text of a save in pieces', () => {
  const value = {
    b: [1, undefined, null, { z: 1, a: undefined, 10: 'ten', 2: 'two' }],
    '27': { rows: Array.from({ length: 700 }, (_, k) => ({ k, name: `row "${k}"` })), none: [] },
    '03': { bytes: new Uint8Array([1, 2, 3]), deep: { deeper: { deepest: ['é', '\n'] } } },
    a: undefined,
    empty: {},
  };

  it('is the text of the whole, however deep it is opened', () => {
    for (let depth = 0; depth < 8; depth += 1) expect([...jsonPieces(value, depth)].join('')).toBe(serializeJson(value));
  });

  it('is written once for what never changes', () => {
    let read = 0;
    const tale = Object.defineProperty({ of: 3 }, 'film', { enumerable: true, get: () => { read += 1; return [1, 2, 3]; } });
    const state = { tales: [tale], day: 1 };
    const never = new Set<unknown>([tale]);
    const first = [...jsonPieces(state, 4, never)].join('');
    const once = read;
    expect(once).toBeGreaterThan(0);
    expect([...jsonPieces({ ...state, day: 2 }, 4, never)].join('')).toBe(first.replace('"day":1', '"day":2'));
    expect(read).toBe(once);
  });

  it('makes every section of a game in its canonical form', async () => {
    const sections = gameSections((await hall()).headless);
    for (const section of sections.filter((s) => s.kind === 0)) {
      const text = decoder.decode(section.bytes);
      expect(text === serializeJson(deserializeJson(text)), section.name).toBe(true);
    }
  });
});

describe('T-1862 the game stands still while it is saved', () => {
  it('takes and packs two saves of one moment once', async () => {
    const host = await hall();
    const compress = counting();
    const [snapshot, auto] = await Promise.all(host.saveAll({ compress }, ['snapshot', 'auto']));
    expect(compress.packed).toBe(1);
    const saves = await Promise.all([snapshot, auto].map((blob) => readSave(blob as Uint8Array)));
    expect(saves.map((s) => s.header.kind)).toEqual(['snapshot', 'auto']);
    expect(saves[1]?.sections).toEqual(saves[0]?.sections);
  });

  it('runs no tick before the save is taken, and the save is of the tick it was asked at', async () => {
    const host = await hall();
    host.setSpeed(4);
    let frames = 0;
    const driver = new FrameDriver({ host, render: () => { frames += 1; }, clock: () => 0 });
    driver.reset(0);
    let blob: Promise<Uint8Array> | null = null;
    host.afterTick = () => { blob ??= host.save({ kind: 'auto' }); };
    const asked = host.tick + 1;
    driver.onFrame(200, false);
    expect(host.tick, 'the frame of four ticks stops at the save').toBe(asked);
    expect(host.saving).toBe(true);
    driver.onFrame(400, false);
    expect([host.tick, frames], 'the picture goes on').toEqual([asked, 2]);
    const { sections } = await readSave(await (blob as unknown as Promise<Uint8Array>));
    const calendar = sections.find((s) => s.name === 'calendar');
    expect(calendar === undefined ? null : readJsonSection(calendar)).toMatchObject({ tick: asked });
    expect(host.saving).toBe(false);
    driver.onFrame(600, false);
    expect(host.tick).toBeGreaterThan(asked);
  });

  it('has the rest taken at once by a tick from elsewhere, and the save plays on as the game does', async () => {
    const host = await hall();
    const tick = host.tick;
    const saved = host.save({ kind: 'manual' });
    expect(host.saving).toBe(true);
    host.step(40);
    expect(host.saving).toBe(false);
    const { game } = await loadGame(await saved);
    expect(game.world.calendar.tick).toBe(tick);
    game.step(40);
    expect(worldHash(game)).toBe(worldHash(host.headless));
  });

  it('takes the season\'s snapshot and autosave together', async () => {
    const saves = new SaveManager(new MemoryStorage());
    const game = new Game({ canvas: new MockCanvas(), seed: 'one-taking', registry, createCanvas: mockCanvasFactory(), width: 1280, height: 800, saves });
    await game.start({ embark: 'default' });
    const taken = vi.spyOn(game.host, 'saveAll');
    game.host.world.events.emit({ type: 'SeasonChanged', year: 1, season: 1 });
    game.host.step(2);
    await game.settled();
    expect(taken.mock.calls.map(([, kinds]) => kinds)).toEqual([['snapshot', 'auto']]);
    expect((await saves.list()).map((s) => s.id).sort()).toEqual(['auto-1-1', 'snapshot-0']);
  });
});
