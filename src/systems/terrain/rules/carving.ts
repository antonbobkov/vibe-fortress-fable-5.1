/**
 * What an engraving shows (`03` § Engravings): one of the hall's own moments (24 § The hall's
 * moments), or a small thing of any hall. Chosen with no random number, from what the hall's walls and
 * floors show already, so that a room reads as a row of different scenes.
 */
import type { Tick, TileIndex } from '@core/types';
import {
  CARVING_MOMENT_TIMES,
  CARVING_MORE_PER,
  CARVING_NEAR,
  CARVING_SMALL_EVERY,
} from '../constants';

/** The kind of a carving that shows no moment of the hall: mushrooms, beards, tankards. */
export const SMALL_SCENE = 'small';

/** A moment as carved: 24's `HallMoment` by shape, kept whole, so the stone tells it after the journal has let it go. */
export interface Scene {
  readonly k: string;
  readonly t: Tick;
  readonly who?: string;
  readonly n?: number;
  readonly what?: string;
}

export interface Carved {
  readonly tile: TileIndex;
  readonly scene: Scene;
  readonly motif: number;
}

const same = (a: Scene, b: Scene): boolean => a.k === b.k && a.t === b.t && a.who === b.who && a.n === b.n && a.what === b.what;

/** Moments that a hall would sooner carve than another: what it survived and whom it lost. */
const GREAT: ReadonlySet<string> = new Set([
  'raid_shut', 'raid_fled', 'raid_wiped', 'raid_looted', 'siege', 'death', 'death_by', 'cavern', 'feast', 'feast_dry', 'beast', 'beast_slain', 'embers', 'captain', 'pet_stand',
]);

/** A small spread of the like-ranked, the same for the same tile, moment and hall. */
function spread(tile: TileIndex, m: Scene, k: number): number {
  let h = Math.imul(tile + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b) ^ (m.t | 0);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 28;
}

/**
 * The scene for a new engraving on `tile`, and its `motif`: which of its kind's wordings tells it,
 * counted on from the kind's last (the UI wraps it round the wordings it has), so that two carvings
 * of a kind are told in different words; the first of a kind starts anywhere. Every `CARVING_SMALL_EVERY`-th shows a small thing. A moment is carved
 * `CARVING_MOMENT_TIMES` times, once more for every `CARVING_MORE_PER` engravings of the hall, and
 * never twice within `CARVING_NEAR` tiles; of those left the least carved comes first, a kind not seen
 * near and little seen in the hall, then the great ones and the carver's own (`carver`, a name). With none left it is a small thing.
 */
export function chooseScene(tile: TileIndex, tick: Tick, carver: string, moments: readonly Scene[], carved: readonly Carved[],
  distance: (a: TileIndex, b: TileIndex) => number): { scene: Scene; motif: number } {
  const wording = (k: string): number => {
    const last = carved.reduce((n, c) => (c.scene.k === k ? Math.max(n, c.motif) : n), 0);
    return last === 0 ? 1 + (Math.imul(tile + 1, 0x9e3779b1) >>> 25) : last + 1;
  };
  const small = { scene: { k: SMALL_SCENE, t: tick }, motif: wording(SMALL_SCENE) };
  if (moments.length === 0 || carved.length % CARVING_SMALL_EVERY === CARVING_SMALL_EVERY - 1) return small;
  const times = CARVING_MOMENT_TIMES + Math.floor(carved.length / CARVING_MORE_PER);
  const near = carved.filter((c) => distance(c.tile, tile) <= CARVING_NEAR);
  let best: Scene | null = null;
  let bestScore = Infinity;
  moments.forEach((m, k) => {
    const uses = carved.reduce((n, c) => n + (same(c.scene, m) ? 1 : 0), 0);
    if (uses >= times || near.some((c) => same(c.scene, m))) return;
    const alike = near.reduce((n, c) => n + (c.scene.k === m.k ? 1 : 0), 0);
    const kind = carved.reduce((n, c) => n + (c.scene.k === m.k ? 1 : 0), 0);
    const score = uses * 100 + alike * 60 + kind * 10 - (GREAT.has(m.k) ? 20 : 0) - (m.who === carver ? 12 : 0) + spread(tile, m, k);
    if (score < bestScore) { best = m; bestScore = score; }
  });
  return best === null ? small : { scene: best, motif: wording((best as Scene).k) };
}
