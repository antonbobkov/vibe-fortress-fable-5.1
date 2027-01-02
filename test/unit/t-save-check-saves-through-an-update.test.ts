/** A player's saves when the game was updated while the page was open, and what an import becomes (`persistence.md` § Failure handling, § Export and import). */
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { gameSections, gameHeader, saveGame, type EntityStoreState } from '@app/game-save';
import { HeadlessGame } from '@app/headless';
import type { Trouble } from '@app/parts';
import { jsonSection, readJsonSection, readSave, SaveManager, SAVE_FORMAT_VERSION, writeSave, type StoredSave } from '@app/save-manager';
import { rollSaves } from '@app/save-keeping';
import { loadContent } from '@content/loader';
import { base64ToBytes, bytesToBase64 } from '@core/serialize';
import { MemoryStorage } from '@platform/storage';
import { LoadScreen } from '@ui/screens/load';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';

const registry = loadContent();
const NEWER = 'the save is from a newer version of the game. Load the page again to get it.';

let hall: HeadlessGame;
let whole: Uint8Array;
/** A save with a creature this version does not have, as an old page meets one. */
let newer: Uint8Array;
/** A save whose sections open and hold what the game does not expect. */
let odd: Uint8Array;

beforeAll(async () => {
  hall = new HeadlessGame({ seed: 'update', world: 'flat-test', embark: 'default', fortressName: 'Oldpage' });
  hall.step(5);
  whole = await saveGame(hall, { kind: 'manual' });
  const save = await readSave(whole);
  newer = await writeSave({ ...save.header, contentHash: 'of-a-newer-version' }, save.sections.map((s) => {
    if (s.name !== 'entities') return s;
    const entities = readJsonSection(s) as EntityStoreState;
    ((entities.components['Creature'] as [number, Record<string, unknown>][])[0] as [number, Record<string, unknown>])[1]['species'] = 'beast_to_come';
    return jsonSection('entities', entities);
  }));
  odd = await writeSave(gameHeader(hall, 'manual'), gameSections(hall).map((s) => (s.name === 'systems' ? jsonSection('systems', { 11: { stateVersion: 1, state: null } }) : s)));
});

async function gameWith(blob: Uint8Array, site?: Trouble): Promise<{ game: Game; saves: SaveManager; storage: MemoryStorage; files: { name: string; blob: Uint8Array }[]; screen(): string }> {
  const storage = new MemoryStorage();
  const saves = new SaveManager(storage);
  await saves.write('manual-1', blob);
  const files: { name: string; blob: Uint8Array }[] = [];
  const game = new Game({
    canvas: new MockCanvas(), seed: 'update', registry, createCanvas: mockCanvasFactory(), width: 1920, height: 1080, saves,
    files: { download: (name, data) => void files.push({ name, blob: data }), pick: () => Promise.resolve(blob) },
    ...(site === undefined ? {} : { siteNow: () => Promise.resolve(site) }),
  });
  return { game, saves, storage, files, screen: () => game.textRows().join('\n') };
}

describe('a save of a newer version, on a page opened before the update', () => {
  it('is refused in plain words, and its row stays as it is and can be exported', async () => {
    const { game, files, screen } = await gameWith(newer);
    await game.openLoad();
    await game.loadSave('manual-1');
    expect(screen()).toContain(`Could not load that save: ${NEWER}`);
    expect(screen()).not.toContain('beast_to_come');
    expect(screen()).not.toContain('unreadable');
    expect(screen()).toContain('Oldpage');
    (game.topScreen as LoadScreen).exportSelected();
    await expect.poll(() => files.map((f) => f.name), { interval: 1 }).toEqual(['oldpage-y1-0-d1.deepholm']);
    expect(files[0]?.blob).toEqual(newer);
  });

  it('says the same of an import', async () => {
    const { game, screen } = await gameWith(newer);
    await game.openLoad();
    await game.importSave();
    expect(screen()).toContain(`Import failed: ${NEWER}`);
  });

  it('that looks damaged to the old page is not called damaged while the site has a newer release', async () => {
    for (const [site, words] of [['newer', NEWER], ['broken', 'the save is damaged'], ['offline', 'the save is damaged'], [undefined, 'the save is damaged']] as const) {
      const { game, screen } = await gameWith(odd, site);
      await game.openLoad();
      await game.loadSave('manual-1');
      expect(screen(), String(site)).toContain(`Could not load that save: ${words}`);
    }
  });

  it('does not ask the site about a file that is no save', async () => {
    const { game, screen } = await gameWith(whole, 'newer');
    await game.openLoad();
    await game.importBlob(new Uint8Array(64)).catch(() => {});
    Object.assign(game, { files: { download: () => {}, pick: () => Promise.resolve(new Uint8Array(64)) } });
    await game.importSave();
    expect(screen()).toContain('Import failed: this file is not a Deepholm save');
  });

  it('tells a player with a hall open to save it first', async () => {
    const { game, saves } = await gameWith(whole);
    await saves.write('manual-2', newer);
    await game.loadSave('manual-1');
    await game.loadSave('manual-2');
    expect(game.fortress.log.lines.slice(-2).map((l) => l.text)).toEqual([`Could not load that save: ${NEWER}`, 'Save before you load the page again.']);
    expect(game.screen).toBe('fortress');
  });

  it('of a newer container is exported under its own name', async () => {
    const { game, storage, files } = await gameWith(whole);
    const record = await storage.get<StoredSave>('saves', 'manual-1') as StoredSave;
    const blob = base64ToBytes(record.blob);
    new DataView(blob.buffer, blob.byteOffset).setUint32(4, SAVE_FORMAT_VERSION + 1, true);
    await storage.put('saves', 'manual-1', { ...record, blob: bytesToBase64(blob) });
    await game.exportSave('manual-1');
    expect(files.map((f) => f.name)).toEqual(['oldpage-y1-0-d1.deepholm']);
  });
});

describe('the store', () => {
  it('that does not give a save says so on the screen the player asked from', async () => {
    const { game, saves, screen } = await gameWith(whole);
    await game.openLoad();
    saves.read = () => Promise.reject(new Error('The database is shut.'));
    await game.loadSave('manual-1');
    expect(screen()).toContain('Could not load that save: The database is shut.');
    expect(screen()).not.toContain('unreadable');
  });

  it('keeps an imported autosave as the player\'s own: it does not roll away', async () => {
    const { game, saves, screen } = await gameWith(whole);
    const id = await game.importBlob(await saveGame(hall, { kind: 'auto' }));
    for (let season = 0; season < 4; season += 1) {
      await new Promise((done) => { setTimeout(done, 2); });
      await saves.write(`auto-2-${season}`, await saveGame(hall, { kind: 'auto' }));
    }
    expect(await rollSaves(saves, { seed: hall.world.seed, fortress: hall.world.fortress.name })).toEqual([]);
    expect((await saves.list()).find((s) => s.id === id)?.header.kind).toBe('manual');
    await game.openLoad();
    expect(screen().match(/\(auto\)/g)).toHaveLength(4);
  });
});
