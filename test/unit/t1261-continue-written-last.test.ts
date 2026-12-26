/**
 * T-1261: Continue loaded the older of two saves made at the same game tick (play-test 17, finding
 * 4: designations made while paused, F5, and Continue brought back the save from before them), and
 * same-tick saves read the same in the Load list. Continue now loads the save written last, the
 * Load list puts it first in its group, and each row says when it was written.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { formatDate } from '@core/calendar';
import { listingOf } from '@app/game';
import { newestPlayable } from '@app/save-manager';
import { SaveManager, jsonSection, writeSave, type SaveHeader } from '@app/save-manager';
import { MemoryStorage } from '@platform/storage';
import { Keymap, type KeymapRow } from '@ui/keymap';
import { LoadScreen, writtenText } from '@ui/screens/load';
import { Strings } from '@ui/strings';

const registry = loadContent();

function header(kind: SaveHeader['kind'], tick: number): Omit<SaveHeader, 'formatVersion' | 'compressed'> {
  return {
    gameVersion: '0.2.0', seed: 's', fortress: 'Silverstair', calendar: { tick, year: 4, season: 2, day: 7 },
    contentHash: registry.contentHash, population: 80, wealth: 77572, playTimeSeconds: 0, kind,
  };
}

/** A store whose clock the test sets: each write is stamped with the time `at` holds then. */
function store(): { saves: SaveManager; at: { now: number } } {
  const at = { now: 1_000_000 };
  return { saves: new SaveManager(new MemoryStorage(), () => at.now), at };
}

const blob = (kind: SaveHeader['kind'], tick: number): Promise<Uint8Array> => writeSave(header(kind, tick), [jsonSection('world', {})]);

describe('T-1261 Continue loads the save written last', () => {
  it('two saves at the same tick, written A then B: Continue gives B, whatever their ids', async () => {
    const { saves, at } = store();
    await saves.write('manual-1000', await blob('manual', 5000));
    at.now += 60_000;
    await saves.write('manual-9000', await blob('manual', 5000));
    expect(newestPlayable(await saves.list())?.id).toBe('manual-9000');
    // B's id sorting first does not decide either.
    const other = store();
    await other.saves.write('manual-9000', await blob('manual', 5000));
    other.at.now += 60_000;
    await other.saves.write('manual-1000', await blob('manual', 5000));
    expect(newestPlayable(await other.saves.list())?.id).toBe('manual-1000');
  });

  it('a save of a lower tick written last (an older save loaded, played a little and saved) is the one Continue loads', async () => {
    const { saves, at } = store();
    await saves.write('auto-4-2', await blob('auto', 9000));
    at.now += 1000;
    await saves.write('manual-2', await blob('manual', 7000));
    expect(newestPlayable(await saves.list())?.id).toBe('manual-2');
    // A final save is never Continue's, however late.
    at.now += 1000;
    await saves.write('final-silverstair', await blob('final', 9500));
    expect(newestPlayable(await saves.list())?.id).toBe('manual-2');
  });

  it('a record written before the time was kept counts as older than any that has it; a manual id gives its own time', async () => {
    const storage = new MemoryStorage();
    const saves = new SaveManager(storage, () => 50);
    // Old records with no time: the autosave of the highest tick, and a manual save whose id says when.
    await storage.put('saves', 'auto-4-3', { header: { ...header('auto', 9000), formatVersion: 1, compressed: true }, blob: '' });
    await storage.put('saves', 'manual-40', { header: { ...header('manual', 8000), formatVersion: 1, compressed: true }, blob: '' });
    let list = await saves.list();
    expect(list.find((s) => s.id === 'auto-4-3')?.writtenAt).toBeUndefined();
    expect(list.find((s) => s.id === 'manual-40')?.writtenAt).toBe(40);
    expect(newestPlayable(list)?.id).toBe('manual-40');
    await saves.write('auto-4-0', await blob('auto', 8500));
    list = await saves.list();
    expect(list.find((s) => s.id === 'auto-4-0')?.writtenAt).toBe(50);
    expect(newestPlayable(list)?.id).toBe('auto-4-0');
  });
});

describe('T-1261 the Load list tells same-tick saves apart', () => {
  const keymap = Keymap.fromRows(registry.derived<readonly KeymapRow[]>('keymap'));
  const strings = new Strings(registry);

  it('each row says when it was written, and the one written last stands first in its group', () => {
    const t0 = new Date(2026, 11, 16, 14, 32, 5).getTime();
    const listing = [
      listingOf('manual-1', { ...header('manual', 5000), formatVersion: 1, compressed: true }, t0),
      listingOf('manual-2', { ...header('manual', 5000), formatVersion: 1, compressed: true }, t0 + 125_000),
      listingOf('manual-3', { ...header('manual', 6000), formatVersion: 1, compressed: true }, t0 - 3_600_000),
    ];
    const screen = new LoadScreen({ saves: () => listing, load: () => {}, remove: () => {}, exportSave: () => {}, importSave: () => {}, back: () => {} }, keymap, strings);
    expect(writtenText(t0)).toBe('2026-12-16 14:32:05');
    expect(screen.ordered().map((s) => s.id)).toEqual(['manual-2', 'manual-1', 'manual-3']);
    const day = (tick: number): string => `Silverstair · ${formatDate(tick)} · 80 dwarves · 77,572 ☼`;
    expect(screen.ordered().map((s) => screen.line(s))).toEqual([
      `${day(5000)} · saved 2026-12-16 14:34:10`,
      `${day(5000)} · saved 2026-12-16 14:32:05`,
      `${day(6000)} · saved 2026-12-16 13:32:05`,
    ]);
    // A save whose time is not known reads as before.
    expect(screen.line(listingOf('auto-4-2', { ...header('auto', 5000), formatVersion: 1, compressed: true }))).not.toContain('saved');
  });
});
