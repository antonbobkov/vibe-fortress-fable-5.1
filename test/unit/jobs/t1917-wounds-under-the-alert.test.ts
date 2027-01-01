/**
 * 17 § Patients and hospitals, *Wounds under the alert* (T-1917): one who is hurt and no patient has his wounds tended under the
 * Hearth alert, by whoever of the sheltering has a way to him under a roof and off the foe's ground.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { JobsReader } from '@systems/jobs';
import { jobWait } from '@ui/job-wait';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 7;
const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A hearth hall at the west end of a long room, the bucket at the other; a dwarf in the hall with a cut that has clotted. */
function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.digRoom(14, 14, Z, 50, 14);
  for (let y = 14; y < 28; y += 1) for (let x = 14; x < 64; x += 1) w.discover(w.index(x, y, Z));
  w.build('hearth', w.index(20, 20, Z), 'granite');
  w.zone('hearth_hall', Array.from({ length: 49 }, (_, k) => w.index(17 + (k % 7), 17 + Math.floor(k / 7), Z)));
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const hurt = w.spawnDwarf({ at: w.index(18, 19, Z) });
  const medic = w.spawnDwarf({ at: w.index(19, 19, Z), skills: { medicine: 20 } });
  for (const l of labors) { w.setLabor(hurt, l, false); w.setLabor(medic, l, l === 'medicine'); }
  const bucket = w.spawnItem('bucket', 'oak', w.index(58, 21, Z));
  const step = (n: number): void => { for (let k = 0; k < n; k += 1) { if (k % 50 === 0) for (const id of [hurt, medic]) for (const need of NEEDS) w.setNeed(id, need, 0); w.step(1); } };
  const cut = ent.get(hurt, C.Body)?.parts[2];
  cut?.wounds.push({ type: 'cut', severity: 'light', damage: 2, bleed: 0, pain: 2, healRemaining: 6000, infected: false, bandaged: false, cleaned: false, dressed: false, sutured: false, splinted: false, createdTick: w.tick - 200 } as never);
  const clean = (): boolean => cut?.wounds.every((x) => x.cleaned) === true;
  const jobs = w.readers.of<JobsReader>('11');
  const why = (): string | undefined => {
    const job = jobs.list('open').find((j) => jobs.typeOf(j.id) === 'clean_wound');
    return job === undefined ? undefined : jobWait({ readers: w.readers, registry: w.game.registry, strings } as never, job)?.text;
  };
  expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  return { w, ent, hurt, medic, bucket, step, clean, why };
}

describe('T-1917 wounds under the Hearth alert', () => {
  it('a medic leaves the hall for the bucket and cleans the cut of one who is no patient', () => {
    const a = hall('wounds-alert');
    a.step(20);
    expect(a.ent.has(a.hurt, C.Patient)).toBe(false);
    a.step(900);
    expect(a.clean()).toBe(true);
    expect(a.w.game.world.fortress.alert).toBe('hearth');
  }, 60_000);

  it('nobody goes out under the sky for it, and the Jobs panel says that it waits for the alert', () => {
    const a = hall('wounds-sky');
    for (let y = 14; y < 28; y += 1) a.w.map.setFlag(a.w.index(58, y, Z), TileFlag.Outdoor, true);
    a.step(900);
    expect(a.clean()).toBe(false);
    expect(a.why()).toMatch(/in shelter under the Hearth alert\. It waits until the alert is lowered/);
    a.w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' });
    a.step(900);
    expect(a.clean()).toBe(true);
  }, 60_000);

  it('nor past a foe; once the foe is gone somebody does', () => {
    const a = hall('wounds-foe');
    const { w, ent } = a;
    const at = w.index(40, 21, Z);
    const foe = w.spawnCreature('gloam_warrior', at, 'hostile:gloam');
    const partyId = ent.create('party');
    ent.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [foe], leaderId: foe, state: 'loiter', goalTile: -1, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'e', size: 1 } as never);
    ent.add(foe, C.Hostile, { partyId, role: 'raider', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    for (let k = 0; k < 900; k += 1) { w.movement.teleport(foe, at); a.step(1); }
    expect(a.clean()).toBe(false);
    ent.destroy(foe);
    a.step(900);
    expect(a.clean()).toBe(true);
  }, 60_000);

  it('a day of it: the medic is back in the hall between two cuts', () => {
    const a = hall('wounds-back');
    a.step(TICKS_PER_DAY);
    expect(a.clean()).toBe(true);
    expect(a.ent.get(a.medic, C.Brain)?.behavior).toBe('retreat');
  }, 60_000);
});
