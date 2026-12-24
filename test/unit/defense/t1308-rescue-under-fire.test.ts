/**
 * T-1308: a dwarf fallen in the raiders' line of fire. It is not held there for a bandage: it gets its
 * `carry_patient` job at once, and a civilian carries it out of the fire to its bed while no more than
 * `RESCUE_MAX_SHOOTERS` shooters can shoot into its tile. Under heavier fire nobody goes in, and its
 * Care line says why.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Equipment, type Motion } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { DefenseReader } from '@systems/defense';
import { FIRE_LINE_REFRESH_TICKS, RESCUE_MAX_SHOOTERS } from '@systems/defense/constants';
import type { JobBoard } from '@systems/jobs';
import { assignHostileSkills } from '@systems/threats/gear';
import { careLine } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

/** Hand `id` a bow and its arrows, carried and owned. */
function arm(w: TestWorld, id: EntityId): void {
  const p = w.game.world.entities.get(id, C.Position)!;
  const at = w.index(p.x, p.y, p.z);
  const bow = w.spawnItem('bow', 'yew', at, 1, 1);
  const shots = w.spawnItem('arrow', 'oak', at, 25, 1);
  for (const item of [bow, shots]) {
    w.game.world.services.items?.attachToCarrier(item, id);
    w.game.world.services.items?.setOwner(item, id);
  }
  const old = w.game.world.entities.get(id, C.Equipment);
  const eq: Equipment = {
    weapon: bow, shield: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: old?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: shots,
  };
  w.game.world.entities.add(id, C.Equipment, eq);
}

function archer(w: TestWorld, x: number, y: number): EntityId {
  const id = w.spawnCreature('gloam_archer', w.index(x, y, Z), 'hostile:gloam');
  assignHostileSkills(w.game.world.entities, w.game.registry, id, 4, false);
  w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'archer', behaviorState: 'wait', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  // It holds its place, as one of a line: the rescue is walked (T-1530), and takes its time.
  w.game.world.entities.add(id, C.Motion, { ...(w.game.world.entities.get(id, C.Motion) as Motion), speed: 0 });
  arm(w, id);
  return id;
}

/**
 * A wall along y = 43 hides its south side from the archers west of the fallen dwarf at (45, 40);
 * its bed, a carrier and a medic stand south of it, round the wall's near end. The dwarf bleeds and is out cold.
 */
function fallen(seed: string, archers: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 30; x <= 46; x += 1) w.carve(w.index(x, 43, Z), TileKind.Wall);
  for (let y = 30; y <= 43; y += 1) w.carve(w.index(30, y, Z), TileKind.Wall);
  const bed = w.index(45, 47, Z);
  w.build('bed', bed, 'oak');
  const patient = w.spawnDwarf({ at: w.index(45, 40, Z) });
  const medic = w.spawnDwarf({ at: w.index(45, 49, Z), skills: { medicine: 10 } });
  // The carrier may be hit on its way through the fire; the medic waits at the bed.
  const carrier = w.spawnDwarf({ at: w.index(46, 48, Z) });
  w.setLabor(carrier, 'medicine', false);
  w.setLabor(medic, 'hauling', false);
  w.spawnItem('cloth', 'flax_cloth', w.index(46, 49, Z), 3);
  const shooters = [archer(w, 36, 40)];
  if (archers > 1) shooters.push(archer(w, 36, 38));
  w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 21 });
  const body = w.game.world.entities.get(patient, C.Body)!;
  body.blood = Math.floor(body.maxBlood * 0.38);
  body.conscious = false;
  w.step(FIRE_LINE_REFRESH_TICKS + 1);
  const board = w.game.world.services.jobs as JobBoard;
  const defense = w.readers.of<DefenseReader>('19');
  const tileOf = (id: EntityId): TileIndex => w.game.movement.tileOf(id);
  return { w, patient, medic, carrier, bed, shooters, board, defense, tileOf, start: w.index(45, 40, Z) };
}

describe('T-1308 a dwarf fallen in the line of fire', () => {
  it('under one archer it is carried out of the fire to its bed at once, not left for a bandage there', () => {
    const f = fallen('t1308-one', 1);
    expect(RESCUE_MAX_SHOOTERS).toBe(1);
    expect(f.defense.underFire(f.start)).toBe(true);
    expect(f.defense.heavyFire(f.start)).toBe(false);
    expect(f.defense.underFire(f.bed)).toBe(false);
    // Its wound still bleeds, and a medic is about: before T-1308 that held its carry for a bandage in the fire.
    expect(f.w.game.world.entities.get(f.patient, C.Body)!.parts.some((p) => p.wounds.some((x) => x.bleed > 0 && !x.bandaged))).toBe(true);
    expect(f.board.byKey(`carry_patient:${f.patient}`)).toBeDefined();
    f.w.until(() => f.tileOf(f.patient) === f.bed, 300);
    expect(f.w.game.world.entities.alive(f.patient)).toBe(true);
    // Bandaged in its bed, out of the fire.
    f.w.until(() => f.w.events('TreatmentDone').some((e) => e['patientId'] === f.patient && e['kind'] === 'stop_bleeding'), 600);
    expect(f.tileOf(f.patient)).toBe(f.bed);
  });

  it('under two archers nobody goes in; its Care line says so, and the heavy fire is saved with 19', () => {
    const f = fallen('t1308-two', 2);
    expect(f.defense.heavyFire(f.start)).toBe(true);
    expect(f.defense.heavyFire(f.bed)).toBe(false);
    const job = f.board.byKey(`carry_patient:${f.patient}`);
    expect(job).toBeDefined();
    const care = careLine(f.w.readers, f.w.game.registry, strings, f.patient);
    expect(care).toEqual({ text: strings.get('ui.look.care.under_fire'), urgent: true });
    expect(roundTrip(f.w.game).game.hash()).toBe(f.w.game.hash());
    for (let k = 0; k < 6; k += 1) {
      f.w.step(25);
      if (!f.w.game.world.entities.alive(f.patient)) break;
      expect(f.board.byKey(`carry_patient:${f.patient}`)?.workerId ?? 0).toBe(0);
      expect(f.tileOf(f.patient)).toBe(f.start);
    }
    // They kept out of the fire.
    for (const id of [f.medic, f.carrier]) expect(f.defense.underFire(f.tileOf(id))).toBe(false);
  });

  it('when one of the two archers falls the fire thins, and the dwarf is carried out', () => {
    const f = fallen('t1308-thins', 2);
    expect(f.defense.heavyFire(f.start)).toBe(true);
    f.w.step(20);
    expect(f.tileOf(f.patient)).toBe(f.start);
    f.w.game.world.entities.destroy(f.shooters[1] as EntityId);
    f.w.step(FIRE_LINE_REFRESH_TICKS + 1);
    expect(f.defense.heavyFire(f.start)).toBe(false);
    expect(f.defense.underFire(f.start)).toBe(true);
    f.w.until(() => f.tileOf(f.patient) === f.bed, 300);
  });
});
