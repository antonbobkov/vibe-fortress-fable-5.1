/**
 * T-826: the goblin powder crew (18 § Siege breakers). A blaster and a porter with a keg pack a
 * charge against a face between their party and the hearth (a door of any metal, a built wall, thin
 * rock), from outdoors, for a day; 03 lays it with its fuse lit, the party steps back, and an hour
 * later 03's one blast opens the face. It may go off early (a roll when packing starts, and the
 * blows that hit the packer); water beside the face drowns it; a fallen porter drops its keg.
 * T-840: a fire hit on a creature sets off the powder it carries.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { applyEnchantOnHit } from '@systems/magic/cast';
import { breakersFor } from '@systems/threats/breakers';
import { POWDER_HIT_MISFIRE_ODDS, POWDER_PACK_TICKS, POWDER_STEP_BACK } from '@systems/threats/constants';
import { calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import { hitSetsOff, packTicks, rollPowderMisfire } from '@systems/threats/powder';
import { earliestTickFromRow } from '@systems/threats/schedule';
import { FUSE_TICKS } from '@systems/terrain/constants';
import type { TerrainReader } from '@systems/terrain';
import { AnnouncementLog } from '@ui/announcements';
import { breakerLines } from '@ui/raid-lines';
import { hostileStateWords } from '@ui/panels/units-all';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function material(w: TestWorld, id: string): number {
  return w.game.registry.table('materials').index(id);
}

/** Granite under the fort, so nothing falls through the blast's floor. */
function rockUnder(w: TestWorld): void {
  const granite = material(w, 'granite');
  for (let z = Z - 2; z <= Z - 1; z++) for (let y = 12; y <= 36; y++) for (let x = 12; x <= 36; x++) {
    const t = w.index(x, y, z);
    w.carve(t, w.map.kindAt(t), granite);
    w.setBuildingBlock(t, false);
  }
}

/** The hearth at (24, 24) in a ring of granite from 20 to 28; with `gate`, a locked iron door at (24, 20). */
function rockFort(w: TestWorld, gate = true): void {
  rockUnder(w);
  w.build('hearth', w.index(24, 24, Z), 'granite');
  const granite = material(w, 'granite');
  for (let x = 20; x <= 28; x++) for (let y = 20; y <= 28; y++) {
    if ((x !== 20 && x !== 28 && y !== 20 && y !== 28) || (gate && x === 24 && y === 20)) continue;
    w.carve(w.index(x, y, Z), TileKind.Wall, granite);
    w.setBuildingBlock(w.index(x, y, Z), false);
  }
  if (gate) {
    const door = w.build('door', w.index(24, 20, Z), 'iron');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  }
  w.step(1);
}

/** A raid (or siege) at (24, 8): a captain leading, a blaster and its porter. */
function crew(w: TestWorld, purpose: 'raid' | 'siege' = 'raid'): { partyId: EntityId; captain: EntityId; blaster: EntityId; porter: EntityId } {
  const entities = w.game.world.entities;
  const at = w.index(24, 8, Z);
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose, members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 3, morale: 90, breakers: ['powder'],
  });
  const rng = w.game.world.rngFor('18');
  const captain = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', at, 2, true);
  const blaster = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_blaster', 'blaster', at + 2, 2, false);
  const porter = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_warrior', 'porter', at + 3, 2, false);
  return { partyId, captain, blaster, porter };
}

/** A crew whose charge at `face` holds (`steady`) or goes off early (not): its roll is by the blaster's id and the face. */
function crewWhose(w: TestWorld, face: TileIndex, steady: boolean, purpose: 'raid' | 'siege' = 'raid'): ReturnType<typeof crew> {
  const entities = w.game.world.entities;
  for (;;) {
    const c = crew(w, purpose);
    if ((rollPowderMisfire(c.blaster, face, purpose === 'siege' ? 2 : 1) === 0) === steady) return c;
    for (const id of [c.captain, c.blaster, c.porter]) for (const it of w.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id)) entities.destroy(it);
    for (const id of [c.captain, c.blaster, c.porter, c.partyId]) entities.destroy(id);
  }
}

