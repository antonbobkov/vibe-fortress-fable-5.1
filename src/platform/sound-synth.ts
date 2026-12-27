/**
 * The sound effects' synthesizer of `03-content/sounds.md` § Recipes: a recipe rendered into one
 * short sample, a plain array of numbers, with no Web Audio at all. The game renders each sound
 * once, when it first plays, and `scripts/render-sounds.mjs` renders the same samples to WAV files.
 * It imports nothing, so that script can load it as it is.
 */

/** The fields of a `sounds` row the sample is made from. */
export interface SoundRecipe {
  readonly levelPercent: number;
  readonly toneHz: number;
  readonly partials: readonly number[];
  readonly tonePercent: number;
  readonly toneDecayMs: number;
  readonly glidePercent: number;
  readonly thudHz: number;
  readonly thudPercent: number;
  readonly thudDecayMs: number;
  readonly noiseHz: number;
  readonly noiseQ: number;
  readonly noisePercent: number;
  readonly noiseDecayMs: number;
  readonly hits: number;
  readonly hitGapMs: number;
  /** How long a strike takes to rise, ms; absent, {@link SOUND_ATTACK_S}. */
  readonly attackMs?: number;
  /** Each strike's pitch, times the recipe's; a strike past the last has 1. Absent: every strike has the recipe's. */
  readonly steps?: readonly number[];
}

/** Every layer rises to its peak in this long, seconds, unless its recipe says otherwise. */
export const SOUND_ATTACK_S = 0.002;
/** A layer is heard for this many of its decays (to about a thousandth). */
const DECAYS_HEARD = 7;
/** Each strike after the first is this much of the one before. */
const HIT_FALLOFF = 5 / 6;
/** The last few milliseconds fade to nothing, so a cut tail does not click. */
const TAIL_FADE_S = 0.005;
/** A sound longer than the longest sample is still ringing where it is cut: it fades over this long there. */
const CUT_FADE_S = 0.4;

/** A deterministic noise source (the reverb's generator in `audio.ts`), so a sound is the same every load. */
function noise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x80000000 - 1;
  };
}

/** How long a recipe's sample lasts, seconds, at most `maxSeconds`. */
export function soundSeconds(recipe: SoundRecipe, maxSeconds: number): number {
  return Math.min(maxSeconds, wholeSeconds(recipe));
}

/** How long it would take to die away. */
function wholeSeconds(recipe: SoundRecipe): number {
  const decays: number[] = [];
  if (recipe.toneHz > 0 && recipe.tonePercent > 0 && recipe.partials.length > 0) decays.push(recipe.toneDecayMs);
  if (recipe.thudHz > 0 && recipe.thudPercent > 0) decays.push(recipe.thudDecayMs);
  if (recipe.noiseHz > 0 && recipe.noisePercent > 0) decays.push(recipe.noiseDecayMs);
  const longest = Math.max(1, ...decays) / 1000;
  const strike = attackOf(recipe) + DECAYS_HEARD * longest;
  return (Math.max(1, recipe.hits) - 1) * (recipe.hitGapMs / 1000) + strike;
}

/** How long a recipe's strikes take to rise, seconds. */
function attackOf(recipe: SoundRecipe): number {
  return recipe.attackMs === undefined ? SOUND_ATTACK_S : recipe.attackMs / 1000;
}

/** The rise of a layer at `t` seconds into its strike: a straight line for a blow, a swell for a slow one. */
function attack(t: number, rise: number): number {
  if (t >= rise) return 1;
  return rise <= SOUND_ATTACK_S ? t / rise : 0.5 - 0.5 * Math.cos((Math.PI * t) / rise);
}

/**
 * Add one strike, starting at sample `from`, to `out`: the tone's partials, the thud and the band of
 * noise, each mixed at its share, `step` times its pitch and scaled by `loudness`.
 */
