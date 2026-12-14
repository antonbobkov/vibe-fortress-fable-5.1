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

/** The side of a page the sprites are packed into, px. */
const PAGE_PX = 1024;

/** The probe's work once: sprites drawn, filed by key and, with `pack`, copied row by row into pages as an atlas build packs its frames. */
export function probeWork(pack = false): number {
  const filed = new Map<string, number>();
  const kept: ProbeRaster[] = [];
  const pages: Uint8ClampedArray[] = [];
  let page = new Uint8ClampedArray(0);
  let x = PAGE_PX;
  let y = 0;
  let row = 0;
  let check = 0;
  for (let s = 0; s < 1200; s += 1) {
    const size = 24 + (s % 5) * 8;
    const key = `probe/${s % 37}/${size}/${s}`;
    const r = drawSprite(s, size);
    let v = 0;
    for (let k = 3; k < r.data.length; k += 64) v += r.data[k] as number;
    filed.set(key, v);
    check += filed.get(`probe/${(s * 7) % 37}/${size}/${s}`) ?? 0;
    if (!pack) continue;
    kept.push(r);
    if (x + size > PAGE_PX) { x = 0; y += row; row = 0; }
    if (pages.length === 0 || y + size > PAGE_PX) { page = new Uint8ClampedArray(PAGE_PX * PAGE_PX * 4); pages.push(page); x = 0; y = 0; row = 0; }
    for (let j = 0; j < size; j += 1) page.set(r.data.subarray(j * size * 4, (j + 1) * size * 4), ((y + j) * PAGE_PX + x) * 4);
    x += size;
    row = Math.max(row, size);
  }
  return check + filed.size + kept.length + pages.length;
}

/** How many times the probe's work is timed; the least is the runner's speed. */
export const PROBE_RUNS = 5;

/** The probe's least time over `runs` runs of its work, ms (one more run first, to compile it). */
export function probeMs(now: () => number, runs = PROBE_RUNS, pack = false): number {
  let sink = probeWork(pack);
  let least = Infinity;
  for (let k = 0; k < runs; k += 1) {
    const t0 = now();
    sink += probeWork(pack);
    least = Math.min(least, now() - t0);
  }
  if (sink < 0) throw new Error('runner probe: impossible sum');
  return least;
}
