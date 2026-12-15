/**
 * T-1051: where a graphical frame's time goes, for the browser measurement (`graphics-frame-page.ts`).
 * It wraps the renderer's, the canvas backend's, the composer's and the tint cache's methods by their
 * names (private ones too), as a measurement, and adds up their times and counts until taken. Calls
 * nest (a held view's canvas drawn calls the layer's drawing), so the parts overlap and are not summed.
 */

import { CanvasBackend } from '@render/iso/backend-canvas';
import { FrameComposer } from '@render/iso/backend-composite';
import type { DrawLayer } from '@render/iso/draw-list';
import { IsoRenderer } from '@render/iso/renderer';
import { TintCache } from '@render/sprites/tint';

/** One part's time, ms, and how many calls. */
export interface Part {
  ms: number;
  n: number;
}

/** The parts of the frames since the last take. */
export interface Probe {
  /** The renderer: layers built (their ops), the moving pass of the levels. */
  readonly build: Part;
  buildOps: number;
  readonly moving: Part;
  /** The backend: a held view's layers drawn into canvases; any layer drawn whole into its canvas (its ops); a canvas patched. */
  readonly keep: Part;
  readonly render: Part;
  renderOps: number;
  readonly patch: Part;
  /** The composer: its whole frame, its base drawn whole, its base brought up to date. */
  readonly compose: Part;
  readonly whole: Part;
  readonly update: Part;
  /** Tinted frames made (a miss of the tint cache). */
  readonly tint: Part;
  /** Every op the backend drew (into a layer's canvas or the frame). */
  readonly ops: Part;
  /** T-1115: the composer's cells drawn again over the base's copy (1) and from the background up (2, a buried picture's); the layers drawn there, whole and in part (counted). */
  readonly cells1: Part;
  readonly cells2: Part;
  readonly layerWhole: Part;
  readonly layerPart: Part;
  /** T-1115: the views a level up and down built ahead, and drawn into the backend's keeping. */
  readonly aheadBuild: Part;
  readonly aheadDraw: Part;
  /** T-1115 (pass 8): the backend's whole draw (its work before the composer's with it), and the frame's blit to the view. */
  readonly backend: Part;
  readonly blit: Part;
  /** T-1051: the backend's making a held-back view ready (its tinted frames, runs, base and frame ahead), and the frame ahead's part of it. */
  readonly ready: Part;
  readonly ahead: Part;
  /** T-1115: the ops drawn in the cells drawn again over the base's copy (1) and from the background up (2), and their boxes. */
  ops1: number;
  ops2: number;
  rects1: number;
  rects2: number;
}

const part = (): Part => ({ ms: 0, n: 0 });
const fresh = (): Probe => ({ build: part(), buildOps: 0, moving: part(), keep: part(), render: part(), renderOps: 0, patch: part(), compose: part(), whole: part(), update: part(), tint: part(), ops: part(), cells1: part(), cells2: part(), layerWhole: part(), layerPart: part(), aheadBuild: part(), aheadDraw: part(), backend: part(), blit: part(), ready: part(), ahead: part(), ops1: 0, ops2: 0, rects1: 0, rects2: 0 });

let acc: Probe = fresh();
let installed = false;

type Fn = (...args: unknown[]) => unknown;

function wrap(proto: object, name: string, at: (p: Probe) => Part, also?: (p: Probe, args: unknown[], result: unknown) => void, when?: (self: unknown, args: unknown[]) => boolean): void {
  const p = proto as Record<string, Fn>;
  const orig = p[name];
  if (typeof orig !== 'function') throw new Error(`probe: no method ${name}`);
  p[name] = function (this: unknown, ...args: unknown[]): unknown {
    if (when !== undefined && !when(this, args)) return orig.apply(this, args);
    const t = performance.now();
    const result = orig.apply(this, args);
    const r = at(acc);
    r.ms += performance.now() - t;
    r.n += 1;
    also?.(acc, args, result);
    return result;
  };
}

