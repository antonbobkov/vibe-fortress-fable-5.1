/**
 * The ambience of `02-systems/26-audio.md` § Ambience: a quiet bed that follows the place the
 * fortress view shows, a presentation listener like the music and the sounds.
 *
 * {@link placeOfView} reads the place from the map, the calendar and the weather, and what is near it
 * that sounds where it is (a fall, a fire, the feast, the lingering dead);
 * {@link ambienceLevels} turns it into a level for each layer; {@link Ambience} brings the loops to
 * those levels (a crossfade) and scatters each layer's cues at random. None of it reads or writes
 * the simulation beyond its readers, and none of it uses the simulation's random streams.
 */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { MAGMA_SEA_TOP_Z, TICKS_PER_HOUR } from '@core/constants';
import type { TileIndex } from '@core/types';
import { cavernAt } from '@systems/terrain/api';
import { FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag } from '@core/map3d';
import { SOUND_TRIGGER, type SoundDef } from '@content/schema';
import type { AmbienceOut } from '@platform/audio';
import { renderLoop, type AmbienceLoop } from '@platform/ambience-synth';
import { renderSound } from '@platform/sound-synth';
import type { TilePoint } from '@render/map-view';
import type { SoundView } from './sounds';
import type { AnimalsReader } from '@systems/animals/reader';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { FluidsReader } from '@systems/fluids/reader';
import type { MaterialsReader } from '@systems/materials/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import type { WeatherReader } from '@systems/weather/reader';
import {
  AMBIENCE_CUE_MIN,
  AMBIENCE_CUE_PAN,
  AMBIENCE_FADE_S,
  AMBIENCE_FEAST_GUESTS,
  AMBIENCE_FEAST_LAST,
  AMBIENCE_FEAST_LAST_HOURS,
  AMBIENCE_FIRE_TILES,
  AMBIENCE_GHOST_SEEN,
  AMBIENCE_HALLS_LEVEL,
  AMBIENCE_LOOP_GAIN,
  AMBIENCE_LOOP_S,
  AMBIENCE_MAGMA_SHARE,
  AMBIENCE_MASTER_GAIN,
  AMBIENCE_MIST_HUSH,
  AMBIENCE_NEAR_LEVEL_GAIN,
  AMBIENCE_NEAR_LEVELS,
  AMBIENCE_NEAR_LOOKS,
  AMBIENCE_NEAR_TILES,
  AMBIENCE_PLACE_S,
  AMBIENCE_ROOST_ASLEEP,
  AMBIENCE_ROOST_BATS,
  AMBIENCE_SAMPLE_TILES,
  AMBIENCE_SEA_LEVEL,
  SOUND_EDGE_TILES,
  SOUND_FALLOFF,
  SOUND_LEVELS,
  SOUND_MAX_S,
  SOUND_PAN,
} from './constants';

/** The layers of the bed (26 § Ambience). */
export type AmbienceLayer = 'wind' | 'rain' | 'birds' | 'night' | 'cave' | 'magma' | 'roost' | NearLayer;

/** The layers of a thing with a place: heard louder as the view comes nearer, and from its side. */
export type NearLayer = 'fall' | 'fire' | 'feast' | 'ghost';

/** How loud such a layer is, 0 to 1, and its place from -1 (left) to 1 (right). */
export interface Near {
  readonly level: number;
  readonly pan: number;
}

export const NEAR_LAYERS: readonly NearLayer[] = ['fall', 'fire', 'feast', 'ghost'];

export const AMBIENCE_LAYERS: readonly AmbienceLayer[] = ['wind', 'rain', 'birds', 'night', 'cave', 'magma', 'roost', ...NEAR_LAYERS];

/** The layers with a loop, and its name. */
const LOOP_OF: Readonly<Partial<Record<AmbienceLayer, AmbienceLoop>>> = { wind: 'wind', rain: 'rain', cave: 'cave', magma: 'magma', fall: 'fall', fire: 'fire', feast: 'feast' };

