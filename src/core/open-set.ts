/** The open set of a search (22 § A*). */

import type { TileIndex } from './types';

/**
 * A binary min-heap keyed by `f`, ties broken by the lower tile index. Kept in typed arrays that grow by doubling, and
 * sifted with a hole rather than by swaps: the same comparisons put every entry where the swaps would.
 */
export class OpenSet {
  private tiles = new Int32Array(256);
  private keys = new Float64Array(256);
  private n = 0;

  get size(): number {
    return this.n;
  }

  push(tile: TileIndex, key: number): void {
    if (this.n === this.tiles.length) this.grow();
    const tiles = this.tiles;
    const keys = this.keys;
    let i = this.n;
    this.n += 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const pk = keys[parent] as number;
      if (key < pk || (key === pk && tile < (tiles[parent] as number))) {
        tiles[i] = tiles[parent] as number;
        keys[i] = pk;
        i = parent;
      } else break;
    }
    tiles[i] = tile;
    keys[i] = key;
  }

  pop(): TileIndex {
    const tiles = this.tiles;
    const keys = this.keys;
    const top = tiles[0] as number;
    this.n -= 1;
    const n = this.n;
    if (n > 0) {
      const tile = tiles[n] as number;
      const key = keys[n] as number;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        // The lesser child, the left one on a tie (as the swaps compared them).
        let c = l;
        let ck = keys[l] as number;
        let ct = tiles[l] as number;
        if (r < n) {
          const rk = keys[r] as number;
          const rt = tiles[r] as number;
          if (rk < ck || (rk === ck && rt < ct)) {
            c = r;
            ck = rk;
            ct = rt;
          }
        }
        if (ck < key || (ck === key && ct < tile)) {
          tiles[i] = ct;
          keys[i] = ck;
          i = c;
        } else break;
      }
      tiles[i] = tile;
      keys[i] = key;
    }
    return top;
  }

  private grow(): void {
    const tiles = new Int32Array(this.tiles.length * 2);
    tiles.set(this.tiles);
    this.tiles = tiles;
    const keys = new Float64Array(this.keys.length * 2);
    keys.set(this.keys);
    this.keys = keys;
  }

  /** The heap's arrays, in heap order, for a save (D-081). */
  entries(): { tiles: number[]; keys: number[] } {
    return { tiles: Array.from(this.tiles.subarray(0, this.n)), keys: Array.from(this.keys.subarray(0, this.n)) };
  }

  /** A heap restored from {@link entries}. */
  static from(tiles: readonly number[], keys: readonly number[]): OpenSet {
    const set = new OpenSet();
    while (set.tiles.length < tiles.length) set.grow();
    for (let k = 0; k < tiles.length; k += 1) {
      set.tiles[k] = tiles[k] as number;
      set.keys[k] = keys[k] as number;
    }
    set.n = tiles.length;
    return set;
  }
}
