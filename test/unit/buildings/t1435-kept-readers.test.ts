/**
 * T-1435: 14's `byType`, `hearthHallTiles`, `hearthHallTier` and `zonesAt` answer from kept
 * indexes. Each answer must be the one the scan it replaced gives, before and after a building is
 * placed, built and removed, and a room zone and a meeting area are drawn, resized and deleted.
 */
import { describe, expect, it, vi } from 'vitest';
import { C, type Room, type Zone } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { HEARTH_HALL_SIDE } from '@systems/buildings/constants';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 25;
const TYPES = ['hearth', 'bed', 'table', 'chair', 'door', 'wagon'];

function bld(w: TestWorld): BuildingsReader {
  return w.readers.of<BuildingsReader>('14');
}

function apply(w: TestWorld, cmd: Record<string, unknown>): { ok: boolean; reason?: string } {
  return w.game.world.applyCommand(cmd as never) as { ok: boolean; reason?: string };
}

function dig(w: TestWorld, x: number, y: number, width: number, height: number): TileIndex[] {
  w.digRoom(x, y, Z, width, height);
  for (let yy = y - 1; yy <= y + height; yy += 1) for (let xx = x - 1; xx <= x + width; xx += 1) w.discover(w.index(xx, yy, Z));
  return rect(w, x, y, Z, width, height);
}

/** The scans the kept answers replaced (the reader of master 948232b01). */
const scan = {
  byType(w: TestWorld, type: string): EntityId[] {
    return w.game.world.entities.with(C.Building).filter((id) => bld(w).get(id)?.typeId === type);
  },
  roomZones(w: TestWorld): EntityId[] {
    const e = w.game.world.entities;
    return e.with(C.Room).map((id) => (e.get(id, C.Room) as Room).zoneId).sort((a, b) => a - b);
  },
  hearthHallTiles(w: TestWorld): TileIndex[] {
    const b = bld(w);
    for (const zoneId of scan.roomZones(w)) {
      if (b.zone(zoneId)?.type !== 'hearth_hall') continue;
      if (b.room(zoneId)?.requirementsMet === true) return (w.game.world.entities.get(zoneId, C.Zone) as Zone).tiles.slice();
    }
    const hearth = b.hearth();
    const h = hearth === 0 ? undefined : b.get(hearth);
    if (h === undefined || h.state !== 'built') return [];
    const map = w.game.world.map;
    const half = Math.floor(HEARTH_HALL_SIDE / 2);
    const out: TileIndex[] = [];
    for (let dy = -half; dy <= half; dy += 1) for (let dx = -half; dx <= half; dx += 1) {
      const t = map.offset(h.origin, dx, dy, 0);
      if (t >= 0) out.push(t);
    }
    return out.sort((a, c) => a - c);
  },
  hearthHallTier(w: TestWorld): number {
    const b = bld(w);
    for (const zoneId of scan.roomZones(w)) {
      if (b.zone(zoneId)?.type !== 'hearth_hall') continue;
      const room = b.room(zoneId);
      if (room?.requirementsMet === true) return room.tier;
    }
    const tiles = scan.hearthHallTiles(w);
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    return tiles.length === 0 ? 0 : system.rooms.score(tiles, 'hearth_hall').tier;
  },
  zonesAt(w: TestWorld, i: TileIndex): EntityId[] {
    const e = w.game.world.entities;
    const out: EntityId[] = [];
    const main = bld(w).zoneAt(i);
    if (main !== 0) out.push(main);
    for (const id of e.with(C.Zone)) {
      if (id === main || bld(w).zone(id)?.type !== 'meeting_area') continue;
      if ((e.get(id, C.Zone) as Zone).tiles.includes(i)) out.push(id);
    }
    return out.sort((a, b) => a - b);
  },
};

/** Every kept answer against its scan, over the tiles of the test's rooms. */
function same(w: TestWorld, tiles: readonly TileIndex[]): void {
  const b = bld(w);
  for (const type of TYPES) expect(b.byType(type), type).toEqual(scan.byType(w, type));
  expect(b.wagon()).toBe(scan.byType(w, 'wagon')[0] ?? 0);
  expect(b.hearthHallTiles()).toEqual(scan.hearthHallTiles(w));
  expect(b.hearthHallTier()).toBe(scan.hearthHallTier(w));
  for (const t of tiles) expect(b.zonesAt(t), `tile ${t}`).toEqual(scan.zonesAt(w, t));
  // Each answer is a fresh array: a caller that changes it changes no later answer.
  b.byType('bed').push(-1);
  b.hearthHallTiles().push(-1);
  b.zonesAt(tiles[0] as TileIndex).push(-1);
  expect(b.byType('bed')).toEqual(scan.byType(w, 'bed'));
  expect(b.hearthHallTiles()).toEqual(scan.hearthHallTiles(w));
  expect(b.zonesAt(tiles[0] as TileIndex)).toEqual(scan.zonesAt(w, tiles[0] as TileIndex));
}

