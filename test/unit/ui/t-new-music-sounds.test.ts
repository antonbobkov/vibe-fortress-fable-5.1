/**
 * T-NEW more music and sound effects (24 § Music, § Sound effects; 03-content/music.md, sounds.md).
 * The pieces the place and spring choose (`deep`, `winter`, `festival`), the sound effects' recipes,
 * where a sound is heard and how loud, what makes one, the rate that keeps a busy fortress quiet
 * enough, and the settings. Nothing plays without an audio output, so the tests and headless runs
 * stay silent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '@content/loader';
import { parseScore, type SoundDef, type TuneDef } from '@content/schema';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { WebAudioSynth, type SoundOut } from '@platform/audio';
import { renderSound, soundSeconds } from '@platform/sound-synth';
import { MusicDirector, NO_MOMENTS, NO_PLACE, TenseWatch, type TuneLength } from '@ui/music';
import { SoundBoard, Sounds, placeOf, soundGain, type SoundView } from '@ui/sounds';
import { DEFAULT_USER_SETTINGS, readSettings } from '@ui/settings';
import { SettingsScreen } from '@ui/screens/settings';
import {
  MUSIC_CHANGE_GAP_S,
  MUSIC_SUSPEND_DELAY_S,
  SOUND_BURST,
  SOUND_EDGE_TILES,
  SOUND_FALLOFF,
  SOUND_GAME_GAPS,
  SOUND_LEVEL_GAIN,
  SOUND_MASTER_GAIN,
  SOUND_MAX_PER_S,
  SOUND_MAX_S,
  SOUND_PAN,
  SOUND_SCAN_S,
} from '@ui/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();
const ev = (type: string, fields: Record<string, unknown> = {}): GameEvent => ({ type, ...fields }) as GameEvent;
const tunes = registry.table<TuneDef>('tunes');
const soundTable = registry.table<SoundDef>('sounds');
const SOUNDS = soundTable.ids().map((id) => soundTable.byId(id) as SoundDef);

describe('T-NEW the new pieces', () => {
  const NEW = { the_quiet_shift: 'fortress', the_lightless_reach: 'deep', snow_on_the_crags: 'winter', first_thaw_reel: 'festival' } as const;
  const seconds = (tune: TuneDef): number => ((parseScore(tune.voices[0]?.notes ?? '') as { steps: number }).steps * 60) / tune.tempo;

  it('each is original, of one length in every voice, a minute or more, in a role of its own mood', () => {
    const modes = new Set(tunes.ids().map((id) => { const t = tunes.byId(id) as TuneDef; return `${t.mode} ${t.tempo}`; }));
    expect(modes.size).toBe(tunes.ids().length);
    for (const [id, role] of Object.entries(NEW)) {
      const tune = tunes.byId(id) as TuneDef;
      expect(tune, id).toBeDefined();
      expect(tune.role).toBe(role);
      expect(tune.source).toBe('original');
      expect(new Set(tune.voices.map((v) => (parseScore(v.notes) as { steps: number }).steps)).size, id).toBe(1);
      expect(seconds(tune), id).toBeGreaterThanOrEqual(60);
      expect(seconds(tune), id).toBeLessThanOrEqual(180);
    }
  });
});

describe('T-NEW the place and spring choose the fortress piece', () => {
  const list: TuneLength[] = [
    { id: 'f1', role: 'fortress', seconds: 10 }, { id: 'f2', role: 'fortress', seconds: 10 },
    { id: 'deep1', role: 'deep', seconds: 10 }, { id: 'winter1', role: 'winter', seconds: 10 },
    { id: 'fest1', role: 'festival', seconds: 10 }, { id: 'lament1', role: 'lament', seconds: 10 },
  ];
  /** The pieces one after another, at the place given for each start. */
  function run(places: readonly { deep: boolean; winter: boolean }[], heard = NO_MOMENTS): string[] {
    const d = new MusicDirector(list, () => 0);
    const out: string[] = [];
    d.update(0, 'fortress', heard, places[0]);
    for (let now = 1; out.length < places.length && now < 10_000; now += 1) {
      const cue = d.update(now, 'fortress', NO_MOMENTS, places[out.length]);
      if (cue?.kind === 'play') out.push(cue.tune);
    }
    return out;
  }

  it('deep under the mountain a deep piece, never two place pieces running', () => {
    const deep = { deep: true, winter: false };
    expect(run([deep, deep, deep, deep])).toEqual(['deep1', 'f1', 'deep1', 'f2']);
  });

  it('in winter a winter piece; deep wins when both hold, and winter does not follow it', () => {
    const winter = { deep: false, winter: true };
    const both = { deep: true, winter: true };
    expect(run([winter, winter, winter])).toEqual(['winter1', 'f1', 'winter1']);
    expect(run([both, both, both])).toEqual(['deep1', 'f1', 'deep1']);
    expect(run([NO_PLACE, NO_PLACE])).toEqual(['f1', 'f2']);
  });

  it('spring owes the festival as the next piece, after a lament owed; once', () => {
    expect(run([NO_PLACE, NO_PLACE, NO_PLACE], { beaten: null, died: false, spring: true })).toEqual(['fest1', 'f1', 'f2']);
    expect(run([NO_PLACE, NO_PLACE, NO_PLACE], { beaten: null, died: true, spring: true })).toEqual(['lament1', 'fest1', 'f1']);
    // The owed festival comes before the place's piece.
    expect(run([{ deep: true, winter: false }, { deep: true, winter: false }], { beaten: null, died: false, spring: true })).toEqual(['fest1', 'deep1']);
  });

  it('a change of place never cuts the playing piece short', () => {
    const d = new MusicDirector(list, () => 0);
    d.update(0, 'fortress', NO_MOMENTS, NO_PLACE);
    expect(d.update(MUSIC_CHANGE_GAP_S, 'fortress', NO_MOMENTS, NO_PLACE)).toEqual({ kind: 'play', tune: 'f1' });
    expect(d.update(MUSIC_CHANGE_GAP_S + 1, 'fortress', NO_MOMENTS, { deep: true, winter: true })).toBeNull();
    expect(d.current).toBe('f1');
  });

  it('the watch hears spring, and only spring, until taken; a new fortress owes none', () => {
    const watch = new TenseWatch(0);
    watch.onEvents([ev('SeasonChanged', { season: 1, year: 1 })]);
    expect(watch.take().spring).toBeUndefined();
    watch.onEvents([ev('SeasonChanged', { season: 0, year: 2 })]);
    expect(watch.take().spring).toBe(true);
    expect(watch.take().spring).toBeUndefined();
    watch.onEvents([ev('SeasonChanged', { season: 0, year: 3 })]);
    watch.reset();
    expect(watch.take()).toEqual(NO_MOMENTS);
  });
});

