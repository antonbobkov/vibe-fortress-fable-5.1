/**
 * The designate tool and panel: `ui-screens/fortress-screen.md` § Designate tool, 24 § Input model
 * ("Within a designation or zone tool: `Enter` or a click starts and ends a rectangle; `1`–`9` set
 * the priority"), `ui-keymap-and-screens.md` § Mouse ("Left drag
 * … designate", "Right click … cancel the tool") and `command-catalog.md` rows `Designate`,
 * `UndoDesignation`, `SetTraffic`.
 *
 * `Designate` refuses the whole command when any discovered tile fails its precondition (D-052),
 * so the tool submits only the box's tiles that pass or are undiscovered ("undiscovered tiles
 * accepted blind", but for a tree or a plant), and counts the rest as skipped (24 § Input model: every tool is best effort).
 * The stairs tool chooses each tile's stairs itself and sends one `Designate` per stair kind.
 */

import { FLUID_DEEP_LEVEL, PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN } from '@core/constants';
import type { Command } from '@core/commands';
import { Designation, FLUID_FROZEN_BIT, FLUID_TYPE_BIT, isSolidBottomed, TileFlag, TileKind } from '@core/map3d';
import { C } from '@core/components';
import type { MapReader, ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import { SEEN_DESIGNATIONS, type TerrainReader } from '@systems/terrain';
import type { CombatReader } from '@systems/combat';
import type { Rect } from '@render/cellbuffer';
import type { TilePoint } from '@render/map-view';
import { acceleratorLabel } from '../keymap';
import { BLAST_CAP_KEGS } from '@systems/terrain/constants';
import { BLAST_DIRECTIONS, cubeSize } from '@systems/terrain/blast';
import { BURST_RUNE_LENGTH, OIL_KEGS } from '@systems/terrain/constants';
import type { BlastDirection } from '@core/system';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { captionButtons, keyCells, label } from '../widgets';
import { cellIcon, graphics } from './gfx';

export type TrafficMode = 'normal' | 'restricted' | 'forbidden';

export interface DesignateKind {
  /** The accelerator in the panel. */
  readonly key: string;
  /** The `ui.tool.designate.*` string and the tool's name. */
  readonly id: string;
  readonly designation?: Designation;
  readonly special?: 'stairs' | 'traffic' | 'items';
}

/** The panel's rows, in the wireframe's order. */
export const DESIGNATE_KINDS: readonly DesignateKind[] = [
  { key: 'd', id: 'dig', designation: Designation.Dig },
  { key: 'c', id: 'channel', designation: Designation.Channel },
  // One stair tool: it chooses up, down or up/down stairs for each tile (24 § Input model).
  { key: 'w', id: 'stairs', special: 'stairs' },
  { key: 'r', id: 'ramp', designation: Designation.Ramp },
  { key: 's', id: 'smooth', designation: Designation.Smooth },
  { key: 'e', id: 'engrave', designation: Designation.Engrave },
  { key: 'x', id: 'remove', designation: Designation.Remove },
  { key: 't', id: 'chop', designation: Designation.Chop },
  { key: 'g', id: 'gather', designation: Designation.Gather },
  { key: 'h', id: 'harvest', designation: Designation.Harvest },
  { key: 'f', id: 'traffic', special: 'traffic' },
  // 24 § Designations: cut ice from frozen water, and set a fire on purpose (`ui-keymap-and-screens.md` § Designate panel).
  { key: 'q', id: 'harvest_ice', designation: Designation.HarvestIce },
  { key: 'b', id: 'ignite', designation: Designation.Ignite },
  // 03 § Blasting: a charge of powder kegs on one tile; chosen again, one more keg (up to the cap).
  { key: 'k', id: 'blast', designation: Designation.Blast },
  // Mock-up of T-1962: a box over things on the floor.
  { key: 'i', id: 'items', special: 'items' },
];

/**
 * Every row can be chosen. `harvest` was dim until 07 existed (docs/archive/decisions-archive.md D-066); 07 owns
 * `DesignateHarvest` now (audit Q9).
 */
export function kindAvailable(_kind: DesignateKind): boolean {
  return true;
}

/** A tile by its coordinates: the map seams' `TilePoint` (`render/map-view.ts`). */
export type { TilePoint };

/** The tiles of the rectangle spanned by two corners on the first corner's level, in index order. */
export function rectTiles(map: MapReader, a: TilePoint, b: TilePoint): TileIndex[] {
  const x0 = Math.max(0, Math.min(a.x, b.x));
  const x1 = Math.min(map.w - 1, Math.max(a.x, b.x));
  const y0 = Math.max(0, Math.min(a.y, b.y));
  const y1 = Math.min(map.h - 1, Math.max(a.y, b.y));
  const out: TileIndex[] = [];
  if (!map.inBounds(0, 0, a.z)) return out;
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) out.push(map.index(x, y, a.z));
  return out;
}

/**
 * The tiles of the box spanned by two corners: the rectangle on every level from the first
 * corner's to the second's, level by level from the top, each level in index order (24 § Input
 * model).
 */
export function boxTiles(map: MapReader, a: TilePoint, b: TilePoint): TileIndex[] {
  const out: TileIndex[] = [];
  for (let z = Math.max(a.z, b.z); z >= Math.min(a.z, b.z); z -= 1) out.push(...rectTiles(map, { x: a.x, y: a.y, z }, { x: b.x, y: b.y, z }));
  return out;
}

/** The levels a box spans. */
export function boxLevels(a: TilePoint, b: TilePoint): number {
  return Math.abs(a.z - b.z) + 1;
}

/** The designations that open rock, so that water beside it can run in. */
const OPENING: ReadonlySet<string> = new Set(['dig', 'channel', 'ramp', 'stairs_up', 'stairs_down', 'stairs_updown']);

/**
 * 24 § Input model, Beside deep water: whether deep water the hall has seen lies at one of the four sides of
 * the tile or over it with no floor under it (a ramp opens that floor), or, for a channel, at a side of the tile below, which a channel opens too. Ice holds; with `ice` it is such ice, water when it thaws, that is asked for.
 */
