import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ThreatsReader } from '@systems/threats';
import { cisternWork, lookAtCistern, type CisternPlan, type Col } from '../scenarios/cistern-well';
import { TestWorld } from '../scenarios/test-world';
import { floodgateWanted } from '../scenarios/three_years_cistern';
import { closeOpenWay } from '../scenarios/three_years_open_way';
import { orderDoors, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-1857: the three-year script and a way in it left open. In `three-years-p1-2` (`2ee1f345c`) the brook-side stair of a
 * cistern met the tile of a floodgate that was never built, and a siege walked down it into the halls.
 */

/** A hall under the grass with its hearth, the gate's stair at (25, 18) behind a door that locks on alert, and a second stair at (40, 24) with a drift of `drift` tiles to the hall. */
function hallWithBackDoor(seed: string): { w: TestWorld; state: FortressState; under: (x: number, y: number) => TileIndex } {
  const w = new TestWorld({ world: 'flat-test', seed, surfaceWildlife: 'none' });
  w.forceWeather('clear');
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z - 1);
  w.digRoom(25, 21, Z - 1, 8, 8);
  for (const [x, y] of [[25, 18], [40, 24]] as const) {
    w.carve(w.index(x, y, Z), TileKind.StairsDown);
    w.carve(under(x, y), TileKind.StairsUp);
  }
  for (const y of [19, 20]) w.carve(under(25, y), TileKind.Floor);
  for (let x = 33; x < 40; x += 1) w.carve(under(x, 24), TileKind.Floor);
  for (let x = 20; x <= 44; x += 1) for (let y = 17; y <= 32; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  const door = w.build('door', under(25, 20), 'granite');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' });
  w.step(2);
  return { w, under, state: { cx: 19, cy: 12, z: Z } as unknown as FortressState };
}

const look = (w: TestWorld, state: FortressState): void => closeOpenWay(w, state, w.game.world.fortress.alert === 'calm');
const alert = (w: TestWorld, level: 'hearth' | 'calm'): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level } as never).ok).toBe(true); };

describe('T-1857 the script closes the way in that the alert names', () => {
  it('walls the drift beside the stair once the alert is Calm, and not before', () => {
    const { w, state, under } = hallWithBackDoor('t1857-way');
    const threats = w.readers.of<ThreatsReader>('18');
    const buildings = w.readers.of<BuildingsReader>('14');
    look(w, state);
    expect(state.openWay?.open, 'nothing is read before an alert').toBe(false);
    alert(w, 'hearth');
    w.step(400);
    look(w, state);
    expect(state.openWay?.open).toBe(true);
    expect(buildings.byType('wall')).toEqual([]);
    alert(w, 'calm');
    w.step(1);
    look(w, state);
    const walls = buildings.byType('wall');
    expect(walls.map((id) => buildings.get(id)?.footprint[0])).toEqual([under(39, 24)]);
    w.carve(under(39, 24), TileKind.Wall);
    w.step(TICKS_PER_DAY);
    expect(threats.hallWay()).toBe('shut');
    look(w, state);
    expect(state.openWay?.open).toBe(false);
  });
});

/** The cistern of `three-years-p1-2` moved to level ground: a tunnel of three tiles, the stair's foot beside the floodgate's own tile. */
function shortCistern(): CisternPlan {
  const L = Z - 5;
  const c = (x: number, y: number): Col => ({ x, y });
  const cistern: Col[] = [];
  for (let y = 23; y <= 25; y += 1) for (let x = 33; x <= 35; x += 1) cistern.push(c(x, y));
  return { bz: Z - 1, hallZ: L + 3, cisternZ: L, p: c(29, 24), s: c(30, 24), t: c(30, 25), f: c(31, 24), w: c(34, 24), a: c(34, 25),
    tops: { p: Z, s: Z, t: Z }, tunnel: [c(30, 24), c(31, 24), c(32, 24)], gate: 1, cistern };
}

