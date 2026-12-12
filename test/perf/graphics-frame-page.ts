/**
 * T-968: the browser half of the graphical map's frame measurement, loaded into a page of the Vite
 * dev server by `graphics-frame.spec.ts`. It loads a fixture save, builds the atlas as the game
 * does, and for each of `graphics-frame.ts`'s cases builds the frame's draw list and draws it with
 * the canvas backend onto a 1920 × 1080 canvas, timing the build and the draw apart. The draw is
 * timed up to a one-pixel read of the canvas, which waits for the drawing to finish; the read
 * alone is timed too and reported beside it.
 *
 * T-1052: after the cases it counts the bytes the graphical map holds (`graphics-memory.ts`): the
 * atlas's pages, each case's backend's caches, and those of one backend that draws every case in
 * turn as a session would (the still view, a turn, a level down, a new season), with
 * `performance.memory` where Chromium gives it.
 *
 * T-1051: each frame over 8 ms is marked on the page's timeline (`performance.measure`, named for
 * its case and number), so a trace of the page (`graphics-frame.spec.ts` with `GRAPHICS_TRACE`)
 * shows what else ran in it, a garbage collection or nothing; T-1090: every frame is marked too
 * (`frame: ` and the same name), so a profile of the page reports what a case's frames spend.
 * T-1115: last, the game at 4× at zoom 1, the whole fortress in view.
 */

import { loadGame } from '@app/game-save';
import { loadContent } from '@content/loader';
import { domCanvasFactory } from '@platform/canvas';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { FrameComposer } from '@render/iso/backend-composite';
import type { DrawList } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { atlasBytes, type AtlasBytes, type BackendBytes, backendBytes, backendTotal } from './graphics-memory';
import { installProbe, meanProbe, type Probe, probeLine, takeProbe } from './graphics-probe';
import { AFTER, FRAME_CASES, frameBench, type FrameBench, FRAMES, KEPT, statsOf, VIEW_H, VIEW_W } from './graphics-frame';

void ART_MODULES;

/** The median and range of a case's kept frames: the build, the draw and the two together, ms. */
export interface PageTimes {
  readonly build: readonly [number, number, number];
  readonly draw: readonly [number, number, number];
  readonly frame: readonly [number, number, number];
  /** The draw of the same lists without their moving and top ops: the static layers' blits alone. */
  readonly drawStatic: readonly [number, number, number];
  readonly moving: number;
  readonly layers: number;
  /** T-1051: where the kept frames' time went, on the mean ({@link probeLine}). */
  readonly parts: string;
  /** The kept frames over 8 ms: their number in the case, time and parts. */
  readonly slow: readonly string[];
}

export interface PageResult {
  readonly fixture: string;
  readonly atlasMs: number;
  /** The one-pixel read alone, ms (median). */
  readonly readMs: number;
  readonly still: PageTimes;
  readonly moved: PageTimes | null;
  /** T-1075: the game at 4× in a snowfall (`FrameBench.snowfall`). */
  readonly snowfall: PageTimes;
  /** The same with no snow: the game at 4×, its reference. */
  readonly played: PageTimes;
  /** T-1115: the game at 4× at zoom 1, the whole fortress in view. */
  readonly playedZoom1: PageTimes;
  /** T-1115 experiment: the zoom-1 case drawn each way, in turn. */
  readonly variants: readonly { readonly name: string; readonly t: PageTimes }[];
  readonly census: readonly string[];
  /** Each of the first frames after a quarter turn, a level down and a new season: build + draw, ms. */
  readonly turn: readonly number[];
  readonly level: readonly number[];
  readonly season: readonly number[];
  /** The first frame after a turn, and after a level down, that shows the new view (0: none of them). */
  readonly turnShown: number;
  readonly levelShown: number;
  /** The frames drawn again by a backend that blits every layer's own canvas: how many pixels differ, and by how much at most. */
  readonly compared: { readonly frames: number; readonly pixels: number; readonly maxDelta: number };
  /** T-1052: the bytes held after the cases. */
  readonly memory: PageMemory;
  /** T-1051: where each frame's time went after a turn, a level down and a new season ({@link probeLine}). */
  readonly turnParts: readonly string[];
  readonly levelParts: readonly string[];
  readonly seasonParts: readonly string[];
  /** T-1059: the first frame after a new season (as after a lighting step) whose layers are all built again (0: none of them). */
  readonly seasonSettled: number;
}