function party(w: TestWorld, id: EntityId): Party {
  return w.game.world.entities.get(id, C.Party) as Party;
}

function kegsCarried(w: TestWorld, id: EntityId): number {
  const keg = w.game.registry.table('items').index('powder_keg');
  return w.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id)
    .filter((it) => w.game.world.entities.get(it, C.Item)?.type === keg).length;
}

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('25'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

function announce(w: TestWorld, event: GameEvent): string | undefined {
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.tick)?.line.text;
}

describe('T-826 the goblin powder crew', () => {
  it('comes by its row: raids and sieges, peril 4 from autumn of year 3, renown 25; a blaster and a porter last', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-row', embark: 'none' });
    const r = w.game.registry;
    const autumn3 = earliestTickFromRow({ year: 3, season: 2 });
    expect(breakersFor(r, 'raid', 4, autumn3 - 1, 60, [], true)).not.toContain('powder');
    expect(breakersFor(r, 'raid', 4, autumn3, 60, [], true)).toContain('powder');
    expect(breakersFor(r, 'siege', 4, autumn3, 60, [], true)).toContain('powder');
    expect(breakersFor(r, 'raid', 4, autumn3, 24, [], true)).not.toContain('powder');
    expect(breakersFor(r, 'raid', 2, earliestTickFromRow({ year: 5, season: 0 }), 60, [], true)).toContain('powder');
    expect(breakersFor(r, 'raid', 4, autumn3, 60, ['serene_vale'], true)).toEqual([]);
    const plain = calculatePartyComposition('raid', 10, 60, 4, false, 3, ['picklock']);
    const withCrew = calculatePartyComposition('raid', 10, 60, 4, false, 3, ['picklock', 'powder']);
    expect(withCrew.length).toBe(plain.length + 2);
    // A bone-caller comes after everyone from year 3 (T-1494).
    expect(withCrew.slice(0, plain.length - 1)).toEqual(plain.slice(0, -1));
    expect(withCrew.slice(-3, -1)).toEqual([
      { role: 'blaster', species: 'gloam_blaster', isCaptain: false },
      { role: 'porter', species: 'gloam_warrior', isCaptain: false },
    ]);
  });

  it("a raid's porter carries one keg and a siege's two; the kit draws nothing", () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-kegs', embark: 'none' });
    const raid = crew(w, 'raid');
    const siege = crew(w, 'siege');
    expect(kegsCarried(w, raid.porter)).toBe(1);
    expect(kegsCarried(w, siege.porter)).toBe(2);
    expect(kegsCarried(w, raid.blaster)).toBe(0);
    expect(packTicks(1)).toBe(POWDER_PACK_TICKS);
    expect(packTicks(2)).toBe(1800);
  });

  it('packs a day against an iron gate, lays the charge with its fuse lit, steps back, and an hour later the gate is open', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-blast', embark: 'none' });
    rockFort(w);
    const gate = w.index(24, 20, Z);
    // A stair down inside the gate, as a gatehouse's to the halls: the blast leaves its way down.
    w.carve(w.index(24, 21, Z), TileKind.StairsDown, material(w, 'granite'));
    w.carve(w.index(24, 21, Z - 1), TileKind.StairsUp, material(w, 'granite'));
    const { partyId, blaster, porter } = crewWhose(w, gate, true);
    w.until((tw) => tw.events('PowderPacking').length > 0, 1500);
    const packing = w.events('PowderPacking')[0]!;
    expect(packing).toMatchObject({ tile: gate, kind: 'door', material: 'iron', kegs: 1, id: blaster });
    expect(announce(w, packing)).toBe('A goblin powder crew is packing a charge against the north door (iron).');
    const strings = new Strings(w.game.registry);
    w.step(600);
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))[0]).toMatch(/^Charge at the north door \(iron\): [45]\d% packed\.$/);
    expect(hostileStateWords(w.readers, strings, blaster)).toBe('packing a charge');
    const started = Number(packing['tick'] ?? 0);
    w.until((tw) => tw.events('PowderFuseLit').length > 0, POWDER_PACK_TICKS + 200);
    const lit = w.events('PowderFuseLit')[0]!;
    expect(announce(w, lit)).toBe('The fuse is lit at the north door (iron)!');
    expect(kegsCarried(w, porter)).toBe(0);
    const charges = w.readers.of<TerrainReader>('03').charges();
    expect(charges.map((c) => c.tile)).toEqual([gate]);
    expect(w.readers.of<TerrainReader>('03').fuseZoneAt(w.index(24, 21, Z))).not.toBe(0);
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))).toEqual(['The fuse is lit at the north door (iron)!']);
    void started;
    // The crew steps back before the blast.
    w.step(FUSE_TICKS - 2);
    for (const id of [blaster, porter]) {
      const p = w.game.world.entities.get(id, C.Position)!;
      expect(Math.max(Math.abs(p.x - 24), Math.abs(p.y - 20)), `member ${id}`).toBeGreaterThanOrEqual(POWDER_STEP_BACK - 2);
    }
    w.until((tw) => tw.events('PowderBlown').length > 0, 20);
    const blasted = w.events('Blasted').find((e) => e['cause'] === 'hostile');
    expect(blasted).toMatchObject({ tile: gate, kegs: 1, byId: blaster });
    expect(announce(w, w.events('PowderBlown')[0]!)).toBe('A blast has torn open the north door (iron)!');
    // The gate and the rock beside it are gone; the party's ground now reaches the hearth.
    w.step(2);
    expect(w.map.kindAt(gate)).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(23, 20, Z))).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(24, 21, Z))).toBe(TileKind.StairsDown);
    expect(w.map.kindAt(w.index(24, 21, Z + 1))).toBe(TileKind.Open);
    expect(w.readers.pathing.reachable(w.index(24, 15, Z), w.index(24, 23, Z), 'walker')).toBe(true);
    expect(w.game.world.entities.alive(blaster)).toBe(true);
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))).toEqual(['The charge has blown the north door (iron) open.']);
  });

  it('goes off early at its rolled point, centred on the packer, and says how many goblins it caught', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-misfire', embark: 'none' });
    rockFort(w);
    const gate = w.index(24, 20, Z);
    const { partyId, blaster, porter } = crewWhose(w, gate, false);
    const at = rollPowderMisfire(blaster, gate, 1);
    expect(at).toBeGreaterThanOrEqual(POWDER_PACK_TICKS / 5);
    expect(at).toBeLessThanOrEqual((POWDER_PACK_TICKS * 4) / 5);
    w.until((tw) => tw.events('PowderMisfired').length > 0, POWDER_PACK_TICKS + 400);
    const misfired = w.events('PowderMisfired')[0]!;
    expect(misfired['caught']).toBeGreaterThanOrEqual(1);
    expect(misfired['slab']).toBe(at >= POWDER_PACK_TICKS / 2);
    expect(w.events('PowderFuseLit')).toEqual([]);
    expect(kegsCarried(w, porter)).toBe(0);
    // Under half packed the face holds; past half the slab takes it.
    w.step(2);
    expect(w.map.kindAt(gate) === TileKind.Floor && w.readers.of<{ at(t: TileIndex): EntityId }>('14').at(gate) === 0).toBe(misfired['slab'] === true);
    const text = announce(w, misfired);
    expect(text).toMatch(/^The goblin charge at the north door \(iron\) went off early/);
    expect(party(w, partyId).breach?.['powder']?.outcome).toBe('misfired');
  });

  it('a blow that hits the packer at work sets it off one time in six, by its id and the tick', () => {
    let hits = 0;
    const n = 6000;
    for (let k = 1; k <= n; k++) if (hitSetsOff(100 + (k % 37), 5000 + k * 3)) hits += 1;
    expect(hits / n).toBeGreaterThan(1 / POWDER_HIT_MISFIRE_ODDS - 0.02);
    expect(hits / n).toBeLessThan(1 / POWDER_HIT_MISFIRE_ODDS + 0.02);
  });

  it('water beside the face drowns the charge', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-wet', embark: 'none' });
    rockFort(w);
    const gate = w.index(24, 20, Z);
    const { partyId } = crewWhose(w, gate, true);
    w.setFluid(w.index(24, 21, Z), 3, 'water', true);
    w.until((tw) => tw.events('PowderDrowned').length > 0, 1500);
    const drowned = w.events('PowderDrowned')[0]!;
    expect(announce(w, drowned)).toBe('The goblin charge at the north door (iron) has drowned.');
    w.step(POWDER_PACK_TICKS + 100);
    expect(w.events('PowderFuseLit')).toEqual([]);
    expect(w.map.kindAt(gate)).toBe(TileKind.Floor);
    expect(w.readers.of<{ at(t: TileIndex): EntityId }>('14').at(gate)).not.toBe(0);
    const strings = new Strings(w.game.registry);
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))).toEqual(['The charge has drowned.']);
  });

  it('packs against thin rock where no door serves', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-rock', embark: 'none' });
    rockFort(w, false);
    crewWhose(w, w.index(24, 19, Z), true);
    w.until((tw) => tw.events('PowderPacking').length > 0, 1500);
    const packing = w.events('PowderPacking')[0]!;
    expect(packing['kind']).toBe('rock');
    expect(packing['material']).toBe('granite');
    expect(w.map.zOf(Number(packing['tile']))).toBe(Z);
  });

  it('packs nothing from under a roof: a party already in the fortress leaves the second line be', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-inside', embark: 'none' });
    rockFort(w);
    for (let x = 12; x <= 36; x++) for (let y = 0; y <= 19; y++) w.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
    crewWhose(w, w.index(24, 20, Z), true);
    w.step(1500);
    expect(w.events('PowderPacking')).toEqual([]);
  });

  it('a fallen porter leaves its keg where it fell, and the crew is out of it', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't826-loot', embark: 'none' });
    rockFort(w);
    const { partyId, porter } = crewWhose(w, w.index(24, 20, Z), true);
    w.until((tw) => tw.events('PowderPacking').length > 0, 1500);
    const p = w.game.world.entities.get(porter, C.Position)!;
    const tile = w.index(p.x, p.y, p.z);
    const species = w.game.world.entities.get(porter, C.Creature)!.species;
    w.game.world.emit({ type: 'CreatureDied', id: porter, cause: 'killed', killerId: 0, tile, species, name: '', faction: 'hostile:gloam', ageTicks: 0, wornItems: [] });
    w.step(2);
    w.game.world.entities.destroy(porter);
    w.step(30);
    // The keg goes with the porter's body, where it fell: the fortress's to take.
    const keg = w.game.registry.table('items').index('powder_keg');
    const left = w.game.world.entities.with(C.Item).filter((id) => w.game.world.entities.get(id, C.Item)?.type === keg);
    expect(left.length).toBe(1);
    expect(w.readers.of<{ tileOf(id: EntityId): TileIndex }>('13').tileOf(left[0]!)).toBe(tile);
    const strings = new Strings(w.game.registry);
    expect(breakerLines(strings, w.game.registry, w.readers, party(w, partyId))).toEqual(['Powder crew out of it: caged, fallen or fled.']);
    w.step(POWDER_PACK_TICKS);
    expect(w.events('PowderFuseLit')).toEqual([]);
  });
});

describe('T-840 a fire hit sets off the powder its target carries', () => {
  it('a fire bolt in a porter on stone sets its keg off where it stands, as a cube of its kegs', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't840-fire-hit', embark: 'none' });
    rockUnder(w);
    const { porter } = crew(w, 'siege');
    w.step(1);
    const p = w.game.world.entities.get(porter, C.Position)!;
    const at = w.index(p.x, p.y, p.z);
    applyEnchantOnHit(ctxOf(w), [{ kind: 'ignite', chance: 100 } as never], 0, porter, 'upper_body' as never, 0);
    w.step(2);
    expect(w.events('FireHit').length).toBe(1);
    const blasted = w.events('Blasted');
    expect(blasted.length).toBe(1);
    expect(blasted[0]).toMatchObject({ cause: 'fire', kegs: 2, tile: at });
    expect(kegsCarried(w, porter)).toBe(0);
  });
});
