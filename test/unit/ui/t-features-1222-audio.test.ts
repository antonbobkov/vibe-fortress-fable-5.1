/**
 * The 2026-12-22 features check, audio (26 Audio): every sound row's `event:`, `moment:` and `done:`
 * trigger names an event (or a job type) the game has and plays its row when that event comes;
 * every audio setting is kept by the settings store; and no part of audio touches the world: the
 * mix, music, sounds and ambience updated with no tick between leave the world hash and its streams
 * as they were and submit no command, and a fortress played a day with audio off, on, muted and at
 * other volumes keeps one world hash.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { SOUND_TRIGGER, soundConditions, type SoundDef } from '@content/schema';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { SoundBoard, type SoundView } from '@ui/sounds';
import { DEFAULT_USER_SETTINGS, readSettings, type UserSettings } from '@ui/settings';
import { EVENT_TYPES } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

const registry = loadContent();
const table = registry.table<SoundDef>('sounds');
const SOUNDS = table.ids().map((id) => table.byId(id) as SoundDef);
const VIEW: SoundView = { centre: { x: 50, y: 50, z: 20 }, box: { x0: 30, y0: 30, x1: 70, y1: 70 } };
const W = 100;
const H = 100;
const CENTRE = (20 * H + 50) * W + 50;

function readers(): ReaderSet {
  let tick = 0;
  return {
    map: { w: W, h: H, d: 40, index: (x: number, y: number, z: number) => (z * H + y) * W + x, unpack: (i: number) => ({ x: i % W, y: Math.floor(i / W) % H, z: Math.floor(i / (W * H)) }), fluidAt: () => 0 },
    entities: { get: (id: number, component: unknown) => (component === C.Position && id === 7 ? { x: 50, y: 50, z: 20 } : undefined), kind: () => 'creature' },
    calendar: { get tick() { tick += 1; return tick; } },
    has: () => false,
    of: () => undefined,
  } as unknown as ReaderSet;
}

/** Every trigger of every row: `[row, kind, event or job, the entry]`. */
function triggers(): [SoundDef, string, string, string][] {
  const out: [SoundDef, string, string, string][] = [];
  for (const def of SOUNDS) {
    for (const entry of def.plays) {
      const m = SOUND_TRIGGER.exec(entry);
      if (m === null) continue;
      if (m[1] === 'done' && m[2] !== undefined) out.push([def, 'done', m[2], entry]);
      else if (m[4] !== undefined && m[5] !== undefined) out.push([def, m[4], m[5], entry]);
    }
  }
  return out;
}

class FakeOut {
  now = 0;
  played: string[] = [];
  loops = new Map<string, number>();
  begin(): { play: () => void; fadeOut: () => void } { return { play: () => undefined, fadeOut: () => undefined }; }
  setVolume(): void {}
  setAudible(): void {}
  setSoundVolume(): void {}
  setSoundAudible(): void {}
  setAmbienceVolume(): void {}
  setAmbienceAudible(): void {}
  setMasterVolume(): void {}
  duck(): void {}
  playSound(id: string): void { this.played.push(id); }
  playCue(id: string): void { this.played.push(id); }
  playAmbient(id: string): void { this.played.push(id); }
  setLoop(id: string, _r: unknown, gain: number): void { this.loops.set(id, gain); }
}

describe('the 2026-12-22 features check: sounds fire for their events', () => {
  it('every event, moment and done trigger names an event or job the game has, and plays its row', () => {
    const events = new Set<string>(EVENT_TYPES);
    const jobs = registry.table('jobTypes');
    const all = triggers();
    expect(all.length).toBeGreaterThan(20);
    for (const [def, kind, name, entry] of all) {
      if (kind === 'done') {
        expect(jobs.index(name), `${def.id}: done:${name} is a job type`).toBeGreaterThanOrEqual(0);
        continue;
      }
      expect(events.has(name), `${def.id}: ${kind}:${name} is an event`).toBe(true);
      const board = new SoundBoard(SOUNDS, () => 0.5, (id) => registry.table('creatures').index(id));
      const fields: Record<string, unknown> = { tile: CENTRE };
      for (const { field, not, value } of soundConditions(entry)) {
        // A party's return has no `came`: it is told by who was sent and who is home.
        if (field === 'came') Object.assign(fields, { sent: 2, home: not ? [7] : [7, 8] });
        else fields[field] = not ? '' : field === 'species' ? registry.table('creatures').index(value) : value;
      }
      board.onEvents([{ type: name, ...fields } as GameEvent]);
      const cues = board.frame(0, readers(), kind === 'moment' ? null : VIEW);
      expect(cues.map((c) => c.id), `${def.id} plays on ${entry}`).toContain(def.id);
    }
  });
});

