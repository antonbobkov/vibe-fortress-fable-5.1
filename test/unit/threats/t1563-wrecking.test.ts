/**
 * T-1563: a raid or a siege that finds no way in wrecks what the hall left outside (18 § Siege breakers,
 * Wrecking): a share of it, in small bands, and nothing that stands behind a locked door; with nothing
 * outside it goes home sooner; a gate that stands open changes nothing.
 */

import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { LOITER_DAYS_RAID, LOITER_DAYS_SIEGE, WRECK_BAND, WRECK_BANDS, WRECK_SHARE_PERCENT } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { Strings } from '@ui/strings';
import { wreckLines, wreckSaid } from '@ui/wreck-lines';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A walled and roofless hall round a hearth, from 20 to 30, its granite door at (25, 20). */
function hall(seed: string, locked: boolean): TestWorld {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  for (let x = 20; x <= 30; x += 1) {
    for (let y = 20; y <= 30; y += 1) {
      if ((x === 20 || x === 30 || y === 20 || y === 30) && !(x === 25 && y === 20)) w.carve(w.index(x, y, Z), TileKind.Wall);
    }
  }
  w.build('hearth', w.index(25, 27, Z), 'granite');
  // Indoors: the hall's own bed and stores.
  w.build('bed', w.index(22, 24, Z), 'oak');
  const door = w.build('door', w.index(25, 20, Z), 'granite');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: locked ? 'locked' : 'open' });
  w.forceWeather('clear');
  return w;
}

const block = (w: TestWorld, x: number, y: number, side: number): TileIndex[] =>
  Array.from({ length: side * side }, (_, k) => w.index(x + (k % side), y + Math.floor(k / side), Z));

function item(w: TestWorld, type: string, material: string, at: TileIndex, count = 1): EntityId {
  const { registry, world } = w.game;
  return world.services.spawn.item(registry.table('items').index(type), registry.table('materials').index(material), at, count, 0);
}

/** A yard north and west of the gate: two workshops, a well, a grave, a stock of logs, a field and two ewes. */
function yard(w: TestWorld): { buildings: EntityId[]; logs: EntityId[]; field: TileIndex[]; ewes: EntityId[] } {
  const buildings = [
    w.build('carpenter', w.index(10, 12, Z), 'oak'), w.build('mason', w.index(15, 12, Z), 'granite'),
    w.build('table', w.index(32, 14, Z), 'oak'), w.build('coffin', w.index(35, 14, Z), 'granite'), w.build('statue', w.index(38, 14, Z), 'granite'),
  ];
  const stock = block(w, 20, 8, 4);
  w.zone('stockpile', stock);
  const logs = stock.map((t) => item(w, 'log', 'oak', t));
  const field = block(w, 30, 6, 6);
  w.zone('farm_plot', field);
  for (const t of field) w.plantCrop(t, 'barley', 1);
  return { buildings, logs, field, ewes: [w.spawnTame('sheep', w.index(8, 32, Z)), w.spawnTame('sheep', w.index(9, 33, Z))] };
}

function raiders(w: TestWorld, purpose: 'raid' | 'siege', size: number): { partyId: EntityId; P: Party } {
  const { entities } = w.game.world;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose, members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size,
  });
  for (let k = 0; k < size; k += 1) spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', w.index(18 + (k % 12), 1 + Math.floor(k / 12), Z), 1, false);
  const P = entities.get(partyId, C.Party) as Party;
  P.leaderId = P.members[0] as EntityId;
  return { partyId, P };
}

const standing = (w: TestWorld, ids: readonly EntityId[]): number => ids.filter((id) => w.game.world.entities.alive(id)).length;

