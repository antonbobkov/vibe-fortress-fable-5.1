import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, keepStoneBeds, woodGone, type BedroomPlan, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-890: on `three-years-p4-4` at shift 50 fires and the axe took every tree of the three-year
 * script's timber plan in Year 1, the carpenter's bed order waited on a log for the rest of the run,
 * and the fortress ended Year 3 with four bedrooms of the seven its witness asks for, its other
 * bedrooms dug, zoned and each waiting for a wooden bed. Once the wood is gone the script beds the
 * fortress in stone: each wooden bed still waiting for its bed becomes a stone bed, and the mason
 * makes them of straw.
 */
const z = HALL_Z;

function fortress(seed: string, logs: number): { w: TestWorld; state: FortressState; bed: number; mason: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.digRoom(10, 10, z, 12, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 22; x += 1) w.discover(w.index(x, y, z));
  const mason = w.build('mason', w.index(18, 12, z));
  const plan: BedroomPlan = { id: 2, x1: 10, x2: 12, y1: 10, y2: 12, doorX: 13, doorY: 11, bedX: 11, bedY: 11, tiles: [w.index(11, 11, z)], designated: true, setup: true };
  expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'bed', origin: w.index(11, 11, z), orientation: 0, materialChoice: 0, priority: 5 }).ok).toBe(true);
  const bed = w.readers.of<BuildingsReader>('14').at(w.index(11, 11, z));
  if (logs > 0) w.spawnItem('log', 'oak', w.index(15, 15, z), logs);
  w.step(1);
  const state = {
    cx: 10, cy: 10, z: z + 6, hallZ: z, placedIds: { mason }, economy: { phases: new Set<string>(), specialists: {} },
    bedroomPlans: [plan], dormitories: [], timberTiles: [],
  } as unknown as FortressState;
  return { w, state, bed, mason };
}

describe('T-890 the three-year script beds the fortress in stone once the wood is gone', () => {
  it('puts a stone bed where a wooden bed waits and has the mason make it', () => {
    const { w, state, bed, mason } = fortress('t890-gone', 0);
    keepStoneBeds(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(bed)).toBeUndefined();
    const placed = buildings.get(buildings.at(w.index(11, 11, z)));
    expect(placed?.typeId).toBe('stone_bed');
    expect(placed?.state).toBe('planned');
    const orders = w.game.world.entities.get(mason, C.Workshop)?.orders ?? [];
    const recipe = w.game.registry.table('recipes').index('make_stone_bed_straw');
    expect(orders[0]?.recipe).toBe(recipe);
    expect(orders[0]?.remaining).toBe(1);
    expect(state.economy.phases.has('stone beds')).toBe(true);
    // Asked again, the order already covers the bed.
    keepStoneBeds(w, state);
    expect((w.game.world.entities.get(mason, C.Workshop)?.orders ?? []).filter((o) => o.recipe === recipe).length).toBe(1);
  });

  it('leaves the wooden bed while the fortress has a log', () => {
    const { w, state, bed, mason } = fortress('t890-wood', 2);
    expect(woodGone(w, state)).toBe(false);
    keepStoneBeds(w, state);
    expect(w.readers.of<BuildingsReader>('14').get(bed)?.typeId).toBe('bed');
    expect(w.game.world.entities.get(mason, C.Workshop)?.orders ?? []).toHaveLength(0);
  });
});
