/**
 * T-1213: on the three-year fixture idle took 17–30% of the dwarves' day over days 8–224, most of it
 * with no open job the idle dwarf might take (the workshops' jobs held for their assigned workers,
 * the digs left to the pick holders) or every job on the board taken. The script now gives idle
 * hands the fortress's rough stone to smooth and then engrave, as a player does
 * (`keepIdleHandsBusy`): BUSY_PER_IDLE tiles waiting for each idle mason, nearest the hearth first,
 * a step below routine work.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { NO_JOB } from '@systems/dwarves/brain';
import type { TerrainReader } from '@systems/terrain/reader';
import { BUSY_PER_IDLE, BUSY_PRIORITY, keepIdleHandsBusy, type EconomyState } from '../scenarios/three_years_economy';
import { Z, type FortressState } from '../scenarios/three_years_fortress';
import { TestWorld } from '../scenarios/test-world';

const HEARTH = { x: 20, y: 20 };

/** A granite hall below ground, rough, with a lit hearth tile at its centre. */
function hall(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  const z = Z - 3;
  for (let y = 12; y <= 28; y += 1) for (let x = 12; x <= 28; x += 1) w.carve(w.index(x, y, z), TileKind.Wall, granite);
  for (let y = 14; y <= 26; y += 1) for (let x = 14; x <= 26; x += 1) {
    const t = w.index(x, y, z);
    w.carve(t, TileKind.Floor, granite);
    w.map.setFlag(t, TileFlag.Outdoor, false);
  }
  return w;
}

function fortress(w: TestWorld): FortressState {
  return { cx: HEARTH.x - 10, cy: HEARTH.y - 6, z: Z, hallZ: Z - 3, placedIds: {}, hearthHallTiles: [w.index(HEARTH.x, HEARTH.y, Z - 3)],
    economy: { phases: new Set<string>(), specialists: {} } as unknown as EconomyState } as unknown as FortressState;
}

const idle = (w: TestWorld, ids: readonly number[]): number =>
  ids.filter((id) => { const b = w.game.world.entities.get(id, C.Brain); return b?.behavior === 'idle' && b.activity === NO_JOB; }).length;

describe('T-1213 the three-year script keeps idle hands busy', () => {
  it('gives idle masons the rough stone nearest the hearth to smooth, then to engrave', () => {
    const w = hall('t1213-idle-hands');
    const z = Z - 3;
    const dwarves = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(16 + k, 16, z) }));
    w.step(200);
    expect(idle(w, dwarves), 'nothing to do: they stand idle').toBe(3);
    const terrain = w.readers.of<TerrainReader>('03');
    const designated = (): number[] => {
      const out: number[] = [];
      for (let y = 12; y <= 28; y += 1) for (let x = 12; x <= 28; x += 1) if (terrain.designationAt(w.index(x, y, z)) !== null) out.push(w.index(x, y, z));
      return out;
    };
    expect(designated()).toEqual([]);

    const state = fortress(w);
    keepIdleHandsBusy(w, state);
    const first = designated();
    expect(first.length, 'BUSY_PER_IDLE tiles for each idle mason').toBeGreaterThanOrEqual(3 * BUSY_PER_IDLE);
    expect(first).toContain(w.index(HEARTH.x, HEARTH.y, z));
    expect(first.every((t) => Math.max(Math.abs(w.map.xOf(t) - HEARTH.x), Math.abs(w.map.yOf(t) - HEARTH.y)) <= 2), 'nearest the hearth first').toBe(true);
    expect(terrain.designationAt(first[0]!)?.priority).toBe(BUSY_PRIORITY);

    // A look with every tile still waiting adds nothing.
    keepIdleHandsBusy(w, state);
    expect(designated()).toEqual(first);

    w.step(1200);
    const smoothed = first.filter((t) => w.map.hasFlag(t, TileFlag.Smoothed));
    expect(smoothed.length, 'the idle masons smoothed them').toBeGreaterThan(0);
    // The smoothed tiles are engraved next, as the dwarves stand idle again.
    w.step(600);
    for (let k = 0; k < 20 && !first.some((t) => w.map.hasFlag(t, TileFlag.Engraved)); k += 1) { keepIdleHandsBusy(w, state); w.step(300); }
    expect(first.some((t) => w.map.hasFlag(t, TileFlag.Engraved)), 'then engraved').toBe(true);
  });

  it('gives no work while fewer than two dwarves stand idle', () => {
    const w = hall('t1213-one-idle');
    const z = Z - 3;
    w.spawnDwarf({ at: w.index(16, 16, z) });
    w.step(200);
    keepIdleHandsBusy(w, fortress(w));
    const terrain = w.readers.of<TerrainReader>('03');
    expect(terrain.designationAt(w.index(HEARTH.x, HEARTH.y, z))).toBeNull();
  });
});