describe('T-NEW the sound recipes', () => {
  it('every row renders the same sample each time, as loud as its level, no longer than the cap', () => {
    for (const def of SOUNDS) {
      const a = renderSound(def, 8000, SOUND_MAX_S);
      const b = renderSound(def, 8000, SOUND_MAX_S);
      expect(Array.from(a.slice(0, 64)), def.id).toEqual(Array.from(b.slice(0, 64)));
      let peak = 0;
      for (const v of a) peak = Math.max(peak, Math.abs(v));
      expect(peak, def.id).toBeCloseTo(def.levelPercent / 100, 5);
      expect(a.length / 8000, def.id).toBeLessThanOrEqual(SOUND_MAX_S + 1e-3);
      expect(soundSeconds(def, SOUND_MAX_S), def.id).toBeGreaterThan(0.05);
    }
  });

  it('the sounds the owner asked for are there: digging, chopping, building, crafting, hauling, doors, water, blows, eating and drinking', () => {
    const plays = new Set(SOUNDS.flatMap((def) => def.plays));
    for (const entry of ['work:dig', 'work:chop', 'work:build', 'work:craft', 'done:haul_to_stockpile', 'door', 'water', 'event:DamageDealt', 'event:MealEaten', 'event:DrankWater']) {
      expect(plays.has(entry), entry).toBe(true);
    }
  });
});

