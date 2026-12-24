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
 * marksdwarves stand, each beside a slit, and its back wall. Where the gate lies in a cut between
 * hills, the gallery is dug into the hillside, and its walls are the hill's own rock. A stairwell
 * joins the room to the halls behind the second line; its column passes only natural walls, so it
 * opens no other level (T-891: where they are soil, the soil lining lines them once sappers can
 * come, and paves the room's floor over soil, since a sapper digs soil). The stair is dug top down (03 § Designations: a stair's worker stands on it
 * or above it) while the room still has a way in from outside (its last wall, or in the hillside a
 * slit and the stand before it), which is closed once the stair is dug, so nobody is walled in.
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
import { blocksProjectile, bresenham2D } from '@systems/combat/ranged';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops';
import type { JobsReader } from '@systems/jobs';
import { TICKS_PER_DAY } from '@core/constants';
import type { TestWorld } from './test-world';
import { command } from './script-commands';
import { note } from './three_years_measurements';
import { KIT_FIRST } from './three_years_economy';
import { C, ItemFlag } from '@core/components';
import { pastHoldMark } from '@systems/dwarves/needs';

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
  /** The day a site was last looked for. */
  galleryLooked?: number;
  /** T-1224: the last tick the hatch was opened under the alert for a marksdwarf's hunger or thirst. */
  galleryRelief?: number;
}

/** T-835: where no site fits, one is looked for again this many days later (a tree felled, a workshop moved below). */
const GALLERY_LOOK_DAYS = 7;
/**
 * T-835: the zones the gallery's ground is taken from, as a player moves a stockpile's edge or a
 * meeting area aside: the general stockpile lies west of the gate, the meeting area south, the
 * gatherers' zone over every shrub. A farm plot, a pasture and the wagon are not moved.
 */
const GIVEN_UP_ZONES: readonly string[] = ['gather', 'stockpile', 'meeting_area'];

/** T-835: the room must see a gate door's outside tile within this range (the crossbow's, weapons-and-armor.md). */
const GALLERY_RANGE = 12;
/**
 * T-835: the sites tried after the two beside the gate: rows along, columns of open ground between,
 * then north or south of the gate (`across`) and aside from its column; the sight of a door's outside
 * tile from the room decides whether one serves.
 */
const GALLERY_PLACES: readonly (readonly [number, number, boolean])[] = [
  ...[[0, 1], [0, -1], [0, 2], [0, -2], [1, 0], [1, 1], [1, -1], [0, 3], [0, -3], [2, 0], [1, 2], [1, -2], [2, 1], [2, -1]].map(([g, s]) => [g!, s!, false] as const),
  ...[0, 1, 2].flatMap((g) => [4, -4, 5, -5, 6, -6].map((s) => [g, s, true] as const)),
];

export interface Gallery {
  /** 1 east of the gate, -1 west (south and north, `across`). */
  readonly side: 1 | -1;
  readonly across?: boolean;
  readonly walls: readonly number[];
  readonly slits: readonly number[];
  readonly stands: readonly number[];
  /** The room's tiles, the stair's among them. */
  readonly room: readonly number[];
  /** The stair's surface tile, and the wall put up last. */
  readonly stair: number;
  readonly last: number;
  /** The tiles left open as the way in until the stair is dug: the last wall, or a slit and its stand. */
  readonly opening: readonly number[];
  /** The tiles of natural rock: a wall that stands already, or ground to dig before a slit, a stand or the room. */
  readonly rock: readonly number[];
  /** Where the marksdwarves are stationed: the room's middle tile. */
  readonly post: number;
  /** `build`: the walls, slits and stands; `stair`: the stairwell; `close`: the way in; `done`. */
  phase: 'build' | 'stair' | 'close' | 'done';
  /** The day the stairwell was asked for, to ask again should it be lost, and whether that was its top (T-1537). */
  stairAsked?: number;
  stairTop?: boolean;
  /** T-898: the wall tiles placed again of whatever there is, once their wall of stone or metal stalled. */
  anyWall?: number[];
}

/**
 * The gallery's tiles on the surface for a side, by kind: `gap` columns of open ground between the
 * gate's walls and the candle stands, its middle `shift` rows south of the gate's stair.
 */
