/**
 * T-1788 (26 Audio, sounds.md): what came into the game in December is heard: a party's horn by who comes home,
 * the knock, the growl, the bones, the pen of a tale; a fall, a fire, the feast and the lingering dead by how near
 * the view is; the hush of a mist night. And what must not be heard is not: a thief's coming, a foe that hides.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { SOUND_TRIGGER, soundConditions, type SoundDef } from '@content/schema';
import { SOUND_ATTACK_S, renderSound } from '@platform/sound-synth';
import { renderLoop } from '@platform/ambience-synth';
import { SoundBoard, Sounds, type SoundView } from '@ui/sounds';
import { Ambience, ambienceLevels, nearOf, placeOfView, type AmbiencePlace, type NearLayer } from '@ui/ambience';
import { AMBIENCE_FEAST_LAST_HOURS, AMBIENCE_MIST_HUSH, AMBIENCE_NEAR_LEVELS, AMBIENCE_NEAR_TILES, SOUND_MAX_S } from '@ui/constants';
import { EVENT_FIELDS, type EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';

const registry = loadContent();
const table = registry.table<SoundDef>('sounds');
const SOUNDS = table.ids().map((id) => table.byId(id) as SoundDef);
const creatures = registry.table('creatures');
const NEW = ['horn_out', 'horn_home', 'horn_thin', 'knock', 'growl', 'bones', 'quill', 'clink', 'ghost'];
const W = 200;
const H = 100;
const at = (x: number, y: number, z: number): number => (z * H + y) * W + x;
const VIEW: SoundView = { centre: { x: 50, y: 50, z: 20 }, box: { x0: 30, y0: 30, x1: 70, y1: 70 } };
const ev = (type: string, fields: Record<string, unknown> = {}): GameEvent => ({ type, tile: at(50, 50, 20), id: 7, ...fields }) as GameEvent;

interface Scene {
  readonly systems?: Record<string, unknown>;
  readonly components?: (id: number, component: unknown) => unknown;
  readonly tick?: number;
  readonly undiscovered?: boolean;
}

function readers(scene: Scene = {}): ReaderSet {
  const systems = scene.systems ?? {};
  return {
    map: { w: W, h: H, d: 40, index: at, unpack: (i: number) => ({ x: i % W, y: Math.floor(i / W) % H, z: Math.floor(i / (W * H)) }), fluidAt: () => 0,
      flagsAt: () => (scene.undiscovered === true ? 0 : TileFlag.Discovered), isOutdoor: () => false },
    entities: { get: (id: number, component: unknown) => scene.components?.(id, component) ?? (component === C.Position && id === 7 ? { x: 50, y: 50, z: 20 } : undefined), kind: () => 'creature' },
    calendar: { tick: scene.tick ?? 1, season: 2, isDaylight: false },
    has: (id: string) => id in systems,
    of: (id: string) => systems[id],
  } as unknown as ReaderSet;
}

/** The sounds one event makes, on a board that has been silent so far. */
function heard(event: GameEvent, r = readers()): string[] {
  const board = new SoundBoard(SOUNDS, () => 0.5, (id) => creatures.index(id));
  board.onEvents([event]);
  return board.frame(0, r, VIEW).map((c) => c.id);
}