export function besideDeepWater(map: MapReader, i: TileIndex, channel: boolean, ramp = false, ice = false): boolean {
  const { x, y, z } = map.unpack(i);
  const deep = (dx: number, dy: number, dz: number): boolean => {
    if (!map.inBounds(x + dx, y + dy, z + dz)) return false;
    const t = map.index(x + dx, y + dy, z + dz);
    return map.fluidLevelAt(t) >= FLUID_DEEP_LEVEL && (map.fluidAt(t) & (FLUID_TYPE_BIT | FLUID_FROZEN_BIT)) === (ice ? FLUID_FROZEN_BIT : 0) && (map.flagsAt(t) & TileFlag.Discovered) !== 0;
  };
  const sides = (dz: number): boolean => deep(1, 0, dz) || deep(-1, 0, dz) || deep(0, 1, dz) || deep(0, -1, dz);
  const over = deep(0, 0, 1) && (ramp || !isSolidBottomed(map.kindAt(map.index(x, y, z + 1))));
  return over || sides(0) || (channel && sides(-1));
}

/** How many of a batch's tiles let deep water in when they are dug. */
export function letsWaterIn(map: MapReader, commands: readonly Command[]): number {
  return openedTiles(map, commands, (t, channel, ramp) => besideDeepWater(map, t, channel, ramp));
}

/** How many of a batch's tiles lie beside deep ice, and beside no deep water: dry until it thaws. */
export function letsIceIn(map: MapReader, commands: readonly Command[]): number {
  return openedTiles(map, commands, (t, channel, ramp) => besideDeepWater(map, t, channel, ramp, true) && !besideDeepWater(map, t, channel, ramp));
}

/** How many of the tiles a batch opens `test` is true of. */
function openedTiles(map: MapReader, commands: readonly Command[], test: (tile: TileIndex, channel: boolean, ramp: boolean) => boolean): number {
  // A ramp levelled opens nothing that is not open.
  const opens = (t: TileIndex, kind: unknown): boolean => kind !== 'dig' || map.kindAt(t) !== TileKind.Ramp || (map.flagsAt(t) & TileFlag.Discovered) === 0;
  return commands.reduce((n, c) => (c.type !== 'Designate' || !OPENING.has(String(c['kind'])) ? n
    : n + (c['tiles'] as readonly TileIndex[]).filter((t) => opens(t, c['kind']) && test(t, c['kind'] === 'channel', c['kind'] === 'ramp')).length), 0);
}

/** The designations that take away what held magma back: rock opened, and a tree felled. */
const LOOSING: ReadonlySet<string> = new Set([...OPENING, 'chop']);

/**
 * 24 § Input model, Beside magma: whether magma the hall has seen, deep enough to flow, lies at one of the four
 * sides of the tile, or for a dig over it or for a channel at a side of the tile below too.
 */
export function besideMagma(map: MapReader, i: TileIndex, kind: string | null): boolean {
  if (kind === null || !LOOSING.has(kind)) return false;
  // A ramp levelled opens nothing that is not open.
  if (kind === 'dig' && map.kindAt(i) === TileKind.Ramp && (map.flagsAt(i) & TileFlag.Discovered) !== 0) return false;
  const { x, y, z } = map.unpack(i);
  const magma = (dx: number, dy: number, dz: number): boolean => {
    if (!map.inBounds(x + dx, y + dy, z + dz)) return false;
    const t = map.index(x + dx, y + dy, z + dz);
    return map.fluidLevelAt(t) > 1 && (map.fluidAt(t) & FLUID_TYPE_BIT) !== 0 && (map.flagsAt(t) & TileFlag.Discovered) !== 0;
  };
  const sides = (dz: number): boolean => magma(1, 0, dz) || magma(-1, 0, dz) || magma(0, 1, dz) || magma(0, -1, dz);
  return sides(0) || (kind !== 'chop' && magma(0, 0, 1)) || (kind === 'channel' && sides(-1));
}

/** How many of a batch's tiles let magma out when they are dug or felled. */
export function letsMagmaOut(map: MapReader, commands: readonly Command[]): number {
  return commands.reduce((n, c) => (c.type !== 'Designate' ? n
    : n + (c['tiles'] as readonly TileIndex[]).filter((t) => besideMagma(map, t, String(c['kind']))).length), 0);
}

const UP = 1;
const DOWN = 2;

/** The ways a tile already leads: up, down or both for a stair, none otherwise. */
function stairWays(kind: TileKind): number {
  if (kind === TileKind.StairsUp) return UP;
  if (kind === TileKind.StairsDown) return DOWN;
  if (kind === TileKind.StairsUpDown) return UP | DOWN;
  return 0;
}

/** The ways a stair planned on a tile is to lead, none where none is planned. */
function plannedWays(map: MapReader, i: TileIndex): number {
  const d = map.designationAt(i);
  if (d === Designation.StairsUp) return UP;
  if (d === Designation.StairsDown) return DOWN;
  return d === Designation.StairsUpDown ? UP | DOWN : 0;
}

/**
 * The stairs that give a tile the ways it needs (24 § Input model), or null when it has them
 * already. An undiscovered tile (`null`) is taken as rock. A floor that must lead only down takes
 * down stairs; a wall or floor that must lead only up takes up stairs; any other wall or floor
 * takes up/down stairs, and so does a stair that lacks a way (03 re-carves it). Any other tile
 * gets up/down stairs here, which 03's precondition refuses, so the tile is skipped.
 */
function stairFor(kind: TileKind | null, need: number): Designation | null {
  if (need === 0) return null;
  if (kind === TileKind.Floor && need === DOWN) return Designation.StairsDown;
  if ((kind === null || kind === TileKind.Wall || kind === TileKind.Floor) && need === UP) return Designation.StairsUp;
  const has = kind === null ? 0 : stairWays(kind);
  if (has !== 0 && (has & need) === need) return null;
  return Designation.StairsUpDown;
}

/** One reason a box left tiles out: a strings key (`ui.kind.*` or `ui.status.skip.*`) and how many. */
export interface SkipCount {
  readonly reason: string;
  readonly n: number;
}

/** What a finished box sends, and what it left out. */
export interface DesignatePlan {
  readonly commands: Command[];
  /** Tiles designated. */
  readonly designated: number;
  /** Tiles left out, by reason, most first. */
  readonly skipped: readonly SkipCount[];
  /** Stair tiles that already lead every way they need. */
  readonly already: number;
  /** Ramps a dig box of ramps levels: all it designates (24 § Input model). */
  readonly levels?: number;
  /** Tiles of the box already designated at another priority, which take the tool's (24 § Input model). */
  readonly reprioritized?: number;
}

