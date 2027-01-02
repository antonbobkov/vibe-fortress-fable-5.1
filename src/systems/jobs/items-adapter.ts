/**
 * 11's item seam over the real item system (T-M2-02): `algorithms/jobs-and-hauling.md`
 * § Assignment (`items.findItems(input.filter, …, 'walker', {reservable: true})`, reserve with
 * `items.setFlag(it, Reserved, true); Item[it].reservedBy = job.id`; the tool through
 * `items.findItem({tag: job.tool, category: 'tool/*' or weapon for 'ranged'}, …)`) and § Job steps
 * (`items.attachToCarrier`, `items.dropAt`, `equip`).
 *
 * It replaces {@link NO_ITEMS} (D-054) once 13 is present. The shim of D-070 (a tool counted as in
 * hand while none existed) went with T-M2-08, when the embark supplies put the picks in the wagon.
 */

import { C, ItemFlag } from '@core/components';
import type { Map3D } from '@core/map3d';
import type { EntityReader } from '@core/readers';
import type { Registry } from '@core/registry';
import type { ItemsApi } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { underWater } from '@core/wading';
import { asksForPiece, cheapestFirst, takesAnyMaterial } from '@systems/buildings/any-material';
import type { ItemsReader } from '@systems/items';
import { UNRESERVABLE } from '@systems/items/counts';
import { weightUnits } from '@systems/items/value';
import type { TickContext } from '@core/system';
import type { JobBoard } from './board';
import type { ItemSource } from './producers';
import type { ItemFilter, Tool } from './state';
import { FIND_UNITS_FIRST, JOB_HOLD_TICKS } from './constants';

/** The item filter of a tool kind: `pick` and `axe` are `tool/*` rows, `ranged` a ranged weapon. */
export function toolFilter(tool: Tool): ItemFilter {
  switch (tool) {
    case 'pick':
      return { category: 'tool/pick' };
    case 'axe':
      return { category: 'tool/axe' };
    case 'ranged':
      return { category: 'weapon/ranged' };
    case 'bucket':
      return { category: 'container/bucket' };
    default:
      return { category: `tool/${String(tool)}` };
  }
}

/**
 * `distance(a, b)`, when given, is 11's estimated distance between two tiles (§ Assignment step 2):
 * a unit input then takes more stacks than the fewest when the nearest stacks make it up in less
 * walking (T-659). `keptOut`, when given, is whether a tile lies in a cavern that is kept out of now (18), where no tool
 * is fetched.
 */
