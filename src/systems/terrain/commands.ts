/**
 * 03's commands: `04-implementation/command-catalog.md` rows `Designate`, `UndoDesignation`,
 * `SetDesignationPriority`, `SetTraffic`, `DesignateStairwell`, `ConfirmDeepsilver`, `ConfirmIgnite`,
 * `ConfirmBarrow`, and
 * `02-systems/03-terrain-and-mining.md` § Interfaces › Commands, § Restricted traffic.
 *
 * A command is validated as a whole before anything changes, so a rejected command changes nothing
 * (`simulation-core.md` § Commands). `UndoDesignation` is the one command the catalog applies in
 * part ("has_progress otherwise, partial"; docs/02-systems/03-terrain-and-mining.md § Designations).
 */

import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN, TICKS_PER_DAY } from '@core/constants';
import { Designation, TileFlag, type Map3D } from '@core/map3d';
import type { FortressState } from '@core/components';
import type { TileIndex } from '@core/types';
import type { BlastDirection } from '@core/system';
import { POWDER_KEG_ITEM, type BlastCharge, type TerrainCore } from './api';
import { DESIGNATION_NAMES, SEEN_DESIGNATIONS, TERRAIN_DESIGNATIONS, precondition } from './rules/transitions';
import { BLAST_CAP_KEGS, ICE_RECUT_DAYS, OIL_KEGS } from './constants';
import { BLAST_DIRECTIONS } from './blast';

/** The traffic modes of `SetTraffic`. */
export type TrafficMode = 'normal' | 'restricted' | 'forbidden';

/** A designation kind given as the `Designation` number or its name (`dig`, `stairs_up`, …). */
export function designationOf(raw: unknown): Designation | null {
  if (typeof raw === 'number' && Number.isInteger(raw)) {
    return TERRAIN_DESIGNATIONS.includes(raw as Designation) || raw === Designation.Harvest ? (raw as Designation) : null;
  }
  if (typeof raw === 'string') return DESIGNATION_NAMES[raw] ?? null;
  return null;
}

function tilesOf(map: Map3D, raw: unknown): TileIndex[] | 'bad' {
  if (!Array.isArray(raw)) return 'bad';
  const out: TileIndex[] = [];
  for (const t of raw) {
    if (typeof t !== 'number' || !map.validIndex(t)) return 'bad';
    out.push(t);
  }
  return out;
}

function priorityOf(raw: unknown): number | null {
  if (raw === undefined) return PRIORITY_DEFAULT;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < PRIORITY_MIN || raw > PRIORITY_MAX) return null;
  return raw;
}

/** What the command handlers need besides the core. */
export interface CommandHost {
  readonly core: TerrainCore;
  readonly fortress: FortressState;
  /** The progress (`Fixed`) of the job carrying a designation, 0 when none. */
  progressOf(tile: TileIndex): number;
  /** The current tick (the recut wait of `harvest_ice`). Absent: tick 0. */
  now?(): number;
}

/**
 * `03` § Ice harvesting: a tile cut less than `ICE_RECUT_DAYS` ago cannot be designated again. The
 * entries whose wait is over are dropped as they are found.
 */
export function iceRecutWaiting(host: CommandHost, tile: TileIndex): boolean {
  const cut = host.core.iceCut.get(tile);
  if (cut === undefined) return false;
  if ((host.now?.() ?? 0) - cut < ICE_RECUT_DAYS * TICKS_PER_DAY) return true;
  host.core.iceCut.delete(tile);
  return false;
}

/**
 * Validation shared by `Designate` and `DesignateStairwell`: "each tile in bounds; kind
 * precondition per 03's transition table for tiles that are discovered (undiscovered tiles
 * accepted blind); `deepsilver_unconfirmed` if any tile is known deepsilver and
 * `deepsilverConfirmed` is false". Every discovered tile must pass (D-052).
 */
function validateDesignations(host: CommandHost, items: readonly { tile: TileIndex; kind: Designation }[]): CommandResult {
  const map = host.core.host.map;
  const facts = host.core.host.facts;
  for (const { tile, kind } of items) {
    if (!TERRAIN_DESIGNATIONS.includes(kind)) return reject('precondition_failed');
    if (!map.hasFlag(tile, TileFlag.Discovered)) continue;
    if (!precondition(map, tile, kind, facts)) return reject('precondition_failed');
  }
  if (!host.fortress.deepsilverConfirmed) {
    for (const { tile } of items) {
      if (map.hasFlag(tile, TileFlag.Discovered) && facts.isDeepsilver(map.materialAt(tile))) {
        return reject('deepsilver_unconfirmed');
      }
    }
  }
  return OK;
}

