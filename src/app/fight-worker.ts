/**
 * The thread that fights run on beside the game (`fight-runner.ts`): a file of its own in the build,
 * fetched when the first fight is asked for. All it does is in `fight-bench.ts`.
 */

import { FightBench, type FightAnswer, type FightOrder } from './fight-bench';

/** The two things of a worker's global scope used here; the project's types are the window's. */
interface WorkerScope {
  onmessage: ((message: { data: FightOrder }) => void) | null;
  postMessage(answer: FightAnswer): void;
}
const scope = globalThis as unknown as WorkerScope;

/** How long a fight runs before the thread looks whether it is still wanted. */
const SLICE_MS = 40;

// A message to itself lets the waiting ones in first, and unlike a timer has no least wait.
const bell = new MessageChannel();
let next: (() => void) | null = null;
bell.port1.onmessage = (): void => next?.();

const bench = new FightBench((answer) => scope.postMessage(answer), (run) => {
  next = run;
  bell.port2.postMessage(0);
}, SLICE_MS);
scope.onmessage = ({ data }): void => bench.take(data);
