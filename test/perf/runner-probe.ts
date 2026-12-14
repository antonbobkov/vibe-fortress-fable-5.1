/**
 * T-1202: how fast the runner is, by a fixed piece of work timed in the same process as a budget it scales.
 *
 * GitHub's runners come in speed bands: the same atlas build takes about 850, 1,200 or 1,500 ms by runner. A budget in
 * plain milliseconds then fails a slow runner on its speed alone. The probe is work that never changes with the game,
 * written here and not imported, so that neither a faster nor a slower game makes the probe faster or slower with it.
 *
 * Of the kinds of work tried on GitHub's kinds of runner (a raster's pixels set and blended, integer work on typed
 * arrays, floating-point arithmetic, and small objects made and filed by string keys), the last tracked the atlas build
 * best; the raster's ratio to the build moved from 10.4 to 17.5 by runner. The build makes and files thousands of small
 * frames and pictures; so does the probe. Over eight runs on seven kinds of runner the warm build took 12.3 to 15.1 times
 * this probe (T-1202's work file).
 */

interface Thing {
  readonly x: number;
  readonly y: number;
  readonly c: string;
}

/** The probe's work once: small objects made, filed by string keys and some of them sorted. */
export function probeWork(): number {
  let check = 0;
  for (let round = 0; round < 3; round += 1) {
    const things: Thing[] = [];
    for (let k = 0; k < 150_000; k += 1) things.push({ x: k + round, y: k * 2, c: k % 3 === 0 ? 'a' : 'b' });
    const filed = new Map<string, Thing>();
    for (let k = 0; k < 30_000; k += 1) filed.set(`key/${k % 977}/${k}`, things[k] as Thing);
    const nums = things.slice(0, 60_000).map((t) => (t.x * 7919) % 10007);
    nums.sort((a, b) => a - b);
    check += filed.size + (nums[100] as number) + (filed.get(`key/${round}/${round}`)?.y ?? 0);
  }
  return check;
}

/** How many times the probe's work is timed; the least is the runner's speed (its garbage collections vary run to run). */
export const PROBE_RUNS = 7;

/** The probe's least time over `runs` runs of its work, ms (one more run first, to compile it). */
export function probeMs(now: () => number, runs = PROBE_RUNS): number {
  let sink = probeWork();
  let least = Infinity;
  for (let k = 0; k < runs; k += 1) {
    const t0 = now();
    sink += probeWork();
    least = Math.min(least, now() - t0);
  }
  if (sink < 0) throw new Error('runner probe: impossible sum');
  return least;
}
