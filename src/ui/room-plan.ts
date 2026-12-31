/**
 * The sketch of a room ordered in one box (`24` § Input model, A room in one box): which tiles are
 * dug, where the wall stays, where the door and the beds go, and where another room like it would
 * stand. Pure: it reads the ground through {@link RoomSite}, which tells only what the player knows.
 */
import type { MapReader } from '@core/readers';
import type { TileIndex } from '@core/types';
import { ROOM_REPEAT_MISSES, ROOM_REPEAT_STEPS, ROOM_WAY_LOOK, ROOM_WAY_MAX } from './constants';
import type { TilePoint } from './panels/designate';

export type RoomSide = 'n' | 'e' | 's' | 'w';
export const ROOM_SIDES: readonly RoomSide[] = ['s', 'n', 'e', 'w'];
const STEP: Readonly<Record<RoomSide, readonly [number, number]>> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const ACROSS: Readonly<Record<RoomSide, RoomSide>> = { n: 's', s: 'n', e: 'w', w: 'e' };

/** The ground as the player knows it. */
export interface RoomSite {
  readonly map: MapReader;
  /** A tile that a dig opens: rock, or a tile not seen yet. */
  diggable(i: TileIndex): boolean;
  /** Ground to walk on, or a tile already marked to become it. */
  open(i: TileIndex): boolean;
  /** Part of another room: planned, or a zone's; no part of this one, and no way to it. */
  taken(i: TileIndex): boolean;
  /** Open ground that the dwarves can come to, or that is still to be opened. */
  reached(i: TileIndex): boolean;
  /** Ground under the open sky. */
  sky?(i: TileIndex): boolean;
  /** Digging it lets deep water or magma in. */
  wet(i: TileIndex): boolean;
  /** Floor that may bear the zone and has no zone yet. */
  floor(i: TileIndex): boolean;
  /** What stands or is planned on the tile: a bed, a door, or some other building. */
  holds(i: TileIndex): 'bed' | 'door' | 'other' | null;
}

export interface RoomRect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly z: number }

export interface RoomChoice {
  /** Beds to stand in it, 0 to 2. */
  readonly beds: number;
  /** The side of the door: the nearest way, one side, or no door at all. */
  readonly side: 'near' | RoomSide | 'none';
}

export interface RoomDoor {
  readonly tile: TileIndex;
  readonly side: RoomSide;
  /** Tiles from the room's first corner along the side, so another room can have it at the same place. */
  readonly offset: number;
  /** The rock between the door and the way, dug too. */
  readonly passage: readonly TileIndex[];
  /** It opens on ground the dwarves come to; false for a door on uncut rock. */
  readonly way: boolean;
  /** A door stands there already. */
  readonly hung: boolean;
}

export interface RoomSketch {
  readonly rect: RoomRect;
  /** The room's tiles, ascending. */
  readonly tiles: TileIndex[];
  /** Tiles of the box that cannot be of the room. */
  readonly left: TileIndex[];
  /** Everything to dig: the room's rock, the door's place and its passage, ascending. */
  readonly digs: TileIndex[];
  readonly door: RoomDoor | null;
  /** Where the new beds go. */
  readonly beds: TileIndex[];
  /** Open tiles beside the room other than its door: it is not enclosed. */
  readonly gaps: TileIndex[];
}

const at = (map: MapReader, x: number, y: number, z: number): TileIndex => (map.inBounds(x, y, z) ? map.index(x, y, z) : -1);

export function rectOf(a: TilePoint, b: TilePoint): RoomRect {
  return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y), z: a.z };
}

function tilesIn(map: MapReader, r: RoomRect): TileIndex[] {
  const out: TileIndex[] = [];
  for (let y = r.y0; y <= r.y1; y += 1) for (let x = r.x0; x <= r.x1; x += 1) {
    const i = at(map, x, y, r.z);
    if (i >= 0) out.push(i);
  }
  return out;
}

/** The tiles round a rectangle, its corners too. */
function ringOf(map: MapReader, r: RoomRect): TileIndex[] {
  const out: TileIndex[] = [];
  for (let y = r.y0 - 1; y <= r.y1 + 1; y += 1) for (let x = r.x0 - 1; x <= r.x1 + 1; x += 1) {
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) continue;
    const i = at(map, x, y, r.z);
    if (i >= 0) out.push(i);
  }
  return out;
}