export function itemSourceOf(api: ItemsApi, reader: ItemsReader, entities: EntityReader, registry?: Registry,
  distance?: (a: TileIndex, b: TileIndex) => number, map?: Map3D, keptOut?: () => ((tile: TileIndex) => boolean) | null): ItemSource {
  /** The options of a search for a tool or ammunition. */
  const toolSearch = (below: boolean): { reservable: true; allowedTile?: (tile: TileIndex) => boolean } => {
    const shut = below ? null : keptOut?.() ?? null;
    return shut === null ? { reservable: true } : { reservable: true, allowedTile: (t) => !shut(t) };
  };
  const matchesTool = (id: EntityId, tool: Tool): boolean => {
    const it = reader.get(id);
    if (it === undefined) return false;
    const category = reader.categoryOf(it.type);
    const want = toolFilter(tool).category as string;
    return category === want || category.startsWith(`${want}/`);
  };
  /** The item id of the ammunition a launcher shoots (content: the weapon row's `launcher.ammo`). */
  const ammoOf = (launcherId: EntityId): string | null => {
    const it = reader.get(launcherId);
    const def = it === undefined ? undefined : reader.def(it.type);
    if (def === undefined || registry === undefined) return null;
    return registry.table<{ id: string; launcher?: { ammo?: string } }>('weapons').byId(def.id)?.launcher?.ammo ?? null;
  };
  const heldLauncher = (workerId: EntityId): EntityId => {
    const equip = entities.get(workerId, C.Equipment);
    const worker = entities.get(workerId, C.Worker);
    const weaponId = equip && equip.weapon !== 0 ? equip.weapon : worker && worker.toolId !== 0 ? worker.toolId : 0;
    // A channel (25) is a launcher with no ammunition: it hunts nothing.
    return weaponId !== 0 && matchesTool(weaponId, 'ranged') && (registry === undefined || ammoOf(weaponId) !== null) ? weaponId : 0;
  };
  /** The pick, axe or bucket the worker holds: its `toolId`, else a tool in the weapon slot (16 § Equipment); 0 for none. */
  const heldTool = (workerId: EntityId, tool: Tool): EntityId => {
    const held = entities.get(workerId, C.Worker)?.toolId ?? 0;
    if (held !== 0 && matchesTool(held, tool) && reader.get(held)?.carriedBy === workerId) return held;
    const weapon = entities.get(workerId, C.Equipment)?.weapon ?? 0;
    return weapon !== 0 && matchesTool(weapon, tool) && reader.get(weapon)?.carriedBy === workerId ? weapon : 0;
  };
  /** Ammunition in the quiver or carried; of the item id `kind`, or of any kind when it is null. */
  const holdsAmmo = (workerId: EntityId, kind: string | null): boolean => {
    const isAmmo = (id: EntityId): boolean => {
      const it = reader.get(id);
      // 13 § Category tree: every ammunition is filed under `ammo`.
      if (it === undefined || it.count <= 0 || reader.categoryOf(it.type) !== 'ammo') return false;
      return kind === null || reader.def(it.type)?.id === kind;
    };
    const quiver = entities.get(workerId, C.Equipment)?.quiver ?? 0;
    if (quiver !== 0 && (isAmmo(quiver) || reader.inContainer(quiver).some(isAmmo))) return true;
    return reader.carriedItems(workerId).some((id) => reader.get(id)?.carriedBy === workerId && isAmmo(id));
  };
  const freeAmmo = (kind: string | null, from: TileIndex, below: boolean): EntityId => {
    if (kind === null || registry === undefined) return 0;
    const type = registry.table('items').index(kind);
    return type <= 0 ? 0 : reader.findItem({ type }, from, 'walker', toolSearch(below));
  };
  /** The nearest free launcher that has ammunition: its own kind held by `workerId`, or a free stack. */
  const freeKit = (workerId: EntityId, from: TileIndex, below: boolean): { launcher: EntityId; ammo: EntityId } | null => {
    const excludeIds: EntityId[] = [];
    for (;;) {
      const launcher = reader.findItem({ ...toolFilter('ranged'), noArt: true, excludeIds }, from, 'walker', toolSearch(below));
      if (launcher === 0) return null;
      const kind = ammoOf(launcher);
      if (kind !== null && workerId !== 0 && holdsAmmo(workerId, kind)) return { launcher, ammo: 0 };
      const ammo = freeAmmo(kind, from, below);
      if (ammo !== 0) return { launcher, ammo };
      excludeIds.push(launcher);
    }
  };
  /** 13 § Artifacts: a job is handed an artifact only as that very item, marked by the player (melting), or as the input a stone is set in; never as its tool, which only a bearer brings (16 § Bearing an artifact). */
  const noArt = (filter: ItemFilter): ItemFilter =>
    (filter.itemId !== undefined || filter.requiredFlags !== undefined || filter.noEnchant === true ? filter : { ...filter, noArt: true });
  /** The item types a job fetches as its tool, with the ammunition of a launcher; read once. */
  let toolTypes: number[] | null = null;
  return {
    sunkItem: (filter, from) => reader.findItem(noArt(filter), from, 'walker', { reservable: true, sunk: true }),
    sunkTool: (tool, from, material) => reader.findItem(noArt(material === undefined ? toolFilter(tool) : { ...toolFilter(tool), materialId: material }), from, 'walker', { reservable: true, sunk: true }),
    sunkTools: () => {
      if (map === undefined || registry === undefined) return '';
      if (toolTypes === null) {
        toolTypes = [];
        for (let t = 1; t <= registry.table('items').size; t += 1) {
          const category = reader.categoryOf(t);
          if (['tool/pick', 'tool/axe', 'weapon/ranged', 'container/bucket', 'ammo'].includes(category)) toolTypes.push(t);
        }
      }
      return reader.ofTypes(toolTypes).filter((id) => { const at = reader.tileOf(id); return at >= 0 && underWater(map, at); }).join(',');
    },
    findItems: (filter, n, from, allowed) => reader.findItems(noArt(filter), n, from, 'walker', { reservable: true, ...(allowed === undefined ? {} : { allowedTile: allowed }) }),
    findUnits: (filter, n, from, split = true, allowed) => {
      const opts = { reservable: true, ...(allowed === undefined ? {} : { allowedTile: allowed }) };
      /** The first `limit` matches in the order `findItem` would return them one after the other, and whether that is all. */
      const matches = (limit: number): { candidates: { id: EntityId; count: number; order: number }[]; all: boolean } => {
        const ids = reader.findItems(noArt(filter), limit, from, 'walker', opts);
        const out: { id: EntityId; count: number; order: number }[] = [];
        for (const id of ids) {
          const count = reader.get(id)?.count ?? 0;
          if (count > 0) out.push({ id, count, order: out.length });
        }
        return { candidates: out, all: ids.length < limit };
      };
      // Every match, in that order. The first few decide when one of them holds the `n` units alone: then the fewest
      // stacks is one, the first such stack is taken (or the nearest stacks before it, T-659), and no match after it
      // changes that (`findItems` of fewer is the start of the same order).
      let first = matches(FIND_UNITS_FIRST);
      if (!first.all && !first.candidates.some((c) => c.count >= n)) first = matches(Number.MAX_SAFE_INTEGER);
      const candidates = first.candidates;
      // The fewest stacks, one trip each: as many as the largest stacks need (11 § Assignment step 4).
      const largest = candidates.map((c) => c.count).sort((a, b) => b - a);
      let trips = 0;
      for (let sum = 0; sum < n && trips < largest.length; trips += 1) sum += largest[trips] as number;
      if (largest.slice(0, trips).reduce((s, c) => s + c, 0) < n) return [];
      // Of those, the nearest: in search order, a stack is taken while the stacks after it can still
      // make up the rest in the trips left (T-655: a far stack of five was fetched for one bar of fuel
      // with one lying beside the furnace).
      // best[k][s]: the units of the s largest stacks from the k-th on (s < trips).
      const best: number[][] = new Array<number[]>(candidates.length + 1);
      best[candidates.length] = new Array<number>(trips).fill(0);
      const top: number[] = [];
      for (let k = candidates.length - 1; k >= 0; k -= 1) {
        if (trips > 1) {
          const c = (candidates[k] as (typeof candidates)[number]).count;
          let at = top.findIndex((x) => x < c);
          if (at < 0) at = top.length;
          top.splice(at, 0, c);
          if (top.length > trips - 1) top.pop();
        }
        const sums = [0];
        for (let s = 1; s < trips; s += 1) sums.push((sums[s - 1] as number) + (top[s - 1] ?? 0));
        best[k] = sums;
      }
      let selected: typeof candidates = [];
      let remaining = n;
      for (let k = 0; k < candidates.length && remaining > 0; k += 1) {
        const candidate = candidates[k] as (typeof candidates)[number];
        const left = remaining - candidate.count;
        const slots = trips - selected.length - 1;
        if (left > 0 && (slots <= 0 || ((best[k + 1] as number[])[slots] as number) < left)) continue;
        selected.push(candidate);
        remaining = left;
      }
      if (remaining > 0) return [];
      // T-659: more trips to the nearest stacks when they walk less in all than the fewest stacks do,
      // each trip going out from the job and back: two bars of fuel from the two single bars beside
      // the smelter, not one stack of two across the hall.
      if (distance !== undefined && selected.length < candidates.length) {
        const nearest: typeof candidates = [];
        for (let k = 0, units = 0; k < candidates.length && units < n; k += 1) {
          nearest.push(candidates[k] as (typeof candidates)[number]);
          units += (candidates[k] as (typeof candidates)[number]).count;
        }
        const walk = (set: typeof candidates): number => set.reduce((sum, c) => sum + distance(from, reader.tileOf(c.id)), 0);
        if (nearest.length > selected.length && walk(nearest) < walk(selected)) selected = nearest;
      }
      if (!split) {
        return selected.sort((a, b) => a.order - b.order).map((c) => c.id);
      }
      const out: EntityId[] = [];
      remaining = n;
      for (const candidate of selected.sort((a, b) => a.order - b.order)) {
        const take = Math.min(candidate.count, remaining);
        const id = take < candidate.count ? api.split(candidate.id, take) : candidate.id;
        if (id === 0) return [];
        out.push(id);
        remaining -= take;
      }
      return out;
    },
    foundWithin: (filter, n, units, from, area, allowed) => reader.foundWithin(noArt(filter), n, units, from, area, allowed),
    ...(registry === undefined ? {} : {
      cheapestFirst: (filter: ItemFilter) => cheapestFirst(registry, reader, filter),
      takesAny: (filter: ItemFilter) => takesAnyMaterial(registry, filter),
      asksForPiece: (filter: ItemFilter) => asksForPiece(registry, filter),
    }),
    reservableUnits: (filter) => reader.reservableUnits(filter),
    countOf: (itemId) => reader.get(itemId)?.count ?? 0,
    ...(api.placeNotices === undefined ? {} : { placeNotices: () => api.placeNotices ?? 0 }),
    findTool: (tool, from, material, below = false) => {
      // A ranged tool is a launcher with its own ammunition; ammunition is never the tool.
      if (tool === 'ranged') return freeKit(0, from, below)?.launcher ?? 0;
      const filter = noArt(material === undefined ? toolFilter(tool) : { ...toolFilter(tool), materialId: material });
      // T-1433: with every such tool carried, forbidden or reserved, no search finds one.
      if (reader.reservableUnits(filter) < 1) return 0;
      return reader.findItem(filter, from, 'walker', toolSearch(below));
    },
    findRangedKit: (workerId, from, below = false) => {
      const held = heldLauncher(workerId);
      if (held === 0) return freeKit(workerId, from, below);
      const kind = ammoOf(held);
      if (holdsAmmo(workerId, kind)) return { launcher: 0, ammo: 0 };
      const ammo = freeAmmo(kind, from, below);
      return ammo === 0 ? null : { launcher: 0, ammo };
    },
    wieldsOtherWeapon: (workerId) => {
      const weapon = entities.get(workerId, C.Equipment)?.weapon ?? 0;
      return weapon !== 0 && heldLauncher(workerId) === 0;
    },
    limitStack: (itemId, n) => {
      const count = reader.get(itemId)?.count ?? 0;
      if (count <= n) return itemId;
      const part = api.split(itemId, n);
      return part === 0 ? itemId : part;
    },
    hasTool: (workerId, tool) => {
      if (tool === 'ranged') {
        const launcher = heldLauncher(workerId);
        return launcher !== 0 && holdsAmmo(workerId, ammoOf(launcher));
      }
      return heldTool(workerId, tool) !== 0;
    },
    heldTool: (workerId, tool) => (tool === 'ranged' ? heldLauncher(workerId) : heldTool(workerId, tool)),
    reserve: (itemId, jobId) => api.reserve(itemId, jobId),
    release: (itemId) => api.release(itemId),
    reservedFor: (itemId) => {
      const it = reader.get(itemId);
      if (it === undefined || it.count <= 0) return -1;
      return (it.flags & ItemFlag.Reserved) !== 0 ? it.reservedBy : 0;
    },
    tileOf: (itemId): TileIndex => reader.tileOf(itemId),
    free: (itemId) => {
      const it = reader.get(itemId);
      return it !== undefined && it.carriedBy === 0 && (it.flags & UNRESERVABLE) === 0;
    },
    loadOf: (itemId) => {
      const it = reader.get(itemId);
      const row = it === undefined ? undefined : reader.def(it.type);
      if (it === undefined || row === undefined || (entities.get(itemId, C.Container)?.contents.length ?? 0) > 0) return Infinity;
      return weightUnits(row.weight) * it.count;
    },
    pickUp: (itemId, workerId) => api.attachToCarrier(itemId, workerId),
    dropAt: (itemId, tile) => api.dropAt(itemId, tile),
    equip: (workerId, itemId) => api.attachToCarrier(itemId, workerId),
  };
}

