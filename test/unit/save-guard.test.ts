/**
 * A player is never left without a save that loads, and hears of one that does not (`01-architecture/persistence.md` § A save is
 * proved, § Which saves stay). The saves here are a hall's own, restored in earnest.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadGame } from '@app/game-save';
import { HeadlessGame } from '@app/headless';
import { savesThatGo } from '@app/save-keeping';
import { newestPlayable, SaveManager, type Proof, type SaveEntry, type SaveKind } from '@app/save-manager';
import { proveSaves, SaveProver, type Proofs, type ProofThread } from '@app/save-proof';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { MemoryStorage, StorageQuotaError } from '@platform/storage';
import { LoadScreen } from '@ui/screens/load';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';

const registry = loadContent();
const HALL = { seed: 's', fortress: 'Emberhall' };
const BAD = 'The last save does not load.';

/** A save written at the minute `at`. */
function row(id: string, at: number, proof?: Proof, hall = HALL): SaveEntry {
  const kind = id.split('-')[0] as SaveKind;
  return { id, writtenAt: at, ...(proof === undefined ? {} : { proof }), header: {
    formatVersion: 1, compressed: true, gameVersion: '0', ...hall, calendar: { tick: at, year: 1, season: 0, day: 1 }, contentHash: '', population: 7, wealth: 1, playTimeSeconds: 0, kind } };
}
const left = (rows: SaveEntry[], snapshots?: number): string[] => {
  const go = savesThatGo(rows, HALL, snapshots);
  return rows.map((s) => s.id).filter((id) => !go.includes(id));
};

describe('which saves stay', () => {
  it('the last four, and one from a year ago all the way through nine years', () => {
    let rows: SaveEntry[] = [];
    for (let season = 1; season < 36; season += 1) {
      rows.push(row(`auto-${1 + Math.floor(season / 4)}-${season % 4}`, season));
      const ids = left(rows);
      rows = rows.filter((s) => ids.includes(s.id));
      if (season <= 5) continue;
      expect(rows).toHaveLength(5);
      const age = season - (rows[0]?.writtenAt as number);
      if (season >= 8) expect(age >= 4 && age < 8, `season ${season}: ${age} seasons old`).toBe(true);
    }
    expect(rows.map((s) => s.id)).toEqual(['auto-8-0', 'auto-9-0', 'auto-9-1', 'auto-9-2', 'auto-9-3']);
  });

  it('a save that does not load pushes nothing out, and one of them is kept for a report', () => {
    const good = [1, 2, 3, 4].flatMap((n) => [row(`auto-2-${n - 1}`, n, 'good'), row(`snapshot-${n}`, n, 'good')]);
    const all = [...good, ...[5, 6, 7, 8, 9].map((n) => row(`auto-3-${n}`, n, 'bad'))];
    expect(left(all)).toEqual([...good.map((s) => s.id), 'auto-3-9']);
  });

  it('saves that nobody could try roll among themselves, and never push out the last one known to load', () => {
    const all = [row('auto-1-1', 1), row('auto-1-2', 2, 'good'), ...[3, 4, 5, 6, 7].map((n) => row(`snapshot-${n}`, n)), ...[3, 4, 5, 6, 7].map((n) => row(`auto-2-${n}`, n))];
    expect(left(all)).toEqual(expect.arrayContaining(['auto-1-2', 'snapshot-7', 'auto-2-7']));
  });

  it('another hall\'s last good save does not keep this hall\'s from staying, and manual and final saves are none of its business', () => {
    const other = { seed: 't', fortress: 'Oakgate' };
    const all = [row('auto-5-0', 1, 'good'), row('manual-2', 2, 'bad'), row('final-x', 3), ...[4, 5, 6, 7, 8].map((n) => row(`auto-1-${n}`, n, 'good', other)), row('auto-5-1', 9)];
    expect(left(all)).toEqual(['auto-5-0', 'manual-2', 'final-x', 'auto-1-6', 'auto-1-7', 'auto-1-8', 'auto-5-1']);
  });

  it('an autosave written anew for its season takes the place of the older one only when it is not bad', () => {
    expect(left([row('auto-1-1', 1, 'good'), row('auto-1-1-2', 2, 'good')])).toEqual(['auto-1-1-2']);
    expect(left([row('auto-1-1', 1, 'good'), row('auto-1-1-2', 2, 'bad')])).toEqual(['auto-1-1', 'auto-1-1-2']);
    expect(left([row('auto-1-1', 1, 'good'), row('auto-1-1-2', 2)])).toEqual(['auto-1-1', 'auto-1-1-2']);
  });

  it('the first season of the new version takes none of an older version\'s saves but the one whose turn it is', () => {
    const old = [1, 2, 3, 4].flatMap((n) => [row(`auto-${n}-0`, n), row(`snapshot-${n - 1}`, n)]);
    expect(savesThatGo([...old, row('auto-5-0', 5, 'good'), row('snapshot-4', 5, 'good')], HALL)).toEqual(['snapshot-0']);
  });
});

