/**
 * What the picture of a tale's fight reads: the small map's own readers, laid on the place the fight is shown in
 * (`tale-place.ts`), whose tiles lie {@link LAND} further on. Everything passes through but tiles and places, the map,
 * and the hour's light, which the small map has no weather to tell. Nothing here can reach the fight.
 */

import { C } from '@core/components';
import { CHUNK_SIZE } from '@core/constants';
import type { EntityReader, MapReader, ReaderSet } from '@core/readers';
import { TileFlag } from '@core/map3d';
import type { GameEvent } from '@core/events';
import { POCKET_H, POCKET_W } from '@core/pocket';
import type { TileIndex } from '@core/types';
import { DAYLIGHT_HOURS } from '@systems/weather/constants';
import { DRESS_ID, type DressLight, type DressReader, type DressThing } from '@render/scene/dress';
import { fromPlace, LAND, type TalePlace, toPlace } from './tale-place';

const NOBODY: readonly never[] = [];

export interface TaleLights {
  /** The torches the party has set down so far, how many of the place's. */
  readonly torches: readonly TileIndex[];
  /** Who carries a light, on the small map. */
  readonly bearers: readonly TileIndex[];
}

/** Who carries what, as the small map has it (`pocket.ts`): its bearers have no jobs for the picture to tell it by. */
export interface TaleLoads {
  laden(id: number): number;
  bearerOf(id: number): number;
}

/** A chunk of the small map on one level, in the place's own count. */
function chunkOf(c: number, w: number, h: number): number {
  const cols = POCKET_W / CHUNK_SIZE;
  const perLevel = cols * (POCKET_H / CHUNK_SIZE);
  const z = Math.floor(c / perLevel);
  const at = c % perLevel;
  const wide = Math.ceil(w / CHUNK_SIZE);
  return z * wide * Math.ceil(h / CHUNK_SIZE) + (Math.floor(at / cols) + LAND / CHUNK_SIZE) * wide + (at % cols) + LAND / CHUNK_SIZE;
}

/** The parts of the systems' readers that speak of tiles. */
interface Tiled {
  burningTiles?(): readonly TileIndex[];
  smokyTiles?(): readonly TileIndex[];
  isBurning?(i: TileIndex): boolean;
  isSmoky?(i: TileIndex): boolean;
  renderChangesSince?(generation: number): { readonly generation: number; readonly chunks: readonly number[] };
}

const over = <T extends object>(base: T, own: object): T => Object.create(base, Object.fromEntries(Object.entries(own).map(([k, value]) => [k, { value, enumerable: true }]))) as T;

/**
 * Dusk and dawn take so many hours in a tale. One is over in two seconds of a film, and the ground is darkened piece by
 * piece over some frames: neighbouring pieces stood several shades apart, with a hard edge between them.
 */
const TWILIGHT_HOURS = 3;