/** 11 § Concepts: a priority's band in words, 1–3 urgent, 4–6 normal, 7–9 whenever. */
export function priorityBand(priority: number): 'urgent' | 'normal' | 'whenever' {
  return priority <= 3 ? 'urgent' : priority <= 6 ? 'normal' : 'whenever';
}

/** A priority with the word that says which end of the scale it is at: "2 (urgent)", "9 (whenever)". */
export function priorityWithWord(strings: Strings, priority: number): string {
  return strings.get('ui.priority.with_word', { n: priority, word: strings.get(`ui.priority.${priorityBand(priority)}`) });
}

/** The last box drawn with a designation tool: what `[p]` re-prioritizes and names (24 § Input model). */
export interface DrawnBox {
  readonly name: string;
  readonly w: number;
  readonly h: number;
  readonly d: number;
  /** Its tiles that were designated, or already were. */
  readonly tiles: readonly TileIndex[];
}

/** Counts the skipped tiles by reason, most first, then in the order they were met. */
class Skips {
  private readonly counts = new Map<string, number>();
  add(reason: string): void {
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
  }
  list(): SkipCount[] {
    return [...this.counts].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n);
  }
}

/** The tools whose box keeps the stairs, ramps and channels planned in it: dig, and those that only work the rock's face. */
const KEEPS_PLANNED: readonly Designation[] = [Designation.Dig, Designation.Smooth, Designation.Engrave];

/**
 * 24 § Input model: the designations a box of a `KEEPS_PLANNED` tool keeps rather than replace, as a
 * skip reason (a planned stair, ramp or channel is a way the hall counts on); null for any other.
 */
function keptUnder(d: Designation): string | null {
  if (d === Designation.StairsUp || d === Designation.StairsDown || d === Designation.StairsUpDown) return 'ui.status.skip.planned_stairs';
  if (d === Designation.Ramp) return 'ui.status.skip.planned_ramp';
  if (d === Designation.Channel) return 'ui.status.skip.planned_channel';
  return null;
}

/**
 * Why a discovered tile could not take a designation: its kind, or for stairs "already open" and
 * "built stairs". 03 carves no constructed wall: for dig, stairs and ramps it reads "built wall".
 * 03 cuts no stairs and no channel under a building: for those a constructed floor (or stair)
 * reads "built floor" ("built stairs"), and a tile under any other building "under a building", as
 * does the wall a ramp would carve from under a floor that holds one. A wall or floor that smoothing
 * leaves out reads "already smooth" or "not rock", and one that engraving leaves
 * out "already engraved" or "not smooth yet".
 */
function skipReason(map: MapReader, i: TileIndex, d: Designation): string {
  const kind = map.kindAt(i);
  const stairs = d === Designation.StairsUp || d === Designation.StairsDown || d === Designation.StairsUpDown;
  const built = (map.flagsAt(i) & TileFlag.Constructed) !== 0;
  if (stairs && kind === TileKind.Open) return 'ui.status.skip.open';
  if (stairs && stairWays(kind) !== 0) return 'ui.status.skip.built_stairs';
  if (built && kind === TileKind.Wall && (stairs || d === Designation.Dig || d === Designation.Ramp)) return 'ui.status.skip.built_wall';
  if ((stairs || d === Designation.Channel) && map.buildingAt(i) !== 0) {
    if (built && kind === TileKind.Floor) return 'ui.status.skip.built_floor';
    if (built && stairWays(kind) !== 0) return 'ui.status.skip.built_stairs';
    return 'ui.status.skip.building';
  }
  if (d === Designation.Ramp && kind === TileKind.Wall) {
    const { x, y, z } = map.unpack(i);
    const up = map.inBounds(x, y, z + 1) ? map.index(x, y, z + 1) : -1;
    if (up >= 0 && map.kindAt(up) === TileKind.Floor && map.buildingAt(up) !== 0) return 'ui.status.skip.building';
  }
  if (d === Designation.Engrave && (kind === TileKind.Wall || kind === TileKind.Floor)) {
    return (map.flagsAt(i) & TileFlag.Engraved) !== 0 ? 'ui.status.skip.engraved' : 'ui.status.skip.rough';
  }
  if (d === Designation.Smooth && (kind === TileKind.Wall || kind === TileKind.Floor) && !built) {
    return (map.flagsAt(i) & TileFlag.Smoothed) !== 0 ? 'ui.status.skip.smoothed' : 'ui.status.skip.soil';
  }
  return `ui.kind.${kind}`;
}

/**
 * The ways each tile must lead for the stairs a box asks for (24 § Input model): over several
 * levels a column on each tile of the rectangle; on one level a floor or a stair is a column to
 * the level below, and a wall or an undiscovered tile takes up/down stairs. An end of a column
 * also leads toward a stair directly beyond it, and that stair must lead back. A planned stair counts
 * as a carved one, and a tile planned as stairs keeps the ways it was to lead.
 */
function stairNeeds(map: MapReader, a: TilePoint, b: TilePoint, skips: Skips): Map<TileIndex, number> {
  const needs = new Map<TileIndex, number>();
  const add = (i: TileIndex, ways: number): void => { needs.set(i, (needs.get(i) ?? plannedWays(map, i)) | ways); };
  /** A stair beyond the column's end, which must lead back to it; one planned to is left as it is. */
  const meet = (i: TileIndex, way: number): boolean => {
    const planned = plannedWays(map, i);
    if (planned === 0 && ((map.flagsAt(i) & TileFlag.Discovered) === 0 || stairWays(map.kindAt(i)) === 0)) return false;
    if ((planned & way) === 0) add(i, way);
    return true;
  };
  const discovered = (i: TileIndex): boolean => (map.flagsAt(i) & TileFlag.Discovered) !== 0;
  const column = (x: number, y: number, zTop: number, zBottom: number, both: boolean): void => {
    for (let z = zTop; z >= zBottom; z -= 1) {
      let need = both ? UP | DOWN : (z < zTop ? UP : 0) | (z > zBottom ? DOWN : 0);
      if (z === zTop && map.inBounds(x, y, z + 1) && meet(map.index(x, y, z + 1), DOWN)) need |= UP;
      if (z === zBottom && map.inBounds(x, y, z - 1) && meet(map.index(x, y, z - 1), UP)) need |= DOWN;
      add(map.index(x, y, z), need);
    }
  };
  const zTop = Math.max(a.z, b.z);
  const zBottom = Math.min(a.z, b.z);
  for (const top of rectTiles(map, { x: a.x, y: a.y, z: zTop }, { x: b.x, y: b.y, z: zTop })) {
    const { x, y } = map.unpack(top);
    if (zTop > zBottom) {
      column(x, y, zTop, zBottom, false);
      continue;
    }
    const kind = discovered(top) ? map.kindAt(top) : TileKind.Wall;
    if (kind === TileKind.Wall) column(x, y, zTop, zTop, true);
    else if (kind === TileKind.Floor || stairWays(kind) !== 0) column(x, y, zTop, Math.max(0, zTop - 1), false);
    else skips.add(skipReason(map, top, Designation.StairsUpDown));
  }
  return needs;
}

