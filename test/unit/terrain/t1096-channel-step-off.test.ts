/**
 * T-1096: a channel's miner steps off onto a neighbour that stays joined to the rest of the map
 * once the tile opens (03 § Digging as a job), not onto the first walkable neighbour in tile order
 * whatever lies beyond it. On `three-years-p4-1` (T-1089) the first was a nook between the brook,
 * the open feed shaft and three trees whose one way out was the channelled bank, and the miner
 * starved there. Here a two-tile nook lies first in tile order and the way on comes after it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';
import { onlyMiner } from '../../scenarios/m1-helpers';

const X = 44;
const Y = 14;

/**
 * The channelled tile C at (X, Y) over an open shaft, so its opening leaves no ramp to cross; the
 * nook (X − 1, Y − 1) and (X, Y − 1), first in tile order, walled round but for C; the way on
 * (X + 1, Y), open to the east. `shutEast` walls the way on in too, with (X + 1, Y + 1) and
 * (X + 2, Y + 1) beside it, but for the gate (X + 3, Y + 1), which the test shuts once the miner
 * (pick in hand) is at work: then a pocket of three after the nook's two in tile order.
 */
function layout(seed: string, shutEast = false): { w: TestWorld; miner: EntityId; c: number; nook: number[]; on: number; far: number; gate: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const miner = onlyMiner(w);
  const c = w.index(X, Y, Z);
  const nook = [w.index(X - 1, Y - 1, Z), w.index(X, Y - 1, Z)];
  const on = w.index(X + 1, Y, Z);
  const keep = new Set([c, on, ...nook]);
  const gate = w.index(X + 3, Y + 1, Z);
  if (shutEast) keep.add(w.index(X + 1, Y + 1, Z)).add(w.index(X + 2, Y + 1, Z)).add(gate);
  const x1 = shutEast ? X + 3 : X + 1;
  const y1 = shutEast ? Y + 2 : Y + 1;
  for (let y = Y - 2; y <= y1; y += 1) {
    for (let x = X - 2; x <= x1; x += 1) {
      const t = w.index(x, y, Z);
      if (!keep.has(t)) w.carve(t, TileKind.Wall);
    }
  }
  w.carve(w.index(X, Y, Z - 1), TileKind.Open);
  return { w, miner, c, nook, on, far: w.index(X + 8, Y + 8, Z), gate };
}

const designate = (w: TestWorld, c: number): void => {
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [c], kind: 'channel', priority: 5 }).ok).toBe(true);
};
const opened = (w: TestWorld, c: number): void => {
  w.until((world) => world.map.kindAt(c) === TileKind.Open, 5_000);
  expect(w.map.kindAt(c)).toBe(TileKind.Open);
};

describe('T-1096 a channel\'s miner steps off onto a neighbour that leads on', () => {
  it('passes over the nook first in tile order for the tile that leads on, and walks away', () => {
    const { w, miner, c, nook, on, far } = layout('t1096-nook');
    const walkable = w.map.neighbors8(c).filter((n) => w.readers.pathing.passable(n, 'walker', { faction: 'fortress' }));
    expect(walkable, 'the nook comes first in tile order, the way on after it').toEqual([...nook, on]);
    designate(w, c);
    opened(w, c);
    w.step(1);
    expect(w.movement.tileOf(miner), 'the miner stands on the way on').toBe(on);
    expect(w.reachable(on, far), 'the way on is joined to the map').toBe(true);
    expect(w.reachable(nook[0] as number, far), 'the nook is shut off').toBe(false);
  });

  it('with every neighbour a pocket, steps into the one whose walk counts the most', () => {
    const { w, miner, c, nook, on, far, gate } = layout('t1096-pockets', true);
    designate(w, c);
    const jobs = w.readers.of<JobsReader>('11');
    w.until((tw) => tw.movement.tileOf(miner) === c && (jobs.byKey(`channel:${c}`)?.progress ?? 0) > 0, 5_000);
    w.carve(gate, TileKind.Wall);
    w.step(1);
    expect(w.reachable(on, far), 'the way on is walled in').toBe(false);
    expect(w.reachable(on, nook[0] as number), 'the way on reaches the nook only through C').toBe(true);
    opened(w, c);
    expect(w.movement.tileOf(miner), 'the three-tile pocket over the two-tile nook').toBe(on);
  });
});
