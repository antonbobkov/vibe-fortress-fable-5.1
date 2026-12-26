/**
 * T-1757: a dig on a natural ramp levels it (03 § Tile transitions), and the words that send the player there (24 § Input
 * model, 14 § UI). T-1758: whoever lets deep water in stands on the dry side (03 § Digging as a job, Away from the water).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings/reader';
import { TerrainFacts } from '@systems/terrain/facts';
import { precondition } from '@systems/terrain/rules/transitions';
import { blockedText } from '@ui/messages';
import { DesignateTool } from '@ui/panels/designate';
import { strings } from './ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

/** A canal of `n` tiles channelled from the surface at (30,20): ramps at its bottom, rock at its sides. */
function canal(seed: string, n = 3) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ramps: number[] = [];
  for (let x = 30; x < 30 + n; x += 1) {
    w.carve(w.index(x, 20, Z), TileKind.Open);
    w.carve(w.index(x, 20, Z - 1), TileKind.Ramp);
    ramps.push(w.index(x, 20, Z - 1));
  }
  for (let x = 28; x < 32 + n; x += 1) for (let y = 18; y < 23; y += 1) for (const z of [Z, Z - 1]) w.discover(w.index(x, y, z));
  const facts = new TerrainFacts(w.game.registry);
  const plan = (a: [number, number], b: [number, number]) => {
    const tool = new DesignateTool();
    tool.choose('d');
    return tool.plan({ map: w.readers.map, precondition: (i, k) => precondition(w.map, i, k, facts) }, { x: a[0], y: a[1], z: Z - 1 }, { x: b[0], y: b[1], z: Z - 1 });
  };
  return { w, ramps, plan };
}

function miner(w: TestWorld, at: number): number {
  const id = w.spawnDwarf({ at, skills: { mining: 5 } });
  const pick = w.spawnItem('pick', 'iron', at);
  w.game.world.services.items?.attachToCarrier(pick, id);
  w.game.world.entities.add(id, C.Worker, { ...w.game.world.entities.get(id, C.Worker)!, toolId: pick });
  return id;
}

describe('T-1757 a dig levels a ramp', () => {
  it('a canal cut from above is levelled from the bank, drops nothing, and takes its gate', () => {
    const { w, ramps, plan } = canal('t1757-canal');
    const material = w.map.materialAt(ramps[1] as number);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    const ghost = (): Parameters<typeof blockedText>[2] => w.readers.of<BuildingsReader>('14').ghost('floodgate_building', ramps[1] as number, 0);
    expect(blockedText(env, 'floodgate_building', ghost())).toBe('stands on no ramp: level it with Dig [d]');
    const id = miner(w, w.index(31, 19, Z));
    const items = w.game.world.entities.with(C.Item).length;
    const box = plan([30, 20], [32, 20]);
    expect(box).toMatchObject({ designated: 3, levels: 3, skipped: [] });
    for (const c of box.commands) expect(w.game.world.applyCommand(c).ok).toBe(true);
    let below = false;
    w.until(() => {
      if (w.game.world.entities.get(id, C.Position)?.z !== Z) below = true;
      return ramps.every((t) => w.map.kindAt(t) === TileKind.Floor);
    }, 2400);
    expect(below).toBe(false);
    expect(ramps.map((t) => w.map.materialAt(t))).toEqual([material, material, material]);
    expect(w.game.world.entities.with(C.Item)).toHaveLength(items);
    expect(blockedText(env, 'floodgate_building', ghost())).toBeNull();
  });

  it('a box with rock in it leaves the ramps, and says so', () => {
    const { plan } = canal('t1757-rock');
    const box = plan([30, 20], [32, 21]);
    expect(box).toMatchObject({ designated: 3, skipped: [{ reason: 'ui.status.skip.ramp_kept', n: 3 }] });
    expect(box.levels).toBeUndefined();
  });

  it('a built ramp is not dug', () => {
    const { w, ramps, plan } = canal('t1757-built', 1);
    w.map.setFlag(ramps[0] as number, TileFlag.Constructed, true);
    expect(plan([30, 20], [30, 20]).designated).toBe(0);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(blockedText(env, 'floodgate_building', w.readers.of<BuildingsReader>('14').ghost('floodgate_building', ramps[0] as number, 0))).toBe('stands on no ramp: take the built ramp down with Remove first');
  });
});

describe('T-1758 whoever lets the water in stands away from it', () => {
  it('digs the last wall from the far side, and steps off a channel to the far side', () => {
    const w = new TestWorld({ seed: 't1758-wall', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const z = 28;
    // A tank of water at (20..21,20), a wall at (22,20) to open, and a room round the wall's other three sides.
    w.digRoom(22, 19, z, 4, 3);
    w.carve(w.index(22, 20, z), TileKind.Wall, w.map.materialAt(w.index(27, 20, z)));
    w.digRoom(20, 20, z, 2, 1);
    for (const x of [20, 21]) w.setFluid(w.index(x, 20, z), 7);
    for (let x = 19; x < 27; x += 1) for (let y = 18; y < 23; y += 1) w.discover(w.index(x, y, z));
    w.carve(w.index(21, 19, z), TileKind.Wall);
    const id = miner(w, w.index(22, 19, z));
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [w.index(22, 20, z)], priority: 1 }).ok).toBe(true);
    let last = -1;
    w.until(() => {
      const p = w.game.world.entities.get(id, C.Position);
      if (w.map.kindAt(w.index(22, 20, z)) === TileKind.Wall && p !== undefined) last = p.x;
      return w.map.kindAt(w.index(22, 20, z)) === TileKind.Floor;
    }, 1200);
    expect(last).toBe(23);
  });
});
