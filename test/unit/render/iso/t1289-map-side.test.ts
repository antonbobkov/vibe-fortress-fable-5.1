/**
 * T-1289: the map's side shows what is known of the ground only down from its top (23 § Graphical
 * mode › The cut). A block on the map's edge shows its face toward the edge at every level drawn; from
 * the column's ground top down, each in its material while every tile above it to the ground top is a
 * discovered block, and below the first that is not, as unexplored rock: a hall dug to the map's edge
 * under unknown rock does not float on the side as a pale patch, in any turn. A revealed map keeps its
 * strata; a face seen over open air on the map keeps its material.
 */

import { describe, expect, it } from 'vitest';
import { TileFlag, TileKind } from '@core/map3d';
import { CUT_BLOCK, CUT_U_FACE, CUT_UNDISCOVERED, CUT_V_FACE, IsoCut } from '@render/iso/cut';
import { worldDelta, type Turn } from '@render/iso/projection';
import { ALL_TURNS, IsoTestMap } from './iso-test-map';

const Z = 12;
const W = 10;

/** Ground with its floor on level Z: the rock under it unknown from Z − 2 down, but for the walls of a hall dug to every edge on level Z − 4. */
function fortressMap(): IsoTestMap {
  const m = IsoTestMap.ground(W, W, 24, Z);
  for (let z = 0; z <= Z - 2; z += 1) for (let y = 0; y < W; y += 1) for (let x = 0; x < W; x += 1) m.hide(x, y, z);
  // The hall's walls: known rock all round the map's edge on level Z − 4, and the hall inside them.
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = m.index(x, y, Z - 4);
      m.flags[i] = (m.flags[i] as number) | TileFlag.Discovered;
      if (x > 0 && y > 0 && x < W - 1 && y < W - 1) m.set(x, y, Z - 4, TileKind.Open);
    }
  }
  return m;
}

/** The edge tiles of the map whose face toward the edge the view sees under a turn. */
function sideTiles(turn: Turn): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const u = worldDelta(1, 0, turn);
  const v = worldDelta(0, 1, turn);
  const off = (x: number, y: number): boolean => x < 0 || y < 0 || x >= W || y >= W;
  for (let y = 0; y < W; y += 1) for (let x = 0; x < W; x += 1) if (off(x + u.dx, y + u.dy) || off(x + v.dx, y + v.dy)) out.push({ x, y });
  return out;
}

describe('T-1289 the map\'s side shows the known ground only from its top down', () => {
  it('draws a hall\'s known walls on the map\'s edge under unknown rock as unknown rock, in every turn', () => {
    const m = fortressMap();
    for (const turn of ALL_TURNS) {
      const c = new IsoCut(m);
      c.setView(Z, turn);
      const side = sideTiles(turn);
      expect(side.length).toBeGreaterThan(0);
      for (const { x, y } of side) {
        // The ground under the floor: its own material, its side face drawn.
        const top = c.mask(x, y, Z - 1);
        expect(top & CUT_BLOCK, `${turn} ${x},${y}`).toBe(CUT_BLOCK);
        expect(top & (CUT_U_FACE | CUT_V_FACE)).not.toBe(0);
        expect(top & CUT_UNDISCOVERED).toBe(0);
        // The hall's wall, known, under the unknown rock: drawn on the side as the unknown rock round it.
        const wall = c.mask(x, y, Z - 4);
        expect(wall & (CUT_U_FACE | CUT_V_FACE), `${turn} ${x},${y}`).not.toBe(0);
        expect(wall & CUT_UNDISCOVERED, `${turn} ${x},${y}`).toBe(CUT_UNDISCOVERED);
        expect(wall).toBe(c.mask(x, y, Z - 3));
      }
    }
  });

  it('keeps the strata of a map known all the way down, and a known face seen over open air', () => {
    const m = IsoTestMap.ground(W, W, 24, Z);
    // A pit dug from the surface by the map's west edge, down to Z − 3: its walls are seen from above.
    m.fill(2, 3, Z - 3, 3, 4, Z, TileKind.Open);
    m.fill(2, 3, Z - 3, 3, 4, Z - 3, TileKind.Floor);
    for (const turn of ALL_TURNS) {
      const c = new IsoCut(m);
      c.setView(Z, turn);
      for (const { x, y } of sideTiles(turn)) {
        for (let z = Z - 6; z < Z; z += 1) expect(c.mask(x, y, z) & CUT_UNDISCOVERED, `${turn} ${x},${y},${z}`).toBe(0);
      }
    }
    // Hidden rock between the ground and a known block: the known block's face over the pit keeps its material.
    for (let z = 0; z <= Z - 1; z += 1) for (let y = 0; y < W; y += 1) m.hide(4, y, z);
    m.flags[m.index(4, 3, Z - 2)] = (m.flags[m.index(4, 3, Z - 2)] as number) | TileFlag.Discovered;
    const c = new IsoCut(m);
    c.setView(Z, 2);
    const wall = c.mask(4, 3, Z - 2);
    expect(wall & (CUT_U_FACE | CUT_V_FACE)).not.toBe(0);
    expect(wall & CUT_UNDISCOVERED).toBe(0);
  });
});
