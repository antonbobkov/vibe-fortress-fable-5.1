/**
 * T-978: the sprite atlas's build, whole and by art batch (performance-budget.md § Rendering
 * budget). Shared by the Node test (`atlas_build.test.ts`) and the browser page
 * (`atlas-build-page.ts`, through `atlas-build.spec.ts`).
 *
 * The art modules are imported one at a time, each after the art modules it imports, so each
 * batch's sprites are the keys its own file registers. The first whole build is the cold
 * one: the first time the drawing code runs. Each batch is then built alone, and the whole again.
 */

import type { Registry } from '@core/registry';
import type { GlyphMask } from '@render/atlas';
import type { CanvasFactory } from '@platform/canvas';
import type { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES, SpriteRegistry } from '@render/sprites/registry';

/** The budget of the whole build, ms (performance-budget.md § Rendering budget). */
export const ATLAS_BUILD_BUDGET_MS = 1500;

/**
 * T-1202: the runner probe's time (`runner-probe.ts`) on a runner the Node build's budget is set for, ms. On GitHub's
 * runners of five kinds the probe took 60 to 115 ms and the warm build of the same art 844 to 1,579 ms, the build 12.3 to
 * 15.1 probes on every kind; on a runner of this probe time the build's 1,500 ms are 20 probes, so a build twice as slow
 * (24.6 probes or more) fails on every kind and the slowest kind passes with room.
 */
export const ATLAS_PROBE_REFERENCE_MS = 75;

/**
 * The Node build's budget on a runner whose probe took `probeMs`: `ATLAS_BUILD_BUDGET_MS` scaled by how much slower the
 * runner is than the reference runner, never less. A slower runner is given its own time; a slower build is not.
 */
export function atlasBuildBudget(probeMs: number): number {
  return Math.max(ATLAS_BUILD_BUDGET_MS, (ATLAS_BUILD_BUDGET_MS * probeMs) / ATLAS_PROBE_REFERENCE_MS);
}

/**
 * T-1330: the runner probe's time in a page of Chromium (`atlas-build.spec.ts`) on the runner kind the browser's cold build's
 * budget is set for, ms: GitHub's AMD EPYC 7763, where the page's probe took 53.9 ms (Node's 119.7 ms on the same runner:
 * Chromium's probe is not Node's, so it has its own reference). The budget is the plain 1,500 ms there, and grows on a slower
 * kind with that kind's own slowness: on an Intel Xeon Platinum 8370C the cold build kept a tenth of its 1,500 ms.
 */
export const ATLAS_PAGE_PROBE_REFERENCE_MS = 55;

/**
 * The browser's cold build's budget on a runner whose in-page probe took `probeMs`: `ATLAS_BUILD_BUDGET_MS` scaled as
 * {@link atlasBuildBudget} scales the Node build's, by the page's own probe against its own reference.
 */
export function atlasPageBudget(probeMs: number): number {
  return Math.max(ATLAS_BUILD_BUDGET_MS, (ATLAS_BUILD_BUDGET_MS * probeMs) / ATLAS_PAGE_PROBE_REFERENCE_MS);
}

/** An art batch: its file's name and the keys its import registered. */
export interface ArtBatch {
  readonly name: string;
  readonly keys: readonly string[];
}

/** A module's name from its path: `../../src/render/sprites/art/tiles.ts` -> `tiles`. */
const nameOf = (path: string): string => (path.split('/').pop() ?? path).replace(/\.ts$/, '');

/** The art modules a module's source imports (`from './x'`, `import './x'`), by name. */
function importsOf(source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(/(?:from|import)\s+'\.\/([\w-]+)'/g)) out.push(m[1] as string);
  return out;
}

/**
 * Import each art module in turn, its own imports among the art first, so each batch's keys are
 * those its own file registers: `loaders` and `sources` are `import.meta.glob`s over the art
 * directory (the modules, and their text with `?raw`).
 */
