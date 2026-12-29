/**
 * Long work done a few milliseconds at a time, so that the page goes on drawing and answering
 * (`01-architecture/architecture-overview.md` § The parts of the page): the work is a generator that yields where it
 * may be interrupted, and the page rests between the slices.
 */

export interface Pace {
  /** The work goes on for so long before the next rest, ms. */
  sliceMs(): number;
  /** Lets the page draw and answer; resolves when the work may go on. */
  rest(): Promise<void>;
}

/** So long a slice is felt by nobody, ms. */
const SLICE_MS = 16;
/** A slice when the player has chosen and waits for the work, ms. */
const HURRY_MS = 50;
/** A slice while nobody looks, ms: a hidden page is woken but once a second. */
const HIDDEN_SLICE_MS = 1000;

export const pause = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });

export const hidden = (): boolean => typeof document !== 'undefined' && document.hidden;

/** Resolves when what was drawn is on the screen; a hidden page draws none, and Node has none. */
export const seen = (): Promise<void> => (typeof requestAnimationFrame === 'undefined' ? pause(0)
  : Promise.race([pause(100), new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); })]));

/** How long a slice may be: a hurried one is for a player who waits for the end of the work. */
export const sliceMs = (hurried = false): number => (hidden() ? HIDDEN_SLICE_MS : hurried ? HURRY_MS : SLICE_MS);

/** The pace beside a running game. */
export const BESIDE: Pace = { sliceMs, rest: () => pause(0) };

/** Run the work to its end, a slice at a time; answers what it returns. */
export async function inSlices<T>(work: Generator<void, T>, pace: Pace): Promise<T> {
  for (;;) {
    const until = performance.now() + pace.sliceMs();
    do {
      const step = work.next();
      if (step.done === true) return step.value;
    } while (performance.now() < until);
    await pace.rest();
  }
}
