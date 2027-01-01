/**
 * T-1948, 17 § Player-facing behavior, *He will bleed to death* (play-test 76): a dwarf whom no help will reach in time is named while he
 * lives, with the key that goes there; and never together with the line that says nobody goes to him.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Motion, type Wound } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

/** A dwarf out cold whose wound bleeds `bleed` a health update, with blood for `hours`; a friend with cloth stands at x 24 + `far`. */
function fallen(seed: string, how: { hours: number; foes?: number; medicine?: boolean; far?: number }) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const far = how.far ?? 30;
  w.spawnItem('cloth', 'flax_cloth', w.index(23 + far, 40, Z), 8);
  const friend = w.spawnDwarf({ at: w.index(24 + far, 40, Z) });
  const patient = w.spawnDwarf({ at: w.index(24, 40, Z) });
  w.setLabor(friend, 'medicine', how.medicine !== false);
  const { entities } = w.game.world;
  const party = entities.create('party');
  for (let k = 0; k < (how.foes ?? 0); k += 1) {
    const id = w.spawnCreature('gloam_warrior', w.index(29 + k, 38, Z), 'hostile:gloam');
    entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    entities.add(id, C.Motion, { ...(entities.get(id, C.Motion) as Motion), speed: 0 });
  }
  w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 });
  w.step(1);
  const body = entities.get(patient, C.Body)!;
  const wound: Wound = {
    type: 'cut', severity: 'serious', bleed: 1, pain: 10, healRemaining: 3000, damage: 6, bandaged: false, sutured: false, splinted: false, cleaned: false, dressed: false,
    infected: false, infectedSince: 0, createdTick: w.tick,
  };
  for (const part of body.parts) part.wounds = [];
  body.parts[0]!.wounds = [wound];
  body.blood = Math.ceil(body.maxBlood * 0.2) + (how.hours * TICKS_PER_HOUR) / 5;
  body.conscious = false;
  const log = new AnnouncementLog(strings, w.game.registry);
  const told: string[] = [];
  const hour = (): { kept: string | undefined; out: string[] } => ({
    kept: log.careKeptAlert(w.readers, told, w.tick)?.line.text, out: log.bleedsOutAlerts(w.readers, told, w.tick).map((a) => a.line.text),
  });
  return { w, patient, friend, name: entities.get(patient, C.Creature)!.name, log, told, hour };
}

describe('T-1948 he will bleed to death', () => {
  it('is said once, with the hours left and where to go, when nobody comes', () => {
    const f = fallen('t1948-alone', { hours: 5, medicine: false });
    f.w.step(2);
    const first = f.hour();
    // A fresh wound: somebody may still come.
    expect(first.out).toEqual([]);
    f.w.step(TICKS_PER_HOUR);
    expect(f.hour().out).toEqual([`${f.name} will bleed to death in 4 hours, and no medic is on the way. [End] goes there.`]);
    const line = f.log.lines[f.log.lines.length - 1]!;
    expect([line.severity, line.subject]).toEqual(['danger', f.patient]);
    f.w.step(TICKS_PER_HOUR);
    expect(f.hour().out).toEqual([]);
  });

  it('not with a medic who comes in time, and with one who is too far off', () => {
    for (const [far, hours, says] of [[20, 6, 0], [60, 5, 1]] as const) {
      const f = fallen(`t1948-medic-${far}`, { hours, far });
      f.w.until(() => (f.w.readers.of<JobsReader>('11').byKey(`stop_bleeding:${f.patient}`)?.workerId ?? 0) !== 0, 100);
      const { out } = f.hour();
      expect(out, `a medic ${far} steps away`).toHaveLength(says);
      if (says === 1) expect(out[0]).toMatch(/will bleed to death in \d hours?, and the medic is too far away\. \[End\] goes there\.$/);
    }
  });

  it('never together with the line that nobody goes to him, whichever comes first', () => {
    const near = fallen('t1948-near', { hours: 5, foes: 4 });
    near.w.step(TICKS_PER_HOUR);
    const said = near.hour();
    expect(said.kept).toMatch(/is bleeding, and 4 foes stand near/);
    expect(said.out).toEqual([]);
    near.w.step(5);
    expect(near.hour()).toEqual({ kept: undefined, out: [] });
    const first = fallen('t1948-first', { hours: 5, foes: 4 });
    first.w.step(TICKS_PER_HOUR);
    expect(first.log.bleedsOutAlerts(first.w.readers, first.told, first.w.tick)).toHaveLength(1);
    expect(first.hour()).toEqual({ kept: undefined, out: [] });
  });

  it('a wound that is bound is forgotten, and a new one said again', () => {
    const f = fallen('t1948-again', { hours: 5, medicine: false });
    f.w.step(TICKS_PER_HOUR + 2);
    expect(f.hour().out).toHaveLength(1);
    const wound = f.w.game.world.entities.get(f.patient, C.Body)!.parts[0]!.wounds[0]!;
    wound.bandaged = true;
    expect(f.hour().out).toEqual([]);
    expect(f.told).toEqual([]);
    wound.bandaged = false;
    expect(f.hour().out).toHaveLength(1);
  });
});

