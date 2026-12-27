/**
 * t-audio (26 Audio): moments heard anywhere and ducking the rest, the interface's sounds, the
 * workshops' own sounds, the ambience's layers and crossfade, the master volume and Mute all saved
 * with the settings, silence without an output, and a world that does not move with audio on.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import type { SoundDef } from '@content/schema';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { AMBIENCE_LOOPS, renderLoop } from '@platform/ambience-synth';
import { SoundBoard, Sounds, type SoundView } from '@ui/sounds';
import { Ambience, SILENT, ambienceLevels, type AmbiencePlace } from '@ui/ambience';
import { readSettings } from '@ui/settings';
import { AMBIENCE_FADE_S, AMBIENCE_LOOP_GAIN, AUDIO_DUCK_GAIN } from '@ui/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

const registry = loadContent();
const table = registry.table<SoundDef>('sounds');
const SOUNDS = table.ids().map((id) => table.byId(id) as SoundDef);
const ev = (type: string, fields: Record<string, unknown> = {}): GameEvent => ({ type, ...fields }) as GameEvent;
const VIEW: SoundView = { centre: { x: 50, y: 50, z: 20 }, box: { x0: 30, y0: 30, x1: 70, y1: 70 } };

/** Readers enough for the board: a map, a creature or two, a workshop and a crafting dwarf. */
function readers(): ReaderSet {
  const w = 100;
  const h = 100;
  const at = new Map<number, { x: number; y: number; z: number }>([[7, { x: 52, y: 50, z: 20 }]]);
  const systems: Record<string, unknown> = {
    '10': { list: () => [7] },
    '11': {
      forWorker: (id: number) => (id === 7 ? { id: 1, state: 'working', target: { kind: 'building', ref: 900 } } : undefined),
      typeOf: () => 'craft',
    },
    '14': { doorAt: () => false, at: () => 0, get: (id: number) => (id === 900 ? { id, typeId: 'forge' } : undefined) },
  };
  let tick = 0;
  return {
    map: { w, h, d: 40, index: (x: number, y: number, z: number) => (z * h + y) * w + x, unpack: (i: number) => ({ x: i % w, y: Math.floor(i / w) % h, z: Math.floor(i / (w * h)) }), fluidAt: () => 0 },
    entities: { get: (id: number, component: unknown) => (component === C.Position ? at.get(id) : undefined), kind: () => 'creature' },
    calendar: { get tick() { tick += 1; return tick; } },
    has: (id: string) => id in systems,
    of: (id: string) => systems[id],
  } as unknown as ReaderSet;
}

/** Every output of `platform/audio.ts`, recorded. */
class FakeOut {
  now = 0;
  played: { id: string; bus: 'world' | 'cue' | 'ambience'; gain: number }[] = [];
  loops = new Map<string, number>();
  ducks: number[] = [];
  master: number[] = [];
  begin(): { play: () => void; fadeOut: () => void } { return { play: () => undefined, fadeOut: () => undefined }; }
  setVolume(): void {}
  setAudible(): void {}
  setSoundVolume(): void {}
  setSoundAudible(): void {}
  setAmbienceVolume(): void {}
  setAmbienceAudible(): void {}
  setMasterVolume(gain: number): void { this.master.push(gain); }
  duck(gain: number): void { this.ducks.push(gain); }
  playSound(id: string, _r: unknown, gain: number): void { this.played.push({ id, bus: 'world', gain }); }
  playCue(id: string, _r: unknown, gain: number): void { this.played.push({ id, bus: 'cue', gain }); }
  playAmbient(id: string, _r: unknown, gain: number): void { this.played.push({ id, bus: 'ambience', gain }); }
  setLoop(id: string, _r: unknown, gain: number): void { this.loops.set(id, gain); }
}

