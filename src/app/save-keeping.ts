/**
 * Which saves the game writes by itself stay and which go (`01-architecture/persistence.md` § Which saves stay). Each is
 * written beside the older ones, under an id of its own; they go only once it has been proved (`save-proof.ts`).
 */

import { snapshotSaveId, writtenAfter, type SaveEntry, type SaveHeader, type SaveManager } from './save-manager';

/** `persistence.md` § Which saves stay: the autosaves written last. */
export const AUTOSAVES_KEPT = 4;

/** `persistence.md` § Which saves stay: the snapshots written last. */
export const SNAPSHOTS_KEPT = 4;

/** What tells one hall's saves from another's. */
export type Hall = Pick<SaveHeader, 'seed' | 'fortress'>;
export const ofHall = (save: SaveEntry, hall: Hall): boolean => save.header.seed === hall.seed && save.header.fortress === hall.fortress;

/** The free autosave id of a season: its own, or numbered from the second save on that comes to the same season of the same year. */
export async function autoSaveSlot(saves: SaveManager, own: string): Promise<string> {
  const held = new Set((await saves.list()).map((s) => s.id));
  let id = own;
  for (let n = 2; held.has(id); n += 1) id = `${own}-${n}`;
  return id;
}

/** The first free snapshot id. */
export async function snapshotSlot(saves: SaveManager): Promise<string> {
  const held = new Set((await saves.list()).map((s) => s.id));
  let n = 0;
  while (held.has(snapshotSaveId(n))) n += 1;
  return snapshotSaveId(n);
}

/** The year and season an autosave's id names. */
function seasonOfId(id: string): { readonly year: number; readonly season: number } | null {
  const named = /^auto-(\d+)-(\d+)(?:-\d+)?$/.exec(id);
  return named === null ? null : { year: Number(named[1]), season: Number(named[2]) };
}

/**
 * The autosaves and snapshots that go, of `rows`, when `hall` has written one: each kind beyond those written last, whichever
 * hall they are of, and an autosave of the hall that it has written anew for the same season. What stays besides:
 * - one autosave of the hall from a year ago: of those beyond the four, the first of the latest year;
 * - the last that is known to load, of the hall and of all: one that has not been tried does not push it out;
 * - the last that is known not to load, for a report. It counts among none of the others.
 * Manual and final saves are never among them.
 */
export function savesThatGo(rows: readonly SaveEntry[], hall: Hall, snapshots = SNAPSHOTS_KEPT, autosaves = AUTOSAVES_KEPT): string[] {
  const own = rows.filter((s) => s.header.kind === 'auto' || s.header.kind === 'snapshot').sort((a, b) => (writtenAfter(a, b) ? -1 : 1));
  const go = new Set(own.filter((s) => s.proof === 'bad').slice(1));
  const whole = own.filter((s) => s.proof !== 'bad');
  const autos: SaveEntry[] = [];
  const seasons = new Set<string>();
  for (const save of whole.filter((s) => s.header.kind === 'auto')) {
    const at = ofHall(save, hall) ? seasonOfId(save.id) : null;
    const season = at === null ? null : `${at.year}-${at.season}`;
    if (season !== null && seasons.has(season)) go.add(save);
    else autos.push(save);
    if (season !== null) seasons.add(season);
  }
  const past = autos.slice(autosaves);
  for (const save of [...past, ...whole.filter((s) => s.header.kind === 'snapshot').slice(snapshots)]) go.add(save);
  // The rows run from the save written last to the first: of the latest year's, the last one met.
  let year: { readonly save: SaveEntry; readonly of: number } | null = null;
  for (const save of past) {
    const at = ofHall(save, hall) ? seasonOfId(save.id) : null;
    if (at !== null && (year === null || at.year >= year.of)) year = { save, of: at.year };
  }
  if (year !== null) go.delete(year.save);
  const good = whole.filter((s) => s.proof === 'good');
  for (const save of [good[0], good.find((s) => ofHall(s, hall))]) if (save !== undefined) go.delete(save);
  return [...go].map((s) => s.id);
}

/** Lets the saves roll that go; those of a later release than the page's are not counted and stay. Returns their ids. */
export async function rollSaves(saves: SaveManager, hall: Hall, snapshots = SNAPSHOTS_KEPT): Promise<string[]> {
  const go = savesThatGo((await saves.list()).filter((s) => !saves.isLater(s.header)), hall, snapshots);
  for (const id of go) await saves.rollAway(id);
  return go;
}
