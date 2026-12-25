/**
 * 16 § Squads, a breach: the tile of a door that was broken in. To a squad on `hold` it stays a doorway, as if the door still
 * hung there: none of its posts moves into it, and nobody closes up through it, until a new door is hung.
 */
import type { TickContext } from '@core/system';
import type { TileIndex } from '@core/types';
import type { CombatReader } from './reader';

export function breachAt(ctx: Pick<TickContext, 'readers'>, tile: TileIndex): boolean {
  return ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').brokenDoorAt(tile);
}
