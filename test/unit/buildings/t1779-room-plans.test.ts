/**
 * T-1779 (play-test 56): two dozen bedrooms, each ordered in three visits: the digging, the bed and
 * the door once it was cut, the zone once they were known. 14 § Zones, A room in one order: the plan
 * is given over uncut rock with its digging, places the bed and the door when their tiles are cut and
 * makes the zone when the last tile is, through a save, a cancel half way and ground that is not as
 * it was thought.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileFlag, TileKind, Designation } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 6;

/** A corridor at y 40 in the rock with two miners in it, a bed and a door in stock. */
function hall(seed: string, stock = true) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const terrain = w.game.world.services.terrain;
  const stone = w.map.materialAt(w.index(30, 40, Z));
  const open = (x: number, y: number, kind = TileKind.Floor): void => {
    terrain.setKind(w.index(x, y, Z), kind, stone);
  };
  for (let x = 28; x <= 44; x += 1) open(x, 40);
  for (let x = 27; x <= 45; x += 1) for (let y = 34; y <= 41; y += 1) terrain.setFlag(w.index(x, y, Z), TileFlag.Discovered, true);
  for (const x of [29, 30]) {
    const id = w.spawnDwarf({ at: w.index(x, 40, Z), skills: { mining: 5 } });
    w.setLabor(id, 'mining', true);
  }
  w.spawnItem('pick', 'iron', w.index(31, 40, Z), 1);
  w.spawnItem('pick', 'iron', w.index(32, 40, Z), 1);
  if (stock) {
    w.spawnItem('bed', 'oak', w.index(40, 40, Z), 1);
    w.spawnItem('door', 'oak', w.index(41, 40, Z), 1);
  }
  w.step(1);
  const box = (x0: number, y0: number, x1: number, y1: number): number[] => {
    const out: number[] = [];
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) out.push(w.index(x, y, Z));
    return out;
  };
  const tiles = box(32, 37, 34, 38);
  const door = w.index(33, 39, Z);
  const bed = w.index(32, 37, Z);
  const order = (extra: Record<string, unknown> = {}) => {
    const digs = [...tiles, door];
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: digs, kind: 'dig', priority: 5 })).toMatchObject({ ok: true });
    return w.game.world.applyCommand({ type: 'PlanRoom', zoneType: 'bedroom', tiles, digs,
      pieces: [{ buildingType: 'bed', origin: bed, orientation: 0 }, { buildingType: 'door', origin: door, orientation: 0 }], ...extra });
  };
  const b = (): BuildingsReader => w.readers.of<BuildingsReader>('14');
  return { w, b, box, tiles, door, bed, order, open };
}

describe('T-1779 a room in one order', () => {
  it('is dug, furnished and zoned with no further order, over a save in the middle', () => {
    const h = hall('t1779-whole');
    expect(h.order()).toEqual({ ok: true });
    expect(h.b().roomPlans()).toMatchObject([{ id: h.tiles[0], waiting: 7 }]);
    expect(h.b().roomPlanAt(h.door)?.id).toBe(h.tiles[0]);
    h.w.until(() => h.b().byType('door').length === 1, 3000);
    // The door is an ordinary planned building while the room behind it is still being cut.
    expect(h.b().roomPlans()[0]?.waiting).toBeGreaterThan(0);
    const loaded = roundTrip(h.w.game).game;
    expect(loaded.hash()).toBe(h.w.game.hash());
    h.w.replaceGame(loaded);
    expect(h.b().roomPlans()).toHaveLength(1);
    h.w.until(() => h.b().zonesOfType('bedroom').length === 1, 6000);
    expect(h.b().roomPlans()).toEqual([]);
    const zone = h.b().zonesOfType('bedroom')[0]!;
    expect(h.b().zone(zone)?.tiles).toEqual(h.tiles);
    h.w.until(() => h.b().room(zone)?.requirementsMet === true && h.b().room(zone)?.enclosed === true, 6000);
    expect(h.b().at(h.bed)).toBeGreaterThan(0);
    expect(h.b().at(h.door)).toBeGreaterThan(0);
  });

  it('refuses tiles with no mark, a second plan on its tiles and a piece that is no furniture', () => {
    const h = hall('t1779-refuse');
    const give = (extra: Record<string, unknown>) => h.w.game.world.applyCommand({ type: 'PlanRoom', zoneType: 'bedroom', tiles: h.tiles, digs: [], pieces: [], ...extra });
    expect(give({})).toMatchObject({ ok: false, reason: 'bad_zone_tiles' });
    expect(give({ zoneType: 'cupboard' })).toMatchObject({ ok: false, reason: 'not_found' });
    expect(h.order({ pieces: [{ buildingType: 'forge', origin: h.bed }] })).toMatchObject({ ok: false, reason: 'not_found' });
    expect(h.order()).toEqual({ ok: true });
    expect(give({})).toMatchObject({ ok: false, reason: 'overlap' });
  });

  it('taken back half way: the marks and the unbuilt furniture go, what is cut stays', () => {
    const h = hall('t1779-cancel', false);
    h.order();
    h.w.until(() => h.b().byType('door').length === 1 && h.b().roomPlans()[0]!.waiting <= 4, 4000);
    expect(h.w.game.world.applyCommand({ type: 'CancelRoomPlan', planId: h.tiles[0] })).toEqual({ ok: true });
    expect(h.b().roomPlans()).toEqual([]);
    expect(h.b().byType('door')).toEqual([]);
    expect(h.tiles.every((t) => h.w.map.designationAt(t) === Designation.None)).toBe(true);
    expect(h.w.map.kindAt(h.door)).toBe(TileKind.Floor);
    expect(h.w.game.world.applyCommand({ type: 'CancelRoomPlan', planId: h.tiles[0] })).toMatchObject({ ok: false, reason: 'not_found' });
    h.w.step(600);
    expect(h.b().zonesOfType('bedroom')).toEqual([]);
  });

  it('a mark taken away leaves the room smaller, and its bed goes to the farthest tile left', () => {
    const h = hall('t1779-smaller');
    h.order();
    h.w.game.world.applyCommand({ type: 'UndoDesignation', tiles: [h.bed] });
    h.w.until(() => h.b().zonesOfType('bedroom').length === 1, 6000);
    const zone = h.b().zone(h.b().zonesOfType('bedroom')[0]!)!;
    expect(zone.tiles).toEqual(h.tiles.filter((t) => t !== h.bed));
    const beds = h.b().byType('bed');
    expect(beds.map((id) => h.b().get(id)?.origin)).toEqual([h.w.index(34, 37, Z)]);
  });

  it('a gap that has lost its wall can hold no door, and one line says so', () => {
    const h = hall('t1779-short');
    h.open(32, 39);
    h.w.step(1);
    h.order();
    h.w.until(() => h.b().zonesOfType('bedroom').length === 1, 6000);
    h.w.step(1);
    expect(h.w.events('RoomPlanShort')).toMatchObject([{ missed: 'door', zoneType: 'bedroom', zoneId: h.b().zonesOfType('bedroom')[0] }]);
    expect(h.b().byType('door')).toEqual([]);
  });
});