/**
 * What the reach check reads of 22 and the fortress: whether a tile is joined now, by 22's walker
 * labels, to a tile a fortress dwarf stands on, and whether a walker may stand on it.
 */
export interface ReachProbe {
  reached(i: TileIndex): boolean;
  passable(i: TileIndex): boolean;
  /** 22 § Edges: a diagonal step may not cut past the tile (rock, or a building that blocks a walker there). */
  cornerBlocks(i: TileIndex): boolean;
}

/** What a batch leaves out of reach (24 § Input model). */
export interface BatchReach {
  /** The batch's tiles no dwarf reaches, even when every tile it can reach is worked, in index order. */
  readonly unreachable: readonly TileIndex[];
  /** Tiles in the batch. */
  readonly total: number;
}

/** The tile kinds a diagonal step may not cut past and a ramp leans on (22 § Edges). */
function solidKind(kind: TileKind): boolean {
  return kind === TileKind.Wall || kind === TileKind.Tree || kind === TileKind.Boulder || kind === TileKind.Fortification;
}

/** What a finished job leaves a dwarf can stand on (03 § Tile transitions), or null when its walkability does not change. */
function workedKind(designation: string): TileKind | null {
  switch (designation) {
    case 'dig':
    case 'chop':
      return TileKind.Floor;
    case 'stairs_up':
      return TileKind.StairsUp;
    case 'stairs_down':
      return TileKind.StairsDown;
    case 'stairs_updown':
      return TileKind.StairsUpDown;
    case 'ramp':
      return TileKind.Ramp;
    default:
      return null;
  }
}

const leadsUp = (k: TileKind): boolean => k === TileKind.StairsUp || k === TileKind.StairsUpDown;
const leadsDown = (k: TileKind): boolean => k === TileKind.StairsDown || k === TileKind.StairsUpDown;

/**
 * The tiles of a batch of `Designate` commands no fortress dwarf can reach (24 § Input model). The
 * batch is worked through in thought, with 03's stand tiles and 22's edges: a tile is worked when a
 * dwarf reaches one of its stand tiles (the tile itself for a channel, down stairs and a floor
 * smoothed or engraved; else a walkable tile of its level's 8-neighbourhood, and for up and up/down
 * stairs a down or up/down stair directly above; and for down and up/down stairs an up or up/down
 * stair directly below); a worked tile a dwarf can stand on is reached when
 * a step leads into it from a reached tile (a side, a diagonal that cuts past no corner 22 refuses, stairs
 * that meet, a ramp). What is never worked is out of reach. A corner is not a side: a box that meets
 * the open only at a corner has its corner tile dug from the diagonal and nothing more. The tiles
 * already designated (`pending`, by designation id) are worked through with the batch, so a room
 * designated under a shaft that is designated but not yet carved is in reach; only the batch's own
 * tiles are counted.
 */
export function batchReach(map: MapReader, probe: ReachProbe, commands: readonly Command[], pending: readonly (readonly [TileIndex, string])[] = []): BatchReach {
  const batch = new Map<TileIndex, string>();
  for (const c of commands) {
    if (c.type !== 'Designate') continue;
    for (const t of c['tiles'] as readonly TileIndex[]) batch.set(t, c['kind'] as string);
  }
  const own = [...batch.keys()].sort((a, b) => a - b);
  for (const [t, designation] of pending) if (!batch.has(t)) batch.set(t, designation);
  const worked = new Set<TileIndex>();
  /** Worked tiles whose kind the job changes, with that kind. */
  const after = new Map<TileIndex, TileKind>();
  const reachedNew = new Set<TileIndex>();
  const kindOf = (i: TileIndex): TileKind => after.get(i) ?? map.kindAt(i);
  const walkable = (i: TileIndex): boolean => after.has(i) || probe.passable(i);
  const reached = (i: TileIndex): boolean => reachedNew.has(i) || (!after.has(i) && probe.reached(i));
  const at = (x: number, y: number, z: number): TileIndex => (map.inBounds(x, y, z) ? map.index(x, y, z) : -1);
  /** A worked tile's corner is its new kind's; any other is 22's, a locked door or a raised bridge included. */
  const blocksCorner = (i: TileIndex): boolean => {
    const kind = after.get(i);
    return kind !== undefined ? solidKind(kind) : probe.cornerBlocks(i);
  };

  /** A step joins the two tiles (22 § Edges), read on the batch as worked so far. */
  const step = (a: TileIndex, b: TileIndex): boolean => {
    const p = map.unpack(a);
    const q = map.unpack(b);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const dz = q.z - p.z;
    if (!walkable(a) || !walkable(b)) return false;
    if (dz === 0) {
      if (dx === 0 || dy === 0) return true;
      const c1 = at(p.x + dx, p.y, p.z);
      const c2 = at(p.x, p.y + dy, p.z);
      return c1 >= 0 && c2 >= 0 && !blocksCorner(c1) && !blocksCorner(c2);
    }
    const [lo, hi, ox, oy] = dz > 0 ? [p, q, dx, dy] : [q, p, -dx, -dy];
    const low = map.index(lo.x, lo.y, lo.z);
    const high = map.index(hi.x, hi.y, hi.z);
    if (ox === 0 && oy === 0) return leadsUp(kindOf(low)) && leadsDown(kindOf(high));
    // A ramp leans on the solid tile beside it and leads to the tile above that one.
    if (ox !== 0 && oy !== 0) return false;
    const lean = at(lo.x + ox, lo.y + oy, lo.z);
    return kindOf(low) === TileKind.Ramp && lean >= 0 && solidKind(kindOf(lean));
  };

  const around = (i: TileIndex, levels: readonly number[]): TileIndex[] => {
    const { x, y, z } = map.unpack(i);
    const out: TileIndex[] = [];
    for (const dz of levels) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0 && dz === 0) continue;
      const n = at(x + dx, y + dy, z + dz);
      if (n >= 0) out.push(n);
    }
    return out;
  };

  const stands = (i: TileIndex, designation: string): TileIndex[] => {
    const kind = map.kindAt(i);
    const onIt = designation === 'channel' || designation === 'stairs_down' ||
      ((designation === 'smooth' || designation === 'engrave') && kind !== TileKind.Wall);
    const { x, y, z } = map.unpack(i);
    // 03 § Digging as a job: a stair that leads down is also carved from a stair that leads up directly below.
    const below = at(x, y, z - 1);
    const fromBelow = (designation === 'stairs_down' || designation === 'stairs_updown') && below >= 0 && leadsUp(kindOf(below));
    if (onIt) return fromBelow ? [i, below] : [i];
    const out = around(i, [0]);
    const above = at(x, y, z + 1);
    if ((designation === 'stairs_up' || designation === 'stairs_updown') && above >= 0 && leadsDown(kindOf(above))) out.push(above);
    if (fromBelow) out.push(below);
    // 03 § Ice harvesting, and a ramp levelled: the bank above, a miner reaching down.
    if ((designation === 'harvest_ice' || (designation === 'dig' && kind === TileKind.Ramp && kindOf(above) === TileKind.Open)) && above >= 0) out.push(above, ...around(above, [0]));
    return out;
  };

  const queue: TileIndex[] = [...batch.keys()].sort((a, b) => a - b);
  const wake = (i: TileIndex): void => {
    for (const n of around(i, [-1, 0, 1])) if (batch.has(n)) queue.push(n);
  };
  for (let k = 0; k < queue.length; k += 1) {
    const t = queue[k] as TileIndex;
    const designation = batch.get(t) as string;
    if (!worked.has(t) && stands(t, designation).some((s) => reached(s) && walkable(s))) {
      worked.add(t);
      const kind = workedKind(designation);
      if (kind !== null) after.set(t, kind);
      wake(t);
    }
    if (worked.has(t) && after.has(t) && !reachedNew.has(t) && around(t, [-1, 0, 1]).some((n) => reached(n) && step(n, t))) {
      reachedNew.add(t);
      wake(t);
    }
  }
  return { unreachable: own.filter((t) => !worked.has(t)), total: own.length };
}

