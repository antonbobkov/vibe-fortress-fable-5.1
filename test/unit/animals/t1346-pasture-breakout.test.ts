/**
 * T-1346: a hungry grazer on a bare pasture breaks out (08 § Pastures and feeding, *Breaking out*). With
 * no grass left for it in its pasture it grazes where an unassigned grazer would (about the wagon by day,
 * after the hall), keeps its pasture, and goes back once the pasture has grass again. The log says so once
 * per pasture per season: "The sheep broke out of Pasture #1 to find grass."
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { TAME_AMBLE_RADIUS } from '@systems/animals/constants';
import type { AnimalsReader } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const H = Z - 2;

/** T-683's world: a hall two levels down with stairs up, the wagon outdoors on grass, and a bare pasture to the west. */
function world(seed: string, withHall = true): { w: TestWorld; wagon: TileIndex; pasture: TileIndex[]; zoneId: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const map = w.game.map;
  w.digRoom(10, 10, H, 8, 8);
  w.carve(map.index(9, 13, H), TileKind.StairsUp);
  w.carve(map.index(9, 13, H + 1), TileKind.StairsUpDown);
  w.carve(map.index(9, 13, Z), TileKind.StairsDown);
  for (let z = H; z <= Z; z += 1) for (let y = 2; y < 30; y += 1) for (let x = 2; x < 34; x += 1) w.discover(map.index(x, y, z));
  const hall: TileIndex[] = [];
  for (let y = 10; y < 18; y += 1) for (let x = 10; x < 18; x += 1) hall.push(map.index(x, y, H));
  if (withHall) {
    w.build('hearth', map.index(14, 14, H), 'granite');
    w.zone('hearth_hall', hall);
  }
  const wagon = map.index(24, 22, Z);
  w.dwarves.wagonTile = wagon;
  for (let y = 16; y < 29; y += 1) for (let x = 18; x < 31; x += 1) map.setFlag(map.index(x, y, Z), TileFlag.Grass, true);
  // The pasture: 6 × 4 tiles of bare ground, more than 6 tiles from any grass.
  const pasture: TileIndex[] = [];
  for (let y = 3; y < 7; y += 1) for (let x = 3; x < 9; x += 1) pasture.push(map.index(x, y, Z));
  const zoneId = w.zone('pasture', pasture);
  w.step(1);
  expect(w.readers.of<BuildingsReader>('14').hearthHallTiles().length > 0).toBe(withHall);
  expect(w.reachable(pasture[0]!, wagon)).toBe(true);
  return { w, wagon, pasture, zoneId };
}

function far(w: TestWorld, a: TileIndex, b: TileIndex): number {
  const m = w.game.map;
  return Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b)));
}

function hungry(w: TestWorld, id: EntityId, condition: number): void {
  w.game.world.entities.add(id, C.Tame, { ...w.game.world.entities.get(id, C.Tame)!, condition });
}

describe('T-1346 a hungry grazer breaks out of a bare pasture', () => {
  it('grazes about the wagon by day, keeps its pasture, and the log says so once', () => {
    const { w, wagon, pasture, zoneId } = world('t1346-out');
    const sheep = [0, 1].map((k) => w.spawnTame('sheep', pasture[k * 5]!));
    for (const id of sheep) expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: id, zoneId }).ok).toBe(true);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const text: string[] = [];
    w.game.world.onEvents((batch) => { for (const e of batch) { const done = log.announce(e, w.readers, w.readers.calendar.tick); if (done !== null) text.push(done.line.text); } });
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    for (const id of sheep) hungry(w, id, 70);
    const grazed = new Set<EntityId>();
    for (let k = 0; k < 16; k += 1) {
      w.step(25);
      if (!w.readers.calendar.isDaylight) break;
      for (const id of sheep) {
        const at = w.game.movement.tileOf(id);
        if (w.game.map.zOf(at) === Z && far(w, at, wagon) <= TAME_AMBLE_RADIUS && w.game.map.hasFlag(at, TileFlag.Grass)) grazed.add(id);
      }
    }
    expect([...grazed].sort()).toEqual([...sheep].sort());
    for (const id of sheep) {
      expect(w.game.world.entities.get(id, C.Tame)!.condition, `sheep ${id} fed`).toBeLessThan(70);
      expect(w.readers.of<AnimalsReader>('08').pastureOf(id), 'the assignment stays').toBe(zoneId);
    }
    const lines = w.events('PastureBrokenOut');
    expect(lines.length, 'once per pasture per season').toBe(1);
    expect(lines[0]!['zoneId']).toBe(zoneId);
    expect(text).toContain('The sheep broke out of Pasture #1 to find grass.');
  });

  it('goes back to its pasture once the pasture has grass again', () => {
    const { w, pasture, zoneId } = world('t1346-back');
    const cow = w.spawnTame('cow', pasture[0]!);
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: cow, zoneId }).ok).toBe(true);
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    hungry(w, cow, 70);
    w.step(300);
    expect(pasture, 'out of its bare pasture').not.toContain(w.game.movement.tileOf(cow));
    // The pasture regrows: hungry again, the cow walks back to it and eats there.
    for (const tile of pasture) w.game.map.setFlag(tile, TileFlag.Grass, true);
    hungry(w, cow, 70);
    w.until((x) => pasture.includes(x.game.movement.tileOf(cow)), 600);
    // Fed, it stays on its pasture (it does not go back out to the wagon).
    w.step(300);
    expect(pasture).toContain(w.game.movement.tileOf(cow));
  });

  it('a fed grazer on a bare pasture stays on it', () => {
    const { w, pasture, zoneId } = world('t1346-fed');
    const goat = w.spawnTame('goat', pasture[0]!);
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: goat, zoneId }).ok).toBe(true);
    hungry(w, goat, 0);
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    hungry(w, goat, 0);
    w.step(200);
    expect(pasture).toContain(w.game.movement.tileOf(goat));
    expect(w.events('PastureBrokenOut')).toEqual([]);
  });

  it('before the hall a hungry grazer stays on its bare pasture', () => {
    const { w, pasture, zoneId } = world('t1346-nohall', false);
    const cow = w.spawnTame('cow', pasture[0]!);
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: cow, zoneId }).ok).toBe(true);
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    hungry(w, cow, 70);
    w.step(300);
    expect(pasture).toContain(w.game.movement.tileOf(cow));
    expect(w.events('PastureBrokenOut')).toEqual([]);
  });
});

