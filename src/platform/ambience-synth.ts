/**
 * The ambience's loops of `02-systems/26-audio.md` § Ambience: a few seconds of wind, rain, cave air,
 * magma rumble, falling water, fire or a hall at its feast, made in code from a fixed seed into a plain array of numbers, with no Web Audio
 * at all. Its end runs into its start, so it loops without a seam. The game renders each loop once,
 * when it is first wanted. It imports nothing.
 */

/** The loops of the ambience's layers. */
export type AmbienceLoop = 'wind' | 'rain' | 'cave' | 'magma' | 'fall' | 'fire' | 'feast';

/** Every loop there is, in the order of 26 § Ambience's layer table. */
export const AMBIENCE_LOOPS: readonly AmbienceLoop[] = ['wind', 'rain', 'cave', 'magma', 'fall', 'fire', 'feast'];

/** The seconds at the end of a render that are crossfaded into its start. */
const SEAM_S = 0.5;
/** The loudest sample of a loop. */
const PEAK = 0.9;

/** A deterministic noise source (the reverb's generator in `audio.ts`), so a loop is the same every load. */
function noise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x80000000 - 1;
  };
}

/** A one-pole low-pass filter's coefficient at `hz`. */
function onePole(hz: number, rate: number): number {
  return 1 - Math.exp((-2 * Math.PI * hz) / rate);
}

/**
 * A state-variable band-pass whose centre may move each sample: `step(x, hz)` returns the band at
 * `hz`; `damping` is its width (lower: sharper).
 */
function bandPass(rate: number, damping: number): (x: number, hz: number) => number {
  let low = 0;
  let band = 0;
  return (x, hz) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, rate / 6)) / rate);
    low += f * band;
    const high = x - low - damping * band;
    band += f * high;
    return band;
  };
}

/** One sample of a loop at `t` seconds, from its generators. */
type Voice = (t: number) => number;

/** Wind: noise through a slowly swept band, with a slow swell, over a faint low roar. */
function wind(rate: number, length: number): Voice {
  const white = noise(0x51d);
  const band = bandPass(rate, 0.9);
  const lowK = onePole(180, rate);
  let low = 0;
  return (t) => {
    const x = white();
    const sweep = 260 + 380 * (0.5 + 0.5 * Math.sin((2 * Math.PI * 2 * t) / length));
    const swell = 0.55 + 0.45 * Math.pow(Math.sin((Math.PI * 3 * t) / length), 2);
    low += lowK * (x - low);
    return swell * (band(x, sweep) * 0.8 + low * 0.6);
  };
}

/** Rain: a hiss of high noise with fine drops in it. */
function rain(rate: number): Voice {
  const white = noise(0x7a1);
  const drops = noise(0x7a2);
  const highK = onePole(1500, rate);
  const topK = onePole(7000, rate);
  let below = 0;
  let top = 0;
  let drop = 0;
  const dropDecay = Math.exp(-1 / (0.003 * rate));
  const dropChance = 70 / rate;
  return () => {
    const x = white();
    below += highK * (x - below);
    top += topK * (x - below - top);
    if ((drops() + 1) / 2 < dropChance) drop += drops() * 0.9;
    drop *= dropDecay;
    return top * 0.5 + drop * x;
  };
}

/** Cave air: a low, hollow room tone that swells slowly. */
function cave(rate: number, length: number): Voice {
  const white = noise(0xca5);
  const lowK = onePole(200, rate);
  const hollow = bandPass(rate, 0.08);
  let brown = 0;
  let low = 0;
  return (t) => {
    brown = brown * 0.995 + white() * 0.05;
    low += lowK * (brown - low);
    const swell = 0.7 + 0.3 * Math.sin((2 * Math.PI * t) / length);
    return swell * (low + hollow(brown, 110) * 0.15);
  };
}

/** Magma: a deep rumble that throbs slowly, with a few heavy blurps in it. */
function magma(rate: number, length: number): Voice {
  const white = noise(0x3a6);
  const lowK = onePole(90, rate);
  const blurps = [0.13, 0.41, 0.62, 0.86].map((share, k) => ({ at: share * length, hz: 50 + k * 9 }));
  let brown = 0;
  let low = 0;
  return (t) => {
    brown = brown * 0.996 + white() * 0.05;
    low += lowK * (brown - low);
    const throb = 0.6 + 0.4 * Math.pow(Math.sin((Math.PI * 2 * t) / length), 2);
    let blurp = 0;
    for (const b of blurps) {
      const since = t - b.at;
      if (since >= 0 && since < 1.2) blurp += Math.exp(-since / 0.25) * Math.sin(2 * Math.PI * b.hz * since * (1 - 0.2 * since));
    }
    return throb * low + blurp * 0.25;
  };
}

