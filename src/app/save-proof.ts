/**
 * Whether a stored save loads (`01-architecture/persistence.md` § A save is proved): it is read back from the store, restored
 * into a fresh world and played for a tick, on a thread of its own, and the store keeps the answer beside the save.
 */

import { loadGame } from './game-save';
import { saveBody, type Proof, type SaveManager } from './save-manager';

/** A proof that has not come after so long does not come, ms: a great hall's takes about two seconds. */
export const PROOF_WAIT_MS = 120_000;

/** The answer for each save; null where there is none, for the save is gone or there was nobody to try it. */
export type Proofs = readonly (Proof | null)[];

/**
 * Tries stored saves here and now: a second or so for a great hall. One that holds the same as the one before it, as a season's
 * autosave and its snapshot do, has its answer. `keepBad`: note in the store that one does not load, too.
 */
export async function proveSaves(saves: SaveManager, ids: readonly string[], keepBad = true): Promise<Proofs> {
  const proofs: (Proof | null)[] = [];
  let last: { readonly body: Uint8Array; readonly proof: Proof } | null = null;
  for (const id of ids) {
    const blob = await saves.read(id);
    if (blob === undefined) {
      proofs.push(null);
      continue;
    }
    const body = bodyOf(blob);
    const same: boolean = last !== null && body !== null && sameBytes(last.body, body);
    const proof: Proof = same && last !== null ? last.proof : await loads(blob);
    if (body !== null) last = { body, proof };
    if (proof === 'good' || keepBad) await saves.mark(id, blob, proof);
    proofs.push(proof);
  }
  return proofs;
}

/** What a save holds beside its header; null when it is none. */
function bodyOf(blob: Uint8Array): Uint8Array | null {
  try {
    return saveBody(blob);
  } catch {
    return null;
  }
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, k) => byte === b[k]);

async function loads(blob: Uint8Array): Promise<Proof> {
  try {
    const { game, header } = await loadGame(blob);
    // An ended hall is looked at, and plays no more.
    if (header.kind !== 'final') game.step(1);
    return 'good';
  } catch {
    return 'bad';
  }
}

/** What the prover uses of a web worker. */
export interface ProofThread {
  onmessage: ((message: { data: Proofs }) => void) | null;
  onerror: ((error: unknown) => void) | null;
  postMessage(order: ProofOrder): void;
  terminate(): void;
}
export interface ProofOrder { readonly database: string; readonly ids: readonly string[] }

const aThread = (): ProofThread => new Worker(new URL('./save-worker.ts', import.meta.url), { type: 'module', name: 'saves' }) as unknown as ProofThread;

/**
 * Has saves tried on a thread of their own, which goes when it has answered: a whole hall lies in its memory.
 *
 * The thread notes in the store what loads. What it cannot load is tried once more here, for it is the page that will have to
 * load it, and a thread may have less room; it costs the page a second. Once the page has found the same, the thread's word is enough.
 */
export class SaveProver {
  private pageAgrees = false;

  constructor(private readonly saves: SaveManager, private readonly database: string, private readonly thread: () => ProofThread = aThread, private readonly waitMs = PROOF_WAIT_MS) {}

  async prove(ids: readonly string[]): Promise<Proofs> {
    const proofs = await this.ask(ids);
    if (!proofs.includes('bad')) return proofs;
    if (this.pageAgrees) {
      for (const [k, id] of ids.entries()) {
        const blob = proofs[k] === 'bad' ? await this.saves.read(id) : undefined;
        if (blob !== undefined) await this.saves.mark(id, blob, 'bad');
      }
      return proofs;
    }
    const here = await proveSaves(this.saves, ids);
    if (here.includes('bad')) this.pageAgrees = true;
    return here;
  }

  private ask(ids: readonly string[]): Promise<Proofs> {
    return new Promise((answer) => {
      const nobody = ids.map(() => null);
      let thread: ProofThread | null = null;
      const timer = setTimeout(() => end(nobody), this.waitMs);
      const end = (proofs: Proofs): void => {
        clearTimeout(timer);
        thread?.terminate();
        answer(proofs);
      };
      try {
        thread = this.thread();
        thread.onmessage = ({ data }): void => end(data);
        // Its file did not come, as after a release, or it ran out of memory: nobody has tried the save.
        thread.onerror = (): void => end(nobody);
        thread.postMessage({ database: this.database, ids });
      } catch {
        end(nobody);
      }
    });
  }
}
