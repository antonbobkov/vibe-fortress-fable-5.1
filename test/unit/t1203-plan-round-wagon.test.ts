import { describe, expect, it } from 'vitest';
import type { BuildingsReader } from '@systems/buildings';
import { GATE_FROM_WAGON, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

/**
 * T-1203: the three-year script lays its fortress out round the wagon, which T-1191 moved to the
 * clear patch nearest the map's centre. Until T-1203 its plan stayed at the old wagon site by the
 * north edge, and on `three-years-p2-1` the founders carried the wagon's goods some fifteen tiles
 * to the surface stockpile across open ground. Now the gate stair is east and north of the wagon
 * and the wagon stands by the stockpile's south side.
 */
describe('T-1203 the three-year plan is laid out round the wagon', () => {
  it('three-years-p2-1: the gate stair stands by the wagon and the surface stockpile beside it', () => {
    const w = threeYearsWorld('three-years-p2-1', 2);
    const state = setupThreeYearsFortress(w);
    const wagon = w.game.arrival!.wagon;
    const gate = { x: state.cx + 6, y: state.cy + 6 };
    expect(Math.abs(gate.x - wagon.x - GATE_FROM_WAGON.dx) + Math.abs(gate.y - wagon.y - GATE_FROM_WAGON.dy), 'the gate where the plan wants it, or a few tiles off').toBeLessThanOrEqual(4);
    const pile = w.readers.of<BuildingsReader>('14').zone(state.surfaceStockpileId)!;
    // Tiles between the wagon's 3×3 and the stockpile's nearest tile (0: beside it).
    const gap = Math.min(...pile.tiles.map((t) => Math.max(Math.abs(w.map.xOf(t) - wagon.x), Math.abs(w.map.yOf(t) - wagon.y)) - 2));
    expect(gap, 'the wagon stands by the surface stockpile').toBeLessThanOrEqual(2);
    // The plan keeps its bedroom pairs south of the halls.
    expect(state.bedroomPlans.length).toBeGreaterThanOrEqual(12);
  });
});
