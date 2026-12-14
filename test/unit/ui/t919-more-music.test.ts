/**
 * T-919: more music (03-content/music.md, 24 § Music). The new tunes and instruments, and the two
 * moments the director answers: a `victory` piece when the danger ends with a siege beaten, and a
 * `lament` as the next fortress piece after a dwarf's death. The music reads events only, so a
 * world runs the same with it as without it.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { parseScore, type InstrumentDef, type TuneDef } from '@content/schema';
import type { SynthNote, SynthOut, SynthPiece } from '@platform/audio';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { Music, MusicDirector, NO_MOMENTS, NO_PLACE, TenseWatch, arrange, type MusicMoments, type TuneLength } from '@ui/music';
import { MUSIC_CHANGE_GAP_S, MUSIC_SILENCE_MAX_S, MUSIC_SILENCE_MIN_S } from '@ui/constants';
import { DEFAULT_USER_SETTINGS } from '@ui/settings';
import type { GameEvent } from '@core/events';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

const registry = loadContent();
const DWARF = registry.table('creatures').index('dwarf');
const ev = (type: string, fields: Record<string, unknown> = {}): GameEvent => ({ type, ...fields }) as GameEvent;

const NEW_TUNES = [
  'songs_under_stone', 'pick_and_hammer', 'stone_haulers', 'ale_kettle_jig', 'glowmoss', 'lamps_of_home',
  'drums_at_the_gate', 'hold_the_breach', 'the_gate_holds', 'the_empty_seat',
];

describe('T-919 the new tunes and instruments', () => {
  const tunes = registry.table<TuneDef>('tunes');
  const instruments = registry.table<InstrumentDef>('instruments');
  const seconds = (tune: TuneDef): number => ((parseScore(tune.voices[0]?.notes ?? '') as { steps: number }).steps * 60) / tune.tempo;

  it('every role has a tune, and the menu, the fortress and danger have several', () => {
    const rows = tunes.ids().map((id) => tunes.byId(id) as TuneDef);
    const count = (role: TuneDef['role']): number => rows.filter((t) => t.role === role).length;
    expect(count('menu')).toBeGreaterThanOrEqual(2);
    expect(count('fortress')).toBeGreaterThanOrEqual(9);
    expect(count('tense')).toBeGreaterThanOrEqual(3);
    expect(count('victory')).toBeGreaterThanOrEqual(1);
    expect(count('lament')).toBeGreaterThanOrEqual(1);
  });

  it('each new tune is original, of one length in every voice, a minute or more (the victory a short call), and in a mode of its own', () => {
    const modes = new Set<string>();
    for (const id of NEW_TUNES) {
      const tune = tunes.byId(id) as TuneDef;
      expect(tune, id).toBeDefined();
      expect(tune.source).toBe('original');
      const lengths = new Set(tune.voices.map((v) => (parseScore(v.notes) as { steps: number }).steps));
      expect(lengths.size, id).toBe(1);
      if (tune.role === 'victory') expect(seconds(tune)).toBeLessThanOrEqual(30);
      else {
        expect(seconds(tune), id).toBeGreaterThanOrEqual(60);
        expect(seconds(tune), id).toBeLessThanOrEqual(180);
      }
      modes.add(`${tune.mode} ${tune.tempo}`);
    }
    expect(modes.size).toBe(NEW_TUNES.length);
  });

  it('the new instruments are gentle: a sawtooth filtered at 2000 Hz or below', () => {
    for (const id of ['fiddle', 'viol', 'tabor']) {
      const row = instruments.byId(id) as InstrumentDef;
      expect(row, id).toBeDefined();
      if (row.wave === 'sawtooth') expect(row.filterHz).toBeLessThanOrEqual(2000);
      expect(row.levelPercent).toBeLessThanOrEqual(60);
    }
  });
});

describe('T-919 the moments the music hears', () => {
  it('a siege beaten, a siege that got away, a raid that is no siege', () => {
    const watch = new TenseWatch(DWARF);
    expect(watch.take()).toEqual(NO_MOMENTS);
    watch.onEvents([ev('RaidArrived', { partyId: 4, kind: 'siege' }), ev('RaidArrived', { partyId: 5, kind: 'raid' })]);
    watch.onEvents([ev('RaidEnded', { partyId: 5, outcome: 'repelled' })]);
    expect(watch.take().beaten).toBeNull();
    watch.onEvents([ev('RaidEnded', { partyId: 4, outcome: 'wiped' })]);
    expect(watch.take()).toEqual({ beaten: true, died: false });
    expect(watch.take()).toEqual(NO_MOMENTS);
    watch.onEvents([ev('RaidArrived', { partyId: 6, kind: 'siege' }), ev('RaidArrived', { partyId: 7, kind: 'siege' })]);
    watch.onEvents([ev('RaidEnded', { partyId: 6, outcome: 'repelled' }), ev('RaidEnded', { partyId: 7, outcome: 'looted' })]);
    // The last siege to end is the one that counts.
    expect(watch.take().beaten).toBe(false);
  });

  it('a dwarf of the fortress dying, and not an animal of the fortress or a foe', () => {
    const watch = new TenseWatch(DWARF);
    const goat = registry.table('creatures').ids().map((id) => registry.table('creatures').index(id)).find((i) => i !== DWARF) as number;
    watch.onEvents([ev('CreatureDied', { faction: 'fortress', species: goat }), ev('CreatureDied', { faction: 'hostile', species: DWARF })]);
    expect(watch.take().died).toBe(false);
    watch.onEvents([ev('CreatureDied', { faction: 'fortress', species: DWARF })]);
    expect(watch.take().died).toBe(true);
    watch.onEvents([ev('CreatureDied', { faction: 'fortress', species: DWARF })]);
    watch.reset();
    expect(watch.take()).toEqual(NO_MOMENTS);
  });
});

describe('T-919 the director: victory and lament', () => {
  const tunes: TuneLength[] = [
    { id: 'f1', role: 'fortress', seconds: 60 },
    { id: 'f2', role: 'fortress', seconds: 60 },
    { id: 't', role: 'tense', seconds: 20 },
    { id: 'v', role: 'victory', seconds: 15 },
    { id: 'l', role: 'lament', seconds: 40 },
  ];
  const beaten: MusicMoments = { beaten: true, died: false };
  const died: MusicMoments = { beaten: null, died: true };

  /** A director in a siege: the tense piece playing from MUSIC_CHANGE_GAP_S. */
  function underSiege(): MusicDirector {
    const d = new MusicDirector(tunes, () => 0);
    d.update(0, 'tense');
    expect(d.update(MUSIC_CHANGE_GAP_S, 'tense')).toEqual({ kind: 'play', tune: 't' });
    return d;
  }

  it('a siege beaten: the victory after the change gap, then a whole silence, then the fortress pieces', () => {
    const d = underSiege();
    expect(d.update(10, 'fortress', beaten)).toEqual({ kind: 'stop' });
    expect(d.update(10 + MUSIC_CHANGE_GAP_S - 0.1, 'fortress')).toBeNull();
    expect(d.update(10 + MUSIC_CHANGE_GAP_S, 'fortress')).toEqual({ kind: 'play', tune: 'v' });
    const over = 10 + MUSIC_CHANGE_GAP_S + 15;
    expect(d.update(over, 'fortress')).toBeNull();
    expect(d.update(over + MUSIC_SILENCE_MIN_S - 1, 'fortress')).toBeNull();
    expect(d.update(over + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'f1' });
  });

  it('a siege that got away: no victory, the fortress pieces after a whole silence', () => {
    const d = underSiege();
    expect(d.update(10, 'fortress', { beaten: false, died: false })).toEqual({ kind: 'stop' });
    expect(d.update(10 + MUSIC_CHANGE_GAP_S, 'fortress')).toBeNull();
    expect(d.update(10 + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'f1' });
  });

  it('the victory waits for the danger to end, and is let go when the music is off then', () => {
    const d = underSiege();
    // The siege is beaten while the hearth alert still stands: still tense.
    expect(d.update(10, 'tense', beaten)).toBeNull();
    expect(d.update(50, 'fortress')).toEqual({ kind: 'stop' });
    expect(d.update(50 + MUSIC_CHANGE_GAP_S, 'fortress')).toEqual({ kind: 'play', tune: 'v' });
    const e = underSiege();
    expect(e.update(10, null, beaten)).toEqual({ kind: 'stop' });
    expect(e.update(20, 'fortress')).toBeNull();
    expect(e.update(20 + MUSIC_CHANGE_GAP_S, 'fortress')).toEqual({ kind: 'play', tune: 'f1' });
  });

  it('a death: the playing piece goes on, the next fortress piece is the lament, then the round goes on', () => {
    const d = new MusicDirector(tunes, () => 0);
    d.update(0, 'fortress');
    expect(d.update(MUSIC_CHANGE_GAP_S, 'fortress')).toEqual({ kind: 'play', tune: 'f1' });
    expect(d.update(20, 'fortress', died)).toBeNull();
    expect(d.update(30, 'fortress', died)).toBeNull();
    expect(d.current).toBe('f1');
    const end = MUSIC_CHANGE_GAP_S + 60;
    expect(d.update(end, 'fortress')).toBeNull();
    expect(d.update(end + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'l' });
    // Two deaths, one lament; then the fortress piece whose turn it was.
    const after = end + MUSIC_SILENCE_MIN_S + 40;
    expect(d.update(after, 'fortress')).toBeNull();
    expect(d.update(after + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'f2' });
  });

  it('play-test 9: a death heard during the lament owes it again, but a fortress piece comes between', () => {
    const d = new MusicDirector(tunes, () => 0);
    d.update(0, 'fortress', died);
    expect(d.update(MUSIC_CHANGE_GAP_S, 'fortress')).toEqual({ kind: 'play', tune: 'l' });
    // Another dwarf dies while the lament plays (a fortress losing dwarves often, as the reference fortress at 4x).
    expect(d.update(20, 'fortress', died)).toBeNull();
    const end = MUSIC_CHANGE_GAP_S + 40;
    expect(d.update(end, 'fortress')).toBeNull();
    expect(d.update(end + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'f1' });
    const after = end + MUSIC_SILENCE_MIN_S + 60;
    expect(d.update(after, 'fortress')).toBeNull();
    expect(d.update(after + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'l' });
  });

  it('deaths in a siege that is beaten: the victory first, the lament after the silence', () => {
    const d = underSiege();
    expect(d.update(8, 'tense', died)).toBeNull();
    expect(d.update(10, 'fortress', beaten)).toEqual({ kind: 'stop' });
    expect(d.update(10 + MUSIC_CHANGE_GAP_S, 'fortress')).toEqual({ kind: 'play', tune: 'v' });
    const over = 10 + MUSIC_CHANGE_GAP_S + 15;
    expect(d.update(over, 'fortress')).toBeNull();
    expect(d.update(over + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'l' });
  });

  it('forget: a new fortress owes nothing', () => {
    const d = underSiege();
    d.update(5, 'tense', { beaten: true, died: true });
    d.forget();
    expect(d.update(10, 'fortress')).toEqual({ kind: 'stop' });
    expect(d.update(10 + MUSIC_SILENCE_MIN_S, 'fortress')).toEqual({ kind: 'play', tune: 'f1' });
  });
});