export function applyDesignate(host: CommandHost, cmd: Command): CommandResult {
  const map = host.core.host.map;
  const tiles = tilesOf(map, cmd['tiles']);
  if (tiles === 'bad') return reject('out_of_bounds');
  const kind = designationOf(cmd['kind']);
  if (kind === null) return reject('precondition_failed');
  const priority = priorityOf(cmd['priority']);
  if (priority === null) return reject('out_of_range');
  // `03` § Ice harvesting: a tile still waiting to be cut again is left out; none left is refused.
  // `03` § Discovery: a tree or a plant nobody has seen is left out the same way.
  const chosen = kind === Designation.HarvestIce ? tiles.filter((tile) => !iceRecutWaiting(host, tile))
    : SEEN_DESIGNATIONS.includes(kind) ? tiles.filter((tile) => map.hasFlag(tile, TileFlag.Discovered)) : tiles;
  if (chosen.length === 0 && tiles.length > 0) return reject('precondition_failed');
  const items = chosen.map((tile) => ({ tile, kind }));
  const ok = validateDesignations(host, items);
  if (!ok.ok) return ok;
  // `03` § Setting a fire: the first `ignite` of a fortress waits for `ConfirmIgnite`.
  if (kind === Designation.Ignite && chosen.length > 0 && host.fortress.igniteConfirmed !== true) return reject('ignite_unconfirmed');
  // `03` § Blasting: a charge of 1 to `BLAST_CAP_KEGS` kegs (absent: 1), on a tile with no charge laid;
  // of blasting oil, 1 to `BLAST_CAP_KEGS / OIL_KEGS` casks; a burst rune, one, set in a direction.
  let kegs = 1;
  let charge: BlastCharge | undefined;
  if (kind === Designation.Blast) {
    const parsed = blastChargeOf(cmd);
    if (parsed === null) return reject('out_of_range');
    kegs = parsed.count;
    charge = parsed.charge;
    if (chosen.some((tile) => host.core.chargeAt(tile) !== undefined)) return reject('precondition_failed');
  }
  for (const tile of chosen) {
    host.core.setDesignation(tile, kind, priority);
    if (kind === Designation.Blast) {
      host.core.blastKegs.set(tile, kegs);
      if (charge !== undefined) host.core.blastCharges.set(tile, charge);
    }
  }
  if (kind === Designation.Dig) host.core.orderDig(chosen);
  return OK;
}

/**
 * `03` § Blasting: a `blast` designation's charge from its command: `charge` `keg` (absent), `oil` or
 * `rune`; `kegs` the kegs or casks (absent: 1); a rune's `direction` (`n`, `e`, `s`, `w`). Null when
 * any is out of range.
 */
export function blastChargeOf(cmd: Command): { count: number; charge?: BlastCharge } | null {
  const kind = cmd['charge'] ?? 'keg';
  const raw = cmd['kegs'];
  const most = kind === 'oil' ? Math.floor(BLAST_CAP_KEGS / OIL_KEGS) : kind === 'rune' ? 1 : BLAST_CAP_KEGS;
  if (kind !== 'keg' && kind !== 'oil' && kind !== 'rune') return null;
  if (raw !== undefined && (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > most)) return null;
  const count = typeof raw === 'number' ? raw : 1;
  if (kind === 'keg') return { count };
  if (kind === 'oil') return { count, charge: { charge: 'oil' } };
  const dir = cmd['direction'];
  if (typeof dir !== 'string' || !BLAST_DIRECTIONS.includes(dir as BlastDirection)) return null;
  return { count: 1, charge: { charge: 'rune', dir: dir as BlastDirection } };
}

/**
 * `DesignateStairwell { x, y, zTop, zBottom }`: "expands to `stairs_updown` on intermediate levels,
 * `stairs_down` at top, `stairs_up` at bottom"; validated as `Designate`.
 */
export function stairwellTiles(map: Map3D, x: number, y: number, zTop: number, zBottom: number): { tile: TileIndex; kind: Designation }[] {
  const out: { tile: TileIndex; kind: Designation }[] = [];
  for (let z = zTop; z >= zBottom; z -= 1) {
    const kind = z === zTop ? Designation.StairsDown : z === zBottom ? Designation.StairsUp : Designation.StairsUpDown;
    out.push({ tile: map.index(x, y, z), kind });
  }
  return out;
}