function layout(w: TestWorld, host: GalleryHost, side: 1 | -1, gap = 0, shift = 0, across = false): { walls: number[]; slits: number[]; stands: number[]; room: number[]; last: number; post: number } | null {
  const cx = host.cx + 6, cy = host.cy + 6, z = host.z;
  // `dx` columns out from the gate (rows, `across`: south or north of it), `y` along it.
  const gy = across ? cx + shift : cy + shift;
  const at = (dx: number, y: number): number => {
    const out = side * (dx + gap);
    const x = across ? y : cx + out;
    const yy = across ? cy + out : y;
    return x < 1 || x > w.map.w - 2 || yy < 1 || yy > w.map.h - 2 ? -1 : w.index(x, yy, z);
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

/** Natural rock at the surface level: a hill's side, which stands as a wall or is dug for the room. */
function rockAt(w: TestWorld, t: number): boolean {
  return w.map.kindAt(t) === TileKind.Wall && !w.map.hasFlag(t, TileFlag.Constructed);
}

/** The stair's column below a room tile passes natural rock only, and its foot opens on a hall behind the second line. */
function stairFits(w: TestWorld, host: GalleryHost, t: number): boolean {
  const map = w.map;
  const x = map.xOf(t), y = map.yOf(t);
  for (let z = host.hallZ + 1; z < host.z; z += 1) {
    const u = w.index(x, y, z);
    if (map.kindAt(u) !== TileKind.Wall || map.hasFlag(u, TileFlag.Constructed) || map.designationAt(u) !== 0) return false;
    // T-914: nor beside rock designated to dig (a coal drift off the gate's stair, in front of the
    // line, still to dig), which would join the stairwell to the shaft once dug.
    if (map.neighbors8(u).some((n) => map.kindAt(n) !== TileKind.Wall || map.designationAt(n) !== 0)) return false;
  }
  const foot = w.index(x, y, host.hallZ);
  const halls = new Set([...host.hearthHallTiles, ...host.diningHallTiles]);
  if (map.kindAt(foot) !== TileKind.Wall || map.hasFlag(foot, TileFlag.Constructed) || map.designationAt(foot) !== 0) return false;
  return [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => halls.has(w.index(x + dx!, y + dy!, host.hallZ)));
}

/** A clear line from `from` to `to` on the surface, the gallery's own stands and slits counted as built (dug, in a hillside). */
function seesOnceBuilt(w: TestWorld, buildings: BuildingsReader, from: number, to: number, own: ReadonlySet<number>): boolean {
  const map = w.map;
  if (Math.max(Math.abs(map.xOf(to) - map.xOf(from)), Math.abs(map.yOf(to) - map.yOf(from))) > GALLERY_RANGE) return false;
  const line = bresenham2D(map.xOf(from), map.yOf(from), map.xOf(to), map.yOf(to));
  for (let i = 1; i < line.length - 1; i += 1) {
    const t = map.index(line[i]!.x, line[i]!.y, map.zOf(from));
    if (own.has(t)) continue;
    if (blocksProjectile(map, t, from, to, buildings)) return false;
  }
  return true;
}

/** T-835: a gallery site, or why there is none: open ground or the hill's rock, no building, no zone it may not take. */
export function siteOn(w: TestWorld, host: GalleryHost, side: 1 | -1, gap = 0, shift = 0, across = false): Gallery | string {
  const l = layout(w, host, side, gap, shift, across);
  if (l === null) return 'map edge';
  const buildings = w.readers.of<BuildingsReader>('14');
  const all = [...l.walls, ...l.slits, ...l.stands, ...l.room];
  // Never on the gate's own tiles or the tile outside a door, where the gate is reached.
  const gate = new Set<number>();
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -1; dx <= 1; dx += 1) gate.add(w.index(host.cx + 6 + dx, host.cy + 6 + dy, host.z));
  for (const t of all) {
    if (gate.has(t)) return 'the gate';
    const kind = w.map.kindAt(t);
    if (!rockAt(w, t) && ![TileKind.Floor, TileKind.Shrub, TileKind.Sapling, TileKind.Tree, TileKind.Boulder].includes(kind)) return `ground ${kind} at ${w.map.xOf(t)},${w.map.yOf(t)}`;
    if (rockAt(w, t) && w.map.designationAt(t) !== 0) return `dig at ${w.map.xOf(t)},${w.map.yOf(t)}`;
    if (buildings.at(t) !== 0) return `${buildings.get(buildings.at(t))?.typeId ?? 'building'} at ${w.map.xOf(t)},${w.map.yOf(t)}`;
    const zone = buildings.zoneAt(t);
    if (zone !== 0 && !GIVEN_UP_ZONES.includes(buildings.zone(zone)?.type ?? '')) return `${buildings.zone(zone)?.type ?? 'zone'} at ${w.map.xOf(t)},${w.map.yOf(t)}`;
  }
  // From the room the slits look out on the tile outside a gate door, where a breaker or a picklock stands.
  const gx = host.cx + 6, gy = host.cy + 6;
  const doorsOut = [w.index(gx, gy - 2, host.z), w.index(gx, gy + 2, host.z)];
  const own = new Set([...l.stands, ...l.slits]);
  if (!l.room.some((t) => doorsOut.some((d) => seesOnceBuilt(w, buildings, t, d, own)))) return 'no sight of the gate';
  // The stair at the room's south end first, then north, so that the room's middle is the marksdwarves'.
  const order = [...l.room].reverse();
  const stair = order.find((t) => stairFits(w, host, t));
  if (stair === undefined) return 'no stair through natural rock';
  const rock = all.filter((t) => rockAt(w, t));
  // The way in while the stair is dug: the last wall's gap; in a hillside, the slit by the stair's end and the stand before it.
  const opening = !rockAt(w, l.last) ? [l.last] : l.room.indexOf(stair) >= 3 ? [l.slits[4]!, l.stands[5]!] : [l.slits[0]!, l.stands[1]!];
  if (opening.length > 1) {
    // The stand's own outside must be ground a walker reaches.
    const outside = w.map.neighbors8(opening[1]!).filter((n) => !all.includes(n) && !rockAt(w, n));
    if (outside.length === 0) return 'no way in';
  }
  return { side, across, ...l, stair, opening, rock, phase: 'build' };
}

/**
 * T-835: the gallery's site is kept from workshops from the first day where raids come
 * (`keptClear`), on both sides of the gate, until one side is chosen.
 */
export function galleryReserved(w: TestWorld, host: GalleryHost, tile: number): boolean {
  if (host.strongSquad !== true || w.map.zOf(tile) !== host.z) return false;
  const g = host.gallery;
  // Once planned, its own tiles and the ground outside its way in; before, the two sites beside the
  // gate and the row outside their last wall. T-855: a workshop's corner, forbidden while it is built,
  // must not shut the way in while dwarves are inside building the room.
  if (g !== undefined && g !== null) return [...g.walls, ...g.slits, ...g.stands, ...g.room].includes(tile) || wayIn(w, g).includes(tile);
  const x = w.map.xOf(tile), y = w.map.yOf(tile), gx = host.cx + 6, gy = host.cy + 6;
  if (g === null || y < gy - 3 || y > gy + 5) return false;
  return [1, -1].some((s) => { const d = (x - gx) * s; return d >= 2 && d <= 5; });
}

/** T-855: the tiles outside the gallery's way in (beside its opening, not of the gallery). */
function wayIn(w: TestWorld, g: Gallery): number[] {
  const own = new Set([...g.walls, ...g.slits, ...g.stands, ...g.room]);
  return [...new Set(g.opening.flatMap((t) => w.map.neighbors8(t)))].filter((n) => !own.has(n) && w.map.zOf(n) === w.map.zOf(g.post));
}

/** T-835: the tile where the marksdwarves stand at the slits, once the gallery is joined to the halls; else 0. */
export function galleryPost(host: GalleryHost): number {
  const g = host.gallery;
  return g !== undefined && g !== null && (g.phase === 'close' || g.phase === 'done') ? g.post : 0;
}

/**
 * T-891: the gallery's stairwell below the surface, from the level under the room to its foot on the
 * hall level, once the gallery is closed; else none. `stairFits` takes a column through any natural
 * wall, soil too, so the soil lining (`keepSoilLined`) lines it: a sapper digs soil, and on
 * `three-years-p4-2` (peril 4, day 370) one dug three tiles from the open ground behind the gallery
 * into its stairwell one level down, behind the second line, and 49 died in the halls.
 */
export function galleryColumn(w: TestWorld, host: GalleryHost): number[] {
  const g = host.gallery;
  if (g === undefined || g === null || g.phase !== 'done') return [];
  const column: number[] = [];
  for (let z = host.z - 1; z >= host.hallZ; z -= 1) column.push(w.index(w.map.xOf(g.stair), w.map.yOf(g.stair), z));
  return column;
}

/**
 * T-891: the room's floor but for the stair's tile, once the gallery is closed: the room is joined to
 * the halls (through the hatch), so a tunnel's stair cut up into it from the soil below comes out on
 * the fortress's side. The soil lining paves it where soil lies under it.
 */
export function galleryFloor(host: GalleryHost): number[] {
  const g = host.gallery;
  if (g === undefined || g === null || g.phase !== 'done') return [];
  return g.room.filter((t) => t !== g.stair);
}

/**
 * T-898: the material the gallery's walls are built of: of the stone blocks, raw stone and bars to
 * hand (not forbidden, reserved, installed, a merchant's or foreign), the stone with the most units,
 * else the metal other than steel with the most (steel is the soldiers'); -1 when there is neither,
 * and the wall is placed of whatever there is. A wall placed with no material chosen takes the nearest input, logs among
 * them: on `three-years-p4-2` (peril 4) two of the gallery's walls were of wood, and the fire the
 * siege's powder blast at the gate lit (day 371) burnt both out the next day (05 § Fire: a wooden
 * construction burns out); the siege walked in through them and down the stair (52 dead).
 */
export function fireproofWallMaterial(w: TestWorld): number {
  const ent = w.game.world.entities;
  const types = w.game.registry.table('items');
  const materials = w.game.registry.table<{ id: string; class: string }>('materials');
  const wanted = new Set(['stone_block', 'raw_stone', 'bar'].map((id) => types.index(id)));
  const units = new Map<number, number>();
  const skip = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Installed | ItemFlag.Merchant | ItemFlag.Foreign;
  for (const id of ent.with(C.Item)) {
    const it = ent.get(id, C.Item)!;
    if (!wanted.has(it.type) || (it.flags & skip) !== 0) continue;
    units.set(it.material, (units.get(it.material) ?? 0) + it.count);
  }
  const best = (ok: (m: { id: string; class: string }) => boolean): number => {
    let pick = -1, most = 0;
    for (const [m, n] of [...units.entries()].sort((a, b) => a[0] - b[0])) {
      const row = materials.byIndex(m);
      if (row !== undefined && ok(row) && n > most) { pick = m; most = n; }
    }
    return pick;
  };
  const stone = best((m) => m.class === 'stone');
  return stone >= 0 ? stone : best((m) => m.class === 'metal' && m.id !== 'steel');
}

/** T-898: how long a gallery wall of stone or metal waits for its builder before it is placed again of whatever there is (a day; *unmeasured*). */
export const GALLERY_WALL_WAIT_TICKS = TICKS_PER_DAY;

/** T-835: the first site that serves, beside the gate first (east, then west), or why none does. */
function findSite(w: TestWorld, host: GalleryHost): Gallery | string {
  const east = siteOn(w, host, 1);
  if (typeof east !== 'string') return east;
  const west = siteOn(w, host, -1);
  if (typeof west !== 'string') return west;
  for (const [gap, shift, across] of GALLERY_PLACES) {
    for (const side of [1, -1] as const) {
      const there = siteOn(w, host, side, gap, shift, across);
      if (typeof there !== 'string') return there;
    }
  }
  return `east: ${east}; west: ${west}`;
}

/**
 * T-835: the gallery, planned once `wanted` (the marksdwarves have a squad, or a siege is near) and
 * the gate stands, then built, joined to the halls and closed; a wall, slit or stand that is gone
 * (burnt, broken by a ram) is placed again. Placing again on any look.
 */
export function keepGallery(w: TestWorld, host: GalleryHost, wanted: boolean, calm: boolean): void {
  if (host.strongSquad !== true) return;
  const buildings = w.readers.of<BuildingsReader>('14');
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  if (host.gallery === undefined || (host.gallery === null && day - (host.galleryLooked ?? 0) >= GALLERY_LOOK_DAYS)) {
    if (!wanted) return;
    const g = findSite(w, host);
    const first = host.gallery === undefined;
    host.gallery = typeof g === 'string' ? null : g;
    host.galleryLooked = day;
    if (typeof g === 'string') {
      if (first) note('three_years_gallery', { day, site: 'none', why: g });
      return;
    }
    note('three_years_gallery', { day, side: g.side > 0 ? (g.across ? 'south' : 'east') : g.across ? 'north' : 'west', stair: [w.map.xOf(g.stair), w.map.yOf(g.stair)],
      post: [w.map.xOf(g.post) - host.cx - 6, w.map.yOf(g.post) - host.cy - 6], rock: g.rock.length });
    // Its ground leaves the zones it lay in.
    const all = new Set([...g.walls, ...g.slits, ...g.stands, ...g.room]);
    const zones = new Set([...all].map((t) => buildings.zoneAt(t)).filter((z) => z !== 0));
    for (const id of zones) {
      const keep = (buildings.zone(id)?.tiles ?? []).filter((t) => !all.has(t));
      if (keep.length > 0) command(w, { type: 'ResizeZone', zoneId: id, tiles: keep }, ['bad_zone_tiles']);
      else command(w, { type: 'RemoveZone', zoneId: id });
    }
  }
  const g = host.gallery;
  if (g === null) return;
  const rock = new Set(g.rock);
  const builtAt = (t: number, type: string): boolean => {
    if (type === 'wall' && rock.has(t) && rockAt(w, t)) return true;
    const b = buildings.get(buildings.at(t));
    return b?.typeId === type && b.state === 'built';
  };
  const dug = (t: number): boolean => w.map.kindAt(t) !== TileKind.Wall || !rock.has(t);
  const place = (t: number, type: string): void => {
    if (buildings.at(t) !== 0) return;
    // A hill's rock stands as the wall; for anything else it is dug first, a tree felled, a boulder dug.
    if (rock.has(t) && rockAt(w, t)) {
      if (type !== 'wall' && w.map.designationAt(t) === 0) command(w, { type: 'Designate', kind: 'dig', priority: KIT_FIRST, tiles: [t] }, ['precondition_failed']);
      return;
    }
    if (w.map.kindAt(t) === TileKind.Tree || w.map.kindAt(t) === TileKind.Boulder) {
      const kind = w.map.kindAt(t) === TileKind.Tree ? 'chop' : 'dig';
      if (w.map.designationAt(t) === 0) command(w, { type: 'Designate', kind, priority: KIT_FIRST, tiles: [t] }, ['precondition_failed']);
      return;
    }
    if (type === 'room') return;
    if (buildings.ghost(type, t, 0).reason !== null) return;
    // T-898: a wall of stone or metal where there is some to hand (a wall of logs burns), else of whatever there is.
    const material = type === 'wall' && !(g.anyWall ?? []).includes(t) ? Math.max(0, fireproofWallMaterial(w)) : 0;
    command(w, { type: 'PlaceBuilding', buildingType: type, origin: t, orientation: 0, materialChoice: material, priority: KIT_FIRST }, ['bad_placement', 'occupied']);
  };
  // T-898: a wall of a chosen material that nobody has taken up for `GALLERY_WALL_WAIT_TICKS` (its
  // stone or bars gone, or out of reach) is taken down and placed again of whatever there is: on the
  // first paired sweep, `three-years-p4-2`'s walls of stone stood planned for 75 days, their jobs
  // open, and the gallery never closed.
  const jobs = w.readers.of<JobsReader>('11');
  for (const t of g.walls) {
    const id = buildings.at(t);
    const b = buildings.get(id);
    if (b?.typeId !== 'wall' || b.state !== 'planned' || (b.settings['materialChoice'] ?? 0) === 0) continue;
    const job = jobs.byKey(`build:${id}`);
    if (job === undefined || (job.state !== 'open' && job.state !== 'blocked') || w.tick - job.createdTick < GALLERY_WALL_WAIT_TICKS) continue;
    if (command(w, { type: 'CancelBuilding', buildingId: id }).ok) g.anyWall = [...(g.anyWall ?? []), t];
  }
  const closed = g.phase === 'close' || g.phase === 'done';
  const open = new Set(closed ? [] : g.opening);
  const walls = g.walls.filter((t) => !open.has(t));
  const slits = g.slits.filter((t) => !open.has(t));
  for (const t of g.room) place(t, 'room');
  // The way in is dug in a hillside before the stair is, and built only once it is.
  for (const t of g.opening) if (!closed && rock.has(t) && rockAt(w, t) && w.map.designationAt(t) === 0) command(w, { type: 'Designate', kind: 'dig', priority: KIT_FIRST, tiles: [t] }, ['precondition_failed']);
  for (const t of walls) place(t, 'wall');
  for (const t of slits) place(t, 'fortification');
  // The stands go up from the middle outward, each once those nearer the middle stand: a stand finished
  // under a dwarf moves it to a free tile beside it (14), and beside the gate's walls the middle ones
  // have none but the stands not yet built (the first paired sweep left a hauler standing in one).
  const middle = (g.stands.length - 1) / 2;
  const byMiddle = [...g.stands.keys()].sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b);
  for (const i of byMiddle) {
    const t = g.stands[i]!;
    if (open.has(t)) continue;
    const nearer = byMiddle.filter((j) => Math.abs(j - middle) < Math.abs(i - middle) && !open.has(g.stands[j]!));
    if (nearer.every((j) => builtAt(g.stands[j]!, 'candle_stand'))) place(t, 'candle_stand');
  }
  const shell = walls.every((t) => builtAt(t, 'wall')) && slits.every((t) => builtAt(t, 'fortification')) &&
    [...g.room, ...g.opening].every(dug);
  if (g.phase === 'build') {
    if (!shell) return;
    g.phase = 'stair';
  }
  if (g.phase === 'stair') {
    const column: number[] = [];
    for (let z = host.z; z >= host.hallZ; z -= 1) column.push(w.index(w.map.xOf(g.stair), w.map.yOf(g.stair), z));
    const done = column.every((t, i) => w.map.kindAt(t) === (i === 0 ? TileKind.StairsDown : i === column.length - 1 ? TileKind.StairsUp : TileKind.StairsUpDown));
    if (done) {
      g.phase = 'close';
      note('three_years_gallery', { day, joined: true });
    } else {
      // T-1537: the stair's top is dug first, with a hatch in hand (T-1468: asked for from the gallery's
      // planning, `askGalleryHatch`), and the hatch built over it; only then is the column below dug, so the
      // room is never joined to the halls by a stair that nothing can shut. All asked for while calm.
      const [top, ...below] = column;
      if (w.map.kindAt(top!) === TileKind.StairsDown) putGalleryHatch(w, g);
      const topDone = builtAt(top!, 'hatch');
      const next = topDone ? below : [top!];
      const ready = topDone || (w.map.kindAt(top!) !== TileKind.StairsDown && hatchInHand(w));
      if (!calm || !ready || (g.stairAsked !== undefined && day - g.stairAsked < 2 && g.stairTop === !topDone) || next.some((t) => w.map.designationAt(t) !== 0)) return;
      g.stairAsked = day;
      g.stairTop = !topDone;
      for (const t of next) {
        const kind = t === top ? 'stairs_down' : t === column[column.length - 1] ? 'stairs_up' : 'stairs_updown';
        command(w, { type: 'Designate', kind, priority: KIT_FIRST, tiles: [t] }, ['precondition_failed']);
      }
      return;
    }
  }
  if (g.phase === 'close') {
    const [first, second] = g.opening;
    place(first!, g.opening.length > 1 ? 'fortification' : 'wall');
    if (second !== undefined) place(second, 'candle_stand');
    if (builtAt(first!, g.opening.length > 1 ? 'fortification' : 'wall') && (second === undefined || builtAt(second, 'candle_stand'))) {
      g.phase = 'done';
      note('three_years_gallery', { day, closed: true });
    }
  }
  if (g.phase === 'close' || g.phase === 'done') putGalleryHatch(w, g);
}