describe('T-1857 the cistern is no back door', () => {
  it('digs the brook-side stair only once the floodgate it would come beside stands', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't1857-cistern', embark: 'none', surfaceWildlife: 'none' });
    const plan = shortCistern();
    const work = cisternWork(plan, w.index(20, 20, plan.hallZ), 5);
    const stairs = (): boolean => { const sent: { type: string; x?: unknown; y?: unknown }[] = []; lookAtCistern(w, work, (cmd) => { sent.push(cmd as never); return true; }); return sent.some((s) => s.type === 'DesignateStairwell' && s.x === plan.t.x && s.y === plan.t.y); };
    expect(stairs()).toBe(false);
    w.carve(w.index(plan.f.x, plan.f.y, plan.cisternZ), TileKind.Floor);
    w.discover(w.index(plan.f.x, plan.f.y, plan.cisternZ));
    work.floodgateId = w.build('floodgate_building', w.index(plan.f.x, plan.f.y, plan.cisternZ), 'granite');
    expect(stairs()).toBe(true);
  });

  it('has another floodgate made when the one its building waited for is gone', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't1857-gate', embark: 'default', surfaceWildlife: 'none' });
    expect(floodgateWanted(w, { floodgateId: 0 })).toBe(true);
    const mechanic = w.game.world.entities.with(C.Labors)[0]!;
    expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: mechanic, labor: 'mechanics', on: true } as never).ok).toBe(true);
    const tile = w.index(30, 24, Z);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'floodgate_building', origin: tile, orientation: 0, materialChoice: 0, priority: 5 } as never)).toMatchObject({ ok: true });
    const id = w.readers.of<BuildingsReader>('14').byType('floodgate_building')[0]!;
    expect(floodgateWanted(w, { floodgateId: id }), 'ordered this tick').toBe(false);
    // None in the hall to build it of: the job says so once it has been looked at.
    w.until(() => floodgateWanted(w, { floodgateId: id }), 2000);
    expect(floodgateWanted(w, { floodgateId: w.build('floodgate_building', w.index(34, 24, Z), 'granite') }), 'one that stands').toBe(false);
  });

  it('walls a way that lies open only while a door is held open under the alert', () => {
    const { w, state, under } = hallWithBackDoor('t1857-let-in');
    const threats = w.readers.of<ThreatsReader>('18');
    const inner = w.build('door', under(35, 24), 'granite');
    const mode = (to: 'open' | 'lock_on_alert'): void => { expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: inner, mode: to }).ok).toBe(true); };
    mode('lock_on_alert');
    w.step(2);
    alert(w, 'hearth');
    w.step(400);
    look(w, state);
    expect(state.openWay?.open, 'shut as the alert goes up').toBe(false);
    mode('open');
    w.step(400);
    look(w, state);
    expect(state.openWay?.open, 'the hall\'s own are let in').toBe(true);
    mode('lock_on_alert');
    alert(w, 'calm');
    w.step(1);
    expect(threats.hallWay()).toBe('shut');
    look(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.byType('wall').map((id) => buildings.get(id)?.footprint[0])).toEqual([under(39, 24)]);
    w.step(TICKS_PER_DAY);
    look(w, state);
    expect(buildings.byType('wall'), 'one wall').toHaveLength(1);
    w.carve(under(39, 24), TileKind.Wall);
    w.step(TICKS_PER_DAY);
    look(w, state);
    expect(state.openWay).toMatchObject({ open: false });
    expect(state.openWay?.found).toBeUndefined();
  });

  it('leaves a way that a sapper dug to the tunnel\'s keepers', () => {
    const { w, state, under } = hallWithBackDoor('t1857-sapper');
    alert(w, 'hearth');
    w.step(400);
    look(w, state);
    expect(state.openWay?.found).toBeDefined();
    // Walled and filled by its keepers on the first day of Calm: the alert's word is old.
    state.tunnels = [{ tile: under(39, 24), into: under(38, 24), route: [w.index(40, 24, Z), under(40, 24), under(39, 24), under(38, 24)], walled: true, sealed: true }];
    alert(w, 'calm');
    w.step(1);
    look(w, state);
    expect(w.readers.of<BuildingsReader>('14').byType('wall')).toEqual([]);
    expect(state.openWay?.found).toBeUndefined();
  });

  it('takes a wall of its own down again when it shut somebody in', () => {
    const { w, state, under } = hallWithBackDoor('t1857-shut-in');
    w.build('wall', under(36, 24), 'granite');
    // The far end is closed too: nobody comes round by the stair.
    w.carve(under(39, 24), TileKind.Wall);
    state.openWay = { alert: false, open: false, looked: w.tick, walls: [{ tile: under(36, 24), looked: w.tick }] };
    w.step(TICKS_PER_DAY);
    look(w, state);
    expect(state.openWay.shutIn, 'nobody is behind it').toBeUndefined();
    w.spawnDwarf({ at: under(38, 24) });
    w.step(TICKS_PER_DAY);
    look(w, state);
    expect(state.openWay).toMatchObject({ shutIn: [under(36, 24)], walls: [] });
    expect(w.map.designationAt(under(36, 24)), 'it is to come down').toBe(Designation.Remove);
  });

  it('has the doors its gate waits for made before every other order', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't1857-doors', surfaceWildlife: 'none' });
    w.forceWeather('clear');
    const mason = w.build('mason', w.index(30, 30, Z), 'granite');
    w.step(1);
    const add = (recipeId: string, mode: 'once' | 'maintain', threshold = 0): void => {
      expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId, mode, threshold, remaining: 3, priority: 5 } } as never), recipeId).toMatchObject({ ok: true });
    };
    add('make_coffin_stone', 'once');
    add('make_stone_block', 'maintain', 30);
    add('make_door_stone', 'maintain', 4);
    const placed: number[] = [];
    for (const x of [36, 38]) {
      for (const y of [29, 31]) w.build('wall', w.index(x, y, Z), 'granite');
      expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'door', origin: w.index(x, 30, Z), orientation: 0, materialChoice: 0, priority: 3 } as never).ok).toBe(true);
      placed.push(w.readers.of<BuildingsReader>('14').at(w.index(x, 30, Z)));
    }
    const doors = w.game.registry.table('recipes').index('make_door_stone');
    const first = (): unknown[] => (w.game.world.entities.get(mason, C.Workshop)?.orders ?? []).map((o) => [o.recipe === doors, o.mode, o.mode === 'once' ? o.remaining : 0]);
    orderDoors(w, { placedIds: { mason } }, placed);
    expect(first()).toEqual([[true, 'once', 2], [false, 'once', 3], [false, 'maintain', 0], [true, 'maintain', 0]]);
    orderDoors(w, { placedIds: { mason } }, placed);
    expect(first(), 'not ordered twice').toHaveLength(4);
  });
});
