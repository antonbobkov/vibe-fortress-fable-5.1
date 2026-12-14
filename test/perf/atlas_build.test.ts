/**
 * T-978: the sprite atlas's build in Node, whole (cold and warm) and by art batch, held to the
 * budget of performance-budget.md § Rendering budget (the atlas is drawn once at startup in
 * ≤ 1.5 s). The browser's figures are `atlas-build.spec.ts`'s. With `ATLAS_BUILD_OUT` set, the
 * figures are written there as JSON.
 *
 * T-1202: the warm build is held to the budget scaled by the runner's speed (`atlasBuildBudget`), which a fixed piece of
 * work timed before and after the builds measures (`runner-probe.ts`). `ATLAS_BUILD_REPEAT=2` times each build made twice:
 * the check's own test that a build twice as slow fails it.
 *
 *   npx vitest run -c vitest.perf.config.ts test/perf/atlas_build.test.ts
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { atlasBuildBudget, atlasBuildLines, loadArtBatches, measureAtlasBuild } from './atlas-build';
import { cpus } from 'node:os';
import { probeKernels, probeMs } from './runner-probe';

const REPEAT = Number(process.env['ATLAS_BUILD_REPEAT'] ?? 1);

describe('T-978 sprite atlas build', () => {
  it('builds every art batch within the budget, and reports each batch', async () => {
    const batches = await loadArtBatches(
      import.meta.glob('../../src/render/sprites/art/*.ts'),
      import.meta.glob<string>('../../src/render/sprites/art/*.ts', { query: '?raw', import: 'default', eager: true }),
    );
    const registry = loadContent();
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const now = (): number => performance.now();
    // The runner's speed, before and after the builds: the less of the two.
    const before = probeMs(now);
    const r = measureAtlasBuild(batches, { registry, palette: new Palette(registry), masks: fontGlyphMasks(font, glyphChars(registry)), factory: null, now, repeat: REPEAT });
    const probe = Math.min(before, probeMs(now));
    const budget = atlasBuildBudget(probe);
    console.log([...atlasBuildLines('Node', r, budget), `  runner probe ${probe.toFixed(1)} ms (before ${before.toFixed(1)}); the warm build ${(r.warm.ms / probe).toFixed(1)} probes${REPEAT > 1 ? `; each build made ${REPEAT} times` : ''}`].join('\n'));
    if (process.env['ATLAS_PROBE_KERNELS'] === '1') console.log(`kernels ${cpus()[0]?.model ?? '?'} ${JSON.stringify(probeKernels(now))} warm ${r.warm.ms.toFixed(1)}`);
    const out = process.env['ATLAS_BUILD_OUT'];
    if (out !== undefined && out !== '') {
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `${JSON.stringify({ ...r, probeMs: probe, budgetMs: budget }, null, 2)}\n`, 'utf8');
    }
    // The whole is the sum of the batches (a module of helpers, `greys.ts`, registers none).
    expect(r.cold.sprites).toBe(batches.reduce((n, b) => n + b.keys.length, 0));
    expect(r.warm.ms).toBeLessThanOrEqual(budget);
  });
});
