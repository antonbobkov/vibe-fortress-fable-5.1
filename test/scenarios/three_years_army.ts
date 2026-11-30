/**
 * T-835: the gate's gallery, where the three-year script's marksdwarves meet a raid or a siege at
 * the gate. T-842's arena found that four marksdwarves behind fortifications that no raider can
 * stand beside break nearly every siege of their tier: a fortification gives cover from a missile
 * shot in through it only to a creature beside it whose shooter is not (16 § Ranged resolution,
 * Cover). So the slits stand back from the way the raiders walk, across a "ditch" no raider can
 * stand on. Here the ditch is a row of candle stands: impassable furniture that stops no missile
 * (14 § Candle stands; 22's `blocksSightAt` is doors, bridges and floodgates only), a stone block
 * each, and light at the gate when a candle is to hand (18 § Siege breakers: a picklock seen at the
 * lock runs). A pick's channel would do it too, but over the cave farm, which lies under the east
 * side of the gate, it opens the farm to the sky.
 *
 * The gallery stands beside the gatehouse, east of it (west where the east has no room), its
 * columns outward from the gate's: the candle stands, the slits, a one-wide room where the
 * marksdwarves stand, each beside a slit, and its back wall. A stairwell joins the room to the halls
 * behind the second line; its column passes only natural rock, so it opens no other level. The
 * room is closed by its last wall only once the stair is dug, top down (03 § Designations: a stair's
 * worker stands on it or above it), so nobody is walled in and no builder is shut out.
 *
 *     x:  gx  gx+1 gx+2 gx+3 gx+4 gx+5       (east; the west mirrors it)
 *  gy-3   .    .    c    W    W    W
 *  gy-2   o    .    c    F    m    W        o  the tile outside the north door
 *  gy-1   D    W    c    F    m    W        D  a gate door, W a wall, F a fortification
 *  gy     S    W    c    F    m    W        S  the gate's stair, m a marksdwarf's tile
 *  gy+1   D    W    c    F    m    W        c  a candle stand
 *  gy+2   o    .    c    F    m    W        s  the gallery's stair down to the halls
 *  gy+3   .    .    c    W    s    W
 *  gy+4             .    W    G    W        G  the last wall, put up once the stair is dug
 */
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { TICKS_PER_DAY } from '@core/constants';
import type { TestWorld } from './test-world';
import { command } from './script-commands';
import { note } from './three_years_measurements';
import { KIT_FIRST } from './three_years_economy';

/** The part of the fortress's state the gallery reads. */
export interface GalleryHost {
  readonly cx: number;
  readonly cy: number;
  readonly z: number;
  readonly hallZ: number;
  readonly hearthHallTiles: readonly number[];
  readonly diningHallTiles: readonly number[];
  strongSquad?: boolean;
  gallery?: Gallery | null;
}

export interface Gallery {
  /** 1 east of the gate, -1 west. */
  readonly side: 1 | -1;
  readonly walls: readonly number[];
  readonly slits: readonly number[];
  readonly stands: readonly number[];
  /** The room's tiles, the stair's among them. */
  readonly room: readonly number[];
  /** The stair's surface tile, and the wall put up last. */
  readonly stair: number;
  readonly last: number;
  /** Where the marksdwarves are stationed: the room's middle tile. */
  readonly post: number;
  /** `build`: the walls, slits and stands; `stair`: the stairwell; `close`: the last wall; `done`. */
  phase: 'build' | 'stair' | 'close' | 'done';
  /** The day the stairwell was asked for, to ask again should it be lost. */
  stairAsked?: number;
}

/** The gallery's tiles on the surface for a side, by kind. */
function layout(w: TestWorld, host: GalleryHost, side: 1 | -1): { walls: number[]; slits: number[]; stands: number[]; room: number[]; last: number; post: number } | null {
  const gx = host.cx + 6, gy = host.cy + 6, z = host.z;
  const at = (dx: number, y: number): number => {
    const x = gx + side * dx;
    return x < 1 || x > w.map.w - 2 || y < 1 || y > w.map.h - 2 ? -1 : w.index(x, y, z);
  };
  const stands: number[] = [], slits: number[] = [], room: number[] = [], walls: number[] = [];
  for (let y = gy - 3; y <= gy + 3; y += 1) stands.push(at(2, y));
  for (let y = gy - 2; y <= gy + 2; y += 1) slits.push(at(3, y));
  for (let y = gy - 2; y <= gy + 3; y += 1) room.push(at(4, y));
  walls.push(at(3, gy - 3), at(4, gy - 3), at(3, gy + 3), at(3, gy + 4));
  for (let y = gy - 3; y <= gy + 4; y += 1) walls.push(at(5, y));
  const last = at(4, gy + 4);
  walls.push(last);
  if ([...stands, ...slits, ...room, ...walls].some((t) => t < 0)) return null;
  return { walls, slits, stands, room, last, post: at(4, gy) };
}

/** The stair's column below a room tile passes natural rock only, and its foot opens on a hall behind the second line. */
function stairFits(w: TestWorld, host: GalleryHost, t: number): boolean {
  const map = w.map;
  const x = map.xOf(t), y = map.yOf(t);
  for (let z = host.hallZ + 1; z < host.z; z += 1) {
    const u = w.index(x, y, z);
    if (map.kindAt(u) !== TileKind.Wall || map.hasFlag(u, TileFlag.Constructed) || map.designationAt(u) !== 0) return false;
    if (map.neighbors8(u).some((n) => map.kindAt(n) !== TileKind.Wall)) return false;
  }
  const foot = w.index(x, y, host.hallZ);
  const halls = new Set([...host.hearthHallTiles, ...host.diningHallTiles]);
  if (map.kindAt(foot) !== TileKind.Wall || map.hasFlag(foot, TileFlag.Constructed) || map.designationAt(foot) !== 0) return false;
  return [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => halls.has(w.index(x + dx!, y + dy!, host.hallZ)));
}

