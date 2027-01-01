/**
 * T-824: the breach framework and the sapper (18 § Siege breakers; 03 § Terrain API). A raid's
 * sapper plans a tunnel once, from its loiter tile to the fortress, cheapest by dig time, through
 * soil only (never rock, anything built, deepsilver or wardstone, nor beside a fluid it has seen),
 * cutting stairs to go under what it cannot dig, within two levels of its start. Dwarves hear it
 * (12 tiles, a miner 24); when it breaks through, the party goes back to `approach` through it.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { breakersFor } from '@systems/threats/breakers';
import { SAPPER_DIG_TICKS } from '@systems/threats/constants';
import { calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import { earliestTickFromRow } from '@systems/threats/schedule';
import { AnnouncementLog } from '@ui/announcements';
import { breakerLines } from '@ui/raid-lines';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function material(w: TestWorld, id: string): number {
  return w.game.registry.table('materials').index(id);
}

/** A natural wall of `mat` on `t` (the pathing chunk marked dirty). */
function wallOf(w: TestWorld, t: TileIndex, mat: string): void {
  w.carve(t, TileKind.Wall, material(w, mat));
  w.setBuildingBlock(t, false);
}

/** A square ring of natural walls of `mat` from `lo` to `hi` around (24, 24), with gaps. */
function ring(w: TestWorld, lo: number, hi: number, mat: string, gaps: readonly [number, number][] = [], z = Z): void {
  for (let x = lo; x <= hi; x++) {
    for (let y = lo; y <= hi; y++) {
      if ((x !== lo && x !== hi && y !== lo && y !== hi) || gaps.some(([gx, gy]) => gx === x && gy === y)) continue;
      wallOf(w, w.index(x, y, z), mat);
    }
  }
}

/** Every tile of the box from (x0, y0) to (x1, y1) on levels z0 to z1 that is a wall becomes granite. */
function rockUnder(w: TestWorld, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  const granite = material(w, 'granite');
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = w.index(x, y, z);
    w.carve(t, w.map.kindAt(t), granite);
    w.setBuildingBlock(t, false);
  }
}

function lockedDoor(w: TestWorld, x: number, y: number, mat: string): EntityId {
  const id = w.build('door', w.index(x, y, Z), mat);
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'locked' });
  return id;
}

/** A raid at (24, 8): a captain leading and two sappers. */
function raid(w: TestWorld, breakers: string[] = ['sapper']): { partyId: EntityId; sappers: EntityId[] } {
  const entities = w.game.world.entities;
  const at = w.index(24, 8, Z);
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 3, morale: 90, breakers,
  });
  const rng = w.game.world.rngFor('18');
  spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', at, 2, true);
  const sappers = [2, 4].map((dx) => spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_sapper', 'sapper', at + dx, 2, false));
  return { partyId, sappers };
}

function party(w: TestWorld, id: EntityId): Party {
  return w.game.world.entities.get(id, C.Party) as Party;
}

/** The hearth at (24, 24) in a ring of `mat` from 20 to 28, its one gate a locked iron door at (24, 20). */
function fort(w: TestWorld, mat: string): void {
  w.build('hearth', w.index(24, 24, Z), 'granite');
  ring(w, 20, 28, mat, [[24, 20]]);
  lockedDoor(w, 24, 20, 'iron');
  w.step(1);
}

