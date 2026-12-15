import { describe, expect, it } from 'vitest';
import { Designation, TileKind } from '@core/map3d';
import { keepCoal } from '../scenarios/three_years_economy';
import { setupThreeYearsFortress, threeYearsWorldKnowingAll, type FortressState } from '../scenarios/three_years_fortress';
import type { Gallery } from '../scenarios/three_years_army';
import type { TestWorld } from '../scenarios/test-world';

/**
 * T-914: the coal drifts off the gate's stair lie in front of the second line, and the gallery's
 * stairwell goes up from the halls behind it. On `three-years-p4-2` at peril 4 (master `90c3d15c`) a
 * coal drift four levels down came beside the stairwell; the raid of day 419 walked from a sapper's
 * tunnel down the gate's stair, along the drift and down the gallery's stair into the halls behind
 * the locked line, and 43 died. A drift off the gate's stair no longer comes beside the stairwell.
 */
function fortressWithSmelter(): { w: TestWorld; state: FortressState; smelter: number } {
  const w = threeYearsWorldKnowingAll('three-years-p4-2', 4);
  const state = setupThreeYearsFortress(w);
  const site = w.index(state.cx - 4, state.cy + 2, state.hallZ);
  for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 3; dx += 1) { w.carve(w.map.offset(site, dx, dy, 0), TileKind.Floor); w.discover(w.map.offset(site, dx, dy, 0)); }
  const smelter = w.build('smelter', site);
  w.step(1);
  return { w, state, smelter };
}

function designated(w: TestWorld): Set<number> {
  const out = new Set<number>();
  const map = w.map;
  for (let z = 0; z < map.d; z += 1) for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
    const t = w.index(x, y, z);
    if (map.designationAt(t) === Designation.Dig) out.add(t);
  }
  return out;
}

describe('T-914 a coal drift off the gate stair keeps off the gallery stairwell', () => {
  it('three-years-p4-2: no drift tile comes beside a stairwell from the halls up past the drifts', () => {
    // Where the drifts go with no stairwell.
    const a = fortressWithSmelter();
    const before = designated(a.w);
    keepCoal(a.w, a.state, a.smelter, 120);
    const drift = [...designated(a.w)].filter((t) => !before.has(t));
    expect(drift.length, 'drifts designated').toBeGreaterThan(0);
    const map = a.w.map;
    const levels: number[] = [];
    for (let z = a.state.hallZ + 1; z < a.state.z; z += 1) levels.push(z);
    // A column of rock beside one of those drift tiles, free of designations on every level.
    let column: { x: number; y: number } | undefined;
    for (const d of drift) {
      for (const n of map.neighbors8(d)) {
        const x = map.xOf(n), y = map.yOf(n);
        if (levels.every((z) => { const u = a.w.index(x, y, z); return map.kindAt(u) === TileKind.Wall && !drift.includes(u) && !before.has(u); })) { column = { x, y }; break; }
      }
      if (column !== undefined) break;
    }
    expect(column, 'a column beside a drift').toBeDefined();

    // The same fortress with the gallery's stairwell dug there.
    const b = fortressWithSmelter();
    for (const z of levels) { const u = b.w.index(column!.x, column!.y, z); b.w.carve(u, TileKind.StairsUpDown); b.w.discover(u); }
    const stair = b.w.index(column!.x, column!.y, b.state.z);
    b.state.gallery = { side: 1, walls: [], slits: [], stands: [], room: [stair], stair, last: stair, opening: [], phase: 'done' } as unknown as Gallery;
    b.w.step(1);
    const beforeB = designated(b.w);
    keepCoal(b.w, b.state, b.smelter, 120);
    const driftB = [...designated(b.w)].filter((t) => !beforeB.has(t));
    expect(driftB.length, 'drifts still designated').toBeGreaterThan(0);
    for (const t of driftB) {
      const x = b.w.map.xOf(t), y = b.w.map.yOf(t);
      expect(Math.max(Math.abs(x - column!.x), Math.abs(y - column!.y)), `${x},${y},${b.w.map.zOf(t)} beside the stairwell`).toBeGreaterThan(1);
    }
  }, 180_000);
});
