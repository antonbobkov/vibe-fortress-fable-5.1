/**
 * T-1191 (the owner: "always embark near the edge of the map? Let's choose location close to
 * center"): `02` § Arrival step 2 finds the wagon site nearest the centre of the local map, not the
 * arrival edge's midpoint; a lake, a cliff-bound hill or a volcano's pipe at the centre puts it on
 * the nearest ground outside that visitors can walk to, and the party and the animals stand where
 * they can walk to the wagon.
 */

import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { FluidType, Map3D, TileKind } from '@core/map3d';
import { buildFlatTestMap, FLAT_TEST_SURFACE_Z, HeadlessGame } from '@app/headless';
import { ARRIVAL_MAGMA_CLEARANCE, ARRIVAL_SEARCH_RADIUS, findWagonSite, mapCentre } from '@systems/embark';

const Z = FLAT_TEST_SURFACE_Z;

/** The columns within `r` of the map's centre (`dx² + dy² ≤ r²`). */
function disc(map: Map3D, r: number, fn: (x: number, y: number) => void): void {
  const c = mapCentre(map);
  for (let y = c.y - r; y <= c.y + r; y += 1) {
    for (let x = c.x - r; x <= c.x + r; x += 1) if ((x - c.x) ** 2 + (y - c.y) ** 2 <= r * r) fn(x, y);
  }
}

function distance(map: Map3D, x: number, y: number): number {
  const c = mapCentre(map);
  return Math.hypot(x - c.x, y - c.y);
}

/** A hill of radius `r` two levels above the plain, with sheer sides and no ramp: cut off on foot. */
function mesa(map: Map3D, r: number): void {
  const soil = map.materialAt(map.index(0, 0, Z));
  disc(map, r, (x, y) => {
    map.setKind(map.index(x, y, Z), TileKind.Wall, soil);
    map.setKind(map.index(x, y, Z + 1), TileKind.Wall, soil);
    map.setKind(map.index(x, y, Z + 2), TileKind.Floor, soil);
  });
}

/** Every creature of the arrival, and whether it can walk to the wagon and to the north edge. */
function walkers(game: HeadlessGame): { toWagon: boolean; toEdge: boolean; ring: number }[] {
  const a = game.arrival;
  if (a === null) throw new Error('no arrival');
  const map = game.map;
  const pathing = game.world.readers.pathing;
  const beside = map.index(a.wagon.x, a.wagon.y - 2, a.wagon.z);
  const edge = map.index(a.wagon.x, 0, map.columnSurfaceZ(a.wagon.x, 0));
  return [...a.dwarves, ...a.animals].map((id) => {
    const p = game.world.entities.get(id, C.Position) as { x: number; y: number; z: number };
    const at = map.index(p.x, p.y, p.z);
    return { toWagon: pathing.reachable(at, beside, 'walker'), toEdge: pathing.reachable(at, edge, 'walker'), ring: Math.max(Math.abs(p.x - a.wagon.x), Math.abs(p.y - a.wagon.y)) };
  });
}