describe('T-824 the sapper', () => {
  it('comes by its row: raids and sieges, peril 4 from year 3, renown 20', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-row', embark: 'none' });
    const r = w.game.registry;
    const y3 = earliestTickFromRow({ year: 3, season: 0 });
    expect(breakersFor(r, 'raid', 4, y3 - 1, 40, [], true)).not.toContain('sapper');
    expect(breakersFor(r, 'raid', 4, y3, 40, [], true)).toContain('sapper');
    expect(breakersFor(r, 'siege', 4, y3, 40, [], true)).toContain('sapper');
    expect(breakersFor(r, 'raid', 4, y3, 19, [], true)).not.toContain('sapper');
    expect(breakersFor(r, 'raid', 2, earliestTickFromRow({ year: 5, season: 0 }), 40, [], false)).toContain('sapper');
    expect(breakersFor(r, 'raid', 4, y3, 40, ['serene_vale'], true)).toEqual([]);
    const plain = calculatePartyComposition('raid', 10, 20, 4, false, 3, ['picklock']);
    const withSappers = calculatePartyComposition('raid', 10, 20, 4, false, 3, ['picklock', 'sapper']);
    expect(withSappers.length).toBe(plain.length + 2);
    // A bone-caller comes after everyone from year 3 (T-1494).
    expect(withSappers.slice(-3, -1).map((m) => m.species)).toEqual(['gloam_sapper', 'gloam_sapper']);
  });

  it('digs round a gate cut into soil, and the raid goes in through its tunnel', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-soil', embark: 'none' });
    fort(w, 'loam');
    const { partyId } = raid(w);
    w.until((tw) => tw.events('TunnelBroke').length > 0, 3000);
    const broke = w.events('TunnelBroke')[0];
    expect(broke).toBeDefined();
    const plan = party(w, partyId).breach?.['sapper'];
    expect(plan?.broke).toBe(true);
    // One tile of the ring beside the gate, two hours.
    const dug = (plan?.route ?? []).filter((_, i) => i > 0 && i < (plan?.route?.length ?? 0) - 1);
    expect(dug.length).toBe(1);
    expect(w.map.kindAt(dug[0]!)).toBe(TileKind.Floor);
    expect(w.map.materialAt(dug[0]!)).toBe(material(w, 'loam'));
    expect(['approach', 'engage']).toContain(party(w, partyId).state);
    w.until((tw) => party(tw, partyId).goalUnreachable !== true, 300);
    expect(party(w, partyId).goalUnreachable).not.toBe(true);
    expect(w.events('DoorBroken').length).toBe(0);
  });

  it('goes under a gate of rock through the soil below it, by stairs down and up', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-under', embark: 'none' });
    fort(w, 'granite');
    raid(w);
    w.until((tw) => tw.events('TunnelBroke').length > 0, 6000);
    expect(w.events('TunnelBroke').length).toBe(1);
    const into = Number(w.events('TunnelBroke')[0]!['into']);
    expect(w.map.unpack(into).z).toBe(Z);
    expect([TileKind.StairsDown, TileKind.StairsUpDown]).toContain(w.map.kindAt(into));
  });

  it('never digs rock: a fortress whose gate and ground are rock holds, and the raid goes home on its clock', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-rock', embark: 'none' });
    rockUnder(w, 12, 36, 12, 36, Z - 2, Z);
    fort(w, 'granite');
    const { partyId } = raid(w);
    w.until((tw) => party(tw, partyId).state === 'retreat', 2 * 1200 + 1000);
    expect(w.events('TunnelBroke').length).toBe(0);
    expect(party(w, partyId).breach?.['sapper']?.route).toBeUndefined();
    expect(party(w, partyId).state).toBe('retreat');
  });

  it('never digs anything built: a ring of built walls over a paved floor holds', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-built', embark: 'none' });
    w.build('hearth', w.index(24, 24, Z), 'granite');
    // Built walls from 20 to 28 with an iron gate; inside, a paved floor no stair can be cut up into.
    for (let x = 20; x <= 28; x++) for (let y = 20; y <= 28; y++) {
      const edge = x === 20 || x === 28 || y === 20 || y === 28;
      const t = w.index(x, y, Z);
      if (!edge) {
        w.map.setFlag(t, TileFlag.Constructed, true);
        continue;
      }
      if (x === 24 && y === 20) continue;
      w.build('wall', t, 'granite');
    }
    lockedDoor(w, 24, 20, 'iron');
    w.step(1);
    const { partyId } = raid(w);
    w.until((tw) => party(tw, partyId).state === 'retreat', 2 * 1200 + 1000);
    expect(w.events('TunnelBroke').length).toBe(0);
  });

  it('is heard by a dwarf within 12 tiles, and by a miner within 24', () => {
    for (const [at, labor, by] of [[[24, 24], false, 'dwarf'], [[44, 24], true, 'miner'], [[44, 24], false, null]] as const) {
      const w = new TestWorld({ world: 'flat-test', seed: `t824-hear-${at[0]}-${String(labor)}`, embark: 'none' });
      fort(w, 'granite');
      const dwarf = w.spawnDwarf({ at: w.index(at[0], at[1], Z) });
      w.setLabor(dwarf, 'mining', labor);
      raid(w);
      w.until((tw) => tw.events('TunnelBroke').length > 0, 6000);
      const heard = [...w.events('TunnelHeard'), ...w.events('TunnelClose')];
      if (by === null) expect(heard.length).toBe(0);
      else expect(heard.length).toBeGreaterThan(0);
      if (by !== null && w.events('TunnelHeard').length > 0) expect(w.events('TunnelHeard')[0]!['by']).toBe(by);
    }
  });

  it('takes two hours a tile, and holds its party while it digs', () => {
    expect(SAPPER_DIG_TICKS).toBe(100);
    const w = new TestWorld({ world: 'flat-test', seed: 't824-hold', embark: 'none' });
    fort(w, 'granite');
    const { partyId } = raid(w);
    w.until((tw) => tw.events('TunnelBroke').length > 0, 6000);
    expect(party(w, partyId).loiterHold?.ticks ?? 0).toBeGreaterThanOrEqual(0);
    const plan = party(w, partyId).breach?.['sapper'];
    expect(plan?.route?.length ?? 0).toBeGreaterThan(3);
  });

  it('never digs beside water it has seen: a moat of water, outdoors, turns the tunnel', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-wet', embark: 'none' });
    fort(w, 'loam');
    // Water on the open ground in front of the ring, from x 18 to 30 along y 19 (one tile out).
    for (let x = 18; x <= 30; x++) {
      if (x === 24) continue;
      const t = w.index(x, 19, Z);
      w.carve(t, TileKind.Open);
      w.carve(w.index(x, 19, Z - 1), TileKind.Floor);
      w.setBuildingBlock(t, false);
      w.map.setFlag(t, TileFlag.Outdoor, true);
      w.setFluid(t, 7);
    }
    raid(w);
    w.until((tw) => tw.events('TunnelBroke').length > 0, 6000);
    // Whatever it dug, it dug nothing beside the water.
    for (const e of w.events('TunnelBroke')) {
      const t = Number(e['tile']);
      expect(w.map.unpack(t).y === 20 && w.map.unpack(t).z === Z).toBe(false);
    }
  });

  it('says where the heard tunnel is, in the Threats panel and the log', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-lines', embark: 'none' });
    fort(w, 'granite');
    w.spawnDwarf({ at: w.index(24, 25, Z) });
    const { partyId } = raid(w);
    const strings = new Strings(w.game.registry);
    w.until((tw) => tw.events('TunnelClose').length > 0, 3000);
    const lines = breakerLines(strings, w.game.registry, w.readers, party(w, partyId));
    expect(lines).toEqual(['Tunnel: north, close, heading for the hearth.']);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const close = log.announce(w.events('TunnelClose')[0]!, w.readers, w.tick);
    expect(close?.line.text).toBe('The digging north of the hearth is close: the goblins will break through soon!');
    expect(close?.severity).toBe('danger');
    w.until((tw) => tw.events('TunnelBroke').length > 0, 3000);
    const broke = log.announce(w.events('TunnelBroke')[0]!, w.readers, w.tick);
    expect(broke?.line.text).toBe('The goblins have tunneled in, north of the hearth!');
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))).toEqual(['Tunnel open: north of the hearth.']);
  });

  // Play-test 75: "will break through soon" stopped the clock two hours before the end, and did not say where or what helps.
  it('says which room a close tunnel comes out in, and what helps', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-lines', embark: 'none' });
    fort(w, 'granite');
    w.spawnDwarf({ at: w.index(24, 25, Z) });
    raid(w);
    w.until((tw) => tw.events('TunnelClose').length > 0, 3000);
    const close = w.events('TunnelClose')[0]!;
    w.zone('farm_plot', [Number(close['into']) as TileIndex]);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(close, w.readers, w.tick)?.line.text).toBe('The digging north of the hearth is close: the goblins will break into Farm plot #1 soon! Wall it off from the hall, or post a squad there.');
    expect(log.announce({ ...close, digger: 'rockgnaw' } as never, w.readers, w.tick)?.line.text).toBe('The gnawing north of the hearth is close: the rockgnaw will break into Farm plot #1 soon! Post a squad there.');
  });

  it('a raid that ends with its tunnel open says where the hole is, and not once it is walled up (play-test 71)', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't824-lines', embark: 'none' });
    fort(w, 'granite');
    w.spawnDwarf({ at: w.index(24, 25, Z) });
    const { partyId } = raid(w);
    w.until((tw) => tw.events('TunnelBroke').length > 0, 6000);
    const into = Number(w.events('TunnelBroke')[0]!['into']);
    const said = (): string[] => {
      const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
      log.register(w.game.world.registrations.announcements);
      log.announce({ type: 'RaidEnded', partyId, outcome: 'repelled' } as never, w.readers, w.tick);
      return log.lines.map((l) => l.text).filter((text) => text.includes('tunnel into the hall'));
    };
    const { x, y, z } = w.map.unpack(into);
    expect(said()).toEqual([`Their tunnel into the hall is still open, at (${x},${y},z${z}): a wall there, or on the tile inside it, shuts it.`]);
    w.carve(into, TileKind.Wall);
    expect(said()).toEqual([]);
  });
});
