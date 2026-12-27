/**
 * 17 § Patients and hospitals, *Cloth at the depot*: the hall's own bandages and cloth that lie at a trade depot for
 * sale, or are being carried there, which a wound may take back.
 */
import { ItemFlag } from '@core/components';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { ItemsReader } from '@systems/items/reader';
import type { JobsReader } from '@systems/jobs';

/** A stack of bandages or cloth of the hall's that is at a depot or on its way to one. */
export interface DepotDressing {
  readonly id: EntityId;
  readonly units: number;
  readonly tile: TileIndex;
  readonly depotId: EntityId;
  /** A hauler has it in hand. */
  readonly carried: boolean;
  /** The haul that brings it there, while it is still on its way; 0 at the depot. */
  readonly haul: number;
}

const HELD = ItemFlag.Forbidden | ItemFlag.Owned | ItemFlag.Installed | ItemFlag.Merchant | ItemFlag.Foreign;

const dressingTypes = (registry: Registry): number[] => {
  const table = registry.table<{ id: string; category?: string }>('items');
  return table.ids().filter((id) => { const c = table.byId(id)?.category ?? ''; return c.startsWith('medical/bandage') || c.startsWith('textile/cloth'); }).map((id) => table.index(id));
};

/** Every such stack, the lowest id first; none that is forbidden, a merchant's, or held by another job. */
export function depotDressings(readers: ReaderSetLike, registry: Registry): readonly DepotDressing[] {
  if (!readers.has('13') || !readers.has('11')) return [];
  const items = readers.of<ItemsReader>('13');
  const jobs = readers.of<JobsReader>('11');
  const out: DepotDressing[] = [];
  for (const id of items.ofTypes(dressingTypes(registry))) {
    const rec = items.get(id);
    if (rec === undefined || rec.count <= 0 || (rec.flags & HELD) !== 0) continue;
    const at = { id, units: rec.count, tile: items.tileOf(id) };
    if (at.tile < 0) continue;
    if ((rec.flags & ItemFlag.Reserved) === 0) {
      if ((rec.flags & ItemFlag.AtDepot) !== 0) out.push({ ...at, depotId: rec.containerId, carried: false, haul: 0 });
      continue;
    }
    const haul = jobs.byKey(`depot:${id}`);
    if (haul !== undefined && haul.id === rec.reservedBy) out.push({ ...at, depotId: Number(haul.data['depotId'] ?? 0), carried: rec.carriedBy !== 0, haul: haul.id });
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Whether one who lies at `from` is joined by a way to the stack. */
export function dressingReached(readers: ReaderSetLike, d: DepotDressing, from: TileIndex): boolean {
  if (from < 0) return false;
  return d.carried ? readers.pathing.reachable(from, d.tile, 'walker')
    : readers.of<ItemsReader>('13').findItem({ itemId: d.id }, from, 'walker', { reservable: false }) === d.id;
}

/**
 * One unit of the stack is the hall's ordinary stock again, lying where the stack is: it is not for sale any more, and the
 * rest of the stack stays the trade's, or goes on its way there. The last unit takes its haul with it.
 */
export function takeOffTrade(ctx: TickContext, d: DepotDressing): void {
  const items = ctx.world.services.items;
  if (items === null) return;
  const id = d.units > 1 ? items.split(d.id, 1) : d.id;
  if (id === 0) return;
  if (d.haul !== 0) {
    // The part split off a hauler's load lies free already.
    if (id === d.id) ctx.jobs.cancel(d.haul, 'taken_for_a_wound');
    return;
  }
  items.setFlag(id, ItemFlag.AtDepot, false);
  items.dropAt(id, d.tile);
}

/**
 * The depot where all the bandages and cloth of the hall lie, for the line of one whom nobody can bring them to: for sale,
 * on the way there, or taken off the trade and not fetched yet. 0 when some lie elsewhere, or there are none.
 */
export function dressingsDepot(readers: ReaderSetLike, registry: Registry): EntityId {
  if (!readers.has('13') || !readers.has('14')) return 0;
  const items = readers.of<ItemsReader>('13');
  const buildings = readers.of<BuildingsReader>('14');
  const depots = buildings.depots();
  let found = depotDressings(readers, registry)[0]?.depotId ?? 0;
  const taken = HELD | ItemFlag.Reserved | ItemFlag.AtDepot;
  for (const id of items.ofTypes(dressingTypes(registry))) {
    const rec = items.get(id);
    if (rec === undefined || (rec.flags & taken) !== 0 || rec.carriedBy !== 0) continue;
    const tile = items.tileOf(id);
    const depot = depots.find((b) => buildings.get(b)?.footprint.includes(tile) === true);
    if (depot === undefined) return 0;
    if (found === 0) found = depot;
  }
  return found;
}
