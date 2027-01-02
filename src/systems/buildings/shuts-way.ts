/** Whether what grows or freezes by itself would shut a way (07 § Trees, 04 § Freezing and thawing). */
import type { ReaderSetLike } from '@core/system';
import type { TileIndex } from '@core/types';
import { wayRound } from '@core/way-round';
import type { BuildingsReader } from './reader';

/** The states of a door, a hatch, a bridge and a floodgate that stand shut and will open again. */
const SHUT_STATES: ReadonlySet<string> = new Set(['locked', 'raised', 'closed']);

/** With `tiles` shut, the steps round them no longer join (22 § Connectivity labels, *A way round*); what stands shut and opens again counts as open. */
export function shutsWay(readers: ReaderSetLike, tiles: readonly TileIndex[]): boolean {
  if (!readers.has('pathing')) return false;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const opens = (i: TileIndex): boolean => {
    const id = buildings?.at(i) ?? 0;
    return id !== 0 && SHUT_STATES.has(buildings?.mechanismState(id) ?? '');
  };
  return !wayRound(readers.map, readers.pathing, tiles, new Set(tiles), opens);
}
