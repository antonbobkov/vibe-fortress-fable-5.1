/**
 * T-1864 way 2, for measuring only (branch t-bins-measure-arm, never merged): some bins from the start.
 * `BINS_TILES`: a stockpile that takes small goods may have one bin for so many of its tiles (4: a quarter; 1: all; absent: none).
 * `BINS_PACK=1`: what lies loose on a stockpile goes into the bins standing there, and on a full one a bin is set down where one such thing lies.
 */
const env = (name: string): number => Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[name] ?? 0);
export const BINS_TILES = env('BINS_TILES');
export const BINS_PACK = env('BINS_PACK') === 1;
/** Hauls into the bins of one stockpile asked for in one hour. */
export const PACK_AN_HOUR = 10;
