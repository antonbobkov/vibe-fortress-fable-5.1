/**
 * The Web Audio adapter of `02-systems/24-ui-and-input.md` § Music and § Sound effects: a small
 * synthesizer that plays notes and short samples, and the gate that creates the audio context only
 * after the player's first key press or click (the browsers' autoplay policy). This is the only module that touches `AudioContext`; the
 * headless runner, the tests and the e2e build never load a gate, so they create none.
 */

import type { EventTargetLike } from './input';

/** How one note sounds: an instrument row in seconds and shares of one (03-content/music.md). */
export interface SynthVoice {
  readonly wave: 'sine' | 'triangle' | 'sawtooth';
  readonly attack: number;
  readonly decay: number;
  /** Share of the peak held after the decay. */
  readonly sustain: number;
  readonly release: number;
  /** Peak loudness, a share of one. */
  readonly level: number;
  readonly filterHz: number;
  /** A second oscillator this many cents apart; 0 for one oscillator. */
  readonly detuneCents: number;
  /** Share sent to the reverb. */
  readonly reverb: number;
}

/** One note of a piece: when it starts after the piece's start and how long it lasts, in seconds. */
export interface SynthNote {
  readonly at: number;
  readonly duration: number;
  readonly freqs: readonly number[];
  readonly voice: SynthVoice;
}

/** One piece being played: its notes go through one bus, which fades out as a whole. */
export interface SynthPiece {
  /** Play a note at `time` on the audio clock. */
  play(note: SynthNote, time: number): void;
  fadeOut(seconds: number): void;
}

/** The synthesizer the music player drives. */
export interface SynthOut {
  /** The audio clock, in seconds. */
  readonly now: number;
  begin(): SynthPiece;
  /** The master gain, from 0. */
  setVolume(gain: number): void;
  /**
   * Whether music is wanted at all (on, with some volume). While it is not, the audio context is
   * suspended once the last piece has faded; wanting it again resumes the context.
   */
  setAudible(audible: boolean): void;
}

/**
 * The sound effects' output (24 § Sound effects): short samples, each rendered once and played at a
 * loudness and a place, through a bus of their own beside the music's.
 */
export interface SoundOut {
  /** The audio clock, in seconds. */
  readonly now: number;
  /** The sound effects' gain, from 0. */
  setSoundVolume(gain: number): void;
  /**
   * Whether sound effects are wanted at all (on, with some volume). The audio context is suspended
   * only while neither they nor the music are.
   */
  setSoundAudible(audible: boolean): void;
  /**
   * Play the sample `id` now: `render` makes it at the context's sample rate the first time; `gain`
   * scales it, `pan` places it from -1 (left) to 1 (right) and `rate` plays it faster (higher) or
   * slower (lower).
   */
  playSound(id: string, render: (sampleRate: number) => Float32Array, gain: number, pan: number, rate: number): void;
}

/**
 * The cue bus of 26 § Moments and § Interface sounds: samples played in the middle, at the sound
 * effects' volume, beside the world's sounds but not ducked with them.
 */
export interface CueOut {
  /** Play the sample `id` now on the cue bus, `render` making it the first time. */
  playCue(id: string, render: (sampleRate: number) => Float32Array, gain: number, rate: number): void;
}

/** The mix of 26 § The mix: the master volume over every bus, and the duck under an alarm. */
export interface MixOut {
  /** The master gain, from 0, over every bus. */
  setMasterVolume(gain: number): void;
  /** Bring the music, the world and the ambience down to `gain` now, for `holdS`, back over `releaseS`. */
  duck(gain: number, holdS: number, releaseS: number): void;
}

/** The ambience's output (26 § Ambience): its loops and its cues, on a bus of their own. */
export interface AmbienceOut {
  /** The audio clock, in seconds. */
  readonly now: number;
  /** The ambience's gain, from 0. */
  setAmbienceVolume(gain: number): void;
  /** Whether the ambience is wanted at all; the context is suspended only while nothing is. */
  setAmbienceAudible(audible: boolean): void;
  /**
   * Bring the loop `id` to `gain` over `fadeS`: `render` makes it the first time it sounds; a loop
   * brought to 0 stops once faded. `pan` places it as it does a sound, and it goes there over `fadeS`.
   */
  setLoop(id: string, render: (sampleRate: number) => Float32Array, gain: number, fadeS: number, pan?: number): void;
  /** Play the sample `id` now on the ambience's bus, at `gain`, placed at `pan` and played at `rate`. */
  playAmbient(id: string, render: (sampleRate: number) => Float32Array, gain: number, pan: number, rate: number): void;
}

