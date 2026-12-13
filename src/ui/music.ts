/**
 * The music of `02-systems/24-ui-and-input.md` § Music: a presentation listener on the event bus.
 *
 * {@link TenseWatch} reads the events for the danger that makes the music tense (the hearth alert, a
 * siege on the map), and for the moments it answers (a siege beaten, a dwarf's death, spring);
 * {@link MusicDirector} decides what plays when, from the mood, those moments and a clock;
 * {@link MusicPlayer} hands a piece's notes to the synthesizer a little ahead of time; {@link Music}
 * puts them together for the app. None of it reads or writes the simulation beyond its events and
 * readers, and none of it uses the simulation's random streams.
 */

import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import { parseScore, type InstrumentDef, type TuneDef } from '@content/schema';
import type { SynthNote, SynthOut, SynthPiece, SynthVoice } from '@platform/audio';
import {
  MUSIC_CHANGE_GAP_S,
  MUSIC_FADE_S,
  MUSIC_LOOKAHEAD_S,
  MUSIC_MASTER_GAIN,
  MUSIC_MENU_GAP_S,
  MUSIC_SILENCE_MAX_S,
  MUSIC_SILENCE_MIN_S,
  MUSIC_TAIL_S,
  MUSIC_TENSE_GAP_S,
  DEFAULT_USER_SETTINGS,
} from './constants';

/**
 * Where the player is: the intro, the screens before a fortress, or a running fortress and the
 * screens over it.
 */
export type MusicScene = 'intro' | 'menu' | 'fortress';

/** What kind of piece plays: a tune's role in `music.md` § Tunes. */
export type MusicMood = TuneDef['role'];

/** Which intro plays (the Intro style setting); each style has a piece of its own. */
export type IntroStyle = 'deep' | 'hall';

/** The moods of the intros' pieces: each plays once, and the menu theme follows it. */
const INTRO_MOODS: ReadonlySet<MusicMood> = new Set<MusicMood>(['intro', 'deep_intro']);

/**
 * The mood of a scene: the intro has a piece of its own for each style (`deep_intro` for the deep
 * intro, `intro` for the hall), the screens before a fortress the menu theme, and a fortress in
 * danger is tense.
 */
export function moodOf(scene: MusicScene, tense: boolean, introStyle: IntroStyle = DEFAULT_USER_SETTINGS.introStyle): MusicMood {
  if (scene === 'intro') return introStyle === 'deep' ? 'deep_intro' : 'intro';
  if (scene === 'menu') return 'menu';
  return tense ? 'tense' : 'fortress';
}

/** The loudness of the music at a volume of 0 to 100: a square law, so the steps sound even. */
export function volumeGain(volume: number): number {
  const share = Math.max(0, Math.min(100, volume)) / 100;
  return MUSIC_MASTER_GAIN * share * share;
}

/** What the music heard since it last asked: whether a siege ended, and how, whether a dwarf died, and whether spring began. */
export interface MusicMoments {
  /** `true` when the last siege to end was beaten (`repelled` or `wiped`), `false` when it ended otherwise, `null` when none ended. */
  readonly beaten: boolean | null;
  /** Whether a dwarf of the fortress died. */
  readonly died: boolean;
  /** Whether spring began (`SeasonChanged` to season 0): the festival's moment. Absent when it did not. */
  readonly spring?: boolean;
}

/** Where the fortress's view and calendar are, for the pieces chosen by them: deep under the mountain, winter. */
export interface MusicPlace {
  readonly deep: boolean;
  readonly winter: boolean;
}

/** Neither deep nor winter. */
export const NO_PLACE: MusicPlace = { deep: false, winter: false };

/** The roles a fortress piece takes from the place (`deep`, `winter`); one never follows another. */
const PLACE_ROLES: ReadonlySet<MusicMood> = new Set<MusicMood>(['deep', 'winter']);

/** Nothing heard. */
export const NO_MOMENTS: MusicMoments = { beaten: null, died: false };

/** The outcomes of `RaidEnded` (18 § Retreat) that count as a siege beaten. */
const BEATEN: ReadonlySet<unknown> = new Set<unknown>(['repelled', 'wiped']);

/**
 * The danger that makes the music tense, from events on the bus: the hearth alert
 * (`AlertChanged` to `hearth`, until it changes again) and every siege on the map (`RaidArrived` of
 * kind `siege`, until that party's `RaidEnded`). It also notes the moments the music answers: how
 * the last siege to end ended, and a dwarf's death (`CreatureDied` of faction `fortress` and the
 * species `dwarfSpecies`), and the first day of spring (`SeasonChanged` to season 0), until
 * {@link take} hands them over.
 */