/** A synthesizer that counts what it is asked to play, on a clock the test moves. */
class FakeSynth implements SynthOut {
  now = 0;
  readonly played: SynthNote[] = [];
  begin(): SynthPiece {
    return { play: (note) => { this.played.push(note); }, fadeOut: () => undefined };
  }
  setVolume(): void {}
  setAudible(): void {}
}

describe('T-919 the music end to end', () => {
  const settings = { ...DEFAULT_USER_SETTINGS, music: true, musicVolume: 50 };
  const role = (id: string | null): string | undefined => registry.table<TuneDef>('tunes').byId(id ?? '')?.role;

  it('a dwarf dies in a running fortress: the next piece is the lament; a siege beaten plays the victory', () => {
    const music = new Music(registry, () => 0);
    const synth = new FakeSynth();
    music.attach(() => synth);
    music.update('fortress', settings);
    synth.now = MUSIC_CHANGE_GAP_S;
    music.update('fortress', settings);
    expect(role(music.current)).toBe('fortress');
    music.onEvents([ev('CreatureDied', { faction: 'fortress', species: DWARF })]);
    synth.now += 1;
    music.update('fortress', settings);
    expect(role(music.current)).toBe('fortress');
    // Past the piece and the longest silence: the lament.
    synth.now += 400;
    music.update('fortress', settings);
    synth.now += MUSIC_SILENCE_MAX_S + 1;
    music.update('fortress', settings);
    expect(role(music.current)).toBe('lament');
    music.onEvents([ev('RaidArrived', { partyId: 9, kind: 'siege' })]);
    music.update('fortress', settings);
    synth.now += MUSIC_CHANGE_GAP_S;
    music.update('fortress', settings);
    expect(role(music.current)).toBe('tense');
    music.onEvents([ev('RaidEnded', { partyId: 9, outcome: 'repelled' })]);
    music.update('fortress', settings);
    synth.now += MUSIC_CHANGE_GAP_S;
    music.update('fortress', settings);
    expect(music.current).toBe('the_gate_holds');
  });

  it('a new fortress forgets the moments of the last one', () => {
    const music = new Music(registry, () => 0);
    const synth = new FakeSynth();
    music.attach(() => synth);
    music.onEvents([ev('CreatureDied', { faction: 'fortress', species: DWARF })]);
    music.reset();
    music.update('fortress', settings);
    synth.now = MUSIC_CHANGE_GAP_S;
    music.update('fortress', settings);
    expect(role(music.current)).toBe('fortress');
  });

  it('the music changes nothing in the world: the same world with and without it', async () => {
    const make = (): Game => new Game({
      canvas: new MockCanvas(), seed: 't919-music', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1,
      width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()), musicRandom: () => 0.5,
    });
    const quiet = make();
    const playing = make();
    await quiet.start({ embark: 'default' });
    await playing.start({ embark: 'default' });
    const synth = new FakeSynth();
    playing.music.attach(() => synth);
    for (let k = 0; k < 40; k += 1) {
      quiet.host.step(25);
      playing.host.step(25);
      synth.now += 5;
      playing.updateMusic();
    }
    expect(synth.played.length).toBeGreaterThan(0);
    expect(playing.host.headless.hash()).toBe(quiet.host.headless.hash());
  });
});

