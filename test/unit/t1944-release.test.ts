/** T-1944: a page opened before an update and what a later release saves (`save-format.md` § Releases, `persistence.md` § A page left open over a release). */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { saveGame } from '@app/game-save';
import { HeadlessGame } from '@app/headless';
import { siteRelease } from '@app/parts';
import { RELEASE, RELEASE_ASK_MS, RELEASE_TOLD_MS, RELEASE_WAIT_MS, ReleaseWatch } from '@app/release';
import { LaterSaveThere, readSaveHeader, SaveManager, writeInto, type SaveKind, type StoredSave } from '@app/save-manager';
import { rollSaves, snapshotSlot } from '@app/save-keeping';
import { loadContent } from '@content/loader';
import { base64ToBytes } from '@core/serialize';
import { MemoryStorage } from '@platform/storage';
// @ts-expect-error -- a plain .mjs script without type declarations
import { checkAfter, releaseNumber } from '../../scripts/release-number.mjs';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';

const registry = loadContent();
const NEWER = 'the save is from a newer version of the game. Load the page again to get it.';
const OUT = 'A newer version of the game is out. Save, then load the page again.';
const [OLD, NEW] = [1000, 2000];

let hall: HeadlessGame;
beforeAll(() => {
  hall = new HeadlessGame({ seed: 'release', world: 'flat-test', embark: 'default', fortressName: 'Twotabs' });
  hall.step(5);
});
const save = (release: number | undefined, kind: SaveKind = 'manual'): Promise<Uint8Array> => saveGame(hall, { kind, ...(release === undefined ? {} : { release }) });

/** A page of a release over a store that other pages share; the clock gives each save a time of its own. */
function page(storage: MemoryStorage, release: number | null, site: () => Promise<number | null> = () => Promise.resolve(null), pick?: Uint8Array): { game: Game; saves: SaveManager; log(): string[] } {
  let now = Date.now();
  const saves = new SaveManager(storage, () => (now += 1), release);
  const game = new Game({
    canvas: new MockCanvas(), seed: 'release', registry, createCanvas: mockCanvasFactory(), width: 1920, height: 1080, saves, siteRelease: site,
    files: { download: () => {}, pick: () => Promise.resolve(pick ?? null) },
  });
  return { game, saves, log: () => game.fortress.log.lines.map((line) => line.text) };
}
const records = async (storage: MemoryStorage): Promise<Map<string, string>> => new Map((await storage.all<StoredSave>('saves')).map(({ key, value }) => [key, value.blob]));

describe('T-1944 a save of a later release', () => {
  it('does not open on the page, which says why, and lies in the store as it was', async () => {
    const storage = new MemoryStorage();
    const { game, log } = page(storage, OLD);
    await page(storage, NEW).saves.write('manual-1', await save(NEW));
    const before = await records(storage);

    await game.openLoad();
    await game.loadSave('manual-1');
    expect(game.textRows().join('\n')).toContain(`Could not load that save: ${NEWER}`);
    expect(game.textRows().join('\n')).not.toContain('unreadable');
    expect(game.host.started).toBe(false);

    // With a hall of its own open, which goes on, and is saved beside it.
    await game.start({ seed: 'mine' });
    await game.loadSave('manual-1');
    expect(log().slice(-2)).toEqual([`Could not load that save: ${NEWER}`, 'Save before you load the page again.']);
    await game.quickSave();
    const after = await records(storage);
    expect(after.size).toBe(2);
    expect(after.get('manual-1')).toBe(before.get('manual-1'));

    // The page's own lines do not come back with the hall.
    await game.loadSave([...after.keys()].find((id) => id !== 'manual-1') as string);
    expect(log().filter((text) => /load/i.test(text))).toEqual([]);
  });

  it('is not imported either', async () => {
    const storage = new MemoryStorage();
    const { game } = page(storage, OLD, undefined, await save(NEW));
    await game.openLoad();
    await game.importSave();
    expect(game.textRows().join('\n')).toContain(`Import failed: ${NEWER}`);
    expect((await records(storage)).size).toBe(0);
  });

  it('opens on a page of its release, a later one, and one without a number; a save without a number opens everywhere', async () => {
    for (const [wrote, reads] of [[NEW, NEW], [OLD, NEW], [NEW, null], [undefined, OLD], [undefined, null]] as const) {
      const storage = new MemoryStorage();
      const { game, saves } = page(storage, reads, undefined, await save(wrote));
      await saves.write('manual-1', await save(wrote));
      await game.loadSave('manual-1');
      expect(game.screen, `${wrote} on ${reads}`).toBe('fortress');
      await expect(game.importBlob(await save(wrote))).resolves.toMatch(/^manual-/);
    }
  });
});