/**
 * A hatch over the stair's top, which the script locks while the marksdwarves hold the gallery
 * (`keepGalleryHatch`). A locked hatch is no breaker's face but the picklock's, and the search for one
 * does not pass it (18 § Siege breakers): without it, once a siege had broken the gate and found the
 * second line below a stair, its ram took the gallery's built wall as the face, broke in and came down
 * the stair into the halls (the second paired sweep, `three-years-p4-5` at shift 50: 28 killed).
 * T-1537: placed as soon as the stair's top is dug, before the column below it joins the room to the
 * halls. Placed on the joining (T-1468), or after eight days without a hatch, it left the stair open:
 * on `three-years-p4-4` at shift 50 the stair joined on day 152, and a raid of 19 came down it on day 154
 * past gate and inner doors all locked, before hatch or last wall was built (37 dead).
 */
function putGalleryHatch(w: TestWorld, g: Gallery): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  if (w.map.kindAt(g.stair) === TileKind.StairsDown && buildings.at(g.stair) === 0 && buildings.ghost('hatch', g.stair, 0).reason === null) {
    command(w, { type: 'PlaceBuilding', buildingType: 'hatch', origin: g.stair, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, ['bad_placement', 'occupied', 'no_material']);
  }
}

/**
 * T-898: the gallery's room is shut from outside: every wall stands (built, or the hill's rock) and
 * every slit is built. A room with a wall or a slit gone is no post for the marksdwarves: the raiders
 * walk in and they are shut in with them.
 */
