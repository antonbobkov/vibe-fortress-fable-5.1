import { describe, expect, it } from 'vitest';
import { Designation, TileKind } from '@core/map3d';
import { ambushFromDay, keepTimber } from '../scenarios/three_years_economy';
import { onWagonSide, setupThreeYearsFortress, threeYearsWorld, treesBeyondPlan } from '../scenarios/three_years_fortress';

/**
 * T-894: the three-year script's timber plan is fixed at the opening (a box of trees south of the
 * wagon). In `three-years-p4-4` at shift 50 fire and the axe took all of it by day 153 while some
 * 80 trees stood elsewhere, and the fortress had no log for the rest of the run: no barrel, so no
 * drink. Once the plan cannot fill a batch, the script fells the nearest trees beyond it that the
 * dwarves can reach, no farther from the gate than the plan sent them where ambushes come.
 */
describe('T-894 the three-year script fells beyond its timber plan once the plan runs out', () => {
  it('three-years-p4-4: the plan gone, a batch of the nearest reachable trees beyond it', () => {
    const w = threeYearsWorld('three-years-p4-4', 4);
    const state = setupThreeYearsFortress(w);
    const map = w.map;
    const chops = (): number[] => {
      const out: number[] = [];
      for (let t = 0; t < map.w * map.h * map.d; t += 1) if (map.kindAt(t) === TileKind.Tree && map.designationAt(t) === Designation.Chop) out.push(t);
      return out;
    };

    // While the plan stands, the batch is the plan's alone.
    const before = new Set(chops());
    keepTimber(w, state);
    const planned = chops().filter((t) => !before.has(t));
    expect(planned.length).toBe(8);
    const plan = new Set(state.timberTiles);
    for (const t of planned) expect(plan.has(t)).toBe(true);
    for (const t of planned) map.setDesignation(t, Designation.None, 0);

    // Fire and the axe take the plan.
    for (const t of state.timberTiles) { w.carve(t, TileKind.Floor); map.setDesignation(t, Designation.None, 0); }
    w.step(1);
    const beyond = treesBeyondPlan(w, state);
    expect(beyond.length).toBeGreaterThan(8);
    const gx = state.cx + 6, gy = state.cy + 6;
    const far = (t: number): number => Math.max(Math.abs(map.xOf(t) - gx), Math.abs(map.yOf(t) - gy));
    // Ambushes come at peril 4: no farther from the gate than the plan's farthest tree was.
    expect(ambushFromDay(w)).not.toBeNull();
    const reach = Math.max(...state.timberTiles.map(far));
    for (const t of beyond) expect(far(t)).toBeLessThanOrEqual(reach);

    const standingBefore = new Set(chops());
    keepTimber(w, state);
    const batch = chops().filter((t) => !standingBefore.has(t));
    expect(batch.length).toBe(8);
    expect(state.economy.timberBeyond).toEqual(batch.slice().sort((a, b) => far(a) - far(b) || a - b));
    const undesignated = beyond.filter((t) => !standingBefore.has(t));
    // The nearest to the gate first, every one a tree the wagon's dwarves can stand beside.
    expect(Math.max(...batch.map(far))).toBeLessThanOrEqual(Math.min(...undesignated.filter((t) => !batch.includes(t)).map(far)));
    for (const t of batch) {
      expect(plan.has(t)).toBe(false);
      const beside = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([dx, dy]) =>
        [0, 1, -1].some((dz) => { const at = map.offset(t, dx!, dy!, dz); return at >= 0 && onWagonSide(w, at); }));
      expect(beside).toBe(true);
    }

    // Asked again with the batch standing designated, nothing more is felled.
    const after = chops().length;
    keepTimber(w, state);
    expect(chops().length).toBe(after);
  });
});
