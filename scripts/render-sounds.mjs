#!/usr/bin/env node
// `npm run sounds:render -- <out-dir> [sound-id ...]`: render the sound effects to WAV files to
// listen to them offline.
//
// `03-content/sounds.md` and `02-systems/24-ui-and-input.md` § Sound effects: each recipe goes
// through `src/platform/sound-synth.ts` itself (Node loads the TypeScript file as it is), so a WAV
// holds the very samples the game plays. Each file plays the sound five times, at the lowest, a
// middle and the highest pitch its Vary allows and then twice more at random ones, half a second
// apart. With no ids it renders every sound. The WAVs are for listening; nothing in the game reads
// them.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import { renderSound } from '../src/platform/sound-synth.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RATE = 44100;
const GAP_S = 0.5;

/** A constant of src/ui/constants.ts. */
function constant(name) {
  const text = readFileSync(join(ROOT, 'src/ui/constants.ts'), 'utf8');
  const m = new RegExp(`export const ${name} = ([0-9.]+);`).exec(text);
  if (m === null) throw new Error(`no constant ${name}`);
  return Number(m[1]);
}

/** A sample played at `rate` times its speed, by linear interpolation (a playback rate). */
function resample(data, rate) {
  const out = new Float32Array(Math.floor(data.length / rate));
  for (let n = 0; n < out.length; n += 1) {
    const at = n * rate;
    const i = Math.floor(at);
    const f = at - i;
    out[n] = (data[i] ?? 0) * (1 - f) + (data[i + 1] ?? 0) * f;
  }
  return out;
}

/** 16-bit mono PCM WAV. */
function wav(samples) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + samples.length * 2, 4);
  bytes.write('WAVE', 8);
  bytes.write('fmt ', 12);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, n) => bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + n * 2));
  return bytes;
}

function main() {
  const [outDir, ...ids] = process.argv.slice(2);
  if (outDir === undefined) {
    console.error('usage: node scripts/render-sounds.mjs <out-dir> [sound-id ...]');
    process.exit(2);
  }
  const sounds = JSON.parse(readFileSync(join(ROOT, 'src/content/sounds.json'), 'utf8'));
  const chosen = ids.length === 0 ? sounds : ids.map((id) => {
    const sound = sounds.find((s) => s.id === id);
    if (sound === undefined) throw new Error(`no sound ${id}`);
    return sound;
  });
  const maxSeconds = constant('SOUND_MAX_S');
  mkdirSync(outDir, { recursive: true });
  // A fixed sequence of random pitches, so two renders are the same.
  let state = 12345;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  for (const sound of chosen) {
    const sample = renderSound(sound, RATE, maxSeconds);
    const vary = sound.varyPercent / 100;
    const rates = [1 - vary, 1, 1 + vary, 1 + vary * (2 * random() - 1), 1 + vary * (2 * random() - 1)];
    const parts = rates.map((rate) => resample(sample, rate));
    const step = Math.round(GAP_S * RATE);
    const length = parts.reduce((sum, part) => sum + Math.max(part.length, step), 0);
    const out = new Float32Array(length);
    let at = 0;
    for (const part of parts) {
      out.set(part, at);
      at += Math.max(part.length, step);
    }
    const file = join(outDir, `${sound.id}.wav`);
    writeFileSync(file, wav(out));
    console.log(`${sound.id.padEnd(12)} ${(sample.length / RATE).toFixed(2)} s  ${file}`);
  }
}

main();
