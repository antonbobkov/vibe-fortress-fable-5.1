/**
 * 18 § Player-facing behavior, The hall lies open (T-1576): the words for a way in that the Hearth alert's doors
 * leave open, and when the log says them. The answer is 18's (`threats.openHall`).
 */

import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { OpenHall, ThreatsReader } from '@systems/threats';
import { faceWords } from './raid-lines';
import type { Strings } from './strings';

/** "The hall still lies open at (82,44,z27): a wall or a door there would shut it.", or what else would. */
export function openHallSaid(strings: Strings, registry: Registry, readers: ReaderSet, open: OpenHall): { readonly key: string; readonly text: string } {
  const { x, y, z } = readers.map.unpack(open.tile);
  const kind = readers.map.kindAt(open.tile);
  const door = open.doorId === 0 || !readers.has('14') ? undefined : readers.of<BuildingsReader>('14').get(open.doorId);
  const key = door !== undefined ? (open.held ? 'announce.hall_open.held' : 'announce.hall_open.door')
    : kind === TileKind.Ramp ? 'announce.hall_open.ramp'
      : kind === TileKind.StairsDown || kind === TileKind.StairsUpDown || kind === TileKind.StairsUp ? 'announce.hall_open.stairs' : 'announce.hall_open';
  const face = door === undefined ? '' : faceWords(strings, registry, readers, open.tile, 'door', registry.table<{ id: string }>('materials').byIndex(door.material)?.id ?? '');
  return { key, text: strings.get(key, { x, y, z, face }) };
}

/** The way in to tell of after a batch of events: the Hearth alert was raised in it, or a raid or a siege announced under one; else null. */
export function openHallNews(events: readonly GameEvent[], readers: ReaderSet): OpenHall | null {
  if (!readers.has('18')) return null;
  const asked = events.some((event) => {
    const e = event as Readonly<Record<string, unknown>>;
    return (event.type === 'AlertChanged' && e['to'] === 'hearth') || (event.type === 'ThreatWarning' && (e['kind'] === 'raid' || e['kind'] === 'siege'));
  });
  return asked ? readers.of<ThreatsReader>('18').openHall(true) : null;
}