export function galleryShut(w: TestWorld, host: GalleryHost): boolean {
  const g = host.gallery;
  if (g === undefined || g === null) return false;
  const buildings = w.readers.of<BuildingsReader>('14');
  const rock = new Set(g.rock);
  const built = (t: number, type: string): boolean => {
    if (type === 'wall' && rock.has(t) && rockAt(w, t)) return true;
    const b = buildings.get(buildings.at(t));
    return b?.typeId === type && b.state === 'built';
  };
  return g.walls.every((t) => built(t, 'wall')) && g.slits.every((t) => built(t, 'fortification'));
}

/** T-835: the gallery's hatch, built, or 0 (T-1537: from the stair's top being dug, phase `stair`). */
export function galleryHatch(w: TestWorld, host: GalleryHost): number {
  const g = host.gallery;
  if (g === undefined || g === null || g.phase === 'build') return 0;
  const buildings = w.readers.of<BuildingsReader>('14');
  const id = buildings.at(g.stair);
  const b = buildings.get(id);
  return b?.typeId === 'hatch' && b.state === 'built' ? id : 0;
}

/** T-898: where the gallery's hatch is asked for: the forge (of iron), the mason (of stone), the carpenter (of wood). */
export interface HatchShops { forge: number; mason: number; carpenter: number }
const HATCH_RECIPES: readonly (readonly [keyof HatchShops, string, string | null])[] = [
  ['forge', 'forge_hatch', 'iron'], ['mason', 'make_hatch_stone', null], ['carpenter', 'make_hatch_wood', null],
];

