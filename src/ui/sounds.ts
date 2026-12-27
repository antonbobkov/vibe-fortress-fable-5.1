/**
 * The sound effects of `02-systems/24-ui-and-input.md` § Sound effects: a presentation listener on
 * the event bus, like the music.
 *
 * {@link SoundBoard} turns what the world does into sounds to play: the events of
 * `03-content/sounds.md` (a tree felled, a blow, a meal, a hauled load set down, a door, moving
 * water) and the dwarves working in view (a pick, an axe, a hammer, a workshop's tools), each placed
 * by where it happens against the view, and kept to a rate a busy fortress cannot drown; the
 * moments heard anywhere, the workshops' own sounds and the interface's (`26-audio.md`).
 * {@link Sounds} puts it together with the synthesizer for the app. None of it reads or writes the
 * simulation beyond its events and readers, and none of it uses the simulation's random streams.
 */

import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import { C } from '@core/components';
import { CHUNK_SIZE } from '@core/constants';
import { FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, FLUID_SETTLED_BIT, FLUID_TYPE_BIT } from '@core/map3d';
import { SOUND_TRIGGER, soundConditions, type SoundDef } from '@content/schema';
import type { CueOut, MixOut, SoundOut } from '@platform/audio';
import { renderSound } from '@platform/sound-synth';
import type { TilePoint } from '@render/map-view';
import type { BuildingsReader } from '@systems/buildings/reader';
import { INSPIRED_JOB } from '@systems/dwarves';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { FluidsReader } from '@systems/fluids/reader';
import type { JobsReader } from '@systems/jobs/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import {
  AUDIO_DUCK_GAIN,
  AUDIO_DUCK_HOLD_S,
  AUDIO_DUCK_RELEASE_S,
  AUDIO_DUCK_SOUNDS,
  SOUND_BURST,
  SOUND_EDGE_TILES,
  SOUND_FALLOFF,
  SOUND_GAME_GAPS,
  SOUND_LEVEL_GAIN,
  SOUND_LEVELS,
  SOUND_MASTER_GAIN,
  SOUND_MAX_PER_S,
  SOUND_MAX_S,
  SOUND_OPEN_LEVELS,
  SOUND_PAN,
  SOUND_QUEUE_MAX,
  SOUND_SCAN_S,
} from './constants';

/** What the sounds hear the world from: the view's centre on its level, and the columns in view. */
export interface SoundView {
  readonly centre: TilePoint;
  readonly box: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  /**
   * How far to the side a tile is drawn, from -1 (the view's left edge) to 1 (its right edge), or
   * null when it cannot say; without it, the tile's x against the box's.
   */
  readonly across?: (p: TilePoint) => number | null;
}

/** The loudness of the sound effects at a volume of 0 to 100: a square law, as the music's. */
export function soundGain(volume: number): number {
  const share = Math.max(0, Math.min(100, volume)) / 100;
  return SOUND_MASTER_GAIN * share * share;
}

/**
 * How a sound at `p` is heard from `view`: its loudness, a share of one, and its place from -1
 * (left) to 1 (right); null when it is not heard (too many levels off the view's, or outside the
 * columns in view by more than {@link SOUND_EDGE_TILES}). `open`: the tile is under the open sky,
 * so below the view's level the view looks down on it, and it is heard down to
 * {@link SOUND_OPEN_LEVELS}, as one {@link SOUND_LEVELS} off (T-1474).
 */
export function placeOf(p: TilePoint, view: SoundView, open = false): { readonly gain: number; readonly pan: number } | null {
  const dz = Math.abs(p.z - view.centre.z);
  const seen = open && p.z < view.centre.z && dz <= SOUND_OPEN_LEVELS;
  if (dz > SOUND_LEVELS && !seen) return null;
  const { x0, y0, x1, y1 } = view.box;
  if (p.x < x0 - SOUND_EDGE_TILES || p.x > x1 + SOUND_EDGE_TILES || p.y < y0 - SOUND_EDGE_TILES || p.y > y1 + SOUND_EDGE_TILES) return null;
  const radius = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / 2);
  const distance = Math.hypot(p.x - view.centre.x, p.y - view.centre.y);
  const levels = seen ? Math.min(dz, SOUND_LEVELS) : dz;
  const gain = (1 - SOUND_FALLOFF * Math.min(1, distance / radius)) * Math.pow(SOUND_LEVEL_GAIN, levels);
  const across = view.across?.(p) ?? (p.x - view.centre.x) / Math.max(1, (x1 - x0) / 2);
  return { gain, pan: Math.max(-1, Math.min(1, across)) * SOUND_PAN };
}