describe('t-audio sounds of the moments, the workshops and the interface', () => {
  it('an alarm, a raid, a dwarf lost, a caravan: heard anywhere, in the middle, the alarm ducking the rest', () => {
    const board = new SoundBoard(SOUNDS, () => 0.5, (id) => registry.table('creatures').index(id));
    const dwarf = registry.table('creatures').index('dwarf');
    board.onEvents([ev('AlertChanged', { from: 'calm', to: 'hearth' }), ev('CaravanArrived', { civ: 1 }), ev('CreatureDied', { species: dwarf, faction: 'fortress', tile: -1 })]);
    // A screen over the map: no view, and the moments still play.
    const cues = board.frame(0, readers(), null);
    expect(cues.map((c) => c.id)).toEqual(['alarm', 'caravan', 'toll']);
    expect(cues.every((c) => c.moment === true && c.pan === 0 && c.gain === 1)).toBe(true);
    expect(cues.filter((c) => c.duck === true).map((c) => c.id)).toEqual(['alarm', 'toll']);
    // A calm alert and another creature's death make none.
    board.onEvents([ev('AlertChanged', { to: 'calm' }), ev('CreatureDied', { species: dwarf + 1, tile: -1 })]);
    expect(board.frame(10, readers(), null)).toEqual([]);
  });

  it('a moment waits out its gap: a second raid soon after is not heard twice', () => {
    const board = new SoundBoard(SOUNDS, () => 0.5);
    const horn = SOUNDS.find((s) => s.id === 'war_horn') as SoundDef;
    board.onEvents([ev('RaidArrived', { partyId: 1 })]);
    expect(board.frame(0, readers(), VIEW).map((c) => c.id)).toContain('war_horn');
    board.onEvents([ev('RaidArrived', { partyId: 2 })]);
    expect(board.frame(horn.gapMs / 2000, readers(), VIEW).map((c) => c.id)).not.toContain('war_horn');
    board.onEvents([ev('RaidArrived', { partyId: 3 })]);
    expect(board.frame(horn.gapMs / 1000 + 1, readers(), VIEW).map((c) => c.id)).toContain('war_horn');
  });

  it('a dwarf crafting at a forge rings the anvil, not the plain craft tap', () => {
    const board = new SoundBoard(SOUNDS, () => 0);
    const r = readers();
    const ids: string[] = [];
    for (let k = 0; k < 40; k += 1) ids.push(...board.frame(k * 0.25, r, VIEW).map((c) => c.id));
    expect(ids).toContain('anvil');
    expect(ids).not.toContain('craft');
  });

  it('the interface sounds play on the cue bus, kept to their gap, and none while sounds are off', () => {
    const sounds = new Sounds(registry, () => 0.5);
    const out = new FakeOut();
    sounds.attach(() => out);
    const on = { sounds: true, soundVolume: 50 };
    sounds.ui('click', on);
    sounds.ui('click', on);
    out.now = 1;
    sounds.ui('toggle', on);
    sounds.ui('click', { sounds: false, soundVolume: 50 });
    expect(out.played).toEqual([{ id: 'click', bus: 'cue', gain: 1 }, { id: 'toggle', bus: 'cue', gain: 1 }]);
  });

  it('a moment over a screen plays on the cue bus and ducks the rest', () => {
    const sounds = new Sounds(registry, () => 0.5);
    const out = new FakeOut();
    sounds.attach(() => out);
    const heard = { readers: readers(), view: null };
    sounds.update(() => heard, { sounds: true, soundVolume: 50 });
    sounds.onEvents([ev('AlertChanged', { to: 'hearth' })]);
    out.now = 1;
    sounds.update(() => heard, { sounds: true, soundVolume: 50 });
    expect(out.played).toEqual([{ id: 'alarm', bus: 'cue', gain: 1 }]);
    expect(out.ducks).toEqual([AUDIO_DUCK_GAIN]);
  });
});