describe('T-1563 raiders that cannot get in wreck what is outside', () => {
  for (const purpose of ['raid', 'siege'] as const) {
    it(`a ${purpose} at a locked hall burns and breaks a share of the yard, in bands, and nothing indoors`, () => {
      const w = hall(`t1563-${purpose}`, true);
      const out = yard(w);
      w.step(1);
      const { P } = raiders(w, purpose, purpose === 'raid' ? 12 : 24);
      let most = 0;
      w.until(() => {
        most = Math.max(most, P.wreck?.bands.length ?? 0);
        return P.state === 'gone';
      }, (purpose === 'raid' ? LOITER_DAYS_RAID : LOITER_DAYS_SIEGE) * TICKS_PER_DAY + 3000);
      w.step(400);
      const lost = P.wreck?.lost;
      expect(most).toBeGreaterThan(0);
      expect(most).toBeLessThanOrEqual(WRECK_BANDS);
      expect(WRECK_BAND * most).toBeLessThanOrEqual(P.members.length / 2);
      expect(standing(w, out.buildings)).toBeGreaterThan(0);
      expect(standing(w, out.buildings)).toBeLessThan(out.buildings.length);
      expect(lost?.buildings.reduce((n, [, k]) => n + k, 0)).toBe(out.buildings.length - standing(w, out.buildings));
      const crops = w.game.world.entities.with(C.Crop).length;
      expect(crops).toBeLessThan(out.field.length);
      expect(crops).toBeGreaterThanOrEqual(Math.floor((out.field.length * (100 - WRECK_SHARE_PERCENT[purpose])) / 100) - 9);
      // Indoors nothing is touched, and no fire is left or has run over the grass.
      const typeOf = (id: EntityId): string => w.readers.of<{ get(b: EntityId): { typeId: string } | undefined }>('14').get(id)?.typeId ?? '';
      expect(w.game.world.entities.with(C.Building).map(typeOf).sort()).toEqual(expect.arrayContaining(['bed', 'door', 'hearth']));
      let ash = 0;
      for (let t = 0; t < w.map.tileCount; t += 1) {
        if (w.map.hasFlag(t, TileFlag.Ash)) ash += 1;
        expect(w.map.hasFlag(t, TileFlag.Burning)).toBe(false);
      }
      expect(ash).toBeGreaterThan(0);
      expect(ash).toBeLessThanOrEqual(9 + 1 + out.logs.length);
      const said = w.events('YardLost').map((e) => wreckSaid(new Strings(w.game.registry), w.game.registry, w.readers, e)?.text);
      expect(said).toHaveLength(1);
      expect(said[0]).toMatch(/^What the goblins wrecked outside: .*\.$/);
    });
  }

  it('with nothing outside the raid says so and goes home sooner than its two days', () => {
    const w = hall('t1563-bare', true);
    w.step(1);
    const { P } = raiders(w, 'raid', 8);
    w.until(() => P.state === 'loiter', 2000);
    const since = w.tick;
    w.until(() => P.wreck?.shutOut !== undefined, 600);
    expect(P.wreck?.nothing).toBe(true);
    const strings = new Strings(w.game.registry);
    expect(wreckLines(strings, w.game.registry, w.readers, P)).toEqual(['They find no way in, and nothing outside to wreck. They will not wait long.']);
    expect(wreckSaid(strings, w.game.registry, w.readers, w.events('RaidShutOut')[0] as never)?.text)
      .toBe('The goblins find no way in. There is nothing outside to wreck, so they will not wait long.');
    w.until(() => P.state === 'retreat', LOITER_DAYS_RAID * TICKS_PER_DAY);
    expect(P.outcome).toBe('withdrew');
    expect(w.tick - since).toBeLessThan(TICKS_PER_DAY);
  });

  it('a hall whose door stands down a stair: the player is told why the ram is of no use', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't1563-stair', embark: 'none', surfaceWildlife: 'none' });
    w.digRoom(25, 21, Z - 1, 8, 8);
    w.carve(w.index(25, 18, Z), TileKind.StairsDown);
    w.carve(w.index(25, 18, Z - 1), TileKind.StairsUp);
    w.carve(w.index(25, 19, Z - 1), TileKind.Floor);
    w.carve(w.index(25, 20, Z - 1), TileKind.Floor);
    for (let x = 24; x < 34; x += 1) for (let y = 17; y < 30; y += 1) w.discover(w.index(x, y, Z - 1));
    w.build('hearth', w.index(28, 26, Z - 1), 'granite');
    const door = w.build('door', w.index(25, 20, Z - 1), 'granite');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    w.build('carpenter', w.index(12, 12, Z), 'oak');
    w.forceWeather('clear');
    w.step(1);
    const { partyId, P } = raiders(w, 'raid', 8);
    P.breakers = ['ram'];
    for (let k = 0; k < 4; k += 1) spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'trollkin', 'ram', w.index(20 + 2 * k, 3, Z), 1, false);
    w.until(() => P.wreck?.shutOut !== undefined, 4 * TICKS_PER_DAY);
    const strings = new Strings(w.game.registry);
    const text = wreckSaid(strings, w.game.registry, w.readers, w.events('RaidShutOut')[0] as never)?.text;
    // Saved in the middle of it, it goes on alike.
    w.step(200);
    const back = roundTrip(w.game).game;
    expect(back.hash()).toBe(w.game.hash());
    expect(text).toMatch(/Their ram cannot come at the .*: it stands down a stair\. They turn on what stands outside\.$/);
  });

  it('an open gate is a way in: the party goes to the hearth and wrecks nothing', () => {
    const w = hall('t1563-open', false);
    const out = yard(w);
    for (const ewe of out.ewes) w.game.world.entities.destroy(ewe);
    w.step(1);
    const { P } = raiders(w, 'raid', 8);
    w.until(() => P.state === 'loiter', 3000);
    w.step(1500);
    expect(P.goalUnreachable).toBe(false);
    expect(P.wreck).toBeUndefined();
    expect(standing(w, out.buildings)).toBe(out.buildings.length);
    expect(w.game.world.entities.with(C.Crop)).toHaveLength(out.field.length);
  });
});
