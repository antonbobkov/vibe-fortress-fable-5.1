import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { keepWaterInside } from '../scenarios/three_years_cistern';
import { channelPockets, feedSeal } from '../scenarios/cistern-well';
import type { TestWorld } from '../scenarios/test-world';

/**
 * T-1089: on `three-years-p4-1` at shift 0 (master `ae2d4505`, T-1089's probe run 48598251485) the
 * cistern's breach channelled the brook's bank at (20, 41, 31) on day 259. A channel's miner steps
 * off onto the first walkable 8-neighbour in tile order (03 § Digging as a job): (19, 40, 31), a
 * floor between the brook, the open feed shaft and three trees, whose one way out was the bank.
 * The miner stood there drinking from the brook and starved on day 282. Now the cistern forbids the
 * tiles a channel would shut off before it channels, so the miner steps onto the feed stair.
 */
const firstStep = (w: TestWorld, tile: number): number =>
  w.map.neighbors8(tile).find((n) => w.readers.pathing.passable(n, 'walker', { faction: 'fortress' })) ?? -1;

describe('T-1089 the cistern\'s breach leaves its miner no pocket to step into', () => {
  it('forbids the nook beside the bank, so the miner steps onto the stair and walks away', () => {
    const w = threeYearsWorld('three-years-p4-1', 4);
    const state = setupThreeYearsFortress(w);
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
    expect(firstStep(w, bank), 'unguarded, the miner would step into the nook').toBe(nook);
    expect(w.reachable(nook, wagon), 'the nook is joined through the bank before the breach').toBe(true);

    const pocket = channelPockets(w, bank);
    expect(pocket).toEqual([nook]);
    w.game.world.applyCommand({ type: 'SetTraffic', tiles: pocket, mode: 'forbidden' });
    w.step(1);
    const step = firstStep(w, bank);
    expect(step, 'the miner steps onto the stair').toBe(stair);

    // The breach: the bank opens. The stair is still joined to the map; the nook is not.
    w.carve(bank, TileKind.Open);
    w.step(1);
    expect(w.reachable(step, wagon), 'the miner walks away from the breach').toBe(true);
    expect(w.reachable(nook, wagon), 'the nook is shut off').toBe(false);
  });
});