function strike(out: Float32Array, from: number, rate: number, recipe: SoundRecipe, loudness: number, seed: number, step: number): void {
  const length = out.length - from;
  const rise = attackOf(recipe);
  if (length <= 0) return;
  // Tone: the partials, each softer and shorter than the one before; the pitch glides over the decay.
  if (recipe.toneHz > 0 && recipe.tonePercent > 0 && recipe.toneDecayMs > 0) {
    const decay = recipe.toneDecayMs / 1000;
    const glide = recipe.glidePercent / 100;
    const share = (recipe.tonePercent / 100) * loudness;
    recipe.partials.forEach((ratio, k) => {
      const base = recipe.toneHz * step * ratio;
      if (base >= rate / 2) return;
      const partialDecay = decay / (1 + k * 0.5);
      const amplitude = share / (k + 1);
      let phase = 0;
      for (let n = 0; n < length; n += 1) {
        const t = n / rate;
        const freq = base * (1 - glide * (1 - Math.exp(-t / decay)));
        phase += (2 * Math.PI * Math.min(freq, rate / 2)) / rate;
        out[from + n] = (out[from + n] ?? 0) + amplitude * attack(t, rise) * Math.exp(-t / partialDecay) * Math.sin(phase);
      }
    });
  }
  // Thud: a sine that falls from its pitch to half of it.
  if (recipe.thudHz > 0 && recipe.thudPercent > 0 && recipe.thudDecayMs > 0) {
    const decay = recipe.thudDecayMs / 1000;
    const amplitude = (recipe.thudPercent / 100) * loudness;
    let phase = 0;
    for (let n = 0; n < length; n += 1) {
      const t = n / rate;
      const fall = Math.exp(-t / decay);
      phase += (2 * Math.PI * recipe.thudHz * step * (0.5 + 0.5 * fall)) / rate;
      out[from + n] = (out[from + n] ?? 0) + amplitude * attack(t, rise) * fall * Math.sin(phase);
    }
  }
  // Noise: white noise through a band-pass biquad (constant 0 dB peak gain).
  if (recipe.noiseHz > 0 && recipe.noisePercent > 0 && recipe.noiseDecayMs > 0) {
    const decay = recipe.noiseDecayMs / 1000;
    const amplitude = (recipe.noisePercent / 100) * loudness;
    const w0 = (2 * Math.PI * Math.min(recipe.noiseHz * step, rate * 0.45)) / rate;
    const alpha = Math.sin(w0) / (2 * Math.max(0.1, recipe.noiseQ));
    const a0 = 1 + alpha;
    const b0 = alpha / a0;
    const b2 = -alpha / a0;
    const a1 = (-2 * Math.cos(w0)) / a0;
    const a2 = (1 - alpha) / a0;
    const next = noise(seed);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    // The band keeps about sqrt(bandwidth) of white noise's level: bring it back towards one.
    const lift = Math.min(8, Math.sqrt(Math.max(0.1, recipe.noiseQ) * 2));
    for (let n = 0; n < length; n += 1) {
      const t = n / rate;
      const x0 = next();
      const y0 = b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = y0;
      out[from + n] = (out[from + n] ?? 0) + amplitude * lift * attack(t, rise) * Math.exp(-t / decay) * y0;
    }
  }
}

/**
 * A recipe's sample at `rate` samples a second: its strikes `hitGapMs` apart, each softer than the
 * one before and at its own step of the pitch, the whole scaled so that its loudest sample is `levelPercent` of full scale. The same
 * recipe and rate always give the same sample.
 */
export function renderSound(recipe: SoundRecipe, rate: number, maxSeconds: number): Float32Array {
  const out = new Float32Array(Math.max(1, Math.round(soundSeconds(recipe, maxSeconds) * rate)));
  const hits = Math.max(1, recipe.hits);
  for (let h = 0; h < hits; h += 1) {
    strike(out, Math.round((h * recipe.hitGapMs * rate) / 1000), rate, recipe, Math.pow(HIT_FALLOFF, h), 0x5eed + h * 7919, recipe.steps?.[h] ?? 1);
  }
  const fade = Math.min(out.length, Math.round((wholeSeconds(recipe) > maxSeconds ? CUT_FADE_S : TAIL_FADE_S) * rate));
  for (let n = 0; n < fade; n += 1) {
    const at = out.length - 1 - n;
    out[at] = (out[at] ?? 0) * (n / fade);
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) {
    const scale = recipe.levelPercent / 100 / peak;
    for (let n = 0; n < out.length; n += 1) out[n] = (out[n] ?? 0) * scale;
  }
  return out;
}