/** Falling water: a broad rush with weight under it, that thickens and thins as the water comes down in gusts. */
function fall(rate: number, length: number): Voice {
  const white = noise(0xfa1);
  const bodyK = onePole(900, rate);
  const deepK = onePole(140, rate);
  const topK = onePole(3200, rate);
  let body = 0;
  let deep = 0;
  let top = 0;
  return (t) => {
    const x = white();
    top += topK * (x - top);
    body += bodyK * (top - body);
    deep += deepK * (x - deep);
    const turn = (2 * Math.PI * t) / length;
    const gust = 0.85 + 0.09 * Math.sin(5 * turn) + 0.06 * Math.sin(13 * turn + 1);
    return gust * (body * 0.8 + (top - body) * 0.22) + deep * 0.9;
  };
}

/** Fire: a low breath of flame that flutters, and wood that cracks in it now and then. */
function fire(rate: number, length: number): Voice {
  const white = noise(0xf12);
  const chance = noise(0xf13);
  const flameK = onePole(420, rate);
  const flutterK = onePole(7, rate);
  const crackle = bandPass(rate, 0.6);
  const snapDecay = Math.exp(-1 / (0.004 * rate));
  const snapChance = 5 / rate;
  let near = 0;
  let flame = 0;
  let flutter = 0;
  let snap = 0;
  return (t) => {
    const x = white();
    near += flameK * (x - near);
    flame += flameK * (near - flame);
    flutter += flutterK * (chance() - flutter);
    if ((chance() + 1) / 2 < snapChance) snap = 0.25 + 0.75 * Math.pow((chance() + 1) / 2, 3);
    snap *= snapDecay;
    const swell = 0.8 + 0.2 * Math.sin((2 * Math.PI * 3 * t) / length);
    return swell * flame * Math.max(0.3, 1 + 14 * flutter) + crackle(x * snap, 1500) * 0.5;
  };
}

/**
 * A hall at its feast, heard through stone: a few low voices that talk past one another, no word of
 * them to be made out, over the warm hum of a room full of people.
 */
function feast(rate: number, length: number): Voice {
  const white = noise(0xfea);
  const talkers = [98, 112, 126, 147, 175, 208].map((hz, k) => ({ hz, next: noise(0xb00 + k), phase: k / 6, until: 0, open: 0, loud: 0, bend: 1 }));
  const openK = onePole(6, rate);
  const throat = bandPass(rate, 0.5);
  const mouth = bandPass(rate, 0.35);
  const farK = onePole(900, rate);
  const humK = onePole(260, rate);
  let far = 0;
  let hum = 0;
  return (t) => {
    let voices = 0;
    for (const v of talkers) {
      // A syllable, or the wait before the next; now and then a longer one, to listen.
      if (t >= v.until) {
        const speaks = v.open <= 0 ? v.next() > -0.35 : v.next() > 0.45;
        v.open = speaks ? 0.5 + 0.5 * Math.abs(v.next()) : 0;
        v.bend = 1 + 0.12 * v.next();
        v.until = t + (speaks ? 0.12 + 0.1 * (v.next() + 1) : 0.07 + 0.35 * Math.pow((v.next() + 1) / 2, 2));
      }
      v.loud += openK * (v.open - v.loud);
      v.phase += (v.hz * v.bend) / rate;
      if (v.phase >= 1) v.phase -= 1;
      voices += v.loud * (2 * v.phase - 1);
    }
    const spoken = throat(voices, 480) + mouth(voices, 1050) * 0.35;
    far += farK * (spoken - far);
    hum += humK * (white() - hum);
    return far * 0.4 + hum * (0.5 + 0.1 * Math.sin((2 * Math.PI * 2 * t) / length));
  };
}

const VOICES: Readonly<Record<AmbienceLoop, (rate: number, seconds: number) => Voice>> = { wind, rain, cave, magma, fall, fire, feast };

/**
 * A loop of `seconds` at `rate` samples a second, peaking at {@link PEAK}: the same loop and rate
 * always give the same samples, and the last sample runs into the first.
 */
export function renderLoop(loop: AmbienceLoop, rate: number, seconds: number): Float32Array {
  const length = Math.max(1, Math.round(seconds * rate));
  const seam = Math.min(Math.round(SEAM_S * rate), Math.floor(length / 2));
  const voice = VOICES[loop](rate, seconds);
  const raw = new Float32Array(length + seam);
  for (let n = 0; n < raw.length; n += 1) raw[n] = voice(n / rate);
  // The samples past the end fade into the start, at equal power (the two are unrelated noise).
  const out = raw.slice(0, length);
  for (let n = 0; n < seam; n += 1) {
    const share = n / seam;
    out[n] = (raw[n] ?? 0) * Math.sqrt(share) + (raw[length + n] ?? 0) * Math.sqrt(1 - share);
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let n = 0; n < out.length; n += 1) out[n] = ((out[n] ?? 0) * PEAK) / peak;
  return out;
}
