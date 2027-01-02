/**
 * What is done with the saves a hall has just written (`01-architecture/persistence.md` § A save is proved): each is tried, and
 * only then do older ones go. Where one does not load, the last that does is found.
 */

import { ofHall, rollSaves, type Hall } from './save-keeping';
import { writtenAfter, type SaveEntry, type SaveManager } from './save-manager';
import type { SaveProver } from './save-proof';

/** What came of a hall's new saves. */
export interface Verdict {
  /** They do not load. */
  readonly bad: boolean;
  /** For saves that do not load: the last of the hall that does, null where there is none. */
  readonly last: SaveEntry | null;
}

export class SaveGuard {
  private work: Promise<unknown> = Promise.resolve();

  /** Without a prover no save is tried; the last one known to load stays all the same (`save-keeping.ts`). */
  constructor(private readonly saves: SaveManager, private readonly prover: Pick<SaveProver, 'prove'> | null) {}

  /** Resolves when the saves written so far have been tried. */
  async settled(): Promise<void> {
    await this.work.catch(() => undefined);
  }

  /** `ids`: saves of one moment that `hall` has just written. `snapshots`: how many of them to keep. */
  after(ids: readonly string[], hall: Hall, snapshots: number): Promise<Verdict> {
    const next = this.work.catch(() => undefined).then(() => this.look(ids, hall, snapshots));
    this.work = next;
    return next;
  }

  private async look(ids: readonly string[], hall: Hall, snapshots: number): Promise<Verdict> {
    const bad = ((await this.prover?.prove(ids)) ?? []).includes('bad');
    const last = bad ? await this.lastGood(ids, hall) : null;
    await rollSaves(this.saves, hall, snapshots);
    return { bad, last };
  }

  /** The hall's last save that loads; those nobody has tried yet, as of an earlier release, are tried now. */
  private async lastGood(but: readonly string[], hall: Hall): Promise<SaveEntry | null> {
    const older = (await this.saves.list())
      .filter((s) => !but.includes(s.id) && ofHall(s, hall) && s.header.kind !== 'final' && s.proof !== 'bad' && !this.saves.isLater(s.header))
      .sort((a, b) => (writtenAfter(a, b) ? -1 : 1));
    for (const save of older) if (save.proof === 'good' || (await this.prover?.prove([save.id]))?.[0] === 'good') return save;
    return null;
  }
}