export function taleReaders(live: ReaderSet, place: TalePlace, lights: () => TaleLights, loads: TaleLoads): ReaderSet {
  const { map: land } = place;
  const real = live.map;
  /** The small map's tile where something has changed since the fight began, else -1. */
  const changed = (i: TileIndex): TileIndex => {
    const j = fromPlace(i);
    return j >= 0 && real.kindAt(j) !== place.was[j] ? j : -1;
  };
  const map: MapReader = {
    w: land.w, h: land.h, d: land.d,
    kindAt: (i) => { const j = changed(i); return j < 0 ? land.kindAt(i) : real.kindAt(j); },
    materialAt: (i) => { const j = changed(i); return j < 0 ? land.materialAt(i) : real.materialAt(j); },
    flagsAt: (i) => {
      const j = fromPlace(i);
      if (j < 0) return land.flagsAt(i);
      return real.kindAt(j) === place.was[j] ? land.flagsAt(i) | (real.flagsAt(j) & (TileFlag.Burning | TileFlag.Ash)) : real.flagsAt(j) | TileFlag.Discovered;
    },
    designationAt: () => 0,
    designationPriorityAt: () => 0,
    fluidAt: (i) => land.fluid[i] as number,
    fluidLevelAt: (i) => land.fluidLevelAt(i),
    isWalkable: (i, by) => { const j = fromPlace(i); return j >= 0 && real.isWalkable(j, by); },
    isOutdoor: (i) => land.hasFlag(i, TileFlag.Outdoor),
    isGlass: () => false,
    neighbors: (i) => land.neighbors6(i),
    columnSurfaceZ: (x, y) => land.columnSurfaceZ(x, y),
    chunkOf: (i) => land.chunkOf(i),
    index: (x, y, z) => land.index(x, y, z),
    unpack: (i) => land.unpack(i),
    inBounds: (x, y, z) => land.inBounds(x, y, z),
    buildingAt: () => 0,
  };
  const entities: EntityReader = over(live.entities, {
    get: (id: number, component: { readonly name: string }) => {
      const value = live.entities.get(id, component as never) as unknown;
      if (component.name === C.Worker.name) {
        const carrying = live.entities.has(id, C.Creature) ? loads.laden(id) : 0;
        return carrying === 0 ? value : { jobId: 0, phase: 0, toolId: 0, ...(value as object | undefined), carrying };
      }
      if (value === undefined) return undefined;
      if (component.name === C.Position.name) {
        const p = value as { x: number; y: number; z: number };
        return { ...p, x: p.x + LAND, y: p.y + LAND };
      }
      if (component.name === C.Projectile.name) {
        const p = value as { from: TileIndex; to: TileIndex; line: readonly TileIndex[] };
        return { ...p, from: toPlace(p.from), to: toPlace(p.to), line: p.line.map(toPlace) };
      }
      return value;
    },
    at: (i: TileIndex) => { const j = fromPlace(i); return j < 0 ? NOBODY : live.entities.at(j); },
  });
  const calendar = live.calendar;
  // The hours of a mild land: the small map has no weather, and the hall's may be another land's.
  const [rise, set] = DAYLIGHT_HOURS[calendar.season]?.[0] ?? [6, 20];
  const light = over(calendar, {});
  Object.defineProperty(light, 'isDaylight', { get: () => calendar.hour >= rise && calendar.hour < set });

  const own = new Map<string, unknown>([
    ['03', { spec: () => ({ biome: place.biome }), charges: () => NOBODY, designationWork: () => null }],
    ['06', { state: () => 'clear', daylightHours: () => [rise, set], twilightHours: () => TWILIGHT_HOURS }],
    [DRESS_ID, dressReader(place, lights)],
  ]);
  if (live.has('05')) {
    const base = live.of<Tiled>('05');
    own.set('05', over(base, {
      burningTiles: () => (base.burningTiles?.() ?? NOBODY).map(toPlace),
      smokyTiles: () => (base.smokyTiles?.() ?? NOBODY).map(toPlace),
      isBurning: (i: TileIndex) => { const j = fromPlace(i); return j >= 0 && base.isBurning?.(j) === true; },
      isSmoky: (i: TileIndex) => { const j = fromPlace(i); return j >= 0 && base.isSmoky?.(j) === true; },
    }));
  }
  if (live.has('11')) own.set('11', over(live.of<object>('11'), { carrierOf: (id: number) => loads.bearerOf(id) }));
  if (live.has('13')) {
    const base = live.of<Tiled>('13');
    own.set('13', over(base, {
      stockpileAt: () => 0,
      renderChangesSince: (generation: number) => {
        const changes = base.renderChangesSince?.(generation) ?? { generation, chunks: NOBODY };
        return { generation: changes.generation, chunks: changes.chunks.map((c) => chunkOf(c, land.w, land.h)) };
      },
    }));
  }
  if (live.has('14')) own.set('14', over(live.of<object>('14'), { doorAt: () => false, blocksSightAt: () => false }));
  if (live.has('19')) own.set('19', over(live.of<object>('19'), { fireLine: () => NOBODY }));
  return over(live, {
    map, entities, calendar: light,
    has: (id: string) => own.has(id) || live.has(id),
    of: (id: string) => own.get(id) ?? live.of(id),
  });
}

/** What the place is dressed with now: what always lies there, and the lights of it and of the party. */
function dressReader(place: TalePlace, now: () => TaleLights): DressReader {
  const torch: readonly DressThing[] = [{ key: 'place:torch', moves: true, glyph: ['¡', 'ember_orange'] }];
  let known: TaleLights | null = null;
  let lights: readonly DressLight[] = [];
  let moving: ReadonlyMap<TileIndex, readonly DressThing[]> = place.alive;
  const look = (): void => {
    const next = now();
    if (next === known) return;
    known = next;
    moving = new Map([...place.alive, ...next.torches.map((i) => [i, torch] as const)]);
    lights = [
      ...place.fires.map((f) => ({ seeds: [f.tile], strength: f.strength, reach: f.reach })),
      ...next.torches.map((i) => ({ seeds: [i], strength: 0.8, reach: 6 })),
      ...next.bearers.map((i) => ({ seeds: [toPlace(i)], strength: 0.55, reach: 5 })),
    ];
  };
  return {
    at: (i) => place.things.get(i) ?? NOBODY,
    moving: () => { look(); return moving; },
    lights: () => { look(); return lights; },
    hill: (i) => place.hill.has(i),
  };
}

/** An event of the fight with its tiles in the place's count, for the picture of it. */
export function eventsThere(events: readonly GameEvent[]): readonly GameEvent[] {
  return events.map((e) => {
    const out: Record<string, unknown> = { ...e };
    for (const key of ['tile', 'landedOn']) if (typeof out[key] === 'number' && (out[key] as number) >= 0) out[key] = toPlace(out[key] as number);
    if (Array.isArray(out['tiles'])) out['tiles'] = (out['tiles'] as number[]).map(toPlace);
    return out as unknown as GameEvent;
  });
}
