/**
 * T-870: the goblin powder crew packs against a raised drawbridge's span (18 § Siege breakers, the
 * powder crew). Where no door serves, the outer tile of a raised bridge's span is a face, worked from
 * the bank before it. The blast is 03's cube: it takes the bridge (14 removes a building on its
 * tiles) and opens no channel, so a moat wider than the cube holds with its bridge gone, and a
 * channel the cube's floor reaches round (one tile cut through rock) is crossed.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import { TileKind } from '@core/map3d';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { spawnHostileMember } from '@systems/threats/parties';
import { POWDER_PACK_TICKS } from '@systems/threats/constants';
import { rollPowderMisfire } from '@systems/threats/powder';
import { FUSE_TICKS } from '@systems/terrain/constants';
import { AnnouncementLog } from '@ui/announcements';
import { breakerLines } from '@ui/raid-lines';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function granite(w: TestWorld): number {
  return w.game.registry.table('materials').index('granite');
}

function rock(w: TestWorld, x: number, y: number, kind: TileKind): void {
  const t = w.index(x, y, Z);
  w.carve(t, kind, granite(w));
  w.setBuildingBlock(t, false);
}

/**
 * The hearth at (24, 24) in a block of granite from 18 to 30, three tiles thick round a yard from 21
 * to 27 (too thick for a charge), over granite; its gate a corridor one wide at x 24. `moat`: a
 * channel runs from x 17 to 31 before the block's north face (y 17), spanned by a raised drawbridge of
 * one by two tiles hinged on the corridor's first tile (24, 18); else the channel is the corridor's
 * first tile (24, 18), cut through the rock, the bridge hinged on (24, 19). The span's outer tile is
 * returned with the bridge.
 */
function bridgeFort(w: TestWorld, moat: boolean): { bridge: EntityId; span: TileIndex } {
  const g = granite(w);
  for (let z = Z - 2; z <= Z - 1; z++) for (let y = 12; y <= 36; y++) for (let x = 12; x <= 36; x++) {
    const t = w.index(x, y, z);
    w.carve(t, w.map.kindAt(t), g);
    w.setBuildingBlock(t, false);
  }
  for (let x = 18; x <= 30; x++) for (let y = 18; y <= 30; y++) {
    const yard = x >= 21 && x <= 27 && y >= 21 && y <= 27;
    rock(w, x, y, yard || (x === 24 && y <= 20) ? TileKind.Floor : TileKind.Wall);
  }
  w.build('hearth', w.index(24, 24, Z), 'granite');
  const spanY = moat ? 17 : 18;
  if (moat) for (let x = 17; x <= 31; x++) rock(w, x, 17, TileKind.Open);
  else rock(w, 24, 18, TileKind.Open);
  const r = w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'drawbridge', origin: w.index(24, spanY, Z), orientation: 3, materialChoice: 'granite', width: 2, height: 1 } as never);
  if (!r.ok) throw new Error(`drawbridge: ${r.reason}`);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const id = system.lastPlacedBuilding;
  system.completeNow(id, g, 0);
  system.pendingToggles.push({ id, on: true, atTick: w.tick });
  w.until(() => w.readers.of<BuildingsReader>('14').mechanismState(id) === 'raised', 200);
  w.step(1);
  return { bridge: id, span: w.index(24, spanY, Z) };
}

/** A raid at (24, 8): a captain leading, a blaster and its porter whose charge at `face` does not go off early. */
function steadyCrew(w: TestWorld, face: TileIndex): { partyId: EntityId; blaster: EntityId; porter: EntityId } {
  const entities = w.game.world.entities;
  const at = w.index(24, 8, Z);
  for (;;) {
    const partyId = entities.create('party');
    entities.add(partyId, C.Party, {
      civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
      arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 3, morale: 90, breakers: ['powder'],
    });
    const rng = w.game.world.rngFor('18');
    const captain = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', at, 2, true);
    const blaster = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_blaster', 'blaster', at + 2, 2, false);
    const porter = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_warrior', 'porter', at + 3, 2, false);
    if (rollPowderMisfire(blaster, face, 1) === 0) return { partyId, blaster, porter };
    for (const id of [captain, blaster, porter]) for (const it of w.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id)) entities.destroy(it);
    for (const id of [captain, blaster, porter, partyId]) entities.destroy(id);
  }
}

function announce(w: TestWorld, event: GameEvent): string | undefined {
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.tick)?.line.text;
}

/** The crew packs at the span's outer tile, from the bank before it, and the charge brings the bridge down. */
function packAndBlow(w: TestWorld, bridge: EntityId, span: TileIndex): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const y = w.map.yOf(span);
  expect(buildings.get(bridge)?.footprint.slice().sort((a, b) => a - b)).toEqual([span, w.index(24, y + 1, Z)]);
  expect(buildings.mechanismState(bridge)).toBe('raised');
  expect(w.readers.pathing.reachable(w.index(24, 15, Z), w.index(24, 23, Z), 'walker')).toBe(false);
  const { partyId, blaster } = steadyCrew(w, span);
  w.until((tw) => tw.events('PowderPacking').length > 0, 1500);
  const packing = w.events('PowderPacking')[0]!;
  expect(packing).toMatchObject({ tile: span, kind: 'bridge', material: 'granite', kegs: 1, id: blaster });
  expect(announce(w, packing)).toBe('A goblin powder crew is packing a charge against the north drawbridge (granite).');
  const p = w.game.world.entities.get(blaster, C.Position)!;
  expect(w.index(p.x, p.y, p.z)).toBe(w.index(24, y - 1, Z));
  w.until((tw) => tw.events('PowderFuseLit').length > 0, POWDER_PACK_TICKS + 200);
  w.step(FUSE_TICKS - 2);
  w.until((tw) => tw.events('PowderBlown').length > 0, 20);
  expect(w.events('Blasted').find((e) => e['cause'] === 'hostile')).toMatchObject({ tile: span, kegs: 1, byId: blaster });
  expect(announce(w, w.events('PowderBlown')[0]!)).toBe('A blast has brought down the north drawbridge (granite)!');
  w.step(2);
  // The bridge is gone; the channel under its span stays open.
  expect(w.game.world.entities.alive(bridge)).toBe(false);
  expect(buildings.at(span)).toBe(0);
  expect(w.map.kindAt(span)).toBe(TileKind.Open);
  const strings = new Strings(w.game.registry);
  expect(breakerLines(strings, w.game.registry, w.readers, w.game.world.entities.get(partyId, C.Party)!)).toEqual(['The charge has brought down the north drawbridge (granite).']);
}

describe('T-870 the powder crew packs against a raised drawbridge', () => {
  it('over a moat wider than the cube: the blast brings the bridge down and the moat holds', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't870-moat', embark: 'none' });
    const { bridge, span } = bridgeFort(w, true);
    packAndBlow(w, bridge, span);
    expect(w.map.kindAt(w.index(24, 18, Z))).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(23, 18, Z))).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(23, 17, Z))).toBe(TileKind.Open);
    expect(w.readers.pathing.reachable(w.index(24, 15, Z), w.index(24, 23, Z), 'walker')).toBe(false);
  });

  it('over one tile of channel cut through rock: the cube\'s floor goes round it and the way is open', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 't870-narrow', embark: 'none' });
    const { bridge, span } = bridgeFort(w, false);
    packAndBlow(w, bridge, span);
    expect(w.map.kindAt(w.index(23, 18, Z))).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(23, 19, Z))).toBe(TileKind.Floor);
    expect(w.readers.pathing.reachable(w.index(24, 15, Z), w.index(24, 23, Z), 'walker')).toBe(true);
  });
});
