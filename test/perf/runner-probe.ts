/**
 * T-1202: how fast the runner is, by a fixed piece of work timed in the same process as a budget it scales.
 *
 * GitHub's runners come in speed bands: the same atlas build takes about 850, 1,200 or 1,500 ms by runner. A budget in
 * plain milliseconds then fails a slow runner on its speed alone. The probe is work that never changes with the game:
 * the kind of work the code-drawn art does (a raster's pixels set and blended through small closures, colours packed
 * and hashed, points made as small objects, sprites looked up by string keys), written here and not imported, so that
 * neither a faster nor a slower game makes the probe faster or slower with it.
 */

/** A pixel buffer of the probe's own, as the sprite raster is. */
class ProbeRaster {
  readonly data: Uint8ClampedArray;
  constructor(readonly width: number, readonly height: number) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  set(x: number, y: number, c: number, alpha: number): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const at = (y * this.width + x) * 4;
    const d = this.data;
    const a0 = (d[at + 3] as number) / 255;
    const outA = alpha + a0 * (1 - alpha);
    const mixed = (src: number, dst: number): number => (src * alpha + dst * a0 * (1 - alpha)) / outA;
    d[at] = mixed((c >> 16) & 255, d[at] as number);
    d[at + 1] = mixed((c >> 8) & 255, d[at + 1] as number);
    d[at + 2] = mixed(c & 255, d[at + 2] as number);
    d[at + 3] = outA * 255;
  }
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const rgb = (r: number, g: number, b: number): number => (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);

function hash01(a: number, b: number, c: number): number {
  let h = 0x811c9dc5;
  for (const n of [a, b, c]) {
    h ^= n | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

interface Pt { readonly x: number; readonly y: number }

/** One sprite's worth of drawing: a shaded diamond with a noisy face, its outline as points. */
function drawSprite(seed: number, size: number): ProbeRaster {
  const r = new ProbeRaster(size, size);
  const shader = (u: number, v: number, px: number, py: number): number => {
    const n = hash01(seed, px, py);
    const light = 0.6 + 0.4 * u - 0.2 * v + 0.1 * n;
    return rgb(140 * light, 110 * light, 80 * light);
  };
  const outline: Pt[] = [];
  const half = size / 2;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const u = (px - half) / half;
      const v = (py - half) / half;
      if (Math.abs(u) + Math.abs(v) > 1) continue;
      r.set(px, py, shader(u, v, px, py), 0.75 + 0.25 * hash01(px, py, seed));
      if (Math.abs(u) + Math.abs(v) > 0.9) outline.push({ x: px, y: py });
    }
  }
  for (const p of outline) r.set(p.x, p.y + 1, 0x202020, 0.5);
  return r;
}

/** The probe's work once: sprites drawn and filed by key, as an atlas build does. */
export function probeWork(): number {
  const filed = new Map<string, number>();
  let check = 0;
  for (let s = 0; s < 1200; s += 1) {
    const size = 24 + (s % 5) * 8;
    const key = `probe/${s % 37}/${size}/${s}`;
    const r = drawSprite(s, size);
    let v = 0;
    for (let k = 3; k < r.data.length; k += 64) v += r.data[k] as number;
    filed.set(key, v);
    check += filed.get(`probe/${(s * 7) % 37}/${size}/${s}`) ?? 0;
  }
  return check + filed.size;
}

/** How many times the probe's work is timed; the least is the runner's speed. */
export const PROBE_RUNS = 5;

/** The probe's least time over `runs` runs of its work, ms (one more run first, to compile it). */
export function probeMs(now: () => number, runs = PROBE_RUNS): number {
  let sink = probeWork();
  let least = Infinity;
  for (let k = 0; k < runs; k += 1) {
    const t0 = now();
    sink += probeWork();
    least = Math.min(least, now() - t0);
  }
  if (sink < 0) throw new Error('runner probe: impossible sum');
  return least;
}

/** Diagnostic kernels (T-1202 calibration): each one's least time over 5 runs, ms. */
export function probeKernels(now: () => number): Record<string, number> {
  const least = (f: () => number): number => {
    let sink = f();
    let best = Infinity;
    for (let k = 0; k < 5; k += 1) { const t = now(); sink += f(); best = Math.min(best, now() - t); }
    if (sink === -1) throw new Error('x');
    return best;
  };
  const int = (): number => {
    const page = new Uint32Array(512 * 512);
    let h = 7;
    for (let q = 0; q < 8; q += 1) for (let k = 0; k < page.length; k += 1) { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + k; page[k] = h; }
    const out = new Uint32Array(512 * 512);
    for (let r = 0; r < 400; r += 1) for (let y = 0; y < 64; y += 1) out.set(page.subarray((y + r) * 512, (y + r) * 512 + 256), ((y * 7 + r) % 448) * 512 + (r % 2) * 256);
    return (out[1000] as number) + (page[7] as number);
  };
  const alloc = (): number => {
    const objs: { x: number; y: number; c: string }[] = [];
    for (let k = 0; k < 150_000; k += 1) objs.push({ x: k, y: k * 2, c: k % 3 === 0 ? 'a' : 'b' });
    const m = new Map<string, { x: number; y: number; c: string }>();
    for (let k = 0; k < 30_000; k += 1) m.set(`key/${k % 977}/${k}`, objs[k] as { x: number; y: number; c: string });
    const nums = objs.slice(0, 60_000).map((o) => (o.x * 7919) % 10007);
    nums.sort((a, b) => a - b);
    return m.size + (nums[100] as number);
  };
  const float = (): number => {
    let s = 0;
    for (let k = 0; k < 2_000_000; k += 1) s += Math.floor(Math.sqrt(k) * 1.7) + Math.round((k % 255) * 0.37);
    return s;
  };
  return { raster: least(() => probeWork()), int: least(int), alloc: least(alloc), float: least(float) };
}