export async function loadArtBatches(loaders: Readonly<Record<string, () => Promise<unknown>>>, sources: Readonly<Record<string, string>>): Promise<ArtBatch[]> {
  const byName = new Map(Object.keys(loaders).map((p) => [nameOf(p), p] as const));
  const sourceOf = new Map(Object.entries(sources).map(([p, text]) => [nameOf(p), text] as const));
  const order: string[] = [];
  const visit = (name: string): void => {
    if (order.includes(name) || !byName.has(name)) return;
    for (const dep of importsOf(sourceOf.get(name) ?? '')) visit(dep);
    if (!order.includes(name)) order.push(name);
  };
  for (const name of [...byName.keys()].sort()) visit(name);
  const seen = new Set(SPRITES.all().map((d) => d.key));
  const out: ArtBatch[] = [];
  for (const name of order) {
    await (loaders[byName.get(name) as string] as () => Promise<unknown>)();
    const keys = SPRITES.all()
      .map((d) => d.key)
      .filter((k) => !seen.has(k));
    for (const k of keys) seen.add(k);
    out.push({ name, keys });
  }
  return out;
}

/** One build: its time, frames, pages and page bytes. */
export interface BuildFigure {
  readonly name: string;
  readonly sprites: number;
  readonly frames: number;
  readonly pages: number;
  readonly ms: number;
}

export interface AtlasBuildResult {
  /** The first whole build: cold. */
  readonly cold: BuildFigure;
  /** Each batch built alone, after the cold build. */
  readonly batches: readonly BuildFigure[];
  /** The whole built again, warm: the median of `WARM_BUILDS`. */
  readonly warm: BuildFigure;
}

/** Warm whole builds; the median is reported. */
export const WARM_BUILDS = 3;

export interface AtlasBuildDeps {
  readonly registry: Registry;
  readonly palette: Palette;
  readonly masks: readonly GlyphMask[];
  readonly factory: CanvasFactory | null;
  readonly now: () => number;
  /** Each timed build is made this many times (1 when absent): the check's own test of a build twice as slow. */
  readonly repeat?: number;
}

function subset(keys: readonly string[]): SpriteRegistry {
  const r = new SpriteRegistry();
  for (const k of keys) {
    const def = SPRITES.get(k);
    if (def !== undefined) r.define(def);
  }
  return r;
}

function timed(name: string, sprites: SpriteRegistry, d: AtlasBuildDeps): { figure: BuildFigure; atlas: SpriteAtlas } {
  const t0 = d.now();
  let atlas = SpriteAtlas.build(d.registry, d.palette, d.factory, { masks: d.masks, sprites });
  for (let k = 1; k < (d.repeat ?? 1); k += 1) atlas = SpriteAtlas.build(d.registry, d.palette, d.factory, { masks: d.masks, sprites });
  // The pages' canvases are part of the build in the browser: the canvas backend blits from them.
  if (d.factory !== null) atlas.canvases();
  const ms = d.now() - t0;
  return { figure: { name, sprites: sprites.size, frames: atlas.stats.frames, pages: atlas.stats.pages, ms }, atlas };
}

/** The cold whole build, each batch alone, and the whole again warm. */
export function measureAtlasBuild(batches: readonly ArtBatch[], d: AtlasBuildDeps): AtlasBuildResult {
  const whole = subset(batches.flatMap((b) => b.keys));
  const cold = timed('all', whole, d).figure;
  const figures = batches.map((b) => timed(b.name, subset(b.keys), d).figure);
  const warms: BuildFigure[] = [];
  for (let k = 0; k < WARM_BUILDS; k += 1) warms.push(timed('all', whole, d).figure);
  warms.sort((a, b) => a.ms - b.ms);
  return { cold, batches: figures, warm: warms[Math.floor(warms.length / 2)] as BuildFigure };
}

/** The figures as lines of text. */
export function atlasBuildLines(label: string, r: AtlasBuildResult, budgetMs = ATLAS_BUILD_BUDGET_MS): string[] {
  const row = (f: BuildFigure): string => `  ${f.name.padEnd(22)} ${f.ms.toFixed(1).padStart(8)} ms  ${String(f.sprites).padStart(5)} sprites  ${String(f.frames).padStart(5)} frames  ${f.pages} pages`;
  return [`${label}: cold ${r.cold.ms.toFixed(1)} ms, warm ${r.warm.ms.toFixed(1)} ms (budget ${budgetMs.toFixed(0)} ms)`, row(r.cold), ...[...r.batches].sort((a, b) => b.ms - a.ms).map(row), row(r.warm)];
}