describe('T-1166 a breath between pieces, not a long silence', () => {
  const list: TuneLength[] = [{ id: 'f1', role: 'fortress', seconds: 90 }, { id: 'f2', role: 'fortress', seconds: 90 }];

  it('the next fortress piece starts 20 s after the last ends at the shortest draw, 60 s at the longest', () => {
    expect([MUSIC_SILENCE_MIN_S, MUSIC_SILENCE_MAX_S]).toEqual([20, 60]);
    for (const [draw, silence] of [[0, 20], [1, 60]] as const) {
      const d = new MusicDirector(list, () => draw);
      d.update(0, 'fortress');
      const first = d.update(MUSIC_CHANGE_GAP_S, 'fortress');
      expect(first?.kind).toBe('play');
      const end = MUSIC_CHANGE_GAP_S + 90;
      expect(d.update(end, 'fortress')).toBeNull();
      expect(d.update(end + silence - 0.5, 'fortress'), `draw ${draw}`).toBeNull();
      expect(d.update(end + silence, 'fortress')?.kind, `draw ${draw}`).toBe('play');
    }
  });

  it('over an hour of the fortress tunes, music plays about three quarters of the time', () => {
    const table = registry.table<TuneDef>('tunes');
    const instruments = registry.table<InstrumentDef>('instruments');
    const lengths = table.ids().map((id) => table.byId(id) as TuneDef).map((tune) => ({ id: tune.id, role: tune.role, seconds: arrange(tune, (id) => instruments.byId(id) as InstrumentDef | undefined).seconds }));
    const seconds = new Map(lengths.map((t) => [t.id, t.seconds]));
    // A seeded draw (mulberry32), so the hour is the same each run.
    let state = 0x1166;
    const random = (): number => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const d = new MusicDirector(lengths, random);
    const HOUR = 3600;
    let played = 0;
    let lastEnd: number | null = null;
    const silences: number[] = [];
    for (let now = 0; now <= HOUR; now += 0.25) {
      const cue = d.update(now, 'fortress', NO_MOMENTS, NO_PLACE);
      if (cue?.kind !== 'play') continue;
      const length = seconds.get(cue.tune) ?? 0;
      if (lastEnd !== null) silences.push(now - lastEnd);
      played += Math.min(length, HOUR - now);
      lastEnd = now + length;
    }
    for (const silence of silences) {
      expect(silence).toBeGreaterThanOrEqual(MUSIC_SILENCE_MIN_S - 0.25);
      expect(silence).toBeLessThanOrEqual(MUSIC_SILENCE_MAX_S + 0.25);
    }
    // Before T-1166 (60–180 s) the same hour played 49% of the time; now 73%.
    expect(played / HOUR).toBeGreaterThan(0.65);
  });
});