export class TenseWatch {
  private hearth = false;
  private readonly sieges = new Set<number>();
  private beaten: boolean | null = null;
  private died = false;
  private spring = false;

  /** `dwarfSpecies`: the row number of the dwarf in `creatures` (0 or less: no death is heard). */
  constructor(private readonly dwarfSpecies = 0) {}

  get tense(): boolean {
    return this.hearth || this.sieges.size > 0;
  }

  onEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'AlertChanged') this.hearth = event['to'] === 'hearth';
      else if (event.type === 'RaidArrived' && event['kind'] === 'siege') this.sieges.add(Number(event['partyId']));
      else if (event.type === 'RaidEnded') {
        if (this.sieges.delete(Number(event['partyId']))) this.beaten = BEATEN.has(event['outcome']);
      } else if (event.type === 'CreatureDied' && event['faction'] === 'fortress' && this.dwarfSpecies > 0 && event['species'] === this.dwarfSpecies) {
        this.died = true;
      } else if (event.type === 'SeasonChanged' && event['season'] === 0) this.spring = true;
    }
  }

  /** The moments heard since the last call, which are then forgotten. */
  take(): MusicMoments {
    const out: MusicMoments = this.spring ? { beaten: this.beaten, died: this.died, spring: true } : { beaten: this.beaten, died: this.died };
    this.beaten = null;
    this.died = false;
    this.spring = false;
    return out;
  }

  /** Start again from the world as it is (a new or loaded fortress): its alert and its sieges, no moment heard. */
  reset(state: { readonly hearth: boolean; readonly sieges: readonly number[] } = { hearth: false, sieges: [] }): void {
    this.hearth = state.hearth;
    this.sieges.clear();
    for (const id of state.sieges) this.sieges.add(id);
    this.beaten = null;
    this.died = false;
    this.spring = false;
  }
}

/** A piece to start, or the playing piece to fade out. */
export type MusicCue = { readonly kind: 'play'; readonly tune: string } | { readonly kind: 'stop' };

/** A tune as the director needs it: its role and how long it plays. */
export interface TuneLength {
  readonly id: string;
  readonly role: MusicMood;
  readonly seconds: number;
}

/**
 * What plays when. The intro's piece plays once; when it ends, the menu theme follows after
 * {@link MUSIC_CHANGE_GAP_S}, as it does when the intro is left. Of the other moods, the fortress
 * pieces play in turn with a silence of {@link MUSIC_SILENCE_MIN_S} to {@link MUSIC_SILENCE_MAX_S}
 * seconds between them, the menu theme and the tense piece again after a short pause. A change of
 * mood fades out the piece that plays and starts the new mood's after {@link MUSIC_CHANGE_GAP_S},
 * except that the fortress pieces come back after a whole silence when the danger is over. A `null`
 * mood is silence (music off).
 *
 * Two moments change the fortress's next piece. When the danger ends and the last siege to end was
 * beaten, a `victory` piece plays after {@link MUSIC_CHANGE_GAP_S} and the whole silence follows it.
 * After a dwarf's death, the next fortress piece to start is a `lament` (several deaths, one lament);
 * the piece that plays is not cut short, and a lament never follows a lament. After spring begins, the next one is a `festival`, after any
 * lament owed.
 *
 * The place chooses the others, again only when a piece starts: while the view is deep under the
 * mountain a `deep` piece, in winter a `winter` piece (deep first when both hold), never two of these
 * one after the other, so a fortress piece comes between them.
 */
export class MusicDirector {
  private mood: MusicMood | null = null;
  private playing: { readonly tune: string; endsAt: number } | null = null;
  private quietUntil = 0;
  /** The clock when the director was paused, or `null`. */
  private pausedAt: number | null = null;
  /** Whether the intro's piece has played to its end during this intro. */
  private introEnded = false;
  /** Whether the last siege to end was beaten, while the danger stands. */
  private victoryOwed = false;
  /** Whether a dwarf died since the last lament began. */
  private lamentOwed = false;
  /** Whether spring began since the last festival piece began. */
  private festivalOwed = false;
  /** The role of the last piece that started, to keep two place pieces apart. */
  private lastRole: MusicMood | null = null;
  /** The role of the next piece when it is not the mood's own (the victory). */
  private next: MusicMood | null = null;
  private readonly byRole: Readonly<Record<MusicMood, readonly TuneLength[]>>;
  private readonly turns: Record<MusicMood, number>;

