/**
 * T-978: the drawing of all the art in Chromium (performance-budget.md § Rendering budget: ≤ 1.5 s
 * in all), run by measure.yml's `graphics` suite through `playwright.perf.config.ts`:
 *
 * - in the release build (the test build, as `vite build` makes it, served by `vite preview`): the
 *   game started in graphics mode, and what no frame has drawn yet drawn at one go (the hook's `spriteAtlas(true)`), by the
 *   art sheet's own timing, in three fresh pages; the middle one is held to the budget scaled by the runner's speed, the
 *   runner probe timed in a blank page (`atlasPageBudget`, T-1330). No player waits for it: what one waits for is
 *   `art-at-the-start.spec.ts`'s;
 * - by art batch, in a fresh page of the Vite dev server that loads no game (`blank.html`):
 *   `atlas-build-page.ts`, the whole cold and warm and each batch alone, with the page canvases.
 *
 * With `ATLAS_BUILD_OUT` set (`out/atlas-build.json`), each test's figures are written beside it
 * (`out/atlas-build-release.json`, `out/atlas-build-batches.json`).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import type { AtlasStats } from '@render/sprites/atlas';
import { atlasBuildLines, atlasPageBudget } from './atlas-build';
import { PROBE_RUNS, probeWork } from './runner-probe';

/** The release build's server (`playwright.perf.config.ts`). */
const RELEASE = 'http://127.0.0.1:5177';

/** Write a test's figures as JSON beside `ATLAS_BUILD_OUT`, named for the test. */
function write(name: string, data: unknown): void {
  const out = process.env['ATLAS_BUILD_OUT'];
  if (out === undefined || out === '') return;
  const path = out.replace(/\.json$/, `-${name}.json`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

/**
 * The runner probe (`runner-probe.ts`) timed in the page, ms: the least of `PROBE_RUNS` runs after one to compile it, as
 * `probeMs` times it in Node. The probe's own source is sent, so the page runs the same work.
 */
async function pageProbeMs(page: Page): Promise<number> {
  return page.evaluate(`(() => {
    const probeWork = ${probeWork.toString()};
    let sink = probeWork();
    let least = Infinity;
    for (let k = 0; k < ${PROBE_RUNS}; k += 1) {
      const t0 = performance.now();
      sink += probeWork();
      least = Math.min(least, performance.now() - t0);
    }
    return sink < 0 ? -1 : least;
  })()`) as Promise<number>;
}

async function call<T>(page: Page, body: string): Promise<T> {
  return page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
}

test('T-978 the atlas build in the release build, cold', async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const runs: AtlasStats[] = [];
  for (let k = 0; k < 3; k += 1) {
    await page.goto(`${RELEASE}/?start=flat-test&display=graphics`);
    await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
    await expect.poll(() => call<string>(page, 'return h.screen();')).toBe('fortress');
    // At one go: a little at the end of each frame is the same work, slower by what an idle processor slows down.
    const stats = (await call<AtlasStats | null>(page, 'return h.spriteAtlas(true);')) as AtlasStats;
    expect(stats.whole).toBe(true);
    runs.push(stats);
  }
  // The runner's speed, timed in a blank page of the same browser after the three builds (no game running beside it).
  await page.goto('about:blank');
  const probe = await pageProbeMs(page);
  const budget = atlasPageBudget(probe);
  write('release', { runs, probeMs: probe, budgetMs: budget });
  const first = runs[0] as AtlasStats;
  console.log(`release build, cold, three fresh pages: ${runs.map((s) => `${s.ms.toFixed(1)} ms`).join(', ')}; ${first.frames} frames, ${first.pages} pages, ${(first.bytes / (1024 * 1024)).toFixed(0)} MB of pages; the page's runner probe ${probe.toFixed(1)} ms, budget ${budget.toFixed(0)} ms`);
  expect(errors).toEqual([]);
  expect(probe).toBeGreaterThan(0);
  const median = runs.map((s) => s.ms).sort((a, b) => a - b)[1] as number;
  expect(median).toBeLessThanOrEqual(budget);
});

test('T-978 the atlas build by art batch', async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/test/perf/blank.html');
  const r = await page.evaluate(async (url) => {
    const m = (await import(/* @vite-ignore */ url)) as typeof import('./atlas-build-page');
    return m.run();
  }, '/test/perf/atlas-build-page.ts');
  write('batches', r);
  console.log(atlasBuildLines('Chromium, dev server', r).join('\n'));
  expect(errors).toEqual([]);
  expect(r.batches.length).toBeGreaterThan(10);
});
