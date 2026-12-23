import { it } from 'vitest';
import { threeYearsWorld, setupThreeYearsFortress } from '../scenarios/three_years_fortress';
import type { TerrainReader } from '@systems/terrain';
it('mere sites', () => {
  for (const seed of (process.env['SITES'] ?? '').split(',')) {
    const w = threeYearsWorld(seed, Number(/-p(\d)/.exec(seed)?.[1] ?? 2));
    const m = w.readers.of<TerrainReader>('03').mere();
    const at = (t: number): string => `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}`;
    let gate = '?';
    try { const s = setupThreeYearsFortress(w) as unknown as Record<string, unknown>; gate = JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k, v]) => /gate|surface|hallZ/i.test(k) && typeof v !== 'object'))); } catch (e) { gate = String(e).slice(0, 80); }
    console.log('[site]', seed, m === null ? 'none' : `${at(m.centre)} tiles ${m.tiles.length} bodies ${m.bodies.length}`, 'wagon', at(w.game.world.services.movement?.tileOf(w.game.arrival!.dwarves[0]!) ?? 0), gate.slice(0, 200));
  }
}, 600_000);