describe('t-audio the ambience', () => {
  const place = (over: Partial<AmbiencePlace>): AmbiencePlace => ({ outdoors: 1, cavern: false, magma: 0, season: 0, daylight: true, weather: 'clear', ...over });

  it('follows the place: birds on a spring day, rain in a storm, crickets on a summer night, drips in a cavern, magma deep', () => {
    expect(ambienceLevels(place({}))).toMatchObject({ birds: 1, rain: 0, cave: 0, night: 0 });
    expect(ambienceLevels(place({ weather: 'storm' }))).toMatchObject({ wind: 1, rain: 1, birds: 0 });
    expect(ambienceLevels(place({ season: 1, daylight: false }))).toMatchObject({ birds: 0, night: 1 });
    expect(ambienceLevels(place({ season: 3 })).birds).toBe(0);
    expect(ambienceLevels(place({ outdoors: 0, cavern: true, magma: 0.5 }))).toMatchObject({ wind: 0, birds: 0, cave: 1, magma: 0.5 });
  });

  it('crossfades its loops to the place and scatters the layer\'s cues; silent off or with no fortress', () => {
    let where: AmbiencePlace | null = place({});
    const ambience = new Ambience(registry, () => 0.5);
    const out = new FakeOut();
    ambience.attach(() => out);
    const on = { ambience: true, ambienceVolume: 50 };
    for (let k = 0; k <= 20; k += 1) { out.now = k; ambience.update(() => where, on); }
    expect(out.loops.get('wind')).toBeCloseTo(0.45 * AMBIENCE_LOOP_GAIN, 9);
    expect(out.played.some((p) => p.id === 'bird' && p.bus === 'ambience')).toBe(true);
    where = place({ outdoors: 0, cavern: true });
    out.now += 1;
    ambience.update(() => where, on);
    expect(out.loops.get('wind')).toBe(0);
    expect(out.loops.get('cave')).toBeCloseTo(AMBIENCE_LOOP_GAIN, 9);
    where = null;
    out.now += 1;
    ambience.update(() => where, on);
    expect([...out.loops.values()].every((gain) => gain === 0)).toBe(true);
    expect(AMBIENCE_FADE_S).toBeGreaterThan(0);
  });

  it('a loop runs its end into its start, the same every render', () => {
    for (const loop of AMBIENCE_LOOPS) {
      const a = renderLoop(loop, 8000, 8);
      expect(a, loop).toEqual(renderLoop(loop, 8000, 8));
      // The step from the last sample to the first is no bigger than the loop's own steps.
      let step = 0;
      for (let k = 1; k < a.length; k += 1) step = Math.max(step, Math.abs((a[k] ?? 0) - (a[k - 1] ?? 0)));
      expect(Math.abs((a[0] ?? 0) - (a[a.length - 1] ?? 0)), loop).toBeLessThanOrEqual(step);
    }
  });
});

describe('t-audio the mix and the settings', () => {
  const make = (store: SettingsStore): Game => new Game({ canvas: new MockCanvas(), seed: 't-audio', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: store, musicRandom: () => 0.5 });

  it('Master volume, Mute all and the ambience are saved with the settings; muted, every part hears itself off', async () => {
    expect(readSettings({})).toMatchObject({ masterVolume: 80, mute: false, ambience: true, ambienceVolume: 50 });
    expect(readSettings({ masterVolume: 33, mute: 'yes' })).toMatchObject({ masterVolume: 80, mute: false });
    const store = new SettingsStore(new MemoryStorage());
    const first = make(store);
    first.changeSettings({ masterVolume: 60, mute: true, ambienceVolume: 30, ambience: false });
    expect(first.heardSettings).toMatchObject({ music: false, sounds: false, ambience: false });
    await first.settled();
    const second = make(store);
    await second.loadSettings();
    expect(second.userSettings).toMatchObject({ masterVolume: 60, mute: true, ambienceVolume: 30, ambience: false, music: true, sounds: true });
    const out = new FakeOut();
    second.attachAudio(() => out as never);
    second.updateMix();
    expect(out.master.at(-1)).toBe(0);
    second.toggleMute();
    second.updateMix();
    expect(out.master.at(-1)).toBeCloseTo(0.36, 9);
  });

  it('nothing plays without an output, and a fortress with audio on keeps the same world hash', async () => {
    const quiet = make(new SettingsStore(new MemoryStorage()));
    const loud = make(new SettingsStore(new MemoryStorage()));
    const out = new FakeOut();
    loud.attachAudio(() => out as never);
    await quiet.start({ embark: 'default' });
    await loud.start({ embark: 'default' });
    for (let k = 0; k < 30; k += 1) {
      for (const g of [quiet, loud]) {
        g.host.step(10);
        g.updateMix();
        g.updateMusic();
        g.updateSounds();
        g.updateAmbience();
      }
      out.now += 0.5;
    }
    expect(quiet.ambience.levels).toEqual(SILENT);
    expect(out.loops.size).toBeGreaterThan(0);
    expect(loud.host.headless.hash()).toBe(quiet.host.headless.hash());
  });
});
