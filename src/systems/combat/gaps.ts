/**
 * 16 § Squads, a gap: a tile with nowhere to walk on either side of it, east and west or north and south, as a doorway is, with
 * a door in it or with the door broken. A squad on `hold` lets a foe come through one, and meets him on the near side.
 */
import type { TickContext } from '@core/system';
import type { TileIndex } from '@core/types';

type Ground = Pick<TickContext, 'world' | 'readers'>;

function isGap(ctx: Ground, tile: TileIndex): boolean {
  const { map } = ctx.world;
  const { x, y, z } = map.unpack(tile);
  const shut = (dx: number, dy: number): boolean =>
    !map.inBounds(x + dx, y + dy, z) || !ctx.readers.pathing.passable(map.index(x + dx, y + dy, z), 'walker');
  return (shut(1, 0) && shut(-1, 0)) || (shut(0, 1) && shut(0, -1));
}

/** Whether a step goes from open ground into a gap. Along a passage one tile wide, from gap to gap, none does. */
export function entersGap(ctx: Ground, from: TileIndex, to: TileIndex): boolean {
  return isGap(ctx, to) && !isGap(ctx, from);
}