/** The bytes the graphical map holds (T-1052). */
export interface PageMemory {
  readonly atlas: AtlasBytes;
  /** The most any one case's backend held. */
  readonly caseMax: BackendBytes;
  /** One backend that drew every case in turn. */
  readonly session: BackendBytes;
  /** Chromium's `performance.memory` after the cases, bytes; null where it is not given. */
  readonly heap: { readonly used: number; readonly total: number } | null;
}

/** The game's painter's clock, which the backends weigh a held view's drawing by. */
const clock = (): number => performance.now();

/** The case being timed, for the marks of its long frames, and its frame's number. */
let caseName = '';
let caseFrame = 0;

/**
 * T-1051: the spec's sampling heap profiler, when it runs (`GRAPHICS_ALLOC`): each case sampled apart,
 * from its mark to the next (null: stop).
 */
const allocMark = async (label: string | null): Promise<void> => {
  const f = (globalThis as { __graphicsAlloc?: (label: string | null) => Promise<void> }).__graphicsAlloc;
  if (f !== undefined) await f(label);
};

const stats = (xs: readonly number[]): [number, number, number] => {
  const s = xs.slice(-KEPT).sort((a, b) => a - b);
  return [s[Math.floor(s.length / 2)] as number, s[0] as number, s[s.length - 1] as number];
};

