/**
 * T-1530: a fallen dwarf is carried to its bed on foot (17 § Patients and hospitals; 11 § Assignment
 * step 1, § Job steps, interruptions). The carrier goes to it, takes it up and walks it to the bed; it
 * lays it down where it stands when it is stopped; one flight from a hostile beside it holds the job.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Motion } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { killCreature } from '@systems/health/tick';
import type { JobsSystem } from '@systems/jobs';
import type { Job } from '@systems/jobs/state';
import { careLine } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const board = (w: TestWorld): JobsSystem['board'] => (w.game.world.scheduler.byId('11') as JobsSystem).board;
const at = (w: TestWorld, id: EntityId): TileIndex => w.movement.tileOf(id);
const care = (w: TestWorld, id: EntityId): string => careLine(w.readers, w.game.registry, strings, id)?.text ?? '';
const says = (w: TestWorld, id: EntityId): string => w.readers.of<DwarvesReader>('10').activityText(id);
const kill = (w: TestWorld, id: EntityId): void => {
  killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), id, 'killed', 0);
};

/** Keep the patient out cold and alive, whatever its blood does in a long test. */
function hold(w: TestWorld, id: EntityId): void {
  const body = w.game.world.entities.get(id, C.Body);
  if (body !== undefined) body.blood = Math.floor(body.maxBlood * 0.3);
}

/** A dwarf out cold at (20, 40), a hospital bed at (60, 40), and `n` dwarves beside the bed; no cloth, so no bandage is waited for. */
function fallen(seed: string, n = 1): { w: TestWorld; patient: EntityId; others: EntityId[]; bed: TileIndex; job: () => Job | undefined; walk: (until: () => boolean, max?: number) => void } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const bed = w.index(60, 40, Z);
  w.build('bed', bed, 'oak');
  w.build('chest', w.index(61, 40, Z), 'oak');
  w.zone('hospital', [bed, w.index(61, 40, Z)]);
  const patient = w.spawnDwarf({ at: w.index(20, 40, Z) });
  const others = Array.from({ length: n }, (_, k) => w.spawnDwarf({ at: w.index(58, 38 + k, Z) }));
  hold(w, patient);
  w.game.world.entities.get(patient, C.Body)!.conscious = false;
  w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 });
  const job = (): Job | undefined => board(w).byKey(`carry_patient:${patient}`) as Job | undefined;
  const walk = (until: () => boolean, max = 1500): void => {
    for (let t = 0; t < max && !until(); t += 1) {
      hold(w, patient);
      w.step(1);
    }
    expect(until()).toBe(true);
  };
  return { w, patient, others, bed, job, walk };
}