/** The `Designate` id of each designation a tile can hold (`command-catalog.md`). */
export const DESIGNATION_IDS: Readonly<Partial<Record<Designation, string>>> = {
  [Designation.Dig]: 'dig',
  [Designation.Channel]: 'channel',
  [Designation.StairsUp]: 'stairs_up',
  [Designation.StairsDown]: 'stairs_down',
  [Designation.StairsUpDown]: 'stairs_updown',
  [Designation.Ramp]: 'ramp',
  [Designation.Smooth]: 'smooth',
  [Designation.Engrave]: 'engrave',
  [Designation.Remove]: 'remove',
  [Designation.Chop]: 'chop',
  [Designation.Gather]: 'gather',
  [Designation.HarvestIce]: 'harvest_ice',
  [Designation.Ignite]: 'ignite',
  [Designation.Blast]: 'blast',
};

/** Calm is called and a Lock on alert door has not heard it yet: it opens at the next tick, which a paused game has still to come to (14 § Doors and hatches). */
export function doorsAboutToOpen(readers: ReaderSet): boolean {
  if (!readers.has('16') || readers.of<CombatReader>('16').alert() !== 'calm') return false;
  return readers.entities.with(C.Building).some((id) => {
    const door = readers.entities.get(id, C.Building);
    return door?.mode === 'lock_on_alert' && door.state === 'built' && door.settings['alertLocked'] === true;
  });
}

/**
 * {@link batchReach} asked of the fortress as it stands: its dwarves' walker labels, 22's steps and
 * every designation already made. Null with no `Designate` in the batch, no dwarf or no pathing to ask.
 */
export function fortressReach(readers: ReaderSet, dwarves: readonly EntityId[], commands: readonly Command[]): BatchReach | null {
  if (!readers.has('pathing') || !commands.some((c) => c.type === 'Designate')) return null;
  const pathing = readers.pathing;
  const labels = new Set<number>();
  for (const id of dwarves) {
    const p = readers.entities.get(id, C.Position);
    const label = p === undefined ? 0 : pathing.labelOf(readers.map.index(p.x, p.y, p.z), 'walker');
    if (label !== 0) labels.add(label);
  }
  if (labels.size === 0) return null;
  // The designations already made are worked with the batch: a room under a shaft not yet carved is in reach.
  const pending = readers.has('03')
    ? readers.of<TerrainReader>('03').designations().flatMap((d) => {
      const id = DESIGNATION_IDS[d.kind];
      return id === undefined ? [] : [[d.tile, id] as const];
    })
    : [];
  return batchReach(readers.map, {
    reached: (i) => labels.has(pathing.labelOf(i, 'walker')),
    passable: (i) => pathing.passable(i, 'walker'),
    cornerBlocks: (i) => pathing.cornerBlocks(i, 'walker'),
  }, commands, pending);
}

/**
 * The stairs tool over several levels (24 § Input model): whether a column of the box left out of
 * reach is topped by a ramp, which takes no stairs.
 */
export function rampTopped(map: MapReader, a: TilePoint, b: TilePoint, unreachable: readonly TileIndex[]): boolean {
  if (a.z === b.z) return false;
  const zTop = Math.max(a.z, b.z);
  return unreachable.some((t) => {
    const { x, y } = map.unpack(t);
    const top = map.index(x, y, zTop);
    return (map.flagsAt(top) & TileFlag.Discovered) !== 0 && map.kindAt(top) === TileKind.Ramp;
  });
}

/**
 * The stairs tool (24 § Input model): the lowest stair of a batch with a way down (down or up/down)
 * whose tile below is discovered open air that the batch gives no stairs: a stair that ends over
 * the void, with no way on down (a shaft that broke into a cavern's air). -1 when there is none.
 */
