import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { C, ItemFlag } from '@core/components';
import type { JobsReader } from '@systems/jobs';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z } from '../scenarios/three_years_fortress';
import { GALLERY_HATCH_REACH, GALLERY_HATCH_TICKS, GALLERY_WALL_WAIT_TICKS, askGalleryHatch, fireproofWallMaterial, galleryHatch, galleryShut, keepGallery, keepGalleryHatch, type GalleryHost, type HatchShops } from '../scenarios/three_years_army';
import type { WorkshopsReader } from '@systems/workshops';

/**
 * T-898: the three-year script keeps the gallery shut. On `three-years-p4-2` (peril 4) the gallery
 * closed on day 323 with no hatch over its stair, and the mason was asked for one once; on day 372
 * two of its room's walls went and a siege walked in and down the stair into the halls behind the
 * locked second line (52 dead). The mason had no raw stone and the order stood unmade, and the two
 * walls were of logs, burnt by the fire of the siege's powder blast. The script asks for the hatch
 * while it is owed, of a workshop that can make it now; builds the walls of stone or metal; locks the
 * hatch under an alert once nobody is in the room when the marksdwarves do not hold it; and does not
 * man a room with a wall or a slit gone.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

function closedGallery(seed: string): { w: TestWorld; host: GalleryHost; shops: HatchShops } {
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
  const carpenter = w.build('carpenter', w.index(sx - 10, sy - 5, Z));
  // Granite blocks for the gallery's walls (its walls wait for stone or metal).
  w.spawnItem('stone_block', 'granite', w.index(sx - 4, sy + 6, Z), 20);
  const hall: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
  const dining: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx - 6; x <= sx - 2; x += 1) dining.push(w.index(x, y, HALL_Z));
  w.step(1);
  const host: GalleryHost = { cx, cy, z: Z, hallZ: HALL_Z, hearthHallTiles: hall, diningHallTiles: dining, strongSquad: true };
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const buildings = w.readers.of<BuildingsReader>('14');
  const finishAll = (): void => {
    for (let y = sy - 4; y <= sy + 5; y += 1) for (let x = sx + 1; x <= sx + 6; x += 1) {
      const id = buildings.at(w.index(x, y, Z));
      if (id !== 0 && buildings.get(id)?.state !== 'built' && buildings.get(id)?.typeId !== 'hatch') system.completeNow(id, 0, 0);
    }
  };
  keepGallery(w, host, true, true);
  for (let round = 0; round < 4; round += 1) { finishAll(); keepGallery(w, host, true, true); }
  const g = host.gallery!;
  w.carve(g.stair, TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx + 4, sy + 3, z), TileKind.StairsUpDown);
  w.carve(w.index(sx + 4, sy + 3, HALL_Z), TileKind.StairsUp);
  keepGallery(w, host, true, true);
  finishAll();
  keepGallery(w, host, true, true);
  expect(g.phase).toBe('done');
  return { w, host, shops: { forge: 0, mason, carpenter } };
}

const hatchOrders = (w: TestWorld, shop: number, recipeId: string): number => {
  const recipe = w.game.registry.table('recipes').index(recipeId);
  return (w.game.world.entities.get(shop, C.Workshop)?.orders ?? []).filter((o) => o.recipe === recipe).length;
};

describe('T-898 the three-year script keeps the gallery shut', () => {
  it('asks for the hatch while it is owed, of a workshop that can make it now', () => {
    const { w, host, shops } = closedGallery('t898-ask');
    // No stone, no logs: the mason is asked, to make it when stone comes.
    expect(askGalleryHatch(w, host, shops), 'owed: asked').toBe(true);
    expect(hatchOrders(w, shops.mason, 'make_hatch_stone')).toBe(1);
    // The mason's order cannot run, and the carpenter's could: it goes to the carpenter, first in its list.
    w.spawnItem('log', 'oak', w.index(sx - 6, sy - 5, Z), 2);
    const runnable = w.readers.of<WorkshopsReader>('12').isRunnable('make_hatch_wood', shops.carpenter).runnable;
    expect(runnable, 'a log in stock').toBe(true);
    expect(askGalleryHatch(w, host, shops), 'asked where it can be made').toBe(true);
    expect(hatchOrders(w, shops.mason, 'make_hatch_stone'), 'the stuck order is taken off').toBe(0);
    expect(hatchOrders(w, shops.carpenter, 'make_hatch_wood')).toBe(1);
    expect(w.game.world.entities.get(shops.carpenter, C.Workshop)!.orders[0]?.recipe).toBe(w.game.registry.table('recipes').index('make_hatch_wood'));
    expect(askGalleryHatch(w, host, shops), 'not twice while an order that can run stands').toBe(false);
    // The order was made and the hatch carried off: asked again.
    w.game.world.entities.get(shops.carpenter, C.Workshop)!.orders.splice(0);
    expect(askGalleryHatch(w, host, shops), 'asked again').toBe(true);
    // A hatch in hand is put; none is asked for.
    w.game.world.entities.get(shops.carpenter, C.Workshop)!.orders.splice(0);
    const item = w.spawnItem('hatch', 'granite', w.index(sx + 4, sy - 2, Z));
    expect(askGalleryHatch(w, host, shops)).toBe(false);
    // Built, it is owed no more.
    const buildings = w.readers.of<BuildingsReader>('14');
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    system.completeNow(buildings.at(host.gallery!.stair), 0, item);
    expect(galleryHatch(w, host)).not.toBe(0);
    expect(askGalleryHatch(w, host, shops)).toBe(false);
  });

  it('builds the walls of stone or metal where there is some', () => {
    const w = new TestWorld({ seed: 't898-walls', registry: contentRegistry() });
    const at = w.index(10, 10, Z);
    w.discover(at);
    w.spawnItem('log', 'oak', at, 30);
    expect(fireproofWallMaterial(w), 'logs alone: none (the wall is placed of whatever there is)').toBe(-1);
    w.spawnItem('bar', 'steel', at, 10);
    expect(fireproofWallMaterial(w), 'steel is the soldiers\'').toBe(-1);
    w.spawnItem('bar', 'iron', at, 2);
    expect(fireproofWallMaterial(w)).toBe(w.game.registry.table('materials').index('iron'));
    w.spawnItem('raw_stone', 'granite', at, 1);
    expect(fireproofWallMaterial(w), 'stone first').toBe(w.game.registry.table('materials').index('granite'));
    // The gallery's walls are placed of that stone.
    const { w: w2, host } = closedGallery('t898-walls-gallery');
    const buildings = w2.readers.of<BuildingsReader>('14');
    const granite = w2.game.registry.table('materials').index('granite');
    for (const t of host.gallery!.walls) expect(buildings.get(buildings.at(t))?.settings['materialChoice'], 'a wall placed of granite').toBe(granite);
  });

  it('locks the hatch under an alert when the marksdwarves do not hold the gallery, once nobody is in the room', () => {
    const { w, host } = closedGallery('t898-lock');
    const item = w.spawnItem('hatch', 'granite', w.index(sx + 4, sy - 2, Z));
    const buildings = w.readers.of<BuildingsReader>('14');
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    system.completeNow(buildings.at(host.gallery!.stair), 0, item);
    const hatch = galleryHatch(w, host);
    expect(hatch).not.toBe(0);
    keepGalleryHatch(w, host, true, false, [], w.tick);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'nobody in the room: shut for the alert').toBe('locked');
    keepGalleryHatch(w, host, false, false, [], w.tick);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'calm: open').toBe('open');
    w.spawnDwarf({ at: w.index(sx + 4, sy - 1, Z) });
    w.step(1);
    keepGalleryHatch(w, host, true, false, [], w.tick);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'a dwarf in the room goes down first').toBe('open');
  });

  it('places a wall again of whatever there is once its wall of stone stalls', () => {
    const w = new TestWorld({ seed: 't898-stall', registry: contentRegistry() });
    for (let y = sy - 12; y <= sy + 10; y += 1) for (let x = sx - 12; x <= sx + 9; x += 1) w.discover(w.index(x, y, Z));
    w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
    for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
    w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
    w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
    const blocks = w.spawnItem('stone_block', 'granite', w.index(sx - 4, sy + 6, Z), 20);
    w.spawnDwarf({ at: w.index(sx - 4, sy + 5, Z) });
    w.step(1);
    const hall: number[] = [];
    for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
    const host: GalleryHost = { cx, cy, z: Z, hallZ: HALL_Z, hearthHallTiles: hall, diningHallTiles: [], strongSquad: true };
    keepGallery(w, host, true, true);
    const buildings = w.readers.of<BuildingsReader>('14');
    const wall = host.gallery!.walls.find((t) => buildings.get(buildings.at(t))?.typeId === 'wall')!;
    const granite = w.game.registry.table('materials').index('granite');
    expect(buildings.get(buildings.at(wall))?.settings['materialChoice']).toBe(granite);
    // The granite goes (forbidden here; carried off or out of reach, in a game).
    w.game.world.entities.get(blocks, C.Item)!.flags |= ItemFlag.Forbidden;
    // Nobody takes the walls up for a day: their builds wait for stone that is not to hand.
    w.step(GALLERY_WALL_WAIT_TICKS);
    expect(w.readers.of<JobsReader>('11').byKey(`build:${buildings.at(wall)}`)?.state).toBe('open');
    keepGallery(w, host, true, true);
    expect(host.gallery!.anyWall, 'taken down and placed again').toContain(wall);
    expect(buildings.get(buildings.at(wall))?.settings['materialChoice'], 'of whatever there is').toBe(0);
  });

  it('counts the room open once a wall or a slit is gone', () => {
    const { w, host } = closedGallery('t898-shut');
    expect(galleryShut(w, host)).toBe(true);
    const buildings = w.readers.of<BuildingsReader>('14');
    // A wall burnt out: its tile is floor again and its building gone.
    const wall = host.gallery!.walls[0]!;
    w.carve(wall, TileKind.Floor);
    w.step(1);
    expect(buildings.at(wall) === 0 || buildings.get(buildings.at(wall))?.state !== 'built').toBe(true);
    expect(galleryShut(w, host)).toBe(false);
  });
});

/**
 * T-1224: the gallery holds no drink or food, and its hatch locked under the marksdwarves shut them
 * in with nothing (10 § Eating and drinking). On `three-years-p2-4` a marksdwarf stood two days in the
 * locked gallery of a four-day raid alert, thirst 100, with 700 drinks in the halls below. The hatch
 * stands open while a marksdwarf in the room has a hunger or a thirst past its hold mark, and for
 * `GALLERY_HATCH_TICKS` after, for his way down to the halls and back.
 */