describe('T-1435 kept readers', () => {
  it('give the scans\' answers as buildings are placed, built and removed and zones drawn, resized and deleted', () => {
    const w = new TestWorld({ seed: 't1435', world: 'flat-test' });
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    const hall = dig(w, 29, 30, 7, 5);
    const side = dig(w, 40, 30, 3, 3);
    const tiles = [...hall, ...side];
    same(w, tiles);

    // A hearth placed (planned: byType counts it, the hall does not), then built: the 5×5 stand-in.
    expect(apply(w, { type: 'PlaceBuilding', buildingType: 'hearth', origin: w.index(32, 32, Z), orientation: 0, materialChoice: 0 }).ok).toBe(true);
    const hearth = system.lastPlacedBuilding;
    same(w, tiles);
    expect(bld(w).byType('hearth')).toEqual([hearth]);
    expect(bld(w).hearthHallTiles()).toEqual([]);
    system.completeNow(hearth, w.game.registry.table('materials').index('granite'), 0);
    same(w, tiles);
    expect(bld(w).hearthHallTiles()).toHaveLength(25);
    w.build('bed', w.index(40, 30, Z), 'oak');
    const bed = w.build('bed', w.index(42, 32, Z), 'oak');
    w.build('table', w.index(30, 30, Z), 'oak');
    w.build('chair', w.index(31, 30, Z), 'oak');
    same(w, tiles);

    // A hearth-hall zone over the hearth takes over once its room is scored.
    const zone = w.zone('hearth_hall', hall);
    same(w, tiles);
    w.step(10);
    same(w, tiles);
    expect(bld(w).hearthHallTiles()).toEqual(hall);

    // The side room becomes a bedroom; a meeting area lies over part of the hall, then is moved.
    const bedroom = w.zone('bedroom', side);
    const meeting = w.zone('meeting_area', rect(w, 33, 31, Z, 3, 3));
    same(w, tiles);
    expect(bld(w).zonesAt(w.index(34, 32, Z))).toEqual([zone, meeting].sort((a, b) => a - b));
    expect(apply(w, { type: 'ResizeZone', zoneId: meeting, tiles: rect(w, 30, 31, Z, 2, 2) }).ok).toBe(true);
    same(w, tiles);
    w.step(5);
    same(w, tiles);

    // A building removed; the hall zone removed (back to the stand-in), the meeting area removed.
    system.buildings.remove(bed);
    same(w, tiles);
    expect(apply(w, { type: 'RemoveZone', zoneId: zone }).ok).toBe(true);
    same(w, tiles);
    expect(bld(w).hearthHallTiles()).toHaveLength(25);
    w.step(5);
    same(w, tiles);
    expect(apply(w, { type: 'RemoveZone', zoneId: meeting }).ok).toBe(true);
    expect(apply(w, { type: 'RemoveZone', zoneId: bedroom }).ok).toBe(true);
    same(w, tiles);

    // The hearth removed: no hall.
    system.buildings.remove(hearth);
    same(w, tiles);
    expect(bld(w).hearthHallTiles()).toEqual([]);
    expect(bld(w).byType('hearth')).toEqual([]);
  });

  it('read no building, room or zone list while none is written', () => {
    const w = new TestWorld({ seed: 't1435-kept', world: 'flat-test' });
    const hall = dig(w, 29, 30, 7, 5);
    w.build('hearth', w.index(32, 32, Z), 'granite');
    w.zone('hearth_hall', hall);
    w.zone('meeting_area', rect(w, 33, 31, Z, 3, 3));
    w.step(10);
    const b = bld(w);
    b.byType('hearth'); b.hearthHallTiles(); b.hearthHallTier(); b.zonesAt(hall[0] as TileIndex);
    const lists = vi.spyOn(w.game.world.entities, 'with');
    for (let k = 0; k < 50; k += 1) {
      b.byType('hearth');
      b.hearthHallTiles();
      b.hearthHallTier();
      for (const t of hall) b.zonesAt(t);
    }
    expect(lists).not.toHaveBeenCalled();
    lists.mockRestore();
  });
});