/** Where the view is, for the bed. */
export interface AmbiencePlace {
  /** The share of the view's level, looked at, that is open to the sky (03 `outdoor`), 0 to 1. */
  readonly outdoors: number;
  /** The view's level lies in a cavern's band. */
  readonly cavern: boolean;
  /** How much magma is in view, 0 to 1. */
  readonly magma: number;
  /** 0 spring, 1 summer, 2 autumn, 3 winter. */
  readonly season: number;
  readonly daylight: boolean;
  /** 06's weather state id. */
  readonly weather: string;
  /** The roost bats in view, awake ones counted whole and sleeping ones by `AMBIENCE_ROOST_ASLEEP`. */
  readonly bats?: number;
  /** 18's mist night is on. */
  readonly mist?: boolean;
  /** What there is near the view of the things with a place. */
  readonly near?: Readonly<Partial<Record<NearLayer, Near>>>;
}

/** Every layer silent. */
export const SILENT: Readonly<Record<AmbienceLayer, number>> = Object.freeze({ wind: 0, rain: 0, birds: 0, night: 0, cave: 0, magma: 0, roost: 0, fall: 0, fire: 0, feast: 0, ghost: 0 });

const WIND_BY_WEATHER: Readonly<Record<string, number>> = { clear: 0.45, overcast: 0.45, heatwave: 0.45, fog: 0.25, rain: 0.6, cold_snap: 0.6, snow: 0.8, storm: 1 };
const RAIN_BY_WEATHER: Readonly<Record<string, number>> = { rain: 0.6, storm: 1 };
const BIRDS_BY_SEASON = [1, 1, 0.5, 0] as const;
const BIRDS_BY_WEATHER: Readonly<Record<string, number>> = { fog: 0.5, cold_snap: 0.3, rain: 0, storm: 0, snow: 0 };
const NIGHT_BY_SEASON = [0.6, 1, 0.3, 0] as const;
const WET = new Set(['rain', 'storm', 'snow']);

/** The level of each layer at a place, 0 to 1 (26 § Ambience, the layer table). */
export function ambienceLevels(place: AmbiencePlace): Record<AmbienceLayer, number> {
  const out = Math.max(0, Math.min(1, place.outdoors));
  const season = Math.max(0, Math.min(3, Math.floor(place.season)));
  const wind = Math.min(1, (WIND_BY_WEATHER[place.weather] ?? 0.45) + (season === 3 ? 0.15 : 0));
  // A mist night: the air stands still, and nothing calls.
  const air = out * (place.mist === true ? AMBIENCE_MIST_HUSH : 1);
  const near = (layer: NearLayer): number => Math.max(0, Math.min(1, place.near?.[layer]?.level ?? 0));
  return {
    wind: air * wind,
    rain: air * (RAIN_BY_WEATHER[place.weather] ?? 0),
    birds: place.daylight ? air * (BIRDS_BY_SEASON[season] ?? 0) * (BIRDS_BY_WEATHER[place.weather] ?? 1) : 0,
    night: place.daylight ? 0 : air * (NIGHT_BY_SEASON[season] ?? 0) * (WET.has(place.weather) ? 0 : 1),
    cave: (1 - out) * (place.cavern ? 1 : AMBIENCE_HALLS_LEVEL),
    magma: Math.max(0, Math.min(1, place.magma)),
    roost: Math.max(0, Math.min(1, (place.bats ?? 0) / AMBIENCE_ROOST_BATS)),
    fall: near('fall'),
    fire: near('fire'),
    feast: near('feast'),
    ghost: near('ghost'),
  };
}

/** Whether level `z` lies in a cavern's band, or is that of its ground, one level under it. */
function inCavern(z: number): boolean {
  return cavernAt(z) !== 0 || cavernAt(z + 1) !== 0;
}

/**
 * The place of a view (26 § Ambience › The place): the share of its level open to the sky and the
 * magma of its level and the one below, looked at every `AMBIENCE_SAMPLE_TILES` tiles across the
 * columns in view; whether the level is a cavern's; the season, daylight and the weather; and what is
 * near it. `across`: as {@link SoundView} has it.
 */