describe('T-1355 a grazed-out pasture rests until its grass is back to its mark', () => {
  /** Pasture tiles grass (the first `grass`) or bare soil waiting for grass (07's `bareSoil`), so the ground is all 24. */
  function ground(w: TestWorld, pasture: readonly TileIndex[], grass: number): void {
    const bare = (w.game.world.scheduler.byId('07') as unknown as { bareSoil: TileIndex[] }).bareSoil;
    pasture.forEach((tile, k) => {
      w.game.map.setFlag(tile, TileFlag.Grass, k < grass);
      if (k >= grass && !bare.includes(tile)) bare.push(tile);
    });
    bare.sort((a, b) => a - b);
  }

  it('a hungry cow out of a pasture with 2 tufts of 24 stays out and leaves them; at 12 (half its ground) it goes back', () => {
    const { w, wagon, pasture, zoneId } = world('t1355-rest');
    const cow = w.spawnTame('cow', wagon);
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: cow, zoneId }).ok).toBe(true);
    ground(w, pasture, 2);
    expect(w.readers.of<AnimalsReader>('08').pastureRest(zoneId)).toEqual({ grass: 2, mark: 12, resting: true });
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    hungry(w, cow, 70);
    w.step(300);
    expect(pasture, 'out, while its pasture rests').not.toContain(w.game.movement.tileOf(cow));
    expect(pasture.slice(0, 2).every((tile) => w.game.map.hasFlag(tile, TileFlag.Grass)), 'the tufts left to regrow from').toBe(true);
    expect(w.events('PastureBrokenOut'), 'resting is no break-out').toEqual([]);
    ground(w, pasture, 12);
    expect(w.readers.of<AnimalsReader>('08').pastureRest(zoneId).resting).toBe(false);
    hungry(w, cow, 70);
    w.until((x) => pasture.includes(x.game.movement.tileOf(cow)), 600);
  });
});

describe('T-1371 before the hall a starving grazer leaves its bare pasture', () => {
  it('starving, it walks out, eats grass about the wagon and stays out while the pasture is bare; regrown, it goes back', () => {
    const { w, wagon, pasture, zoneId } = world('t1371-out', false);
    const goat = w.spawnTame('goat', pasture[0]!);
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: goat, zoneId }).ok).toBe(true);
    w.until((x) => x.readers.calendar.isDaylight, 2400);
    hungry(w, goat, 100);
    let grazedOut = false;
    for (let k = 0; k < 40 && !grazedOut; k += 1) {
      w.step(25);
      const at = w.game.movement.tileOf(goat);
      grazedOut = !pasture.includes(at) && far(w, at, wagon) <= TAME_AMBLE_RADIUS && w.game.world.entities.get(goat, C.Tame)!.condition < 100;
    }
    expect(grazedOut, 'out of its bare pasture and fed on grass about the wagon').toBe(true);
    expect(w.readers.of<AnimalsReader>('08').pastureOf(goat), 'the assignment stays').toBe(zoneId);
    expect(w.events('PastureBrokenOut').map((e) => e['zoneId'])).toEqual([zoneId]);
    // Fed but still hungry, it stays out while the pasture has nothing for it.
    hungry(w, goat, 70);
    w.step(300);
    expect(pasture).not.toContain(w.game.movement.tileOf(goat));
    // The pasture regrows: it goes back and eats there.
    for (const tile of pasture) w.game.map.setFlag(tile, TileFlag.Grass, true);
    hungry(w, goat, 70);
    w.until((x) => pasture.includes(x.game.movement.tileOf(goat)), 600);
  });
});
