/** T-1395: 10's searches' scratch sets of tiles. */
import type { TileIndex } from '@core/types';

/**
 * A set of tiles for one search at a time, emptied at once by a new generation instead of by writing every tile:
 * a search over thousands of tiles neither builds a `Set` nor clears one. Derived scratch, never saved.
 */
export class TileMarks {
  private stamp = new Int32Array(0);
  private gen = 0;
  /** The tiles marked since {@link clear}. */
  size = 0;

  /** Empties the set, for a map of `tiles` tiles. */
  clear(tiles: number): void {
    if (this.stamp.length !== tiles || this.gen === 0x7fffffff) {
      this.stamp = new Int32Array(tiles);
      this.gen = 0;
    }
    this.gen += 1;
    this.size = 0;
  }

  has(tile: TileIndex): boolean {
    return this.stamp[tile] === this.gen;
  }

  /** Marks the tile; false when it was marked already. */
  add(tile: TileIndex): boolean {
    if (this.stamp[tile] === this.gen) return false;
    this.stamp[tile] = this.gen;
    this.size += 1;
    return true;
  }
}
