/**
 * `core_save_plays_on` of `04-implementation/acceptance-tests.md` § Core (T-1455): a busy fortress
 * saved at several points, each load run beside the unbroken game for a day, the world hashes equal
 * every tick for 20 ticks and every 100 after (`save-shadow.ts`).
 *
 * `core_save_roundtrip` and the save round-trip property compare the hash at the load, which shows
 * that the save and the load are inverse. They cannot see state a system keeps between ticks outside
 * its `serialize()`: such a load hashes equal and parts from the unbroken game later. The save audit
 * of 2026-12-22 found four (T-1448..T-1451). This fortress has the two of them that a short flat game
 * can hold, and the rest of what a load must carry: the default embark unloading its wagon, haulers,
 * a workshop and walls to build, channels and a tunnel being dug (04's chunks touched after its own tick wait for
 * its next `FluidsChanged`, T-1449), water spreading through a dug room, and a squad of three at
 * drill, a pair sparring and one alone (16's session clocks, T-1448).
 *
 * The save points: the water spreading; the water still and a tile just dug, its chunk waiting for
 * 04's next tick; in the middle of a sparring session; and on a `DayPassed` tick.
 */

import { expect } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import type { CombatStateV1 } from '@systems/combat/state';
import { prepareBusyFortress } from './core_save_roundtrip.scenario';
import type { Scenario } from './runner';
import { describeShadow, runBeside, type ShadowResult } from './save-shadow';
import type { TestWorld } from './test-world';

const SEED = 'core-save-plays-on';
const Z = FLAT_TEST_SURFACE_Z;
const ROOM_Z = 25;
/** How long each load runs beside the unbroken game. */
const BESIDE = TICKS_PER_DAY;

/** A squad of three at drill on a three-tile barracks, next to the busy fortress. */
function drillingSquad(w: TestWorld): EntityId[] {
  const tiles = [0, 1, 2].map((k) => w.index(20 + k, 44, Z));
  expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'barracks', tiles }).ok).toBe(true);
  const zoneId = w.readers.of<BuildingsReader>('14').zonesOfType('barracks')[0] as number;
  const members = tiles.map((t, k) => w.spawnDwarf({ at: t, name: `Drill ${k + 1}` }));
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Plays On' }).ok).toBe(true);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetZoneSetting', zoneId, key: 'squad', value: squadId }).ok).toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'train' }).ok).toBe(true);
  return members;
}

/** A dug room below the surface with water let into its west end. */
function floodedRoom(w: TestWorld): void {
  w.digRoom(30, 50, ROOM_Z, 14, 8);
  for (let x = 30; x < 44; x += 1) for (let y = 50; y < 58; y += 1) w.discover(w.index(x, y, ROOM_Z));
  for (let x = 30; x < 33; x += 1) for (let y = 50; y < 58; y += 1) w.setFluid(w.index(x, y, ROOM_Z), 7);
}

/** Designate `length` tiles of the tunnel east from `x`. */
function digTunnel(w: TestWorld, x: number, length: number): void {
  const tiles = Array.from({ length }, (_, k) => w.index(x + k, 31, ROOM_Z));
  expect(w.game.world.applyCommand({ type: 'Designate', tiles, kind: 'dig', priority: 3 }).ok).toBe(true);
}

/** A miner in a room below the surface, digging a tunnel east tile by tile. */
function minerAtWork(w: TestWorld): void {
  w.digRoom(30, 30, ROOM_Z, 6, 3);
  for (let x = 28; x < 64; x += 1) for (let y = 28; y < 36; y += 1) w.discover(w.index(x, y, ROOM_Z));
  const miner = w.spawnDwarf({ at: w.index(31, 31, ROOM_Z), skills: { mining: 5 }, name: 'Tunneller' });
  w.setLabor(miner, 'mining');
  // His own pick, or nothing is dug: a mark alone is no change for 04 (T-1761), a tile dug is.
  const pick = w.spawnItem('pick', 'iron', w.index(31, 31, ROOM_Z));
  w.game.world.services.items!.attachToCarrier(pick, miner);
  w.game.world.entities.add(miner, C.Worker, { ...w.game.world.entities.get(miner, C.Worker)!, toolId: pick });
  digTunnel(w, 36, 12);
  // A pocket in the rock no one can reach: its job waits as `unreachable` until a FluidsChanged or a
  // change of tiles triggers it, so a lost FluidsChanged shows in 11's retry ticks (T-1449).
  const pocket = w.index(62, 34, ROOM_Z);
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [pocket], kind: 'dig', priority: 3 }).ok).toBe(true);
}

const scenario: Scenario = {
  id: 'core_save_plays_on',
  milestone: 6,
  seed: SEED,
  world: 'flat-test',
  embark: 'default',
  setup: (w) => {
    prepareBusyFortress(w);
    drillingSquad(w);
    floodedRoom(w);
    minerAtWork(w);
  },
  run: (w) => {
    const results: ShadowResult[] = [];
    const beside = (label: string): void => {
      const r = runBeside(w.game, () => w.step(1), { label, ticks: BESIDE });
      console.log(`core_save_plays_on: ${describeShadow(r)}`);
      results.push(r);
    };
    const combat = w.game.world.scheduler.byId('16') as unknown as { serialize(): CombatStateV1 };
    const sim = w.fluids.sim;

    // 1. The water spreading through the room, chunks waiting for 04's next tick.
    w.step(20);
    w.until(() => sim.pendingTouchedChunks().length > 0, TICKS_PER_DAY);
    const spreading = w.fluids.serialize().active.length;
    beside('water spreading');

    // 2. The water still, a tile just dug: its chunk waits for 04's next FluidsChanged (T-1449),
    // which triggers the pocket's unreachable job.
    digTunnel(w, 48, 12);
    w.until(() => sim.pendingTouchedChunks().length > 0 && w.fluids.serialize().active.length === 0, 2 * TICKS_PER_DAY);
    const waiting = sim.pendingTouchedChunks().length;
    beside('chunks waiting');

    // 3. In the middle of a sparring session (T-1448): the pair's next session is still to come.
    const sessionsBefore = w.events('TrainingSession').length;
    const sparred = (v: TestWorld): boolean => v.events('TrainingSession').slice(sessionsBefore).some((e) => (e['members'] as unknown[]).length === 2);
    w.until(sparred, 2 * TICKS_PER_DAY);
    w.step(37);
    const clocks = combat.serialize().sessionEnds?.length ?? 0;
    beside('mid session');

    // 4. On the tick of a DayPassed.
    w.step(TICKS_PER_DAY - (w.tick % TICKS_PER_DAY));
    beside('day passed');

    // The fortress held what the save points were chosen for.
    expect(spreading, 'water was moving at the first save').toBeGreaterThan(0);
    expect(waiting, 'chunks waited for the next FluidsChanged at the second save').toBeGreaterThan(0);
    expect(clocks, 'a sparring pair had its next session to come at the third save').toBeGreaterThanOrEqual(2);
    expect(w.events('TrainingSession').length).toBeGreaterThan(sessionsBefore + 3);
    expect(w.events('JobCompleted').length).toBeGreaterThan(0);
    for (const r of results) {
      expect(r.divergedAt, describeShadow(r)).toBeNull();
      expect(r.commandMismatch, describeShadow(r)).toBeNull();
      expect(r.ticks, r.label).toBe(BESIDE);
    }
  },
};

export default scenario;
