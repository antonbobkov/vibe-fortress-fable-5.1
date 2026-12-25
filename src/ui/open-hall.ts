/**
 * 18 § Player-facing behavior, The hall lies open (T-1576): the words for a way in that the Hearth alert's doors
 * leave open, and when the log says them. The answer is 18's (`threats.openHall`, `threats.hallWay`).
 */

import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { OpenHall, ThreatsReader } from '@systems/threats';
import { faceWords } from './raid-lines';
import type { Strings } from './strings';

/** "The hall still lies open at (82,44,z27): a wall or a door there would shut it.", or what else would; `says` begins it otherwise before an alert. */
export function openHallSaid(strings: Strings, registry: Registry, readers: ReaderSet, open: OpenHall, says: HallSays = 'still'): { readonly key: string; readonly text: string } {
  const { x, y, z } = readers.map.unpack(open.tile);
  const kind = readers.map.kindAt(open.tile);
  const door = open.doorId === 0 || !readers.has('14') ? undefined : readers.of<BuildingsReader>('14').get(open.doorId);
  const key = door !== undefined ? (open.held ? 'announce.hall_open.held' : 'announce.hall_open.door')
    : kind === TileKind.Ramp ? 'announce.hall_open.ramp'
      : kind === TileKind.StairsDown || kind === TileKind.StairsUpDown || kind === TileKind.StairsUp ? 'announce.hall_open.stairs' : 'announce.hall_open';
  const face = door === undefined ? '' : faceWords(strings, registry, readers, open.tile, 'door', registry.table<{ id: string }>('materials').byIndex(door.material)?.id ?? '');
  return { key, text: strings.get(key, { x, y, z, face, hall: strings.get(`announce.hall_open.says.${says}`) }) };
}

/** Why the log speaks of an open hall: the alert is up (`still`), its first Lock on alert door was set (`door`), or a dig has opened it (`dug`). */
export type HallSays = 'still' | 'door' | 'dug';

/** `UiState.hallShut`: whether the hall could be shut when it was last looked at, null before the first look. */
interface HallMemory { hallShut: boolean | null }

/** The jobs whose finished tile may open a way (03 § Digging as a job). */
const DIG_JOBS: ReadonlySet<string> = new Set(['dig', 'channel', 'carve_stairs', 'carve_ramp']);

/**
 * The way in to tell of after a batch of events, and why; else null. Under an alert: the Hearth alert was raised in it,
 * or a raid or a siege announced under one. Before that, once a door is set to Lock on alert: as the first is set, and
 * as a dig opens a hall that could be shut. The hall is looked at only then, and once a day while it lies open.
 */
export function openHallNews(events: readonly GameEvent[], readers: ReaderSet, ui: HallMemory): { readonly open: OpenHall; readonly says: HallSays } | null {
  if (!readers.has('18') || !readers.has('14')) return null;
  const threats = readers.of<ThreatsReader>('18');
  let raised = false;
  let doorSet = false;
  let day = false;
  const dug: TileIndex[] = [];
  for (const event of events) {
    const e = event as Readonly<Record<string, unknown>>;
    raised ||= (event.type === 'AlertChanged' && e['to'] === 'hearth') || (event.type === 'ThreatWarning' && (e['kind'] === 'raid' || e['kind'] === 'siege'));
    doorSet ||= event.type === 'BuildingStateChanged' && e['state'] === 'lock_on_alert';
    day ||= event.type === 'DayPassed';
    if (event.type === 'JobCompleted' && DIG_JOBS.has(String(e['jobType'])) && typeof e['target'] === 'number') dug.push(...opened(readers, e['target'], e['jobType'] === 'channel'));
  }
  const alerted = raised ? threats.openHall(true) : null;
  if (alerted !== null) {
    ui.hallShut = false;
    return { open: alerted, says: 'still' };
  }
  const joins = ui.hallShut === true && dug.some((tile) => joinsWays(readers, tile));
  if (!(doorSet || joins || (day && ui.hallShut !== true)) || !hasAlertDoor(readers)) return null;
  const was = ui.hallShut;
  const found = threats.hallWay();
  ui.hallShut = found === null ? null : found === 'shut';
  if (found === null || found === 'shut') return null;
  if (was === null) return { open: found.open, says: doorSet ? 'door' : 'still' };
  return joins && found.way.some((tile) => dug.includes(tile)) ? { open: found.open, says: 'dug' } : null;
}

/** The tiles a finished dig may have made a way of: its own, and the ramp a channel leaves below it. */
function opened(readers: ReaderSet, tile: TileIndex, channel: boolean): TileIndex[] {
  const { x, y, z } = readers.map.unpack(tile);
  return channel && z > 0 ? [tile, readers.map.index(x, y, z - 1)] : [tile];
}

function hasAlertDoor(readers: ReaderSet): boolean {
  const buildings = readers.of<BuildingsReader>('14');
  return buildings.byTag('door').some((id) => { const b = buildings.get(id); return b?.state === 'built' && b.mode === 'lock_on_alert'; });
}

/**
 * Whether a tile just dug may join two places that nothing beside it joined before: only then can it open a hall, and
 * only then is the hall searched. A gallery driven on, a room widened, a face taken back joins nothing.
 */
function joinsWays(readers: ReaderSet, tile: TileIndex): boolean {
  const { map, pathing } = readers;
  const buildings = readers.of<BuildingsReader>('14');
  const near = (t: TileIndex): boolean => {
    const a = map.unpack(tile);
    const b = map.unpack(t);
    return Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.z - b.z) <= 1;
  };
  const steps = (t: TileIndex): TileIndex[] => pathing.edges(t, 'walker').map(([to]) => to).filter((to) => to !== tile && near(to));
  const beside = steps(tile);
  const first = beside[0];
  if (first === undefined) return false;
  const seen = new Set<TileIndex>([first]);
  const queue = [first];
  // A door beside it is no way round: it may be the one that shuts the hall.
  for (let k = 0; k < queue.length; k += 1) {
    if (buildings.doorAt(queue[k] as TileIndex)) continue;
    for (const to of steps(queue[k] as TileIndex)) if (!seen.has(to)) { seen.add(to); queue.push(to); }
  }
  return beside.some((t) => !seen.has(t));
}