/** T-835: a gallery site on `side`, or null: every surface tile open floor with no building or zone. */
function siteOn(w: TestWorld, host: GalleryHost, side: 1 | -1): Gallery | null {
  const l = layout(w, host, side);
  if (l === null) return null;
  const buildings = w.readers.of<BuildingsReader>('14');
  const all = [...l.walls, ...l.slits, ...l.stands, ...l.room];
  const open = (t: number): boolean => [TileKind.Floor, TileKind.Shrub, TileKind.Sapling, TileKind.Tree].includes(w.map.kindAt(t)) &&
    buildings.at(t) === 0 && buildings.zoneAt(t) === 0;
  if (!all.every(open)) return null;
  // The stair at the room's south end first, then north, so that the room's middle is the marksdwarves'.
  const order = [...l.room].reverse();
  const stair = order.find((t) => stairFits(w, host, t));
  if (stair === undefined) return null;
  return { side, ...l, stair, phase: 'build' };
}

/**
 * T-835: the gallery's site is kept from workshops from the first day where raids come
 * (`keptClear`), on both sides of the gate, until one side is chosen.
 */
export function galleryReserved(w: TestWorld, host: GalleryHost, tile: number): boolean {
  if (host.strongSquad !== true || w.map.zOf(tile) !== host.z) return false;
  const x = w.map.xOf(tile), y = w.map.yOf(tile), gx = host.cx + 6, gy = host.cy + 6;
  if (y < gy - 3 || y > gy + 4) return false;
  const g = host.gallery;
  const sides: (1 | -1)[] = g === undefined ? [1, -1] : g === null ? [] : [g.side];
  return sides.some((s) => { const d = (x - gx) * s; return d >= 2 && d <= 5; });
}

/** T-835: the tile where the marksdwarves stand at the slits, once the gallery is joined to the halls; else 0. */
export function galleryPost(host: GalleryHost): number {
  const g = host.gallery;
  return g !== undefined && g !== null && (g.phase === 'close' || g.phase === 'done') ? g.post : 0;
}

/**
 * T-835: the gallery, planned once `wanted` (the marksdwarves have a squad, or a siege is near) and
 * the gate stands, then built, joined to the halls and closed; a wall, slit or stand that is gone
 * (burnt, broken by a ram) is placed again. Looked at once a day; placing again on any look.
 */
export function keepGallery(w: TestWorld, host: GalleryHost, wanted: boolean, calm: boolean): void {
  if (host.strongSquad !== true) return;
  const buildings = w.readers.of<BuildingsReader>('14');
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  if (host.gallery === undefined) {
    if (!wanted) return;
    const g = siteOn(w, host, 1) ?? siteOn(w, host, -1);
    host.gallery = g;
    note('three_years_gallery', g === null ? { day, site: 'none' } : { day, side: g.side > 0 ? 'east' : 'west', stair: [w.map.xOf(g.stair), w.map.yOf(g.stair)] });
    if (g === null) return;
  }
  const g = host.gallery;
  if (g === null) return;
  const builtAt = (t: number, type: string): boolean => { const b = buildings.get(buildings.at(t)); return b?.typeId === type && b.state === 'built'; };
  const place = (t: number, type: string): void => {
    if (buildings.at(t) !== 0) return;
    if (w.map.kindAt(t) === TileKind.Tree) {
      if (w.map.designationAt(t) === 0) command(w, { type: 'Designate', kind: 'chop', priority: KIT_FIRST, tiles: [t] }, ['precondition_failed']);
      return;
    }
    if (buildings.ghost(type, t, 0).reason !== null) return;
    command(w, { type: 'PlaceBuilding', buildingType: type, origin: t, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, ['bad_placement', 'occupied']);
  };
  const closed = g.phase === 'close' || g.phase === 'done';
  const walls = g.walls.filter((t) => t !== g.last || closed);
  for (const t of walls) place(t, 'wall');
  for (const t of g.slits) place(t, 'fortification');
  for (const t of g.stands) place(t, 'candle_stand');
  const shell = walls.every((t) => builtAt(t, 'wall')) && g.slits.every((t) => builtAt(t, 'fortification'));
  if (g.phase === 'build') {
    if (shell) g.phase = 'stair';
    else return;
  }
  if (g.phase === 'stair') {
    const column: number[] = [];
    for (let z = host.z; z >= host.hallZ; z -= 1) column.push(w.index(w.map.xOf(g.stair), w.map.yOf(g.stair), z));
    const dug = column.every((t, i) => w.map.kindAt(t) === (i === 0 ? TileKind.StairsDown : i === column.length - 1 ? TileKind.StairsUp : TileKind.StairsUpDown));
    if (dug) {
      g.phase = 'close';
      note('three_years_gallery', { day, joined: true });
    } else if (calm && (g.stairAsked === undefined || day - g.stairAsked >= 2) && column.every((t) => w.map.designationAt(t) === 0)) {
      // Asked for while calm, as the room opens to the halls once its foot is dug and its last wall is not up.
      g.stairAsked = day;
      command(w, { type: 'DesignateStairwell', x: w.map.xOf(g.stair), y: w.map.yOf(g.stair), zTop: host.z, zBottom: host.hallZ, priority: KIT_FIRST }, ['precondition_failed']);
      return;
    } else return;
  }
  if (g.phase === 'close') {
    place(g.last, 'wall');
    if (builtAt(g.last, 'wall')) {
      g.phase = 'done';
      note('three_years_gallery', { day, closed: true });
    }
  }
}
