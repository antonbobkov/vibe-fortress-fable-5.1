/**
 * 13's item flag commands: `04-implementation/command-catalog.md` rows `ForbidItem` / `ClaimItem` /
 * `DumpItem` / `MeltItem` (`itemId | tiles[] | typeId, on`; "items exist; melt only metal items";
 * "`ItemReleased` when forbidding a reserved item cancels its job"), and
 * `02-systems/13-items-and-storage.md` § Forbid, dump, melt, claim ("Commands set flags on items,
 * on all items in a rectangle, or on all items of a type in the stocks panel").
 *
 * Items in a rectangle are the items lying on its tiles and everything inside them (D-068): a
 * forbidden bin keeps its contents out of every search too.
 */

import { C, ItemFlag } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { EntityReader } from '@core/readers';
import type { JobsApi } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemCore } from './api';

export interface ItemCommandHost {
  readonly core: ItemCore;
  readonly entities: EntityReader;
  readonly jobs: JobsApi;
  /** Whether an item is a grave good that lies in its open barrow (§ Putting a grave good back). */
  readonly inGrave?: (id: EntityId) => boolean;
  /** The item is no longer to be dumped: its way to the dump is called off, under way or not. */
  readonly keep?: (id: EntityId) => void;
}

/** The items a command addresses, ascending; `null` when the addressing is malformed. */
export function addressed(host: ItemCommandHost, cmd: Command): EntityId[] | null {
  const core = host.core;
  const itemId = cmd['itemId'];
  const tiles = cmd['tiles'];
  const typeId = cmd['typeId'];
  const out = new Set<EntityId>();
  const addWithContents = (id: EntityId): void => {
    out.add(id);
    for (const inner of core.container(id)?.contents ?? []) addWithContents(inner);
  };
  if (typeof itemId === 'number') {
    if (!core.isItem(itemId)) return [];
    out.add(itemId);
  } else if (Array.isArray(tiles)) {
    const map = core.host.map;
    for (const t of tiles as unknown[]) {
      if (typeof t !== 'number' || !map.validIndex(t)) return null;
      for (const id of host.entities.at(t as TileIndex)) if (core.isItem(id)) addWithContents(id);
    }
  } else if (typeof typeId === 'string' || typeof typeId === 'number') {
    const t = typeof typeId === 'number' ? typeId : core.host.facts.typeIndex(typeId);
    if (!core.host.facts.has(t)) return [];
    for (const id of core.host.entities.with(C.Item)) if (core.item(id).type === t) out.add(id);
  } else {
    return null;
  }
  return Array.from(out).sort((a, b) => a - b);
}

/**
 * § Artifacts, The guards: an order to melt, dump or forbid by tiles or by type passes over artifacts; one that names the
 * item takes it. `on: false` lifts a mark from every item, artifact or not.
 */
function passOverArtifacts(host: ItemCommandHost, cmd: Command, ids: EntityId[], on: boolean): EntityId[] {
  return !on || typeof cmd['itemId'] === 'number' ? ids : ids.filter((id) => host.core.get(id)?.art === undefined);
}

/** § Forbid, dump, melt, claim (T-1618): goods that lie in their barrow are allowed one by one: an order by tiles or by type leaves them forbidden. */
function leaveGraves(host: ItemCommandHost, cmd: Command, ids: EntityId[], flag: ItemFlag, on: boolean): EntityId[] {
  return on || flag !== ItemFlag.Forbidden || typeof cmd['itemId'] === 'number' ? ids : ids.filter((id) => host.inGrave?.(id) !== true);
}

/** § Forbid, dump, melt, claim: a merchant's goods are not the hall's to mark: an order by tiles or by type passes over them. A mark is lifted from any. */
function passOverMerchants(host: ItemCommandHost, cmd: Command, ids: EntityId[], on: boolean): EntityId[] {
  return !on || typeof cmd['itemId'] === 'number' ? ids : ids.filter((id) => ((host.core.get(id)?.flags ?? 0) & ItemFlag.Merchant) === 0);
}

function flagCommand(host: ItemCommandHost, cmd: Command, flag: ItemFlag, on: boolean): CommandResult {
  const all = addressed(host, cmd);
  if (all === null) return reject('precondition_failed');
  const ids = leaveGraves(host, cmd, passOverMerchants(host, cmd, passOverArtifacts(host, cmd, all, on), on), flag, on);
  if (ids.length === 0) return reject('not_found');
  const core = host.core;
  // 16 § Bearing an artifact: what a dwarf bears is taken back before it is given up.
  if (on && ids.some((id) => (core.item(id).art?.bearerId ?? 0) !== 0)) return reject('borne');
  if (flag === ItemFlag.Melt && on) {
    // Coal and charcoal are kept in bars as metals are, and are what a smelter burns.
    for (const id of ids) if (core.host.facts.materialClass(core.item(id).material) !== 'metal' || core.host.facts.materialHasTag(core.item(id).material, 'fuel')) return reject('not_metal');
  }
  for (const id of ids) {
    if (flag === ItemFlag.Forbidden && on) {
      const jobId = core.item(id).reservedBy;
      // "`ItemReleased` when forbidding a reserved item cancels its job": 11 releases on cancel.
      if (jobId !== 0) host.jobs.cancel(jobId, 'forbidden');
    }
    const was = (core.item(id).flags & flag) !== 0;
    core.setFlag(id, flag, on);
    if (flag === ItemFlag.Dump && !on && was) host.keep?.(id);
  }
  return OK;
}

function onOf(cmd: Command): boolean {
  return cmd['on'] !== false;
}

export function applyForbidItem(host: ItemCommandHost, cmd: Command): CommandResult {
  return flagCommand(host, cmd, ItemFlag.Forbidden, onOf(cmd));
}

/** "`ClaimItem` (the same with `on: false`)". */
export function applyClaimItem(host: ItemCommandHost, cmd: Command): CommandResult {
  return flagCommand(host, cmd, ItemFlag.Forbidden, false);
}

export function applyDumpItem(host: ItemCommandHost, cmd: Command): CommandResult {
  return flagCommand(host, cmd, ItemFlag.Dump, onOf(cmd));
}

export function applyMeltItem(host: ItemCommandHost, cmd: Command): CommandResult {
  return flagCommand(host, cmd, ItemFlag.Melt, onOf(cmd));
}