describe('the 2026-12-22 features check: the audio settings are kept', () => {
  const AUDIO: Partial<UserSettings> = { music: false, musicVolume: 30, sounds: false, soundVolume: 70, masterVolume: 40, mute: true, ambience: false, ambienceVolume: 90 };
  const make = (store: SettingsStore): Game => new Game({ canvas: new MockCanvas(), seed: 'features-1222-audio', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: store, musicRandom: () => 0.5 });

  it('every volume and on/off survives a reload; a value off the steps reads as its default', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const first = make(store);
    first.changeSettings(AUDIO);
    await first.settled();
    const second = make(store);
    await second.loadSettings();
    expect(second.userSettings).toMatchObject(AUDIO);
    const bad = readSettings({ musicVolume: 35, soundVolume: -10, masterVolume: 110, ambienceVolume: 'loud', mute: 1, ambience: null });
    for (const key of ['musicVolume', 'soundVolume', 'masterVolume', 'ambienceVolume', 'mute', 'ambience'] as const) expect(bad[key], key).toBe(DEFAULT_USER_SETTINGS[key]);
  });
});

describe('the 2026-12-22 features check: audio never touches the world', () => {
  const make = (): Game => new Game({ canvas: new MockCanvas(), seed: 'features-1222-audio-world', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()), musicRandom: () => 0.5 });
  const update = (g: Game): void => {
    g.updateMix();
    g.updateMusic();
    g.updateSounds();
    g.updateAmbience();
  };

  it('updating every part of audio leaves the hash, the streams and the commands as they were', async () => {
    const g = make();
    const out = new FakeOut();
    g.attachAudio(() => out as never);
    await g.start({ embark: 'default' });
    g.host.step(200);
    const world = g.host.headless.world;
    let commands = 0;
    const apply = world.applyCommand.bind(world);
    const submit = world.submit.bind(world);
    world.applyCommand = (c) => { commands += 1; return apply(c); };
    world.submit = (c) => { commands += 1; submit(c); };
    const before = g.host.headless.hash();
    for (let k = 0; k < 40; k += 1) {
      update(g);
      out.now += 0.5;
      if (k === 10) g.toggleMute();
      if (k === 20) g.toggleMute();
      if (k === 30) g.changeSettings({ masterVolume: 30, soundVolume: 100, ambienceVolume: 20 });
    }
    expect(g.host.headless.hash()).toBe(before);
    expect(commands).toBe(0);
  });

  it('a fortress played a day keeps one world hash with audio off, on, muted and at other volumes', async () => {
    const quiet = make();
    const loud = make();
    const muted = make();
    const soft = make();
    const outs = [new FakeOut(), new FakeOut(), new FakeOut()];
    loud.attachAudio(() => outs[0] as never);
    muted.attachAudio(() => outs[1] as never);
    soft.attachAudio(() => outs[2] as never);
    muted.changeSettings({ mute: true });
    soft.changeSettings({ masterVolume: 20, musicVolume: 10, soundVolume: 100, ambienceVolume: 0 });
    const games = [quiet, loud, muted, soft];
    for (const g of games) await g.start({ embark: 'default' });
    for (let k = 0; k < 120; k += 1) {
      for (const g of games) {
        g.host.step(10);
        update(g);
      }
      for (const o of outs) o.now += 0.5;
    }
    expect(outs[0]!.played.length + outs[0]!.loops.size).toBeGreaterThan(0);
    expect(outs[1]!.played).toEqual([]);
    const hash = quiet.host.headless.hash();
    for (const g of games) expect(g.host.headless.hash()).toBe(hash);
  });
});