export function placeOfView(readers: ReaderSet, centre: TilePoint, box: SoundView['box'], across?: SoundView['across']): AmbiencePlace {
  const map = readers.map;
  const x0 = Math.max(0, box.x0);
  const y0 = Math.max(0, box.y0);
  const x1 = Math.min(map.w - 1, box.x1);
  const y1 = Math.min(map.h - 1, box.y1);
  let looked = 0;
  let open = 0;
  let magma = 0;
  for (let y = y0; y <= y1; y += AMBIENCE_SAMPLE_TILES) {
    for (let x = x0; x <= x1; x += AMBIENCE_SAMPLE_TILES) {
      looked += 1;
      if (centre.z >= 0 && centre.z < map.d && (map.flagsAt(map.index(x, y, centre.z)) & TileFlag.Outdoor) !== 0) open += 1;
      for (const z of [centre.z, centre.z - 1]) {
        if (z < 0 || z >= map.d) continue;
        const fluid = map.fluidAt(map.index(x, y, z));
        if ((fluid & FLUID_LEVEL_MASK) !== 0 && (fluid & FLUID_TYPE_BIT) !== 0) {
          magma += 1;
          break;
        }
      }
    }
  }
  const share = looked === 0 ? 0 : magma / looked;
  let heat = Math.min(1, share / AMBIENCE_MAGMA_SHARE);
  if (centre.z <= MAGMA_SEA_TOP_Z + 1) heat = Math.max(heat, AMBIENCE_SEA_LEVEL);
  const weather = readers.has('06') ? readers.of<WeatherReader>('06').state() : 'clear';
  const bats = roostBatsInView(readers, centre, { x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1 });
  return {
    outdoors: looked === 0 ? 0 : open / looked,
    cavern: inCavern(centre.z),
    magma: heat,
    season: readers.calendar.season,
    daylight: readers.calendar.isDaylight,
    weather,
    bats,
    mist: readers.has('18') && readers.of<ThreatsReader>('18').mist()?.state === 'night',
    near: nearView(readers, across === undefined ? { centre, box } : { centre, box, across }),
  };
}

/**
 * How a thing with a place is heard (26 § Ambience, *Things with a place*): as a sound in view is, but from
 * farther: it fades over `AMBIENCE_NEAR_TILES` outside the columns in view and is heard `AMBIENCE_NEAR_LEVELS` off.
 */
export function nearOf(p: TilePoint, view: SoundView): Near {
  const { x0, y0, x1, y1 } = view.box;
  const outside = Math.max(0, x0 - p.x, p.x - x1, y0 - p.y, p.y - y1);
  const levels = Math.abs(p.z - view.centre.z);
  if (levels > AMBIENCE_NEAR_LEVELS || outside >= AMBIENCE_NEAR_TILES) return NOWHERE;
  const radius = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / 2);
  const inside = 1 - SOUND_FALLOFF * Math.min(1, Math.hypot(p.x - view.centre.x, p.y - view.centre.y) / radius);
  const side = view.across?.(p) ?? (p.x - view.centre.x) / Math.max(1, (x1 - x0) / 2);
  return { level: inside * (1 - outside / AMBIENCE_NEAR_TILES) * Math.pow(AMBIENCE_NEAR_LEVEL_GAIN, levels), pan: Math.max(-1, Math.min(1, side)) * SOUND_PAN };
}

const NOWHERE: Near = Object.freeze({ level: 0, pan: 0 });

/** The nearer of two: the louder. */
const louder = (a: Near, b: Near): Near => (b.level > a.level ? b : a);

const times = (near: Near, share: number): Near => (near.level <= 0 ? NOWHERE : { level: near.level * Math.max(0, Math.min(1, share)), pan: near.pan });

