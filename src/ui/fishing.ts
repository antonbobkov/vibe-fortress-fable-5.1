/**
 * 09 § Player-facing behavior: what stops a fishing zone, as its inspector section and its standing
 * alert say it. Presentation only.
 */

import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ForagingReader } from '@systems/foraging';
import type { JobsReader } from '@systems/jobs';

/**
 * Why fishing zone `zoneId` catches nothing, or null: `no_water` when none of its tiles is a bank
 * (09 § Fishing: walkable, beside deep open water), `no_path` while its `fish` job is blocked because
 * no fisher can reach it.
 */
export function fishingTrouble(readers: ReaderSet, zoneId: EntityId): 'no_water' | 'no_path' | null {
  if (!readers.has('14') || !readers.has('09')) return null;
  const zone = readers.of<BuildingsReader>('14').zone(zoneId);
  if (zone === undefined || zone.type !== 'fishing') return null;
  const foraging = readers.of<ForagingReader>('09');
  if (!zone.tiles.some((tile) => foraging.canFishAt(tile))) return 'no_water';
  if (!readers.has('11')) return null;
  const job = readers.of<JobsReader>('11').byKey(`fish:${zoneId}`);
  return job !== undefined && job.state === 'blocked' && job.blockedReason === 'unreachable' ? 'no_path' : null;
}
