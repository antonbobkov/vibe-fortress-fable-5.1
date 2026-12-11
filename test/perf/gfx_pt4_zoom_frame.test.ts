/**
 * Graphics play-test 4: the graphical map's frame build at each zoom with the game at 4× (the
 * world stepped as the frames pass), on a crowded fortress at 1920 × 1080, in Node: how the frame
 * grows as the camera pulls back over many creatures. A measurement, not a gate: it runs only with
 * `GFX_PT4_FRAME=1`. `GFX_PT4_FRAME_SAVE` (default the reference fortress), `GFX_PT4_FRAME_AT`
 * (`x,y,z`, default its stockpile).
 *
 *   GFX_PT4_FRAME=1 npx vitest run -c vitest.perf.config.ts test/perf/gfx_pt4_zoom_frame.test.ts
 */
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { SIM_TICKS_PER_SECOND } from '@core/constants';
import { IsoCamera } from '@render/iso/camera';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { isoAtlas, isoRegistry } from '../golden/iso/iso-harness';
import { statsOf } from './graphics-frame';

const RUN = process.env['GFX_PT4_FRAME'] === '1';
const SAVE = process.env['GFX_PT4_FRAME_SAVE'] ?? 'test/fixtures/reference-fortress.deepholm';
const AT = (process.env['GFX_PT4_FRAME_AT'] ?? '48,77,27').split(',').map(Number) as [number, number, number];

describe.runIf(RUN)('graphics play-test 4: the frame at each zoom', () => {
  it('builds frames at zoom 1 to 4 with the game at 4x', async () => {
    const registry = isoRegistry();
    const deps = { registry, palette: new Palette(registry), atlas: isoAtlas() };
    const lines: string[] = [];
    for (const zoom of [1, 2, 3, 4]) {
      const { game } = await loadGame(new Uint8Array(readFileSync(SAVE)), { registry, now: () => 0 });
      const readers = game.world.readers;
      const renderer = new IsoRenderer({ ...deps, paced: false, clock: () => 0 });
      const camera = new IsoCamera(readers.map);
      camera.resize(1920, 1080);
      camera.zoom = zoom;
      camera.turnBy(toTurn(0));
      camera.centreOn(AT[0], AT[1], AT[2]);
      const times: number[] = [];
      let owed = 0;
      let stats = statsOf(renderer.build({ readers, view: { reducedMotion: false, animFrame: 0 }, camera, marks: [], animMs: 0 }));
      for (let f = 1; f <= 120; f += 1) {
        owed += (4 * SIM_TICKS_PER_SECOND) / 60;
        while (owed >= 1) { owed -= 1; game.step(1); }
        const animMs = Math.round((f * 1000) / 60);
        const t0 = performance.now();
        const list = renderer.build({ readers, view: { reducedMotion: false, animFrame: Math.floor(animMs / 500) }, camera, marks: [], animMs });
        times.push(performance.now() - t0);
        stats = statsOf(list);
      }
      const kept = times.slice(-80).sort((a, b) => a - b);
      lines.push(`zoom ${zoom}: median ${kept[40]!.toFixed(2)} ms, p90 ${kept[72]!.toFixed(2)}, max ${kept[79]!.toFixed(2)}; levels ${stats.levels}, layers ${stats.layers}, moving ${stats.moving}`);
    }
    console.log([`${SAVE} at ${AT.join(',')}, 1920x1080, game at 4x, draw-list build in Node:`, ...lines].join('\n'));
  });
});