/**
 * Whether a sound at `p` is under the open sky more than {@link SOUND_LEVELS} below the view's level
 * and within {@link SOUND_OPEN_LEVELS} of it: the only tiles {@link placeOf}'s `open` changes, so the
 * map is read for those alone.
 */
function openBelow(readers: ReaderSet, view: SoundView, p: TilePoint): boolean {
  const below = view.centre.z - p.z;
  return below > SOUND_LEVELS && below <= SOUND_OPEN_LEVELS && readers.map.isOutdoor(readers.map.index(p.x, p.y, p.z));
}

/** {@link placeOf} with the open sky read from the map. */
function placeIn(readers: ReaderSet, view: SoundView, p: TilePoint): { readonly gain: number; readonly pan: number } | null {
  return placeOf(p, view, openBelow(readers, view, p));
}

/**
 * A sound to play: its row, its loudness against the view (before the volume) and its place; a
 * moment (26 § Moments) plays on the cue bus, and one of `AUDIO_DUCK_SOUNDS` ducks the rest.
 */
export interface SoundCue {
  readonly id: string;
  readonly gain: number;
  readonly pan: number;
  readonly moment?: true;
  readonly duck?: true;
}

/**
 * What an event must have for a trigger, or must not (`not`): the field and its value (`value` as the
 * event carries it, `raw` as the row writes it, and `species` the creature row it names, or -1).
 */
interface Condition {
  readonly field: string;
  readonly not: boolean;
  readonly value: string;
  readonly raw: string;
  readonly species: number;
}

/** An event trigger of a row: the row, its conditions, and the field whose tile it is heard at, if any (sounds.md § Recipes). */
interface EventTrigger {
  readonly def: SoundDef;
  readonly conditions: readonly Condition[];
  readonly at: string | null;
}

/** A field of an event that names a creature (`attackerId`), matched by its species in a trigger. */
const CREATURE_FIELD = /[a-z]Id$/;

/** The event fields that name where an event's creature stands, in the order they are read. */
const WHO_FIELDS = ['defenderId', 'crafterId', 'workerId', 'id'] as const;

/**
 * The sounds' decisions: which sounds what happened makes, where they are heard, and which of them
 * play. It holds the events of the frames since the last {@link frame} and the working dwarves'
 * strike clocks; {@link frame} returns the cues to play now.
 */
export class SoundBoard {
  private readonly work = new Map<string, SoundDef>();
  private readonly done = new Map<string, SoundDef>();
  private readonly events = new Map<string, EventTrigger[]>();
  /** The `moment:` triggers by event type (26 § Moments). */
  private readonly moments = new Map<string, EventTrigger[]>();
  /** The `work:craft@<building type>` rows by building type (26 § Workshop sounds). */
  private readonly craftAt = new Map<string, SoundDef>();
  /** The `ui:` rows by name (26 § Interface sounds). */
  private readonly ui = new Map<string, SoundDef>();
  /** A crafting job's workshop type, kept while the job is worked. */
  private readonly workshopOf = new Map<number, string>();
  private readonly fluids: { water: SoundDef | null; magma: SoundDef | null } = { water: null, magma: null };
  private door: SoundDef | null = null;
  private readonly pending: GameEvent[] = [];
  /** When each sound last played, seconds. */
  private readonly lastPlayed = new Map<string, number>();
  /** The next strike of each working dwarf, seconds. */
  private readonly strikes = new Map<EntityId, number>();
  /** The rate's allowance: sounds that may start now. */
  private allowance = SOUND_BURST;
  private lastFrame: number | null = null;
  private lastScan = -Infinity;
  private lastTick = -1;
  /** The game's speed in this frame: the gaps of {@link SOUND_GAME_GAPS} are this many times as long. */
  private speed = 1;