/** T-1468: a hatch in the fortress's hands that is not built in somewhere (nor a merchant's or a foreigner's). */
export function hatchInHand(w: TestWorld): boolean {
  const ent = w.game.world.entities;
  const hatch = w.game.registry.table('items').index('hatch');
  return ent.with(C.Item).some((id) => {
    const it = ent.get(id, C.Item)!;
    return it.type === hatch && (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed)) === 0;
  });
}

/**
 * T-898: the gallery's hatch is asked for while it is owed: the gallery closed, no hatch built over
 * its stair, no hatch in the fortress's hands that is not built in somewhere. It is asked of the first
 * workshop that could make one now (12 § Operation: an order whose inputs are in stock): the forge's
 * of iron (a metal lock is barred against the picklock, and it does not burn), else the mason's of
 * stone, else the carpenter's of wood; with none, of the mason's, to be made when stone comes. An order
 * already standing is waited for while it could run; one that could not, while another workshop
 * could, is taken off and asked there, first in its list (orders run in list order). On
 * `three-years-p4-2` the script asked the mason once, on the gallery's closing (day 323); the mason had
 * no raw stone, and the order stood unmade, sixth in its list, until a siege came down the stair
 * on day 373. True when an order was added.
 * T-1468: owed from the gallery's planning (phase `build`), not its closing, so that one is in hand when
 * the stair is dug (`keepGallery`).
 * T-1514: and kept first in its list until it is made, as the feller's axe is
 * (T-1363). Put first once, it was pushed back by the orders put first after it: on `three-years-p4-4` at
 * shifts 150 (day 158) and 250 (day 172) the forge's order for it stood fourth, behind a pick and two studies
 * at ROUTINE that the one smith did not come to for weeks, while the eight days the stair then waited ran out and it
 * was dug; the siege of day 184 came over the gallery's wall by its ladders and down the open stair.
 */
