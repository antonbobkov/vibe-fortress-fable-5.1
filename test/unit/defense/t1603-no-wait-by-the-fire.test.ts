/**
 * T-1603, a fault the full check found in T-1308's test: a carrier waited for a medic who was near on the first tile out
 * of the line of fire, one step from it, and the dwarf bled to death there. Nobody waits or stands by at the edge of a
 * line of fire, nor with a foe close.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Equipment, type Motion } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import type { DefenseReader } from '@systems/defense';
import { FIRE_LINE_REFRESH_TICKS } from '@systems/defense/constants';
import { medicNear } from '@systems/health/wounds';
import type { JobBoard } from '@systems/jobs';
import { assignHostileSkills } from '@systems/threats/gear';
import { TestWorld } from '../../scenarios/test-world';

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

describe('T-1603 nobody waits for the medic by a line of fire', () => {
  it('the carrier does not stop with it one step out of the fire, though the medic is near', () => {
    const f = fallen('t1308-thins', 2);
    const ent = f.w.game.world.entities;
    f.w.step(20);
    ent.destroy(f.shooters[1] as EntityId);
    f.w.until(() => ent.get(f.carrier, C.Worker)?.jobId === f.board.byKey(`carry_patient:${f.patient}`)?.id && f.tileOf(f.patient) !== f.start, 200);
    let still = 0;
    let longest = 0;
    let last = f.tileOf(f.patient);
    for (let k = 0; k < 200 && f.tileOf(f.patient) !== f.bed; k += 1) {
      f.w.step(1);
      // The medic who has come up beside it may put the bandage on: that is no waiting.
      still = f.tileOf(f.patient) === last && f.board.byKey(`stop_bleeding:${f.patient}`)?.state !== 'working' ? still + 1 : 0;
      longest = Math.max(longest, still);
      last = f.tileOf(f.patient);
    }
    expect(f.tileOf(f.patient)).toBe(f.bed);
    expect(longest).toBeLessThan(20);
  });

  it('a squad does not stand by one who lies in the line of fire, and stands by him once the fire is off him', () => {
    const f = fallen('t1603-fire-off', 1);
    const world = f.w.game.world;
    const ent = world.entities;
    const comrade = f.w.spawnDwarf({ at: f.w.index(47, 47, Z) });
    f.w.setLabor(f.carrier, 'hauling', false);
    f.w.setLabor(comrade, 'hauling', false);
    world.applyCommand({ type: 'CreateSquad', name: 'The Cold Bolts' });
    const squadId = f.w.readers.of<CombatReader>('16').squads()[0]!.id;
    world.applyCommand({ type: 'SetSquadMembers', squadId, members: [f.patient, comrade] });
    world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
    // He holds a post behind the wall.
    world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
    world.applyCommand({ type: 'SetSquadStation', squadId, tile: f.w.index(47, 47, Z) });
    f.w.step(5);
    expect(f.defense.underFire(f.tileOf(f.patient))).toBe(true);
    expect(ent.get(squadId, C.Squad)!.standBy).toBeUndefined();
    ent.destroy(f.shooters[0] as EntityId);
    f.w.step(FIRE_LINE_REFRESH_TICKS + 2);
    expect(f.defense.underFire(f.tileOf(f.patient))).toBe(false);
    expect(ent.get(squadId, C.Squad)!.standBy?.memberId).toBe(f.patient);
  });

  it('a medic who is near is waited for in a quiet place, and not with a foe close', () => {
    const f = fallen('t1603-foe', 1);
    const w = f.w;
    const ent = w.game.world.entities;
    ent.destroy(f.shooters[0] as EntityId);
    w.until(() => medicNear(w.readers, f.patient), 300);
    const foe = w.spawnCreature('gloam_warrior', w.index(45, 34, Z), 'hostile:gloam');
    expect(medicNear(w.readers, f.patient)).toBe(false);
    ent.get(foe, C.Body)!.conscious = false;
    expect(medicNear(w.readers, f.patient)).toBe(true);
  });
});