/** The view of a 41 × 21 box of columns centred on (50, 50) at level 20. */
const VIEW: SoundView = { centre: { x: 50, y: 50, z: 20 }, box: { x0: 30, y0: 40, x1: 70, y1: 60 } };

describe('T-NEW where a sound is heard', () => {
  it('full at the centre, quieter to the edge, placed to its side, gone beyond the edge and two levels off', () => {
    expect(placeOf({ x: 50, y: 50, z: 20 }, VIEW)).toEqual({ gain: 1, pan: 0 });
    const radius = Math.hypot(40, 20) / 2;
    const right = placeOf({ x: 70, y: 50, z: 20 }, VIEW);
    expect(right?.gain).toBeCloseTo(1 - SOUND_FALLOFF * Math.min(1, 20 / radius), 9);
    expect(right?.pan).toBeCloseTo(SOUND_PAN, 9);
    expect(placeOf({ x: 30, y: 50, z: 20 }, VIEW)?.pan).toBeCloseTo(-SOUND_PAN, 9);
    expect(placeOf({ x: 70 + SOUND_EDGE_TILES, y: 50, z: 20 }, VIEW)).not.toBeNull();
    expect(placeOf({ x: 71 + SOUND_EDGE_TILES, y: 50, z: 20 }, VIEW)).toBeNull();
    expect(placeOf({ x: 50, y: 50, z: 21 }, VIEW)?.gain).toBeCloseTo(SOUND_LEVEL_GAIN, 9);
    expect(placeOf({ x: 50, y: 50, z: 18 }, VIEW)).toBeNull();
    // The view's own word on where a tile is drawn wins over its x.
    expect(placeOf({ x: 70, y: 50, z: 20 }, { ...VIEW, across: () => -0.5 })?.pan).toBeCloseTo(-0.5 * SOUND_PAN, 9);
    expect(soundGain(100)).toBeCloseTo(SOUND_MASTER_GAIN, 9);
    expect(soundGain(0)).toBe(0);
  });
});

/** Readers enough for the board: a 100 × 100 × 40 map, creatures at places, a dwarf list and its jobs. */
function fakeReaders(): {
  readers: ReaderSet;
  at: Map<number, { x: number; y: number; z: number }>;
  jobs: Map<number, { id: number; state: string; type: string }>;
  doors: Set<number>;
  fluid: Map<number, number>;
  clock: { tick: number };
} {
  const w = 100;
  const h = 100;
  const at = new Map<number, { x: number; y: number; z: number }>();
  const jobs = new Map<number, { id: number; state: string; type: string }>();
  const doors = new Set<number>();
  const fluid = new Map<number, number>();
  const clock = { tick: 0 };
  const systems: Record<string, unknown> = {
    '10': { list: () => [...jobs.keys()] },
    '11': {
      forWorker: (id: number) => jobs.get(id),
      typeOf: (jobId: number) => [...jobs.values()].find((j) => j.id === jobId)?.type ?? null,
    },
    '14': { doorAt: (i: number) => doors.has(i) },
  };
  const readers = {
    map: {
      w, h, d: 40,
      index: (x: number, y: number, z: number) => (z * h + y) * w + x,
      unpack: (i: number) => ({ x: i % w, y: Math.floor(i / w) % h, z: Math.floor(i / (w * h)) }),
      fluidAt: (i: number) => fluid.get(i) ?? 0,
    },
    entities: {
      get: (id: number, component: unknown) => (component === C.Position ? at.get(id) : undefined),
      kind: (id: number) => (at.has(id) ? 'creature' : undefined),
    },
    calendar: clock,
    has: (id: string) => id in systems,
    of: (id: string) => systems[id],
  } as unknown as ReaderSet;
  return { readers, at, jobs, doors, fluid, clock };
}

const tile = (x: number, y: number, z: number): number => (z * 100 + y) * 100 + x;

