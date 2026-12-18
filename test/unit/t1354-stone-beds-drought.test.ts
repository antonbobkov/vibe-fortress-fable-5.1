import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, keepStoneBeds, STONE_BEDS_DROUGHT_DAYS, woodGone, type BedroomPlan, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-1354: on `three-years-p4-6` at shift 50 the fortress had no log for most of days 78 to 150 and
 * 210 to 285 with 150 trees of its timber plan standing (its only axe lost with the founding
 * woodcutter, the forge's with dwarves who took their other work first), and it slept 13 to 23
 * dwarves in six beds from day 85 to the end: five bedrooms of the seven its witness asks for. A
 * season with no log while a wooden bed waits now beds the fortress in stone, trees or no trees.
 */
const z = HALL_Z;

function fortress(seed: string, bed: boolean): { w: TestWorld; state: FortressState; bedId: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.digRoom(10, 10, z, 12, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 22; x += 1) w.discover(w.index(x, y, z));
  const mason = w.build('mason', w.index(18, 12, z));
  const plan: BedroomPlan = { id: 2, x1: 10, x2: 12, y1: 10, y2: 12, doorX: 13, doorY: 11, bedX: 11, bedY: 11, tiles: [w.index(11, 11, z)], designated: true, setup: true };
  if (bed) expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'bed', origin: w.index(11, 11, z), orientation: 0, materialChoice: 0, priority: 5 }).ok).toBe(true);
  const bedId = w.readers.of<BuildingsReader>('14').at(w.index(11, 11, z));
  // The timber plan: six trees standing, more than STONE_BEDS_TIMBER.
  const timberTiles = [19, 20, 21].flatMap((x) => [16, 17].map((y) => w.index(x, y, z)));
  for (const t of timberTiles) w.carve(t, TileKind.Tree, w.game.registry.table('materials').index('pine'));
  w.step(1);
  const state = {
    cx: 10, cy: 10, z: z + 6, hallZ: z, placedIds: { mason }, economy: { phases: new Set<string>(), specialists: {} },
    bedroomPlans: [plan], dormitories: [], timberTiles,
  } as unknown as FortressState;
  return { w, state, bedId };
}

describe('T-1354 a season with no log while a wooden bed waits beds the fortress in stone', () => {
  it('turns to stone beds after STONE_BEDS_DROUGHT_DAYS with no log, though trees stand', () => {
    const { w, state, bedId } = fortress('t1354-drought', true);
    expect(woodGone(w, state)).toBe(false);
    w.step((STONE_BEDS_DROUGHT_DAYS - 1) * TICKS_PER_DAY);
    expect(woodGone(w, state)).toBe(false);
    w.step(TICKS_PER_DAY);
    expect(woodGone(w, state)).toBe(true);
    keepStoneBeds(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(bedId)).toBeUndefined();
    expect(buildings.get(buildings.at(w.index(11, 11, z)))?.typeId).toBe('stone_bed');
  });

  it('counts the drought from the last log seen', () => {
    const { w, state } = fortress('t1354-log', true);
    expect(woodGone(w, state)).toBe(false);
    w.step(20 * TICKS_PER_DAY);
    const log = w.spawnItem('log', 'oak', w.index(15, 15, z), 1);
    expect(woodGone(w, state)).toBe(false);
    expect(w.game.world.applyCommand({ type: 'ForbidItem', itemId: log, on: true }).ok).toBe(true);
    w.step(1);
    w.step((STONE_BEDS_DROUGHT_DAYS - 1) * TICKS_PER_DAY);
    expect(woodGone(w, state)).toBe(false);
    w.step(TICKS_PER_DAY);
    expect(woodGone(w, state)).toBe(true);
  });

  it('keeps wooden beds while no bed waits', () => {
    const { w, state } = fortress('t1354-none', false);
    expect(woodGone(w, state)).toBe(false);
    w.step((STONE_BEDS_DROUGHT_DAYS + 1) * TICKS_PER_DAY);
    expect(woodGone(w, state)).toBe(false);
    expect(state.economy.phases.has('stone beds')).toBe(false);
  });
});
