/**
 * Rooms: `02-systems/14-buildings-and-rooms.md` § Rooms and quality, § Ownership, and
 * `04-implementation/algorithms/economy.md` § Room quality (14, on dirty rooms and daily):
 *
 * ```
 * scoreRoom(zone):
 *   for t in tiles: score += Constructed && !paved(t) ? constructedFloorValue(m) : Engraved ? 3 + engravingQuality(t)
 *                           : Smoothed ? 3 : class(m)=='stone' ? 1 : 0
 *   border = tiles' 8-neighbors not in tiles (same z); enclosed = every border tile is Wall/Fortification
 *            or has a door/hatch building
 *   for b in border: if kind[b]==Wall: score += Engraved ? 2 + engravingQuality(b)/2 : Smoothed ? 2 : 0
 *   for bld in buildings within tiles: if bld.itemId and quality(item) > 0: score += value(item)/10
 *                                      else if bld.type.roomValue is number: score += it
 *   score += min(tiles.length, ROOM_SIZE_CAP)
 *   if enclosed: score = score * ENCLOSED_PERCENT / 100
 *   tier = score < 20 ? 0 : < 60 ? 1 : < 150 ? 2 : < 400 ? 3 : < 1000 ? 4 : 5
 *   requirementsMet per zone type (bed; table+adjacent chair; hearth inside; bed+chest; coffin; rune circle)
 *   if tier changed: emit RoomQualityChanged
 * ```
 *
 * A statue's linked item counts twice (`buildings-and-furniture.md`: "item × 2"). The worked
 * examples of `buildings-and-furniture.md` count only the cardinal border walls; the rule's
 * 8-neighbourhood is implemented, which leaves every example's tier unchanged (D-075).
 */

import { C, type Building, type Room, type Zone } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import type { EntityId, RoomTier, TileIndex } from '@core/types';
import type { BuildingStore } from './build';
import { QUALITY_TIER_COUNT } from '@core/constants';
import { ENCLOSED_PERCENT, HEARTH_HALL_SIDE, ROOM_SIZE_CAP } from './constants';
import { lowerBound, sortedInsert } from './state';
import type { ZoneStore } from './zones';
import { onRuleHolds } from './constructions';

/** The room types of 14 § Concepts (the zone types whose `room` column is yes). */
export const ROOM_TYPES: readonly string[] = Object.freeze(['bedroom', 'dining_hall', 'hearth_hall', 'hospital', 'barracks', 'tomb', 'sanctum']);

/** 14 § Ownership: "titled dwarves first (Thane, then Warden, Broker, Chief Medic)". */
const TITLE_ORDER: readonly string[] = Object.freeze(['thane', 'warden', 'broker', 'chief_medic']);

interface MaterialRow {
  readonly id: string;
  readonly class: string;
  readonly value: number;
}

interface TierRow {
  readonly tier: number;
  readonly id: string;
  readonly score: number;
}

export interface RoomHost {
  readonly map: Map3D;
  readonly entities: EntityStore;
  readonly registry: Registry;
  readonly zones: ZoneStore;
  readonly buildings: BuildingStore;
  emit(event: GameEvent): void;
  /** 13's `value(item)`. */
  itemValue(id: EntityId): number;
  /** The item's quality tier 0 … 5 (0 poor). */
  itemQuality(id: EntityId): number;
  /** 03's engraving quality on a tile (0 when none). */
  engravingQuality(i: TileIndex): number;
  /** 15's mood of a dwarf; the stub is 55 until 15 exists (T-M2-07). */
  mood(dwarfId: EntityId): number;
  /** The value multiplier (thousandths) of a bar, for metal floors ("metal blocks value(bar)/5"). */
  barMult(): number;
  /** 04's `inFall`: a running fall or its spray fills the tile. */
  inFall?(i: TileIndex): boolean;
  /** 03's `isBalcony`: a cavern's air over a drop, no way in. */
  isBalcony?(i: TileIndex): boolean;
  /** 10's saved walking or sleeping bed hold. */
  sleepingBedHolder?(bedId: EntityId): EntityId;
}

/** A room's computed facts. */
export interface RoomScore {
  readonly score: number;
  readonly tier: RoomTier;
  readonly enclosed: boolean;
  readonly requirementsMet: boolean;
  /** The parts of the score, for the zone › room inspector. */
  readonly parts: { readonly tiles: number; readonly walls: number; readonly furniture: number; readonly size: number };
}