/**
 * The box less a row on each side that lies against open ground: that row stays a wall. A side is
 * kept as it is when the room would have nothing left.
 */
export function walled(site: RoomSite, box: RoomRect): RoomRect {
  let r = box;
  const openAt = (x: number, y: number): boolean => {
    const i = at(site.map, x, y, box.z);
    return i >= 0 && site.open(i);
  };
  const across = (y: number): boolean => { for (let x = r.x0; x <= r.x1; x += 1) if (openAt(x, y)) return true; return false; };
  const down = (x: number): boolean => { for (let y = r.y0; y <= r.y1; y += 1) if (openAt(x, y)) return true; return false; };
  if (r.y1 > r.y0 && across(r.y1 + 1)) r = { ...r, y1: r.y1 - 1 };
  if (r.y1 > r.y0 && across(r.y0 - 1)) r = { ...r, y0: r.y0 + 1 };
  if (r.x1 > r.x0 && down(r.x1 + 1)) r = { ...r, x1: r.x1 - 1 };
  if (r.x1 > r.x0 && down(r.x0 - 1)) r = { ...r, x0: r.x0 + 1 };
  // A corner that meets open ground takes the row of the longer way.
  for (const [cx, cy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    if (!openAt(cx > 0 ? r.x1 + 1 : r.x0 - 1, cy > 0 ? r.y1 + 1 : r.y0 - 1)) continue;
    const wide = r.x1 - r.x0 >= r.y1 - r.y0;
    if (wide && r.x1 > r.x0) r = cx > 0 ? { ...r, x1: r.x1 - 1 } : { ...r, x0: r.x0 + 1 };
    else if (r.y1 > r.y0) r = cy > 0 ? { ...r, y1: r.y1 - 1 } : { ...r, y0: r.y0 + 1 };
  }
  return r;
}

/** The door on a side of the room: the place nearest `want` along it whose way out is shortest, or null. */
function doorOn(site: RoomSite, r: RoomRect, side: RoomSide, want: number, blind: boolean): RoomDoor | null {
  const { map } = site;
  const [dx, dy] = STEP[side];
  const along = dx === 0;
  const length = along ? r.x1 - r.x0 + 1 : r.y1 - r.y0 + 1;
  let best: { door: RoomDoor; cost: number } | null = null;
  for (let offset = 0; offset < length; offset += 1) {
    const x = along ? r.x0 + offset : dx > 0 ? r.x1 + 1 : r.x0 - 1;
    const y = along ? (dy > 0 ? r.y1 + 1 : r.y0 - 1) : r.y0 + offset;
    const tile = at(map, x, y, r.z);
    if (tile < 0 || site.taken(tile)) continue;
    const held = site.holds(tile);
    if (held === 'other' || held === 'bed') continue;
    // The door hangs between two walls: rock that stays, or a wall that stands.
    const beside = [at(map, x + dy, y + dx, r.z), at(map, x - dy, y - dx, r.z)];
    if (beside.some((i) => i < 0 || site.open(i))) continue;
    if (!site.open(tile) && !site.diggable(tile)) continue;
    const passage: TileIndex[] = [];
    let way = false;
    let far = site.open(tile);
    for (let k = 0; k <= ROOM_WAY_MAX; k += 1) {
      const next = at(map, x + dx * (k + 1), y + dy * (k + 1), r.z);
      if (next < 0 || site.taken(next)) break;
      if (site.open(next)) { way = true; far = site.reached(next); break; }
      if (!site.diggable(next) || k === ROOM_WAY_MAX) break;
      passage.push(next);
    }
    if (!way && !blind) continue;
    const door: RoomDoor = { tile, side, offset, passage: way ? passage : [], way: way && far, hung: held === 'door' };
    // The shortest way first, one the dwarves come to before one they do not, then the place wanted.
    const cost = (door.hung ? 0 : 100_000) + (far ? 0 : 10_000) + (way ? passage.length : ROOM_WAY_LOOK) * 100 + Math.abs(offset - want);
    if (best === null || cost < best.cost) best = { door, cost };
  }
  return best === null ? null : best.door;
}

const middleOf = (r: RoomRect, side: RoomSide): number => (STEP[side][0] === 0 ? r.x1 - r.x0 : r.y1 - r.y0) >> 1;

/** The side nearest to open ground straight out from the middle, for a room with no way beside it. */
function sideToward(site: RoomSite, r: RoomRect): RoomSide {
  let best: RoomSide = 's';
  let steps = Infinity;
  for (const side of ROOM_SIDES) {
    const [dx, dy] = STEP[side];
    const x = dx === 0 ? r.x0 + middleOf(r, side) : dx > 0 ? r.x1 : r.x0;
    const y = dx === 0 ? (dy > 0 ? r.y1 : r.y0) : r.y0 + middleOf(r, side);
    for (let k = 1; k <= ROOM_WAY_LOOK && k < steps; k += 1) {
      const i = at(site.map, x + dx * k, y + dy * k, r.z);
      if (i < 0) break;
      if (site.open(i) && !site.taken(i)) { steps = k; best = side; }
    }
  }
  return best;
}

function chooseDoor(site: RoomSite, r: RoomRect, choice: RoomChoice): RoomDoor | null {
  if (choice.side === 'none') return null;
  if (choice.side !== 'near') return doorOn(site, r, choice.side, middleOf(r, choice.side), true);
  let best: { door: RoomDoor; cost: number } | null = null;
  for (const side of ROOM_SIDES) {
    const door = doorOn(site, r, side, middleOf(r, side), false);
    if (door === null) continue;
    // Of two ways as short, the one into the hall before the one out of doors.
    const [dx, dy] = STEP[side];
    const from = site.map.unpack(door.tile);
    const way = at(site.map, from.x + dx * (door.passage.length + 1), from.y + dy * (door.passage.length + 1), r.z);
    const cost = (door.hung ? 0 : 1000) + (door.way ? 0 : 100) + door.passage.length * 10 + (way >= 0 && site.sky?.(way) === true ? 5 : 0) + Math.abs(door.offset - middleOf(r, side));
    if (best === null || cost < best.cost) best = { door, cost };
  }
  if (best !== null) return best.door;
  const toward = sideToward(site, r);
  for (const side of [toward, ...ROOM_SIDES.filter((s) => s !== toward)]) {
    const door = doorOn(site, r, side, middleOf(r, side), true);
    if (door !== null) return door;
  }
  return null;
}

/** The sketch of a room whose tiles are `r`, with its door already chosen. */
function furnish(site: RoomSite, r: RoomRect, door: RoomDoor | null, choice: RoomChoice): RoomSketch {
  const { map } = site;
  const box = tilesIn(map, r);
  const tiles = box.filter((i) => !site.taken(i) && (site.floor(i) || site.diggable(i)));
  const rock = [...tiles.filter((i) => !site.floor(i)), ...(door === null ? [] : [...(site.diggable(door.tile) ? [door.tile] : []), ...door.passage])];
  const from = door === null ? { x: r.x0, y: r.y0 } : map.unpack(door.tile);
  const steps = (i: TileIndex): number => { const p = map.unpack(i); return Math.abs(p.x - from.x) + Math.abs(p.y - from.y); };
  const standing = tiles.filter((i) => site.holds(i) === 'bed').length;
  const beds = tiles.filter((i) => site.holds(i) === null).sort((a, b) => steps(b) - steps(a) || a - b).slice(0, Math.max(0, choice.beds - standing));
  return {
    rect: r, tiles, left: box.filter((i) => !tiles.includes(i)), digs: rock.sort((a, b) => a - b), door, beds,
    gaps: ringOf(map, r).filter((i) => i !== door?.tile && site.open(i) && site.holds(i) !== 'door'),
  };
}

/**
 * The room a box gives, or null when no tile of it can be one. Over rock alone a row is left for the
 * wall wherever the box lies against open ground; a box with floor in it is taken as it is drawn.
 */
export function sketchRoom(site: RoomSite, a: TilePoint, b: TilePoint, choice: RoomChoice): RoomSketch | null {
  const box = rectOf(a, b);
  const r = tilesIn(site.map, box).some((i) => site.floor(i)) ? box : walled(site, box);
  const sketch = furnish(site, r, chooseDoor(site, r, choice), choice);
  return sketch.tiles.length === 0 ? null : sketch;
}

/** What another room copies: the size and the door of one that is there. */
export interface RoomPattern {
  readonly rect: RoomRect;
  readonly door: Pick<RoomDoor, 'side' | 'offset' | 'passage'> | null;
}

/** A room of the pattern's size at `r`: null when it would meet another room, a cave, water, or no way. `used`: the place is another room's. */
function fits(site: RoomSite, r: RoomRect, side: RoomSide | null, offset: number, choice: RoomChoice): { sketch: RoomSketch | null; used: boolean } {
  const { map } = site;
  const no = (used: boolean): { sketch: null; used: boolean } => ({ sketch: null, used });
  if (at(map, r.x0 - 1, r.y0 - 1, r.z) < 0 || at(map, r.x1 + 1, r.y1 + 1, r.z) < 0) return no(false);
  const box = tilesIn(map, r);
  if (box.some((i) => site.taken(i))) return no(true);
  if (box.some((i) => site.open(i) || !site.diggable(i)) || ringOf(map, r).some((i) => site.open(i))) return no(false);
  const door = side === null ? null : doorOn(site, r, side, offset, false);
  if (side !== null && (door === null || !door.way)) return no(false);
  const sketch = furnish(site, r, door, choice);
  return sketch.digs.some((i) => site.wet(i)) ? no(false) : { sketch, used: false };
}

/**
 * Another room like the last one: along the same wall with one wall between, first onward and then
 * back, stepping over the rooms that stand there; then the same on the other side of the way.
 */
export function nextRoom(site: RoomSite, last: RoomPattern, choice: RoomChoice): RoomSketch | null {
  const { rect } = last;
  const side = last.door?.side ?? null;
  const along = side === null || STEP[side][0] === 0;
  const pitch = (along ? rect.x1 - rect.x0 : rect.y1 - rect.y0) + 2;
  const shift = (r: RoomRect, n: number): RoomRect => (along ? { ...r, x0: r.x0 + n * pitch, x1: r.x1 + n * pitch } : { ...r, y0: r.y0 + n * pitch, y1: r.y1 + n * pitch });
  const row = (from: RoomRect, doors: RoomSide | null, zero: boolean): RoomSketch | null => {
    for (const step of [1, -1]) {
      const start = step > 0 && zero ? 0 : step;
      let missed = 0;
      for (let n = start; Math.abs(n) <= ROOM_REPEAT_STEPS && missed <= ROOM_REPEAT_MISSES; n += step) {
        const found = fits(site, shift(from, n), doors, last.door?.offset ?? 0, choice);
        if (found.sketch !== null) return found.sketch;
        if (!found.used) missed += 1;
      }
    }
    return null;
  };
  const beside = row(rect, side, false);
  if (beside !== null || side === null || last.door === null) return beside;
  // Across the way: the room turned over, its door in the wall opposite.
  const [dx, dy] = STEP[side];
  const from = dx === 0 ? { x: rect.x0 + last.door.offset, y: dy > 0 ? rect.y1 : rect.y0 } : { x: dx > 0 ? rect.x1 : rect.x0, y: rect.y0 + last.door.offset };
  let gone = 2 + last.door.passage.length;
  let wide = 0;
  for (; wide < ROOM_WAY_LOOK; wide += 1) {
    const i = at(site.map, from.x + dx * (gone + wide), from.y + dy * (gone + wide), rect.z);
    if (i < 0 || !site.open(i)) break;
  }
  if (wide === 0) return null;
  gone += wide + 1;
  const deep = dx === 0 ? rect.y1 - rect.y0 : rect.x1 - rect.x0;
  const near = dx === 0 ? from.y + dy * gone : from.x + dx * gone;
  const farther = near + (dx + dy) * deep;
  const lo = Math.min(near, farther);
  const hi = Math.max(near, farther);
  return row(dx === 0 ? { ...rect, y0: lo, y1: hi } : { ...rect, x0: lo, x1: hi }, ACROSS[side], true);
}
