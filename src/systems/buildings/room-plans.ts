/**
 * 14 § Zones, A room in one order: a room planned over rock that is still to be cut. The plan holds
 * the room's tiles, the tiles marked for it (its way in included) and the furniture that is to stand
 * in it. Each piece is placed as an ordinary planned building as soon as its tile is cut; when none of
 * the marked tiles waits to be dug any more, the zone stands on what was cut and the plan is gone.
 *
 * The plan reads the tiles as they are and keeps no copy of them: a mark the player takes away, a cave
 * the dig opens or a zone made by hand on a tile simply leaves the room smaller.
 */
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN } from '@core/constants';
import { Designation, TileKind, type Map3D } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TerrainApi } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import type { BuildingStore } from './build';
import { ROOM_PLAN_MAX_PIECES, ROOM_PLAN_MAX_TILES } from './constants';
import type { ZoneStore } from './zones';

export interface RoomPlanPiece {
  /** `buildings` table id (`bed`, `door`). */
  buildingType: string;
  origin: TileIndex;
  readonly orientation: number;
  /** The planned building it became; absent until its tile is cut. It is placed once: one the player cancels stays gone. */
  buildingId?: EntityId;
}

export interface RoomPlan {
  /** Its lowest room tile: plans never share a tile, so no two have the same. */
  readonly id: TileIndex;
  readonly zoneType: string;
  /** The tiles of the zone to be, ascending. */
  readonly tiles: TileIndex[];
  /** Every tile the order marked for digging, the way in included, ascending. */
  readonly digs: TileIndex[];
  readonly pieces: RoomPlanPiece[];
  readonly priority: number;
}

export interface RoomPlansHost {
  readonly map: Map3D;
  readonly zones: ZoneStore;
  readonly buildings: BuildingStore;
  readonly terrain: () => TerrainApi;
  emit(event: GameEvent): void;
}

export class RoomPlans {
  /** Ascending id. */
  readonly list: RoomPlan[] = [];

  constructor(private readonly host: RoomPlansHost) {}

  get(id: TileIndex): RoomPlan | undefined {
    return this.list.find((plan) => plan.id === id);
  }

  /** The plan a tile belongs to: its room, its way in or a piece of it. */
  at(tile: TileIndex): RoomPlan | undefined {
    return this.list.find((plan) => plan.tiles.includes(tile) || plan.digs.includes(tile) || plan.pieces.some((p) => p.origin === tile));
  }

  /** Whether a tile still waits to be dug for a plan. */
  private waits(tile: TileIndex): boolean {
    return this.host.map.designationAt(tile) === Designation.Dig;
  }

  /** The tiles of a plan that still wait to be dug. */
  waiting(plan: RoomPlan): number {
    return plan.digs.reduce((n, t) => n + (this.waits(t) ? 1 : 0), 0);
  }

  private tilesOf(raw: unknown, most: number): TileIndex[] | null {
    if (!Array.isArray(raw) || raw.length > most) return null;
    const out = new Set<TileIndex>();
    for (const t of raw as unknown[]) {
      if (typeof t !== 'number' || !Number.isInteger(t) || !this.host.map.validIndex(t)) return null;
      out.add(t);
    }
    return Array.from(out).sort((a, b) => a - b);
  }