/**
 * Resume an audio context in any state but `running` and `closed`: a browser leaves one `suspended`
 * until a gesture, and Safari leaves one `interrupted` after a call. A refused resume is ignored;
 * the next gesture tries again.
 */
export function resumeContext(ctx: AudioContext): void {
  const state = String(ctx.state);
  if (state === 'running' || state === 'closed') return;
  try {
    void Promise.resolve(ctx.resume()).catch(() => undefined);
  } catch {
    // A context that cannot resume is left as it is.
  }
}

/** A deterministic noise source for the reverb's impulse, so no two loads differ. */
function noise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x80000000 - 1;
  };
}

/**
 * The synthesizer over a Web Audio context: a master gain, a cave reverb, and a bus per piece for
 * the music; a gain of its own and the rendered samples for the sound effects.
 */
export class WebAudioSynth implements SynthOut, SoundOut, CueOut, MixOut, AmbienceOut {
  /** The master volume, over every bus (26 § The mix). */
  private readonly out: GainNode;
  /** The duck: the music, the world and the ambience pass through it, the cues do not. */
  private readonly ducked: GainNode;
  private masterVolume = -1;
  /** The music's bus. */
  private readonly master: GainNode;
  private readonly reverb: ConvolverNode;
  private volume = -1;
  private audible = true;
  /** The sound effects' bus, made with the first sound. */
  private sfx: GainNode | null = null;
  private soundVolume = 0;
  private soundAudible = false;
  private readonly samples = new Map<string, AudioBuffer>();
  /** The cues' bus, made with the first cue; at the sound effects' volume. */
  private cues: GainNode | null = null;
  /** The ambience's bus, made with its first loop or cue. */
  private amb: GainNode | null = null;
  private ambienceVolume = 0;
  private ambienceAudible = false;
  /** The loops playing: their source, their gain and when a loop brought to 0 stops. */
  private readonly loops = new Map<string, { source: AudioBufferSourceNode; gain: GainNode; panner: StereoPannerNode | null; target: number; pan: number; stop: ReturnType<typeof setTimeout> | null }>();
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly ctx: AudioContext, reverbSeconds: number, private readonly suspendDelaySeconds = 0) {
    this.out = ctx.createGain();
    this.out.gain.value = 1;
    this.out.connect(ctx.destination);
    this.ducked = ctx.createGain();
    this.ducked.gain.value = 1;
    this.ducked.connect(this.out);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.ducked);
    this.reverb = ctx.createConvolver();
    const length = Math.max(1, Math.floor(ctx.sampleRate * reverbSeconds));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      const next = noise(0x9e3779b9 + channel);
      for (let i = 0; i < length; i += 1) data[i] = next() * Math.pow(1 - i / length, 3);
    }
    this.reverb.buffer = impulse;
    this.reverb.connect(this.master);
  }

  get now(): number {
    return this.ctx.currentTime;
  }

  setVolume(gain: number): void {
    if (gain === this.volume) return;
    this.volume = gain;
    this.master.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.05);
  }

  /** Whether the music, the sound effects or the ambience want the context running. */
  private get wanted(): boolean {
    return this.audible || this.soundAudible || this.ambienceAudible;
  }

  setAmbienceAudible(audible: boolean): void {
    if (audible === this.ambienceAudible) return;
    const was = this.wanted;
    this.ambienceAudible = audible;
    this.settle(was);
  }

  setMasterVolume(gain: number): void {
    if (gain === this.masterVolume) return;
    this.masterVolume = gain;
    this.out.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.05);
  }

  duck(gain: number, holdS: number, releaseS: number): void {
    const now = this.ctx.currentTime;
    const param = this.ducked.gain;
    param.cancelScheduledValues?.(now);
    param.setTargetAtTime(gain, now, 0.03);
    param.setTargetAtTime(1, now + holdS, Math.max(0.01, releaseS / 3));
  }

  setAudible(audible: boolean): void {
    if (audible === this.audible) return;
    const was = this.wanted;
    this.audible = audible;
    this.settle(was);
  }

  setSoundAudible(audible: boolean): void {
    if (audible === this.soundAudible) return;
    const was = this.wanted;
    this.soundAudible = audible;
    this.settle(was);
  }

  /** Resume the context when something wants it again; suspend it, after the delay, when nothing does. */
  private settle(was: boolean): void {
    const wanted = this.wanted;
    if (wanted === was) return;
    if (this.suspendTimer !== null) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (wanted) {
      resumeContext(this.ctx);
      return;
    }
    // The piece that was playing fades first; then the clock and the graph stop.
    this.suspendTimer = setTimeout(() => {
      this.suspendTimer = null;
      if (!this.wanted && String(this.ctx.state) === 'running') void Promise.resolve(this.ctx.suspend()).catch(() => undefined);
    }, this.suspendDelaySeconds * 1000);
  }

  setSoundVolume(gain: number): void {
    if (gain === this.soundVolume) return;
    this.soundVolume = gain;
    this.sfx?.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.05);
    this.cues?.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.05);
  }

  setAmbienceVolume(gain: number): void {
    if (gain === this.ambienceVolume) return;
    this.ambienceVolume = gain;
    this.amb?.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.05);
  }

  /** A bus at `gain` into `into`, made once. */
  private bus(gain: number, into: AudioNode): GainNode {
    const bus = this.ctx.createGain();
    bus.gain.value = gain;
    bus.connect(into);
    return bus;
  }

  /** The sample `id`, rendered the first time it is asked for. */
  private sample(id: string, render: (sampleRate: number) => Float32Array): AudioBuffer {
    const ctx = this.ctx;
    let buffer = this.samples.get(id);
    if (buffer === undefined) {
      const data = render(ctx.sampleRate);
      buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buffer.getChannelData(0).set(data);
      this.samples.set(id, buffer);
    }
    return buffer;
  }

  playSound(id: string, render: (sampleRate: number) => Float32Array, gain: number, pan: number, rate: number): void {
    this.sfx ??= this.bus(this.soundVolume, this.ducked);
    this.playOn(this.sfx, id, render, gain, pan, rate);
  }

  playCue(id: string, render: (sampleRate: number) => Float32Array, gain: number, rate: number): void {
    this.cues ??= this.bus(this.soundVolume, this.out);
    this.playOn(this.cues, id, render, gain, 0, rate);
  }

  playAmbient(id: string, render: (sampleRate: number) => Float32Array, gain: number, pan: number, rate: number): void {
    this.amb ??= this.bus(this.ambienceVolume, this.ducked);
    this.playOn(this.amb, id, render, gain, pan, rate);
  }

  setLoop(id: string, render: (sampleRate: number) => Float32Array, gain: number, fadeS: number, pan = 0): void {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const tau = Math.max(0.01, fadeS / 3);
    let loop = this.loops.get(id);
    if (loop === undefined) {
      if (gain <= 0) return;
      this.amb ??= this.bus(this.ambienceVolume, this.ducked);
      const source = ctx.createBufferSource();
      source.buffer = this.sample(`loop:${id}`, render);
      source.loop = true;
      const level = ctx.createGain();
      level.gain.value = 0;
      source.connect(level);
      const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (panner !== null) {
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        level.connect(panner);
        panner.connect(this.amb);
      } else level.connect(this.amb);
      source.start(now);
      loop = { source, gain: level, panner, target: 0, pan, stop: null };
      this.loops.set(id, loop);
    }
    // One that fades out stays where it is.
    if (gain > 0 && pan !== loop.pan) {
      loop.pan = pan;
      loop.panner?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, tau);
    }
    if (gain === loop.target) return;
    loop.target = gain;
    loop.gain.gain.setTargetAtTime(gain, now, tau);
    if (loop.stop !== null) {
      clearTimeout(loop.stop);
      loop.stop = null;
    }
    if (gain <= 0) {
      const ending = loop;
      // Silent once faded: the loop stops and is made again if wanted later.
      ending.stop = setTimeout(() => {
        if (this.loops.get(id) !== ending || ending.target > 0) return;
        this.loops.delete(id);
        try { ending.source.stop(); } catch { /* already stopped */ }
        ending.source.disconnect();
        ending.gain.disconnect();
        ending.panner?.disconnect();
      }, fadeS * 2000);
    }
  }

  /** Play a sample now on `bus`. */
  private playOn(bus: GainNode, id: string, render: (sampleRate: number) => Float32Array, gain: number, pan: number, rate: number): void {
    const ctx = this.ctx;
    const buffer = this.sample(id, render);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = ctx.createGain();
    level.gain.value = gain;
    source.connect(level);
    // A browser without a stereo panner plays the sound in the middle.
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner !== null) {
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      level.connect(panner);
      panner.connect(bus);
    } else level.connect(bus);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      panner?.disconnect();
    };
    source.start(ctx.currentTime);
  }

  begin(): SynthPiece {
    const ctx = this.ctx;
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    dry.connect(this.master);
    wet.connect(this.reverb);
    let ended = false;
    return {
      play: (note, time) => {
        if (ended) return;
        const voice = note.voice;
        const end = time + note.duration;
        const attack = Math.min(voice.attack, note.duration * 0.9);
        // A chord shares the voice's loudness.
        const peak = voice.level / Math.sqrt(Math.max(1, note.freqs.length));
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, time);
        env.gain.linearRampToValueAtTime(peak, time + attack);
        env.gain.setTargetAtTime(peak * voice.sustain, time + attack, Math.max(0.01, voice.decay / 3));
        env.gain.setTargetAtTime(0, end, Math.max(0.01, voice.release / 3));
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = voice.filterHz;
        filter.Q.value = 0.5;
        filter.connect(env);
        env.connect(dry);
        let send: GainNode | null = null;
        if (voice.reverb > 0) {
          send = ctx.createGain();
          send.gain.value = voice.reverb;
          env.connect(send);
          send.connect(wet);
        }
        const stop = end + voice.release * 1.5 + 0.05;
        const detunes = voice.detuneCents > 0 ? [-voice.detuneCents / 2, voice.detuneCents / 2] : [0];
        let live = 0;
        for (const freq of note.freqs) {
          for (const detune of detunes) {
            const osc = ctx.createOscillator();
            osc.type = voice.wave;
            osc.frequency.value = freq;
            osc.detune.value = detune;
            osc.connect(filter);
            osc.start(time);
            osc.stop(stop);
            live += 1;
            osc.onended = () => {
              osc.disconnect();
              live -= 1;
              if (live === 0) { filter.disconnect(); env.disconnect(); send?.disconnect(); }
            };
          }
        }
      },
      fadeOut: (seconds) => {
        if (ended) return;
        ended = true;
        const now = ctx.currentTime;
        for (const bus of [dry, wet]) {
          bus.gain.setValueAtTime(bus.gain.value, now);
          bus.gain.linearRampToValueAtTime(0, now + seconds);
        }
        setTimeout(() => { dry.disconnect(); wet.disconnect(); }, (seconds + 4) * 1000);
      },
    };
  }
}