/** A record of the hall goes wrong, in a way that it is saved and does not come back: a thing on the ground has skills, and they are nothing. */
function spoil(game: Game): () => void {
  const entities = game.host.world.entities;
  const thing = entities.allIds().find((id) => entities.kind(id) === 'item' && !entities.has(id, C.Skills));
  if (thing === undefined) throw new Error('the hall has no items');
  entities.add(thing, C.Skills, null as never);
  return () => { entities.remove(thing, C.Skills); };
}

interface Page { readonly game: Game; readonly saves: SaveManager; readonly storage: MemoryStorage; readonly files: string[]; lines(): string[] }
async function hall(storage = new MemoryStorage(), prover = true): Promise<Page> {
  const saves = new SaveManager(storage);
  const files: string[] = [];
  const game = new Game({
    canvas: new MockCanvas(), seed: 'guard', registry, createCanvas: mockCanvasFactory(), width: 1920, height: 1080, saves,
    files: { download: (name) => { files.push(name); }, pick: () => Promise.resolve(null) },
    ...(prover ? { prover: { prove: (ids) => proveSaves(saves, ids) } } : {}),
  });
  await game.start({ embark: 'default' });
  return { game, saves, storage, files, lines: () => game.fortress.log.lines.filter((l) => l.severity === 'danger').map((l) => l.text) };
}
/** The season turns. */
async function season(page: Page, year: number, of: number): Promise<void> {
  page.game.host.step(3);
  Object.assign(page.game, { autosaveDue: { year, season: of } });
  page.game.host.afterTick?.();
  await page.game.proved();
  await new Promise((done) => { setTimeout(done, 2); });
}
const proofs = async (saves: SaveManager): Promise<Record<string, Proof | undefined>> => Object.fromEntries((await saves.list()).map((s) => [s.id, s.proof]));

