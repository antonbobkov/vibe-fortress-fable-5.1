import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { behindFortification, lineOfSightRanged } from '@systems/combat/ranged';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, armyPlan } from '../scenarios/three_years_fortress';
import { galleryHatch, galleryPost, galleryReserved, keepGallery, keepGalleryHatch, type GalleryHost } from '../scenarios/three_years_army';

/**
 * T-835: the three-year script's gate gallery. Beside the gatehouse it puts a row of candle stands,
 * a row of fortifications behind them, a one-wide room for the marksdwarves and a back wall, joins
 * the room to the hearth hall by a stair through natural rock, and closes the room once the stair is
 * dug. A raider outside a gate door shoots a marksdwarf at a slit through cover (16 § Ranged
 * resolution, Cover), and no raider can stand beside a slit.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

function site(seed: string): { w: TestWorld; host: GalleryHost } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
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
  // T-898: the gallery's walls wait for stone or metal: granite blocks to build them of.
  w.spawnItem('stone_block', 'granite', w.index(sx - 4, sy + 6, Z), 20);
  const hall: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
  const dining: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx - 6; x <= sx - 2; x += 1) dining.push(w.index(x, y, HALL_Z));
  w.step(1);
  return { w, host: { cx, cy, z: Z, hallZ: HALL_Z, hearthHallTiles: hall, diningHallTiles: dining, strongSquad: true } };
}

function finishAll(w: TestWorld): void {
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const buildings = w.readers.of<BuildingsReader>('14');
  for (let y = sy - 4; y <= sy + 5; y += 1) for (let x = sx + 1; x <= sx + 6; x += 1) {
    const id = buildings.at(w.index(x, y, Z));
    if (id !== 0 && buildings.get(id)?.state !== 'built') system.completeNow(id, 0, 0);
  }
}

describe('T-835 the three-year script\'s gate gallery', () => {
  it('builds the gallery east of the gate, joins it to the hearth hall and closes it last', () => {
    const { w, host } = site('t835-gallery');
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(galleryReserved(w, host, w.index(sx + 3, sy, Z)), 'kept from workshops before it is planned').toBe(true);
    keepGallery(w, host, false, true);
    expect(host.gallery, 'not planned before the marksdwarves have a squad').toBeUndefined();
    keepGallery(w, host, true, true);
    const g = host.gallery!;
    expect(g.side).toBe(1);
    const typeAt = (x: number, y: number): string | undefined => buildings.get(buildings.at(w.index(x, y, Z)))?.typeId;
    // The stands go up from the middle outward, the next ones once the nearer stand.
    expect([-3, -2, -1, 0, 1, 2, 3].map((dy) => typeAt(sx + 2, sy + dy))).toEqual([undefined, undefined, undefined, 'candle_stand', undefined, undefined, undefined]);
    for (let round = 0; round < 3; round += 1) { finishAll(w); keepGallery(w, host, true, true); }
    for (let y = sy - 3; y <= sy + 3; y += 1) expect(typeAt(sx + 2, y), `a candle stand at ${y - sy}`).toBe('candle_stand');
    for (let y = sy - 2; y <= sy + 2; y += 1) expect(typeAt(sx + 3, y), `a slit at ${y - sy}`).toBe('fortification');
    expect(typeAt(sx + 4, sy + 4), 'the last wall waits for the stair').toBeUndefined();
    expect(galleryPost(host), 'no post before the stair is dug').toBe(0);

    finishAll(w);
    keepGallery(w, host, true, true);
    expect(g.phase).toBe('stair');
    expect(w.map.xOf(g.stair)).toBe(sx + 4);
    expect(w.map.yOf(g.stair)).toBe(sy + 3);
    // The miners dig it.
    w.carve(w.index(sx + 4, sy + 3, Z), TileKind.StairsDown);
    for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx + 4, sy + 3, z), TileKind.StairsUpDown);
    w.carve(w.index(sx + 4, sy + 3, HALL_Z), TileKind.StairsUp);
    keepGallery(w, host, true, true);
    expect(g.phase).toBe('close');
    expect(typeAt(sx + 4, sy + 4)).toBe('wall');
    finishAll(w);
    keepGallery(w, host, true, true);
    expect(g.phase).toBe('done');
    expect(galleryPost(host)).toBe(w.index(sx + 4, sy, Z));
    // A hatch over the stair, locked while the marksdwarves hold the gallery.
    w.spawnItem('hatch', 'granite', w.index(sx + 4, sy - 2, Z));
    keepGallery(w, host, true, true);
    expect(typeAt(sx + 4, sy + 3)).toBe('hatch');
    finishAll(w);
    const hatch = galleryHatch(w, host);
    expect(hatch).not.toBe(0);
    keepGalleryHatch(w, host, true, true, [], w.tick);
    expect(buildings.get(hatch)?.mode).toBe('locked');
    keepGalleryHatch(w, host, false, false, [], w.tick);
    expect(buildings.get(hatch)?.mode).toBe('open');
    w.step(2);

    const room = w.index(sx + 4, sy - 2, Z);
    expect(w.reachable(room, w.index(sx + 4, sy, HALL_Z)), 'the room reaches the hearth hall').toBe(true);
    expect(w.reachable(w.index(sx, sy - 4, Z), room), 'nobody outside reaches the room').toBe(false);
    // No tile beside a slit outside the room is one a walker can stand on.
    for (let y = sy - 3; y <= sy + 3; y += 1) for (const x of [sx + 2, sx + 3]) {
      const t = w.index(x, y, Z);
      if (typeAt(x, y) === 'fortification') continue;
      expect(w.readers.pathing.passable(t, 'walker'), `${x - sx},${y - sy} is no standing ground`).toBe(false);
    }
    // A raider outside the north door shoots a marksdwarf at a slit through cover, and is shot at.
    const outside = w.index(sx, sy - 2, Z);
    expect(lineOfSightRanged(w.map, room, outside, 12, buildings)).toBe(true);
    expect(behindFortification(w.map, outside, room)).toBe(true);
    expect(behindFortification(w.map, room, outside)).toBe(false);
  });

  it('digs the gallery into the hillside where the gate lies in a cut, its way in a slit and the stand before it', () => {
    const { w, host } = site('t835-hillside');
    // The hill east of the gate: natural rock at the surface level from two columns out.
    for (let y = sy - 6; y <= sy + 7; y += 1) for (let x = sx + 2; x <= sx + 9; x += 1) w.carve(w.index(x, y, Z), TileKind.Wall);
    w.step(1);
    keepGallery(w, host, true, true);
    const g = host.gallery!;
    expect(g.side).toBe(1);
    expect(g.rock.length).toBeGreaterThan(20);
    expect(g.opening, 'a slit and its stand, since the last wall is the hill').toEqual([w.index(sx + 3, sy + 2, Z), w.index(sx + 2, sy + 2, Z)]);
    expect(w.map.designationAt(w.index(sx + 4, sy, Z)), 'the room is dug').not.toBe(0);
    expect(w.map.designationAt(w.index(sx + 5, sy, Z)), 'the back wall is the hill').toBe(0);
    // Dug, the slits and stands go up, all but the way in.
    for (let y = sy - 3; y <= sy + 3; y += 1) for (const x of [sx + 2, sx + 3, sx + 4]) {
      const t = w.index(x, y, Z);
      if (w.map.designationAt(t) !== 0) w.carve(t, TileKind.Floor);
    }
    w.step(1);
    keepGallery(w, host, true, true);
    finishAll(w);
    keepGallery(w, host, true, true);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.at(w.index(sx + 3, sy + 2, Z)), 'the way in stays open').toBe(0);
    expect(g.phase).toBe('stair');
    w.carve(w.index(sx + 4, sy + 3, Z), TileKind.StairsDown);
    for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx + 4, sy + 3, z), TileKind.StairsUpDown);
    w.carve(w.index(sx + 4, sy + 3, HALL_Z), TileKind.StairsUp);
    keepGallery(w, host, true, true);
    finishAll(w);
    keepGallery(w, host, true, true);
    expect(g.phase).toBe('done');
    w.step(2);
    expect(w.reachable(w.index(sx, sy - 4, Z), w.index(sx + 4, sy, Z)), 'nobody outside reaches the room').toBe(false);
    expect(w.reachable(w.index(sx + 4, sy - 2, Z), w.index(sx + 4, sy, HALL_Z)), 'the room reaches the hearth hall').toBe(true);
  });

  it('grows the army with the fortress toward twelve soldiers and four marksdwarves', () => {
    expect(armyPlan(20)).toEqual({ soldiers: 6, marks: 2 });
    expect(armyPlan(40)).toEqual({ soldiers: 6, marks: 2 });
    expect(armyPlan(54)).toEqual({ soldiers: 8, marks: 3 });
    expect(armyPlan(80)).toEqual({ soldiers: 12, marks: 4 });
    expect(armyPlan(200)).toEqual({ soldiers: 12, marks: 4 });
  });
});