/** 16 § Bearing an artifact, Kept: the worker bears the item by order, so no look at tools puts it down. */
function bears(ctx: TickContext, workerId: EntityId, itemId: EntityId): boolean {
  return ctx.world.entities.get(itemId, C.Item)?.art?.bearerId === workerId;
}

/** Drops a pick or axe the worker holds on `tile` through the item API and clears what referred to it; not one it bears by order. */
function dropTool(board: JobBoard, ctx: TickContext, workerId: EntityId, itemId: EntityId, tile: TileIndex): void {
  const api = ctx.world.services.items;
  if (api === null || bears(ctx, workerId, itemId)) return;
  const equipment = ctx.world.entities.get(workerId, C.Equipment);
  if (equipment?.weapon === itemId) ctx.world.entities.add(workerId, C.Equipment, { ...equipment, weapon: 0 });
  const item = ctx.world.entities.get(itemId, C.Item);
  if (item !== undefined && (item.reservedBy !== 0 || (item.flags & ItemFlag.Reserved) !== 0)) api.release(itemId);
  api.dropAt(itemId, tile);
  if (board.workerOf(workerId).toolId === itemId) board.setWorker(workerId, { toolId: 0 });
  ctx.emit({ type: 'ToolDropped', itemId });
}

/** The item types of the `tool/pick` and `tool/axe` categories and the buckets, ascending; by registry. */
const HAND_TOOL_TYPES = new WeakMap<object, readonly number[]>();
function handToolTypes(registry: TickContext['registry'], items: ItemsReader): readonly number[] {
  let types = HAND_TOOL_TYPES.get(registry);
  if (types === undefined) {
    const out: number[] = [];
    for (let t = 1; t <= registry.table('items').size; t += 1) {
      const category = items.categoryOf(t);
      if (category === 'tool/pick' || category === 'tool/axe' || category === toolFilter('bucket').category) out.push(t);
    }
    types = out;
    HAND_TOOL_TYPES.set(registry, types);
  }
  return types;
}