  /**
   * `speciesIndex` gives a creature row's number for a `species=<id>` trigger (26 § Moments); without
   * it such a trigger matches nothing.
   */
  constructor(readonly defs: readonly SoundDef[], private readonly random: () => number, private readonly speciesIndex: (id: string) => number = () => -1) {
    for (const def of defs) {
      for (const entry of def.plays) {
        const m = SOUND_TRIGGER.exec(entry);
        if (m === null) continue;
        if (m[1] === 'work' && m[2] !== undefined && m[3] !== undefined) this.craftAt.set(m[3], def);
        else if (m[1] === 'work' && m[2] !== undefined) this.work.set(m[2], def);
        else if (m[1] === 'done' && m[2] !== undefined) this.done.set(m[2], def);
        else if (m[4] !== undefined && m[5] !== undefined) {
          const into = m[4] === 'moment' ? this.moments : this.events;
          const conditions = soundConditions(entry).map(({ field, not, value: raw }): Condition => {
            // A species is named by its row's id, and an event carries the row's number (or its id); a
            // creature's field (`attackerId`) names the species the creature must be.
            const species = field === 'species' || CREATURE_FIELD.test(field) ? this.speciesOf(raw) : -1;
            return { field, not, raw, species, value: field === 'species' && species >= 0 ? String(species) : raw };
          });
          const list = into.get(m[5]) ?? [];
          list.push({ def, conditions, at: m[8] ?? null });
          into.set(m[5], list);
        } else if (m[9] === 'ui' && m[10] !== undefined) this.ui.set(m[10], def);
        else if (entry === 'door') this.door = def;
        else if (entry === 'water') this.fluids.water = def;
        else if (entry === 'magma') this.fluids.magma = def;
      }
    }
  }

  /** A creature row's number, or -1 when `id` names none. */
  private speciesOf(id: string): number {
    try {
      return this.speciesIndex(id);
    } catch {
      return -1;
    }
  }

  /** Whether an event of this type can make a sound. */
  private heard(type: string): boolean {
    if (this.events.has(type) || this.moments.has(type)) return true;
    if (type === 'JobCompleted') return this.done.size > 0;
    if (type === 'EntitiesMoved') return this.door !== null;
    if (type === 'FluidsChanged') return this.fluids.water !== null || this.fluids.magma !== null;
    return false;
  }