describe('T-NEW what makes a sound, and how many play', () => {
  it('an event in view sounds at its tile or its creature; one out of view or on a far level does not', () => {
    const f = fakeReaders();
    const board = new SoundBoard(SOUNDS, () => 0.5);
    f.at.set(7, { x: 52, y: 50, z: 20 });
    board.onEvents([ev('TreeFelled', { tile: tile(49, 50, 20) }), ev('MealEaten', { id: 7 }), ev('DrankWater', { id: 99 })]);
    expect(board.frame(0, f.readers, VIEW).map((c) => c.id).sort()).toEqual(['eat', 'tree_fall']);
    board.onEvents([ev('TreeFelled', { tile: tile(5, 5, 20) }), ev('DamageDealt', { defenderId: 7, amount: 3 })]);
    f.at.set(7, { x: 52, y: 50, z: 25 });
    expect(board.frame(1, f.readers, VIEW)).toEqual([]);
  });

  it('a blow lands, is parried or blocked, or misses: each its own sound, picked by the outcome', () => {
    const f = fakeReaders();
    f.at.set(3, { x: 50, y: 50, z: 20 });
    const board = new SoundBoard(SOUNDS, () => 0.5);
    board.onEvents([ev('AttackResolved', { defenderId: 3, outcome: 'hit' })]);
    expect(board.frame(0, f.readers, VIEW)).toEqual([]);
    board.onEvents([ev('AttackResolved', { defenderId: 3, outcome: 'parried' }), ev('AttackResolved', { defenderId: 3, outcome: 'miss' })]);
    expect(board.frame(1, f.readers, VIEW).map((c) => c.id).sort()).toEqual(['miss', 'parry']);
    board.onEvents([ev('AttackResolved', { defenderId: 3, outcome: 'blocked' })]);
    expect(board.frame(2, f.readers, VIEW).map((c) => c.id)).toEqual(['parry']);
  });

  it('a hauled load set down, a door stepped into, water moving: where they happen', () => {
    const f = fakeReaders();
    f.at.set(4, { x: 45, y: 48, z: 20 });
    f.doors.add(tile(51, 50, 20));
    f.fluid.set(tile(60, 55, 20), 4);
    const board = new SoundBoard(SOUNDS, () => 0.5);
    board.onEvents([
      ev('JobCompleted', { jobType: 'haul_to_stockpile', workerId: 4 }),
      ev('JobCompleted', { jobType: 'gather', workerId: 4 }),
      ev('EntitiesMoved', { moves: [[4, tile(50, 50, 20), tile(51, 50, 20)]] }),
      ev('FluidsChanged', { chunks: [20 * 49 + 3 * 7 + 3] }),
    ]);
    expect(board.frame(0, f.readers, VIEW).map((c) => c.id).sort()).toEqual(['door', 'haul_drop', 'water']);
    // Still water makes none (the settled bit), and an item moving through a doorway none either.
    f.fluid.set(tile(60, 55, 20), 4 | 0b1_0000);
    board.onEvents([ev('FluidsChanged', { chunks: [20 * 49 + 3 * 7 + 3] }), ev('EntitiesMoved', { moves: [[77, tile(50, 50, 20), tile(51, 50, 20)]] })]);
    expect(board.frame(10, f.readers, VIEW)).toEqual([]);
  });

  it('a sound waits out its gap; a crowd of events plays the loudest, no more than the burst, then the rate', () => {
    const f = fakeReaders();
    const board = new SoundBoard(SOUNDS, () => 0.5);
    board.onEvents([ev('TreeFelled', { tile: tile(50, 50, 20) }), ev('TreeFelled', { tile: tile(51, 50, 20) })]);
    expect(board.frame(0, f.readers, VIEW)).toHaveLength(1);
    board.onEvents([ev('TreeFelled', { tile: tile(50, 50, 20) })]);
    expect(board.frame(0.1, f.readers, VIEW)).toHaveLength(0);
    // Six different sounds in one frame: the burst's worth plays, the loudest (nearest) first.
    const g = fakeReaders();
    for (const id of [11, 12, 13, 14]) g.at.set(id, { x: 50 + (id - 10) * 3, y: 50, z: 20 });
    const busy = new SoundBoard(SOUNDS, () => 0.5);
    busy.onEvents([
      ev('MealEaten', { id: 11 }), ev('DrankWater', { id: 12 }), ev('DamageDealt', { defenderId: 13 }), ev('ItemCrafted', { crafterId: 14 }),
      ev('TreeFelled', { tile: tile(65, 50, 20) }), ev('AttackResolved', { defenderId: 11, outcome: 'miss' }),
    ]);
    const cues = busy.frame(0, g.readers, VIEW);
    expect(cues).toHaveLength(SOUND_BURST);
    for (let k = 1; k < cues.length; k += 1) expect((cues[k] as { gain: number }).gain).toBeLessThanOrEqual((cues[k - 1] as { gain: number }).gain);
    // A quarter-second later the rate has allowed two more.
    busy.onEvents([ev('TreeFelled', { tile: tile(65, 50, 20) }), ev('AttackResolved', { defenderId: 11, outcome: 'parried' }), ev('ItemCrafted', { crafterId: 14 })]);
    expect(busy.frame(0.25, g.readers, VIEW)).toHaveLength(Math.floor(0.25 * SOUND_MAX_PER_S));
  });

  it('a dwarf in view working a dig strikes once a cadence while the game runs, and none while it is paused', () => {
    const f = fakeReaders();
    f.at.set(5, { x: 50, y: 50, z: 20 });
    f.at.set(6, { x: 50, y: 50, z: 30 });
    f.jobs.set(5, { id: 100, state: 'working', type: 'dig' });
    f.jobs.set(6, { id: 101, state: 'working', type: 'dig' });
    const board = new SoundBoard(SOUNDS, () => 0.5);
    const pick = SOUNDS.find((s) => s.id === 'pick') as SoundDef;
    let strikes = 0;
    let now = 0;
    for (let k = 0; k < 100; k += 1) {
      f.clock.tick += 2;
      now += SOUND_SCAN_S + 0.001;
      strikes += board.frame(now, f.readers, VIEW).filter((c) => c.id === 'pick').length;
    }
    // Ten seconds of digging, one dwarf in view (the other is ten levels down): about one strike a cadence.
    expect(strikes).toBeGreaterThanOrEqual(Math.floor(10 / (pick.cadenceMs / 1000)) - 1);
    expect(strikes).toBeLessThanOrEqual(Math.ceil(10 / (pick.cadenceMs / 1000)) + 1);
    let paused = 0;
    for (let k = 0; k < 30; k += 1) {
      now += SOUND_SCAN_S + 0.001;
      paused += board.frame(now, f.readers, VIEW).length;
    }
    expect(paused).toBe(0);
    // A dwarf walking to the job, not working it, makes none.
    f.jobs.set(5, { id: 100, state: 'travelling', type: 'dig' });
    let walking = 0;
    for (let k = 0; k < 30; k += 1) {
      f.clock.tick += 2;
      now += SOUND_SCAN_S + 0.001;
      walking += board.frame(now, f.readers, VIEW).length;
    }
    expect(walking).toBe(0);
  });
});

