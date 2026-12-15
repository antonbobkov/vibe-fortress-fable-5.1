/**
 * T-816: the three-year script answers the Thane's builder's whims (`three_years_builder_whims.ts`):
 * a statue ordered at the mason's and placed in the hearth hall, a table and chair ordered at the
 * carpenter's until one of each is fine and then placed in the dining hall (the poorer ones set aside
 * until the builder takes the fine one), the Thane's bedroom designated for engraving, and the hall
 * smoothed and engraved, then given a statue. Each order is taken back when the whim passes, and no
 * command is sent while no builder's whim stands.
 */
import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { Designation, TileFlag } from '@core/map3d';
import type { Quality, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { answerTheBuilder, FINE_FURNITURE_SPOTS, STATUE_CORNERS } from '../scenarios/three_years_builder_whims';
import { setupThreeYearsFortress, threeYearsWorldKnowingAll, type FortressState } from '../scenarios/three_years_fortress';
import type { TestWorld } from '../scenarios/test-world';

/** The fortress's halls dug and discovered, with a mason's and a carpenter's built in a room beside them. */
function fortress(): { w: TestWorld; state: FortressState } {
  const w = threeYearsWorldKnowingAll('three-years-p0-1', 0);
  const state = setupThreeYearsFortress(w);
  const { cx, cy, hallZ } = state;
  const dig = (x: number, y: number, width: number, height: number): void => {
    w.digRoom(x, y, hallZ, width, height);
    for (let yy = y - 1; yy <= y + height; yy += 1) for (let xx = x - 1; xx <= x + width; xx += 1) {
      w.discover(w.index(xx, yy, hallZ));
      w.map.setDesignation(w.index(xx, yy, hallZ), Designation.None, 0);
    }
  };
  dig(cx, cy + 4, 5, 5);
  dig(cx + 8, cy + 4, 6, 5);
  dig(cx - 10, cy + 4, 8, 4);
  state.diningHallSetup = true;
  state.hearthHallSetup = true;
  state.placedIds['mason'] = w.build('mason', w.index(cx - 9, cy + 5, hallZ), 'granite');
  state.placedIds['carpenter'] = w.build('carpenter', w.index(cx - 5, cy + 5, hallZ), 'granite');
  w.step(1);
  return { w, state };
}

function onceOrders(w: TestWorld, shop: number): string[] {
  const recipes = w.game.registry.table<{ id: string }>('recipes');
  return (w.game.world.entities.get(shop, C.Workshop)?.orders ?? []).filter((o) => o.mode === 'once').map((o) => recipes.byIndex(o.recipe)?.id ?? '');
}

function at(w: TestWorld, state: FortressState, [dx, dy]: readonly [number, number]): TileIndex {
  return w.index(state.cx + dx, state.cy + dy, state.hallZ);
}

function item(w: TestWorld, type: string, material: string, tile: TileIndex, quality: Quality): number {
  const id = w.spawnItem(type, material, tile, 1);
  const it = w.game.world.entities.get(id, C.Item)!;
  w.game.world.entities.add(id, C.Item, { ...it, quality });
  return id;
}

describe('T-816 the sweep answers the builder\'s whims', () => {
  it('sends nothing while no builder\'s whim stands', () => {
    const { w, state } = fortress();
    const before = w.hash();
    for (const whim of [null, 'whim_fine_meal', 'whim_spirits', 'whim_superior']) answerTheBuilder(w, state, whim);
    expect(w.hash()).toBe(before);
    expect(onceOrders(w, state.placedIds['mason']!)).toEqual([]);
    expect(onceOrders(w, state.placedIds['carpenter']!)).toEqual([]);
  });

  it('orders a statue at the mason\'s, places it in the hearth hall once made, and takes the order back when the whim passes', () => {
    const { w, state } = fortress();
    const mason = state.placedIds['mason']!;
    const buildings = w.readers.of<BuildingsReader>('14');
    answerTheBuilder(w, state, 'whim_statue_hall');
    expect(onceOrders(w, mason)).toEqual(['make_statue']);
    answerTheBuilder(w, state, 'whim_statue_hall');
    expect(onceOrders(w, mason)).toEqual(['make_statue']);
    answerTheBuilder(w, state, null);
    expect(onceOrders(w, mason)).toEqual([]);

    item(w, 'statue', 'granite', at(w, state, [10, 4]), 0);
    answerTheBuilder(w, state, 'whim_statue_hall');
    expect(onceOrders(w, mason)).toEqual([]);
    const corner = at(w, state, STATUE_CORNERS[0]!);
    expect(buildings.get(buildings.at(corner))?.typeId).toBe('statue');
    expect(state.hallFurniture).toContainEqual(expect.objectContaining({ type: 'statue', origin: corner }));
    // While it waits for its builder, and once it stands, nothing more is asked of the mason.
    answerTheBuilder(w, state, 'whim_statue_hall');
    expect(onceOrders(w, mason)).toEqual([]);
  });

  it('orders a table and a chair at the carpenter\'s until one of each is fine, then places them with the poorer ones set aside', () => {
    const { w, state } = fortress();
    const carpenter = state.placedIds['carpenter']!;
    const buildings = w.readers.of<BuildingsReader>('14');
    const flags = (id: number): number => w.game.world.entities.get(id, C.Item)!.flags;
    answerTheBuilder(w, state, 'whim_fine_furniture');
    expect(onceOrders(w, carpenter).sort()).toEqual(['make_chair_wood', 'make_table_wood']);

    const tile = at(w, state, [2, 4]);
    const poorTable = item(w, 'table', 'oak', tile, 1);
    answerTheBuilder(w, state, 'whim_fine_furniture');
    expect(onceOrders(w, carpenter).sort()).toEqual(['make_chair_wood', 'make_table_wood']);
    expect(flags(poorTable) & ItemFlag.Forbidden).toBe(0);

    item(w, 'table', 'oak', tile, 2);
    item(w, 'chair', 'oak', tile, 3);
    answerTheBuilder(w, state, 'whim_fine_furniture');
    expect(onceOrders(w, carpenter)).toEqual([]);
    expect(buildings.get(buildings.at(at(w, state, FINE_FURNITURE_SPOTS[0]!)))?.typeId).toBe('table');
    expect(buildings.get(buildings.at(at(w, state, FINE_FURNITURE_SPOTS[1]!)))?.typeId).toBe('chair');
    expect(flags(poorTable) & ItemFlag.Forbidden).not.toBe(0);
    expect(state.economy.thanePieces?.length).toBe(2);

    // The whim passes before the builder comes: the poorer table goes back to the stocks; the pieces stay placed.
    answerTheBuilder(w, state, null);
    expect(flags(poorTable) & ItemFlag.Forbidden).toBe(0);
    expect(state.economy.thanePieces).toEqual([]);
    expect(state.hallFurniture?.filter((f) => f.type === 'table' || f.type === 'chair').length).toBe(2);
  });

  it('designates the Thane\'s bedroom\'s smoothed tiles for engraving, a step ahead of routine work', () => {
    const { w, state } = fortress();
    const { cx, cy, hallZ } = state;
    const tiles: TileIndex[] = [];
    w.digRoom(cx + 1, cy + 10, hallZ, 4, 4);
    for (let y = cy + 9; y <= cy + 14; y += 1) for (let x = cx; x <= cx + 5; x += 1) {
      w.discover(w.index(x, y, hallZ));
      w.map.setDesignation(w.index(x, y, hallZ), Designation.None, 0);
    }
    for (let y = cy + 10; y <= cy + 13; y += 1) for (let x = cx + 1; x <= cx + 4; x += 1) tiles.push(w.index(x, y, hallZ));
    for (const t of tiles) w.map.setFlag(t, TileFlag.Smoothed, true);
    w.build('bed', w.index(cx + 2, cy + 11, hallZ), 'oak');
    const zone = w.zone('bedroom', tiles);
    w.step(1);
    const thane = w.readers.of<DwarvesReader>('10').holder('thane');
    expect(thane).not.toBe(0);
    w.submit({ type: 'AssignRoom', zoneId: zone, dwarfId: thane });
    w.step(1);
    expect(w.readers.of<BuildingsReader>('14').bedroomOf(thane)).toBe(zone);

    answerTheBuilder(w, state, 'whim_engraved_room');
    for (const t of tiles) {
      expect(w.map.designationAt(t)).toBe(Designation.Engrave);
      expect(w.map.designationPriorityAt(t)).toBe(4);
    }
  });

  it('smooths and engraves the hearth hall for a grander hall, then gives it a statue', () => {
    const { w, state } = fortress();
    const mason = state.placedIds['mason']!;
    const hearth = w.index(state.cx + 10, state.cy + 6, state.hallZ);
    const tiles = state.hearthHallTiles.filter((t) => t !== hearth);
    answerTheBuilder(w, state, 'whim_hall_tier');
    // Only stone is smoothed (an ore tile of the hall is not).
    const stone = tiles.filter((t) => w.game.registry.table<{ id: string; class: string }>('materials').byIndex(w.map.materialAt(t))?.class === 'stone');
    expect(stone.length).toBeGreaterThan(20);
    expect(stone.every((t) => w.map.designationAt(t) === Designation.Smooth && w.map.designationPriorityAt(t) === 4)).toBe(true);
    expect(onceOrders(w, mason)).toEqual([]);

    // Smoothed: engraving next.
    for (const t of state.hearthHallTiles) { w.map.setDesignation(t, Designation.None, 0); w.map.setFlag(t, TileFlag.Smoothed, true); }
    answerTheBuilder(w, state, 'whim_hall_tier');
    expect(tiles.every((t) => w.map.designationAt(t) === Designation.Engrave)).toBe(true);

    // Nothing left to smooth or engrave: a statue.
    for (let dy = -1; dy <= 5; dy += 1) for (let dx = -1; dx <= 6; dx += 1) {
      const t = w.index(state.cx + 8 + dx, state.cy + 4 + dy, state.hallZ);
      w.map.setDesignation(t, Designation.None, 0);
      w.map.setFlag(t, TileFlag.Smoothed, true);
      w.map.setFlag(t, TileFlag.Engraved, true);
    }
    answerTheBuilder(w, state, 'whim_hall_tier');
    expect(onceOrders(w, mason)).toEqual(['make_statue']);
    answerTheBuilder(w, state, 'whim_engraved_room');
    expect(onceOrders(w, mason)).toEqual([]);
  });
});
