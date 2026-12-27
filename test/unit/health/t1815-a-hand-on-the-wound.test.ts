/**
 * T-1815: most of the dead bled out, some under the medic's hands. While a dwarf binds the wound no blood is lost; the
 * medic finishes the bandage before a need of its own; one who eats or sleeps gets up for a bleeding dwarf when nobody
 * else can come, and so does a soldier at a quiet post; and a bandaging that a foe held up is looked at again soon.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { JobBoard } from '@systems/jobs';
import { BLOCKED_RETRY_TICKS, LIFELINE_RETRY_TICKS } from '@systems/jobs/constants';
import { careLine } from '@ui/panels/look';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A dwarf at (10, 10) and medics about it, with cloth at hand; `cut` gives it a serious cut. */
function ward(seed: string, medics: readonly (readonly [number, number])[], cloth: readonly [number, number] = [12, 11]) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const patient = w.spawnDwarf({ at: w.index(10, 10, Z) });
  const ids = medics.map(([x, y]) => w.spawnDwarf({ at: w.index(x, y, Z) }));
  for (const id of [patient, ...ids]) {
    for (const l of labors) w.setLabor(id, l, id !== patient && l === 'medicine');
    for (const need of NEEDS) w.setNeed(id, need, 0);
  }
  w.spawnItem('cloth', 'flax_cloth', w.index(cloth[0], cloth[1], Z), 3);
  const cut = (): void => {
    world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 21 });
    w.step(2);
    expect(world.entities.get(patient, C.Body)!.parts.flatMap((p) => p.wounds)[0]!.severity).toBe('serious');
  };
  const board = world.services.jobs as JobBoard;
  const job = () => board.byKey(`stop_bleeding:${patient}`);
  const dressed = (): boolean => w.events('TreatmentDone').some((e) => e['patientId'] === patient && e['kind'] === 'stop_bleeding');
  const blood = (): number => world.entities.get(patient, C.Body)!.blood;
  const behavior = (id: EntityId): string | undefined => world.entities.get(id, C.Brain)?.behavior;
  return { w, world, patient, medics: ids, cut, board, job, dressed, blood, behavior };
}

