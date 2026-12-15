/**
 * T-1215 (the fixture grows for its population): on `three-years-p0-3` from about day 140 the
 * fixture's 44–56 dwarves stood idle a third of the day, as the idle hands (`keepIdleHandsBusy`) had
 * smoothed and engraved all the rough stone in their reach and the script dug no more. When fewer
 * than GROW_WHEN_LEFT rough floors are left in reach, the script now digs a hall for them
 * (`growHalls`): a block of rock GROW_HALL_W by GROW_HALL_H nearest the hearth, off a corridor the
 * halls reach, at BUSY_PRIORITY, one at a time, and a smaller one once no block of that size is left;
 * and `raiseWaitingDigs` leaves such a dig where it is.
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { JobsReader } from '@systems/jobs';
import type { TerrainReader } from '@systems/terrain/reader';
import {
  BUSY_PRIORITY, BUSY_RADIUS, DIG_RAISE_AFTER_DAYS, GROW_HALL_H, GROW_HALL_W, GROW_SMALL_H, GROW_SMALL_W, GROW_WHEN_LEFT, growHalls, keepIdleHandsBusy, raiseWaitingDigs, type EconomyState,
} from '../scenarios/three_years_economy';
import { Z, type FortressState } from '../scenarios/three_years_fortress';
import { TestWorld } from '../scenarios/test-world';

const HEARTH = { x: 20, y: 20 };
const HALL_Z = Z - 3;

/** Granite rock below ground with a small rough hall of `size` by `size` tiles about the hearth tile. */
function rockWithHall(seed: string, size: number): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (const z of [HALL_Z - 1, HALL_Z]) for (let y = 4; y <= 40; y += 1) for (let x = 4; x <= 40; x += 1) w.carve(w.index(x, y, z), TileKind.Wall, granite);
  const r = Math.floor(size / 2);
  for (let y = HEARTH.y - r; y <= HEARTH.y + r; y += 1) for (let x = HEARTH.x - r; x <= HEARTH.x + r; x += 1) {
    const t = w.index(x, y, HALL_Z);
    w.carve(t, TileKind.Floor, granite);
    w.map.setFlag(t, TileFlag.Outdoor, false);
  }
  return w;
}

/** The fortress state the rule reads: the stair's foot two tiles west of the hearth, as the script's halls lie. */
function fortress(w: TestWorld): FortressState {
  return { cx: HEARTH.x - 8, cy: HEARTH.y - 8, z: Z, hallZ: HALL_Z, placedIds: {}, hearthHallTiles: [w.index(HEARTH.x, HEARTH.y, HALL_Z)],
    bedroomPlans: [], dormitories: [],
    economy: { phases: new Set<string>(), specialists: {}, workings: new Set<number>(), mined: new Set<number>() } as unknown as EconomyState } as unknown as FortressState;
}

function digs(w: TestWorld): number[] {
  const terrain = w.readers.of<TerrainReader>('03');
  const out: number[] = [];
  for (let y = 4; y <= 40; y += 1) for (let x = 4; x <= 40; x += 1) {
    const t = w.index(x, y, HALL_Z);
    if (terrain.designationAt(t)?.kind === Designation.Dig && w.map.kindAt(t) === TileKind.Wall) out.push(t);
  }
  return out;
}