/** Read-only facts for the room inspector; never stored in a Room component. */
export interface RoomDiagnostics {
  readonly openBorder: readonly TileIndex[];
  /** Those of them that are a way out only over a corner, where a wall fits and no door does. */
  readonly corners: readonly TileIndex[];
  /** Border tiles that are a cavern's air over a drop: they close the room, and one sees out of it. */
  readonly view: number;
  readonly missing: readonly ('bed' | 'table_chair' | 'hearth' | 'chest' | 'coffin' | 'rune_circle')[];
  /** Smoothed, unengraved floor tiles inside and wall tiles on the border that a dwarf can get at: engraving's room. */
  readonly plainSmoothed: number;
  /** Those tiles, in the order counted (T-1794: the Thane's wish says which are not marked to be engraved). */
  readonly plainTiles: readonly TileIndex[];
  /** Engraved floor tiles inside and wall tiles on the border. */
  readonly engraved: number;
  /** The most engraving them all could add, before the enclosure multiplier (a masterwork on each). */
  readonly engraveMax: number;
  /** Natural stone floor tiles inside and wall tiles on the border that a dwarf can get at, not yet smoothed. */
  readonly rough: number;
  /** What smoothing them all adds, before the enclosure multiplier. */
  readonly smoothGain: number;
}

/** What a larger zone would bring a room ({@link RoomStore.growth}). */
export interface RoomGrowth {
  /** The tiles it can grow by before `ROOM_SIZE_CAP` stops counting them. */
  readonly tiles: number;
  /** What zoning the open floor around it adds to the score, walls, furniture and enclosure with it; 0 when there is none to zone. */
  readonly gain: number;
}

/** The floor {@link RoomStore.growth} looks over at most: more is no room but the hall's passages. */
const GROWTH_TILES_MAX = 80;

export class RoomStore {
  readonly host: RoomHost;
  /** `BuildingsState.dirtyRooms`: zone ids whose room waits for a recompute, ascending. */
  readonly dirty: EntityId[] = [];
  private readonly materials: (MaterialRow | undefined)[] = [];
  /** Lower score bound of tiers 1 … 5 (`roomTiers.json`, from `buildings-and-furniture.md`). */
  private readonly bounds: number[];

  constructor(host: RoomHost) {
    this.host = host;
    const mats = host.registry.table<MaterialRow>('materials');
    for (let m = 1; m <= mats.size; m += 1) this.materials[m] = mats.byIndex(m);
    const tiers = host.registry.table<TierRow & { id: string }>('roomTiers');
    const rows: TierRow[] = [];
    for (let t = 1; t <= tiers.size; t += 1) rows.push(tiers.byIndex(t) as TierRow);
    rows.sort((a, b) => a.tier - b.tier);
    this.bounds = rows.filter((r) => r.tier > 0).map((r) => r.score);
  }

  private get map(): Map3D {
    return this.host.map;
  }

  isRoomType(typeId: string): boolean {
    return ROOM_TYPES.includes(typeId);
  }

  /**
   * The room entity of each zone (the first in entity order), kept while no `Room` is written; and each owner's
   * bedroom (the first in zone order), kept while no `Room` and no `Zone` is written. Derived, never saved.
   */
  private roomsByZone: { readonly rooms: number; readonly byZone: Map<EntityId, EntityId> } | null = null;
  private bedrooms: { readonly rooms: number; readonly zones: number; readonly byOwner: Map<EntityId, EntityId> } | null = null;

  /** The room entity of a zone, or 0. */
  roomOf(zoneId: EntityId): EntityId {
    const e = this.host.entities;
    const rooms = e.revision(C.Room);
    if (this.roomsByZone === null || this.roomsByZone.rooms !== rooms) {
      const byZone = new Map<EntityId, EntityId>();
      for (const id of e.with(C.Room)) {
        const zone = (e.get(id, C.Room) as Room).zoneId;
        if (!byZone.has(zone)) byZone.set(zone, id);
      }
      this.roomsByZone = { rooms, byZone };
    }
    return this.roomsByZone.byZone.get(zoneId) ?? 0;
  }

  room(zoneId: EntityId): Room | undefined {
    const id = this.roomOf(zoneId);
    return id === 0 ? undefined : this.host.entities.get(id, C.Room);
  }

  /** T-1435: every room's zone id, ascending, kept while no `Room` is written. Derived, never saved. */
  private zonesOfRooms: { readonly rooms: number; readonly ids: readonly EntityId[] } | null = null;

  /** Every room's zone id, ascending (a fresh array). */
  roomZones(): EntityId[] {
    const e = this.host.entities;
    const rooms = e.revision(C.Room);
    if (this.zonesOfRooms === null || this.zonesOfRooms.rooms !== rooms) {
      const ids = e.with(C.Room).map((id) => (e.get(id, C.Room) as Room).zoneId).sort((a, b) => a - b);
      this.zonesOfRooms = { rooms, ids };
    }
    return this.zonesOfRooms.ids.slice();
  }

