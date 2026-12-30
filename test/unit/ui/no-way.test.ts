/**
 * T-NEW: "No path" says what holds the job where the map can tell: a locked door, a raised bridge,
 * water, a missing stair (`panels.md` § Jobs, *No path*); with more in the way than two things, or
 * nothing it can name, the general help stays.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { designationWait, jobWait } from '@ui/job-wait';
import { jobBlockText } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const GENERAL = 'No path: no walk leads there from the hall. Water, undug rock or something shut lies between.';

/** A miner at (20,20) outside a yard whose rock walls stand on x and y 30 and 40. */
function yard(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 30; k <= 40; k += 1) for (const [x, y] of [[k, 30], [k, 40], [30, k], [40, k]] as const) w.carve(w.index(x, y, Z), TileKind.Wall);
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), skills: { woodcutting: 10, mining: 10 } });
  for (const labor of ['woodcutting', 'mining']) w.setLabor(dwarf, labor);
  w.spawnItem('pick', 'iron', w.index(20, 21, Z));
  w.spawnItem('axe', 'iron', w.index(21, 21, Z));
  return { w, dwarf, ctx: { readers: w.readers, registry: w.game.registry, strings } };
}
type Yard = ReturnType<typeof yard>;

function command(w: TestWorld, c: Parameters<TestWorld['game']['world']['applyCommand']>[0]): void {
  expect(w.game.world.applyCommand(c)).toEqual({ ok: true });
}

/** The order given and refused a way: what its job says of it, and Look at its tile the same. */
function says({ w, ctx }: Yard, kind: 'chop' | 'channel' | 'smooth', tile: TileIndex): string {
  const jobs = w.readers.of<JobsReader>('11');
  if (jobs.byKey(`${kind}:${tile}`) === undefined) command(w, { type: 'Designate', kind, tiles: [tile], priority: 5 });
  w.until(() => jobs.byKey(`${kind}:${tile}`)?.blockedReason === 'unreachable', 2000);
  const text = jobBlockText(ctx, jobs.byKey(`${kind}:${tile}`)!).long;
  expect(designationWait(ctx, tile)).toBe(text);
  return text;
}

function treeIn({ w }: Yard, x: number, y: number): TileIndex {
  const t = w.index(x, y, Z);
  w.carve(t, TileKind.Tree, w.game.registry.table('materials').index('oak'));
  return t;
}