/**
 * The audio context, made on demand and never before a key press or a click: the browser lets a
 * page start sound only after the player has used it. `wanted` says whether music or sound effects
 * should sound now (on, with some volume); while neither should, no context is made.
 */
export class AudioGate {
  private gestured = false;
  private synth: WebAudioSynth | null = null;
  private ctx: AudioContext | null = null;
  private failed = false;

  constructor(
    private readonly wanted: () => boolean,
    private readonly create: () => AudioContext | null,
    private readonly reverbSeconds: number,
    private readonly suspendDelaySeconds = 0,
  ) {}

  /**
   * Listen for the first gesture on `target`. While music or sound is wanted, every gesture also
   * resumes a context the browser suspended or interrupted; while neither is, it stays suspended. `gestured`: the
   * first has come already, before the gate was made.
   */
  attach(target: EventTargetLike, gestured = false): void {
    this.gestured = gestured;
    const gesture = (): void => {
      this.gestured = true;
      if (!this.wanted()) return;
      this.output();
      if (this.ctx !== null) resumeContext(this.ctx);
    };
    target.addEventListener('keydown', gesture, true);
    target.addEventListener('pointerdown', gesture, true);
  }

  /** Whether a key press or click has happened. */
  get unlocked(): boolean {
    return this.gestured;
  }

  /** The synthesizer: made after the first gesture while music or sound is wanted, then kept. */
  output(): WebAudioSynth | null {
    if (this.synth !== null) return this.synth;
    if (!this.gestured || this.failed || !this.wanted()) return null;
    try {
      this.ctx = this.create();
    } catch {
      this.ctx = null;
    }
    if (this.ctx === null) {
      this.failed = true;
      return null;
    }
    this.synth = new WebAudioSynth(this.ctx, this.reverbSeconds, this.suspendDelaySeconds);
    return this.synth;
  }
}

/** The browser's audio context, or `null` where there is none. */
export function browserAudioContext(): AudioContext | null {
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
  return Ctor === undefined ? null : new Ctor();
}
