/** T-1801: a hall's buckets went off for good with whoever last cleaned a wound, and an infection waited in line like a scratch (11 § Assignment, 17 § Patients and hospitals). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { woundedWait } from '@ui/wounded-wait';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** A medic and so many others with a light cut each, which clots and asks for cleaning. */
function hall(seed: string, hurt: number, medics = 1) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const spawn = (n: number, y: number, medicine: boolean): EntityId[] => Array.from({ length: n }, (_, k) => {
    const id = w.spawnDwarf({ at: w.index(20 + 2 * k, y, Z), skills: { medicine: medicine ? 20 : 0 } });
    for (const l of labors) w.setLabor(id, l, medicine && l === 'medicine');
    return id;
  });
  const [healers, wounded] = [spawn(medics, 20, true), spawn(hurt, 24, false)];
  const e = w.game.world.entities;
  const cut = (id: EntityId, infected: boolean): void => {
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 4 });
    w.step(2);
    const body = e.get(id, C.Body)!;
    for (const wound of body.parts.flatMap((p) => p.wounds)) Object.assign(wound, { bleed: 0, ...(infected ? { infected: true, infectedSince: w.tick } : {}) });
  };
  const cleaning = (id: EntityId) => w.readers.of<JobsReader>('11').byKey(`clean_wound:${id}`);
  return { w, healers, wounded, cut, cleaning, e };
}

describe('T-1801 the bucket and the infected', () => {
  it('a bucket is put down when its job is over, and one that is on a back for nothing at once', () => {
    const { w, healers: [medic], wounded: [hurt], cut, e } = hall('t1801-bucket', 1);
    const bucket = w.spawnItem('bucket', 'oak', w.index(26, 20, Z));
    const spare = w.spawnItem('bucket', 'oak', w.index(28, 20, Z));
    w.items.attachToCarrier(spare, hurt!);
    cut(hurt!, false);
    expect(e.get(spare, C.Item)!.carriedBy).toBe(0);
    let held = false;
    w.until(() => { held ||= [bucket, spare].some((id) => e.get(id, C.Item)!.carriedBy === medic); return w.events('TreatmentDone').some((t) => t['kind'] === 'clean_wound'); }, TICKS_PER_DAY);
    expect(held).toBe(true);
    w.step(3);
    expect([bucket, spare].map((id) => e.get(id, C.Item)!.carriedBy)).toEqual([0, 0]);
    expect(e.get(medic!, C.Worker)!.toolId).toBe(0);
  });

  it('an infected wound goes before the open ones, and before all but the bleeding after a day', () => {
    const { w, wounded: [near, far], cut, cleaning, e } = hall('t1801-first', 2, 0);
    w.spawnItem('brightleaf', 'brightleaf', w.index(30, 20, Z), 3);
    cut(near!, false);
    cut(far!, true);
    w.step(120);
    expect([cleaning(near!)?.priority, cleaning(far!)?.priority]).toEqual([3, 2]);
    for (const wound of e.get(far!, C.Body)!.parts.flatMap((p) => p.wounds)) wound.infectedSince = w.tick - TICKS_PER_DAY;
    w.step(120);
    expect([cleaning(near!)?.priority, cleaning(far!)?.priority]).toEqual([3, 1]);
  });

  it('one that nobody has come to says so, and what keeps them', () => {
    const { w, healers: [first, second], wounded: [hurt], cut, e } = hall('t1801-line', 1, 2);
    w.spawnItem('brightleaf', 'brightleaf', w.index(30, 20, Z), 3);
    cut(hurt!, true);
    const name = (id: EntityId): string => e.get(id, C.Creature)!.name;
    const jobs = w.readers.of<JobsReader>('11');
    // No bucket at all: the line for that is the other one.
    w.until(() => jobs.byKey(`clean_wound:${hurt!}`) !== undefined, 200);
    w.step(TICKS_PER_DAY / 2 + 10);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(woundedWait(env, w.tick)?.text).toContain(`${name(hurt!)} has a wound to clean, and there is no bucket`);
    // The only one is in a hand that does something else with it.
    const job = jobs.byKey(`clean_wound:${hurt!}`)! as { state: string; blockedReason: string | null };
    Object.assign(job, { state: 'open', blockedReason: null });
    const bucket = w.spawnItem('bucket', 'oak', w.index(26, 20, Z));
    w.items.attachToCarrier(bucket, first!);
    e.add(first!, C.Worker, { ...e.get(first!, C.Worker)!, toolId: bucket });
    e.add(first!, C.Brain, { ...e.get(first!, C.Brain)!, behavior: 'need', activity: 'sleep' });
    expect(second).toBeDefined();
    expect(woundedWait(env, w.tick)?.text).toBe(`${name(hurt!)} waits for treatment. The wound is infected, and may kill any night. Nobody takes it yet: the only bucket is with ${name(first!)}, sleeping. The other medicine dwarf has none: make or buy another bucket.`);
  });
});
