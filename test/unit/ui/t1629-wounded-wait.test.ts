/**
 * T-1629: in play-test 43 eight wounded lay untreated for thirty days while the hall's medics drilled, and nothing said
 * so. Once a day the log says who waits and why nobody treats them, and is silent once the player has done something.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { MilitaryPanel } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { woundedWait } from '@ui/wounded-wait';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function hall(seed: string, damageType: 'edge' | 'blunt') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const [medic, hurt] = [[20, 20], [10, 10]].map(([x, y]) => w.spawnDwarf({ at: w.index(x!, y!, Z), skills: { medicine: 20 } })) as [EntityId, EntityId];
  for (const id of [medic, hurt]) for (const l of labors) w.setLabor(id, l, l === 'medicine' && id === medic);
  w.spawnItem('cloth', 'flax_cloth', w.index(11, 12, Z), 5);
  const run = (cmd: Record<string, unknown>): void => { expect(w.game.world.applyCommand(cmd as never)).toMatchObject({ ok: true }); };
  const env = { readers: w.readers, registry: w.game.registry, strings };
  const hit = (): void => { w.game.world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: damageType === 'blunt' ? 'left_leg' : 'left_arm', damageType, amount: damageType === 'blunt' ? 13 : 8 }); };
  return { w, medic, hurt, run, env, hit, name: (id: EntityId): string => w.game.world.entities.get(id, C.Creature)!.name };
}

describe('T-1629 the wounded who wait', () => {
  it('names the only medic, her squad and what frees her, one line for all the days, and is silent once she is free', () => {
    const { w, medic, hurt, run, env, hit, name } = hall('t1629-duty', 'edge');
    run({ type: 'CreateSquad', name: 'The Yard', leaderId: medic });
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    run({ type: 'SetSquadMode', squadId, mode: 'active' });
    // She stops the bleeding from her post (T-1815); the suture waits for her.
    w.spawnItem('thread', 'flax_thread', w.index(31, 31, Z), 5);
    w.step(5);
    hit();
    w.step(50);
    expect(w.game.world.entities.has(hurt, C.Patient)).toBe(true);
    expect(woundedWait(env, w.tick)).toBeNull();
    w.step(TICKS_PER_DAY / 2);
    const said = `${name(hurt)} waits for treatment. ${name(medic)}, the only one with Medicine, is on duty with The Yard: Train or Off [m] frees a medic for the wounded.`;
    expect(woundedWait(env, w.tick)?.text).toBe(said);
    const log = new AnnouncementLog(strings, w.game.registry);
    expect(log.woundedAlert(w.readers, w.tick)?.line.text).toBe(said);
    expect(log.woundedAlert(w.readers, w.tick + TICKS_PER_DAY)?.line.text).toBe(said);
    expect(log.lines).toHaveLength(1);
    run({ type: 'SetSquadMode', squadId, mode: 'off' });
    w.step(2);
    expect(woundedWait(env, w.tick)).toBeNull();
  });

  it('names the splint that is wanting, until the player has ordered one', () => {
    const { w, hurt, run, env, hit, name } = hall('t1629-splint', 'blunt');
    const bench = w.build('carpenter', w.index(30, 30, Z), 'oak');
    hit();
    w.until(() => w.readers.of<JobsReader>('11').list().some((j) => w.readers.of<JobsReader>('11').typeOf(j.id) === 'set_bone'), 200);
    w.step(TICKS_PER_DAY / 2);
    expect(woundedWait(env, w.tick)?.text).toContain(`${name(hurt)} needs a splint, and there is none: order one at`);
    run({ type: 'AddWorkOrder', workshopId: bench, order: { recipeId: 'make_splint', mode: 'once', remaining: 1, threshold: 0, priority: 5 } });
    expect(woundedWait(env, w.tick)).toBeNull();
  });

  it('adding the Chief medic to a squad says what it costs', () => {
    const { w, medic, hurt, run, name } = hall('t1629-chief', 'edge');
    run({ type: 'AssignTitle', dwarfId: medic, title: 'chief_medic' });
    run({ type: 'CreateSquad', name: 'The Yard', leaderId: hurt });
    w.step(1);
    const said: string[] = [];
    const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings, notice: (text) => { said.push(text); },
      submit: (cmd) => w.submit(cmd), focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
    const panel = new MilitaryPanel();
    panel.openChoice(ctx, 'add');
    panel.commitChoice(ctx, 0);
    expect(said).toEqual([`Only the Chief medic diagnoses the wounded: while ${name(medic)} is on duty with The Yard, nobody does. On Train, a medic leaves the drill for a patient.`]);
  });
});