describe('a hall whose saves do not load', () => {
  let page: Page;
  let mend: () => void;
  beforeAll(async () => {
    page = await hall();
    for (const of of [1, 2]) await season(page, 1, of);
    mend = spoil(page.game);
    for (const [year, of] of [[1, 3], [2, 0], [2, 1], [2, 2], [2, 3]] as const) await season(page, year, of);
  }, 300_000);

  it('keeps every older save, and the last bad one', async () => {
    const { saves } = page;
    expect(await proofs(saves)).toEqual({ 'auto-1-1': 'good', 'auto-1-2': 'good', 'snapshot-0': 'good', 'snapshot-1': 'good', 'auto-2-3': 'bad' });
    await expect(loadGame(await saves.read('auto-2-3') as Uint8Array)).rejects.toThrow();
    expect((await loadGame(await saves.read('auto-1-2') as Uint8Array)).header.fortress).toBe(page.game.host.world.fortress.name);
    expect(newestPlayable(await saves.list())?.id).toMatch(/^(auto-1-2|snapshot-1)$/);
  });

  it('says so once, with the last good save and what to do', () => {
    const said = page.lines().filter((text) => text.startsWith(BAD));
    expect(said).toEqual([`${BAD} Your last good save: Day 1 of Spring, Year 1. Export the bad one on the Load screen and report it: github.com/antonbobkov/vibe-fortress-fable-5.1/issues`]);
    expect(page.game.fortress.log.lines.find((l) => l.text === said[0])?.count).toBe(1);
  });

  it('a save by hand that does not load is answered each time, and leaves the hall unsaved', async () => {
    const { game, saves } = page;
    await game.quickSave();
    await game.proved();
    expect(game.fortress.statusRow2()).toBe(BAD);
    expect(page.lines().filter((text) => text.startsWith(BAD))).toHaveLength(1);
    expect(game.unsavedSince()).toBe(true);
    const manual = (await saves.list()).find((s) => s.header.kind === 'manual') as SaveEntry;
    expect(manual.proof).toBe('bad');

    // The Load screen marks it. Opened, it says what it can do, and it can still be exported.
    await game.openLoad();
    const load = game.topScreen as LoadScreen;
    load.selected = manual.id;
    game.render();
    expect(game.textRows().filter((text) => text.includes('does not load'))).toHaveLength(2);
    await game.loadSave(manual.id);
    game.render();
    const text = game.textRows().join('\n');
    expect(text).toMatch(/Could not load that save: .*damaged/);
    expect(text).toContain('Load this one instead: Day 1 of Spring, Year 1. To report it, export it with [e]: github.com/');
    load.exportSelected();
    await new Promise((done) => { setTimeout(done, 20); });
    expect(page.files).toHaveLength(1);
    load.key({ key: 'Esc', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
  }, 60_000);

  it('once a save loads again the older ones roll, and a new fault is told anew', async () => {
    mend();
    for (const of of [0, 1, 2]) await season(page, 3, of);
    expect((await proofs(page.saves))['auto-3-2']).toBe('good');
    expect(Object.keys(await proofs(page.saves))).not.toContain('snapshot-0');
    spoil(page.game);
    await season(page, 3, 3);
    // The same words: the log counts them on one line.
    expect(page.game.fortress.log.lines.filter((l) => l.text.startsWith(BAD)).reduce((n, l) => n + l.count, 0)).toBe(2);
    expect((await proofs(page.saves))['auto-3-2']).toBe('good');
  }, 60_000);
});

describe('the last good save', () => {
  it('is looked for among those of an earlier version, which nobody has tried; where none loads it says so', async () => {
    const old = await hall(undefined, false);
    await season(old, 1, 1);
    expect(Object.values(await proofs(old.saves))).toEqual([undefined, undefined]);
    const { game, saves } = old;
    const page = { ...old, game: Object.assign(game, { guard: new (await import('@app/save-guard')).SaveGuard(saves, { prove: (ids) => proveSaves(saves, ids) }) }) };
    const mend = spoil(game);
    await season(page, 1, 2);
    expect(page.lines().filter((text) => text.startsWith(BAD))).toEqual([expect.stringContaining('Your last good save: Day 1 of Spring, Year 1.')]);
    expect(Object.keys(await proofs(saves))).toEqual(['auto-1-1', 'auto-1-2', 'snapshot-0']);
    for (const { id, proof } of await saves.list()) if (proof !== 'bad') await saves.delete(id);
    Object.assign(game, { badTold: false });
    await season(page, 1, 3);
    expect(page.lines().filter((text) => text.startsWith(BAD))[1]).toContain('No other save of this fortress loads either. Keep this page open.');
    mend();
  }, 120_000);

  it('a save that is loaded is known to load', async () => {
    const { game, saves } = await hall(undefined, false);
    await game.quickSave();
    const [{ id }] = await saves.list() as [SaveEntry];
    await game.loadSave(id);
    expect((await saves.list())[0]?.proof).toBe('good');
  }, 60_000);
});

describe('the thread that tries a save', () => {
  const blobs = async (): Promise<{ saves: SaveManager; good: string; bad: string }> => {
    const page = await hall(undefined, false);
    await page.game.saveAs('manual', 'manual-1');
    spoil(page.game);
    await page.game.saveAs('manual', 'manual-2');
    return { saves: page.saves, good: 'manual-1', bad: 'manual-2' };
  };
  const thread = (answer: (t: ProofThread, ids: readonly string[]) => void, made: { n: number; ended: number }): ProofThread => {
    made.n += 1;
    const t: ProofThread = { onmessage: null, onerror: null, terminate: () => { made.ended += 1; }, postMessage: ({ ids }) => { setTimeout(() => answer(t, ids), 0); } };
    return t;
  };

  it('has its word checked by the page once, and ends each time', async () => {
    const { saves, good, bad } = await blobs();
    const made = { n: 0, ended: 0 };
    // It calls everything bad.
    const prover = new SaveProver(saves, 'x', () => thread((t, ids) => t.onmessage?.({ data: ids.map(() => 'bad') as Proofs }), made));
    expect(await prover.prove([good]), 'the page can load it').toEqual(['good']);
    expect(await prover.prove([bad])).toEqual(['bad']);
    expect((await saves.list()).map((s) => s.proof)).toEqual(['good', 'bad']);
    expect(await prover.prove([good]), 'the page has found the same before').toEqual(['bad']);
    expect(made).toEqual({ n: 3, ended: 3 });
  }, 60_000);

  it('gives no answer where there is none, its file does not come, or it takes for ever', async () => {
    const saves = new SaveManager(new MemoryStorage());
    const made = { n: 0, ended: 0 };
    expect(await new SaveProver(saves, 'x', () => { throw new Error('no threads'); }).prove(['a', 'b'])).toEqual([null, null]);
    expect(await new SaveProver(saves, 'x', () => thread((t) => t.onerror?.(new Error('404')), made)).prove(['a'])).toEqual([null]);
    expect(await new SaveProver(saves, 'x', () => thread(() => undefined, made), 10).prove(['a'])).toEqual([null]);
    expect(made.ended).toBe(2);
  });
});

describe('a save that is not kept', () => {
  it('is given as one file a season, and the older ones stay', async () => {
    class Full extends MemoryStorage {
      full = false;
      override put(...args: Parameters<MemoryStorage['put']>): Promise<void> {
        return this.full && args[0] === 'saves' ? Promise.reject(new StorageQuotaError('full')) : super.put(...args);
      }
    }
    const storage = new Full();
    const page = await hall(storage);
    await season(page, 1, 1);
    storage.full = true;
    await season(page, 1, 2);
    expect(page.files).toHaveLength(1);
    expect(page.lines()).toEqual(['The browser has no space left, so the game was not saved. You got it as a file instead. Import it on the Load screen.']);
    expect(Object.keys(await proofs(page.saves))).toEqual(['auto-1-1', 'snapshot-0']);
  }, 60_000);

  it('a browser without a store that stays is named, once', async () => {
    const saves = new SaveManager(new MemoryStorage());
    const game = new Game({ canvas: new MockCanvas(), seed: 'guard', registry, createCanvas: mockCanvasFactory(), width: 1920, height: 1080, saves, fleeting: true });
    await game.start({});
    await game.quickSave();
    await game.quickSave();
    expect(game.fortress.log.lines.filter((l) => l.text === 'This browser keeps no saves after the page closes. Export them on the Load screen.').map((l) => l.count)).toEqual([1]);
  });
});

describe('long lists', () => {
  const MANY = 200_000;

  it('a hall with very many things gone comes back', () => {
    const store = new HeadlessGame({ seed: 'free', registry }).world.entities;
    const free = Array.from({ length: MANY }, (_, k) => k);
    store.importSlots(free.map(() => ({ generation: 1, alive: false, kind: 'item' as const })), free);
    expect(store.exportSlots().free).toHaveLength(MANY);
  });

  it('and one with very many tiles that nobody may walk on', () => {
    const game = new HeadlessGame({ seed: 'long', registry });
    const terrain = game.world.scheduler.byId('03') as unknown as { serialize(): { forbiddenTiles: number[] }; deserialize(state: unknown, ctx: unknown): void };
    const state = terrain.serialize();
    const forbiddenTiles = Array.from({ length: MANY }, (_, k) => k);
    terrain.deserialize({ ...state, forbiddenTiles }, {});
    expect(terrain.serialize().forbiddenTiles).toHaveLength(MANY);
  });
});