export function applyStairwell(host: CommandHost, cmd: Command): CommandResult {
  const map = host.core.host.map;
  const x = cmd['x'];
  const y = cmd['y'];
  const zTop = cmd['zTop'];
  const zBottom = cmd['zBottom'];
  if (typeof x !== 'number' || typeof y !== 'number' || typeof zTop !== 'number' || typeof zBottom !== 'number') {
    return reject('out_of_bounds');
  }
  if (![x, y, zTop, zBottom].every(Number.isInteger) ||
      !map.inBounds(x, y, zTop) || !map.inBounds(x, y, zBottom)) return reject('out_of_bounds');
  if (!(zTop > zBottom)) return reject('precondition_failed');
  const priority = priorityOf(cmd['priority']);
  if (priority === null) return reject('out_of_range');
  const items = stairwellTiles(map, x, y, zTop, zBottom);
  const ok = validateDesignations(host, items);
  if (!ok.ok) return ok;
  for (const { tile, kind } of items) host.core.setDesignation(tile, kind, priority);
  return OK;
}

/**
 * `UndoDesignation { tiles }`: "tiles have designations without progress (`has_progress`
 * otherwise, partial)". Tiles without progress are cleared; tiles whose job has progress are kept
 * and the result is `has_progress` (D-052).
 */
export function applyUndo(host: CommandHost, cmd: Command): CommandResult {
  const map = host.core.host.map;
  const tiles = tilesOf(map, cmd['tiles']);
  if (tiles === 'bad') return reject('out_of_bounds');
  let kept = 0;
  for (const tile of tiles) {
    // `03` § Blasting: a charge packed but not yet lit is taken up again, and its kegs (casks, rune) come back.
    const charge = host.core.chargeAt(tile);
    if (charge !== undefined && charge.litAt < 0) {
      host.core.removeCharge(tile);
      host.core.drop(charge.item ?? POWDER_KEG_ITEM, charge.material, charge.count ?? charge.kegs, host.core.besideTile(tile), 'unpacked');
    }
    if (map.designationAt(tile) === Designation.None) continue;
    if (host.progressOf(tile) > 0) {
      kept += 1;
      continue;
    }
    host.core.clearDesignation(tile);
  }
  return kept > 0 ? reject('has_progress') : OK;
}

/** `SetDesignationPriority { tiles, priority }`: "designations exist". */
export function applyPriority(host: CommandHost, cmd: Command): CommandResult {
  const map = host.core.host.map;
  const tiles = tilesOf(map, cmd['tiles']);
  if (tiles === 'bad') return reject('out_of_bounds');
  const priority = priorityOf(cmd['priority']);
  if (priority === null || cmd['priority'] === undefined) return reject('out_of_range');
  for (const tile of tiles) if (map.designationAt(tile) === Designation.None) return reject('not_found');
  for (const tile of tiles) host.core.setDesignation(tile, map.designationAt(tile), priority);
  return OK;
}

/**
 * `SetTraffic { tiles, mode }`: "sets the `restricted` flag (forbidden is restricted plus a stored
 * per-tile mark in the terrain state making it impassable for dwarves; 22 reads both)".
 */
export function applyTraffic(host: CommandHost, cmd: Command): CommandResult {
  const map = host.core.host.map;
  const tiles = tilesOf(map, cmd['tiles']);
  if (tiles === 'bad') return reject('out_of_bounds');
  const mode = cmd['mode'];
  if (mode !== 'normal' && mode !== 'restricted' && mode !== 'forbidden') return reject('precondition_failed');
  for (const tile of tiles) {
    host.core.setFlag(tile, TileFlag.Restricted, mode !== 'normal');
    if (host.core.setForbidden(tile, mode === 'forbidden')) host.core.markChanged(tile);
  }
  return OK;
}

/** `ConfirmIgnite`: sets the fortress's `igniteConfirmed` (`03` § Setting a fire). */
export function applyConfirmIgnite(host: CommandHost): CommandResult {
  host.fortress.igniteConfirmed = true;
  return OK;
}

/** `ConfirmBarrow`: sets the fortress's `barrowConfirmed` (`03` § Barrows). */
export function applyConfirmBarrow(host: CommandHost): CommandResult {
  host.fortress.barrowConfirmed = true;
  return OK;
}

/** `ConfirmDeepsilver`: "sets `deepsilverConfirmed`". */
export function applyConfirmDeepsilver(host: CommandHost): CommandResult {
  host.fortress.deepsilverConfirmed = true;
  return OK;
}