export function stairOverAir(map: MapReader, commands: readonly Command[]): TileIndex {
  const stairs = new Set<TileIndex>();
  const down: TileIndex[] = [];
  for (const c of commands) {
    if (c.type !== 'Designate') continue;
    const kind = c['kind'];
    if (kind !== 'stairs_up' && kind !== 'stairs_down' && kind !== 'stairs_updown') continue;
    for (const t of c['tiles'] as readonly TileIndex[]) {
      stairs.add(t);
      if (kind !== 'stairs_up') down.push(t);
    }
  }
  let found = -1;
  for (const t of down) {
    const { x, y, z } = map.unpack(t);
    if (z === 0) continue;
    const below = map.index(x, y, z - 1);
    if (stairs.has(below) || (map.flagsAt(below) & TileFlag.Discovered) === 0 || map.kindAt(below) !== TileKind.Open) continue;
    if (found < 0 || t < found) found = t;
  }
  return found;
}

export interface DesignateContext {
  readonly map: MapReader;
  /** 03's transition precondition for a tile and kind (`precondition()` of `@systems/terrain`). */
  precondition(i: TileIndex, kind: Designation): boolean;
}

/** 03 § Blasting: what a charge is packed from, in the order the tool cycles through them. */
export type BlastChargeKind = 'keg' | 'oil' | 'rune';
export const BLAST_CHARGE_KINDS: readonly BlastChargeKind[] = ['keg', 'oil', 'rune'];

export class DesignateTool {
  /** The chosen row's id, or `null` when the panel is open with no tool. */
  kind: string | null = null;
  priority = PRIORITY_DEFAULT;
  traffic: TrafficMode = 'restricted';
  /** 03 § Blasting: the kegs (or casks of oil) of the next charge, 1 to `BLAST_CAP_KEGS` (casks: to `BLAST_CAP_KEGS / OIL_KEGS`). */
  kegs = 1;
  /** 03 § Blasting: what the next charge is packed from: powder kegs, blasting oil or a burst rune. */
  charge: BlastChargeKind = 'keg';
  /** 03 § Blasting, the burst rune: the direction the next rune's line runs. */
  facing: BlastDirection = 'n';
  /** `Delete`: the rectangle clears designations instead. */
  clearing = false;
  /** The first corner of a rectangle in progress (drag or `Enter`). */
  anchor: TilePoint | null = null;
  /** The corner under the pointer while dragging. */
  end: TilePoint | null = null;
  /** The last box drawn, which `[p]` re-prioritizes, whether its tiles were new or not. */
  lastBox: DrawnBox | null = null;

  get active(): boolean {
    return this.kind !== null || this.clearing;
  }

  current(): DesignateKind | undefined {
    return DESIGNATE_KINDS.find((k) => k.id === this.kind);
  }

  /** A panel accelerator; returns whether it chose a row. */
  choose(key: string): boolean {
    const kind = DESIGNATE_KINDS.find((k) => k.key === key);
    if (kind === undefined || !kindAvailable(kind)) return false;
    if (kind.special === 'traffic' && this.kind === 'traffic') {
      const order: TrafficMode[] = ['restricted', 'forbidden', 'normal'];
      this.traffic = order[(order.indexOf(this.traffic) + 1) % order.length] as TrafficMode;
    }
    if (kind.designation === Designation.Blast && this.kind === kind.id) this.setKegs(this.kegs % this.mostKegs() + 1);
    this.kind = kind.id;
    this.clearing = false;
    this.anchor = null;
    this.end = null;
    return true;
  }

  /** 03 § Blasting: the kegs of the next charge, within 1 and `BLAST_CAP_KEGS` (casks of oil, `BLAST_CAP_KEGS / OIL_KEGS`; a rune, 1). */
  setKegs(n: number): void {
    this.kegs = Math.max(1, Math.min(this.mostKegs(), n));
  }

  /** The most kegs (casks) a charge of the tool's kind holds. */
  mostKegs(): number {
    return this.charge === 'oil' ? Math.floor(BLAST_CAP_KEGS / OIL_KEGS) : this.charge === 'rune' ? 1 : BLAST_CAP_KEGS;
  }

  /** 03 § Blasting: the next (`step` 1) or previous (-1) kind of charge: powder kegs, blasting oil, a burst rune. */
  cycleCharge(step: number): void {
    const k = BLAST_CHARGE_KINDS.indexOf(this.charge);
    this.charge = BLAST_CHARGE_KINDS[(k + step + BLAST_CHARGE_KINDS.length) % BLAST_CHARGE_KINDS.length] as BlastChargeKind;
    this.setKegs(this.kegs);
  }

  /** 03 § Blasting, the burst rune: turn the direction of its line, a quarter each step. */
  turn(step: number): void {
    const k = BLAST_DIRECTIONS.indexOf(this.facing);
    this.facing = BLAST_DIRECTIONS[(k + step + BLAST_DIRECTIONS.length) % BLAST_DIRECTIONS.length] as BlastDirection;
  }

  /** The strength in kegs of the tool's next charge (a cask counts `OIL_KEGS`, a rune 0). */
  strength(): number {
    return this.charge === 'oil' ? this.kegs * OIL_KEGS : this.charge === 'rune' ? 0 : this.kegs;
  }

  setPriority(p: number): void {
    this.priority = Math.max(PRIORITY_MIN, Math.min(PRIORITY_MAX, p));
  }

  /** `Esc` / right click: cancel the tool (and any rectangle in progress). */
  cancel(): void {
    this.kind = null;
    this.clearing = false;
    this.anchor = null;
    this.end = null;
  }

  /** The commands a finished box submits (24 § Input model); `plan` also says what they leave out. */
  commands(ctx: DesignateContext, a: TilePoint, b: TilePoint): Command[] {
    return this.plan(ctx, a, b).commands;
  }