describe('T-1944 what a page saves', () => {
  it('carries its release, and nothing where the build has none', async () => {
    expect(RELEASE).toBeNull();
    for (const release of [OLD, null]) {
      const storage = new MemoryStorage();
      const { game } = page(storage, release);
      await game.start({ seed: 'mine' });
      await game.quickSave();
      const [blob] = [...(await records(storage)).values()];
      expect(readSaveHeader(base64ToBytes(blob as string)).release).toBe(release ?? undefined);
    }
  });

  it('never lies over a later release\'s save of the same hall: a season\'s autosave and snapshot, with every place taken', async () => {
    const storage = new MemoryStorage();
    const [old, later] = [page(storage, OLD), page(storage, NEW)];
    await old.game.start({ seed: 'both' });
    const { seed, fortress: { name: fortress } } = old.game.host.world;
    const blob = (kind: SaveKind): Promise<Uint8Array> => saveGame(old.game.host.headless, { kind, release: NEW });
    for (const id of ['auto-1-1', 'auto-1-2', 'auto-1-3', 'auto-2-0']) await later.saves.write(id, await blob('auto'));
    for (let n = 0; n < 4; n += 1) await later.saves.write(`snapshot-${n}`, await blob('snapshot'));
    expect((await later.saves.list())[0]?.header).toMatchObject({ seed, fortress, release: NEW });
    const before = await records(storage);

    const season = async (year: number, of: number): Promise<void> => {
      Object.assign(old.game, { autosaveDue: { year, season: of } });
      old.game.host.afterTick?.();
      await old.game.settled();
    };
    await season(1, 1);
    await season(1, 1);
    const own = async (): Promise<string[]> => [...(await records(storage)).keys()].filter((id) => !before.has(id));
    expect(await own()).toEqual(['auto-1-1-3', 'snapshot-4', 'snapshot-5']);
    for (const [year, of] of [[1, 2], [1, 3], [2, 0], [2, 1], [2, 2]] as const) await season(year, of);
    // Its own roll among themselves, four of each, and the year's.
    expect(await own()).toEqual(['auto-1-1-3', 'auto-1-3-2', 'auto-2-0-2', 'auto-2-1', 'auto-2-2', 'snapshot-4', 'snapshot-5', 'snapshot-7', 'snapshot-8']);
    const after = await records(storage);
    for (const [id, held] of before) expect(after.get(id), id).toBe(held);

    // The later release rolls them all, as it does its own.
    await rollSaves(later.saves, { seed, fortress });
    expect([...(await records(storage)).keys()].filter((id) => id.startsWith('auto-'))).toHaveLength(5);
    expect([...(await records(storage)).keys()].filter((id) => id.startsWith('snapshot-'))).toHaveLength(4);
  });

  it('goes elsewhere when the other tab writes there first, between the look and the writing', async () => {
    const storage = new MemoryStorage();
    const [old, later] = [new SaveManager(storage, undefined, OLD), new SaveManager(storage, undefined, NEW)];
    const theirs = await save(NEW);
    let looks = 0;
    const find = async (): Promise<string> => {
      const id = await snapshotSlot(old);
      if ((looks += 1) === 1) await later.write(id, theirs);
      return id;
    };
    expect(await writeInto(old, find, await save(OLD))).toBe('snapshot-1');
    expect(await later.read('snapshot-0')).toEqual(theirs);
    await expect(old.write('snapshot-0', await save(OLD))).rejects.toBeInstanceOf(LaterSaveThere);
    await old.rollAway('snapshot-0');
    expect(await later.read('snapshot-0')).toEqual(theirs);
    // The player's own deletion is done.
    await old.delete('snapshot-0');
    expect(await later.read('snapshot-0')).toBeUndefined();
  });
});

