import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z } from '../scenarios/three_years_fortress';
import { askGalleryHatch, galleryHatch, keepGallery, keepGalleryHatch, type GalleryHost, type HatchShops } from '../scenarios/three_years_army';

/**
 * T-1468: the three-year script owed the gallery's hatch only once the gallery was closed, after its stair had
 * joined the room to the halls. On `three-years-p4-4` at shift 100 (master `25ef4c79c`) the gallery closed on
 * day 182 and its hatch was ordered that day; the siege of day 184 came into the halls by the gallery's stair (46
 * dead). The hatch is now asked for from the gallery's planning, and the stair is dug only with one in hand.
 * T-1537: and its top first: the column below, which joins the room to the halls, waits for the hatch to be built
 * over it. Eight days without a hatch had the whole stair dug, and on `three-years-p4-4` at shift 50 a raid of 19
 * came down it on the second day after (37 dead), before the hatch or the last wall was built.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

function planned(seed: string): { w: TestWorld; host: GalleryHost; shops: HatchShops; finish: () => void } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
  for (let y = sy - 12; y <= sy + 10; y += 1) for (let x = sx - 12; x <= sx + 9; x += 1) {
    for (let z = HALL_Z; z <= Z; z += 1) w.discover(w.index(x, y, z));
  }
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  w.build('door', w.index(sx, sy + 1, Z));
  w.build('door', w.index(sx, sy - 1, Z));
  const mason = w.build('mason', w.index(sx - 10, sy - 10, Z));
  w.spawnItem('stone_block', 'granite', w.index(sx - 4, sy + 6, Z), 20);
  const hall: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
  const dining: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx - 6; x <= sx - 2; x += 1) dining.push(w.index(x, y, HALL_Z));
  w.step(1);
  const host: GalleryHost = { cx, cy, z: Z, hallZ: HALL_Z, hearthHallTiles: hall, diningHallTiles: dining, strongSquad: true };
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const buildings = w.readers.of<BuildingsReader>('14');
  // Every building of the gallery's but its hatch is finished at once.
  const finish = (): void => {
    for (let y = sy - 4; y <= sy + 5; y += 1) for (let x = sx + 1; x <= sx + 6; x += 1) {
      const id = buildings.at(w.index(x, y, Z));
      if (id !== 0 && buildings.get(id)?.state !== 'built' && buildings.get(id)?.typeId !== 'hatch') system.completeNow(id, 0, 0);
    }
  };
  keepGallery(w, host, true, true);
  return { w, host, shops: { forge: 0, mason, carpenter: 0 }, finish };
}

const digStair = (w: TestWorld, stair: number): void => {
  const x = w.map.xOf(stair), y = w.map.yOf(stair);
  w.carve(stair, TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(x, y, z), TileKind.StairsUpDown);
  w.carve(w.index(x, y, HALL_Z), TileKind.StairsUp);
};

describe('T-1468: the gallery\'s hatch is in hand before its stair is dug', () => {
  it('asks for the hatch from the planning, digs the stair with one in hand, and puts it on the stair before the way in is closed', () => {
    const { w, host, shops, finish } = planned('t1468-hatch');
    const g = host.gallery!;
    expect(g.phase).toBe('build');
    expect(askGalleryHatch(w, host, shops), 'owed from the planning').toBe(true);
    const recipe = w.game.registry.table('recipes').index('make_hatch_stone');
    expect((w.game.world.entities.get(shops.mason, C.Workshop)?.orders ?? []).filter((o) => o.recipe === recipe).length).toBe(1);
    for (let round = 0; round < 5 && g.phase === 'build'; round += 1) { finish(); keepGallery(w, host, true, true); }
    expect(g.phase).toBe('stair');
    const column = (): number[] => {
      const out: number[] = [];
      for (let z = Z; z >= HALL_Z; z -= 1) out.push(w.map.designationAt(w.index(w.map.xOf(g.stair), w.map.yOf(g.stair), z)));
      return out;
    };
    keepGallery(w, host, true, true);
    expect(column().every((d) => d === 0), 'no hatch in hand: the stair waits').toBe(true);
    const item = w.spawnItem('hatch', 'granite', w.index(sx + 4, sy - 2, Z));
    keepGallery(w, host, true, true);
    expect(column().map((d) => d !== 0), 'a hatch in hand: the stair\'s top is dug, and no more').toEqual(column().map((_, i) => i === 0));
    expect(askGalleryHatch(w, host, shops), 'none asked for with one in hand').toBe(false);
    w.carve(g.stair, TileKind.StairsDown);
    keepGallery(w, host, true, true);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(buildings.at(g.stair))?.typeId, 'the hatch goes over the top').toBe('hatch');
    w.step(3 * TICKS_PER_DAY);
    keepGallery(w, host, true, true);
    expect(column().every((d) => d === 0), 'not built yet: the column below waits, however long').toBe(true);
    (w.game.world.scheduler.byId('14') as BuildingsSystem).completeNow(buildings.at(g.stair), 0, item);
    keepGallery(w, host, true, false);
    expect(column().every((d) => d === 0), 'nor under an alert').toBe(true);
    keepGallery(w, host, true, true);
    expect(column().map((d) => d !== 0), 'the hatch built: the column below is dug').toEqual(column().map((_, i) => i > 0));
    expect(askGalleryHatch(w, host, shops), 'none owed').toBe(false);
    digStair(w, g.stair);
    keepGallery(w, host, true, true);
    expect(g.phase).toBe('close');
    expect(galleryHatch(w, host), 'and the script holds it before the way in is closed').not.toBe(0);
    keepGalleryHatch(w, host, true, false, [], w.tick);
    w.step(1);
    expect(buildings.get(galleryHatch(w, host))?.mode, 'an alert with the way in still open: locked').toBe('locked');
  });

  // T-1514: on `three-years-p4-4` at shifts 150 and 250 the forge's hatch order stood
  // behind a pick and two studies put first after it, and was never made; the siege came down the open stair.
  it('keeps the hatch\'s order first in its workshop\'s list until it is made', () => {
    const { w, host, shops } = planned('t1468-order-first');
    w.spawnItem('raw_stone', 'granite', w.index(sx - 6, sy - 10, Z), 10);
    expect(askGalleryHatch(w, host, shops), 'asked for').toBe(true);
    const recipes = w.game.registry.table('recipes');
    const list = (): string[] => (w.game.world.entities.get(shops.mason, C.Workshop)?.orders ?? []).map((o) => (recipes.byIndex(o.recipe) as { id: string }).id);
    expect(list()).toEqual(['make_hatch_stone']);
    // Another order of the script's is put first after it.
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: shops.mason, order: { recipeId: 'make_stone_block', mode: 'once', remaining: 4, priority: 5 } }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'ReorderWorkOrder', workshopId: shops.mason, from: 1, to: 0 }).ok).toBe(true);
    expect(list()).toEqual(['make_stone_block', 'make_hatch_stone']);
    expect(askGalleryHatch(w, host, shops), 'not asked for twice').toBe(false);
    expect(list(), 'back at the head of the list').toEqual(['make_hatch_stone', 'make_stone_block']);
  });

  it('never digs the stair without a hatch', () => {
    const { w, host, finish } = planned('t1537-never');
    const g = host.gallery!;
    for (let round = 0; round < 5 && g.phase === 'build'; round += 1) { finish(); keepGallery(w, host, true, true); }
    expect(g.phase).toBe('stair');
    for (let day = 0; day < 10; day += 1) { w.step(TICKS_PER_DAY); keepGallery(w, host, true, true); }
    expect(w.map.designationAt(g.stair)).toBe(0);
    expect(w.map.kindAt(g.stair)).not.toBe(TileKind.StairsDown);
  });
});