describe('T-1215 the three-year fortress grows halls for its idle hands', () => {
  it('digs a hall beside the halls when the rough stone in reach runs out, one at a time', () => {
    const w = rockWithHall('tnew-grow-hall', 5);
    [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(HEARTH.x - 1 + k, HEARTH.y - 1, HALL_Z) }));
    w.step(200);
    const state = fortress(w);
    keepIdleHandsBusy(w, state);
    const hall = digs(w);
    expect(hall.length, 'a hall of GROW_HALL_W by GROW_HALL_H').toBe(GROW_HALL_W * GROW_HALL_H);
    const terrain = w.readers.of<TerrainReader>('03');
    expect(terrain.designationAt(hall[0]!)?.priority, 'spare work').toBe(BUSY_PRIORITY);
    const near = Math.min(...hall.map((t) => Math.max(Math.abs(w.map.xOf(t) - HEARTH.x), Math.abs(w.map.yOf(t) - HEARTH.y))));
    expect(near, 'it opens off the hall').toBe(3);
    expect(hall.every((t) => Math.max(Math.abs(w.map.xOf(t) - HEARTH.x), Math.abs(w.map.yOf(t) - HEARTH.y)) <= BUSY_RADIUS)).toBe(true);

    // While it is undug no other hall is designated.
    growHalls(w, state, 0);
    expect(digs(w)).toEqual(hall);

    // Once it is dug (here carved), the next hall when the rough floors in reach run short again.
    for (const t of hall) { w.carve(t, TileKind.Floor, w.map.materialAt(t)); w.map.setFlag(t, TileFlag.Outdoor, false); }
    w.step(2);
    growHalls(w, state, GROW_WHEN_LEFT);
    expect(digs(w), 'GROW_WHEN_LEFT rough floors left: no hall').toEqual([]);
    growHalls(w, state, GROW_WHEN_LEFT - 1);
    const next = digs(w);
    expect(next.length, 'the next hall').toBe(GROW_HALL_W * GROW_HALL_H);
    expect(next.some((t) => hall.includes(t))).toBe(false);
  });

  it('digs a smaller hall once no block of the hall\'s size is left', () => {
    const w = rockWithHall('tnew-grow-small', 5);
    const state = fortress(w);
    // Every tile of the levels in reach belongs to another plan of the script but a 4 by 3 pocket of rock beside the hall.
    const pocket = new Set<number>();
    for (let y = HEARTH.y - 1; y <= HEARTH.y + 1; y += 1) for (let x = HEARTH.x + 3; x <= HEARTH.x + 6; x += 1) pocket.add(w.index(x, y, HALL_Z));
    const planned = state.economy.workings as Set<number>;
    for (let z = HALL_Z - 6; z <= HALL_Z; z += 1) for (let y = 0; y < w.map.h; y += 1) for (let x = 0; x < w.map.w; x += 1) {
      const t = w.index(x, y, z);
      if (!pocket.has(t)) planned.add(t);
    }
    growHalls(w, state, 0);
    expect(new Set(digs(w))).toEqual(pocket);
    expect(GROW_SMALL_W * GROW_SMALL_H).toBe(pocket.size);
  });

  it('digs nothing while the rough stone in reach lasts, or with fewer than two idle', () => {
    const big = rockWithHall('tnew-grow-enough', 13);
    [0, 1, 2].map((k) => big.spawnDwarf({ at: big.index(HEARTH.x - 1 + k, HEARTH.y - 1, HALL_Z) }));
    big.step(200);
    keepIdleHandsBusy(big, fortress(big));
    expect(13 * 13 - 3 * 6, 'the fixture leaves GROW_WHEN_LEFT rough floors or more').toBeGreaterThanOrEqual(GROW_WHEN_LEFT);
    expect(digs(big)).toEqual([]);

    const one = rockWithHall('tnew-grow-one', 5);
    one.spawnDwarf({ at: one.index(HEARTH.x, HEARTH.y - 1, HALL_Z) });
    one.step(200);
    keepIdleHandsBusy(one, fortress(one));
    expect(digs(one)).toEqual([]);
  });

  it('a dig for idle hands is not raised however long it waits', () => {
    const w = rockWithHall('tnew-grow-raise', 5);
    const wall = w.index(HEARTH.x + 3, HEARTH.y, HALL_Z);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority: BUSY_PRIORITY, tiles: [wall] }).ok).toBe(true);
    w.step(2);
    const jobs = w.readers.of<JobsReader>('11');
    const job = (): { priority: number } | undefined => jobs.list().find((j) => jobs.typeOf(j.id) === 'dig');
    expect(job()?.priority).toBe(BUSY_PRIORITY);
    w.step((DIG_RAISE_AFTER_DAYS + 1) * TICKS_PER_DAY);
    raiseWaitingDigs(w);
    w.step(1);
    expect(job()?.priority).toBe(BUSY_PRIORITY);
  });
});