describe('T-1530 the carry of a fallen dwarf is walked', () => {
  it('the carrier goes to the patient, and the two move together to the bed', () => {
    const { w, patient, others, bed, job, walk } = fallen('t1530-walk');
    const carrier = others[0]!;
    const start = at(w, patient);
    walk(() => job()?.workerId === carrier);
    expect(says(w, patient)).toBe('Unconscious');
    // The scratch bleeds with no cloth for it until it closes (T-1815: the carry calls the dwarf off its diagnosis before that).
    walk(() => !care(w, patient).includes('bleeding'), 200);
    expect(at(w, patient)).toBe(start);
    expect(care(w, patient)).toMatch(/is on the way to carry it to the hospital\.$/);
    walk(() => at(w, patient) !== start);
    expect(at(w, patient)).toBe(at(w, carrier));
    expect(says(w, patient)).toBe('Carried to the hospital');
    expect(care(w, patient)).toMatch(/^Care: carried to the hospital by /);
    let steps = 0;
    for (let t = 0; t < 1500 && job() !== undefined; t += 1) {
      const before = at(w, patient);
      hold(w, patient);
      w.step(1);
      if (at(w, patient) !== before) steps += 1;
      expect(at(w, patient)).toBe(at(w, carrier));
      expect(w.readers.entities.at(at(w, patient))).toContain(patient);
    }
    expect(steps).toBeGreaterThan(30);
    expect(at(w, patient)).toBe(bed);
    expect(w.events('JobCompleted').some((e) => e['jobType'] === 'carry_patient')).toBe(true);
  });

  it('stopped halfway it is laid down there, and another takes it on; a dead carrier leaves it where it fell', () => {
    const { w, patient, others, bed, job, walk } = fallen('t1530-stop', 3);
    const half = (x: number) => (): boolean => job()?.data['lifted'] === true && w.map.xOf(at(w, patient)) >= x;
    walk(half(30));
    const first = job()!.workerId;
    const laid = at(w, first);
    board(w).interrupt(first, true);
    expect([job()!.state, job()!.workerId, job()!.data['lifted']]).toEqual(['open', 0, undefined]);
    expect(at(w, patient)).toBe(laid);
    expect(says(w, patient)).toBe('Unconscious');
    walk(half(40));
    const second = job()!.workerId;
    const fell = at(w, second);
    kill(w, second);
    w.step(1);
    expect(at(w, patient)).toBe(fell);
    walk(() => at(w, patient) === bed && job() === undefined);
    expect(others.filter((id) => w.game.world.entities.alive(id))).toHaveLength(2);
  });

  it('awake, it gets down and walks; a load in the middle of the carry plays on as the unbroken game', () => {
    const { w, patient, job, walk } = fallen('t1530-wake');
    walk(() => job()?.data['lifted'] === true && w.map.xOf(at(w, patient)) >= 30);
    const other = roundTrip(w.game).game;
    for (let t = 0; t < 40; t += 1) {
      w.step(1);
      other.step(1);
    }
    expect(other.hash()).toBe(w.game.hash());
    expect(job()?.data['lifted']).toBe(true);
    const body = w.game.world.entities.get(patient, C.Body)!;
    body.blood = body.maxBlood;
    for (let t = 0; t < 30; t += 1) w.step(1);
    expect(body.conscious).toBe(true);
    expect(job()).toBeUndefined();
  });

  it('under an alert too, a critical thirst waits until the patient is in its bed', () => {
    const { w, patient, others, bed, job, walk } = fallen('t1530-need');
    w.digRoom(55, 44, Z, 7, 7);
    const hall = Array.from({ length: 49 }, (_, k) => w.index(55 + (k % 7), 44 + Math.floor(k / 7), Z));
    for (const tile of hall) w.discover(tile);
    w.build('hearth', w.index(58, 47, Z), 'granite');
    w.zone('hearth_hall', hall);
    const barrel = w.spawnItem('barrel', 'oak', w.index(24, 44, Z));
    w.spawnItem('drink', 'ale', { containerId: barrel }, 5);
    walk(() => job()?.data['lifted'] === true && w.map.xOf(at(w, patient)) >= 25);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toEqual({ ok: true });
    w.setNeed(others[0]!, 'thirst', 99);
    walk(() => {
      expect(job() === undefined || job()!.data['lifted'] === true).toBe(true);
      return job() === undefined;
    });
    expect(at(w, patient)).toBe(bed);
  });

  it('its bed taken away on the way, it goes to the other one, and with none is laid down', () => {
    const { w, patient, bed, job, walk } = fallen('t1530-bed');
    const other = w.index(60, 60, Z);
    w.build('bed', other, 'oak');
    walk(() => job()?.data['lifted'] === true);
    expect(job()!.data['bedTile']).toBe(bed);
    w.game.world.entities.destroy(w.readers.map.buildingAt(bed));
    walk(() => at(w, patient) === other && job() === undefined);
  });

  it('cut open again on the way, it is laid down for its bandage and then carried on', () => {
    const { w, patient, bed, job, walk } = fallen('t1530-bandage', 2);
    w.spawnItem('cloth', 'flax_cloth', w.index(62, 42, Z), 3);
    walk(() => job()?.data['lifted'] === true && w.map.xOf(at(w, patient)) >= 30);
    w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 18 });
    walk(() => job() === undefined);
    const laid = at(w, patient);
    walk(() => w.events('TreatmentDone').some((e) => e['patientId'] === patient && e['kind'] === 'stop_bleeding'));
    expect(at(w, patient)).toBe(laid);
    walk(() => at(w, patient) === bed && job() === undefined);
  });

  it('a carry of an older save, worked at the bed, is made again and walked', () => {
    const { w, patient, job, walk } = fallen('t1530-old');
    const start = at(w, patient);
    walk(() => job() !== undefined && job()!.workerId !== 0);
    job()!.workTile = job()!.data['bedTile'] as TileIndex;
    w.step(1);
    walk(() => job()?.workTile === 'at' && job()!.workerId !== 0);
    expect(at(w, patient)).toBe(start);
  });
});

describe('T-1530 the risk of a rescue', () => {
  it('one dwarf goes in beside a hostile and flees; nobody else sets out until it is dead', () => {
    const { w, patient, others, bed, job, walk } = fallen('t1530-lair', 3);
    const den = w.index(23, 40, Z);
    const start = at(w, patient);
    // This is about its carriers: nobody comes to look at its wound.
    for (const d of [patient, ...others]) w.setLabor(d, 'medicine', false);
    const monster = w.spawnCreature('cave_crawler', den, 'hostile:cavern');
    w.game.world.entities.add(monster, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'wander', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    w.game.world.entities.add(monster, C.Motion, { ...(w.game.world.entities.get(monster, C.Motion) as Motion), speed: 0 });
    const near = new Set<EntityId>();
    const watch = (ticks: number): void => {
      for (let t = 0; t < ticks; t += 1) {
        if (at(w, monster) !== den) w.movement.teleport(monster, den);
        hold(w, patient);
        // It lies there unharmed: this is about who comes for it.
        for (const part of w.game.world.entities.get(patient, C.Body)!.parts) part.hp = part.maxHp;
        w.step(1);
        for (const d of others) if (w.map.xOf(at(w, d)) <= 31) near.add(d);
      }
    };
    watch(1200);
    expect(near.size).toBe(1);
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'threatened' });
    expect(care(w, patient)).toBe('Care: lying by a cave crawler, and no one goes in to carry it out until it is gone.');
    watch(600);
    expect(near.size).toBe(1);
    expect(at(w, patient)).toBe(start);
    kill(w, monster);
    walk(() => at(w, patient) === bed);
  });
});