export function askGalleryHatch(w: TestWorld, host: GalleryHost, shops: HatchShops): boolean {
  const g = host.gallery;
  if (g === undefined || g === null || galleryHatch(w, host) !== 0 || hatchInHand(w)) return false;
  const itemTypes = w.game.registry.table('items');
  const buildings = w.readers.of<BuildingsReader>('14');
  const workshops = w.readers.of<WorkshopsReader>('12');
  const items = w.readers.of<ItemsReader>('13');
  const recipes = w.game.registry.table('recipes');
  const materials = w.game.registry.table('materials');
  const ready = (shop: number): boolean => shop !== 0 && buildings.get(shop)?.state === 'built';
  const canNow = (key: keyof HatchShops, recipe: string, metal: string | null): boolean => {
    const shop = shops[key];
    if (!ready(shop) || !workshops.isRunnable(recipe, shop).runnable) return false;
    return metal === null || items.countAvailable({ type: itemTypes.index('bar'), materialId: materials.index(metal) }) > 0;
  };
  const standing = HATCH_RECIPES.flatMap(([key, recipe, metal]) => {
    const index = ready(shops[key]) ? workshops.ordersOf(shops[key]).findIndex((o) => o.recipe === recipes.index(recipe)) : -1;
    return index < 0 ? [] : [{ key, recipe, metal, index }];
  });
  const making = standing.find((o) => canNow(o.key, o.recipe, o.metal));
  if (making !== undefined) {
    if (making.index > 0) command(w, { type: 'ReorderWorkOrder', workshopId: shops[making.key], from: making.index, to: 0 });
    return false;
  }
  const now = HATCH_RECIPES.find(([key, recipe, metal]) => canNow(key, recipe, metal));
  if (now === undefined && standing.length > 0) return false;
  const [key, recipe, metal] = now ?? HATCH_RECIPES[1]!;
  const shop = shops[key];
  if (!ready(shop)) return false;
  for (const o of standing) command(w, { type: 'RemoveWorkOrder', workshopId: shops[o.key], index: o.index });
  const order = { recipeId: recipe, mode: 'once', remaining: 1, priority: KIT_FIRST, ...(metal === null ? {} : { materialFilter: metal }) };
  if (!command(w, { type: 'AddWorkOrder', workshopId: shop, order }).ok) return false;
  const last = workshops.ordersOf(shop).length - 1;
  if (last > 0) command(w, { type: 'ReorderWorkOrder', workshopId: shop, from: last, to: 0 });
  return true;
}

