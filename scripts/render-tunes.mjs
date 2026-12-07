#!/usr/bin/env node
// `npm run music:render -- <out-dir> [tune-id ...]`: render tunes to WAV files to listen to offline.
//
// `03-content/music.md` and `02-systems/24-ui-and-input.md` § Music: the same instrument model as
// `src/platform/audio.ts` (an oscillator per pitch, two a few cents apart for an instrument with
// detune; the Web Audio low-pass biquad with Q 0.5 dB; the attack, decay, sustain and release
// envelope as the AudioParam calls make it; a chord sharing the voice's loudness; the cave reverb
// from the same deterministic noise impulse, normalized as a ConvolverNode does) and the score
// timing of `src/ui/music.ts` `arrange`. Only the oscillators differ a little: Web Audio's are
// band-limited, these are a sine, a plain triangle and a polyBLEP sawtooth.
//
// The mix is at the loudest music volume (MUSIC_MASTER_GAIN), lowered only if it would clip. With no
// ids it renders every tune. The WAVs are for listening; nothing in the game reads them.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RATE = 44100;

/** A constant of src/ui/constants.ts. */
function constant(name) {
  const text = readFileSync(join(ROOT, 'src/ui/constants.ts'), 'utf8');
  const m = new RegExp(`export const ${name} = ([0-9.]+);`).exec(text);
  if (m === null) throw new Error(`no constant ${name}`);
  return Number(m[1]);
}

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The score notation of music.md § Scores, as `src/content/schema.ts` parseScore reads it. */
function parseScore(text) {
  const notes = [];
  let step = 0;
  for (const token of text.trim().split(/\s+/).filter((t) => t.length > 0)) {
    const [body, count] = token.split('*');
    const steps = count === undefined ? 1 : Number(count);
    if (body !== '.') {
      const pitches = body.split('+').map((part) => {
        const m = /^([A-G])(#|b)?([0-8])$/.exec(part);
        if (m === null) throw new Error(`"${part}" is not a pitch`);
        return 12 * (Number(m[3]) + 1) + SEMITONES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
      });
      notes.push({ start: step, steps, pitches });
    }
    step += steps;
  }
  return { notes, steps: step };
}

/** The deterministic noise of the reverb's impulse (audio.ts `noise`). */
function noise(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x80000000 - 1;
  };
}

/** The cave reverb's two channels, scaled as a normalizing ConvolverNode scales them. */
function impulse(seconds) {
  const length = Math.max(1, Math.floor(RATE * seconds));
  const channels = [0, 1].map((channel) => {
    const data = new Float64Array(length);
    const next = noise(0x9e3779b9 + channel);
    for (let i = 0; i < length; i += 1) data[i] = next() * Math.pow(1 - i / length, 3);
    return data;
  });
  let power = 0;
  for (const data of channels) for (const v of data) power += v * v;
  power = Math.max(Math.sqrt(power / (2 * length)), 0.000125);
  // Chromium: 1 / RMS, calibrated by -58 dB (and by 44100 / the rate, 1 here).
  const scale = (1 / power) * Math.pow(10, -58 * 0.05);
  for (const data of channels) for (let i = 0; i < length; i += 1) data[i] *= scale;
  return channels;
}