describe('T-NEW what holds a job with no path', () => {
  it('T-1807: names the furniture across the only way in, and not the rock or a level beside it', () => {
    const y = yard('no-way-coffin');
    const tree = treeIn(y, 35, 35);
    y.w.carve(y.w.index(30, 35, Z), TileKind.Floor);
    y.w.build('coffin', y.w.index(30, 35, Z));
    expect(says(y, 'chop', tree)).toBe(`No path: the coffin at (30,35,z${Z}) stands in the way. Take it down, or go round.`);
  });

  it('names the locked door, then the rock once a wall stands in its place', () => {
    const y = yard('no-way-door');
    const tree = treeIn(y, 35, 35);
    y.w.carve(y.w.index(30, 35, Z), TileKind.Floor);
    const door = y.w.build('door', y.w.index(30, 35, Z));
    command(y.w, { type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    expect(says(y, 'chop', tree)).toBe(`No path: the door at (30,35,z${Z}) is locked. Unlock it to open the way.`);
    y.w.carve(y.w.index(30, 35, Z), TileKind.Wall);
    command(y.w, { type: 'SetDoorMode', buildingId: door, mode: 'open' });
    expect(says(y, 'chop', tree)).toContain('undug rock lies at (');
  });

  it('names the locked door on the very tile the job is done from', () => {
    const y = yard('no-way-own-door');
    const at = y.w.index(30, 35, Z);
    y.w.carve(at, TileKind.Floor, y.w.game.registry.table('materials').index('granite'));
    y.w.setLabor(y.dwarf, 'masonry');
    const door = y.w.build('door', at);
    command(y.w, { type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    expect(says(y, 'smooth', at)).toBe(`No path: the door at (30,35,z${Z}) is locked. Unlock it to open the way.`);
    command(y.w, { type: 'SetDoorMode', buildingId: door, mode: 'open' });
    y.w.until(() => y.w.events('JobCompleted').some((e) => e['jobType'] === 'smooth'), 2400);
  });

  it('names a raised bridge, and the water when there is none', () => {
    const y = yard('no-way-water');
    const { w } = y;
    const tree = treeIn(y, 5, 5);
    const rock = w.map.materialAt(w.index(0, 0, Z - 2));
    for (let x = 0; x < w.map.w; x += 1) {
      w.carve(w.index(x, 10, Z), TileKind.Open, 0);
      w.carve(w.index(x, 10, Z - 1), TileKind.Floor, rock);
      w.setFluid(w.index(x, 10, Z - 1), 7);
    }
    expect(says(y, 'chop', tree)).toMatch(new RegExp(`^No path: deep water lies at \\(\\d+,10,z${Z}\\)\\. A Floor over it is a bridge: \\[b\\] Constructions\\.$`));
    command(w, { type: 'PlaceBuilding', buildingType: 'drawbridge', origin: w.index(20, 9, Z), width: 1, height: 3 });
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    const bridge = system.lastPlacedBuilding;
    system.completeNow(bridge, w.game.registry.table('materials').index('granite'));
    system.buildings.write(bridge, { toggled: true });
    w.map.markChunkDirty(w.index(20, 10, Z), true, true);
    w.step(60);
    expect(says(y, 'chop', tree)).toMatch(/^No path: the drawbridge at \(\d+,\d+,z\d+\) is raised\. Lower it to open the way\.$/);
  });

  it('says no stair or ramp leads to a level that none leads to', () => {
    const y = yard('no-way-level');
    const { w } = y;
    for (let x = 50; x <= 53; x += 1) { w.carve(w.index(x, 50, Z - 2), TileKind.Floor); w.discover(w.index(x, 50, Z - 2)); }
    expect(says(y, 'channel', w.index(52, 50, Z - 2))).toMatch(new RegExp(`^No path: no stair or ramp leads from z${Z} to z${Z - 2} by \\(\\d+,\\d+\\)\\. Cut a stair`));
  });

  it('with air down to the lower level it asks for a stair cut beside the drop: none is built from below, where nobody can go (T-1768, T-1841)', () => {
    const y = yard('no-way-air');
    const { w } = y;
    for (let x = 50; x <= 53; x += 1) for (let z = Z - 2; z <= Z; z += 1) { const t = w.index(x, 50, z); w.carve(t, z === Z - 2 ? TileKind.Floor : TileKind.Open); w.discover(t); }
    expect(says(y, 'channel', w.index(52, 50, Z - 2))).toContain('There is air between them: cut a stair down through the rock beside it, [d] [w].');
  });

  it('with air up to the higher level it names both stairs: up stairs alone lead nowhere (play-test 64)', () => {
    const y = yard('no-way-air-up');
    const { w } = y;
    const rock = w.map.materialAt(w.index(0, 0, Z - 2));
    for (let x = 50; x <= 53; x += 1) { const t = w.index(x, 50, Z + 2); w.carve(t, TileKind.Floor, rock); w.discover(t); }
    const above = w.index(52, 50, Z + 2);
    const both = 'There is air between them: build up stairs below and down stairs right over them, [b] Constructions.';
    expect(says(y, 'channel', above)).toContain(both);
    // What the line asks for, and the half of it that used to be all it asked for.
    w.carve(w.index(49, 50, Z), TileKind.StairsUp, rock);
    w.carve(w.index(49, 50, Z + 1), TileKind.StairsUpDown, rock);
    w.step(2);
    expect(w.reachable(w.index(48, 50, Z), above)).toBe(false);
    w.carve(w.index(49, 50, Z + 2), TileKind.StairsDown, rock);
    w.step(2);
    expect(w.reachable(w.index(48, 50, Z), above)).toBe(true);
  });

  it('names a forbidden tile, and keeps the general help when more than two things hold it', () => {
    const y = yard('no-way-forbidden');
    const { w } = y;
    const tree = treeIn(y, 35, 35);
    w.carve(w.index(30, 35, Z), TileKind.Floor);
    command(w, { type: 'SetTraffic', tiles: [w.index(30, 35, Z)], mode: 'forbidden' });
    expect(says(y, 'chop', tree)).toBe(`No path: traffic is forbidden at (30,35,z${Z}). Paint the traffic there normal: [d], Traffic.`);
    // Three doors, one behind the other, each locked.
    command(w, { type: 'SetTraffic', tiles: [w.index(30, 35, Z)], mode: 'normal' });
    for (const x of [32, 33]) for (let k = 31; k < 40; k += 1) w.carve(w.index(x, k, Z), k === 35 ? TileKind.Floor : TileKind.Wall);
    const doors = [30, 32, 33].map((x) => w.build('door', w.index(x, 35, Z)));
    const lock = (n: number): void => doors.forEach((d, k) => { command(w, { type: 'SetDoorMode', buildingId: d, mode: k < n ? 'locked' : 'open' }); });
    lock(2);
    expect(says(y, 'chop', tree)).toBe(`No path: the door at (30,35,z${Z}) is locked, and beyond that the door at (32,35,z${Z}) is locked.`);
    lock(3);
    w.step(60);
    expect(jobBlockText(y.ctx, { ...w.readers.of<JobsReader>('11').byKey(`chop:${tree}`)!, blockedReason: 'unreachable' }).long).toBe(GENERAL);
  });

  it('an open job that no free dwarf can reach says the same, in the Jobs panel and in Look', () => {
    const y = yard('no-way-open');
    const { w, ctx } = y;
    w.carve(w.index(30, 35, Z), TileKind.Floor);
    const door = w.build('door', w.index(30, 35, Z));
    w.step(1);
    const tree = treeIn(y, 35, 35);
    command(w, { type: 'Designate', kind: 'chop', tiles: [tree], priority: 5 });
    command(w, { type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    w.step(5);
    const job = w.readers.of<JobsReader>('11').byKey(`chop:${tree}`)!;
    expect(job.state).toBe('open');
    const text = `Nobody takes it: no free dwarf with the woodcutting labor can reach it. No path: the door at (30,35,z${Z}) is locked. Unlock it to open the way.`;
    expect(jobWait(ctx, job)).toEqual({ reason: 'unreachable', text });
    expect(designationWait(ctx, tree)).toBe(text);
  });
});