describe('T-1815 one who bleeds', () => {
  it('loses no blood while the bandage is put on, and does before', () => {
    const a = ward('t1815-hand', [[12, 12]]);
    a.cut();
    const start = a.blood();
    a.w.until(() => a.job()?.state === 'working', 200);
    const knelt = a.blood();
    expect(knelt).toBeLessThan(start);
    for (let t = 0; t < 100 && !a.dressed(); t += 1) {
      a.w.step(1);
      if (!a.dressed()) expect(a.blood()).toBe(knelt);
    }
    expect(a.dressed()).toBe(true);
  });

  it('is bandaged first when the medic grows worn out on the way', () => {
    const a = ward('t1815-need', [[30, 12]]);
    const [medic] = a.medics as [EntityId];
    a.cut();
    a.w.until(() => a.job()?.workerId === medic, 50);
    a.w.step(1);
    a.w.setNeed(medic, 'rest', 95);
    a.w.until(() => { expect(a.dressed() || a.behavior(medic) === 'work').toBe(true); return a.dressed(); }, 500);
    expect(a.w.events('TreatmentDone')[0]?.['medicId']).toBe(medic);
    a.w.until(() => a.behavior(medic) === 'need', 20);
    expect(a.behavior(medic)).toBe('need');
  });

  it('gets the only medic out of bed, but not one who is worn out', () => {
    for (const [rest, comes] of [[60, true], [95, false]] as const) {
      const a = ward(`t1815-asleep-${rest}`, [[20, 12]]);
      const [medic] = a.medics as [EntityId];
      a.w.setNeed(medic, 'rest', 95);
      a.w.until(() => a.behavior(medic) === 'need', 100);
      a.w.step(40);
      expect(a.behavior(medic)).toBe('need');
      a.w.setNeed(medic, 'rest', rest);
      a.cut();
      a.w.step(3);
      expect(a.job()?.workerId === medic).toBe(comes);
      expect(a.behavior(medic)).toBe(comes ? 'work' : 'need');
      if (comes) a.w.until(a.dressed, 500);
      expect(a.dressed()).toBe(comes);
    }
  });

  it('gets the nearest soldier from a quiet post when nobody else can come, and he goes back', () => {
    const a = ward('t1815-post', [[16, 10], [14, 10]]);
    const [far, near] = a.medics as [EntityId, EntityId];
    const run = (cmd: Record<string, unknown>): void => { expect(a.world.applyCommand(cmd as never)).toEqual({ ok: true }); };
    run({ type: 'CreateSquad', name: 'The Yard', leaderId: far });
    const combat = a.w.readers.of<CombatReader>('16');
    const squadId = combat.squads()[0]!.id;
    run({ type: 'SetSquadMembers', squadId, members: [far, near] });
    run({ type: 'SetSquadMode', squadId, mode: 'active' });
    run({ type: 'SetSquadStation', squadId, tile: a.w.index(16, 10, Z) });
    a.w.step(20);
    expect(combat.onDuty(near) && combat.onDuty(far)).toBe(true);
    a.cut();
    a.w.until(() => (a.job()?.workerId ?? 0) !== 0, 100);
    const who = a.job()!.workerId;
    expect(combat.onDuty(who)).toBe(false);
    a.w.until(() => { expect(combat.onDuty(who === far ? near : far)).toBe(true); return a.dressed(); }, 500);
    expect(a.dressed()).toBe(true);
    a.w.until(() => combat.onDuty(who), 50);
    expect(combat.onDuty(who)).toBe(true);
  });

  it('keeps every soldier at his post while a foe is in sight', () => {
    const a = ward('t1815-foe', [[14, 10]]);
    const [soldier] = a.medics as [EntityId];
    expect(a.world.applyCommand({ type: 'CreateSquad', name: 'The Yard', leaderId: soldier }).ok).toBe(true);
    const combat = a.w.readers.of<CombatReader>('16');
    const squadId = combat.squads()[0]!.id;
    expect(a.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' }).ok).toBe(true);
    a.w.step(20);
    a.w.spawnCreature('gloam_warrior', a.w.index(22, 10, Z), 'hostile:gloam');
    a.cut();
    for (let t = 0; t < 40; t += 1) { a.w.step(1); expect(combat.onDuty(soldier)).toBe(true); }
  });

  it('has its bandaging looked at again soon after it was held up, and calls the medic off its diagnosis', () => {
    const a = ward('t1815-retry', [[12, 12]]);
    a.cut();
    a.w.until(() => (a.job()?.workerId ?? 0) !== 0, 50);
    const live = (a.board.jobs as Map<number, NonNullable<ReturnType<typeof a.job>>>).get(a.job()!.id)!;
    a.board.unclaim(live, 'threatened', null);
    expect(LIFELINE_RETRY_TICKS).toBeLessThan(BLOCKED_RETRY_TICKS);
    const from = a.w.tick;
    a.w.step(5);
    expect(a.board.jobs.get(a.world.entities.get(a.medics[0]!, C.Worker)!.jobId)?.key).toBe(`diagnose:${a.patient}`);
    a.w.until(() => (a.job()?.workerId ?? 0) !== 0, BLOCKED_RETRY_TICKS);
    expect(a.w.tick - from).toBeLessThanOrEqual(LIFELINE_RETRY_TICKS + 3);
  });

  it('gets his bandage from the one with the shorter way by the cloth, not from the one beside him', () => {
    const a = ward('t1815-way', [[11, 10], [40, 12]], [44, 12]);
    a.cut();
    a.w.until(() => (a.job()?.workerId ?? 0) !== 0, 50);
    expect(a.job()?.workerId).toBe(a.medics[1]);
  });

  it('goes to meet a far bandage when his bed lies that way, and waits for it when it is near', () => {
    for (const [bed, goes] of [[40, true], [2, false]] as const) {
      const a = ward(`t1815-halfway-${bed}`, [[56, 12]], [58, 12]);
      a.w.build('bed', a.w.index(bed, 10, Z), 'oak');
      a.cut();
      a.w.until(() => (a.job()?.workerId ?? 0) !== 0, 50);
      a.w.step(60);
      const x = a.world.entities.get(a.patient, C.Position)!.x;
      if (goes) expect(x).toBeGreaterThan(14);
      else expect(x).toBe(10);
      a.w.until(a.dressed, 600);
      expect(a.w.tick).toBeLessThan(goes ? 300 : 600);
    }
  });

  it('is left on the way for one who would not live till his turn, and bandaged after him', () => {
    for (const [left, turns] of [[0.45, true], [0.9, false]] as const) {
      const a = ward(`t1815-triage-${left}`, [[34, 10], [14, 16]], [34, 12]);
      const [medic, second] = a.medics as [EntityId, EntityId];
      a.w.setLabor(second, 'medicine', false);
      a.cut();
      a.w.until(() => a.job()?.workerId === medic, 50);
      a.world.emit({ type: 'DamageDealt', defenderId: second, attackerId: 0, part: 'torso', damageType: 'edge', amount: 21 });
      const body = a.world.entities.get(second, C.Body)!;
      body.blood = Math.floor(body.maxBlood * left);
      a.w.step(5);
      expect(a.board.byKey(`stop_bleeding:${second}`)?.workerId).toBe(turns ? medic : 0);
      a.w.until(() => a.w.events('TreatmentDone').filter((e) => e['kind'] === 'stop_bleeding').length === 2, 1200);
      expect(a.w.events('TreatmentDone').find((e) => e['kind'] === 'stop_bleeding')!['patientId']).toBe(turns ? second : a.patient);
    }
  });

  it('says who is on the way before it says there is no hospital', () => {
    const a = ward('t1815-care', [[30, 12]]);
    a.cut();
    a.w.until(() => (a.job()?.workerId ?? 0) !== 0, 50);
    const name = a.world.entities.get(a.medics[0]!, C.Creature)!.name;
    expect(careLine(a.w.readers, a.w.game.registry, strings, a.patient)?.text).toContain(name);
  });
});
