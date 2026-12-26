/**
 * T-1767: a hall that stands open to a cavern over a drop is closed (03 § The view over a cavern, 14 § Rooms and quality),
 * and those who eat or idle there have a word for it once a season (10 § Needs, A hall with a view).
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { TerrainSystem } from '@systems/terrain';
import type { TerrainReader } from '@systems/terrain/reader';
import { TestWorld } from '../../scenarios/test-world';

const Z = 12;

/** A hall of 5 × 4 at (30..34, 20..23, Z) whose north side is open to a cavern `deep` levels down, with a table and a chair. */
function hall(seed: string, deep: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(30, 20, Z, 5, 4);
  for (let z = Z - deep; z <= Z + 1; z += 1) for (let x = 24; x < 41; x += 1) for (let y = 10; y < 20; y += 1) {
    w.carve(w.index(x, y, z), z === Z - deep ? TileKind.Floor : TileKind.Open);
    w.discover(w.index(x, y, z));
  }
  const tiles: number[] = [];
  for (let y = 20; y < 24; y += 1) for (let x = 30; x < 35; x += 1) tiles.push(w.index(x, y, Z));
  const b14 = w.readers.of<BuildingsReader>('14');
  const zone = (): number => b14.zonesOfType('dining_hall')[0] as number;
  return { w, tiles, b14, zone };
}

describe('T-1767 a room with a view', () => {
  it('an open side over a drop is a balcony; level with the ground, or over a ramp, it is a way in', () => {
    for (const [deep, ramp, open] of [[2, false, 0], [1, false, 0], [0, false, 7], [1, true, 1]] as const) {
      const { w, tiles, b14, zone } = hall(`t1767-${deep}-${String(ramp)}`, deep);
      if (ramp) w.carve(w.index(32, 19, Z - 1), TileKind.Ramp);
      expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'dining_hall', tiles }).ok).toBe(true);
      w.game.step(60);
      expect([deep, ramp, b14.roomDiagnostics(zone())?.openBorder.length]).toEqual([deep, ramp, open]);
      expect(b14.room(zone())?.enclosed).toBe(open === 0);
    }
  });

  it('a shaft is no view, and slits are one', () => {
    const { w } = hall('t1767-slits', 2);
    const terrain = w.readers.of<TerrainReader>('03');
    w.carve(w.index(50, 20, Z), TileKind.Open);
    expect(terrain.isBalcony(w.index(50, 20, Z))).toBe(false);
    const slit = w.index(32, 19, Z);
    w.carve(slit, TileKind.Fortification);
    expect(terrain.isBalcony(slit)).toBe(false);
    expect(terrain.outlook(slit)).toBeGreaterThanOrEqual(0);
    expect(terrain.outlook(w.index(29, 22, Z))).toBe(-1);
  });

  it('is seen by one who stands idle there, once a season, and better with the grove in sight until it is felled', () => {
    const { w, tiles, zone } = hall('t1767-idle', 2);
    const core = (w.game.terrain as TerrainSystem).core;
    core.cavernBreached[1] = true;
    w.zone('dining_hall', tiles);
    const id = w.spawnDwarf({ at: w.index(32, 21, Z) });
    w.until((v) => v.events('ViewWatched').length > 0, 600);
    expect(w.events('ViewWatched')).toMatchObject([{ id, doing: 'idled', grove: false }]);
    const thoughts = (): string[] => w.readers.of<{ thoughts(id: number): readonly { id: string }[] }>('15').thoughts(id).map((t) => t.id);
    expect(thoughts()).toContain('idled_over_the_deep');
    w.game.step(TICKS_PER_DAY);
    expect(w.events('ViewWatched')).toHaveLength(1);
    // A tree of the grove on the cavern's ground, two levels down.
    const reader = w.readers.of<TerrainReader>('03');
    const tree = w.index(31, 12, Z - 2);
    w.carve(tree, TileKind.Tree, core.lanternwood);
    core.grove = [tree];
    expect(reader.groveInSight(w.index(32, 19, Z))).toBe(true);
    w.game.world.entities.add(id, C.Brain, { ...w.game.world.entities.get(id, C.Brain)!, viewSeen: w.readers.calendar.tick - 28 * TICKS_PER_DAY });
    w.until((v) => v.events('ViewWatched').length > 1, 600);
    expect(w.events('ViewWatched')[1]).toMatchObject({ id, grove: true });
    w.step(1);
    expect(thoughts()).toContain('idled_over_the_grove');
    w.carve(tree, TileKind.Floor);
    expect(reader.groveInSight(w.index(32, 19, Z))).toBe(false);
    expect(zone()).toBeGreaterThan(0);
  });
});