/** In-place iterative radix-2 FFT (inverse with `invert`). */
function fft(re, im, invert) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((invert ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k += 1) {
        const a = i + k;
        const b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  if (invert) for (let i = 0; i < n; i += 1) { re[i] /= n; im[i] /= n; }
}

/** Convolve `input` with `ir` by overlap-add. */
function convolve(input, ir) {
  let n = 1;
  while (n < ir.length * 4) n <<= 1;
  const block = n - ir.length + 1;
  const hr = new Float64Array(n);
  const hi = new Float64Array(n);
  hr.set(ir);
  fft(hr, hi, false);
  const out = new Float64Array(input.length + ir.length);
  for (let start = 0; start < input.length; start += block) {
    const xr = new Float64Array(n);
    const xi = new Float64Array(n);
    xr.set(input.subarray(start, Math.min(input.length, start + block)));
    fft(xr, xi, false);
    for (let k = 0; k < n; k += 1) {
      const r = xr[k] * hr[k] - xi[k] * hi[k];
      xi[k] = xr[k] * hi[k] + xi[k] * hr[k];
      xr[k] = r;
    }
    fft(xr, xi, true);
    const end = Math.min(out.length, start + n);
    for (let i = start; i < end; i += 1) out[i] += xr[i - start];
  }
  return out;
}

/** One oscillator's sample at phase `p` (0 to 1) and phase step `dt`. */
function wave(type, p, dt) {
  if (type === 'sine') return Math.sin(2 * Math.PI * p);
  if (type === 'triangle') return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
  // polyBLEP sawtooth, rising from -1 to 1.
  let v = 2 * p - 1;
  if (p < dt) {
    const t = p / dt;
    v -= t + t - t * t - 1;
  } else if (p > 1 - dt) {
    const t = (p - 1) / dt;
    v -= t * t + t + t + 1;
  }
  return v;
}

/** The envelope's value `t` seconds after the note starts (audio.ts `play`). */
function envelope(voice, duration, t) {
  const attack = Math.min(voice.attack, duration * 0.9);
  const peak = voice.peak;
  const decayTau = Math.max(0.01, voice.decay / 3);
  const releaseTau = Math.max(0.01, voice.release / 3);
  const held = (u) => {
    if (u < attack) return attack > 0 ? (peak * u) / attack : peak;
    const s = peak * voice.sustain;
    return s + (peak - s) * Math.exp(-(u - attack) / decayTau);
  };
  if (t < duration) return held(t);
  return held(duration) * Math.exp(-(t - duration) / releaseTau);
}

/** Render one tune to stereo samples. */
function render(tune, instruments) {
  const stepSeconds = 60 / tune.tempo;
  let steps = 0;
  const notes = [];
  for (const part of tune.voices) {
    const row = instruments.get(part.instrument);
    const score = parseScore(part.notes);
    steps = Math.max(steps, score.steps);
    for (const note of score.notes) notes.push({ at: note.start * stepSeconds, duration: note.steps * stepSeconds, pitches: note.pitches, row });
  }
  const reverbSeconds = constant('MUSIC_REVERB_S');
  const seconds = steps * stepSeconds + constant('MUSIC_TAIL_S');
  const length = Math.ceil(seconds * RATE);
  const dry = new Float64Array(length);
  const wet = new Float64Array(length);
  for (const note of notes) {
    const row = note.row;
    const voice = {
      wave: row.wave,
      attack: row.attackMs / 1000,
      decay: row.decayMs / 1000,
      sustain: row.sustainPercent / 100,
      release: row.releaseMs / 1000,
      peak: row.levelPercent / 100 / Math.sqrt(Math.max(1, note.pitches.length)),
      reverb: row.reverbPercent / 100,
    };
    const first = Math.round(note.at * RATE);
    const span = Math.min(length - first, Math.ceil((note.duration + voice.release * 1.5 + 0.05) * RATE));
    if (span <= 0) continue;
    const sum = new Float64Array(span);
    const detunes = row.detuneCents > 0 ? [-row.detuneCents / 2, row.detuneCents / 2] : [0];
    for (const pitch of note.pitches) {
      for (const cents of detunes) {
        const freq = 440 * Math.pow(2, (pitch - 69) / 12) * Math.pow(2, cents / 1200);
        const dt = freq / RATE;
        let p = 0;
        for (let i = 0; i < span; i += 1) {
          sum[i] += wave(row.wave, p, dt);
          p += dt;
          if (p >= 1) p -= 1;
        }
      }
    }
    // The Web Audio low-pass biquad: Q is in decibels.
    const w0 = (2 * Math.PI * Math.min(row.filterHz, RATE / 2 - 1)) / RATE;
    const alpha = Math.sin(w0) / (2 * Math.pow(10, 0.5 / 20));
    const cos = Math.cos(w0);
    const a0 = 1 + alpha;
    const b0 = (1 - cos) / 2 / a0;
    const b1 = (1 - cos) / a0;
    const b2 = b0;
    const a1 = (-2 * cos) / a0;
    const a2 = (1 - alpha) / a0;
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < span; i += 1) {
      const x = sum[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      const v = y * envelope(voice, note.duration, i / RATE);
      dry[first + i] += v;
      wet[first + i] += v * voice.reverb;
    }
  }
  const [irL, irR] = impulse(reverbSeconds);
  const total = length + irL.length;
  const wetL = convolve(wet, irL);
  const wetR = convolve(wet, irR);
  const gain = constant('MUSIC_MASTER_GAIN');
  const left = new Float64Array(total);
  const right = new Float64Array(total);
  for (let i = 0; i < total; i += 1) {
    const d = i < length ? dry[i] : 0;
    left[i] = gain * (d + wetL[i]);
    right[i] = gain * (d + wetR[i]);
  }
  return { left, right, seconds };
}

/** A 16-bit stereo WAV of the samples, lowered if it would clip. */
function wav(left, right) {
  let peak = 0;
  let power = 0;
  for (let i = 0; i < left.length; i += 1) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    power += left[i] * left[i] + right[i] * right[i];
  }
  const rms = Math.sqrt(power / (2 * Math.max(1, left.length)));
  const scale = peak > 0.97 ? 0.97 / peak : 1;
  const frames = left.length;
  const buffer = Buffer.alloc(44 + frames * 4);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + frames * 4, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(RATE, 24);
  buffer.writeUInt32LE(RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(frames * 4, 40);
  const clamp = (v) => Math.max(-32768, Math.min(32767, Math.round(v * scale * 32767)));
  for (let i = 0; i < frames; i += 1) {
    buffer.writeInt16LE(clamp(left[i]), 44 + i * 4);
    buffer.writeInt16LE(clamp(right[i]), 46 + i * 4);
  }
  return { buffer, peak, rms, scale };
}

function main() {
  const [out, ...ids] = process.argv.slice(2);
  if (out === undefined) {
    console.error('usage: node scripts/render-tunes.mjs <out-dir> [tune-id ...]');
    process.exit(2);
  }
  const tunes = JSON.parse(readFileSync(join(ROOT, 'src/content/tunes.json'), 'utf8'));
  const instruments = new Map(JSON.parse(readFileSync(join(ROOT, 'src/content/instruments.json'), 'utf8')).map((row) => [row.id, row]));
  const chosen = ids.length === 0 ? tunes : ids.map((id) => {
    const tune = tunes.find((t) => t.id === id);
    if (tune === undefined) throw new Error(`no tune ${id}`);
    return tune;
  });
  mkdirSync(out, { recursive: true });
  for (const tune of chosen) {
    const { left, right, seconds } = render(tune, instruments);
    const { buffer, peak, rms, scale } = wav(left, right);
    const file = join(out, `${tune.id}.wav`);
    writeFileSync(file, buffer);
    const lowered = scale < 1 ? `, lowered ${(20 * Math.log10(scale)).toFixed(1)} dB` : '';
    console.log(`${file}  ${tune.role}  ${seconds.toFixed(1)} s  peak ${(20 * Math.log10(peak)).toFixed(1)} dBFS, RMS ${(20 * Math.log10(rms)).toFixed(1)} dBFS${lowered}`);
  }
}

main();