/** Wrap the methods once. */
export function installProbe(): void {
  if (installed) return;
  installed = true;
  const opsOf = (result: unknown): number => {
    const b = result as { flat: DrawLayer; layer: DrawLayer };
    return b.flat.ops.length + b.layer.ops.length;
  };
  wrap(IsoRenderer.prototype, 'buildSlot', (q) => q.build, (q, _a, r) => (q.buildOps += opsOf(r)));
  // A paced build: the frame's ops are those its steps drew (counted through the spent budget).
  wrap(IsoRenderer.prototype, 'buildPaced', (q) => q.build, (q, a) => (q.buildOps = (a[1] as { ops: number }).ops));
  // Counted, not timed: an op is too short to time without adding to it. Its three arguments passed as they are, so counting makes no array.
  const op = (CanvasBackend.prototype as unknown as Record<string, Fn>)['op'] as Fn;
  (CanvasBackend.prototype as unknown as Record<string, Fn>)['op'] = function (this: unknown, ctx: unknown, o: unknown, at: unknown): unknown {
    acc.ops.n += 1;
    return op.call(this, ctx, o, at);
  };
  wrap(IsoRenderer.prototype, 'level', (q) => q.moving);
  wrap(CanvasBackend.prototype, 'drawHeld', (q) => q.keep);
  wrap(CanvasBackend.prototype, 'render', (q) => q.render, (q, a) => (q.renderOps += (a[0] as DrawLayer).ops.length));
  wrap(CanvasBackend.prototype, 'patch', (q) => q.patch);
  wrap(FrameComposer.prototype, 'draw', (q) => q.compose);
  wrap(FrameComposer.prototype, 'whole', (q) => q.whole);
  wrap(FrameComposer.prototype, 'update', (q) => q.update);
  wrap(FrameComposer.prototype, 'cellsAgain', (q) => q.cells1, undefined, (_s, a) => a[2] === 1);
  wrap(FrameComposer.prototype, 'cellsAgain', (q) => q.cells2, undefined, (_s, a) => a[2] === 2);
  // Counted round the timed calls: the ops drawn within them and the boxes they drew in.
  const cellsAgain = (FrameComposer.prototype as unknown as Record<string, Fn>)['cellsAgain'] as Fn;
  (FrameComposer.prototype as unknown as Record<string, Fn>)['cellsAgain'] = function (this: unknown, ...args: unknown[]): unknown {
    const n0 = acc.ops.n;
    const result = cellsAgain.apply(this, args);
    const rects = (this as { rects: { n: number } }).rects.n;
    if (args[2] === 1) {
      acc.ops1 += acc.ops.n - n0;
      acc.rects1 += rects;
    } else {
      acc.ops2 += acc.ops.n - n0;
      acc.rects2 += rects;
    }
    return result;
  };
  wrap(CanvasBackend.prototype, 'layer', (q) => q.layerWhole);
  wrap(CanvasBackend.prototype, 'layerWithin', (q) => q.layerPart);
  wrap(IsoRenderer.prototype, 'buildAhead', (q) => q.aheadBuild);
  wrap(CanvasBackend.prototype, 'drawAhead', (q) => q.aheadDraw);
  wrap(CanvasBackend.prototype, 'draw', (q) => q.backend);
  wrap(FrameComposer.prototype, 'blit', (q) => q.blit);
  wrap(CanvasBackend.prototype, 'readyNext', (q) => q.ready);
  wrap(FrameComposer.prototype, 'frameAhead', (q) => q.ahead);
  const key = (TintCache as unknown as { key(id: number, color: number, rim: number | null): string }).key;
  wrap(TintCache.prototype, 'canvas', (q) => q.tint, undefined, (self, a) => {
    const lru = (self as { canvases: { has(k: string): boolean } }).canvases;
    return !lru.has(key((a[0] as { id: number }).id, a[1] as number, (a[2] as number | null | undefined) ?? null));
  });
}

/** The parts since the last take, and a fresh count. */
export function takeProbe(): Probe {
  const p = acc;
  acc = fresh();
  return p;
}

const f1 = (n: number): string => n.toFixed(1);

/** One line of a probe: the parts with any time or count. */
export function probeLine(p: Probe): string {
  const out: string[] = [];
  const add = (label: string, x: Part, extra = ''): void => {
    if (x.n > 0) out.push(`${label} ${f1(x.ms)}${x.n > 1 ? `/${x.n}` : ''}${extra}`);
  };
  add('build', p.build, p.build.n > 0 ? ` (${p.buildOps} ops)` : '');
  add('moving', p.moving);
  add('keep', p.keep);
  add('render', p.render, p.render.n > 0 ? ` (${p.renderOps} ops)` : '');
  add('patch', p.patch);
  add('compose', p.compose);
  add('whole', p.whole);
  add('update', p.update);
  add('tint misses', p.tint);
  add('cells', p.cells1);
  add('cells buried', p.cells2);
  add('layers whole', p.layerWhole);
  add('layers in part', p.layerPart);
  add('ahead built', p.aheadBuild);
  add('ahead drawn', p.aheadDraw);
  add('backend', p.backend);
  add('blit', p.blit);
  add('ready', p.ready);
  add('frame ahead', p.ahead);
  if (p.ops.n > 0) out.push(`${Math.round(p.ops.n)} ops drawn`);
  if (p.rects1 + p.rects2 > 0) out.push(`cells: ${Math.round(p.ops1)} ops in ${Math.round(p.rects1)} boxes, buried ${Math.round(p.ops2)} ops in ${Math.round(p.rects2)} boxes`);
  return out.join(', ');
}

/** The mean of probes, part by part. */
export function meanProbe(ps: readonly Probe[]): Probe {
  const m = fresh();
  if (ps.length === 0) return m;
  const parts = ['build', 'moving', 'keep', 'render', 'patch', 'compose', 'whole', 'update', 'tint', 'ops', 'cells1', 'cells2', 'layerWhole', 'layerPart', 'aheadBuild', 'aheadDraw', 'backend', 'blit', 'ready', 'ahead'] as const;
  for (const p of ps) {
    for (const k of parts) {
      m[k].ms += p[k].ms / ps.length;
      m[k].n += p[k].n / ps.length;
    }
    m.buildOps += p.buildOps / ps.length;
    m.ops1 += p.ops1 / ps.length;
    m.ops2 += p.ops2 / ps.length;
    m.rects1 += p.rects1 / ps.length;
    m.rects2 += p.rects2 / ps.length;
    m.renderOps += p.renderOps / ps.length;
  }
  for (const k of parts) m[k].n = Math.round(m[k].n * 10) / 10;
  m.buildOps = Math.round(m.buildOps);
  m.renderOps = Math.round(m.renderOps);
  return m;
}
