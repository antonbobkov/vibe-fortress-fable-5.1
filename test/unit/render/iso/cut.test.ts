import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { ISO_LEVELS_BELOW } from '@render/constants';
import {
  CUT_BLOCK,
  CUT_SECTION,
  CUT_SEEN,
  CUT_TOP,
  CUT_U_FACE,
  CUT_UNDISCOVERED,
  CUT_V_FACE,
  IsoCut,
  isSeeThrough,
  levelsDrawn,
} from '@render/iso/cut';
import { IsoProjection, type Turn } from '@render/iso/projection';
import { ALL_TURNS, IsoTestMap } from './iso-test-map';

const Z = 12;

function cutOf(map: IsoTestMap, z: number, turn: Turn = 0): IsoCut {
  const c = new IsoCut(map);
  c.setView(z, turn);
  return c;
}

/** Ground with its floor on level Z and a pit dug from Z down to `bottom` over the box x0..x1, y0..y1. */
function pitMap(x0: number, y0: number, x1: number, y1: number, bottom: number): IsoTestMap {
  const m = IsoTestMap.ground(20, 20, 24, Z);
  m.fill(x0, y0, bottom, x1, y1, Z, TileKind.Open);
  m.fill(x0, y0, bottom, x1, y1, bottom, TileKind.Floor);
  return m;
}