describe('T-1788: what is heard of the new things', () => {
  it('every condition and place of a trigger names a field its event has', () => {
    let checked = 0;
    for (const def of SOUNDS) for (const entry of def.plays) {
      const m = SOUND_TRIGGER.exec(entry);
      if (m?.[5] === undefined) continue;
      const fields = EVENT_FIELDS[m[5] as EventType].replace(/\(.*?\)/g, '').split(/[^A-Za-z]+/);
      for (const { field } of soundConditions(entry)) {
        checked += 1;
        if (field !== 'came') expect(fields, `${def.id}: ${entry}`).toContain(field);
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('a horn as a party leaves, a full one when all are home, a thin one when not', () => {
    expect(heard(ev('SortieLeft'))).toEqual(['horn_out']);
    expect(heard(ev('SortieReturned', { home: [1, 2, 3], sent: 3 }))).toEqual(['horn_home']);
    expect(heard(ev('SortieReturned', { home: [1, 2], sent: 3 }))).toEqual(['horn_thin']);
    expect(heard(ev('SortieLost'))).toEqual(['toll']);
  });

  it('the bell tolls for the hall\'s own who die here, not for a merchant, nor for those the horn has told of', () => {
    const dwarf = { species: creatures.index('dwarf'), tile: -1, id: 0 };
    expect(heard(ev('CreatureDied', { ...dwarf, faction: 'fortress', cause: 'wounds' }))).toEqual(['toll']);
    expect(heard(ev('CreatureDied', { ...dwarf, faction: 'trader:karrdwen', cause: 'wounds' }))).toEqual([]);
    expect(heard(ev('CreatureDied', { ...dwarf, faction: 'fortress', cause: 'abroad' }))).toEqual([]);
  });

  it('a thief\'s coming is not blown on a horn, a beast\'s is a growl; a foe that hides makes no cry', () => {
    expect(heard(ev('RaidArrived', { kind: 'raid' }))).toEqual(['war_horn']);
    expect(heard(ev('RaidArrived', { kind: 'thief' }))).toEqual([]);
    expect(heard(ev('ThreatWarning', { kind: 'raid' }))).toEqual(['distant_horn']);
    expect(heard(ev('ThreatWarning', { kind: 'beast' }))).toEqual(['growl']);
    const hides = (spotted: boolean): ReaderSet => readers({ systems: { '18': { isStealthed: () => true, isSpotted: () => spotted } } });
    expect(heard(ev('HostileSpawned'))).toEqual(['cry']);
    expect(heard(ev('HostileSpawned'), hides(false))).toEqual([]);
    expect(heard(ev('HostileSpawned'), hides(true))).toEqual(['cry']);
  });

  it('the growl is for what can walk in, not for what was seen through a breach', () => {
    expect(heard(ev('CavernBreached', { open: true }))).toEqual(['growl']);
    expect(heard(ev('CavernBreached', { open: false }))).toEqual([]);
    for (const how of ['way', 'woke', 'came']) expect(heard(ev('MonsterSpawned', { how })), how).toEqual(['growl']);
    expect(heard(ev('MonsterSpawned', { how: 'breach' }))).toEqual([]);
  });

  it('someone at a door knocks; bones get up, once in a long while; a mechanism creaks and a blast trap does not', () => {
    expect(heard(ev('TravellerOffered'))).toEqual(['knock']);
    expect(heard(ev('RaidersOffer'))).toEqual(['knock']);
    expect(heard(ev('GuestCame', { kind: 'kin' }))).toEqual(['knock']);
    expect(heard(ev('MechanismToggled', { newState: 'open' }))).toEqual(['engine_set']);
    expect(heard(ev('MechanismToggled', { newState: 'fired' }))).toEqual([]);
    const board = new SoundBoard(SOUNDS, () => 0.5);
    let nights = 0;
    // A season of nights on an old battlefield, a minute each.
    for (let night = 0; night < 28; night += 1) {
      board.onEvents([ev('RestlessRose', { count: 4 })]);
      nights += board.frame(night * 60, readers(), null).length;
    }
    expect(nights).toBeLessThanOrEqual(10);
  });

  it('water in a fall does not bubble beside the fall\'s own sound', () => {
    const wet = (falls: boolean): string[] => {
      const r = readers({ systems: { '04': { inFall: () => falls } } });
      Object.assign(r.map, { fluidAt: () => 3 });
      const chunk = 20 * Math.ceil(W / 16) * Math.ceil(H / 16) + 3 * Math.ceil(W / 16) + 3;
      return heard({ type: 'FluidsChanged', chunks: [chunk] } as unknown as GameEvent, r);
    };
    expect(wet(false)).toEqual(['water']);
    expect(wet(true)).toEqual([]);
  });

  it('the pen rests between two lines', () => {
    const played: string[] = [];
    const out = { now: 0, setSoundAudible: () => undefined, setSoundVolume: () => undefined, playSound: () => undefined, playCue: (id: string) => played.push(id) };
    const sounds = new Sounds(registry, () => 0.5);
    sounds.attach(() => out as never);
    for (let k = 0; k < 10; k += 1) { out.now = k; sounds.ui('quill', { sounds: true, soundVolume: 50 }); }
    expect(played).toEqual(['quill', 'quill', 'quill', 'quill']);
  });
});

describe('T-1788: things with a place', () => {
  const near = (scene: Scene, view = VIEW): Partial<Record<NearLayer, { level: number; pan: number }>> => placeOfView(readers(scene), view.centre, view.box, view.across).near ?? {};
  const fall = (x: number, z = 20): Scene => ({ systems: { '04': { mistyTiles: () => [at(x, 50, z)] } } });

  it('a fall is heard before it is seen, louder as the view comes nearer, from its side; not one nobody has found', () => {
    const levels = [100, 90, 80, 70, 60, 50].map((x) => near(fall(x)).fall?.level ?? -1);
    expect(levels[0]).toBe(0);
    for (let k = 1; k < levels.length; k += 1) expect(levels[k], `${k}`).toBeGreaterThan(levels[k - 1] as number);
    expect(levels.at(-1)).toBe(1);
    expect(near(fall(66)).fall?.pan).toBeGreaterThan(0);
    expect(near(fall(34)).fall?.pan).toBeLessThan(0);
    expect(near(fall(50, 22)).fall?.level).toBeLessThan(1);
    expect(near({ ...fall(50), undiscovered: true }).fall?.level).toBe(0);
    expect(nearOf({ x: 70 + AMBIENCE_NEAR_TILES, y: 50, z: 20 }, VIEW).level).toBe(0);
    expect(nearOf({ x: 50, y: 50, z: 21 + AMBIENCE_NEAR_LEVELS }, VIEW).level).toBe(0);
  });

  it('the feast grows with its guests, dies away over the last hours and is over with the evening', () => {
    const until = 1000;
    const feast = (guests: number, tick: number): number => near({
      tick,
      systems: { '10': { lingerers: () => [], feasting: () => (guests === 0 ? null : { until, guests: Array.from({ length: guests }, () => 7) }) } },
    }).feast?.level ?? -1;
    const early = until - (AMBIENCE_FEAST_LAST_HOURS + 1) * TICKS_PER_HOUR;
    expect(feast(0, early)).toBe(0);
    expect(feast(2, early)).toBeGreaterThan(0);
    expect(feast(8, early)).toBeGreaterThan(feast(2, early));
    expect(feast(40, early)).toBe(1);
    expect(feast(40, until - TICKS_PER_HOUR)).toBeLessThan(feast(40, early));
    expect(feast(40, until)).toBeGreaterThan(0);
  });

  it('one of the dead is near by night: more so while nobody has seen it; by day it stands nowhere', () => {
    const ghost = (seen: boolean, night: boolean): number => near({
      systems: { '10': { lingerers: () => [9], feasting: () => null } },
      components: (id, component) => (id !== 9 ? undefined : component === C.Position && night ? { x: 74, y: 50, z: 20 } : component === C.Lingering ? (seen ? { seen: true } : {}) : undefined),
    }).ghost?.level ?? -1;
    expect(ghost(false, false)).toBe(0);
    expect(ghost(true, true)).toBeGreaterThan(0);
    expect(ghost(false, true)).toBeGreaterThan(ghost(true, true));
  });

  it('a pyre burns loudly alone, a single tile on fire softly', () => {
    const pyre: Scene = { systems: { '14': { pyresBurning: () => [5] } }, components: (id, component) => (id === 5 && component === C.Building ? { origin: at(50, 50, 20) } : undefined) };
    expect(near(pyre).fire?.level).toBe(1);
    const burning = near({ systems: { '05': { burningTiles: () => [at(50, 50, 20)] } } }).fire?.level ?? -1;
    expect(burning).toBeGreaterThan(0);
    expect(burning).toBeLessThan(0.5);
  });

  it('a mist night hushes the air and leaves the caves as they are', () => {
    const night: AmbiencePlace = { outdoors: 0.5, cavern: true, magma: 0, season: 1, daylight: false, weather: 'clear' };
    const clear = ambienceLevels(night);
    const mist = ambienceLevels({ ...night, mist: true });
    for (const layer of ['wind', 'night'] as const) expect(mist[layer], layer).toBeCloseTo(clear[layer] * AMBIENCE_MIST_HUSH, 9);
    expect(mist.cave).toBe(clear.cave);
  });

  it('its loop goes to its side, and its cues come from there', () => {
    const loops = new Map<string, number>();
    const pans: number[] = [];
    const out = { now: 0, setAmbienceAudible: () => undefined, setAmbienceVolume: () => undefined,
      setLoop: (id: string, _r: unknown, gain: number, _f: number, pan: number) => { if (gain > 0) loops.set(id, pan); }, playAmbient: (_id: string, _r: unknown, _g: number, pan: number) => pans.push(pan) };
    const ambience = new Ambience(registry, () => 0.5);
    ambience.attach(() => out as never);
    const place: AmbiencePlace = { outdoors: 0, cavern: false, magma: 0, season: 3, daylight: false, weather: 'clear', near: { feast: { level: 1, pan: -0.4 }, ghost: { level: 1, pan: -0.4 } } };
    for (let k = 0; k < 40; k += 1) { out.now = k / 2; ambience.update(() => place, { ambience: true, ambienceVolume: 50 }); }
    expect(loops.get('feast')).toBe(-0.4);
    expect(loops.get('cave')).toBe(0);
    expect(pans.filter((p) => p === -0.4).length).toBeGreaterThan(3);
  });
});

describe('T-1788: how the new sounds are made', () => {
  it('a slow strike rises slowly, a step moves its pitch, and a sound cut at the longest sample fades out', () => {
    const horn = SOUNDS.find((s) => s.id === 'horn_out') as SoundDef;
    const rate = 16000;
    const peakIn = (a: Float32Array, from: number, to: number): number => a.slice(Math.round(from * rate), Math.round(to * rate)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const slow = renderSound(horn, rate, SOUND_MAX_S);
    const { attackMs: _a, ...quick } = horn;
    expect(peakIn(slow, 0, 0.01)).toBeLessThan(peakIn(renderSound(quick, rate, SOUND_MAX_S), 0, 0.01) / 4);
    expect(SOUND_ATTACK_S).toBeLessThan(0.01);
    const { steps: _s, ...level } = horn;
    expect(Array.from(renderSound(level, rate, SOUND_MAX_S).slice(rate / 2, rate / 2 + 50))).not.toEqual(Array.from(slow.slice(rate / 2, rate / 2 + 50)));
    const toll = renderSound(SOUNDS.find((s) => s.id === 'toll') as SoundDef, rate, SOUND_MAX_S);
    expect(peakIn(toll, SOUND_MAX_S - 0.02, SOUND_MAX_S)).toBeLessThan(0.02);
  });

  it('none is louder than the old sounds of its kind', () => {
    const loudest = Math.max(...['war_horn', 'alarm', 'roar'].map((id) => SOUNDS.find((s) => s.id === id)?.levelPercent ?? 0));
    for (const id of NEW) expect(SOUNDS.find((s) => s.id === id)?.levelPercent, id).toBeLessThan(loudest);
    const rms = (a: Float32Array): number => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    const wind = rms(renderLoop('wind', 16000, 8));
    for (const loop of ['fall', 'fire', 'feast'] as const) expect(rms(renderLoop(loop, 16000, 8)) / wind, loop).toBeLessThan(1.3);
  });
});
