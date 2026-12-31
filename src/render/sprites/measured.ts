/**
 * The frame sizes of the figures that are cut to fit (`01-architecture/graphical-mode.md` § The sprite atlas).
 *
 * A humanoid, a dwarf's layers, their gear and the odder beasts have no size of their own: it is the least that holds
 * every frame, and finding it means drawing them all, which took nearly a second as the art was read in. It never
 * changes unless the drawing does, so it is kept in `measured.json`, and a unit test measures every one again and
 * writes the table when it is asked to. A figure the table does not know is measured as it is read in.
 */

import table from './measured.json' with { type: 'json' };

/** A frame's size and the tile's top centre in it. */
export interface Measured {
  readonly size: { readonly w: number; readonly h: number };
  readonly anchor: { readonly x: number; readonly y: number };
}

/** Each measured figure's key and its own measuring, for the test that holds the table to them. */
export const MEASURES: { readonly key: string; readonly measure: () => Measured }[] = [];

/** The size of the figure `key`: as the table has it, or by `measure`. */
export function measured(key: string, measure: () => Measured): Measured {
  MEASURES.push({ key, measure });
  const row = (table as Readonly<Record<string, readonly number[]>>)[key];
  if (row === undefined) return measure();
  const [w, h, x, y] = row as readonly [number, number, number, number];
  return { size: { w, h }, anchor: { x, y } };
}
