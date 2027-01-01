/**
 * The rooms of the hall that lie in soil, where a peril brings sappers (18 § Siege breakers, A hall in soil): the line a
 * season before the first of them may come (`hint_soil`), the one under the Threats panel's Breakers, and a room's own.
 * Presentation only.
 */

import { SEASON_NAMES } from '@core/calendar';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { BreakerPreview, ThreatsReader } from '@systems/threats';
import { tilesInSoil } from '@systems/threats/soil';
import { SOIL_ROOMS_NAMED } from './constants';
import { listText, zoneName, type MessageEnv } from './messages';
import { seasonName } from './panels/calendar';

interface Row { readonly id: string }

/** When sappers can first come at the schedule peril, or null where none ever does. */
export function sappersFrom(readers: ReaderSet): BreakerPreview | null {
  return (readers.has('18') ? readers.of<ThreatsReader>('18').breakerPreview() : []).find((b) => b.role === 'sapper') ?? null;
}

/** How many seasons until `from` begins: 0 or less once it has. */
export function seasonsUntil(readers: ReaderSet, from: BreakerPreview): number {
  return (from.year - readers.calendar.year) * SEASON_NAMES.length + SEASON_NAMES.findIndex((name) => name === from.season) - readers.calendar.season;
}

/** Whether a zone lies in soil. */
export function zoneInSoil(readers: ReaderSet, registry: Registry, tiles: readonly TileIndex[]): boolean {
  return tilesInSoil(readers.map, registry, tiles) > 0;
}

/** The zones that lie in soil, the one with most tiles at it first. */
export function roomsInSoil(readers: ReaderSet, registry: Registry): EntityId[] {
  if (!readers.has('14')) return [];
  const buildings = readers.of<BuildingsReader>('14');
  return registry.table<Row>('zoneTypes').ids().flatMap((type) => buildings.zonesOfType(type))
    .map((id): [EntityId, number] => [id, tilesInSoil(readers.map, registry, buildings.zone(id)?.tiles ?? [])])
    .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
}

/** "Farm plot #1, Stockpile #1 and Barracks #1", with "and n more" after the first `SOIL_ROOMS_NAMED`. */
export function soilRoomsText(env: Omit<MessageEnv, 'registry'>, rooms: readonly EntityId[]): string {
  const names = rooms.slice(0, SOIL_ROOMS_NAMED).map((id) => zoneName(env, id));
  const more = rooms.length - names.length;
  return listText(env.strings, more > 0 ? [...names, env.strings.get('announce.theft.more', { n: more })] : names, 'and');
}

/** `hint_soil`'s words from the season before sappers may first come, while a room lies in soil; '' before, without one, or at a peril that brings none. */
export function soilHintText(env: MessageEnv): string {
  const { readers, strings } = env;
  const from = sappersFrom(readers);
  if (from === null || seasonsUntil(readers, from) > 1) return '';
  const rooms = roomsInSoil(readers, env.registry);
  if (rooms.length === 0) return '';
  const when = seasonsUntil(readers, from) > 0 ? strings.get('ui.soil.from_season', { season: seasonName(strings, from.season).toLowerCase() }) : strings.get('ui.soil.from_now');
  const renown = Math.round(readers.of<ThreatsReader>('18').renown()) < from.renown ? strings.get('ui.soil.renown', { renown: from.renown }) : '';
  return strings.get(rooms.length === 1 ? 'ui.soil.hint_one' : 'hint.hint_soil', { when: `${when}${renown}`, rooms: soilRoomsText(env, rooms) });
}
