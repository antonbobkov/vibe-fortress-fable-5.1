/**
 * T-968: the graphical map's frame build on the reference fortress and the played fixture, in Node
 * (performance-budget.md § Rendering budget). The method is `graphics-frame.ts`'s; the browser
 * measurement of the draw is `graphics-frame.spec.ts`. With `GRAPHICS_FRAME_OUT` set, the figures
 * are written there as JSON (measure.yml's `graphics` suite uploads them).
 *
 *   npx vitest run -c vitest.perf.config.ts test/perf/graphics_frame.test.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Palette } from '@render/palette';
import { isoAtlas, isoFixture, isoRegistry } from '../golden/iso/iso-harness';
import { type CaseResult, FRAME_CASES, measureCase } from './graphics-frame';

const ms = (n: number): string => n.toFixed(2);

describe('T-968 graphics frame', () => {
  it('builds the frame of each fixture view and reports its times', async () => {
    const registry = isoRegistry();
    const deps = { registry, palette: new Palette(registry), atlas: isoAtlas() };
    const results: CaseResult[] = [];
    for (const fixture of Object.keys(FRAME_CASES)) {
      const game = await isoFixture({ fixture, ticks: 0 });
      const r = measureCase(fixture, game, deps, () => performance.now());
      results.push(r);
      const line = (label: string, t: CaseResult['still'] | null): string =>
        t === null ? `${label}: none` : `${label}: ${ms(t.median)} ms (${ms(t.min)}–${ms(t.max)}), ${t.list.layers} layers, ${t.list.moving} moving ops`;
      console.log(
        [
          `${fixture}`,
          line('  still', r.still),
          line('  one item moved a tile each frame', r.moved),
          `  after a turn: ${r.turn.map(ms).join(', ')} ms; the new view shown from frame ${r.turnShown}`,
          `  after a level down: ${r.level.map(ms).join(', ')} ms; the new view shown from frame ${r.levelShown}`,
          `  after a new season: ${r.season.map(ms).join(', ')} ms`,
        ].join('\n'),
      );
      expect(r.still.list.moving).toBeGreaterThan(0);
    }
    const out = process.env['GRAPHICS_FRAME_OUT'];
    if (out !== undefined && out !== '') {
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
    }
  });
});
