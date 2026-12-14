/**
 * T-978: the sprite atlas's build in Node, whole (cold and warm) and by art batch, held to the
 * budget of performance-budget.md § Rendering budget (the atlas is drawn once at startup in
 * ≤ 1.5 s). The browser's figures are `atlas-build.spec.ts`'s. With `ATLAS_BUILD_OUT` set, the
 * figures are written there as JSON.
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
import { ATLAS_BUILD_BUDGET_MS, atlasBuildLines, loadArtBatches, measureAtlasBuild } from './atlas-build';
import { probeMs } from './runner-probe';

describe('T-978 sprite atlas build', () => {
  it('builds every art batch within the budget, and reports each batch', async () => {
    const batches = await loadArtBatches(
      import.meta.glob('../../src/render/sprites/art/*.ts'),
      import.meta.glob<string>('../../src/render/sprites/art/*.ts', { query: '?raw', import: 'default', eager: true }),
    );
    const registry = loadContent();
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const before = probeMs(() => performance.now());
    const r = measureAtlasBuild(batches, { registry, palette: new Palette(registry), masks: fontGlyphMasks(font, glyphChars(registry)), factory: null, now: () => performance.now() });
    const after = probeMs(() => performance.now());
    const packed = probeMs(() => performance.now(), 5, true);
    console.log(`probe ${before.toFixed(1)} / ${after.toFixed(1)} ms, packed ${packed.toFixed(1)} ms`);
    console.log(atlasBuildLines('Node', r).join('\n'));
    const out = process.env['ATLAS_BUILD_OUT'];
    if (out !== undefined && out !== '') {
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `${JSON.stringify(r, null, 2)}\n`, 'utf8');
    }
    // The whole is the sum of the batches (a module of helpers, `greys.ts`, registers none).
    expect(r.cold.sprites).toBe(batches.reduce((n, b) => n + b.keys.length, 0));
    expect(r.warm.ms).toBeLessThanOrEqual(ATLAS_BUILD_BUDGET_MS);
  });
});
