/**
 * T-1764: a cavern has several halls, and each is seen whole when a dig meets it (`03` § Discovery): the first with the
 * breach, a further one with a line of its own and nothing else, and a nook without one.
 */
import { describe, expect, it } from 'vitest';
import { HeadlessGame } from '@app/headless';
import { contentRegistry } from '@content/loader';
import type { GameEvent } from '@core/events';
import { FluidType, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { TerrainSystem } from '@systems/terrain';
import { AnnouncementLog } from '@ui/announcements';
import { registry, strings } from '../ui/ui-fixture';

const GRANITE = contentRegistry().table('materials').index('granite');

/** Rock with two halls of cavern two, a gallery's end between them, a nook, and a sunk lake in the second hall. */
function twoHalls(): { g: HeadlessGame; map: Map3D; seen: GameEvent[]; put: (x: number, y: number, z: number, kind: TileKind) => TileIndex } {
  const map = new Map3D(40, 24, 30);
  const put = (x: number, y: number, z: number, kind: TileKind): TileIndex => {
    const i = map.index(x, y, z);
    map.kind[i] = kind;
    map.material[i] = kind === TileKind.Open ? 0 : GRANITE;
    map.flags[i] = 0;
    return i;
  };
  for (let z = 0; z < 30; z += 1) for (let y = 0; y < 24; y += 1) for (let x = 0; x < 40; x += 1) put(x, y, z, TileKind.Wall);
  const hall = (x0: number, x1: number, y0: number, y1: number): void => {
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
      put(x, y, 10, TileKind.Floor);
      put(x, y, 11, TileKind.Open);
      put(x, y, 12, TileKind.Open);
    }
  };
  hall(3, 10, 4, 11);
  hall(20, 30, 4, 11);
  hall(14, 15, 18, 19);
  for (let x = 25; x <= 27; x += 1) {
    put(x, 7, 10, TileKind.Open);
    map.fluid[put(x, 7, 9, TileKind.Floor)] = Map3D.packFluid(7, FluidType.Water);
  }
  const g = new HeadlessGame({ seed: 't1764', map });
  const seen: GameEvent[] = [];
  g.world.onEvents((batch) => seen.push(...batch));
  return { g, map, seen, put };
}

describe('T-1764 another hall of the same cavern', () => {
  it('is seen whole when a dig meets it, with a line of its own, and no second breach', () => {
    const { g, map, seen, put } = twoHalls();
    const core = (g.terrain as TerrainSystem).core;
    const at = (x: number, y: number, z: number): boolean => map.hasFlag(map.index(x, y, z), TileFlag.Discovered);
    expect(core.checkBreach(put(11, 8, 11, TileKind.Floor))).toBe(2);
    g.step(1);
    expect([at(5, 5, 11), at(5, 5, 10), at(25, 9, 11)]).toEqual([true, true, false]);

    // The gallery reaches the eastern hall.
    expect(core.checkBreach(put(19, 8, 11, TileKind.Floor))).toBe(0);
    g.step(1);
    for (let x = 20; x <= 30; x += 1) for (let y = 4; y <= 11; y += 1) expect(at(x, y, 10) && at(x, y, 12), `${x},${y}`).toBe(true);
    expect(at(26, 7, 9), 'its lake').toBe(true);
    expect(seen.filter((e) => e.type === 'CavernBreached')).toHaveLength(1);
    const halls = seen.filter((e) => e.type === 'CavernHallSeen');
    expect(halls).toHaveLength(1);
    const log = new AnnouncementLog(strings, registry);
    log.register(g.world.registrations.announcements);
    const line = log.announce(halls[0] as GameEvent, g.world.readers, g.tick)?.line;
    expect(line?.severity).toBe('alert');
    expect(line?.text).toMatch(/^The second cavern goes on here: a hall we had not seen, by \(20,8,z10\)\.$/); // its dry ground nearest the dig (T-1777)

    // A nook is seen without a word, and a tile dug beside a hall already seen says nothing.
    core.checkBreach(put(16, 18, 11, TileKind.Floor));
    core.checkBreach(put(19, 5, 11, TileKind.Floor));
    g.step(1);
    expect(at(14, 19, 12)).toBe(true);
    expect(seen.filter((e) => e.type === 'CavernHallSeen')).toHaveLength(1);
  });

  it('two halls one dig meets are both seen, and told as one breach', () => {
    const { g, map, seen, put } = twoHalls();
    const core = (g.terrain as TerrainSystem).core;
    // An arm of the eastern hall; the dug tile meets it and the western hall at a corner each, so nothing joins the two.
    for (let x = 12; x <= 22; x += 1) put(x, 13, 11, TileKind.Open);
    put(22, 12, 11, TileKind.Open);
    const dug = put(11, 12, 11, TileKind.Floor);
    expect(core.checkBreach(dug)).toBe(2);
    g.step(1);
    expect(map.hasFlag(map.index(5, 5, 11), TileFlag.Discovered)).toBe(true);
    expect(map.hasFlag(map.index(28, 9, 11), TileFlag.Discovered)).toBe(true);
    expect(seen.filter((e) => e.type === 'CavernHallSeen')).toEqual([]);
  });
});
