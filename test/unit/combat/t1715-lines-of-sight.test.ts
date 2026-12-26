/** T-1715: the many lines of one shooter are the lines drawn one by one (16 § Ranged combat, line of sight). */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z, HeadlessGame } from '@app/headless';
import { TileKind } from '@core/map3d';
import { RngStream } from '@core/rng';
import { linesOfSightFrom, lineOfSightRanged } from '@systems/combat/ranged';

describe('T-1715 linesOfSightFrom', () => {
  it('sees what lineOfSightRanged sees, over broken ground, on its level and the one below', () => {
    const { map } = new HeadlessGame({ seed: 't1715', world: 'flat-test', embark: 'none' }).world;
    const rng = RngStream.forStream('t1715', 'ground');
    const kinds = [TileKind.Wall, TileKind.Tree, TileKind.Boulder, TileKind.Fortification, TileKind.Fortification, TileKind.Open];
    const seen = { yes: 0, no: 0 };
    const wrong: string[] = [];
    for (let round = 0; round < 12; round += 1) {
      for (const z of [Z, Z + 1]) for (let y = 10; y < 40; y += 1) for (let x = 10; x < 40; x += 1) map.kind[map.index(x, y, z)] = rng.int(0, 4) === 0 ? (kinds[rng.int(0, kinds.length - 1)] as number) : TileKind.Floor;
      // Whoever is above stands on a floor beside a fortification.
      map.kind[map.index(25, 24, Z + 1)] = TileKind.Floor;
      map.kind[map.index(26, 24, Z + 1)] = TileKind.Fortification;
      for (const from of [map.index(25, 25, Z), map.index(rng.int(12, 38), rng.int(12, 38), Z), map.index(25, 24, Z + 1)]) {
        for (const z of map.zOf(from) === Z ? [Z] : [Z + 1, Z]) {
          const sees = linesOfSightFrom(map, from, z, 12);
          for (let y = map.yOf(from) - 12; y <= map.yOf(from) + 12; y += 1) for (let x = map.xOf(from) - 12; x <= map.xOf(from) + 12; x += 1) {
            const to = map.index(x, y, z);
            if (z !== map.zOf(from) && map.kindAt(to) === TileKind.Open) continue;
            const [is, was] = [sees(x, y), lineOfSightRanged(map, from, to, 12)];
            seen[was ? 'yes' : 'no'] += 1;
            if (is !== was) wrong.push(`${round}: ${map.xOf(from)},${map.yOf(from)},${map.zOf(from)} to ${x},${y},${z}: ${String(is)}`);
          }
        }
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(Math.min(seen.yes, seen.no)).toBeGreaterThan(1000);
  });
});
