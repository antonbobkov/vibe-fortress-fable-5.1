import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { TerrainReader } from '@systems/terrain/reader';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, keepKennel, setupThreeYearsFortress, threeYearsWorldKnowingAll } from '../scenarios/three_years_fortress';
import { galleryReserved, keepGallery, type GalleryHost } from '../scenarios/three_years_army';

/**
 * T-855: the gate gallery's room is entered by one tile until its stair is dug, and on
 * `three-years-p2-3` at shift 150 the kennel's corner, forbidden for good, was the only way out of it:
 * two dwarves shut in there starved. The ground outside the way in is kept from workshops, and the
 * kennel's corners are opened once it stands, as every other workshop's are.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

function site(): { w: TestWorld; host: GalleryHost } {
  const w = new TestWorld({ seed: 't855-gallery', registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
  for (let y = sy - 8; y <= sy + 10; y += 1) for (let x = sx - 8; x <= sx + 9; x += 1) {
    for (let z = HALL_Z; z <= Z; z += 1) w.discover(w.index(x, y, z));
  }
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  w.build('door', w.index(sx, sy + 1, Z));
  w.build('door', w.index(sx, sy - 1, Z));
  const hall: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
  const dining: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx - 6; x <= sx - 2; x += 1) dining.push(w.index(x, y, HALL_Z));
  w.step(1);
  return { w, host: { cx, cy, z: Z, hallZ: HALL_Z, hearthHallTiles: hall, diningHallTiles: dining, strongSquad: true } };
}

describe('T-855 the gate gallery\'s way in stays open', () => {
  it('keeps the ground outside the last wall from workshops, before and after the site is planned', () => {
    const { w, host } = site();
    // Before: the row outside the last wall of either site, as well as the sites.
    for (const s of [1, -1]) {
      expect(galleryReserved(w, host, w.index(sx + 4 * s, sy + 5, Z)), `outside the last wall, side ${s}`).toBe(true);
      expect(galleryReserved(w, host, w.index(sx + 4 * s, sy + 6, Z))).toBe(false);
    }
    keepGallery(w, host, true, true);
    const g = host.gallery!;
    expect(g.opening).toEqual([w.index(sx + 4, sy + 4, Z)]);
    // After: the three tiles a dwarf steps out on, and no more of the west site.
    for (const dx of [3, 4, 5]) expect(galleryReserved(w, host, w.index(sx + dx, sy + 5, Z)), `outside the way in at ${dx}`).toBe(true);
    expect(galleryReserved(w, host, w.index(sx - 4, sy + 5, Z))).toBe(false);
  });

  it('three-years-p2-3: the kennel\'s corners are forbidden while it is built and open once it stands', () => {
    const w = threeYearsWorldKnowingAll('three-years-p2-3', 2);
    const state = setupThreeYearsFortress(w);
    w.step(1);
    keepKennel(w, state, true);
    const id = state.placedIds['kennel']!;
    expect(id).toBeDefined();
    const buildings = w.readers.of<BuildingsReader>('14');
    const terrain = w.readers.of<TerrainReader>('03');
    const corners = [0, 2, 6, 8].map((i) => buildings.get(id)!.footprint[i]!);
    w.step(1);
    expect(corners.map((t) => terrain.isForbidden(t))).toEqual([true, true, true, true]);
    // Still building: they stay forbidden, the dogs or none.
    keepKennel(w, state, false);
    w.step(1);
    expect(corners.every((t) => terrain.isForbidden(t))).toBe(true);
    (w.game.world.scheduler.byId('14') as BuildingsSystem).completeNow(id, 0, 0);
    w.step(1);
    keepKennel(w, state, false);
    w.step(1);
    expect(corners.map((t) => terrain.isForbidden(t))).toEqual([false, false, false, false]);
  });
});