  constructor(tunes: readonly TuneLength[], private readonly random: () => number) {
    const of = (role: MusicMood): TuneLength[] => tunes.filter((tune) => tune.role === role);
    this.byRole = {
      intro: of('intro'), deep_intro: of('deep_intro'), menu: of('menu'), fortress: of('fortress'), tense: of('tense'),
      victory: of('victory'), lament: of('lament'), festival: of('festival'), deep: of('deep'), winter: of('winter'),
    };
    // The fortress pieces begin at a random one of them; each role then goes round in table order.
    this.turns = {
      intro: 0, deep_intro: 0, menu: 0, fortress: Math.floor(random() * Math.max(1, this.byRole.fortress.length)), tense: 0,
      victory: 0, lament: 0, festival: 0, deep: 0, winter: 0,
    };
  }

  /** The tune playing now, if any. */
  get current(): string | null {
    return this.playing?.tune ?? null;
  }

  private silence(): number {
    return MUSIC_SILENCE_MIN_S + this.random() * (MUSIC_SILENCE_MAX_S - MUSIC_SILENCE_MIN_S);
  }

  private gapAfter(mood: MusicMood): number {
    return mood === 'fortress' ? this.silence() : mood === 'menu' || INTRO_MOODS.has(mood) ? MUSIC_MENU_GAP_S : MUSIC_TENSE_GAP_S;
  }

  /** Stop the clock at `now` (the document is hidden): the piece and the silence keep what they have left. */
  pause(now: number): void {
    this.pausedAt ??= now;
  }

  /** Start the clock again at `now`: the time paused does not count against the piece or the silence. */
  resume(now: number): void {
    if (this.pausedAt === null) return;
    const away = Math.max(0, now - this.pausedAt);
    this.pausedAt = null;
    if (this.playing !== null) this.playing.endsAt += away;
    this.quietUntil += away;
  }

  /** Forget the moments heard (a new or loaded fortress). */
  forget(): void {
    this.victoryOwed = false;
    this.lamentOwed = false;
    this.festivalOwed = false;
    this.next = null;
  }

  /**
   * The role of the next fortress piece: a lament owed (unless the last piece was a lament: a death
   * heard during one waits for the next piece but one), then a festival owed, then the place's
   * (`deep`, then `winter`) unless the last piece was one of those, then the fortress's own.
   */
  private fortressRole(place: MusicPlace): MusicMood {
    const has = (role: MusicMood): boolean => this.byRole[role].length > 0;
    if (this.lamentOwed && has('lament') && this.lastRole !== 'lament') return 'lament';
    if (this.festivalOwed && has('festival')) return 'festival';
    const after = this.lastRole !== null && PLACE_ROLES.has(this.lastRole);
    if (!after && place.deep && has('deep')) return 'deep';
    if (!after && place.winter && has('winter')) return 'winter';
    return 'fortress';
  }

  /**
   * At `now` seconds, with the mood the game is in, the moments heard since the last call and the
   * place: what to start or stop, if anything.
   */
  update(now: number, requested: MusicMood | null, heard: MusicMoments = NO_MOMENTS, place: MusicPlace = NO_PLACE): MusicCue | null {
    if (heard.died) this.lamentOwed = true;
    if (heard.spring === true) this.festivalOwed = true;
    if (heard.beaten !== null) this.victoryOwed = heard.beaten;
    // The intro's piece is heard once; with none, or after it, the intro is the menu's mood.
    let mood = requested;
    if (mood !== null && INTRO_MOODS.has(mood) && (this.byRole[mood].length === 0 || this.introEnded)) mood = 'menu';
    else if (mood !== null && !INTRO_MOODS.has(mood)) this.introEnded = false;
    if (mood !== this.mood) {
      const was = this.mood;
      this.mood = mood;
      const calm = was === 'tense' && mood === 'fortress';
      // A victory is owed only until the danger ends: it plays then, or never.
      const won = calm && this.victoryOwed && this.byRole.victory.length > 0;
      this.victoryOwed = false;
      this.next = won ? 'victory' : null;
      this.quietUntil = now + (calm && !won ? this.silence() : MUSIC_CHANGE_GAP_S);
      if (this.playing !== null) {
        this.playing = null;
        return { kind: 'stop' };
      }
    }
    if (mood === null) return null;
    if (this.playing !== null && now >= this.playing.endsAt) {
      this.playing = null;
      if (INTRO_MOODS.has(mood)) {
        this.introEnded = true;
        mood = 'menu';
        this.mood = 'menu';
        this.quietUntil = now + MUSIC_CHANGE_GAP_S;
      } else this.quietUntil = now + this.gapAfter(mood);
    }
    if (this.playing !== null || now < this.quietUntil) return null;
    const role = this.next ?? (mood === 'fortress' ? this.fortressRole(place) : mood);
    this.next = null;
    if (role === 'lament') this.lamentOwed = false;
    if (role === 'festival') this.festivalOwed = false;
    const list = this.byRole[role];
    const tune = list[this.turns[role] % Math.max(1, list.length)];
    if (tune === undefined) return null;
    this.turns[role] += 1;
    this.lastRole = role;
    this.playing = { tune: tune.id, endsAt: now + tune.seconds };
    return { kind: 'play', tune: tune.id };
  }
}