  /** `PlanRoom { zoneType, tiles, digs, pieces, priority? }`: refused whole, or the plan stands. */
  plan(cmd: Command): CommandResult {
    const { map, zones, buildings } = this.host;
    const type = typeof cmd['zoneType'] === 'string' ? zones.typeOf(cmd['zoneType']) : 0;
    if (type === 0) return reject('not_found');
    const tiles = this.tilesOf(cmd['tiles'], ROOM_PLAN_MAX_TILES);
    const digs = this.tilesOf(cmd['digs'] ?? [], ROOM_PLAN_MAX_TILES);
    if (tiles === null || digs === null || tiles.length === 0) return reject('out_of_bounds');
    const priority = cmd['priority'] ?? PRIORITY_DEFAULT;
    if (typeof priority !== 'number' || !Number.isInteger(priority) || priority < PRIORITY_MIN || priority > PRIORITY_MAX) return reject('out_of_range');
    const raw = cmd['pieces'] ?? [];
    if (!Array.isArray(raw) || raw.length > ROOM_PLAN_MAX_PIECES) return reject('out_of_range');
    const pieces: RoomPlanPiece[] = [];
    for (const p of raw as unknown[]) {
      if (typeof p !== 'object' || p === null) return reject('not_found');
      const { buildingType, origin, orientation = 0 } = p as { buildingType?: unknown; origin?: unknown; orientation?: unknown };
      if (typeof buildingType !== 'string' || buildings.typeOf(buildingType) === 0 || buildings.row(buildings.typeOf(buildingType)).category !== 'furniture') return reject('not_found');
      if (typeof origin !== 'number' || !map.validIndex(origin)) return reject('out_of_bounds');
      if (typeof orientation !== 'number' || !Number.isInteger(orientation) || orientation < 0 || orientation > 3) return reject('out_of_range');
      pieces.push({ buildingType, origin, orientation });
    }
    // Every tile is cut already and may bear the zone, or it is marked and will be.
    for (const t of tiles) if (!this.waits(t) && !zones.qualifies(type, t)) return reject('bad_zone_tiles');
    for (const t of digs) if (!this.waits(t)) return reject('bad_zone_tiles');
    for (const t of tiles) if (zones.zoneAt.has(t)) return reject('overlap');
    for (const t of [...tiles, ...digs, ...pieces.map((p) => p.origin)]) if (this.at(t) !== undefined) return reject('overlap');
    const plan: RoomPlan = { id: tiles[0] as TileIndex, zoneType: cmd['zoneType'] as string, tiles, digs, pieces, priority };
    this.list.push(plan);
    this.list.sort((a, b) => a.id - b.id);
    this.advance(plan);
    return OK;
  }

  /** `CancelRoomPlan { planId }`: the marks not dug yet and the furniture not built yet go; what is cut stays cut. */
  cancel(cmd: Command): CommandResult {
    const plan = typeof cmd['planId'] === 'number' ? this.get(cmd['planId']) : undefined;
    if (plan === undefined) return reject('not_found');
    this.list.splice(this.list.indexOf(plan), 1);
    const terrain = this.host.terrain();
    for (const t of plan.digs) if (this.waits(t)) terrain.clearDesignation?.(t);
    for (const { buildingId } of plan.pieces) {
      if (buildingId !== undefined && this.host.buildings.get(buildingId) !== undefined) this.host.buildings.cancel({ type: 'CancelBuilding', buildingId });
    }
    return OK;
  }