  /** Keep the events that can make a sound for the next frame (at most {@link SOUND_QUEUE_MAX}). */
  onEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (this.pending.length >= SOUND_QUEUE_MAX) return;
      if (this.heard(event.type)) this.pending.push(event);
    }
  }

  /** Forget the events waiting and the dwarves' strikes (sound off, a hidden tab, a new fortress). */
  clear(): void {
    this.pending.length = 0;
    this.strikes.clear();
    this.workshopOf.clear();
    this.lastTick = -1;
  }

  /**
   * A sound's gap at the frame's speed, seconds: a routine sound's ({@link SOUND_GAME_GAPS}) is
   * counted in game time, so it is the speed's times as long on the clock; the others' are
   * wall-clock time.
   */
  gapOf(def: SoundDef): number {
    return (def.gapMs / 1000) * (SOUND_GAME_GAPS.includes(def.id) ? this.speed : 1);
  }

  /** Whether `id`'s gap since it last played has passed at `now`. */
  private ready(def: SoundDef, now: number): boolean {
    const last = this.lastPlayed.get(def.id);
    return last === undefined || now - last >= this.gapOf(def);
  }

  /**
   * The interface sound `name` (`click`, `toggle`, `quill`) at `now`, if its gap has passed: its row's id,
   * or null (26 § Interface sounds).
   */
  uiSound(name: string, now: number): string | null {
    const def = this.ui.get(name);
    if (def === undefined || !this.ready(def, now)) return null;
    this.lastPlayed.set(def.id, now);
    return def.id;
  }

  /**
   * The sounds to play at `now` seconds: the moments since the last frame first (26 § Moments), then
   * those of the events and of the dwarves working, placed against `view` (none when a screen
   * covers the map), loudest first, each no sooner than its gap after its last play, and no more
   * than the rate allows. `speed` is the game's (1, 2 or 4; paused counts as 1).
   */
  frame(now: number, readers: ReaderSet, view: SoundView | null, speed = 1): SoundCue[] {
    this.speed = Math.max(1, speed);
    const elapsed = this.lastFrame === null ? 0 : Math.max(0, now - this.lastFrame);
    this.lastFrame = now;
    this.allowance = Math.min(SOUND_BURST, this.allowance + elapsed * SOUND_MAX_PER_S);
    const heard: { def: SoundDef; gain: number; pan: number }[] = [];
    const moments: SoundDef[] = [];
    const hear = (def: SoundDef, p: TilePoint | null): void => {
      if (p === null || view === null) return;
      const place = placeIn(readers, view, p);
      if (place !== null && place.gain > 0) heard.push({ def, gain: place.gain, pan: place.pan });
    };
    const events = this.pending.splice(0, this.pending.length);
    for (const event of events) {
      for (const trigger of this.moments.get(event.type) ?? []) {
        if (!matches(trigger, event, readers)) continue;
        moments.push(trigger.def);
      }
      if (view !== null) this.ofEvent(event, readers, view, now, hear);
    }
    if (view !== null && now - this.lastScan >= SOUND_SCAN_S) {
      this.lastScan = now;
      this.scanWork(now, readers, view, hear);
    }
    heard.sort((a, b) => b.gain - a.gain);
    const cues: SoundCue[] = [];
    // The moments first, in the middle and at their level, so the rate never lets one go for a pick.
    for (const def of moments) {
      if (this.allowance < 1) break;
      if (!this.ready(def, now)) continue;
      this.allowance -= 1;
      this.lastPlayed.set(def.id, now);
      cues.push(AUDIO_DUCK_SOUNDS.includes(def.id) ? { id: def.id, gain: 1, pan: 0, moment: true, duck: true } : { id: def.id, gain: 1, pan: 0, moment: true });
    }
    for (const { def, gain, pan } of heard) {
      if (this.allowance < 1) break;
      if (!this.ready(def, now)) continue;
      this.allowance -= 1;
      this.lastPlayed.set(def.id, now);
      cues.push({ id: def.id, gain, pan });
    }
    return cues;
  }

  /** The sounds one event makes, where they happen. */
  private ofEvent(event: GameEvent, readers: ReaderSet, view: SoundView, now: number, hear: (def: SoundDef, p: TilePoint | null) => void): void {
    if (event.type === 'JobCompleted') {
      const def = this.done.get(String(event['jobType']));
      if (def !== undefined) hear(def, standing(readers, Number(event['workerId'])));
    } else if (event.type === 'EntitiesMoved') {
      this.ofMoves(event, readers, view, now, hear);
    } else if (event.type === 'FluidsChanged') {
      this.ofFluids(event, readers, view, now, hear);
    }
    for (const trigger of this.events.get(event.type) ?? []) {
      if (!matches(trigger, event, readers) || unseen(event, readers)) continue;
      hear(trigger.def, whereOf(event, readers, trigger.at));
    }
  }

  /** A creature stepping into a doorway in view. */
  private ofMoves(event: GameEvent, readers: ReaderSet, view: SoundView, now: number, hear: (def: SoundDef, p: TilePoint | null) => void): void {
    const def = this.door;
    if (def === null || !this.ready(def, now) || !readers.has('14')) return;
    const buildings = readers.of<BuildingsReader>('14');
    for (const move of (event['moves'] ?? []) as readonly (readonly [EntityId, TileIndex, TileIndex])[]) {
      const [id, , to] = move;
      if (to < 0) continue;
      const p = readers.map.unpack(to);
      if (placeIn(readers, view, p) === null || !buildings.doorAt(to) || readers.entities.kind(id) !== 'creature') continue;
      hear(def, p);
      return;
    }
  }

  /** Water or magma moving on a tile of a changed chunk in view. */
  private ofFluids(event: GameEvent, readers: ReaderSet, view: SoundView, now: number, hear: (def: SoundDef, p: TilePoint | null) => void): void {
    const want = {
      water: this.fluids.water !== null && this.ready(this.fluids.water, now),
      magma: this.fluids.magma !== null && this.ready(this.fluids.magma, now),
    };
    if (!want.water && !want.magma) return;
    const map = readers.map;
    const falls = readers.has('04') ? readers.of<FluidsReader>('04') : null;
    const cols = Math.ceil(map.w / CHUNK_SIZE);
    const rows = Math.ceil(map.h / CHUNK_SIZE);
    const { x0, y0, x1, y1 } = view.box;
    for (const chunk of (event['chunks'] ?? []) as readonly number[]) {
      const z = Math.floor(chunk / (cols * rows));
      // A level farther down than SOUND_LEVELS is heard on its tiles under the open sky only (T-1474).
      const deep = view.centre.z - z > SOUND_LEVELS;
      if (z - view.centre.z > SOUND_LEVELS || view.centre.z - z > SOUND_OPEN_LEVELS) continue;
      const column = chunk % (cols * rows);
      const cx = (column % cols) * CHUNK_SIZE;
      const cy = Math.floor(column / cols) * CHUNK_SIZE;
      const fromX = Math.max(cx, x0 - SOUND_EDGE_TILES, 0);
      const toX = Math.min(cx + CHUNK_SIZE - 1, x1 + SOUND_EDGE_TILES, map.w - 1);
      const fromY = Math.max(cy, y0 - SOUND_EDGE_TILES, 0);
      const toY = Math.min(cy + CHUNK_SIZE - 1, y1 + SOUND_EDGE_TILES, map.h - 1);
      for (let y = fromY; y <= toY && (want.water || want.magma); y += 1) {
        for (let x = fromX; x <= toX; x += 1) {
          const i = map.index(x, y, z);
          const fluid = map.fluidAt(i);
          if ((fluid & FLUID_LEVEL_MASK) === 0 || (fluid & (FLUID_SETTLED_BIT | FLUID_FROZEN_BIT)) !== 0) continue;
          if (deep && !map.isOutdoor(i)) continue;
          const kind = (fluid & FLUID_TYPE_BIT) !== 0 ? 'magma' : 'water';
          if (!want[kind]) continue;
          want[kind] = false;
          // A fall has a sound that does not stop (26 § Ambience, `fall`): its water does not bubble too.
          if (kind === 'water' && falls?.inFall(i) === true) {
            this.lastPlayed.set((this.fluids.water as SoundDef).id, now);
            break;
          }
          hear(this.fluids[kind] as SoundDef, { x, y, z });
          break;
        }
      }
      if (!want.water && !want.magma) return;
    }
  }

  /**
   * The dwarves in view working a job that has a work sound strike once every cadence, while the
   * game runs (its tick has moved since the last look); a dwarf that starts working strikes first
   * after a random share of a cadence, so that a crew does not strike together.
   */
  private scanWork(now: number, readers: ReaderSet, view: SoundView, hear: (def: SoundDef, p: TilePoint | null) => void): void {
    const tick = readers.calendar.tick;
    const running = tick !== this.lastTick;
    this.lastTick = tick;
    // Paused: nobody strikes, and each keeps the strike it was waiting for.
    if (!running) return;
    if (this.work.size === 0 || !readers.has('10') || !readers.has('11')) {
      this.strikes.clear();
      return;
    }
    const board = readers.of<JobsReader>('11');
    const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
    const seen = new Set<EntityId>();
    const jobs = new Set<number>();
    for (const dwarf of readers.of<DwarvesReader>('10').list()) {
      const p = readers.entities.get(dwarf, C.Position);
      if (p === undefined || placeIn(readers, view, p) === null) continue;
      const job = board.forWorker(dwarf);
      if (job === undefined || job.state !== 'working') continue;
      const type = board.typeOf(job.id) ?? '';
      const def = (type === 'craft' || type === INSPIRED_JOB ? this.workshopSound(job.id, job.target, readers.map.index(p.x, p.y, p.z), buildings) : undefined) ?? this.work.get(type);
      if (def === undefined) continue;
      jobs.add(job.id);
      seen.add(dwarf);
      const cadence = def.cadenceMs / 1000;
      const next = this.strikes.get(dwarf);
      if (next === undefined) {
        this.strikes.set(dwarf, now + this.random() * cadence);
        continue;
      }
      if (now < next) continue;
      const vary = (def.varyPercent / 100) * (2 * this.random() - 1);
      this.strikes.set(dwarf, now + cadence * (1 + vary));
      hear(def, p);
    }
    for (const dwarf of [...this.strikes.keys()]) if (!seen.has(dwarf)) this.strikes.delete(dwarf);
    for (const id of [...this.workshopOf.keys()]) if (!jobs.has(id)) this.workshopOf.delete(id);
  }

  /**
   * A crafting job's workshop's own sound (26 § Workshop sounds): its target building's type, or the
   * type of the building on the worker's tile; undefined when the workshop has none.
   */
  private workshopSound(jobId: number, target: { readonly kind: string; readonly ref: number } | undefined, at: TileIndex, buildings: BuildingsReader | null): SoundDef | undefined {
    if (this.craftAt.size === 0 || buildings === null) return undefined;
    let type = this.workshopOf.get(jobId);
    if (type === undefined) {
      const id = target?.kind === 'building' ? target.ref : buildings.at(at);
      type = (id > 0 ? buildings.get(id)?.typeId : undefined) ?? '';
      this.workshopOf.set(jobId, type);
    }
    return this.craftAt.get(type);
  }
}