/** A tune made ready to play: its notes in time order, in seconds. */
export interface Arrangement {
  readonly id: string;
  readonly notes: readonly SynthNote[];
  /** Its length with the tail its last notes need. */
  readonly seconds: number;
}

/** The synthesizer's voice for an instrument row. */
export function voiceOf(instrument: InstrumentDef): SynthVoice {
  return {
    wave: instrument.wave,
    attack: instrument.attackMs / 1000,
    decay: instrument.decayMs / 1000,
    sustain: instrument.sustainPercent / 100,
    release: instrument.releaseMs / 1000,
    level: instrument.levelPercent / 100,
    filterHz: instrument.filterHz,
    detuneCents: instrument.detuneCents,
    reverb: instrument.reverbPercent / 100,
  };
}

/** The frequency of a MIDI pitch (A4 = 69 = 440 Hz). */
export function frequencyOf(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

/** A tune's notes, every voice together, in seconds. */
export function arrange(tune: TuneDef, instrument: (id: string) => InstrumentDef | undefined): Arrangement {
  const stepSeconds = 60 / tune.tempo;
  const notes: SynthNote[] = [];
  let steps = 0;
  for (const part of tune.voices) {
    const row = instrument(part.instrument);
    const score = parseScore(part.notes);
    if (row === undefined || typeof score === 'string') continue;
    const voice = voiceOf(row);
    steps = Math.max(steps, score.steps);
    for (const note of score.notes) {
      notes.push({ at: note.start * stepSeconds, duration: note.steps * stepSeconds, freqs: note.pitches.map(frequencyOf), voice });
    }
  }
  notes.sort((a, b) => a.at - b.at);
  return { id: tune.id, notes, seconds: steps * stepSeconds + MUSIC_TAIL_S };
}

/** Plays one piece at a time, handing its notes to the synthesizer {@link MUSIC_LOOKAHEAD_S} ahead. */
export class MusicPlayer {
  private piece: { readonly notes: readonly SynthNote[]; next: number; readonly start: number; readonly bus: SynthPiece } | null = null;
  /** The piece set aside while the document is hidden, and how far into it the music had got. */
  private paused: { readonly notes: readonly SynthNote[]; readonly position: number } | null = null;

  get playing(): boolean {
    return this.piece !== null;
  }

  start(arrangement: Arrangement, synth: SynthOut): void {
    this.stop();
    this.piece = { notes: arrangement.notes, next: 0, start: synth.now + 0.1, bus: synth.begin() };
    this.pump(synth);
  }

  stop(): void {
    this.piece?.bus.fadeOut(MUSIC_FADE_S);
    this.piece = null;
    this.paused = null;
  }

  /** Set the piece aside where it is: its sound fades out and it is kept to go on from there. */
  pause(synth: SynthOut): void {
    const piece = this.piece;
    if (piece === null) return;
    this.paused = { notes: piece.notes, position: Math.max(0, synth.now - piece.start) };
    piece.bus.fadeOut(MUSIC_FADE_S);
    this.piece = null;
  }

  /** Go on with the piece set aside, from the place it had reached. */
  resume(synth: SynthOut): void {
    const paused = this.paused;
    if (paused === null) return;
    this.paused = null;
    const next = paused.notes.findIndex((note) => note.at >= paused.position);
    this.piece = { notes: paused.notes, next: next < 0 ? paused.notes.length : next, start: synth.now + 0.1 - paused.position, bus: synth.begin() };
    this.pump(synth);
  }

  /** Schedule the notes that start within the lookahead; a note whose time went by unplayed (a hidden tab) is skipped. */
  pump(synth: SynthOut): void {
    const piece = this.piece;
    if (piece === null) return;
    const now = synth.now;
    while (piece.next < piece.notes.length) {
      const note = piece.notes[piece.next] as SynthNote;
      const time = piece.start + note.at;
      if (time > now + MUSIC_LOOKAHEAD_S) break;
      if (time >= now) piece.bus.play(note, time);
      piece.next += 1;
    }
  }
}

/** The settings the music follows. */
export interface MusicSettings {
  readonly music: boolean;
  readonly musicVolume: number;
  /** The intro's piece is the one of the chosen intro style (the setting's default when absent). */
  readonly introStyle?: IntroStyle;
}

/**
 * The music for the app: it listens to the world's events, and each frame it asks the synthesizer
 * for the time, lets the director choose and lets the player play. Without an output (headless, the
 * tests, an e2e build, or before the first key press or click) it only follows the events.
 */
export class Music {
  readonly watch: TenseWatch;
  private readonly director: MusicDirector;
  private readonly player = new MusicPlayer();
  private readonly tunes: ReadonlyMap<string, TuneDef>;
  private readonly arrangements = new Map<string, Arrangement>();
  private output: (() => SynthOut | null) | null = null;
  /** The synthesizer the last frame used: where a pause reads the clock. */
  private synth: SynthOut | null = null;
  /** Whether the document is hidden. */
  private hidden = false;
  /** Whether the director and the player are paused, until the first frame after the document is shown. */
  private paused = false;

  constructor(private readonly registry: Registry, random: () => number) {
    this.watch = new TenseWatch(registry.table('creatures').index('dwarf'));
    const table = registry.table<TuneDef>('tunes');
    const tunes = table.ids().map((id) => table.byId(id) as TuneDef);
    this.tunes = new Map(tunes.map((tune) => [tune.id, tune]));
    this.director = new MusicDirector(tunes.map((tune) => ({ id: tune.id, role: tune.role, seconds: this.arrangement(tune.id).seconds })), random);
  }

  /** Give the music somewhere to play: the audio gate's synthesizer. */
  attach(output: () => SynthOut | null): void {
    this.output = output;
  }

  get attached(): boolean {
    return this.output !== null;
  }

  /** The tune playing now, if any. */
  get current(): string | null {
    return this.director.current;
  }

  onEvents(events: readonly GameEvent[]): void {
    this.watch.onEvents(events);
  }

  /** Start again from a new or loaded fortress: its danger as the world has it, no moment owed. */
  reset(state?: { readonly hearth: boolean; readonly sieges: readonly number[] }): void {
    this.watch.reset(state);
    this.director.forget();
  }

  /**
   * The document was hidden or shown (`visibilitychange`). While it is hidden the piece fades out
   * and the clock stops; the first frame after it is shown goes on from where the piece was.
   */
  setHidden(hidden: boolean): void {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    if (hidden && this.synth !== null && !this.paused) this.pause(this.synth);
  }

  private pause(synth: SynthOut): void {
    this.paused = true;
    this.director.pause(synth.now);
    this.player.pause(synth);
  }

  private arrangement(id: string): Arrangement {
    let out = this.arrangements.get(id);
    if (out === undefined) {
      const instruments = this.registry.table<InstrumentDef>('instruments');
      out = arrange(this.tunes.get(id) as TuneDef, (instrument) => instruments.byId(instrument));
      this.arrangements.set(id, out);
    }
    return out;
  }

  /** Once a frame; `place` is the fortress's view and season (neither deep nor winter by default). */
  update(scene: MusicScene, settings: MusicSettings, place: MusicPlace = NO_PLACE): void {
    if (this.output === null) return;
    const on = settings.music && settings.musicVolume > 0;
    const synth = this.output();
    if (synth === null) return;
    this.synth = synth;
    synth.setAudible(on);
    synth.setVolume(on ? volumeGain(settings.musicVolume) : 0);
    if (this.hidden) {
      if (!this.paused) this.pause(synth);
      return;
    }
    const goOn = this.paused;
    if (goOn) {
      this.paused = false;
      this.director.resume(synth.now);
    }
    const cue = this.director.update(synth.now, on ? moodOf(scene, this.watch.tense, settings.introStyle) : null, this.watch.take(), place);
    if (cue?.kind === 'stop') this.player.stop();
    else if (cue?.kind === 'play') this.player.start(this.arrangement(cue.tune), synth);
    else if (goOn) this.player.resume(synth);
    this.player.pump(synth);
  }
}
