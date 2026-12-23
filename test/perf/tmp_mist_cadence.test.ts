/** Not for master: mist nights a year on full-size black_mere maps with nobody there, three years. */
import { it } from 'vitest';
import { regionSpec } from '@app/headless';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { TestWorld } from '../scenarios/test-world';
import type { TerrainReader } from '@systems/terrain';
it('mist cadence', () => {
  const biome = process.env['BIOME'] ?? 'taiga';
  for (let k = 1; k <= Number(process.env['SEEDS'] ?? 5); k += 1) {
    const seed = `t1495-mist-${biome}-${k}`;
    const w = new TestWorld({ seed, world: 'local', spec: regionSpec(seed, { biome, relief: 1, traits: ['black_mere'], peril: 2 }), embark: 'none', surfaceWildlife: 'none' });
    const m = w.readers.of<TerrainReader>('03').mere();
    const years: { rose: number; frozen: number; noWay: number; waits: number }[] = [0, 1, 2].map(() => ({ rose: 0, frozen: 0, noWay: 0, waits: 0 }));
    const nights: number[] = []; let surfaced = 0;
    w.game.world.onEvents((events) => {
      const day = Math.floor(w.tick / TICKS_PER_DAY); const y = years[Math.min(2, Math.floor(day / DAYS_PER_YEAR))]!;
      for (const e of events) {
        if (e.type === 'RestlessRose') { y.rose += 1; nights.push(day); }
        else if (e.type === 'MistPassed') { if (e['reason'] === 'frozen') y.frozen += 1; else y.noWay += 1; }
        else if (e.type === 'BogBodySurfaced') surfaced += 1;
      }
    });
    w.step(3 * DAYS_PER_YEAR * TICKS_PER_DAY);
    console.log(`[cadence] ${JSON.stringify({ seed, mere: m !== null, bodies: m?.bodies.length, years, surfaced, nights })}`);
  }
}, 7_200_000);
