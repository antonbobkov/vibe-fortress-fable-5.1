/** 18 § The Deep, Behind a shut door: where the Hollow-born stand that no way lets in, and how long the door holds, in the log's words and the panel's. */
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { faceWords } from './raid-lines';
import type { ThreatsReader } from '@systems/threats';
import { HOLLOW_AT_VEIN_RADIUS } from './constants';
import type { Strings } from './strings';

/** The hours up to which a time is said in hours, a day and a half. */
const SAID_IN_HOURS = 36;

/** "9 hours", "2 days": a time as somebody would guess it. */
export function aboutTime(strings: Strings, ticks: number): string {
  const hours = Math.max(1, Math.round(ticks / TICKS_PER_HOUR));
  return hours <= SAID_IN_HOURS ? strings.get('ui.threats.hollow_hours', { hours }) : strings.get('ui.sorties.days', { days: Math.round(ticks / TICKS_PER_DAY) });
}

/** Whether a tile lies at the vein the Hollow-born come from: within `HOLLOW_AT_VEIN_RADIUS` of the emergence base, on its level or two above or below. */
export function atVein(readers: ReaderSet, tile: TileIndex): boolean {
  const base = readers.has('18') ? readers.of<ThreatsReader>('18').emergenceBase?.() ?? -1 : -1;
  if (base < 0) return false;
  const [p, at] = [readers.map.unpack(tile), readers.map.unpack(base)];
  return Math.abs(p.z - at.z) <= 2 && Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) <= HOLLOW_AT_VEIN_RADIUS;
}

/** The Threats panel's lines under the Hollow-born in view: each door they stand at or go to, by its side and its material; or that they find no way. */
export function hollowDoorLines(strings: Strings, registry: Registry, readers: ReaderSet, ids: readonly EntityId[]): string[] {
  const ways = ids.flatMap((id) => { const h = readers.entities.get(id, C.Hostile); return h?.way === undefined ? [] : [{ id, h, way: h.way }]; });
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const out: string[] = [];
  for (const door of [...new Set(ways.map((w) => w.way.door))].sort((a, b) => a - b)) {
    if (door === 0) {
      out.push(strings.get('ui.threats.hollow_no_way'));
      continue;
    }
    const built = buildings?.get(door);
    const tile = built?.footprint[0];
    if (built === undefined || tile === undefined) continue;
    const face = faceWords(strings, registry, readers, tile, 'door', registry.table<{ id: string }>('materials').byIndex(built.material)?.id ?? '');
    const here = ways.filter((w) => w.way.door === door);
    const strikers = here.filter((w) => w.h.breakingDoorId === door).length;
    const work = buildings?.breakProgress(door) ?? null;
    if (strikers > 0 && work !== null) {
      out.push(strings.get('ui.threats.hollow_breaking', { face, percent: Math.min(99, Math.floor((work.done * 100) / work.need)), time: aboutTime(strings, (work.need - work.done) / strikers) }));
    } else {
      const species = registry.table<{ id: string; flags?: { breaksDoors?: boolean } }>('creatures');
      const breaks = here.some((w) => species.byIndex(readers.entities.get(w.id, C.Creature)?.species ?? -1)?.flags?.breaksDoors === true);
      out.push(strings.get(breaks || here.every((w) => w.h.behaviorState !== 'loiter') ? 'ui.threats.hollow_to_door' : 'ui.threats.hollow_held', { face }));
    }
  }
  return out;
}