describe('T-1224 the gallery lets a thirsty marksdwarf down', () => {
  it('opens the locked hatch for a marksdwarf past his hold mark, and locks it again once he is back or the time is out', () => {
    const { w, host } = closedGallery('t1224-relief');
    const item = w.spawnItem('hatch', 'granite', w.index(sx + 4, sy - 2, Z));
    const buildings = w.readers.of<BuildingsReader>('14');
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    system.completeNow(buildings.at(host.gallery!.stair), 0, item);
    const hatch = galleryHatch(w, host);
    expect(hatch).not.toBe(0);
    const mark = w.spawnDwarf({ at: w.index(sx + 4, sy - 1, Z) });
    w.setNeed(mark, 'thirst', 30);
    w.step(1);
    // The alert rose long ago and the marksdwarf holds the gallery: locked.
    const since = w.tick - 2 * GALLERY_HATCH_TICKS;
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'manned, thirst 30: locked').toBe('locked');
    // His thirst past its hold mark (67.5): open, for him to go down and drink.
    w.setNeed(mark, 'thirst', 70);
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'thirst 70: open').toBe('open');
    // Gone down and drunk: it stays open for his way back.
    w.movement.teleport(mark, w.index(sx + 4, sy, HALL_Z));
    w.setNeed(mark, 'thirst', 0);
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'below, on his way back: open').toBe('open');
    // Back in the room: locked.
    w.movement.teleport(mark, w.index(sx + 4, sy - 1, Z));
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'back: locked').toBe('locked');
    // A hunger past its mark opens it too; a marksdwarf who does not come back is locked out once the time is out.
    w.setNeed(mark, 'hunger', 70);
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'hunger 70: open').toBe('open');
    w.movement.teleport(mark, w.index(sx + 4, sy, HALL_Z));
    w.setNeed(mark, 'hunger', 0);
    w.step(GALLERY_HATCH_TICKS);
    w.movement.teleport(mark, w.index(sx + 4, sy, HALL_Z));
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'away past the time: locked').toBe('locked');
  });
});