  /**
   * A finished box (24 § Input model). A designation keeps the tiles that pass 03's precondition or
   * are undiscovered and skips the rest; traffic takes every tile; clearing takes the designated
   * tiles; the stairs tool chooses each tile's stairs and skips only the tiles that cannot take them.
   */
  plan(ctx: DesignateContext, a: TilePoint, b: TilePoint): DesignatePlan {
    const map = ctx.map;
    const none: DesignatePlan = { commands: [], designated: 0, skipped: [], already: 0 };
    const discovered = (i: TileIndex): boolean => (map.flagsAt(i) & TileFlag.Discovered) !== 0;
    if (this.clearing) {
      const tiles = boxTiles(map, a, b).filter((i) => map.designationAt(i) !== Designation.None);
      return tiles.length === 0 ? none : { ...none, commands: [{ type: 'UndoDesignation', tiles }] };
    }
    const kind = this.current();
    if (kind === undefined) return none;
    if (kind.special === 'traffic') return { ...none, commands: [{ type: 'SetTraffic', tiles: boxTiles(map, a, b), mode: this.traffic }] };
    const skips = new Skips();
    if (kind.special === 'stairs') {
      const byKind = new Map<Designation, TileIndex[]>();
      let already = 0;
      for (const [i, need] of stairNeeds(map, a, b, skips)) {
        const d = stairFor(discovered(i) ? map.kindAt(i) : null, need);
        if (d === null) already += 1;
        else if (discovered(i) && !ctx.precondition(i, d)) skips.add(skipReason(map, i, d));
        else {
          const list = byKind.get(d) ?? [];
          list.push(i);
          byKind.set(d, list);
        }
      }
      const commands: Command[] = [];
      let designated = 0;
      let reprioritized = 0;
      const order: readonly [Designation, string][] = [[Designation.StairsDown, 'stairs_down'], [Designation.StairsUpDown, 'stairs_updown'], [Designation.StairsUp, 'stairs_up']];
      for (const [d, id] of order) {
        const tiles = byKind.get(d);
        if (tiles === undefined) continue;
        designated += tiles.length;
        reprioritized += this.reprioritizedIn(map, tiles);
        commands.push({ type: 'Designate', tiles, kind: id, priority: this.priority });
      }
      return { commands, designated, skipped: skips.list(), already, reprioritized };
    }
    // `command-catalog.md`: `DesignateHarvest { tiles[] }` is 07's, which marks the ripe crops.
    if (kind.designation === Designation.Harvest) return { ...none, commands: [{ type: 'DesignateHarvest', tiles: boxTiles(map, a, b) }] };
    const designation = kind.designation as Designation;
    // 03 § Blasting: one charge a box, on its first corner's tile, of the tool's kegs.
    if (designation === Designation.Blast) {
      const at = map.inBounds(a.x, a.y, a.z) ? map.index(a.x, a.y, a.z) : -1;
      if (at < 0) return none;
      if (discovered(at) && !ctx.precondition(at, designation)) {
        skips.add(skipReason(map, at, designation));
        return { ...none, skipped: skips.list() };
      }
      const charge = this.charge === 'keg' ? { kegs: this.kegs } : this.charge === 'oil' ? { charge: 'oil', kegs: this.kegs } : { charge: 'rune', direction: this.facing };
      return { commands: [{ type: 'Designate', tiles: [at], kind: kind.id, priority: this.priority, ...charge }], designated: 1, skipped: [], already: 0,
        reprioritized: this.reprioritizedIn(map, [at]) };
    }
    const tiles: TileIndex[] = [];
    for (const i of boxTiles(map, a, b)) {
      // A dig, smooth or engrave box keeps the stairs, ramps and channels planned in it: another mark in
      // their place would cut the levels below off.
      const kept = KEEPS_PLANNED.includes(designation) ? keptUnder(map.designationAt(i)) : null;
      if (kept !== null) skips.add(kept);
      else if (!discovered(i) && SEEN_DESIGNATIONS.includes(designation)) skips.add('ui.status.skip.unseen');
      else if (!discovered(i) || ctx.precondition(i, designation)) tiles.push(i);
      else skips.add(skipReason(map, i, designation));
    }
    // A dig box with rock in it leaves the ramps, which may be the way out of what it digs; a box of ramps levels them.
    const ramps = designation !== Designation.Dig ? [] : tiles.filter((i) => discovered(i) && map.kindAt(i) === TileKind.Ramp);
    if (ramps.length > 0 && ramps.length < tiles.length) {
      const kept = new Set(ramps);
      tiles.splice(0, tiles.length, ...tiles.filter((i) => !kept.has(i)));
      for (let k = 0; k < ramps.length; k += 1) skips.add('ui.status.skip.ramp_kept');
      ramps.length = 0;
    }
    const commands: Command[] = tiles.length === 0 ? [] : [{ type: 'Designate', tiles, kind: kind.id, priority: this.priority }];
    return { commands, designated: tiles.length, skipped: skips.list(), already: 0, reprioritized: this.reprioritizedIn(map, tiles), ...(ramps.length > 0 ? { levels: ramps.length } : {}) };
  }

  /** The tiles already designated at a priority other than the tool's: the box gives them the tool's. */
  private reprioritizedIn(map: MapReader, tiles: readonly TileIndex[]): number {
    return tiles.filter((i) => map.designationAt(i) !== Designation.None && map.designationPriorityAt(i) !== this.priority).length;
  }

  /**
   * Record the box just drawn (`[p]`'s target): its tiles that the commands designate and those of the
   * box that are designated already, with the tool's name and size.
   */
  rememberBox(map: MapReader, name: string, a: TilePoint, b: TilePoint, commands: readonly Command[]): void {
    const sent = commands.filter((c) => c.type === 'Designate').flatMap((c) => c['tiles'] as TileIndex[]);
    const tiles = new Set<TileIndex>(sent);
    for (const i of boxTiles(map, a, b)) if (map.designationAt(i) !== Designation.None) tiles.add(i);
    if (tiles.size === 0) return;
    this.lastBox = { name, w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1, d: Math.abs(a.z - b.z) + 1, tiles: [...tiles].sort((x, y) => x - y) };
  }

  /**
   * `SetDesignationPriority` for the last box drawn: its tiles that are still designated take the
   * tool's priority (`command-catalog.md`: "designations exist"), or null when there are none.
   */
  reprioritize(map: MapReader): Command | null {
    const tiles = (this.lastBox?.tiles ?? []).filter((i) => map.designationAt(i) !== Designation.None);
    return tiles.length === 0 ? null : { type: 'SetDesignationPriority', tiles, priority: this.priority };
  }

  /** The tool's name for the status bar. */
  name(strings: Strings): string {
    if (this.clearing) return strings.get('ui.tool.designate.clear');
    const kind = this.current();
    return kind === undefined ? '' : strings.get(`ui.tool.designate.${kind.id}`);
  }
}

/**
 * The clicks of a choice written `◄ … ►` at `(col, row)`: its arrows step it. They are no keys, for `<` and `>` change the level
 * and `-` and `+` the priority while the tool is out.
 */
function stepper(s: Surface, col: number, row: number, text: string, run: (step: 1 | -1) => void): void {
  const chars = Array.from(text);
  s.hit({ col: col + chars.indexOf('◄'), row, cols: 2, rows: 1 }, () => run(-1));
  s.hit({ col: col + chars.indexOf('►') - 1, row, cols: 2, rows: 1 }, () => run(1));
  for (const mark of ['◄', '►']) label(s, col + chars.indexOf(mark), row, mark, { fg: s.theme.key, keys: false });
}