  tierOf(score: number): RoomTier {
    let tier = 0;
    for (let k = 0; k < this.bounds.length; k += 1) if (score >= (this.bounds[k] as number)) tier = k + 1;
    return tier as RoomTier;
  }

  // ---------- dirty tracking ----------

  markDirty(zoneId: EntityId): void {
    sortedInsert(this.dirty, zoneId);
  }

  /** Tiles changed (a building, a smoothing, an engraving): every room on them or bordering them is dirty. */
  markTiles(tiles: readonly TileIndex[]): void {
    const zones = this.host.zones;
    if (zones.zoneAt.size === 0) return;
    if (tiles.length > zones.zoneAt.size) {
      this.markZonesBeside(new Set(tiles));
      return;
    }
    for (const t of tiles) {
      if (!this.map.validIndex(t)) continue;
      const z = this.map.zOf(t);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const n = dx === 0 && dy === 0 ? t : this.map.offset(t, dx, dy, 0);
          if (n < 0 || this.map.zOf(n) !== z) continue;
          // A meeting area (the only zone that shares a tile) is no room: `zoneAt` is enough.
          const zone = zones.zoneAt.get(n);
          if (zone !== undefined && this.isRoomType(zones.typeIdOf(zone))) this.markDirty(zone);
        }
      }
    }
  }

  /** {@link markTiles} asked from the zones' side, for more changed tiles than the zones have: a rain wets the whole land at once. */
  private markZonesBeside(changed: ReadonlySet<TileIndex>): void {
    const { zones } = this.host;
    const seen = new Set<EntityId>();
    for (const [n, zone] of zones.zoneAt) {
      if (seen.has(zone) || !(changed.has(n) || this.map.neighbors8(n).some((t) => t >= 0 && changed.has(t)))) continue;
      seen.add(zone);
      if (this.isRoomType(zones.typeIdOf(zone))) this.markDirty(zone);
    }
  }

  markAll(): void {
    for (const zone of this.roomZones()) this.markDirty(zone);
  }

  /** `ZoneChanged`: a room zone gets its `Room` (kind `room`), loses it when removed, and is dirty. */
  onZoneChanged(zoneId: EntityId, typeId: string, change: string): void {
    if (!this.isRoomType(typeId)) return;
    const existing = this.roomOf(zoneId);
    if (change === 'removed') {
      if (existing !== 0) this.host.entities.destroy(existing);
      const at = lowerBound(this.dirty, zoneId);
      if (this.dirty[at] === zoneId) this.dirty.splice(at, 1);
      return;
    }
    if (existing === 0) {
      const id = this.host.entities.create('room');
      this.host.entities.add(id, C.Room, { zoneId, score: 0, tier: 0, ownerId: 0, enclosed: false, requirementsMet: false });
    }
    this.markDirty(zoneId);
  }

  /** Recompute every dirty room; `RoomQualityChanged { zoneId, tier }` when a tier changes. */
  recompute(): void {
    const entities = this.host.entities;
    for (const zoneId of this.dirty.splice(0)) {
      const zone = this.host.zones.zone(zoneId);
      const roomId = this.roomOf(zoneId);
      if (zone === undefined || roomId === 0) continue;
      const room = entities.get(roomId, C.Room) as Room;
      const s = this.score(zone.tiles, this.host.zones.typeIdOf(zoneId));
      entities.add(roomId, C.Room, { ...room, score: s.score, tier: s.tier, enclosed: s.enclosed, requirementsMet: s.requirementsMet });
      if (s.tier !== room.tier) this.host.emit({ type: 'RoomQualityChanged', zoneId, tier: s.tier });
    }
  }

  // ---------- scoring ----------

  /**
   * An open border tile that touches the room at a corner only, with the border closed on both sides of
   * the corner: free floor, where a wall can stand, and with no two walls across it for a door.
   */
  private cornerGap(tile: TileIndex, inside: ReadonlySet<TileIndex>, open: ReadonlySet<TileIndex>): boolean {
    const map = this.map;
    if (!onRuleHolds(map, 'floor', tile) || onRuleHolds(map, 'floor_between_walls', tile) || map.buildingAtTile(tile) !== 0) return false;
    if (([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dy]) => inside.has(map.offset(tile, dx, dy, 0)))) return false;
    return ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).every(([dx, dy]) =>
      !inside.has(map.offset(tile, dx, dy, 0)) || !(open.has(map.offset(tile, dx, 0, 0)) || open.has(map.offset(tile, 0, dy, 0))));
  }

  /** U-07 M9: the same border and built-furniture requirements used by scoring. */
  diagnostics(tiles: readonly TileIndex[], typeId: string): RoomDiagnostics {
    const inside = new Set(tiles);
    const border = new Set<TileIndex>();
    for (const t of tiles) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const n = this.map.offset(t, dx, dy, 0);
      if (n >= 0 && !inside.has(n)) border.add(n);
    }
    let view = 0;
    const openBorder = Array.from(border).sort((a, b) => a - b).filter((tile) => {
      const kind = this.map.kindAt(tile);
      if (kind === TileKind.Wall || kind === TileKind.Fortification) return false;
      const b = this.host.buildings.get(this.map.buildingAtTile(tile));
      const tags = b === undefined ? [] : this.host.buildings.row(b.type).tags;
      if (this.host.inFall?.(tile) === true) return false;
      if (this.host.isBalcony?.(tile) === true) {
        view += 1;
        return false;
      }
      return b?.state !== 'built' || !(tags.includes('door') || tags.includes('hatch'));
    });
    const surface = { plainTiles: [] as TileIndex[], plainSmoothed: 0, engraved: 0, engraveMax: 0, rough: 0, smoothGain: 0 };
    // A floor is worked from its own tile, a wall from one beside it (03): the stone under a hearth or a statue, and
    // a corner behind a chest, cannot be smoothed, and count only when they are engraved already.
    const walkable = (t: TileIndex): boolean => this.host.buildings.host.walkable(t);
    for (const t of tiles) this.countSurface(t, true, surface, walkable(t));
    for (const b of border) if (this.map.kindAt(b) === TileKind.Wall) this.countSurface(b, false, surface, this.map.neighbors8(b).some(walkable));
    const within = this.buildingsWithin(tiles);
    const missing: RoomDiagnostics['missing'][number][] = [];
    if ((typeId === 'bedroom' || typeId === 'hospital') && this.tagged(within, 'sleep').length === 0) missing.push('bed');
    if (typeId === 'dining_hall' && this.seatsAmong(within).length === 0) missing.push('table_chair');
    if (typeId === 'hearth_hall' && !within.includes(this.host.buildings.hearthId)) missing.push('hearth');
    if (typeId === 'hospital' && !within.some((id) => this.host.buildings.typeIdOf(id) === 'chest')) missing.push('chest');
    if (typeId === 'tomb' && this.tagged(within, 'coffin').length === 0) missing.push('coffin');
    if (typeId === 'sanctum' && this.tagged(within, 'rune_circle').length === 0) missing.push('rune_circle');
    const open = new Set(openBorder);
    return { openBorder, corners: openBorder.filter((tile) => this.cornerGap(tile, inside, open)), view, missing, ...surface };
  }

  /**
   * § Rooms and quality, the way up: what the room gains if its zone takes in the open floor that lies round it. The
   * floor is followed from the zone's edge over indoor, discovered floor that no zone holds, up to walls and doors: all
   * of it when it ends within `GROWTH_TILES_MAX`, else as much as `ROOM_SIZE_CAP` counts, the nearest first.
   */
  growth(tiles: readonly TileIndex[], typeId: string): RoomGrowth {
    const room = ROOM_SIZE_CAP - tiles.length;
    if (room <= 0) return { tiles: 0, gain: 0 };
    const seen = new Set(tiles);
    const out: TileIndex[] = [...tiles];
    const free = (t: TileIndex): boolean => {
      if (this.map.kindAt(t) !== TileKind.Floor || !this.map.hasFlag(t, TileFlag.Discovered) || this.map.hasFlag(t, TileFlag.Outdoor) || this.host.zones.zoneAt.has(t)) return false;
      const b = this.host.buildings.get(this.map.buildingAtTile(t));
      const tags = b === undefined ? [] : this.host.buildings.row(b.type).tags;
      return !tags.includes('door') && !tags.includes('hatch');
    };
    for (let at = 0; at < out.length && out.length - tiles.length <= GROWTH_TILES_MAX; at += 1) {
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
        const n = this.map.offset(out[at] as TileIndex, dx, dy, 0);
        if (n < 0 || seen.has(n)) continue;
        seen.add(n);
        if (free(n)) out.push(n);
      }
    }
    const found = out.length - tiles.length;
    if (found === 0) return { tiles: room, gain: 0 };
    const grown = found > GROWTH_TILES_MAX ? out.slice(0, ROOM_SIZE_CAP) : out;
    return { tiles: Math.min(room, found), gain: Math.max(0, this.score(grown, typeId).score - this.score(tiles, typeId).score) };
  }

  /**
   * What working a tile could add (`scoreRoom`'s tile and wall terms): a smoothed floor scores 3 and
   * an engraved one 3 + quality; a smoothed wall 2 and an engraved one 2 + quality / 2; rough stone
   * scores 1 as a floor and 0 as a wall.
   */
  private countSurface(t: TileIndex, floor: boolean, into: { plainTiles: TileIndex[]; plainSmoothed: number; engraved: number; engraveMax: number; rough: number; smoothGain: number }, workable: boolean): void {
    const map = this.map;
    if (map.hasFlag(t, TileFlag.Constructed)) return;
    if (map.hasFlag(t, TileFlag.Engraved)) { into.engraved += 1; return; }
    if (!workable) return;
    const top = QUALITY_TIER_COUNT - 1;
    if (map.hasFlag(t, TileFlag.Smoothed)) {
      into.plainSmoothed += 1;
      into.plainTiles.push(t);
      into.engraveMax += floor ? top : top / 2;
    } else if (this.materials[map.materialAt(t)]?.class === 'stone' && (floor ? map.kindAt(t) === TileKind.Floor : true)) {
      into.rough += 1;
      into.smoothGain += 2;
    }
  }

  /**
   * Whether a tile holds a built paved floor (14 § Constructions: "no room value", T-1413): it scores
   * as the floor it covers, its smoothing and engraving kept, a rough one as natural floor. A paved
   * floor under furniture (a chair on it) is the store's `covered`, not the tile's top building.
   */
  private pavedAt(t: TileIndex): boolean {
    const id = this.host.buildings.covered.get(t) ?? this.map.buildingAtTile(t);
    const b = id === 0 ? undefined : this.host.buildings.get(id);
    return b !== undefined && b.state === 'built' && this.host.buildings.row(b.type).id === 'paved_floor';
  }

  /** `constructedFloorValue(m) = value(m)`; "metal blocks value(bar)/5". */
  private constructedFloorValue(m: number): number {
    const row = this.materials[m];
    if (row === undefined) return 0;
    if (row.class === 'metal') return (row.value * this.host.barMult()) / 1000 / 5;
    return row.value;
  }

  /** The built buildings with a footprint tile among `tiles`, ascending id. */
  buildingsWithin(tiles: readonly TileIndex[]): EntityId[] {
    const out = new Set<EntityId>();
    for (const t of tiles) {
      const id = this.map.buildingAtTile(t);
      if (id !== 0 && this.host.buildings.get(id)?.state === 'built') out.add(id);
    }
    return Array.from(out).sort((a, b) => a - b);
  }

  /** `scoreRoom` over a tile set (a zone's, or the stand-in hearth hall's). */
  score(tiles: readonly TileIndex[], typeId: string): RoomScore {
    const map = this.map;
    const inside = new Set(tiles);
    let tileScore = 0;
    for (const t of tiles) {
      const m = map.materialAt(t);
      if (map.hasFlag(t, TileFlag.Constructed) && !this.pavedAt(t)) tileScore += this.constructedFloorValue(m);
      else if (map.hasFlag(t, TileFlag.Engraved)) tileScore += 3 + this.host.engravingQuality(t);
      else if (map.hasFlag(t, TileFlag.Smoothed)) tileScore += 3;
      else if (this.materials[m]?.class === 'stone') tileScore += 1;
    }
    const border = new Set<TileIndex>();
    for (const t of tiles) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const n = map.offset(t, dx, dy, 0);
          if (n >= 0 && !inside.has(n)) border.add(n);
        }
      }
    }
    let enclosed = tiles.length > 0;
    let wallScore = 0;
    for (const b of Array.from(border).sort((a, c) => a - c)) {
      const kind = map.kindAt(b);
      if (kind === TileKind.Wall) {
        if (map.hasFlag(b, TileFlag.Engraved)) wallScore += 2 + this.host.engravingQuality(b) / 2;
        else if (map.hasFlag(b, TileFlag.Smoothed)) wallScore += 2;
        continue;
      }
      if (kind === TileKind.Fortification || this.host.inFall?.(b) === true || this.host.isBalcony?.(b) === true) continue;
      const bid = map.buildingAtTile(b);
      const tags = bid === 0 ? [] : this.host.buildings.row((this.host.buildings.get(bid) as Building).type).tags;
      if (!(tags.includes('door') || tags.includes('hatch')) || this.host.buildings.get(bid)?.state !== 'built') enclosed = false;
    }
    let furniture = 0;
    const within = this.buildingsWithin(tiles);
    for (const id of within) {
      const b = this.host.buildings.get(id) as Building;
      const row = this.host.buildings.row(b.type);
      if (b.itemId !== 0 && this.host.itemQuality(b.itemId) > 0) {
        furniture += (this.host.itemValue(b.itemId) / 10) * (row.roomValue === 'item_x2' ? 2 : 1);
      } else if (typeof row.roomValue === 'number') {
        furniture += row.roomValue;
      }
      // 14 § Beds: the items a building holds count as a linked item does (a bed's bedding and pillow).
      for (const held of this.host.buildings.heldOf(b)) {
        if (this.host.itemQuality(held) > 0) furniture += this.host.itemValue(held) / 10;
      }
    }
    const size = Math.min(tiles.length, ROOM_SIZE_CAP);
    let score = tileScore + wallScore + furniture + size;
    if (enclosed) score = (score * ENCLOSED_PERCENT) / 100;
    return {
      score,
      tier: this.tierOf(score),
      enclosed,
      requirementsMet: this.requirementsMet(typeId, within),
      parts: { tiles: tileScore, walls: wallScore, furniture, size },
    };
  }

  private tagged(ids: readonly EntityId[], tag: string): EntityId[] {
    const b = this.host.buildings;
    return ids.filter((id) => b.row((b.get(id) as Building).type).tags.includes(tag));
  }

  /** "bed; table+adjacent chair; hearth inside; bed+chest; coffin; rune circle"; barracks needs nothing. */
  requirementsMet(typeId: string, within: readonly EntityId[]): boolean {
    switch (typeId) {
      case 'bedroom':
        return this.tagged(within, 'sleep').length > 0;
      case 'dining_hall':
        return this.seatsAmong(within).length > 0;
      case 'hearth_hall':
        // 14 § Carry the hearth, § Wrecks: a cold hearth makes no hearth hall.
        return within.includes(this.host.buildings.hearthId);
      case 'hospital':
        return this.tagged(within, 'sleep').length > 0 && within.some((id) => this.host.buildings.typeIdOf(id) === 'chest');
      case 'barracks':
        return true;
      case 'tomb':
        return this.tagged(within, 'coffin').length > 0;
      case 'sanctum':
        return this.tagged(within, 'rune_circle').length > 0;
      default:
        return false;
    }
  }

  /** Chairs (`sit`) adjacent to a table (`eat_at`): "a chair adjacent to a table makes a dining seat". */
  seatsAmong(ids: readonly EntityId[]): EntityId[] {
    const b = this.host.buildings;
    const map = this.map;
    const tables = new Set<TileIndex>();
    for (const id of this.tagged(ids, 'eat_at')) for (const t of (b.get(id) as Building).footprint) tables.add(t);
    return this.tagged(ids, 'sit').filter((id) =>
      (b.get(id) as Building).footprint.some((t) => {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const n = map.offset(t, dx, dy, 0);
            if ((dx !== 0 || dy !== 0) && n >= 0 && tables.has(n)) return true;
          }
        }
        return false;
      }),
    );
  }

  // ---------- the hearth hall ----------

  /** Comfort light belongs to the built hearth, not the map's crop-light flag. */
  hearthLightAt(tile: TileIndex): boolean {
    const hearth = this.host.buildings.hearthId;
    const b = hearth === 0 ? undefined : this.host.buildings.get(hearth);
    if (b === undefined || b.state !== 'built' || !this.map.validIndex(tile)) return false;
    const half = Math.floor(HEARTH_HALL_SIDE / 2);
    return this.map.zOf(tile) === this.map.zOf(b.origin)
      && Math.abs(this.map.xOf(tile) - this.map.xOf(b.origin)) <= half
      && Math.abs(this.map.yOf(tile) - this.map.yOf(b.origin)) <= half;
  }

  /**
   * T-1435: the hearth hall (its zone, or 0 for the 5×5 stand-in, and its tiles), kept while no `Room`,
   * `Zone` or `Building` is written and the hearth is the same. Derived, never saved.
   */
  private hall: { readonly rooms: number; readonly zones: number; readonly buildings: number; readonly hearth: EntityId;
    readonly zoneId: EntityId; readonly dining: EntityId; readonly tiles: readonly TileIndex[] } | null = null;

  /** The first hearth-hall zone with the hearth inside (0: none), with none of these the dining hall the hearth burns in, and the hall's tiles, ascending. */
  private hearthHall(): { readonly zoneId: EntityId; readonly dining: EntityId; readonly tiles: readonly TileIndex[] } {
    const e = this.host.entities;
    const rooms = e.revision(C.Room);
    const zones = e.revision(C.Zone);
    const buildings = e.revision(C.Building);
    const hearth = this.host.buildings.hearthId;
    const kept = this.hall;
    if (kept !== null && kept.rooms === rooms && kept.zones === zones && kept.buildings === buildings && kept.hearth === hearth) return kept;
    let zoneId: EntityId = 0;
    let dining: EntityId = 0;
    let tiles: TileIndex[] = [];
    for (const id of this.roomZones()) {
      if (this.host.zones.typeIdOf(id) !== 'hearth_hall') continue;
      if (this.room(id)?.requirementsMet === true) {
        zoneId = id;
        tiles = (this.host.zones.zone(id) as Zone).tiles.slice();
        break;
      }
    }
    const b = zoneId !== 0 || hearth === 0 ? undefined : this.host.buildings.get(hearth);
    if (b !== undefined && b.state === 'built') {
      const half = Math.floor(HEARTH_HALL_SIDE / 2);
      for (let dy = -half; dy <= half; dy += 1) {
        for (let dx = -half; dx <= half; dx += 1) {
          const t = this.map.offset(b.origin, dx, dy, 0);
          if (t >= 0) tiles.push(t);
        }
      }
      tiles.sort((a, c) => a - c);
      dining = this.host.zones.zonesAt(b.origin).find((id) => this.host.zones.typeIdOf(id) === 'dining_hall'
        && this.requirementsMet('dining_hall', this.buildingsWithin((this.host.zones.zone(id) as Zone).tiles))) ?? 0;
    }
    this.hall = { rooms, zones, buildings, hearth, zoneId, dining, tiles };
    return this.hall;
  }

  /** The hearth hall's tiles: the first hearth-hall zone with the hearth inside, else the 5×5 around the hearth (a fresh array). */
  hearthHallTiles(): TileIndex[] {
    return this.hearthHall().tiles.slice();
  }

  /** The zone that counts as the hearth hall: the first hearth-hall zone with the hearth inside, else the dining hall it burns in (T-1827); 0 for neither. */
  hearthHallZone(): EntityId {
    const hall = this.hearthHall();
    if (hall.zoneId !== 0) return hall.zoneId;
    // One just zoned round the hearth counts as soon as the rooms are next reckoned.
    const hearth = this.host.buildings.get(this.host.buildings.hearthId);
    const own = hearth === undefined ? undefined : this.host.zones.zonesAt(hearth.origin).find((id) => this.host.zones.typeIdOf(id) === 'hearth_hall');
    return own ?? hall.dining;
  }

  /** The hearth hall's tier (the fortress-wide baseline); 0 without a hearth. With no zone of its own, the better of the 5×5 and the dining hall round it. */
  hearthHallTier(): RoomTier {
    const hall = this.hearthHall();
    if (hall.zoneId !== 0) return (this.room(hall.zoneId) as Room).tier;
    const square = hall.tiles.length === 0 ? 0 : this.score(hall.tiles, 'hearth_hall').tier;
    return hall.dining === 0 ? square : Math.max(square, (this.room(hall.dining) as Room).tier) as RoomTier;
  }

  // ---------- ownership ----------

  /** The bedroom zone a dwarf owns, or 0. */
  bedroomOf(dwarfId: EntityId): EntityId {
    if (dwarfId === 0) return 0;
    const e = this.host.entities;
    const rooms = e.revision(C.Room);
    const zones = e.revision(C.Zone);
    if (this.bedrooms === null || this.bedrooms.rooms !== rooms || this.bedrooms.zones !== zones) {
      const byOwner = new Map<EntityId, EntityId>();
      for (const zoneId of this.roomZones()) {
        if (this.host.zones.typeIdOf(zoneId) !== 'bedroom') continue;
        const owner = this.room(zoneId)?.ownerId ?? 0;
        if (owner !== 0 && !byOwner.has(owner)) byOwner.set(owner, zoneId);
      }
      this.bedrooms = { rooms, zones, byOwner };
    }
    return this.bedrooms.byOwner.get(dwarfId) ?? 0;
  }

  /** A bedroom is free in its owner's death tick; reserved coffins are untouched. */
  ownerDied(dwarfId: EntityId): void {
    if (dwarfId === 0) return;
    for (const zoneId of this.roomZones()) {
      if (this.host.zones.typeIdOf(zoneId) === 'bedroom' && this.room(zoneId)?.ownerId === dwarfId) {
        this.setOwner(zoneId, 0);
      }
    }
  }

  /** `auto`: the daily assignment gives it, and says how many beds go with it (a dormitory given to one dwarf is news). */
  private setOwner(zoneId: EntityId, dwarfId: EntityId, auto = false): void {
    const roomId = this.roomOf(zoneId);
    const room = this.host.entities.get(roomId, C.Room) as Room;
    if (room.ownerId === dwarfId) return;
    this.host.entities.add(roomId, C.Room, { ...room, ownerId: dwarfId });
    this.host.emit({ type: 'RoomAssigned', zoneId, dwarfId, ...(auto ? { beds: this.bedsIn(zoneId) } : {}) });
  }

  /** The built beds of a room zone. */
  private bedsIn(zoneId: EntityId): number {
    const b = this.host.buildings;
    return b.byTag('sleep').filter((id) => {
      const bed = b.get(id) as Building;
      return bed.state === 'built' && bed.footprint.some((t) => this.host.zones.zonesAt(t).includes(zoneId));
    }).length;
  }

  private isDwarf(id: EntityId): boolean {
    const e = this.host.entities;
    return e.alive(id) && e.has(id, C.Title) && e.get(id, C.Creature)?.faction === 'fortress';
  }

  /** `AssignRoom { zoneId, dwarfId | 0 }`: "bedroom with a bed" (`no_bed`); a dwarf keeps one bedroom. */
  assign(cmd: Command): CommandResult {
    const zoneId = cmd['zoneId'];
    const dwarfId = cmd['dwarfId'] ?? 0;
    if (typeof zoneId !== 'number' || this.host.zones.zone(zoneId) === undefined) return reject('not_found');
    if (this.host.zones.typeIdOf(zoneId) !== 'bedroom' || this.roomOf(zoneId) === 0) return reject('precondition_failed');
    const zone = this.host.zones.zone(zoneId) as Zone;
    if (this.tagged(this.buildingsWithin(zone.tiles), 'sleep').length === 0) return reject('no_bed');
    if (typeof dwarfId !== 'number' || (dwarfId !== 0 && !this.isDwarf(dwarfId))) return reject('not_found');
    if (dwarfId !== 0) {
      const old = this.bedroomOf(dwarfId);
      if (old !== 0 && old !== zoneId) this.setOwner(old, 0);
    }
    this.setOwner(zoneId, dwarfId);
    return OK;
  }

  /**
   * Daily auto-assignment: "every unowned bedroom is given to a dwarf without one, titled dwarves
   * first (Thane, then Warden, Broker, Chief Medic), then by lowest mood"; ties by id. Bedrooms go
   * by their beds, the fewest first (one dwarf has all of them), then in zone id order; only a bedroom with a bed counts.
   */
  autoAssign(): void {
    const e = this.host.entities;
    const free = this.roomZones().filter((z) => this.host.zones.typeIdOf(z) === 'bedroom' && this.room(z)?.ownerId === 0 && this.room(z)?.requirementsMet === true);
    if (free.length === 0) return;
    const beds = new Map(free.map((z) => [z, this.bedsIn(z)] as const));
    free.sort((a, b) => (beds.get(a) as number) - (beds.get(b) as number) || a - b);
    const owners = new Set<EntityId>(this.roomZones().map((z) => this.room(z)?.ownerId ?? 0));
    const rank = (id: EntityId): number => {
      const t = TITLE_ORDER.indexOf(e.get(id, C.Title)?.title ?? 'none');
      return t < 0 ? TITLE_ORDER.length : t;
    };
    const waiting = e
      .with(C.Title, C.Creature)
      // One away with a raid keeps the room it has, and is given one when it is home (27 § Being away).
      .filter((id) => this.isDwarf(id) && !owners.has(id) && !e.has(id, C.Away))
      .sort((a, b) => rank(a) - rank(b) || this.host.mood(a) - this.host.mood(b) || a - b);
    for (let k = 0; k < free.length && k < waiting.length; k += 1) this.setOwner(free[k] as EntityId, waiting[k] as EntityId, true);
  }

  /** Patient components and sleep plans are the saved holds; this query never caches occupancy. */
  bedHolder(bedId: EntityId): EntityId {
    const bed = this.host.buildings.get(bedId);
    if (bed?.state !== 'built' || !this.host.buildings.row(bed.type).tags.includes('sleep')) return 0;
    for (const id of this.host.entities.with(C.Patient)) {
      if (this.host.entities.alive(id) && this.host.entities.get(id, C.Patient)?.bedId === bedId) return id;
    }
    return this.host.sleepingBedHolder?.(bedId) ?? 0;
  }

  /** Unassigned built beds with no other sleeper or patient holding them. */
  freeBeds(forDwarf: EntityId = 0): EntityId[] {
    const b = this.host.buildings;
    // The beds by their `sleep` tag, kept while no building is written, in `all()`'s order (T-1434).
    return b
      .byTag('sleep')
      .filter((id) => {
        const bld = b.get(id) as Building;
        if (bld.state !== 'built' || !b.row(bld.type).tags.includes('sleep')) return false;
        const holder = this.bedHolder(id);
        if (holder !== 0 && holder !== forDwarf) return false;
        return bld.footprint.every((t) => this.host.zones.zonesAt(t).every((z) => this.host.zones.typeIdOf(z) !== 'bedroom' || (this.room(z)?.ownerId ?? 0) === 0));
      });
  }
}