describe('T-1165 the routine sounds count their gap in game time', () => {
  /** A seeded draw (mulberry32). */
  function seeded(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /**
   * `seconds` of a visible hall at 60 frames a second and `speed`: each frame, each kind of event
   * comes with the chance its rate a game second times the speed gives. The sounds that started, by id.
   */
  function hall(speed: number, seconds: number, rates: Readonly<Record<string, number>>): Map<string, number> {
    const f = fakeReaders();
    for (let id = 1; id <= 8; id += 1) f.at.set(id, { x: 46 + id, y: 50, z: 20 });
    f.doors.add(tile(51, 50, 20));
    const make: Record<string, (who: number) => GameEvent> = {
      eat: (who) => ev('MealEaten', { id: who }),
      drink: (who) => ev('DrankWater', { id: who }),
      haul_drop: (who) => ev('JobCompleted', { jobType: 'haul_to_stockpile', workerId: who }),
      door: (who) => ev('EntitiesMoved', { moves: [[who, tile(50, 50, 20), tile(51, 50, 20)]] }),
      hit: (who) => ev('DamageDealt', { defenderId: who, amount: 1 }),
    };
    const board = new SoundBoard(SOUNDS, () => 0.5);
    const random = seeded(1165);
    const started = new Map<string, number>();
    const dt = 1 / 60;
    for (let k = 0; k < seconds * 60; k += 1) {
      const events: GameEvent[] = [];
      for (const [id, rate] of Object.entries(rates)) {
        if (random() < rate * speed * dt) events.push((make[id] as (who: number) => GameEvent)(1 + Math.floor(random() * 8)));
      }
      board.onEvents(events);
      for (const cue of board.frame(k * dt, f.readers, VIEW, speed)) started.set(cue.id, (started.get(cue.id) ?? 0) + 1);
    }
    return started;
  }

  it('a busy hall at 4× eats no more often a second than at 1×; a blow keeps its wall-clock gap', () => {
    expect(SOUND_GAME_GAPS).toEqual(['eat', 'drink', 'door', 'haul_drop', 'ladder', 'rungs', 'catapult', 'stone_strike', 'stone_thud']);
    // Forty meals in ten seconds at 1×; the same hall at 4× eats four times as often a second.
    const slow = hall(1, 10, { eat: 4 }).get('eat') ?? 0;
    const fast = hall(4, 10, { eat: 4 }).get('eat') ?? 0;
    expect(slow).toBeGreaterThan(10);
    expect(fast).toBeLessThanOrEqual(slow);
    // The gap at 4× is four times the row's: no two eats closer than 1.6 s.
    expect(fast).toBeLessThanOrEqual(Math.ceil(10 / (4 * 0.4)) + 1);
    // A fight's blows come as fast at 1× as at 4× here (the same stream), and play the same.
    const blows1 = hall(1, 10, { hit: 8 }).get('hit') ?? 0;
    const blows4 = hall(4, 10, { hit: 2 }).get('hit') ?? 0;
    expect(blows4).toBeGreaterThan(blows1 * 0.8);
    const board = new SoundBoard(SOUNDS, () => 0.5);
    const def = (id: string): SoundDef => SOUNDS.find((s) => s.id === id) as SoundDef;
    const f = fakeReaders();
    board.frame(0, f.readers, VIEW, 4);
    expect(board.gapOf(def('eat'))).toBeCloseTo((4 * def('eat').gapMs) / 1000, 9);
    for (const id of ['pick', 'craft', 'hit', 'parry', 'tree_fall', 'water']) expect(board.gapOf(def(id)), id).toBeCloseTo(def(id).gapMs / 1000, 9);
  });

  it('play-test 9\'s busy hall at 4×: the routine sounds a second nearly halve, the door\'s more than halve', () => {
    // pt9-a's hall at 4×: the events a game second behind its logged sounds (door 1.8, haul_drop 0.72,
    // drink 0.48, eat 0.36 a second at 4× through their old gaps).
    const rates = { door: 0.82, haul_drop: 0.2, drink: 0.15, eat: 0.1 };
    const routine = (m: Map<string, number>): number => SOUND_GAME_GAPS.reduce((sum, id) => sum + (m.get(id) ?? 0), 0);
    const fast = hall(4, 60, rates);
    // Before T-1165: 3.2 routine sounds a second, the door 1.8; now 1.8 and 0.8.
    expect(routine(fast) / 60).toBeLessThan(2);
    expect((fast.get('door') ?? 0) / 60).toBeLessThan(0.9);
  });
});

/** A sound output that records what it is asked to play. */
class FakeSoundOut implements SoundOut {
  now = 0;
  audible: boolean[] = [];
  volume = -1;
  played: { id: string; gain: number; pan: number; rate: number; length: number }[] = [];
  setSoundVolume(gain: number): void { this.volume = gain; }
  setSoundAudible(audible: boolean): void { this.audible.push(audible); }
  playSound(id: string, render: (rate: number) => Float32Array, gain: number, pan: number, rate: number): void {
    this.played.push({ id, gain, pan, rate, length: render(8000).length });
  }
}

describe('T-NEW the sound effects in the app', () => {
  it('play the board\'s cues at the volume, within their vary; nothing while off, hidden or with no map shown', () => {
    const f = fakeReaders();
    const sounds = new Sounds(registry, () => 1);
    const out = new FakeSoundOut();
    sounds.attach(() => out);
    const on = { sounds: true, soundVolume: 50 };
    const view = { readers: f.readers, view: VIEW };
    sounds.update(() => view, on);
    sounds.onEvents([ev('TreeFelled', { tile: tile(50, 50, 20) })]);
    out.now = 1;
    sounds.update(() => view, on);
    expect(out.played.map((p) => p.id)).toEqual(['tree_fall']);
    const fall = SOUNDS.find((s) => s.id === 'tree_fall') as SoundDef;
    expect(out.played[0]?.rate).toBeCloseTo(1 + fall.varyPercent / 100, 9);
    expect(out.volume).toBeCloseTo(soundGain(50), 9);
    expect(out.audible.at(-1)).toBe(true);
    // Off: no sound, and the events of the meantime are not kept for later.
    sounds.update(() => view, { sounds: false, soundVolume: 50 });
    expect(out.audible.at(-1)).toBe(false);
    sounds.onEvents([ev('TreeFelled', { tile: tile(50, 50, 20) })]);
    out.now = 5;
    sounds.update(() => view, on);
    expect(out.played).toHaveLength(1);
    // Volume 0, hidden, or a screen over the map: none.
    for (const [settings, hidden, v] of [[{ sounds: true, soundVolume: 0 }, false, view], [on, true, view], [on, false, null]] as const) {
      sounds.setHidden(hidden);
      sounds.onEvents([ev('TreeFelled', { tile: tile(50, 50, 20) })]);
      out.now += 5;
      sounds.update(() => v, settings);
      expect(out.played).toHaveLength(1);
    }
  });

  it('make no sound and keep no event without an output: the tests and headless runs stay silent', () => {
    const sounds = new Sounds(registry, () => 0);
    const f = fakeReaders();
    sounds.update(() => ({ readers: f.readers, view: VIEW }), { sounds: true, soundVolume: 100 });
    sounds.onEvents([ev('TreeFelled', { tile: tile(50, 50, 20) })]);
    expect(sounds.board.frame(0, f.readers, VIEW)).toEqual([]);
  });
});

/** The parts of an AudioContext the synthesizer uses, its state kept by the test (t430's). */
class FakeContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  resumes = 0;
  suspends = 0;
  sources = 0;
  private node(): Record<string, unknown> {
    const param = { value: 0, setTargetAtTime: () => undefined, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined };
    return { gain: param, pan: { value: 0 }, connect: () => undefined, disconnect: () => undefined };
  }
  createGain(): unknown { return this.node(); }
  createStereoPanner(): unknown { return this.node(); }
  createConvolver(): unknown { return { buffer: null, connect: () => undefined }; }
  createBuffer(_channels: number, length: number): unknown { const data = new Float32Array(length); return { getChannelData: () => data }; }
  createBufferSource(): unknown {
    this.sources += 1;
    return { buffer: null, playbackRate: { value: 1 }, connect: () => undefined, disconnect: () => undefined, start: () => undefined, onended: null };
  }
  resume(): Promise<void> { this.resumes += 1; this.state = 'running'; return Promise.resolve(); }
  suspend(): Promise<void> { this.suspends += 1; this.state = 'suspended'; return Promise.resolve(); }
}

