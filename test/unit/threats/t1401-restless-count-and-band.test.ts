/**
 * T-1401: threat-schedules.md § Schedule by peril, Restless dead: `count = clamp(2, 8, 2 + renown / 12)`
 * rise from random battlefield-band tiles (18 § Party composition). The code scaled the count by
 * renown / 100 (3 at renown 30, where the spec gives 4) and raised them on any dry outdoor floor of the
 * map, beside the fortress's own door as well.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z, regionSpec } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { restlessPerNight } from '@systems/threats/caverns';
import { BATTLEFIELD_BAND_MAX, BATTLEFIELD_BAND_MIN } from '@systems/terrain/constants';
import type { RegionRecord } from '@systems/worldgen';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1401 the restless dead: their count and where they rise', () => {
  it('counts clamp(2, 8, 2 + renown / 12)', () => {
    expect([0, 12, 30, 60, 72, 100].map(restlessPerNight)).toEqual([2, 3, 4, 7, 8, 8]);
  });

  it('every risen dead stands on a dry outdoor floor of the battlefield band, 15-40 tiles from the arrival edge', () => {
    const spec = regionSpec('th-restless', { traits: ['old_battlefield'], temper: 2 } as Partial<RegionRecord>);
    const w = new TestWorld({
      seed: 'th-restless',
      world: 'local',
      spec,
      embark: 'none',
      startTick: 56 * TICKS_PER_DAY + 17 * TICKS_PER_HOUR,
    });
    w.spawnDwarf({ at: w.index(24, 24, FLAT_TEST_SURFACE_Z) });
    const rose: { x: number; y: number; z: number }[] = [];
    const ent = w.game.world.entities;
    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type !== 'RestlessRose') continue;
        for (const id of ent.with(C.Hostile)) {
          if (ent.get(id, C.Hostile)?.role !== 'restless') continue;
          const p = ent.get(id, C.Position);
          if (p !== undefined) rose.push({ x: p.x, y: p.y, z: p.z });
        }
      }
    });
    w.step(3 * TICKS_PER_HOUR);
    expect(w.events('RestlessRose').length).toBeGreaterThanOrEqual(1);
    expect(rose.length).toBeGreaterThanOrEqual(2);
    const map = w.game.world.map;
    const edge = spec.arrivalEdge;
    for (const p of rose) {
      const inward = edge === 'n' ? p.y : edge === 's' ? map.h - 1 - p.y : edge === 'w' ? p.x : map.w - 1 - p.x;
      expect(inward, `dead at ${p.x},${p.y}`).toBeGreaterThanOrEqual(BATTLEFIELD_BAND_MIN);
      expect(inward, `dead at ${p.x},${p.y}`).toBeLessThanOrEqual(BATTLEFIELD_BAND_MAX);
      expect(p.z).toBe(map.columnSurfaceZ(p.x, p.y));
    }
  });
});

describe('T-1451 a game saved on an autumn night does not raise the dead again on load', () => {
  it('one rising a night across a save and load', async () => {
    const { roundTrip } = await import('@app/game-save');
    const spec = regionSpec('th-restless', { traits: ['old_battlefield'], temper: 2 } as Partial<RegionRecord>);
    const w = new TestWorld({ seed: 'th-restless', world: 'local', spec, embark: 'none', startTick: 56 * TICKS_PER_DAY + 17 * TICKS_PER_HOUR });
    w.spawnDwarf({ at: w.index(24, 24, FLAT_TEST_SURFACE_Z) });
    w.step(3 * TICKS_PER_HOUR);
    const restless = (): number => {
      const ent = w.game.world.entities;
      return ent.with(C.Hostile).filter((id) => ent.get(id, C.Hostile)?.role === 'restless').length;
    };
    const risen = restless();
    expect(w.events('RestlessRose')).toHaveLength(1);
    w.replaceGame(roundTrip(w.game).game);
    w.step(3 * TICKS_PER_HOUR);
    expect(w.events('RestlessRose').length, 'no second rising after the load').toBe(1);
    expect(restless()).toBeLessThanOrEqual(risen);
  });
});
