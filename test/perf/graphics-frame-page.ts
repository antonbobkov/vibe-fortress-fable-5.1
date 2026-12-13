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
 * T-1115: last, the game at 4× at zoom 1, the whole fortress in view. T-1090: each case's world
 * ticks before its frames are timed apart (`sim`), so the game's whole frame at 4× is reported too,
 * and the game at 4× at zoom 4, the most zoomed-in view, is measured after zoom 1. T-1115: last, the
 * zoom-1 case two ways frame for frame (two renderers and backends on one world, stepped once a
 * pair): as it is, and with no building ahead of the levels next to the view, which a fresh renderer
 * does through these frames and a view held a while has done. T-1180: the same pairing with no dwarf
 * given a need pose on the second side, for the need poses' cost. T-1183: and the same pairing with the
 * fire light and without it (the light before it), at 4× and with the world still. T-1182: and with the looks of T-1181
 * and T-1182 and without them (`lookSwitch`), the frame before and after those tasks on one world.
 */

import { loadGame } from '@app/game-save';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { domCanvasFactory } from '@platform/canvas';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { type DrawList, type DrawOp, opBounds } from '@render/iso/draw-list';
import { lookSwitch } from '@render/iso/look-switch';
import { CanvasPages } from '@render/iso/canvas-pages';
import { SilhouetteSheet } from '@render/iso/silhouette-sheet';
import { TintSheet } from '@render/iso/tint-sheet';
import { TintCache } from '@render/sprites/tint';
import { ART_MODULES } from '@render/iso/painter';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { atlasBytes, type AtlasBytes, type BackendBytes, backendBytes, backendTotal } from './graphics-memory';
import { installProbe, meanProbe, type Probe, probeLine, takeProbe } from './graphics-probe';
import { AFTER, FRAME_CASES, frameBench, type FrameBench, FRAMES, KEPT, STILL_BEFORE, statsOf, VIEW_H, VIEW_W } from './graphics-frame';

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
  /** T-1090: the world's ticks run before each frame (the game at 4×: 80 a second), ms, and with the frame. */
  readonly sim: readonly [number, number, number];
  readonly withSim: readonly [number, number, number];
  /** The pixels that differ from the backend that blits every layer's own canvas, over the case's compared frames. */
  readonly differ: number;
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
  /** T-1090: the game at 4× at zoom 4, the most zoomed-in view. */
  readonly playedZoom4: PageTimes;
  /** T-1115: the zoom-1 case two ways frame for frame on one world: with and without building ahead, and the trials of pass 5. */
  readonly trials: readonly { readonly name: string; readonly a: PageTimes; readonly b: PageTimes; readonly by: { readonly build: number; readonly draw: number; readonly frame: number } }[];
  /** Each of the first frames after a quarter turn, a level down and a new season: build + draw, ms. */
  readonly turn: readonly number[];
  readonly level: readonly number[];
  readonly season: readonly number[];
  /** The first frame after a turn, and after a level down, that shows the new view (0: none of them). */
  readonly turnShown: number;
  readonly levelShown: number;
  /** T-NEW level-ahead: the same after a level down and a level up from a view still for STILL_BEFORE frames. */
  readonly levelStill: readonly number[];
  readonly levelUpStill: readonly number[];
  readonly levelStillShown: number;
  readonly levelUpStillShown: number;
  readonly levelStillParts: readonly string[];
  readonly levelUpStillParts: readonly string[];
  /** The frames drawn again by a backend that blits every layer's own canvas: how many pixels differ, and by how much at most. */
  readonly compared: { readonly frames: number; readonly pixels: number; readonly maxDelta: number };
  /** T-1160: the first compared frames that differ: the case and frame, how many pixels, their box, and the two frames' pixels there (PNG data URLs, 4×, composed then reference). */
  readonly diag: readonly string[];
  readonly differing: readonly { readonly at: string; readonly pixels: number; readonly box: readonly [number, number, number, number]; readonly png: string; readonly ops: readonly string[] }[];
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
  const factory = domCanvasFactory(document);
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
  const differing: { at: string; pixels: number; box: [number, number, number, number]; png: string; ops: string[] }[] = [];
  // T-1160: the ops of a list over a box of the view (px): where, what, and whether it is a layer's or a moving op (with the run it is in).
  const opsOver = (list: DrawList, box: readonly number[], most = 40): string[] => {
    const out: string[] = [];
    const z = list.zoom;
    const hit = (op: DrawOp): boolean => {
      const b = opBounds(op);
      return list.originX + b.x1 * z > (box[0] as number) && list.originX + b.x0 * z <= (box[2] as number) && list.originY + b.y1 * z > (box[1] as number) && list.originY + b.y0 * z <= (box[3] as number);
    };
    const what = (op: DrawOp): string => (op.kind === 'sprite' ? `sprite ${op.frame.id} at ${op.x},${op.y} alpha ${op.alpha} tint ${op.tint} light ${op.light} rim ${op.rim}${op.clip === undefined ? '' : ` clipped ${JSON.stringify(op.clip)}`}` : op.kind === 'silhouette' ? `silhouette ${op.frames.map((f) => f.id).join('+')} at ${op.x},${op.y} mask ${op.mask.frame.id} at ${op.mask.x},${op.mask.y} clip ${JSON.stringify(op.mask.clip)} colour ${op.color} alpha ${op.alpha}` : `${op.kind} alpha ${op.alpha}`);
    for (const level of list.levels) {
      for (const layer of level.layers) for (const op of layer.ops) if (hit(op) && out.length < most) out.push(`z ${level.z} layer ${layer.key} v${layer.version}: ${what(op)}`);
      level.moving.forEach((op, k) => {
        const prev = level.moving[k - 1];
        const joins = prev !== undefined && prev.kind === 'sprite' && op.kind === 'sprite' && prev.alpha === 1 && op.alpha === 1 && prev.x === op.x && prev.y === op.y && prev.clip === undefined && op.clip === undefined;
        if (hit(op) && out.length < most) out.push(`z ${level.z} moving ${k}${joins ? ' (joins the run before)' : ''}: ${what(op)}`);
      });
    }
    return out;
  };
  // T-1160: the two frames' pixels round a box that differs, 4× and side by side (composed, then reference), at most 48 px square.
  const crops = (box: readonly number[]): string => {
    const w = Math.min(48, (box[2] as number) - (box[0] as number) + 9);
    const h = Math.min(48, (box[3] as number) - (box[1] as number) + 9);
    const x = Math.max(0, (box[0] as number) - 4);
    const y = Math.max(0, (box[1] as number) - 4);
    const out = document.createElement('canvas');
    out.width = w * 8 + 4;
    out.height = h * 4;
    const o = out.getContext('2d') as CanvasRenderingContext2D;
    o.imageSmoothingEnabled = false;
    o.drawImage(canvas, x, y, w, h, 0, 0, w * 4, h * 4);
    o.drawImage(reference, x, y, w, h, w * 4 + 4, 0, w * 4, h * 4);
    return out.toDataURL('image/png');
  };
  // PROBE T-1160: what the first differing frame differs by.
  const diag: string[] = [];
  const count = (a: Uint8ClampedArray, b: Uint8ClampedArray): string => {
    let n = 0;
    let m = 0;
    let first = '';
    for (let p = 0; p < a.length; p += 4) {
      const d = Math.max(Math.abs((a[p] as number) - (b[p] as number)), Math.abs((a[p + 1] as number) - (b[p + 1] as number)), Math.abs((a[p + 2] as number) - (b[p + 2] as number)));
      if (d === 0) continue;
      n += 1;
      m = Math.max(m, d);
      if (first === '') first = ` first at ${(p >> 2) % VIEW_W},${Math.floor((p >> 2) / VIEW_W)}`;
    }
    return `${n} differ (max ${m})${first}`;
  };
  const scratch = (): CanvasRenderingContext2D => {
    const c = document.createElement('canvas');
    c.width = VIEW_W;
    c.height = VIEW_H;
    return c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  };
  const probeDiff = (composed: CanvasBackend, list: DrawList, a: Uint8ClampedArray, b: Uint8ClampedArray): void => {
    const px: string[] = [];
    for (let p = 0; p < a.length && px.length < 12; p += 4) {
      if (a[p] === b[p] && a[p + 1] === b[p + 1] && a[p + 2] === b[p + 2]) continue;
      px.push(`${(p >> 2) % VIEW_W},${Math.floor((p >> 2) / VIEW_W)}: ${a[p]},${a[p + 1]},${a[p + 2]} vs ${b[p]},${b[p + 1]},${b[p + 2]}`);
    }
    const firstPx = px[0] ?? '';
    diag.push(`pixels (composed vs reference): ${px.join('; ')}`);
    const comp = (composed as unknown as { composer: Record<string, unknown> & { debug: string } }).composer;
    diag.push(`composer: ${comp.debug}`);
    const again = (label: string, before: () => void): void => {
      before();
      composed.draw(ctx as unknown as IsoCtx, list, 0, 0);
      diag.push(`${label}: ${count(ctx.getImageData(0, 0, VIEW_W, VIEW_H).data, b)}; composer: ${comp.debug}`);
    };
    again('same list again', () => undefined);
    again('frame drawn whole from its base', () => {
      comp['shown'] = null;
    });
    again('bases drawn again', () => {
      comp['shown'] = null;
      comp['base'] = null;
      comp['low'] = null;
      comp['ready'] = null;
    });
    again('layer canvases drawn again', () => {
      comp['shown'] = null;
      comp['base'] = null;
      comp['low'] = null;
      comp['ready'] = null;
      const be = composed as unknown as { kept: Map<string, unknown>; keptBytes: number };
      be.kept.clear();
      be.keptBytes = 0;
    });
    // Each kind of state the backend keeps, made anew in turn (cumulative), and the frame drawn whole again.
    const be = composed as unknown as Record<string, unknown>;
    const whole = (): void => {
      comp['shown'] = null;
      comp['base'] = null;
      comp['low'] = null;
      comp['ready'] = null;
      (be['kept'] as Map<string, unknown>).clear();
      be['keptBytes'] = 0;
    };
    again('runs and their pages anew', () => {
      whole();
      be['runs'] = new WeakMap();
      be['runKeys'] = new WeakMap();
      (be['stacks'] as Map<string, unknown>).clear();
      be['stackPages'] = new CanvasPages(factory, 512, 3);
      be['scratchStack'] = null;
    });
    again('tinted frames anew', () => {
      whole();
      be['tintSheet'] = new TintSheet(factory);
      be['tints'] = new TintCache(factory);
    });
    again('silhouettes anew', () => {
      whole();
      be['sheet'] = new SilhouetteSheet(factory);
      be['silhouetteOps'] = new WeakMap();
    });
    const at = firstPx.match(/^(\d+),(\d+):/);
    if (at !== null && at !== undefined) {
      const x = Number(at[1]);
      const y = Number(at[2]);
      for (const o of opsOver(list, [x, y, x, y], 80)) diag.push(`over ${x},${y}: ${o}`);
    }
    for (const [label, compose, times] of [['a fresh composer once', true, 1], ['a fresh composer 40 times', true, 40], ['a fresh reference 40 times', false, 40]] as const) {
      const c = scratch();
      const be = new CanvasBackend(atlas, factory, palette, compose ? { clock } : { compose: false });
      for (let k = 0; k < times; k += 1) be.draw(c as unknown as IsoCtx, list, 0, 0);
      const d = c.getImageData(0, 0, VIEW_W, VIEW_H).data;
      diag.push(`${label}: against the reference ${count(d, b)}, against the composed ${count(d, a)}${compose ? `; composer: ${(be as unknown as { composer: { debug: string } }).composer.debug}` : ''}`);
    }
  };
  const compare = (backend: CanvasBackend, list: DrawList, composed?: CanvasBackend): number => {
    // Drawn until every layer has its canvas: a layer past the frame's redraws is drawn op by op, which blends otherwise.
    for (let k = 0; k < 40; k += 1) backend.draw(refCtx as unknown as IsoCtx, list, 0, 0);
    const a = ctx.getImageData(0, 0, VIEW_W, VIEW_H).data;
    const b = refCtx.getImageData(0, 0, VIEW_W, VIEW_H).data;
    compared.frames += 1;
    let differ = 0;
    const box: [number, number, number, number] = [VIEW_W, VIEW_H, -1, -1];
    for (let p = 0; p < a.length; p += 4) {
      const d = Math.max(Math.abs((a[p] as number) - (b[p] as number)), Math.abs((a[p + 1] as number) - (b[p + 1] as number)), Math.abs((a[p + 2] as number) - (b[p + 2] as number)));
      if (d === 0) continue;
      compared.pixels += 1;
      differ += 1;
      compared.maxDelta = Math.max(compared.maxDelta, d);
      const q = p >> 2;
      box[0] = Math.min(box[0], q % VIEW_W);
      box[1] = Math.min(box[1], Math.floor(q / VIEW_W));
      box[2] = Math.max(box[2], q % VIEW_W);
      box[3] = Math.max(box[3], Math.floor(q / VIEW_W));
    }
    if (differ > 0 && differing.length === 0 && composed !== undefined) probeDiff(composed, list, a, b);
    if (differ > 0 && differing.length < 6) differing.push({ at: `${caseName} ${caseFrame}`, pixels: differ, box: [box[0], box[1], box[2], box[3]], png: crops(box), ops: differing.length === 0 ? opsOver(list, box) : [] });
    return differ;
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
  const runCase = (name: string, each: (b: FrameBench) => void, zoom?: number): PageTimes => {
    caseName = `${fixture} ${name}`;
    caseFrame = 0;
    const b = frameBench(game, c, deps, zoom);
    const backend = new CanvasBackend(atlas, factory, palette, { clock });
    backends.push(backend);
    const bareBackend = new CanvasBackend(atlas, factory, palette, { clock });
    const refBackend = new CanvasBackend(atlas, factory, palette, { compose: false });
    const builds: number[] = [];
    const draws: number[] = [];
    const statics: number[] = [];
    const sims: number[] = [];
    let list: DrawList | null = null;
    const probes: Probe[] = [];
    let differ = 0;
    for (let f = 0; f < FRAMES; f += 1) {
      const w0 = performance.now();
      each(b);
      sims.push(performance.now() - w0);
      takeProbe();
      const [bt, dt, l] = one(b, backend);
      probes.push(takeProbe());
      builds.push(bt);
      draws.push(dt);
      list = l;
      if (f % 10 === 9) differ += compare(refBackend, l, backend);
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
    return {
      build: stats(builds), draw: stats(draws), frame: stats(builds.map((x, k) => x + (draws[k] as number))), drawStatic: stats(statics), moving: s.moving, layers: s.layers, parts, slow,
      sim: stats(sims), withSim: stats(sims.map((x, k) => x + (builds[k] as number) + (draws[k] as number))), differ,
    };
  };
  /** The parts of a case's frames as {@link PageTimes} has them. */
  const timesOf = (builds: number[], draws: number[], sims: number[], probes: Probe[], list: DrawList, differ: number): PageTimes => {
    const s = statsOf(list);
    return {
      build: stats(builds), draw: stats(draws), frame: stats(builds.map((x, k) => x + (draws[k] as number))), drawStatic: [0, 0, 0], moving: s.moving, layers: s.layers, parts: probeLine(meanProbe(probes.slice(-KEPT))), slow: [],
      sim: stats(sims), withSim: stats(sims.map((x, k) => x + (builds[k] as number) + (draws[k] as number))), differ,
    };
  };
  /**
   * T-1115: the game at 4× at zoom 1 two ways frame for frame: two renderers and backends on one world,
   * stepped once a pair (the first of each pair alternating), the second building ahead or not as asked.
   * Each side's frames are compared with the reference backend's apart from the other cases: played on
   * this far, the reference fortress has creatures whose half-clear layers lie over each other, which
   * a run drawn as one rounds otherwise (T-1160).
   */
  const pairCase = (name: string, aheadB: boolean, o: { readonly lightB?: boolean; readonly still?: boolean; readonly prepB?: (b: ReturnType<typeof frameBench>) => void; readonly sideSet?: (b: boolean) => void } = {}): { a: PageTimes; b: PageTimes; by: { build: number; draw: number; frame: number } } => {
    const was = { ...compared };
    const sides = [
      { bench: frameBench(game, c, deps, 1), builds: [] as number[], draws: [] as number[], sims: [] as number[], probes: [] as Probe[], list: null as DrawList | null, differ: 0, backend: null as CanvasBackend | null, ref: null as CanvasBackend | null },
      { bench: frameBench(game, c, deps, 1, aheadB, o.lightB ?? true), builds: [] as number[], draws: [] as number[], sims: [] as number[], probes: [] as Probe[], list: null as DrawList | null, differ: 0, backend: null as CanvasBackend | null, ref: null as CanvasBackend | null },
    ];
    o.prepB?.((sides[1] as (typeof sides)[number]).bench);
    for (const side of sides) {
      side.backend = new CanvasBackend(atlas, factory, palette, { clock });
      side.ref = new CanvasBackend(atlas, factory, palette, { compose: false });
      backends.push(side.backend);
    }
    for (let f = 0; f < FRAMES; f += 1) {
      const w0 = performance.now();
      if (o.still !== true) (sides[0] as (typeof sides)[number]).bench.snowfall(false);
      const sim = performance.now() - w0;
      for (let j = 0; j < 2; j += 1) {
        const side = sides[(j + f) % 2] as (typeof sides)[number];
        caseName = `${fixture} at 4× at zoom 1, ${name} ${side === sides[0] ? 'a' : 'b'}`;
        caseFrame = f;
        o.sideSet?.(side !== sides[0]);
        takeProbe();
        const [bt, dt, l] = one(side.bench, side.backend as CanvasBackend);
        side.probes.push(takeProbe());
        side.builds.push(bt);
        side.draws.push(dt);
        side.sims.push(sim);
        side.list = l;
        if (f % 10 === 9) side.differ += compare(side.ref as CanvasBackend, l, side.backend as CanvasBackend);
      }
    }
    o.sideSet?.(false);
    Object.assign(compared, was);
    const [a, b] = sides.map((s) => timesOf(s.builds, s.draws, s.sims, s.probes, s.list as DrawList, s.differ)) as [PageTimes, PageTimes];
    // Frame by frame, b less a: the build, the draw and the two.
    const [sa, sb] = sides as [(typeof sides)[number], (typeof sides)[number]];
    const delta = (f: (s: (typeof sides)[number], k: number) => number): number => stats(sa.builds.map((_, k) => f(sb, k) - f(sa, k)))[0];
    const by = { build: delta((s, k) => s.builds[k] as number), draw: delta((s, k) => s.draws[k] as number), frame: delta((s, k) => (s.builds[k] as number) + (s.draws[k] as number)) };
    return { a, b, by };
  };
  const after = (name: string, change: (b: FrameBench) => void, before = 5): { times: number[]; shown: number; settled: number; parts: string[] } => {
    caseName = `${fixture} ${name} (before)`;
    caseFrame = 0;
    const b = frameBench(game, c, deps);
    const backend = new CanvasBackend(atlas, factory, palette, { clock });
    backends.push(backend);
    const refBackend = new CanvasBackend(atlas, factory, palette, { compose: false });
    for (let f = 0; f < before; f += 1) {
      const l = one(b, backend)[2];
      if (f >= before - 5) refBackend.draw(refCtx as unknown as IsoCtx, l, 0, 0);
    }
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
    compare(refBackend, lists[lists.length - 1] as DrawList, backend);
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
  await allocMark(`${fixture} level after a still view`);
  const levelStill = after('level after a still view', (b) => b.levelDown(), STILL_BEFORE);
  await allocMark(`${fixture} level up after a still view`);
  const levelUpStill = after('level up after a still view', (b) => b.levelUp(), STILL_BEFORE);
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
  await allocMark(`${fixture} at 4× at zoom 4`);
  const playedZoom4 = runCase('at 4× at zoom 4', (b) => b.snowfall(false), 4);
  // T-1115: the zoom-1 case with no building ahead of the levels next to the view, frame for frame beside the case as it is (one world, stepped once a pair).
  await allocMark(`${fixture} at 4× at zoom 1, paired`);
  const trials: PageResult['trials'][number][] = [];
  trials.push({ name: 'building ahead (a) or not (b)', ...pairCase('building ahead or not', false) });
  // T-1180: the need poses' cost, frame for frame: as it is (a), and with no dwarf given a need pose (b: drawn idle, as before them).
  await allocMark(`${fixture} at 4× at zoom 1, need poses paired`);
  const needPaired = pairCase('need poses or none', true, {
    prepB: (b) => {
      b.renderer.scene.need = () => null;
    },
  });
  // How many dwarves stood at a need pose in the last frame: a's scene, asked again of every dwarf.
  const scene = frameBench(game, c, deps, 1).renderer.scene;
  scene.beginFrame(game.world.readers, {});
  let posed = 0;
  let dwarves = 0;
  for (const id of game.world.entities.with(C.Brain, C.Position)) {
    dwarves += 1;
    if (scene.need(id) !== null) posed += 1;
  }
  trials.push({ name: `need poses (a) or none (b), ${posed} of ${dwarves} dwarves at a need pose in the last frame`, ...needPaired });
  // T-1183: the fire light (a) and the light before it (b), frame for frame: the game at 4×, and a still frame.
  await allocMark(`${fixture} at zoom 1, fire light or none`);
  trials.push({ name: 'fire light (a) or none (b)', ...pairCase('fire light or none', true, { lightB: false }) });
  trials.push({ name: 'still, fire light (a) or none (b)', ...pairCase('still, fire light or none', true, { lightB: false, still: true }) });
  // T-1181, T-1182: the frame with their looks (one items mark a building, ground shadows, darker stockpile goods) and without, as before them.
  await allocMark(`${fixture} at 4× at zoom 1, looks paired`);
  trials.push({ name: 'T-1181/T-1182 looks (a) or none (b)', ...pairCase('looks or none', true, { sideSet: (b) => { lookSwitch.off = b; } }) });
  await allocMark(null);
  return { diag, fixture, atlasMs, readMs: stats(reads)[0], still, moved, snowfall, played, playedZoom1, playedZoom4, trials, turn: turn.times, level: level.times, season, turnShown: turn.shown, levelShown: level.shown, compared, differing, memory, turnParts: turn.parts, levelParts: level.parts, levelStill: levelStill.times, levelUpStill: levelUpStill.times, levelStillShown: levelStill.shown, levelUpStillShown: levelUpStill.shown, levelStillParts: levelStill.parts, levelUpStillParts: levelUpStill.parts, seasonParts: seasonAfter.parts, seasonSettled: seasonAfter.settled };
}