/** Where a creature stands, or null when it has no place. */
function standing(readers: ReaderSet, id: EntityId): TilePoint | null {
  if (!(id > 0)) return null;
  return readers.entities.get(id, C.Position) ?? null;
}

/** Whether an event is as every condition of a trigger has it. */
function matches(trigger: EventTrigger, event: GameEvent, readers: ReaderSet): boolean {
  return trigger.conditions.every((condition) => has(condition, event, readers) !== condition.not);
}

/**
 * Whether an event has a condition's field and value: the value itself, the species row's number or
 * id for a `species` field, or a creature of that species for a creature's field (`attackerId`).
 */
function has(condition: Condition, event: GameEvent, readers: ReaderSet): boolean {
  const got = condition.field === 'came' && event.type === 'SortieReturned' ? cameHome(event) : event[condition.field];
  if (String(got) === condition.value || String(got) === condition.raw) return true;
  if (condition.species < 0 || condition.field === 'species' || typeof got !== 'number' || !(got > 0)) return false;
  return readers.entities.get(got, C.Creature)?.species === condition.species;
}

/** `came` of a party's return (sounds.md § Recipes): `all` who were sent, or `some`. */
function cameHome(event: GameEvent): 'all' | 'some' {
  const home = event['home'];
  return Array.isArray(home) && home.length >= Number(event['sent'] ?? 0) ? 'all' : 'some';
}

