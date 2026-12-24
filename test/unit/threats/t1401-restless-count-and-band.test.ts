/**
 * T-1401: threat-schedules.md § Schedule by peril, Restless dead: `count = clamp(2, 8, 2 + renown / 12)`
 * rise from random battlefield-band tiles (18 § Party composition). The code scaled the count by
 * renown / 100 (3 at renown 30, where the spec gives 4) and raised them on any dry outdoor floor of the
 * map, beside the fortress's own door as well.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z, regionSpec } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { contentRegistry } from '@content/loader';
import { risingCount, risingRows } from '@systems/threats/risings';
import { BATTLEFIELD_BAND_MAX, BATTLEFIELD_BAND_MIN } from '@systems/terrain/constants';
import type { RegionRecord } from '@systems/worldgen';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1401 the restless dead: their count and where they rise', () => {
  it('counts clamp(2, 8, 2 + renown / 12)', () => {
    const row = risingRows(contentRegistry())[0]!;
    expect([0, 12, 30, 60, 72, 100].map((renown) => risingCount(row, renown))).toEqual([2, 3, 4, 7, 8, 8]);
  });

  it('every risen dead stands on a dry outdoor floor of the battlefield band, 15-40 tiles from the arrival edge', () => {
    const spec = regionSpec('th-restless', { traits: ['old_battlefield'], temper: 2 } as Partial<RegionRecord>);
    const w = new TestWorld({
      seed: 'th-restless',
      world: 'local',
      spec,
      embark: 'none',
      // The second autumn: the first raises fewer (T-1495).
      startTick: (DAYS_PER_YEAR + 56) * TICKS_PER_DAY + 17 * TICKS_PER_HOUR,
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
  const night = (seed: string): TestWorld => {
    const spec = regionSpec(seed, { traits: ['old_battlefield'], temper: 2 } as Partial<RegionRecord>);
    const w = new TestWorld({ seed, world: 'local', spec, embark: 'none', startTick: 56 * TICKS_PER_DAY + 17 * TICKS_PER_HOUR });
    w.spawnDwarf({ at: w.index(24, 24, FLAT_TEST_SURFACE_Z) });
    w.step(3 * TICKS_PER_HOUR);
    return w;
  };
  const restless = (g: TestWorld['game']): number => {
    const ent = g.world.entities;
    return ent.with(C.Hostile).filter((id) => ent.get(id, C.Hostile)?.role === 'restless').length;
  };

  it('one rising a night across a save and load, the same world as the unbroken game, and the dawn still lays them to rest', async () => {
    const { roundTrip } = await import('@app/game-save');
    const w = night('th-restless');
    expect(w.events('RestlessRose')).toHaveLength(1);
    expect((w.game.world.scheduler.byId('18') as unknown as { serialize(): { night?: true } }).serialize().night).toBe(true);
    const loaded = roundTrip(w.game).game;
    w.step(2 * TICKS_PER_HOUR);
    loaded.step(2 * TICKS_PER_HOUR);
    expect(restless(loaded), 'no second rising after the load').toBe(restless(w.game));
    expect(loaded.hash()).toBe(w.hash());
    w.replaceGame(loaded);
    w.until(() => restless(w.game) === 0, 14 * TICKS_PER_HOUR);
    expect(restless(w.game), 'the dawn lays them to rest').toBe(0);
    expect(w.events('RestlessRose'), 'one rising in all').toHaveLength(1);
  });

  it('an older save with no night field loads as day', async () => {
    const { gameSections, gameHeader, inMemorySave, restoreGame } = await import('@app/game-save');
    const { SAVE_FORMAT_VERSION, jsonSection, readJsonSection } = await import('@app/save-manager');
    const w = night('th-restless-old');
    const sections = gameSections(w.game);
    const at = sections.findIndex((x) => x.name === 'systems');
    const systems = readJsonSection(sections[at]!) as Record<string, { state: { night?: true } }>;
    expect(systems['18']!.state.night).toBe(true);
    delete systems['18']!.state.night;
    sections[at] = jsonSection('systems', systems);
    const loaded = restoreGame(inMemorySave({ ...gameHeader(w.game, 'manual'), formatVersion: SAVE_FORMAT_VERSION, compressed: false }, sections)).game;
    expect((loaded.world.scheduler.byId('18') as unknown as { serialize(): { night?: true } }).serialize().night).toBeUndefined();
  });
});
