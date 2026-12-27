/**
 * T-1629: play-test 43's Chief medic drilled with her squad while the wounded lay waiting. A drill is not a fight: a
 * medic in a squad on Train leaves it for a patient nobody off duty is free for, and goes back. On Active she stops his
 * bleeding when nobody else can (T-1815), and leaves the rest of the treatment for one off duty.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { PanelContext } from '@ui/panels/context';
import { squadStatus } from '@ui/panels/military';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

function yard(seed: string, mode: 'train' | 'active', civilian = false) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const at = (x: number, y: number): number => w.index(x, y, Z);
  const [medic, mate, hurt, other] = [[20, 20], [21, 20], [10, 10], [12, 10]].map(([x, y]) => w.spawnDwarf({ at: at(x!, y!), skills: { medicine: 20 } })) as [EntityId, EntityId, EntityId, EntityId];
  for (const id of [medic, mate, hurt, other]) {
    for (const l of labors) w.setLabor(id, l, l === 'medicine' && (id === medic || (id === other && civilian)));
  }
  w.zone('barracks', [at(20, 20), at(21, 20), at(20, 21), at(21, 21)]);
  w.spawnItem('cloth', 'flax_cloth', at(11, 12), 5);
  const run = (cmd: Record<string, unknown>): void => { expect(w.game.world.applyCommand(cmd as never)).toEqual({ ok: true }); };
  run({ type: 'CreateSquad', name: 'The Yard', leaderId: medic });
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  run({ type: 'SetSquadMembers', squadId, members: [medic, mate] });
  run({ type: 'SetSquadMode', squadId, mode });
  w.step(20);
  expect(combat.onDuty(medic)).toBe(true);
  w.game.world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 8 });
  const dressed = (): boolean => w.events('TreatmentDone').some((e) => e['patientId'] === hurt && e['kind'] === 'stop_bleeding');
  return { w, combat, medic, mate, other, hurt, dressed, open: () => w.game.world.entities.has(hurt, C.Patient) };
}

describe('T-1629 a medic leaves the drill for a patient', () => {
  it('on Train she bandages him while her comrade drills on, and is back on duty when it is done', () => {
    const a = yard('t1629-train', 'train');
    a.w.until(() => !a.combat.onDuty(a.medic), 200);
    const ctx = { readers: a.w.readers, registry: a.w.game.registry, strings } as unknown as PanelContext;
    expect(squadStatus(ctx, a.combat.squads()[0]!)?.text).toContain('1 with the wounded');
    a.w.until(a.dressed, TICKS_PER_DAY / 2);
    expect(a.dressed()).toBe(true);
    expect(a.combat.onDuty(a.mate)).toBe(true);
    a.w.until(() => a.combat.onDuty(a.medic), TICKS_PER_DAY);
    expect(a.combat.onDuty(a.medic)).toBe(true);
  });

  it('on Active she stops his bleeding, and is on duty again while the rest waits', () => {
    const a = yard('t1629-active', 'active');
    a.w.until(a.dressed, 300);
    a.w.until(() => a.combat.onDuty(a.medic), 20);
    for (let i = 0; i < 300; i += 1) { a.w.step(1); expect(a.combat.onDuty(a.medic)).toBe(true); }
    expect(a.w.events('TreatmentDone').map((e) => e['kind'])).not.toContain('suture');
  });

  it('with a medic off duty and free she drills on', () => {
    const a = yard('t1629-civil', 'train', true);
    a.w.until(() => { expect(a.combat.onDuty(a.medic)).toBe(true); return a.dressed(); }, TICKS_PER_DAY / 2);
    expect(a.dressed()).toBe(true);
  });
});