/** The things with a place that are heard from a view: each kind's loudest. None looks at the creatures of the map but the feast's first guests and the few dead that linger. */
function nearView(readers: ReaderSet, view: SoundView): Partial<Record<NearLayer, Near>> {
  const { map } = readers;
  /** The loudest of some tiles that are known to the hall; of very many, one in so many is looked at. */
  const loudest = (tiles: readonly TileIndex[]): Near => {
    let best = NOWHERE;
    const stride = Math.max(1, Math.ceil(tiles.length / AMBIENCE_NEAR_LOOKS));
    for (let k = 0; k < tiles.length; k += stride) {
      const t = tiles[k] as TileIndex;
      const near = nearOf(map.unpack(t), view);
      if (near.level > best.level && (map.flagsAt(t) & TileFlag.Discovered) !== 0) best = near;
    }
    return best;
  };
  const out: Partial<Record<NearLayer, Near>> = {};
  if (readers.has('04')) out.fall = loudest(readers.of<FluidsReader>('04').mistyTiles());
  let fire = NOWHERE;
  if (readers.has('05')) {
    const burning = readers.of<MaterialsReader>('05').burningTiles();
    if (burning.length > 0) fire = times(loudest(burning), burning.length / AMBIENCE_FIRE_TILES);
  }
  if (readers.has('14')) {
    const buildings = readers.of<BuildingsReader>('14');
    for (const id of [...buildings.pyresBurning(), ...(buildings.byType?.('harvest_fire') ?? [])]) {
      const pyre = readers.entities.get(id, C.Building);
      if (pyre !== undefined) fire = louder(fire, nearOf(map.unpack(pyre.origin), view));
    }
  }
  out.fire = fire;
  if (readers.has('10')) {
    const dwarves = readers.of<DwarvesReader>('10');
    out.feast = feastNear(readers, dwarves, view);
    let ghost = NOWHERE;
    for (const id of dwarves.lingerers()) {
      // It stands somewhere from sunset to sunrise only.
      const p = readers.entities.get(id, C.Position);
      if (p !== undefined) ghost = louder(ghost, times(nearOf(p, view), readers.entities.get(id, C.Lingering)?.seen === true ? AMBIENCE_GHOST_SEEN : 1));
    }
    out.ghost = ghost;
  }
  return out;
}

/** The midwinter feast: heard from where its guests sit, fuller with each who has come, and dying away over the evening's last hours. */
function feastNear(readers: ReaderSet, dwarves: DwarvesReader, view: SoundView): Near {
  const feast = dwarves.feasting();
  if (feast === null) return NOWHERE;
  const left = (feast.until - readers.calendar.tick) / (AMBIENCE_FEAST_LAST_HOURS * TICKS_PER_HOUR);
  const evening = AMBIENCE_FEAST_LAST + (1 - AMBIENCE_FEAST_LAST) * Math.max(0, Math.min(1, left));
  let best = NOWHERE;
  for (const id of feast.guests.slice(0, AMBIENCE_FEAST_GUESTS)) {
    const p = readers.entities.get(id, C.Position);
    if (p !== undefined) best = louder(best, nearOf(p, view));
  }
  return times(best, evening * Math.sqrt(Math.min(1, feast.guests.length / AMBIENCE_FEAST_GUESTS)));
}

/**
 * The bats of a roost's colony (08 § Fliers: a flier with a `roost`) on the view's level or
 * `SOUND_LEVELS` off it, inside the columns in view or `SOUND_EDGE_TILES` beyond, as a sound in view
 * is heard (24 § Sound effects): awake ones whole, sleeping ones by `AMBIENCE_ROOST_ASLEEP`.
 */
function roostBatsInView(readers: ReaderSet, centre: TilePoint, box: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }): number {
  if (!readers.has('08')) return 0;
  let bats = 0;
  for (const id of readers.of<AnimalsReader>('08').wildList()) {
    const wild = readers.entities.get(id, C.Wild);
    if (wild?.roost === undefined) continue;
    const p = readers.entities.get(id, C.Position);
    if (p === undefined || Math.abs(p.z - centre.z) > SOUND_LEVELS) continue;
    if (p.x < box.x0 - SOUND_EDGE_TILES || p.x > box.x1 + SOUND_EDGE_TILES || p.y < box.y0 - SOUND_EDGE_TILES || p.y > box.y1 + SOUND_EDGE_TILES) continue;
    bats += wild.state === 'sleep' ? AMBIENCE_ROOST_ASLEEP : 1;
  }
  return bats;
}

/** The loudness of the ambience at a volume of 0 to 100: a square law, as the music's. */
export function ambienceGain(volume: number): number {
  const share = Math.max(0, Math.min(100, volume)) / 100;
  return AMBIENCE_MASTER_GAIN * share * share;
}

/** The settings the ambience follows. */
export interface AmbienceSettings {
  readonly ambience: boolean;
  readonly ambienceVolume: number;
}