/**
 * T-1466: a siege's ladder lands in the gallery's room over its one-course walls (18 § Siege breakers,
 * ladders). On `three-years-p4-4` at shift 100 the hatch stood open for a thirsty marksdwarf (T-1224)
 * as the siege came, and its ladder crews came down the stair into the halls behind the locked second
 * line (43 dead). An open hatch locks at once when a hostile comes near the room.
 * T-1541: a siege stood five days beside the gate, and a marksdwarf in the locked room parched. He is let down
 * with a hostile near while the room is shut, no ladder is at it and no hostile is in it; the hatch locks behind him.
 */
describe('T-1466, T-1541 the gallery\'s hatch with a hostile near the room', () => {
  it('lets a thirsty marksdwarf down and locks behind him; stays locked with a ladder at the wall, a raider in the room or a wall gone', () => {
    const { w, host } = closedGallery('t1466-near');
    const item = w.spawnItem('hatch', 'granite', w.index(sx + 4, sy - 2, Z));
    const buildings = w.readers.of<BuildingsReader>('14');
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    system.completeNow(buildings.at(host.gallery!.stair), 0, item);
    const hatch = galleryHatch(w, host);
    const mark = w.spawnDwarf({ at: w.index(sx + 4, sy - 1, Z) });
    w.setNeed(mark, 'thirst', 70);
    w.step(1);
    const since = w.tick - 2 * GALLERY_HATCH_TICKS;
    // Thirst past his hold mark, nobody near: open (T-1224).
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'relief, nobody near: open').toBe('open');
    // A raider comes within reach of the room, outside its walls: open still for the one in the room.
    const room = host.gallery!.room;
    const xs = room.map((t) => w.map.xOf(t));
    const raider = w.spawnCreature('gloam_warrior', w.index(Math.max(...xs) + GALLERY_HATCH_REACH - 1, w.map.yOf(room[0]!), Z), 'hostile:gloam');
    w.game.world.entities.add(raider, C.Hostile, { partyId: 0, role: 'ladder', behaviorState: 'wait', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    const mode = (): string | undefined => {
      keepGalleryHatch(w, host, true, true, [mark], since);
      w.step(1);
      return buildings.get(hatch)?.mode as string | undefined;
    };
    expect(mode(), 'raider near, the room shut: open for him').toBe('open');
    // Gone down: locked behind him at once, not after `GALLERY_HATCH_TICKS`.
    w.movement.teleport(mark, w.index(sx + 4, sy, HALL_Z));
    expect(mode(), 'below, raider near: locked').toBe('locked');
    w.movement.teleport(mark, w.index(sx + 4, sy - 1, Z));
    w.setNeed(mark, 'thirst', 30);
    expect(mode(), 'not thirsty, raider near: locked').toBe('locked');
    w.setNeed(mark, 'thirst', 70);
    // A ladder: its crew only on the way, then raising it, up, and broken.
    const wall = host.gallery!.walls[0]!;
    const party = w.game.world.entities.create('party');
    const ladder = (state: string, working: boolean): void => {
      w.game.world.entities.add(party, C.Party, { members: [], loot: [], breach: { ladder: { ladder: state, working, tile: wall, landing: room[0], stands: [], targetId: 0, done: 0, plannedTick: 0 } } } as never);
    };
    ladder('carried', false);
    expect(mode(), 'the crew on the way: open').toBe('open');
    ladder('carried', true);
    expect(mode(), 'being raised: locked').toBe('locked');
    ladder('up', false);
    expect(mode(), 'up: locked').toBe('locked');
    ladder('broken', false);
    expect(mode(), 'broken: open').toBe('open');
    w.game.world.entities.destroy(party);
    // A raider in the room itself.
    const inside = w.spawnCreature('gloam_warrior', room[0]!, 'hostile:gloam');
    w.game.world.entities.add(inside, C.Hostile, { ...w.game.world.entities.get(raider, C.Hostile)! });
    keepGalleryHatch(w, host, true, true, [mark], since);
    w.step(1);
    expect(buildings.get(hatch)?.mode, 'one in the room: locked').toBe('locked');
    w.game.world.entities.destroy(inside);
    // A wall gone with the raider near: locked, until he is gone too.
    w.game.world.entities.destroy(buildings.at(wall));
    w.step(1);
    expect(galleryShut(w, host)).toBe(false);
    expect(mode(), 'a wall gone: locked').toBe('locked');
    w.game.world.entities.destroy(raider);
    w.step(1);
    w.setNeed(mark, 'thirst', 70);
    expect(mode(), 'raider gone: open').toBe('open');
  });
});
