/**
 * T-974: a timing of the compositor against the rendering budget (performance-budget.md §
 * Rendering budget: a full redraw of up to 160 × 60 cells in ≤ 4 ms). The fortress is the played
 * fixture (`test/fixtures/played-fortress.deepholm`: the default embark played 4,200 ticks by a
 * script, 20 dwarves, its workshops, stockpiles and items on the surface among grass and trees);
 * the view is 160 × 60 cells centred on the wagon on its level, at frame 0 with the default
 * overlays. `Compositor.compose` runs `WARMUP` times, then `RUNS` timed times,
 * and the median, the quartiles and the range are reported. It gates nothing: the budget also
 * covers the canvas draw, and the figure's noise on a runner is not yet known.
 *
 * With `COMPOSE_PROFILE` set to a path, as many composes again are profiled (`node:inspector`), the
 * profile written there, and the functions with the most self time printed.
 *
 *   npx vitest run -c vitest.perf.config.ts test/perf/compose_timing.test.ts
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Session } from 'node:inspector/promises';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { loadContent } from '@content/loader';
import { Compositor, type ViewState } from '@render/compositor';
import { Palette } from '@render/palette';

const COLS = 160;
const ROWS = 60;
const FIXTURE = 'played-fortress.deepholm';
const WARMUP = 50;
const RUNS = 400;

/** The played fixture, and the view's top left with the wagon at its centre, on the wagon's level. */
async function fortress(): Promise<{ game: HeadlessGame; camX: number; camY: number; z: number }> {
  const { game } = await loadGame(new Uint8Array(readFileSync(resolve('test/fixtures', FIXTURE))), { registry: loadContent(), now: () => 0 });
  const wagon = game.arrival?.wagon;
  if (wagon === undefined) throw new Error('no wagon');
  const map = game.world.readers.map;
  return { game, camX: Math.max(0, Math.min(map.w - COLS, wagon.x - COLS / 2)), camY: Math.max(0, Math.min(map.h - ROWS, wagon.y - ROWS / 2)), z: wagon.z };
}

interface ProfileNode {
  readonly id: number;
  readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number };
}
interface Profile {
  readonly nodes: readonly ProfileNode[];
  readonly samples: readonly number[];
  readonly timeDeltas: readonly number[];
}

/** The functions with the most self time in a profile, ms. */
function hotSpots(p: Profile, n: number): string[] {
  const byId = new Map(p.nodes.map((node) => [node.id, node] as const));
  const self = new Map<string, number>();
  p.samples.forEach((id, k) => {
    const f = byId.get(id)?.callFrame;
    const name = f === undefined ? '?' : `${f.functionName || '(anonymous)'} ${(f.url.split('/').pop() ?? '').split('?')[0]}:${f.lineNumber + 1}`;
    self.set(name, (self.get(name) ?? 0) + (p.timeDeltas[k] ?? 0) / 1000);
  });
  const total = [...self.values()].reduce((a, b) => a + b, 0);
  return [...self.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, ms]) => `  ${ms.toFixed(1).padStart(8)} ms ${((100 * ms) / total).toFixed(1).padStart(5)}%  ${name}`);
}

describe('T-974 compositor timing', () => {
  it('composes a 160 x 60 view of a played fortress and reports the median', async () => {
    const { game, camX, camY, z } = await fortress();
    const registry = game.registry;
    const readers = game.world.readers;
    const compositor = new Compositor({ registry, palette: new Palette(registry) });
    const view: ViewState = { camX, camY, z, sidebarOpen: false, cursor: null, animFrame: 0 };
    for (let k = 0; k < WARMUP; k += 1) compositor.compose(readers, view, COLS, ROWS);
    const times: number[] = [];
    for (let k = 0; k < RUNS; k += 1) {
      const t0 = performance.now();
      compositor.compose(readers, view, COLS, ROWS);
      times.push(performance.now() - t0);
    }
    // The profile is a second pass, so the sampling does not slow the timed one.
    const profilePath = process.env['COMPOSE_PROFILE'];
    let spots: string[] = [];
    if (profilePath !== undefined && profilePath !== '') {
      const session = new Session();
      session.connect();
      await session.post('Profiler.enable');
      await session.post('Profiler.setSamplingInterval', { interval: 100 });
      await session.post('Profiler.start');
      for (let k = 0; k < RUNS; k += 1) compositor.compose(readers, view, COLS, ROWS);
      const { profile } = (await session.post('Profiler.stop')) as { profile: Profile };
      session.disconnect();
      mkdirSync(dirname(profilePath), { recursive: true });
      writeFileSync(profilePath, JSON.stringify(profile), 'utf8');
      spots = hotSpots(profile, 20);
    }
    times.sort((a, b) => a - b);
    const at = (q: number): number => times[Math.min(times.length - 1, Math.floor(q * times.length))] as number;
    const ms = (x: number): string => x.toFixed(2);
    // What the view shows, so the figure names what it exercises.
    const cells = compositor.compose(readers, view, COLS, ROWS);
    const dwarves = readers.of<{ list(): readonly unknown[] }>('10').list().length;
    console.log(
      [
        `compose ${COLS} x ${ROWS} of a ${readers.map.w} x ${readers.map.h} map at (${camX}, ${camY}, ${z}), the wagon's level, of ${FIXTURE}, ${dwarves} dwarves: median ${ms(at(0.5))} ms, quartiles ${ms(at(0.25))}–${ms(at(0.75))} ms, range ${ms(at(0))}–${ms(at(1))} ms over ${RUNS} composes (budget 4 ms, with the canvas draw)`,
        ...(spots.length > 0 ? ['self time of as many composes again, profiled:', ...spots] : []),
      ].join('\n'),
    );
    expect(cells.cols).toBe(COLS);
    expect(times.length).toBe(RUNS);
  });
});