describe('T-1944 a newer release is out', () => {
  const soon = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });

  it('is told once in the log of an open hall, and not kept in its saves', async () => {
    const storage = new MemoryStorage();
    let [site, asked] = [OLD as number | null, 0];
    const { game, log } = page(storage, OLD, () => { asked += 1; return Promise.resolve(site); });
    let now = 0;
    const pass = async (ms: number): Promise<void> => { now += ms; game.updateRelease(now, false); await soon(); game.updateRelease(now += 1, false); };
    await pass(0);
    await pass(RELEASE_ASK_MS);
    expect(asked, 'no hall is open').toBe(0);
    await game.start({ seed: 'mine' });
    const { inFight } = Object.getPrototypeOf(game.fortress) as { inFight(): boolean };
    game.fortress.inFight = () => true;
    await pass(RELEASE_WAIT_MS);
    expect(asked, 'in a fight').toBe(0);
    game.fortress.inFight = inFight;
    await pass(RELEASE_WAIT_MS);
    expect([asked, log().includes(OUT)]).toEqual([1, false]);
    await pass(RELEASE_ASK_MS / 2);
    expect(asked, 'seldom').toBe(1);

    site = NEW;
    game.updateRelease(now += RELEASE_ASK_MS, true);
    expect(asked, 'not while the page is hidden').toBe(1);
    await pass(0);
    site = NEW + 1;
    await pass(RELEASE_TOLD_MS - RELEASE_ASK_MS);
    expect([asked, log().filter((text) => text === OUT).length], 'one a day is enough').toEqual([2, 1]);
    await pass(RELEASE_ASK_MS);
    expect(log().filter((text) => text === OUT).length + game.fortress.log.lines.reduce((n, line) => n + (line.text === OUT ? line.count - 1 : 0), 0), 'the next release').toBe(2);

    await game.quickSave();
    await game.loadSave([...(await records(storage)).keys()][0] as string);
    expect(log()).not.toContain(OUT);
  });

  it('waits for the end of a fight, to ask and to tell', async () => {
    let [asked, fight] = [0, true];
    const watch = new ReleaseWatch(OLD, () => { asked += 1; return Promise.resolve(NEW); });
    const told = (now: number): boolean => watch.look(now, () => !fight);
    told(0);
    expect([told(RELEASE_ASK_MS), asked]).toEqual([false, 0]);
    fight = false;
    expect([told(RELEASE_ASK_MS + 1), asked], 'looked for again a little later').toEqual([false, 0]);
    told(RELEASE_ASK_MS + RELEASE_WAIT_MS);
    fight = true;
    await soon();
    expect([told(RELEASE_ASK_MS + RELEASE_WAIT_MS + 1), asked]).toEqual([false, 1]);
    fight = false;
    expect(told(RELEASE_ASK_MS + 2 * RELEASE_WAIT_MS + 1)).toBe(true);
    expect(told(RELEASE_ASK_MS + 2 * RELEASE_WAIT_MS + 2)).toBe(false);
  });

  it('is not told without a line, of an older release, or to a build without a number', async () => {
    for (const [own, site] of [[OLD, () => Promise.reject(new Error('offline'))], [NEW, () => Promise.resolve(OLD)], [OLD, () => Promise.resolve(null)], [null, () => Promise.resolve(NEW)]] as const) {
      const watch = new ReleaseWatch(own, site);
      for (let n = 0; n < 4; n += 1) {
        expect(watch.look(n * RELEASE_ASK_MS, () => true)).toBe(false);
        await soon();
      }
    }
    expect(await siteRelease({ read: () => Promise.reject(new Error('offline')) })).toBeNull();
    expect(await siteRelease({ read: () => Promise.resolve('<head><title>Deepholm</title></head>') })).toBeNull();
    expect(await siteRelease({ read: () => Promise.resolve('<meta name="release" content="1798810390">') })).toBe(1798810390);
  });
});

describe('T-1944 the number of a release', () => {
  it('is the time the source last changed on the main line, and goes up when a release is taken back', () => {
    const directory = mkdtempSync(join(tmpdir(), 't1944-'));
    let clock = 1_800_000_000;
    const git = (...args: string[]): void => {
      const date = `${(clock += 10)} +0000`;
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: directory, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
    };
    const commit = (file: string, text: string): number => {
      mkdirSync(join(directory, file, '..'), { recursive: true });
      writeFileSync(join(directory, file), text);
      git('add', '-A');
      git('commit', '-qm', file);
      return clock;
    };
    try {
      git('init', '-qb', 'master');
      const first = commit('src/a.ts', '1');
      commit('docs/a.md', '1');
      expect(releaseNumber(directory), 'documents make no release').toBe(first);

      git('checkout', '-qb', 'branch');
      commit('src/a.ts', '2');
      git('checkout', '-q', 'master');
      const second = commit('src/b.ts', '1');
      git('merge', '-q', '--no-ff', '-m', 'merge', 'branch');
      const merged = clock;
      expect(merged).toBeGreaterThan(second);
      expect(releaseNumber(directory)).toBe(merged);

      git('revert', '--no-edit', '-m', '1', 'HEAD');
      expect(releaseNumber(directory)).toBe(clock);

      writeFileSync(join(directory, 'src/a.ts'), 'mine');
      expect(() => releaseNumber(directory)).toThrow('not committed');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('is not published over a higher one', () => {
    const html = `<meta name="release" content="${NEW}">`;
    expect(() => checkAfter(OLD, html)).toThrow('Setting the site back');
    expect(() => checkAfter(NEW, html)).not.toThrow();
    expect(() => checkAfter(OLD, '<title>Deepholm</title>')).not.toThrow();
  });
});