  /**
   * `ChangePlannedBeds { from, to, count }` (§ Zones, Another kind of bed): of the beds planned as `from`, up to `count`
   * become `to`: first those that wait for a bed, by id, then those of rooms not cut yet. One that a dwarf is at, and one
   * planned with a piece of its own, stay as they are.
   */
  changeBeds(cmd: Command, jobs: Pick<JobsReader, 'byKey'> | null): CommandResult {
    const { buildings } = this.host;
    const [from, to, count] = [cmd['from'], cmd['to'], cmd['count']];
    const bed = (type: unknown): type is string => typeof type === 'string' && buildings.typeOf(type) !== 0 && buildings.row(buildings.typeOf(type)).tags.includes('sleep');
    if (!bed(from) || !bed(to) || from === to) return reject('not_found');
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) return reject('out_of_range');
    const waiting = buildings.byType(from).filter((id) => {
      const b = buildings.get(id);
      const job = jobs?.byKey(`build:${id}`);
      return b?.state === 'planned' && b.settings['pieceId'] === undefined && (job === undefined || job.workerId === 0);
    });
    let left = count;
    for (const id of waiting.slice(0, count)) {
      const b = buildings.get(id);
      if (b === undefined) continue;
      const { origin, orientation } = b;
      const priority = b.settings['priority'] ?? PRIORITY_DEFAULT;
      const piece = this.list.flatMap((plan) => plan.pieces).find((p) => p.buildingId === id);
      buildings.cancel({ type: 'CancelBuilding', buildingId: id });
      buildings.place({ type: 'PlaceBuilding', buildingType: to, origin, orientation, materialChoice: 0, priority }, (now) => {
        if (piece !== undefined) { piece.buildingType = to; piece.buildingId = now; }
      });
      left -= 1;
    }
    for (const piece of this.list.flatMap((plan) => plan.pieces)) {
      if (left === 0) break;
      if (piece.buildingId !== undefined || piece.buildingType !== from) continue;
      piece.buildingType = to;
      left -= 1;
    }
    return left === count ? reject('precondition_failed') : OK;
  }

  /** 14's tick: every plan takes what was cut since. */
  tick(): void {
    for (const plan of this.list.slice()) this.advance(plan);
  }

  private place(plan: RoomPlan, piece: RoomPlanPiece, origin: TileIndex): boolean {
    const { buildingType, orientation } = piece;
    return this.host.buildings.place({ type: 'PlaceBuilding', buildingType, origin, orientation, materialChoice: 0, priority: plan.priority }, (id) => {
      piece.origin = origin;
      piece.buildingId = id;
    }).ok;
  }

  private advance(plan: RoomPlan): void {
    const { map, zones } = this.host;
    for (const piece of plan.pieces) if (piece.buildingId === undefined && !this.waits(piece.origin)) this.place(plan, piece, piece.origin);
    if (plan.digs.some((t) => this.waits(t))) return;
    const type = zones.typeOf(plan.zoneType);
    // A floor cut on this very tick may not be walked by 22's grid yet: the zone waits a tick for it.
    if (plan.tiles.some((t) => map.kindAt(t) === TileKind.Floor && map.fluidLevelAt(t) === 0 && !zones.qualifies(type, t) && !zones.zoneAt.has(t))) return;

    this.list.splice(this.list.indexOf(plan), 1);
    const cut = plan.tiles.filter((t) => zones.qualifies(type, t) && !zones.zoneAt.has(t));
    let zoneId = 0;
    if (cut.length > 0) zones.create({ type: 'CreateZone', zoneType: plan.zoneType, tiles: cut }, (id) => { zoneId = id; });
    // Rock with no mark left is the player's own word (or a wet or warm wall's, which has its line): nothing more is said.
    const world = plan.tiles.some((t) => !zones.qualifies(type, t) && !solid(map, t));
    let missed = zoneId === 0 && (cut.length > 0 || world) ? 'room' : '';
    if (zoneId !== 0) {
      const way = plan.pieces.find((p) => !plan.tiles.includes(p.origin))?.origin ?? plan.digs.find((t) => !plan.tiles.includes(t)) ?? cut[0] as TileIndex;
      const far = cut.slice().sort((a, b) => distance(map, b, way) - distance(map, a, way) || a - b);
      for (const piece of plan.pieces) {
        if (piece.buildingId !== undefined) continue;
        if (plan.tiles.includes(piece.origin)) {
          if (!far.some((t) => this.place(plan, piece, t))) missed = 'piece';
        } else if (!solid(map, piece.origin) && map.buildingAtTile(piece.origin) === 0) missed = missed === '' ? 'door' : missed;
      }
    }
    if (missed !== '') this.host.emit({ type: 'RoomPlanShort', zoneId, zoneType: plan.zoneType, tile: cut[0] ?? plan.id, missed });
  }

  serialize(): { roomPlans?: RoomPlan[] } {
    return this.list.length === 0 ? {} : { roomPlans: this.list.map(copy) };
  }

  deserialize(plans: readonly RoomPlan[] | undefined): void {
    this.list.splice(0, this.list.length, ...(plans ?? []).map(copy));
  }
}

function copy(plan: RoomPlan): RoomPlan {
  return { ...plan, tiles: plan.tiles.slice(), digs: plan.digs.slice(), pieces: plan.pieces.map((p) => ({ ...p })) };
}

/** Rock as it was: nobody dug it. */
function solid(map: Map3D, tile: TileIndex): boolean {
  const kind = map.kindAt(tile);
  return kind === TileKind.Wall || kind === TileKind.Boulder || kind === TileKind.Fortification;
}

function distance(map: Map3D, a: TileIndex, b: TileIndex): number {
  return Math.abs(map.xOf(a) - map.xOf(b)) + Math.abs(map.yOf(a) - map.yOf(b));
}