describe('T-1191 the wagon lands near the middle of the map', () => {
  it('on open ground the wagon stands at the centre, the party and the animals round it', () => {
    const game = new HeadlessGame({ seed: 't1191-flat', world: 'flat-test', embark: 'default' });
    const a = game.arrival;
    if (a === null) throw new Error('no arrival');
    expect([a.wagon.x, a.wagon.y, a.wagon.z]).toEqual([mapCentre(game.map).x, mapCentre(game.map).y, Z]);
    expect(a.animals.length).toBeGreaterThan(0);
    for (const w of walkers(game)) {
      expect(w).toMatchObject({ toWagon: true, toEdge: true });
      expect(w.ring).toBeGreaterThanOrEqual(2);
      expect(w.ring).toBeLessThanOrEqual(3);
    }
  });

  it('a lake at the centre: the wagon stands on the nearest dry ground beside it', () => {
    const map = buildFlatTestMap();
    const water = Map3D.packFluid(7, FluidType.Water, false, false);
    disc(map, 8, (x, y) => { map.fluid[map.index(x, y, Z)] = water; });
    const site = findWagonSite(map);
    expect(site).not.toBeNull();
    const d = distance(map, site?.x ?? 0, site?.y ?? 0);
    // The patch's nearest tile is beyond the water (radius 8), the patch as near as that allows.
    expect(d).toBeGreaterThan(8);
    expect(d).toBeLessThanOrEqual(10.5);
  });

  it('a cliff-bound hill at the centre: the wagon stands below it, where visitors walk, and so does everyone', () => {
    const map = buildFlatTestMap();
    mesa(map, 9);
    const game = new HeadlessGame({ seed: 't1191-mesa', map, embark: 'default' });
    const a = game.arrival;
    if (a === null) throw new Error('no arrival');
    // Not on the hill, though its top is the nearest ground to the centre.
    expect(a.wagon.z).toBe(Z);
    expect(distance(map, a.wagon.x, a.wagon.y)).toBeGreaterThan(9);
    expect(distance(map, a.wagon.x, a.wagon.y)).toBeLessThanOrEqual(ARRIVAL_SEARCH_RADIUS);
    // Two rings away from a wagon at the hill's foot lie the hill's top tiles: nobody stands there.
    for (const w of walkers(game)) expect(w).toMatchObject({ toWagon: true, toEdge: true });
    // Without the walk rule (a map with no labels), the hill's top would have been the site.
    const bare = buildFlatTestMap();
    mesa(bare, 9);
    expect(findWagonSite(bare)?.z).toBe(Z + 2);
  });

  it('a hill the visitors can climb keeps the wagon on top', () => {
    const map = buildFlatTestMap();
    mesa(map, 9);
    // A ramp up each step on the west side: z 32 → 33 → 34.
    const c = mapCentre(map);
    const soil = map.materialAt(map.index(0, 0, Z));
    map.setKind(map.index(c.x - 10, c.y, Z), TileKind.Wall, soil);
    map.setKind(map.index(c.x - 10, c.y, Z + 1), TileKind.Ramp, soil);
    map.setKind(map.index(c.x - 11, c.y, Z), TileKind.Ramp, soil);
    map.setKind(map.index(c.x - 9, c.y, Z + 1), TileKind.Wall, soil);
    const game = new HeadlessGame({ seed: 't1191-ramp', map, embark: 'default' });
    const a = game.arrival;
    if (a === null) throw new Error('no arrival');
    expect([a.wagon.x, a.wagon.y, a.wagon.z]).toEqual([c.x, c.y, Z + 2]);
    for (const w of walkers(game)) expect(w).toMatchObject({ toWagon: true, toEdge: true });
  });

  it("a volcano's pipe at the centre: the wagon keeps ARRIVAL_MAGMA_CLEARANCE from its magma", () => {
    const map = buildFlatTestMap();
    const magma = Map3D.packFluid(7, FluidType.Magma, false, true);
    disc(map, 2, (x, y) => {
      for (let z = Z - 3; z <= Z; z += 1) {
        map.setKind(map.index(x, y, z), TileKind.Open, 0);
        map.fluid[map.index(x, y, z)] = magma;
      }
    });
    const site = findWagonSite(map);
    if (site === null) throw new Error('no site');
    const c = mapCentre(map);
    // Chebyshev from the pipe's nearest magma column (radius 2) to the patch's centre.
    let nearest = Infinity;
    disc(map, 2, (x, y) => { nearest = Math.min(nearest, Math.max(Math.abs(x - site.x), Math.abs(y - site.y))); });
    expect(nearest).toBeGreaterThan(ARRIVAL_MAGMA_CLEARANCE);
    expect(distance(map, site.x, site.y)).toBeLessThan(ARRIVAL_MAGMA_CLEARANCE + 4);
    expect(site.z).toBe(Z);
    expect([site.x, site.y]).not.toEqual([c.x, c.y]);
  });

  it('woods: a clear patch within ARRIVAL_SEARCH_RADIUS wins over a nearer wooded one; none within it clears the nearest', () => {
    const map = buildFlatTestMap();
    const c = mapCentre(map);
    // Trees on every column within 15 of the centre except one clear 3×3 at distance 12.
    disc(map, 15, (x, y) => map.setKind(map.index(x, y, Z), TileKind.Tree, 1));
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) map.setKind(map.index(c.x + 12 + dx, c.y + dy, Z), TileKind.Floor, map.materialAt(map.index(0, 0, Z)));
    const site = findWagonSite(map);
    expect(site).toMatchObject({ x: c.x + 12, y: c.y, cleared: [] });

    // Woods out to 25: no clear patch within the radius, so the centre's trees are felled.
    const wooded = buildFlatTestMap();
    disc(wooded, 25, (x, y) => wooded.setKind(wooded.index(x, y, Z), TileKind.Tree, 1));
    const felled = findWagonSite(wooded);
    expect(felled).toMatchObject({ x: c.x, y: c.y });
    expect(felled?.cleared).toHaveLength(9);
    for (const i of felled?.cleared ?? []) expect(wooded.kindAt(i)).toBe(TileKind.Floor);
  });
});