/**
 * T-835: the gallery's hatch is locked under a raid's, a siege's or a warning's alert
 * once the marksdwarves stand in the room (or `GALLERY_HATCH_TICKS` after the alert rose), and open
 * otherwise: the marksdwarves hold the gallery shut in, as the fortress holds its halls.
 * T-898: under any alert with the gallery not manned, the hatch is locked once no dwarf is in the
 * room, so the room is shut off from the halls for the alert whoever holds it: on
 * `three-years-p4-2` (peril 4, day 372) a siege walked into the room through two of its walls and
 * down the stair, and 52 died behind the locked second line.
 * T-1224: the room holds no drink or food, and a hatch locked under a marksdwarf shuts him in with
 * nothing (10 § Eating and drinking). While one in the room has a hunger or a thirst past its hold
 * mark (10 § Behavior selection step 5: past it a soldier at its post goes to serve it), the hatch
 * stands open, and it stays open `GALLERY_HATCH_TICKS` after, for his way down to the halls and
 * back. On `three-years-p2-4` a marksdwarf stood two days in the locked gallery of a four-day raid
 * alert, thirst 100 from tick 278100, with 700 drinks in the halls below.
 */
export const GALLERY_HATCH_TICKS = 600;
/**
 * T-1466: the hatch stays locked while a hostile the fortress can see stands
 * within this many tiles (horizontally, a level up or down) of the gallery's room: a siege's ladder
 * (18 § Siege breakers, ladders) lands in the room over its one-course walls. On `three-years-p4-4` at
 * shift 100 (master `f5ecd92b`, run 51244392392) the hatch, locked under the alert, was opened for a
 * thirsty marksdwarf (T-1224) as a siege of 33 came (day 184); its ladder crews came over the
 * gallery's wall and down the open stair (31, 16) into the halls behind the locked second line, and
 * 43 died in two days (*unmeasured*: a ladder's foot is two tiles from the room, and its raising
 * takes an hour).
 * T-1541: a marksdwarf past his hold mark is let down all the same while the room is shut, no ladder
 * stands or is raised at it and no hostile is in it, and the hatch is locked behind him. On
 * `three-years-p2-3` at shift 0 (run 51543886056) a siege stood by the gate from day 249 to 254, and
 * the last marksdwarf in the room stood there at thirst 100 for two days.
 */