function isPickOrAxe(items: ItemsReader, itemId: EntityId): boolean {
  const item = items.get(itemId);
  if (item === undefined) return false;
  const category = items.categoryOf(item.type);
  return category === 'tool/pick' || category === 'tool/axe';
}

function isBucket(items: ItemsReader, itemId: EntityId): boolean {
  const item = items.get(itemId);
  return item !== undefined && items.categoryOf(item.type) === toolFilter('bucket').category;
}

function isLauncher(items: ItemsReader, itemId: EntityId): boolean {
  const item = items.get(itemId);
  return item !== undefined && items.categoryOf(item.type) === toolFilter('ranged').category;
}

/** Drops the launcher a worker holds as its tool on `tile`, and the unowned ammunition of its kind the worker carries. */
function dropLauncherWithAmmo(board: JobBoard, ctx: TickContext, workerId: EntityId, launcherId: EntityId, tile: TileIndex): void {
  const api = ctx.world.services.items;
  if (api === null || bears(ctx, workerId, launcherId)) return;
  const items = ctx.readers.of<ItemsReader>('13');
  const launcher = items.get(launcherId);
  const carrying = board.workerOf(workerId).carrying;
  const ammo = ctx.registry.table<{ id: string; launcher?: { ammo?: string } }>('weapons').byId(items.def(launcher?.type ?? -1)?.id ?? '')?.launcher?.ammo;
  dropTool(board, ctx, workerId, launcherId, tile);
  for (const itemId of ammo === undefined ? [] : items.carriedItems(workerId)) {
    const it = items.get(itemId);
    if (it === undefined || it.carriedBy !== workerId || itemId === carrying || (it.flags & ItemFlag.Owned) !== 0) continue;
    if (items.def(it.type)?.id !== ammo) continue;
    if (it.reservedBy !== 0 || (it.flags & ItemFlag.Reserved) !== 0) api.release(itemId);
    api.dropAt(itemId, tile);
  }
}