describe('T-930 the plain cut', () => {
  it('draws the levels from the view level down ISO_LEVELS_BELOW, and nothing above', () => {
    expect(levelsDrawn(Z)).toEqual({ from: Z - ISO_LEVELS_BELOW, to: Z });
    expect(levelsDrawn(3)).toEqual({ from: 0, to: 3 });
    const m = new IsoTestMap(4, 4, 24);
    const c = cutOf(m, Z);
    expect(c.mask(1, 1, Z + 1)).toBe(0);
    expect(c.mask(1, 1, Z - ISO_LEVELS_BELOW - 1)).toBe(0);
    expect(c.mask(-1, 1, Z)).toBe(0);
  });

  it('draws the view level whole: every tile seen, every wall a block with its top', () => {
    const m = IsoTestMap.ground(10, 10, 24, Z);
    m.fill(2, 2, Z, 4, 4, Z + 3, TileKind.Wall);
    m.set(7, 7, Z, TileKind.Wall);
    for (const turn of ALL_TURNS) {
      const c = cutOf(m, Z, turn);
      for (let y = 0; y < 10; y += 1) {
        for (let x = 0; x < 10; x += 1) {
          const k = c.mask(x, y, Z);
          expect(k & CUT_SEEN).toBe(CUT_SEEN);
          expect(k & CUT_TOP).toBe(CUT_TOP);
        }
      }
      // Under the floor of the view level nothing is seen.
      expect(c.mask(5, 5, Z - 1) & (CUT_SEEN | CUT_TOP)).toBe(0);
      expect(c.mask(3, 3, Z) & CUT_BLOCK).toBe(CUT_BLOCK);
    }
  });

  it('draws a wall top as the cut when the tile above is not open, natural when it is', () => {
    const m = IsoTestMap.ground(10, 10, 24, Z);
    m.fill(2, 2, Z, 2, 2, Z + 1, TileKind.Wall); // rock above
    m.set(4, 4, Z, TileKind.Wall).set(4, 4, Z + 1, TileKind.Floor); // a floor above
    m.set(6, 6, Z, TileKind.Wall); // open air above
    const c = cutOf(m, Z);
    expect(c.mask(2, 2, Z) & CUT_SECTION).toBe(CUT_SECTION);
    expect(c.mask(4, 4, Z) & CUT_SECTION).toBe(CUT_SECTION);
    expect(c.mask(6, 6, Z) & CUT_SECTION).toBe(0);
    // Only the view level is cut.
    expect(cutOf(m, Z + 1).mask(2, 2, Z) & CUT_SECTION).toBe(0);
  });

  it('shows a wall face over a floor and toward the map edge, not toward another block', () => {
    const m = IsoTestMap.ground(10, 10, 24, Z);
    m.set(5, 5, Z, TileKind.Wall).set(6, 5, Z, TileKind.Wall);
    m.set(9, 9, Z, TileKind.Wall);
    const c = cutOf(m, Z, 0);
    // Turn 0: +u is +x, +v is +y.
    expect(c.mask(5, 5, Z) & (CUT_U_FACE | CUT_V_FACE)).toBe(CUT_V_FACE);
    expect(c.mask(6, 5, Z) & (CUT_U_FACE | CUT_V_FACE)).toBe(CUT_U_FACE | CUT_V_FACE);
    expect(c.mask(9, 9, Z) & (CUT_U_FACE | CUT_V_FACE)).toBe(CUT_U_FACE | CUT_V_FACE);
    // The rock under the floor shows its side at the map's edge only.
    expect(c.mask(9, 4, Z - 1)).toBe(CUT_U_FACE | CUT_BLOCK);
    expect(c.mask(4, 4, Z - 1)).toBe(0);
  });

  it('draws a pit: its floor and its back walls down to the bottom, at every turn', () => {
    const m = pitMap(8, 8, 11, 11, Z - 4);
    for (const turn of ALL_TURNS) {
      const p = new IsoProjection(m.w, m.h, turn);
      const c = cutOf(m, Z, turn);
      const u = (x: number, y: number): number => p.viewOf(x, y).u;
      const v = (x: number, y: number): number => p.viewOf(x, y).v;
      for (let y = 8; y <= 11; y += 1) {
        for (let x = 8; x <= 11; x += 1) {
          for (let k = Z - 3; k <= Z; k += 1) expect(c.mask(x, y, k) & CUT_SEEN).toBe(CUT_SEEN);
          expect(c.mask(x, y, Z - 4)).toBe(CUT_SEEN | CUT_TOP);
          expect(c.mask(x, y, Z - 5)).toBe(0);
        }
      }
      // Every rock tile next to the pit on levels Z-4..Z-1: a face toward the pit when the pit lies on
      // its +u or +v side, nothing otherwise.
      for (let k = Z - 4; k <= Z - 1; k += 1) {
        for (let y = 7; y <= 12; y += 1) {
          for (let x = 7; x <= 12; x += 1) {
            if (x >= 8 && x <= 11 && y >= 8 && y <= 11) continue;
            const inPit = (xx: number, yy: number): boolean => xx >= 8 && xx <= 11 && yy >= 8 && yy <= 11;
            let want = 0;
            for (const [nx, ny] of [
              [x + 1, y],
              [x - 1, y],
              [x, y + 1],
              [x, y - 1],
            ] as const) {
              if (!inPit(nx, ny)) continue; // on the bottom level the face stands over the pit's floor
              if (u(nx, ny) === u(x, y) + 1 && v(nx, ny) === v(x, y)) want |= CUT_U_FACE;
              if (v(nx, ny) === v(x, y) + 1 && u(nx, ny) === u(x, y)) want |= CUT_V_FACE;
            }
            if (want !== 0) want |= CUT_BLOCK;
            expect(c.mask(x, y, k), `turn ${turn} (${x}, ${y}, ${k})`).toBe(want);
          }
        }
      }
    }
  });

  it('sees down a one-tile shaft to the depth ISO_LEVELS_BELOW and no further', () => {
    const m = IsoTestMap.ground(6, 6, 24, Z);
    m.fill(3, 3, 0, 3, 3, Z, TileKind.Open);
    m.set(3, 3, 0, TileKind.Floor);
    const c = cutOf(m, Z);
    expect(c.seenFrom(3, 3)).toBe(Z - ISO_LEVELS_BELOW);
    for (let k = Z - ISO_LEVELS_BELOW; k <= Z; k += 1) expect(c.mask(3, 3, k) & CUT_SEEN).toBe(CUT_SEEN);
    expect(c.mask(3, 3, Z - ISO_LEVELS_BELOW - 1)).toBe(0);
    expect(c.mask(3, 3, 0)).toBe(0);
    // The shaft's back walls show their faces into it; the rock beside them does not.
    expect(c.mask(2, 3, Z - 5)).toBe(CUT_U_FACE | CUT_BLOCK);
    expect(c.mask(3, 2, Z - 5)).toBe(CUT_V_FACE | CUT_BLOCK);
    expect(c.mask(4, 3, Z - 5)).toBe(0);
    expect(c.mask(2, 2, Z - 5)).toBe(0);
  });

  it('sees through a glass floor and open water, not through a plain floor', () => {
    const m = IsoTestMap.ground(6, 6, 24, Z);
    m.fill(1, 1, Z - 2, 4, 4, Z, TileKind.Open);
    m.fill(1, 1, Z - 2, 4, 4, Z - 2, TileKind.Floor);
    m.glassFloor(2, 2, Z).set(3, 3, Z, TileKind.Floor);
    m.water(1, 1, Z - 1, 4);
    const c = cutOf(m, Z);
    expect(isSeeThrough(m, m.index(2, 2, Z))).toBe(true);
    expect(isSeeThrough(m, m.index(3, 3, Z))).toBe(false);
    expect(isSeeThrough(m, m.index(1, 1, Z - 1))).toBe(true);
    expect(c.mask(2, 2, Z)).toBe(CUT_SEEN | CUT_TOP);
    expect(c.mask(2, 2, Z - 2)).toBe(CUT_SEEN | CUT_TOP);
    expect(c.mask(3, 3, Z - 2)).toBe(0);
    expect(c.mask(1, 1, Z - 1) & CUT_SEEN).toBe(CUT_SEEN);
    expect(c.mask(1, 1, Z - 2)).toBe(CUT_SEEN | CUT_TOP);
    // Open air has no terrain top.
    expect(c.mask(4, 4, Z)).toBe(CUT_SEEN);
  });

  it('draws an undiscovered tile as an unexplored block with no cut, and does not see through it', () => {
    const m = IsoTestMap.ground(6, 6, 24, Z);
    m.fill(1, 1, Z - 3, 4, 4, Z, TileKind.Open);
    m.fill(1, 1, Z - 3, 4, 4, Z - 3, TileKind.Floor);
    m.hide(2, 2, Z).hide(3, 3, Z - 1).hide(0, 0, Z);
    m.set(0, 0, Z + 1, TileKind.Wall);
    const c = cutOf(m, Z);
    const top = c.mask(2, 2, Z);
    expect(top & (CUT_UNDISCOVERED | CUT_BLOCK | CUT_SEEN | CUT_TOP)).toBe(CUT_UNDISCOVERED | CUT_BLOCK | CUT_SEEN | CUT_TOP);
    expect(c.mask(0, 0, Z) & CUT_SECTION).toBe(0);
    expect(c.mask(2, 2, Z - 1)).toBe(0);
    expect(c.mask(2, 2, Z - 3)).toBe(0);
    const below = c.mask(3, 3, Z - 1);
    expect(below & (CUT_UNDISCOVERED | CUT_BLOCK | CUT_SEEN)).toBe(CUT_UNDISCOVERED | CUT_BLOCK | CUT_SEEN);
    expect(c.mask(3, 3, Z - 3)).toBe(0);
  });

  it('forgets its columns when the view is set again', () => {
    const m = IsoTestMap.ground(6, 6, 24, Z);
    const c = cutOf(m, Z);
    expect(c.mask(2, 2, Z - 1)).toBe(0);
    m.set(2, 2, Z, TileKind.Open);
    expect(c.mask(2, 2, Z - 1)).toBe(0);
    c.setView(Z, 0);
    expect(c.mask(2, 2, Z - 1) & CUT_SEEN).toBe(CUT_SEEN);
  });
});