export async function run(fixture: string): Promise<PageResult> {
  installProbe();
  const registry = loadContent();
  const palette = new Palette(registry);
  const baseFactory = domCanvasFactory(document);
  // T-1115 census: each canvas tagged with the function that made it.
  const tags = new WeakMap<object, string>();
  const tagOf = (): string => {
    const st = new Error().stack ?? '';
    for (const name of ['TintCache', 'stackOn', 'silhouetteCanvas', 'FrameComposer.surface', 'SpriteAtlas.canvases', 'drawHeldOps', 'CanvasBackend.render', 'CanvasBackend.patch']) if (st.includes(name)) return name;
    return 'other';
  };
  const factory = ((w: number, h: number) => {
    const c = baseFactory(w, h);
    if (censusOn) tags.set(c, tagOf());
    return c;
  }) as typeof baseFactory;
  let censusOn = true;
  const font = new Uint8Array(await (await fetch('/src/assets/unscii-8.ttf')).arrayBuffer());
  const t0 = performance.now();
  const atlas = SpriteAtlas.build(registry, palette, factory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
  const atlasMs = performance.now() - t0;
  const bytes = new Uint8Array(await (await fetch(`/test/fixtures/${fixture}`)).arrayBuffer());
  const { game } = await loadGame(bytes, { registry, now: () => 0 });
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const read = (): void => void ctx.getImageData(VIEW_W >> 1, VIEW_H >> 1, 1, 1);
  // The same lists drawn by a backend that blits every layer's own canvas, compared pixel by pixel.
  const reference = document.createElement('canvas');
  reference.width = VIEW_W;
  reference.height = VIEW_H;
  const refCtx = reference.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const compared = { frames: 0, pixels: 0, maxDelta: 0 };
  const compare = (backend: CanvasBackend, list: DrawList): void => {
    // Drawn until every layer has its canvas: a layer past the frame's redraws is drawn op by op, which blends otherwise.
    for (let k = 0; k < 40; k += 1) backend.draw(refCtx as unknown as IsoCtx, list, 0, 0);
    const a = ctx.getImageData(0, 0, VIEW_W, VIEW_H).data;
    const b = refCtx.getImageData(0, 0, VIEW_W, VIEW_H).data;
    compared.frames += 1;
    for (let p = 0; p < a.length; p += 4) {
      const d = Math.max(Math.abs((a[p] as number) - (b[p] as number)), Math.abs((a[p + 1] as number) - (b[p + 1] as number)), Math.abs((a[p + 2] as number) - (b[p + 2] as number)));
      if (d === 0) continue;
      compared.pixels += 1;
      compared.maxDelta = Math.max(compared.maxDelta, d);
    }
  };
  const reads: number[] = [];
  for (let k = 0; k < 20; k += 1) {
    const r0 = performance.now();
    read();
    reads.push(performance.now() - r0);
  }
  const c = FRAME_CASES[fixture];
  if (c === undefined) throw new Error(`no frame case for ${fixture}`);
  const deps = { registry, palette, atlas };
  const one = (b: FrameBench, backend: CanvasBackend): [number, number, DrawList] => {
    const a = performance.now();
    const list = b.build(backend.behind);
    const m = performance.now();
    backend.draw(ctx as unknown as IsoCtx, list, 0, 0);
    read();
    const end = performance.now();
    caseFrame += 1;
    if (end - a > 8) performance.measure(`frame over 8 ms: ${caseName} ${caseFrame}`, { start: a, end });
    performance.measure(`frame: ${caseName} ${caseFrame}`, { start: a, end });
    return [m - a, end - m, list];
  };
  const backends: CanvasBackend[] = [];
  interface Env { readonly game: typeof game; readonly atlas: SpriteAtlas; readonly factory: typeof factory }
  const runCase = (name: string, each: (b: FrameBench) => void, zoom?: number, env: Env = { game, atlas, factory }): PageTimes => {
    caseName = `${fixture} ${name}`;
    caseFrame = 0;
    const b = frameBench(env.game, c, { registry, palette, atlas: env.atlas }, zoom);
    const backend = new CanvasBackend(env.atlas, env.factory, palette, { clock });
    backends.push(backend);
    const bareBackend = new CanvasBackend(env.atlas, env.factory, palette, { clock });
    const refBackend = new CanvasBackend(env.atlas, env.factory, palette, { compose: false });
    const builds: number[] = [];
    const draws: number[] = [];
    const statics: number[] = [];
    let list: DrawList | null = null;
    const probes: Probe[] = [];
    for (let f = 0; f < FRAMES; f += 1) {
      each(b);
      takeProbe();
      const [bt, dt, l] = one(b, backend);
      probes.push(takeProbe());
      builds.push(bt);
      draws.push(dt);
      list = l;
      if (f % 10 === 9) compare(refBackend, l);
      const bare: DrawList = { ...l, levels: l.levels.map((v) => ({ ...v, moving: [] })), top: [] };
      const s0 = performance.now();
      bareBackend.draw(ctx as unknown as IsoCtx, bare, 0, 0);
      read();
      statics.push(performance.now() - s0);
    }
    const s = statsOf(list as DrawList);
    const parts = probeLine(meanProbe(probes.slice(-KEPT)));
    const slow: string[] = [];
    for (let k = FRAMES - KEPT; k < FRAMES; k += 1) {
      const t = (builds[k] as number) + (draws[k] as number);
      if (t > 8) slow.push(`${k + 1}: ${t.toFixed(2)} ms: ${probeLine(probes[k] as Probe)}`);
    }
    return { build: stats(builds), draw: stats(draws), frame: stats(builds.map((x, k) => x + (draws[k] as number))), drawStatic: stats(statics), moving: s.moving, layers: s.layers, parts, slow };
  };
  const after = (name: string, change: (b: FrameBench) => void): { times: number[]; shown: number; settled: number; parts: string[] } => {
    caseName = `${fixture} ${name} (before)`;
    caseFrame = 0;
    const b = frameBench(game, c, deps);
    const backend = new CanvasBackend(atlas, factory, palette, { clock });
    backends.push(backend);
    const refBackend = new CanvasBackend(atlas, factory, palette, { compose: false });
    for (let f = 0; f < 5; f += 1) refBackend.draw(refCtx as unknown as IsoCtx, one(b, backend)[2], 0, 0);
    change(b);
    caseName = `${fixture} ${name}`;
    caseFrame = 0;
    const times: number[] = [];
    const lists: DrawList[] = [];
    const parts: string[] = [];
    let shown = 0;
    let settled = 0;
    for (let f = 0; f < AFTER; f += 1) {
      takeProbe();
      const [bt, dt, l] = one(b, backend);
      parts.push(probeLine(takeProbe()));
      times.push(bt + dt);
      lists.push(l);
      if (shown === 0 && b.shows()) shown = f + 1;
      if (settled === 0 && b.settled()) settled = f + 1;
    }
    // Compared after the timed frames: the last one, which the composed runs reached frame by frame.
    compare(refBackend, lists[lists.length - 1] as DrawList);
    return { times, shown, settled, parts };
  };
  await allocMark(`${fixture} still`);
  const still = runCase('still', () => undefined);
  const probe = frameBench(game, c, deps);
  await allocMark(`${fixture} moved`);
  const moved = probe.item === null ? null : runCase('moved', (b) => b.move());
  await allocMark(`${fixture} turn`);
  const turn = after('turn', (b) => b.turn());
  await allocMark(`${fixture} level`);
  const level = after('level', (b) => b.levelDown());
  await allocMark(`${fixture} season`);
  const seasonAfter = after('season', (b) => b.season());
  const season = seasonAfter.times;
  // One backend through every case in turn, each change drawn until its layers are built.
  const session = new CanvasBackend(atlas, factory, palette, { clock });
  const sb = frameBench(game, c, deps);
  await allocMark(`${fixture} session`);
  caseName = `${fixture} session`;
  caseFrame = 0;
  const settle = (): void => {
    for (let f = 0; f < AFTER; f += 1) one(sb, session);
  };
  settle();
  for (const change of [(): void => sb.turn(), (): void => sb.turn(), (): void => sb.turn(), (): void => sb.turn(), (): void => sb.levelDown(), (): void => sb.season()]) {
    change();
    settle();
  }
  const caseMax = backends.map(backendBytes).reduce((a, x) => (backendTotal(x) > backendTotal(a) ? x : a));
  const pm = (performance as unknown as { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } }).memory;
  const memory: PageMemory = { atlas: atlasBytes(atlas, true), caseMax, session: backendBytes(session), heap: pm === undefined ? null : { used: pm.usedJSHeapSize, total: pm.totalJSHeapSize } };
  // Last: it steps the world and changes its snow.
  await allocMark(`${fixture} at 4×`);
  const played = runCase('at 4×', (b) => b.snowfall(false));
  await allocMark(`${fixture} at 4× in a snowfall`);
  const snowfall = runCase('at 4× in a snowfall', (b) => b.snowfall());
  await allocMark(`${fixture} at 4× at zoom 1`);
  const playedZoom1 = runCase('at 4× at zoom 1', (b) => b.snowfall(false), 1);
  const variants: { name: string; t: PageTimes }[] = [];
  // Micro-benchmark: sub-rect blits from each kind of source canvas.
  const micro: string[] = [];
  {
    const keptMap = (backends[backends.length - 1] as unknown as { kept: Map<string, { canvas: HTMLCanvasElement }> }).kept;
    const layer = [...keptMap.values()].map((k) => k.canvas).sort((a, b) => b.width * b.height - a.width * a.height)[0] as HTMLCanvasElement;
    const page = atlas.canvases()[0] as unknown as HTMLCanvasElement;
    const mk = (w: number, h: number, opts?: CanvasRenderingContext2DSettings): [HTMLCanvasElement, CanvasRenderingContext2D] => {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      return [cv, cv.getContext('2d', opts) as CanvasRenderingContext2D];
    };
    const [byDraw, byDrawCtx] = mk(layer.width, layer.height);
    byDrawCtx.drawImage(layer, 0, 0);
    const [byPut, byPutCtx] = mk(layer.width, layer.height);
    byPutCtx.putImageData((layer.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, layer.width, layer.height), 0, 0);
    const [cpuPut, cpuPutCtx] = mk(layer.width, layer.height, { willReadFrequently: true });
    cpuPutCtx.putImageData((layer.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, layer.width, layer.height), 0, 0);
    const [small, smallCtx] = mk(40, 40);
    smallCtx.fillStyle = '#884422';
    smallCtx.fillRect(4, 4, 30, 30);
    const bitmap = await createImageBitmap(layer);
    const [dest, d] = mk(2048, 1208);
    const [cdest, cd] = mk(2048, 1208, { willReadFrequently: true });
    const sources: [string, CanvasImageSource, number, number][] = [['atlas page', page, page.width, page.height], ['layer', layer, layer.width, layer.height], ['layer copied by drawImage', byDraw, layer.width, layer.height], ['layer copied by putImageData', byPut, layer.width, layer.height], ['layer on a cpu canvas', cpuPut, layer.width, layer.height], ['small canvas', small, 40, 40], ['layer as ImageBitmap', bitmap, layer.width, layer.height]];
    let seed = 1;
    const rnd = (n: number): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % Math.max(1, n);
    };
    for (const [dname, dc] of [['frame', d], ['cpu frame', cd]] as const) {
      for (const clip of [false, true]) {
        for (const [name, src, w, h] of sources) {
          const N = 1000;
          dc.save();
          if (clip) {
            dc.beginPath();
            for (let k = 0; k < 150; k += 1) dc.rect(rnd(1900), rnd(1100), 8 * (1 + rnd(6)), 8 * (1 + rnd(6)));
            dc.clip();
          }
          dc.getImageData(0, 0, 1, 1);
          const t = performance.now();
          for (let k = 0; k < N; k += 1) dc.drawImage(src, rnd(w - 40), rnd(h - 40), 40, 40, rnd(1900), rnd(1100), 40, 40);
          const mid = performance.now();
          dc.getImageData(0, 0, 1, 1);
          const end = performance.now();
          dc.restore();
          micro.push(`${dname}${clip ? ' under a clip of 150 rects' : ''}, from ${name} (${w}×${h}): ${(((mid - t) * 1000) / N).toFixed(2)} µs a call + flush ${(((end - mid) * 1000) / N).toFixed(2)} µs a call`);
        }
      }
    }
    void dest;
    void cdest;
  }
  FrameComposer.byRect = false;
  FrameComposer.skipFill = true;
  const setWay = (w: string): void => {
    CanvasBackend.exp.alpha = w.includes('alpha');
    CanvasBackend.exp.readLayers = w.includes('read');
    FrameComposer.exp.allBase = w.includes('allbase');
  };
  const cpuFactory = ((w: number, h: number) => {
    const cv = factory(w, h);
    (cv as unknown as HTMLCanvasElement).getContext('2d', { willReadFrequently: true });
    return cv;
  }) as typeof factory;
  const cpuAtlas = SpriteAtlas.build(registry, palette, cpuFactory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
  const envOf = async (w: string): Promise<Env> => ({ game: (await loadGame(bytes, { registry, now: () => 0 })).game, atlas: w.includes('cpu') ? cpuAtlas : atlas, factory: w.includes('cpu') ? cpuFactory : factory });
  const ways = ['none', 'read', 'allbase', 'allbase', 'read', 'none'];
  for (const w of ways) {
    setWay(w);
    variants.push({ name: w, t: runCase(`at 4× at zoom 1 (${w})`, (b) => b.snowfall(false), 1, await envOf(w)) });
  }
  {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    variants.push({ name: `webgl renderer: ${gl === null || gl === undefined ? 'none' : String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))}`, t: variants[0]!.t });
  }
  // The census: every 2D context call timed, by method and (for drawImage) by the source canvas's maker and the target.
  const proto = CanvasRenderingContext2D.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
  const census = new Map<string, { n: number; ms: number; px: number }>();
  let counting = false;
  const add = (k: string, ms: number, px: number): void => {
    const e = census.get(k);
    if (e === undefined) census.set(k, { n: 1, ms, px });
    else {
      e.n += 1;
      e.ms += ms;
      e.px += px;
    }
  };
  const originals: [string, (...a: unknown[]) => unknown][] = [];
  for (const name of ['drawImage', 'fillRect', 'clearRect', 'save', 'restore', 'clip', 'rect', 'beginPath', 'putImageData', 'createImageData', 'getImageData']) {
    const orig = proto[name] as (...a: unknown[]) => unknown;
    originals.push([name, orig]);
    proto[name] = function (this: CanvasRenderingContext2D, ...a: unknown[]): unknown {
      if (!counting) return orig.apply(this, a);
      const t = performance.now();
      const r = orig.apply(this, a);
      const dt = performance.now() - t;
      if (name === 'drawImage') {
        const src = a[0] as object;
        const target = this.canvas === canvas ? 'screen' : (tags.get(this.canvas) ?? 'untagged');
        const w = (a.length >= 9 ? a[7] : a.length >= 5 ? a[3] : (src as HTMLCanvasElement).width) as number;
        const h = (a.length >= 9 ? a[8] : a.length >= 5 ? a[4] : (src as HTMLCanvasElement).height) as number;
        const px = w * h;
        const bucket = px < 1024 ? '<1k' : px < 16384 ? '<16k' : px < 262144 ? '<256k' : '>=256k';
        add(`drawImage ${tags.get(src) ?? 'untagged'} -> ${target} ${bucket}`, dt, px);
      } else add(`${name} on ${this.canvas === canvas ? 'screen' : (tags.get(this.canvas) ?? 'untagged')}`, dt, 0);
      return r;
    };
  }
  const glob = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'globalAlpha') as PropertyDescriptor;
  let alphaSets = 0;
  Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalAlpha', { configurable: true, get: glob.get as () => number, set(v: number) { if (counting) alphaSets += 1; (glob.set as (v: number) => void).call(this, v); } });
  const censusFrames = 40;
  const censusLines: string[] = [...micro];
  for (const w of ['none', 'allbase']) {
    setWay(w);
    census.clear();
    alphaSets = 0;
    caseName = `${fixture} census`;
    const env = await envOf(w);
    const b = frameBench(env.game, c, { registry, palette, atlas: env.atlas }, 1);
    const backend = new CanvasBackend(env.atlas, env.factory, palette, { clock });
    for (let f = 0; f < 60; f += 1) {
      b.snowfall(false);
      counting = f >= 60 - censusFrames;
      one(b, backend);
    }
    counting = false;
    censusLines.push(`way ${w}:`, ...[...census.entries()].sort((a, b) => b[1].ms - a[1].ms).slice(0, 16).map(([k, e]) => `${k}: ${(e.n / censusFrames).toFixed(1)} a frame, ${(e.ms / censusFrames).toFixed(3)} ms a frame, ${(e.ms * 1000 / e.n).toFixed(2)} µs each, ${Math.round(e.px / e.n)} px each`));
    censusLines.push(`globalAlpha sets: ${(alphaSets / censusFrames).toFixed(1)} a frame`);
  }
  for (const [name, orig] of originals) proto[name] = orig;
  Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalAlpha', glob);
  censusOn = false;
  setWay('none');
  await allocMark(null);
  return { fixture, variants, census: censusLines, atlasMs, readMs: stats(reads)[0], still, moved, snowfall, played, playedZoom1, turn: turn.times, level: level.times, season, turnShown: turn.shown, levelShown: level.shown, compared, memory, turnParts: turn.parts, levelParts: level.parts, seasonParts: seasonAfter.parts, seasonSettled: seasonAfter.settled };
}