/** Whether an event is of a foe that hides and that nobody has seen: heard, it would be given away. */
function unseen(event: GameEvent, readers: ReaderSet): boolean {
  const id = event['id'];
  if (typeof id !== 'number' || !(id > 0) || !readers.has('18')) return false;
  const threats = readers.of<ThreatsReader>('18');
  return threats.isStealthed(id) && !threats.isSpotted(id);
}

/**
 * Where an event happens (sounds.md § Recipes): at the trigger's `at` field, the tile it names (a
 * catapult's `from`) or, a creature's field (`dwarfId`), where that creature stands (an eagle's
 * dive heard at its quarry, T-1474); else its `tile`, or where its creature stands.
 */
function whereOf(event: GameEvent, readers: ReaderSet, at: string | null = null): TilePoint | null {
  const from = at === null ? undefined : event[at];
  if (at !== null && CREATURE_FIELD.test(at) && typeof from === 'number' && from > 0) {
    const p = standing(readers, from);
    if (p !== null) return p;
  } else if (typeof from === 'number' && from >= 0) return readers.map.unpack(from);
  const tile = event['tile'];
  if (typeof tile === 'number' && tile >= 0) return readers.map.unpack(tile);
  for (const field of WHO_FIELDS) {
    const id = event[field];
    if (typeof id !== 'number' || !(id > 0)) continue;
    // A building (`BuildingCompleted`) has no place of its own: its origin tile is where it is.
    const building = field === 'id' ? readers.entities.get(id, C.Building) : undefined;
    return building !== undefined ? readers.map.unpack(building.origin) : standing(readers, id);
  }
  return null;
}

/** The settings the sound effects follow. */
export interface SoundSettings {
  readonly sounds: boolean;
  readonly soundVolume: number;
}