/**
 * 11 § Assignment: a worker holds one tool. A worker that is about to equip another tool first
 * puts the pick, axe or launcher it holds down on its own tile (the tile it stands on); a launcher
 * goes with the unowned ammunition of its kind the worker carries.
 */
export function dropHeldToolBeforeEquip(board: JobBoard, ctx: TickContext, workerId: EntityId): void {
  if (!ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13');
  const held = board.workerOf(workerId).toolId;
  if (held === 0 || items.get(held)?.carriedBy !== workerId) return;
  const tile = board.workerTile(workerId);
  if (tile < 0) return;
  if (isLauncher(items, held)) dropLauncherWithAmmo(board, ctx, workerId, held, tile);
  else if (isPickOrAxe(items, held)) dropTool(board, ctx, workerId, held, tile);
}

/**
 * 11 § Assignment: a worker carries no pick or axe it does not hold (its `toolId`, its `Equipment`, or the item it hauls), and
 * a bucket only while the job in its hands needs one (T-1801: five of a hall's five went about on five dwarves' backs for good).
 */
export function dropStrandedTools(board: JobBoard, ctx: TickContext): void {
  if (ctx.world.services.items === null || !ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13');
  // T-1433: only a worker who carries a pick, an axe or a bucket can carry one it does not hold; the carriers are read from those
  // tools, not from every worker's carried items each tick.
  const holders = new Set<EntityId>();
  for (const itemId of items.ofTypes(handToolTypes(ctx.registry, items))) {
    const carrier = items.get(itemId)?.carriedBy ?? 0;
    if (carrier !== 0) holders.add(carrier);
  }
  if (holders.size === 0) return;
  for (const id of board.workers()) {
    if (!holders.has(id)) continue;
    const carried = items.carriedItems(id);
    if (carried.length === 0) continue;
    const worker = board.workerOf(id);
    const equipment = ctx.world.entities.get(id, C.Equipment);
    const worn = equipment === undefined ? [] : [equipment.weapon, equipment.shield, equipment.quiver,
      ...Object.values(equipment.armor), ...Object.values(equipment.clothing)];
    const tile = board.workerTile(id);
    if (tile < 0) continue;
    const job = board.jobs.get(worker.jobId);
    for (const itemId of carried) {
      if (itemId === worker.carrying || worn.includes(itemId) || (job !== undefined && board.armful(job).some((o) => o.target.ref === itemId))) continue;
      const bucket = isBucket(items, itemId);
      if (itemId === worker.toolId ? !bucket || board.jobs.get(worker.jobId)?.tool === 'bucket' : !bucket && !isPickOrAxe(items, itemId)) continue;
      dropTool(board, ctx, id, itemId, tile);
    }
  }
}

/**
 * 16 § Bearing an artifact: a bearer works with the pick, axe or launcher it bears. Another of the kind,
 * fetched for a job that asked for its metal (03's wardstone), it puts down when no such job is in hand.
 */
export function dropSpareTools(board: JobBoard, ctx: TickContext): void {
  if (ctx.world.services.items === null || !ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13');
  for (const id of board.workers()) {
    const { toolId, jobId } = board.workerOf(id);
    if (toolId === 0) continue;
    const borne = items.get(ctx.world.entities.get(id, C.Equipment)?.weapon ?? 0);
    const tool = items.get(toolId);
    if (borne?.art?.bearerId !== id || tool === undefined || tool.carriedBy !== id || items.categoryOf(tool.type) !== items.categoryOf(borne.type)) continue;
    const tile = board.workerTile(id);
    if (tile < 0 || (jobId !== 0 && board.jobs.get(jobId)?.data['toolMaterial'] !== undefined)) continue;
    if (isLauncher(items, toolId)) dropLauncherWithAmmo(board, ctx, id, toolId, tile);
    else dropTool(board, ctx, id, toolId, tile);
  }
}

/**
 * 11 § Assignment step 5: a worker whose weapon slot holds a weapon that is not a launcher cannot
 * loose the launcher it holds as its tool (a hunter who joined a squad and claimed an axe). It drops
 * that launcher, and the unowned ammunition of the launcher's kind it carries, on its own tile.
 */
export function dropUnusableLaunchers(board: JobBoard, ctx: TickContext): void {
  if (ctx.world.services.items === null || !ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13');
  for (const id of board.workers()) {
    const worker = board.workerOf(id);
    if (worker.toolId === 0 || board.items.wieldsOtherWeapon?.(id) !== true) continue;
    if (items.get(worker.toolId)?.carriedBy !== id || !isLauncher(items, worker.toolId)) continue;
    const tile = board.workerTile(id);
    if (tile < 0) continue;
    dropLauncherWithAmmo(board, ctx, id, worker.toolId, tile);
  }
}

/**
 * 11 § Assignment, *Whose tool it is* (T-1848): whether the labor of the pick or axe a worker holds is off for it, so that the
 * tool goes to another: a pick is mining's and an axe is woodcutting's, whatever its other labors. A soldier who fights
 * with the tool gives it up only with both labors off, and nobody lays down the tool of the job in his hands.
 */
function toolLaborOff(board: JobBoard, ctx: TickContext, items: ItemsReader, workerId: EntityId, itemId: EntityId): boolean {
  const pick = items.categoryOf(items.get(itemId)?.type ?? 0) === 'tool/pick';
  if (board.laborEnabled(workerId, board.laborOf(pick ? 'mining' : 'woodcutting'))) return false;
  if (board.jobs.get(board.workerOf(workerId).jobId)?.tool === (pick ? 'pick' : 'axe')) return false;
  return !fightsWith(ctx, workerId, itemId) || !board.laborEnabled(workerId, board.laborOf(pick ? 'woodcutting' : 'mining'));
}

/** A squad member whose weapon slot is empty, or holds the tool, fights with the tool (16 § Equipment). */
function fightsWith(ctx: TickContext, workerId: EntityId, itemId: EntityId): boolean {
  const weapon = ctx.world.entities.get(workerId, C.Equipment)?.weapon ?? 0;
  return ctx.world.entities.has(workerId, C.Soldier) && (weapon === 0 || weapon === itemId);
}

/**
 * 11 § Assignment: a worker keeps its pick or axe until the tool's labor is off for it ({@link toolLaborOff}) and it passes a
 * stockpile; a worker that passes none puts it down after `JOB_HOLD_TICKS` ({@link dropToolsOfTheUnable}).
 */
export function dropUnusedTools(board: JobBoard, ctx: TickContext): void {
  const api = ctx.world.services.items;
  if (api === null || !ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13');
  for (const id of board.workers()) {
    const held = board.workerOf(id).toolId;
    if (held === 0 || items.get(held)?.carriedBy !== id || !isPickOrAxe(items, held) || !toolLaborOff(board, ctx, items, id, held)) continue;
    const tile = board.workerTile(id);
    if (tile < 0 || items.stockpileAt(tile) === 0) continue;
    dropTool(board, ctx, id, held, tile);
  }
}

/**
 * 11 § Assignment, a tool held from the fortress (T-661): a pick, axe or launcher held by a worker that
 * cannot use it comes back to the fortress once that has lasted `JOB_HOLD_TICKS`. The worker cannot use
 * it while it is down or a patient (17: in a hospital bed, or waiting for one), nor once it is maimed ({@link JobBoard.maimed}). A soldier keeps its tool:
 * duty is not counted (a squad goes on and off duty, and a tool put down at every shift came and went
 * between the barracks and the trees), and a squad member whose weapon slot is empty fights with it. The
 * same goes for a pick or axe whose labor is off for its holder ({@link toolLaborOff}). The
 * tool is put down on the worker's tile as ordinary stock (`ToolDropped`), so a `no_tool` job retries, a
 * worker with the labor fetches it, and the holder takes up one again when it is back. The count starts on
 * the first jobs tick that sees the worker unable and ends when it is able again. An artifact the worker
 * bears by order stays in its hands through all of it (16 § Bearing an artifact, Kept).
 */
export function dropToolsOfTheUnable(board: JobBoard, ctx: TickContext): void {
  const away = board.toolAway;
  if (ctx.world.services.items === null || !ctx.readers.has('13')) return;
  const items = ctx.readers.of<ItemsReader>('13');
  const health = ctx.readers.has('17') ? ctx.readers.of<{ isPatient(id: EntityId): boolean }>('17') : null;
  const seen = new Set<EntityId>();
  for (const id of board.workers()) {
    const held = board.workerOf(id).toolId;
    if (held === 0 || items.get(held)?.carriedBy !== id || bears(ctx, id, held)) continue;
    const launcher = isLauncher(items, held);
    if (!launcher && !isPickOrAxe(items, held)) continue;
    const unable = !fightsWith(ctx, id, held) && ((!launcher && toolLaborOff(board, ctx, items, id, held)) || board.isDown(id) || health?.isPatient(id) === true || board.maimed(id));
    if (!unable) continue;
    seen.add(id);
    const since = away.get(id);
    if (since === undefined) {
      away.set(id, board.now);
      continue;
    }
    if (board.now - since < JOB_HOLD_TICKS) continue;
    const tile = board.workerTile(id);
    if (tile < 0) continue;
    away.delete(id);
    seen.delete(id);
    if (launcher) dropLauncherWithAmmo(board, ctx, id, held, tile);
    else dropTool(board, ctx, id, held, tile);
  }
  for (const id of Array.from(away.keys())) if (!seen.has(id)) away.delete(id);
}