describe('T-NEW the context runs while music or sound is wanted', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('music off with sounds on keeps it running; both off suspends it after the delay; sounds on resumes it', () => {
    const ctx = new FakeContext();
    const synth = new WebAudioSynth(ctx as unknown as AudioContext, 0.01, MUSIC_SUSPEND_DELAY_S);
    synth.setSoundAudible(true);
    synth.setAudible(false);
    vi.advanceTimersByTime(MUSIC_SUSPEND_DELAY_S * 2000);
    expect(ctx.suspends).toBe(0);
    synth.setSoundAudible(false);
    vi.advanceTimersByTime(MUSIC_SUSPEND_DELAY_S * 1000 + 1);
    expect(ctx.suspends).toBe(1);
    synth.setSoundAudible(true);
    expect(ctx.resumes).toBe(1);
    // A sample is rendered once and played as often as asked.
    let renders = 0;
    const render = (rate: number): Float32Array => { renders += 1; return new Float32Array(rate / 10); };
    synth.playSound('pick', render, 1, 0, 1);
    synth.playSound('pick', render, 0.5, -0.3, 1.05);
    expect(renders).toBe(1);
    expect(ctx.sources).toBe(2);
  });
});

describe('T-NEW the Sound settings', () => {
  it('read with their defaults, field by field', () => {
    expect(DEFAULT_USER_SETTINGS.sounds).toBe(true);
    expect(readSettings({}).sounds).toBe(true);
    expect(readSettings({ sounds: false, soundVolume: 70 })).toMatchObject({ sounds: false, soundVolume: 70 });
    expect(readSettings({ sounds: 'quiet' }).sounds).toBe(true);
  });

  it('the settings screen steps the sound volume and turns the sounds off, and they survive a reload', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const make = (): Game => new Game({ canvas: new MockCanvas(), seed: 't-new-sounds', registry, createCanvas: mockCanvasFactory(),
      devicePixelRatio: 1, width: 1280, height: 800, settingsStore: store, musicRandom: () => 0 });
    const first = make();
    const screen = new SettingsScreen({
      keymap: first.keymap, strings: first.strings, settings: () => first.userSettings,
      change: (patch) => first.changeSettings(patch), bindingsChanged: () => undefined, resetDefaults: () => first.resetSettings(), back: () => undefined,
    });
    for (let k = 0; k < 15; k += 1) screen.key(press('ArrowDown'));
    screen.key(press('ArrowRight'));
    expect(first.userSettings.soundVolume).toBe(60);
    screen.key(press('ArrowDown'));
    screen.key(press('Enter'));
    expect(first.userSettings.sounds).toBe(false);
    await first.settled();
    const second = make();
    await second.loadSettings();
    expect(second.userSettings).toMatchObject({ sounds: false, soundVolume: 60 });
  });

  it('a fortress game with an output rings the pick while dwarves channel in view, and is silent paused', async () => {
    const g = new Game({ canvas: new MockCanvas(), seed: 't-new-sounds', registry, createCanvas: mockCanvasFactory(),
      devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()), musicRandom: () => 0.5 });
    const out = new FakeSoundOut();
    g.sounds.attach(() => out);
    await g.start({ embark: 'default' });
    const centre = g.fortress.mapView().centre();
    const map = g.host.readers.map;
    const tiles: number[] = [];
    for (let dx = 3; dx <= 6; dx += 1) for (let dy = -2; dy <= 2; dy += 1) tiles.push(map.index(centre.x + dx, centre.y + dy, centre.z));
    g.host.submit({ type: 'Designate', kind: 'channel', tiles, priority: 7 } as never);
    for (let k = 0; k < 400 && !out.played.some((p) => p.id === 'pick'); k += 1) {
      g.host.step(5);
      out.now += 0.25;
      g.updateSounds();
    }
    expect(out.played.some((p) => p.id === 'pick')).toBe(true);
    const before = out.played.length;
    for (let k = 0; k < 20; k += 1) {
      out.now += 0.25;
      g.updateSounds();
    }
    expect(out.played.length - before).toBeLessThanOrEqual(1);
  });

  it('a game in a fortress, with its events and its frames, makes no sound without an output', async () => {
    const g = new Game({ canvas: new MockCanvas(), seed: 't-new-sounds', registry, createCanvas: mockCanvasFactory(),
      devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()), musicRandom: () => 0 });
    await g.start({ embark: 'default' });
    g.host.step(50);
    g.updateSounds();
    g.updateMusic();
    expect(g.sounds.board.frame(0, g.host.readers, VIEW)).toEqual([]);
  });
});
