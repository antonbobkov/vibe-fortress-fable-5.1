/**
 * T-990: builds the played fixture with dug halls (`played-halls.ts`) and reports what it holds on
 * its hall level; with `PLAYED_HALLS_WRITE=1` it writes `test/fixtures/played-halls.deepholm`.
 * The fixture is a save, not a rule: building it again on changed rules makes another fortress, and
 * the goldens drawn from it (`iso-halls`) are rewritten with it.
 *
 *   PLAYED_HALLS_WRITE=1 npx vitest run -c vitest.perf.config.ts test/perf/played_halls.test.ts
 */

import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { buildPlayedHalls, PLAYED_HALLS_PATH, savePlayedHalls } from './played-halls';

describe('T-990 the played fixture with dug halls', () => {
  it('plays the three-year fortress to its halls and saves it', async () => {
    const { world: w, state } = buildPlayedHalls();
    const map = w.map;
    const buildings = w.readers.of<BuildingsReader>('14');
    // What each level from the surface to below the halls holds: open floor dug, stairs, buildings.
    const lines: string[] = [];
    let hallFloors = 0;
    for (let z = state.hallZ - 1; z <= state.hallZ + 7; z += 1) {
      let floors = 0;
      let stairs = 0;
      const types = new Map<string, number>();
      for (let y = 0; y < map.h; y += 1) {
        for (let x = 0; x < map.w; x += 1) {
          const i = map.index(x, y, z);
          const kind = map.kindAt(i);
          if (kind === TileKind.Floor) floors += 1;
          if (kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown) stairs += 1;
          const b = buildings.at(i);
          if (b !== 0) {
            const type = w.game.registry.table('buildings').byIndex(buildings.get(b)?.type ?? -1)?.id ?? '?';
            types.set(type, (types.get(type) ?? 0) + 1);
          }
        }
      }
      if (z === state.hallZ) hallFloors = floors;
      lines.push(`  z ${z}${z === state.hallZ ? ' (halls)' : ''}: ${floors} floors, ${stairs} stairs, buildings ${[...types].map(([t, n]) => `${t} ${n}`).join(', ') || 'none'}`);
    }
    const dwarves = w.game.world.entities.with(C.Labors).length;
    const bytes = await savePlayedHalls(w);
    console.log([`played halls: day ${Math.floor(w.tick / 1200) + 1}, ${dwarves} dwarves, hash ${w.hash()}, gate (${state.cx}, ${state.cy}), ${bytes.length} bytes`, ...lines].join('\n'));
    expect(hallFloors).toBeGreaterThan(100);
    const { game } = await loadGame(bytes, { now: () => 0 });
    expect(game.hash()).toBe(w.hash());
    if (process.env['PLAYED_HALLS_WRITE'] === '1') writeFileSync(PLAYED_HALLS_PATH, bytes);
  });
});
