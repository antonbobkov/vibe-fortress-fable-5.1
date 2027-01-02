/** The thread a stored save is tried on (`save-proof.ts`): a file of its own in the build, fetched at the first save. */

import { IndexedDbStorage } from '@platform/storage';
import { SaveManager } from './save-manager';
import { proveSaves, type ProofOrder, type Proofs } from './save-proof';

/** The two things of a worker's global scope used here; the project's types are the window's. */
interface WorkerScope {
  onmessage: ((message: { data: ProofOrder }) => void) | null;
  postMessage(answer: Proofs): void;
}
const scope = globalThis as unknown as WorkerScope;

scope.onmessage = ({ data }): void => {
  const storage = new IndexedDbStorage(data.database);
  void proveSaves(new SaveManager(storage), data.ids, false).catch((): Proofs => data.ids.map(() => null)).then((proofs) => {
    storage.close();
    scope.postMessage(proofs);
  });
};
