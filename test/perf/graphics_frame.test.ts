/**
 * T-968: the graphical map's frame build on the reference fortress and the played fixture, in Node
 * (performance-budget.md § Rendering budget). The method is `graphics-frame.ts`'s; the browser
 * measurement of the draw is `graphics-frame.spec.ts`. With `GRAPHICS_FRAME_OUT` set, the figures
 * are written there as JSON (measure.yml's `graphics` suite uploads them). With `GRAPHICS_PROFILE`
 * set to a path, `PROFILE_FRAMES` still frames of the reference fortress are built again under
 * `node:inspector` (T-1051), the profile written there, and the functions with the most self and
 * total time printed.
 *
 *   npx vitest run -c vitest.perf.config.ts test/perf/graphics_frame.test.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Session } from 'node:inspector/promises';
import { describe, expect, it } from 'vitest';
import { Palette } from '@render/palette';
import { isoAtlas, isoFixture, isoRegistry } from '../golden/iso/iso-harness';
import { type CaseResult, FRAME_CASES, frameBench, measureCase } from './graphics-frame';

/** Still frames built under the profiler. */
const PROFILE_FRAMES = 400;

interface ProfileNode {
  readonly id: number;
  readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number };
  readonly children?: readonly number[];
}
interface Profile {
  readonly nodes: readonly ProfileNode[];
  readonly samples: readonly number[];
  readonly timeDeltas: readonly number[];
}

/** The functions with the most self time, and with the most total time (each function once a sample), ms. */
function hotSpots(p: Profile, n: number): { self: string[]; total: string[] } {
  const byId = new Map(p.nodes.map((node) => [node.id, node] as const));
  const parent = new Map<number, number>();
  for (const node of p.nodes) for (const c of node.children ?? []) parent.set(c, node.id);
  const name = (id: number): string => {
    const f = byId.get(id)?.callFrame;
    return f === undefined ? '?' : `${f.functionName || '(anonymous)'} ${(f.url.split('/').pop() ?? '').split('?')[0]}:${f.lineNumber + 1}`;
  };
  const self = new Map<string, number>();
  const total = new Map<string, number>();
  let all = 0;
  p.samples.forEach((id, k) => {
    const dt = (p.timeDeltas[k] ?? 0) / 1000;
    all += dt;
    self.set(name(id), (self.get(name(id)) ?? 0) + dt);
    const seen = new Set<string>();
    for (let at: number | undefined = id; at !== undefined; at = parent.get(at)) {
      const nm = name(at);
      if (seen.has(nm)) continue;
      seen.add(nm);
      total.set(nm, (total.get(nm) ?? 0) + dt);
    }
  });
  const top = (m: Map<string, number>): string[] =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([nm, ms]) => `  ${ms.toFixed(1).padStart(8)} ms ${((100 * ms) / all).toFixed(1).padStart(5)}%  ${nm}`);
  return { self: top(self), total: top(total) };
}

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
          `  after a level down from a still view: ${r.levelStill.map(ms).join(', ')} ms; the new view shown from frame ${r.levelStillShown}`,
          `  after a level up from a still view: ${r.levelUpStill.map(ms).join(', ')} ms; the new view shown from frame ${r.levelUpStillShown}`,
          `  after a new season: ${r.season.map(ms).join(', ')} ms`,
        ].join('\n'),
      );
      expect(r.still.list.moving).toBeGreaterThan(0);
    }
    const profilePath = process.env['GRAPHICS_PROFILE'];
    if (profilePath !== undefined && profilePath !== '') {
      const fixture = 'reference-fortress.deepholm';
      const game = await isoFixture({ fixture, ticks: 0 });
      const bench = frameBench(game, FRAME_CASES[fixture] as (typeof FRAME_CASES)[string], deps);
      for (let f = 0; f < 60; f += 1) bench.build();
      const session = new Session();
      session.connect();
      await session.post('Profiler.enable');
      await session.post('Profiler.setSamplingInterval', { interval: 50 });
      await session.post('Profiler.start');
      const t0 = performance.now();
      for (let f = 0; f < PROFILE_FRAMES; f += 1) bench.build();
      const spent = performance.now() - t0;
      const { profile } = (await session.post('Profiler.stop')) as { profile: Profile };
      session.disconnect();
      mkdirSync(dirname(profilePath), { recursive: true });
      writeFileSync(profilePath, JSON.stringify(profile), 'utf8');
      const spots = hotSpots(profile, 40);
      console.log([`${PROFILE_FRAMES} still frames of the ${fixture} profiled: ${(spent / PROFILE_FRAMES).toFixed(2)} ms a frame`, 'self time:', ...spots.self, 'total time:', ...spots.total].join('\n'));
    }
    const out = process.env['GRAPHICS_FRAME_OUT'];
    if (out !== undefined && out !== '') {
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
    }
  });
});