/** The panel body (the title row is the sidebar's). */
/** The designation letters kept on `Shift` by default (`ui-keymap-and-screens.md` § Designate panel). */
const DESIGNATE_SHIFT: ReadonlySet<string> = new Set(['b', 'k']);

export function drawDesignatePanel(s: Surface, rect: Rect, tool: DesignateTool, strings: Strings, reprioritize?: () => void, undo?: () => void, clear?: () => void, level?: (dz: number) => void): void {
  const t = s.theme;
  let row = rect.row;
  // The left column is as wide as its longest caption, "[S-b] Set a fire"; the right takes the rest, which holds "[S-t] Chop trees".
  // In graphics mode a cell more: the right column's picture takes the blank cell before its caption, so it never touches "fire".
  const leftW = graphics(s) ? 18 : 17;
  for (let k = 0; k < DESIGNATE_KINDS.length; k += 2) {
    for (let j = 0; j < 2; j += 1) {
      const kind = DESIGNATE_KINDS[k + j];
      if (kind === undefined) continue;
      const col = rect.col + 1 + j * leftW;
      const width = j === 0 ? leftW - 1 : Math.max(1, rect.cols - 2 - leftW);
      // Dig is `[d]`, before the panel letter (D-253); setting a fire stays on `Shift` (`[S-b]`).
      const short = `ui.tool.designate.caption.${kind.id}`;
      const caption = `${acceleratorLabel(kind.key, DESIGNATE_SHIFT)} ${strings.get(strings.has(short) ? short : `ui.tool.designate.${kind.id}`)}`;
      const n = kindAvailable(kind) ? label(s, col, row, caption, { width }) : label(s, col, row, caption, { fg: t.dim, width, keys: false, relabel: true });
      // A caption that needs more than its name says what the tool does when hovered (the stairs tool).
      const tip = `ui.tool.designate.tip.${kind.id}`;
      if (strings.has(tip)) s.tooltip({ col, row, cols: n, rows: 1 }, strings.get(tip));
      if (tool.kind === kind.id) s.invert({ col, row, cols: n, rows: 1 });
      if (kindAvailable(kind)) s.hit({ col, row, cols: n, rows: 1 }, () => void tool.choose(kind.key));
      // Graphics mode: the tool's picture in the blank cell before its caption.
      cellIcon(s, col - 1, row, `icon:tool/${kind.id}`);
    }
    row += 1;
  }
  // `Priority [-] n [+]`: the two brackets are buttons that step the priority within 1-9.
  const priorityText = strings.get('ui.tool.designate.priority', { n: tool.priority });
  label(s, rect.col + 1, row, priorityText);
  cellIcon(s, rect.col, row, 'icon:overlay/priority_digits');
  for (const cell of keyCells(s, priorityText)) {
    if (cell.key === '-') s.step({ col: rect.col + 1 + cell.from, row, cols: cell.cols, rows: 1 }, 'priority:down', () => tool.setPriority(tool.priority - 1));
    if (cell.key === '+') s.step({ col: rect.col + 1 + cell.from, row, cols: cell.cols, rows: 1 }, 'priority:up', () => tool.setPriority(tool.priority + 1));
  }
  row += 1;
  // 03 § Blasting: the blast tool's charge, `◄ powder kegs ►`; its kegs or casks, `◄ n ►`, and the
  // cube they clear; or a burst rune's facing, `◄ north ►`, and its line.
  if (tool.kind === 'blast') {
    const chargeText = strings.get('ui.tool.designate.charge', { name: strings.get(`ui.tool.designate.charge.${tool.charge}`) });
    label(s, rect.col + 1, row, chargeText, { width: rect.cols - 2 });
    stepper(s, rect.col + 1, row, chargeText, (step) => tool.cycleCharge(step));
    row += 1;
    if (tool.charge === 'rune') {
      const facingText = strings.get('ui.tool.designate.facing', { dir: strings.get(`ui.tool.designate.facing.${tool.facing}`), n: BURST_RUNE_LENGTH });
      label(s, rect.col + 1, row, facingText, { width: rect.cols - 2 });
      stepper(s, rect.col + 1, row, facingText, (step) => tool.turn(step));
    } else {
      const size = cubeSize(tool.strength());
      const kegText = strings.get(tool.charge === 'oil' ? 'ui.tool.designate.casks' : 'ui.tool.designate.kegs', { n: tool.kegs, w: size.width, h: size.height });
      label(s, rect.col + 1, row, kegText, { width: rect.cols - 2 });
      stepper(s, rect.col + 1, row, kegText, (step) => tool.setKegs(tool.kegs + step));
    }
    row += 1;
  }
  // `[Ctrl+Z] undo last` and `[Del] clear rect` are two buttons that do what the keys do.
  const undoText = strings.get('ui.tool.designate.undo_only');
  const undoWidth = label(s, rect.col + 1, row, undoText);
  if (undo !== undefined) s.hit({ col: rect.col + 1, row, cols: undoWidth, rows: 1 }, undo);
  const clearWidth = label(s, rect.col + 1 + undoWidth + 2, row, strings.get('ui.tool.designate.clear_rect'), { width: rect.cols - undoWidth - 4 });
  if (tool.clearing) s.invert({ col: rect.col + 1 + undoWidth + 2, row, cols: clearWidth, rows: 1 });
  if (clear !== undefined) s.hit({ col: rect.col + 1 + undoWidth + 2, row, cols: clearWidth, rows: 1 }, clear);
  row += 1;
  // U-05: the last batch can take another priority (`SetDesignationPriority`).
  label(s, rect.col + 1, row, strings.get('ui.tool.designate.reprioritize', { n: tool.priority }), { fg: tool.lastBox === null ? s.theme.dim : s.theme.text, width: rect.cols - 2 });
  if (reprioritize !== undefined) s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => reprioritize());
  row += 1;
  // `[<]` and `[>]` are buttons: a level down and up, as the keys.
  const step = (dz: number): (() => void) | null => (level === undefined ? null : () => level(dz));
  captionButtons(s, rect.col + 1, row, strings.get('ui.tool.designate.help1'), [step(-1), step(1)], { fg: t.dim, width: rect.cols - 2 });
}