export const GALLERY_HATCH_REACH = 6;

/** T-1466: a living hostile, not stealthed, within `GALLERY_HATCH_REACH` of the gallery's room. */
export function hostileNearGallery(w: TestWorld, host: GalleryHost): boolean {
  const g = host.gallery;
  if (g === undefined || g === null || g.room.length === 0) return false;
  const xs = g.room.map((t) => w.map.xOf(t)), ys = g.room.map((t) => w.map.yOf(t));
  const x0 = Math.min(...xs) - GALLERY_HATCH_REACH, x1 = Math.max(...xs) + GALLERY_HATCH_REACH;
  const y0 = Math.min(...ys) - GALLERY_HATCH_REACH, y1 = Math.max(...ys) + GALLERY_HATCH_REACH;
  const ent = w.game.world.entities;
  return ent.with(C.Hostile).some((id) => {
    const h = ent.get(id, C.Hostile);
    const p = ent.get(id, C.Position);
    return ent.alive(id) && h !== undefined && !h.stealthed && p !== undefined && Math.abs(p.z - host.z) <= 1 &&
      p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  });
}

/**
 * T-1541: a ladder stands, lies or is being raised at the gallery (18 § Siege breakers, ladders): its wall or its
 * landing is a tile of the room or beside one.
 */
function ladderAtGallery(w: TestWorld, g: Gallery): boolean {
  const ent = w.game.world.entities;
  const beside = (t: number): boolean => t >= 0 && g.room.some((r) => Math.abs(w.map.zOf(t) - w.map.zOf(r)) <= 1 &&
    Math.max(Math.abs(w.map.xOf(t) - w.map.xOf(r)), Math.abs(w.map.yOf(t) - w.map.yOf(r))) <= 1);
  return ent.with(C.Party).some((id) => Object.values(ent.get(id, C.Party)?.breach ?? {}).some((plan) =>
    (plan.ladder === 'up' || plan.ladder === 'down' || (plan.ladder === 'carried' && plan.working)) && (beside(plan.tile) || beside(plan.landing ?? -1))));
}

/** T-1541: a hostile, seen or not, stands in the gallery's room. */
function hostileInGallery(w: TestWorld, g: Gallery): boolean {
  const ent = w.game.world.entities;
  return ent.with(C.Hostile).some((id) => { const p = ent.get(id, C.Position); return p !== undefined && g.room.includes(w.index(p.x, p.y, p.z)); });
}

export function keepGalleryHatch(w: TestWorld, host: GalleryHost, alert: boolean, manned: boolean, marks: readonly number[], since: number): void {
  const id = galleryHatch(w, host);
  // T-1537: until the stair is through there is nothing to shut, and a digger below may want out.
  if (id === 0 || host.gallery!.phase === 'stair') return;
  const g = host.gallery!;
  const room = new Set(g.room);
  const ent = w.game.world.entities;
  const at = (m: number): boolean => { const q = ent.get(m, C.Position); return q !== undefined && room.has(w.index(q.x, q.y, q.z)); };
  const inRoom = marks.every(at);
  // Not manned, it waits for everybody of the fortress in the room to go down (the marksdwarves
  // leaving it for a lit fuse, a builder at its walls).
  const nobodyIn = (): boolean => !ent.with(C.Labors).some((d) => ent.alive(d) && ent.get(d, C.Creature)?.faction === 'fortress' && at(d));
  const wanting = (m: number): boolean => {
    const n = ent.get(m, C.Needs);
    return n !== undefined && (pastHoldMark(n, 'thirst') || pastHoldMark(n, 'hunger'));
  };
  // T-1466: a hatch open with a hostile near the room is locked again at once. T-1541: but for the relief itself, while
  // the room is shut, no ladder is at it and nobody has come in: he is let down, and it is locked behind him.
  const near = hostileNearGallery(w, host);
  const safe = !near || (galleryShut(w, host) && !ladderAtGallery(w, g) && !hostileInGallery(w, g));
  const relief = alert && manned && safe && marks.some((m) => ent.alive(m) && at(m) && wanting(m));
  if (relief) host.galleryRelief = w.tick;
  const opened = Math.max(since, host.galleryRelief ?? since);
  const lock = (near && !relief) || (alert && !relief && (manned ? inRoom || w.tick - opened >= GALLERY_HATCH_TICKS : nobodyIn()));
  const buildings = w.readers.of<BuildingsReader>('14');
  const mode = lock ? 'locked' : 'open';
  if (buildings.get(id)?.mode !== mode) command(w, { type: 'SetHatchMode', buildingId: id, mode }, ['occupied']);
}
