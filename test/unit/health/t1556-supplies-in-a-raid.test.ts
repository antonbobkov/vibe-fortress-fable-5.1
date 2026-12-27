/**
 * T-1556: in play-test 36 seven carers in turn ran past a bleeding dwarf, through the gate and at the raiders, for a
 * bandage at the trade depot, while eighteen cloths lay ten tiles from her. 17 § Patients and hospitals, *Supplies in a raid*.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Motion } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { supplyPlaces } from '@systems/dwarves/foe-ground';
import type { JobsSystem } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const TOP = FLAT_TEST_SURFACE_Z;
const ROOM = TOP - 1;

/** A room under an open stair at (20, 20), a dwarf bleeding at its foot, three carers, cloth at (32, 26), bandages up on the surface at (60, 20) in a pen whose one gap, at (50, 20), the raiders stand by. */
function scene(seed: string, opts: { cloth?: boolean; bandageAt?: [number, number, number]; raiders?: number; wound?: number } = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, ROOM, 14, 8);
  for (let x = 20; x < 34; x += 1) for (let y = 20; y < 28; y += 1) { w.discover(w.index(x, y, ROOM)); w.map.setFlag(w.index(x, y, ROOM), TileFlag.Outdoor, false); }
  w.carve(w.index(20, 20, ROOM), TileKind.StairsUp);
  w.carve(w.index(20, 20, TOP), TileKind.StairsDown);
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 50; x <= 70; x += 1) for (let y = 10; y <= 30; y += 1) if ((x === 50 && y !== 20) || x === 70 || y === 10 || y === 30) w.carve(w.index(x, y, TOP), TileKind.Wall, granite);
  if (opts.cloth !== false) w.spawnItem('cloth', 'flax_cloth', w.index(32, 26, ROOM), 5);
  w.spawnItem('bandage', 'flax_cloth', w.index(...(opts.bandageAt ?? [60, 20, TOP])), 5);
  w.step(5);
  const patient = w.spawnDwarf({ at: w.index(22, 21, ROOM) });
  const carers = Array.from({ length: 3 }, (_, k) => w.spawnDwarf({ at: w.index(27 + k, 23, ROOM) }));
  const entities = w.game.world.entities;
  const party = entities.create('party');
  for (let k = 0; k < (opts.raiders ?? 4); k += 1) {
    const id = w.spawnCreature('gloam_warrior', w.index(48, 17 + k * 2, TOP), 'hostile:gloam');
    entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'approach', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    entities.add(id, C.Motion, { ...(entities.get(id, C.Motion) as Motion), speed: 0 });
  }
  w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: opts.wound ?? 18 });
  w.step(1);
  const up = new Set<EntityId>();
  const watch = (ticks: number, until: () => boolean = () => false): void => {
    for (let t = 0; t < ticks && !until(); t += 1) {
      // It bleeds on, and lives: this is about who goes where.
      const body = entities.get(patient, C.Body);
      if (body !== undefined) { body.blood = Math.floor(body.maxBlood * 0.3); body.conscious = false; }
      w.step(1);
      for (const c of carers) if (w.map.zOf(w.movement.tileOf(c)) === TOP) up.add(c);
    }
  };
  const treated = (): boolean => w.allEvents().some((e) => e.type === 'TreatmentDone' && e['patientId'] === patient && e['kind'] === 'stop_bleeding');
  const bandaged = (): unknown => { w.until(() => job() !== undefined, 60); return job()?.data['bandage']; };
  const job = () => (w.game.world.scheduler.byId('11') as JobsSystem).board.byKey(`stop_bleeding:${patient}`);
  return { w, patient, carers, up, watch, treated, job, bandaged };
}

describe('T-1556 supplies in a raid', () => {
  it('with raiders before the bandages the first carer takes the cloth in the room, and nobody climbs the stair', () => {
    const { w, up, watch, treated } = scene('t1556-raid');
    watch(1500, treated);
    expect(treated()).toBe(true);
    expect(up.size).toBe(0);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
  });

  it('with no cloth one tries for the bandage, and after its flight nobody follows while the raiders stand there', () => {
    const { up, watch, treated, job } = scene('t1556-no-cloth', { cloth: false });
    watch(2500);
    expect(treated()).toBe(false);
    expect(up.size).toBe(1);
    expect(job()?.data['threatHostile']).toBeGreaterThan(0);
  });

  it('under a Hearth alert with no raider in view the cloth indoors goes before the bandage in the yard', () => {
    const { w, up, watch, treated } = scene('t1556-hearth', { raiders: 0, bandageAt: [21, 18, TOP] });
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toEqual({ ok: true });
    watch(1500, treated);
    expect(treated()).toBe(true);
    expect(up.size).toBe(0);
  });

  it('in peace a wound that bleeds until it is bandaged takes the nearer dressing, a light one the bandage', () => {
    const near = scene('t1556-near', { raiders: 0 });
    expect(near.bandaged()).toBeUndefined();
    const beside = scene('t1556-beside', { raiders: 0, bandageAt: [23, 23, ROOM] });
    expect(beside.bandaged()).toBe(true);
    const light = scene('t1556-light', { raiders: 0, wound: 3 });
    expect(light.bandaged(), 'a light wound').toBe(true);
  });

  it('a place holds one of several tiles when it holds any of them, asked in one search', () => {
    const { w, patient } = scene('t1556-any');
    const from = w.index(22, 21, ROOM);
    const places = supplyPlaces({ world: w.game.world, readers: w.readers }, patient, from)!;
    expect(places).toHaveLength(2);
    const cloth = w.index(32, 26, ROOM); // indoors
    const near = w.index(24, 20, TOP); // up the stair, off the raiders' ground
    const pen = w.index(60, 20, TOP); // past the raiders
    for (const tiles of [[], [cloth], [near], [pen], [pen, near], [pen, cloth], [near, cloth, pen]]) {
      for (const place of places) expect(place.any(tiles)).toBe(tiles.some((t) => place(t)));
    }
    expect(places.map((place) => [place(cloth), place(near), place(pen)])).toEqual([[true, false, false], [true, true, false]]);
  });
});
