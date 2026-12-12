/**
 * T-1129, T-1141: a flat world with a dwarf at each kind of work and rest the graphical map poses
 * (23 § Graphical mode › Creatures › Work poses), each on its own patch of ground with its own one
 * labor: a miner at a granite face (swing), a builder at a wall (tap, hammer), a mason smoothing a
 * face (tap, chisel), a craftsdwarf at its workshop (craft), a farmer planting a plot and a fisher
 * on a bank (tend), a
 * hungry dwarf at a table with a chair (sit), and a dwarf standing in a pool of shallow water
 * (wade). Shared by the poses' unit test (`t1129-work-poses.test.ts`) and their golden scene
 * (`creatures-work`).
 */

import { expect } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

export const Z = FLAT_TEST_SURFACE_Z;
const NOON = 12 * TICKS_PER_HOUR;

/** Who does what, and where. */
export interface Chores {
  readonly w: TestWorld;
  readonly miner: EntityId;
  readonly face: TileIndex;
  readonly builder: EntityId;
  readonly wall: TileIndex;
  readonly mason: EntityId;
  readonly smoothed: TileIndex;
  readonly crafter: EntityId;
  readonly farmer: EntityId;
  readonly fisher: EntityId;
  readonly eater: EntityId;
  readonly chair: TileIndex;
  readonly table: TileIndex;
  readonly wader: EntityId;
  readonly pool: TileIndex;
}

/** A dwarf with every labor off but `labor` (none for `null`). */
function worker(w: TestWorld, at: TileIndex, name: string, labor: string | null, skills: Record<string, number> = {}): EntityId {
  const id = w.spawnDwarf({ at, name, skills });
  for (const l of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(id, l, l === labor);
  return id;
}

/** The world, every dwarf placed and every job ordered; not yet ticked. */
export function choresWorld(seed: string): Chores {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: NOON });
  const world = w.game.world;
  const granite = w.game.registry.table('materials').index('granite');
  const at = (x: number, y: number): TileIndex => w.index(x, y, Z);

  // A miner at a granite face, its pick in hand.
  const face = at(14, 10);
  w.carve(face, TileKind.Wall, granite);
  const miner = worker(w, at(13, 10), 'Knud Ironhand', 'mining', { mining: 1 });
  const pick = w.spawnItem('pick', 'iron', at(13, 10));
  world.services.items?.attachToCarrier(pick, miner);
  const mw = world.entities.get(miner, C.Worker);
  if (mw !== undefined) world.entities.add(miner, C.Worker, { ...mw, toolId: pick });

  // A builder at a wall to raise, its block beside it.
  const wall = at(20, 10);
  const builder = worker(w, at(19, 10), 'Bera Wallwright', 'construction', { building: 1 });
  w.spawnItem('stone_block', 'granite', at(19, 11));

  // A mason at a rough granite face to smooth.
  const smoothed = at(26, 10);
  w.carve(smoothed, TileKind.Wall, granite);
  const mason = worker(w, at(25, 10), 'Mord Stonehand', 'masonry', { masonry: 1 });

  // A craftsdwarf at its workshop, stone to work beside it.
  const shop = w.build('craftdwarf', at(12, 16));
  const crafter = worker(w, at(16, 17), 'Tova Knapper', 'crafts', { crafting: 1 });
  w.spawnItem('raw_stone', 'granite', at(16, 18));

  // A farmer, a plot to sow and its seed.
  const plot = [at(20, 17), at(21, 17)];
  const zoneId = w.zone('farm_plot', plot);
  const farmer = worker(w, at(22, 18), 'Hild Furrow', 'farming', { farming: 1 });
  w.spawnItem('seed', 'barley', at(23, 18), 2);

  // A hungry dwarf, a meal on the floor, a table and a chair beside it.
  const table = at(28, 17);
  const chair = at(27, 17);
  w.build('table', table, 'oak');
  w.build('chair', chair, 'oak');
  const eater = worker(w, at(26, 18), 'Ulf Broadbelly', null);
  w.spawnItem('plant_food', 'barley', at(26, 19), 2);

  // A fisher on the bank of a sunken pond a level down.
  for (let dy = 0; dy <= 1; dy += 1) {
    for (let dx = 0; dx <= 2; dx += 1) {
      w.carve(w.index(15 + dx, 22 + dy, Z), TileKind.Open);
      const water = w.index(15 + dx, 22 + dy, Z - 1);
      w.carve(water, TileKind.Floor);
      w.setFluid(water, 7);
    }
  }
  const bank = at(14, 22);
  const fisher = worker(w, bank, 'Ragn Netter', 'fishing', { fishing: 1 });

  // A dwarf with nothing to do, standing in a walled pool of shallow water.
  const pool = at(32, 12);
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (Math.abs(dx) === 2 || Math.abs(dy) === 2) w.carve(at(32 + dx, 12 + dy), TileKind.Wall, granite);
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) w.setFluid(at(32 + dx, 12 + dy), 2);
  const wader = worker(w, pool, 'Sif Puddlefoot', null);

  w.pathing.connectivity.rebuildDirty();
  w.step(1);
  expect(world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [face], priority: 1 } as never).ok).toBe(true);
  expect(world.applyCommand({ type: 'Designate', kind: 'smooth', tiles: [smoothed], priority: 1 } as never).ok).toBe(true);
  expect(world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: wall, orientation: 0, materialChoice: 'granite' }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetWorkshopWorker', workshopId: shop, dwarfId: crafter })).toEqual({ ok: true });
  expect(world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'craft_stone', remaining: 1, mode: 'once' } })).toEqual({ ok: true });
  expect(world.applyCommand({ type: 'CreateZone', zoneType: 'fishing', tiles: [bank] })).toEqual({ ok: true });
  expect(world.applyCommand({ type: 'SetPlotCrop', zoneId, season: world.calendar.season, speciesId: 'barley' }).ok).toBe(true);
  w.setNeed(eater, 'hunger', 90);
  return { w, miner, face, builder, wall, mason, smoothed, crafter, farmer, fisher, eater, chair, table, wader, pool };
}

/** Whether a dwarf is working its job (11's `working`). */
export function working(w: TestWorld, id: EntityId): boolean {
  return w.readers.of<JobsReader>('11').forWorker(id)?.state === 'working';
}
