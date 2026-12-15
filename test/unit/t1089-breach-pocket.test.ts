import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { edgeFortressGate, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { keepWaterInside } from '../scenarios/three_years_cistern';
import { feedSeal } from '../scenarios/cistern-well';
import type { TestWorld } from '../scenarios/test-world';

/**
 * T-1089: on `three-years-p4-1` at shift 0 (master `ae2d4505`, T-1089's probe run 48598251485) the
 * cistern's breach channelled the brook's bank at (20, 41, 31) on day 259. A channel's miner then
 * stepped off onto the first walkable 8-neighbour in tile order: (19, 40, 31), a floor between the
 * brook, the open feed shaft and three trees, whose one way out was the bank. The miner stood there
 * drinking from the brook and starved on day 282. T-1089 had the cistern forbid the nook first;
 * T-1096 made the step-off itself pass over a neighbour the channel shuts off (03 § Digging as a
 * job), so the script forbids nothing and the miner steps onto the feed stair.
 */
const firstStep = (w: TestWorld, tile: number): number =>
  w.map.neighbors8(tile).find((n) => w.readers.pathing.passable(n, 'walker', { faction: 'fortress' })) ?? -1;

describe('T-1089 the cistern\'s breach leaves its miner no pocket to step into', () => {
  it('the miner who opens the bank steps onto the stair, not into the nook, and walks away', () => {
    const w = threeYearsWorld('three-years-p4-1', 4);
    const state = setupThreeYearsFortress(w, edgeFortressGate(w)); // T-1203: laid out by the edge, as pinned
    keepWaterInside(w, state);
    const plan = state.cistern!.plan;
    const { bz, cisternZ: L, tops } = plan;
    expect([plan.p, plan.s, plan.t]).toEqual([{ x: 20, y: 41 }, { x: 20, y: 40 }, { x: 21, y: 40 }]);
    expect(tops.p).toBe(bz + 1);

    // The works as they stand at the breach: the shaft open to the tunnel, the stair cut, the
    // tunnel's near half dug, the brook's side forbidden.
    for (let z = tops.s; z > L; z -= 1) w.carve(w.index(plan.s.x, plan.s.y, z), TileKind.Open);
    w.carve(w.index(plan.t.x, plan.t.y, tops.t), TileKind.StairsDown);
    for (let z = tops.t - 1; z > L; z -= 1) w.carve(w.index(plan.t.x, plan.t.y, z), TileKind.StairsUpDown);
    w.carve(w.index(plan.t.x, plan.t.y, L), TileKind.StairsUp);
    for (const c of plan.tunnel.slice(0, plan.gate)) w.carve(w.index(c.x, c.y, L), TileKind.Floor);
    w.game.world.applyCommand({ type: 'SetTraffic', tiles: feedSeal(w, plan), mode: 'forbidden' });
    w.step(1);

    const bank = w.index(plan.p.x, plan.p.y, bz + 1);
    const nook = w.index(19, 40, bz + 1);
    const stair = w.index(plan.t.x, plan.t.y, tops.t);
    const wagon = w.index(25, 2, 32);
    expect(firstStep(w, bank), 'the first walkable neighbour in tile order is the nook').toBe(nook);
    expect(w.reachable(nook, wagon), 'the nook is joined through the bank before the breach').toBe(true);

    // The breach, as the script orders it: nothing forbidden first.
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'channel', priority: 7, tiles: [bank] }).ok).toBe(true);
    w.until((tw) => tw.map.kindAt(bank) === TileKind.Open, 20_000);
    expect(w.map.kindAt(bank)).toBe(TileKind.Open);
    const done = w.events('JobCompleted').filter((e) => e['jobType'] === 'channel');
    expect(done.length).toBe(1);
    const miner = done[0]!['workerId'] as EntityId;
    expect(w.movement.tileOf(miner), 'the miner steps onto the stair').toBe(stair);
    w.step(1);
    expect(w.reachable(stair, wagon), 'the miner walks away from the breach').toBe(true);
    expect(w.reachable(nook, wagon), 'the nook is shut off').toBe(false);
  });
});