/**
 * The sound effects for the app: they keep the world's events while they can play, and each frame
 * hand the board's cues to the synthesizer. Without an output (headless, the tests, an e2e build,
 * or before the first key press or click) they keep nothing.
 */
export class Sounds {
  readonly board: SoundBoard;
  private readonly defs: ReadonlyMap<string, SoundDef>;
  private output: (() => (SoundOut & Partial<CueOut & MixOut>) | null) | null = null;
  private hidden = false;
  /** Whether the last frame could play: the events are kept only then. */
  private listening = false;

  constructor(registry: Registry, private readonly random: () => number) {
    const table = registry.table<SoundDef>('sounds');
    const defs = table.ids().map((id) => table.byId(id) as SoundDef);
    this.defs = new Map(defs.map((def) => [def.id, def]));
    const creatures = registry.table('creatures');
    this.board = new SoundBoard(defs, random, (id) => creatures.index(id));
  }

  /** Give the sounds somewhere to play: the audio gate's synthesizer. */
  attach(output: () => (SoundOut & Partial<CueOut & MixOut>) | null): void {
    this.output = output;
  }

  /**
   * An interface sound (26 § Interface sounds): `click`, `toggle` or `quill`, now, on the cue bus, unless
   * its gap has not passed, the sounds are off or the tab is hidden; nothing without an output.
   */
  ui(name: 'click' | 'toggle' | 'quill', settings: SoundSettings): void {
    const synth = this.output?.() ?? null;
    if (synth === null || this.hidden || !settings.sounds || settings.soundVolume <= 0) return;
    synth.setSoundAudible(true);
    synth.setSoundVolume(soundGain(settings.soundVolume));
    const id = this.board.uiSound(name, synth.now);
    const def = id === null ? undefined : this.defs.get(id);
    if (def !== undefined) this.play(synth, def, 1, 0, true);
  }

  /** Play a row's sample: a moment or an interface sound on the cue bus, the world's sounds placed. */
  private play(synth: SoundOut & Partial<CueOut>, def: SoundDef, gain: number, pan: number, cue: boolean): void {
    const rate = 1 + (def.varyPercent / 100) * (2 * this.random() - 1);
    const render = (sampleRate: number): Float32Array => renderSound(def, sampleRate, SOUND_MAX_S);
    if (cue && synth.playCue !== undefined) synth.playCue(def.id, render, gain, rate);
    else synth.playSound(def.id, render, gain, pan, rate);
  }

  onEvents(events: readonly GameEvent[]): void {
    if (this.listening) this.board.onEvents(events);
  }

  /** A new or loaded fortress: nothing waits. */
  reset(): void {
    this.board.clear();
  }

  /** The document was hidden or shown: while it is hidden no sound plays and no event is kept. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) {
      this.listening = false;
      this.board.clear();
    }
  }

  /**
   * Once a frame: `heard` gives the fortress's readers, the map's view (null while a screen covers
   * it: then only the moments play), the game's speed, and whether the moments play at all, or null before a fortress, when nothing
   * plays. It is asked only when a sound could play.
   */
  update(heard: () => { readonly readers: ReaderSet; readonly view: SoundView | null; readonly speed?: number; readonly moments?: boolean } | null, settings: SoundSettings): void {
    const synth = this.output?.() ?? null;
    const on = settings.sounds && settings.soundVolume > 0;
    if (synth !== null) {
      synth.setSoundAudible(on);
      synth.setSoundVolume(on ? soundGain(settings.soundVolume) : 0);
    }
    const view = synth !== null && on && !this.hidden ? heard() : null;
    const listening = synth !== null && view !== null;
    if (!listening) {
      if (this.listening) this.board.clear();
      this.listening = false;
      return;
    }
    this.listening = true;
    for (const cue of this.board.frame(synth.now, view.readers, view.view, view.speed ?? 1)) {
      const def = this.defs.get(cue.id);
      if (def === undefined || (cue.moment === true && view.moments === false)) continue;
      this.play(synth, def, cue.gain, cue.pan, cue.moment === true);
      // 26 § Ducking: an alarm brings the music, the world and the ambience down under it.
      if (cue.duck === true) synth.duck?.(AUDIO_DUCK_GAIN, AUDIO_DUCK_HOLD_S, AUDIO_DUCK_RELEASE_S);
    }
  }
}