/** A cue row and its layer. */
interface AmbientCue {
  readonly def: SoundDef;
  readonly layer: AmbienceLayer;
}

/**
 * The ambience for the app: each frame it brings the loops to the levels of the place in view and
 * plays the cues that are due. Without an output (headless, the tests, an e2e build, or before the
 * first key press or click) it does nothing.
 */
export class Ambience {
  private readonly cues: AmbientCue[] = [];
  private output: (() => AmbienceOut | null) | null = null;
  private hidden = false;
  /** The layers' levels now. */
  levels: Readonly<Record<AmbienceLayer, number>> = SILENT;
  /** Where the layers of things with a place are heard from, -1 (left) to 1 (right). */
  private near: AmbiencePlace['near'];
  private lastPlace = -Infinity;
  /** When each cue next plays, seconds; none while its layer is silent. */
  private readonly next = new Map<string, number>();

  constructor(registry: Registry, private readonly random: () => number) {
    const table = registry.table<SoundDef>('sounds');
    for (const id of table.ids()) {
      const def = table.byId(id) as SoundDef;
      for (const entry of def.plays) {
        const m = SOUND_TRIGGER.exec(entry);
        if (m?.[9] === 'ambient' && (AMBIENCE_LAYERS as readonly string[]).includes(m[10] ?? '')) this.cues.push({ def, layer: m[10] as AmbienceLayer });
      }
    }
  }

  /** Give the ambience somewhere to play: the audio gate's synthesizer. */
  attach(output: () => AmbienceOut | null): void {
    this.output = output;
  }

  /** The document was hidden or shown: while it is hidden the bed fades out. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.lastPlace = -Infinity;
  }

  /** Where a layer of a thing with a place is heard from; null for the others. */
  private panOf(layer: AmbienceLayer): number | null {
    return (NEAR_LAYERS as readonly string[]).includes(layer) ? this.near?.[layer as NearLayer]?.pan ?? 0 : null;
  }

  /**
   * Once a frame: `place` gives the place of the fortress view, or null when no fortress runs. It is
   * asked every `AMBIENCE_PLACE_S`, and only while the ambience can play.
   */
  update(place: () => AmbiencePlace | null, settings: AmbienceSettings): void {
    const synth = this.output?.() ?? null;
    if (synth === null) return;
    const on = settings.ambience && settings.ambienceVolume > 0;
    synth.setAmbienceAudible(on);
    synth.setAmbienceVolume(on ? ambienceGain(settings.ambienceVolume) : 0);
    const now = synth.now;
    if (!on || this.hidden) {
      this.levels = SILENT;
      this.lastPlace = -Infinity;
    } else if (now - this.lastPlace >= AMBIENCE_PLACE_S) {
      this.lastPlace = now;
      const where = place();
      this.levels = where === null ? SILENT : ambienceLevels(where);
      this.near = where?.near;
    }
    for (const layer of AMBIENCE_LAYERS) {
      const loop = LOOP_OF[layer];
      if (loop === undefined) continue;
      synth.setLoop(loop, (rate) => renderLoop(loop, rate, AMBIENCE_LOOP_S), this.levels[layer] * AMBIENCE_LOOP_GAIN, AMBIENCE_FADE_S, this.panOf(layer) ?? 0);
    }
    for (const { def, layer } of this.cues) {
      const level = this.levels[layer];
      if (level <= 0) {
        this.next.delete(def.id);
        continue;
      }
      const due = this.next.get(def.id);
      if (due !== undefined && now < due) continue;
      if (due !== undefined) {
        const gain = level * (AMBIENCE_CUE_MIN + (1 - AMBIENCE_CUE_MIN) * this.random());
        const pan = this.panOf(layer) ?? (2 * this.random() - 1) * AMBIENCE_CUE_PAN;
        const rate = 1 + (def.varyPercent / 100) * (2 * this.random() - 1);
        synth.playAmbient(def.id, (sampleRate) => renderSound(def, sampleRate, SOUND_MAX_S), gain, pan, rate);
      }
      // The wait: half to one and a half of the cadence, longer as the layer is quieter.
      this.next.set(def.id, now + ((def.cadenceMs / 1000) * (0.5 + this.random())) / level);
    }
  }
}
