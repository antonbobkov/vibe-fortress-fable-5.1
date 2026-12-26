/** 11 § Assignment, a lever under the Hearth alert (T-1719): nobody of the shelter goes to one past a foe, and the Jobs panel says so at once. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { JobsReader } from '@systems/jobs';
import { jobWait } from '@ui/job-wait';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 7;

describe('T-1719 a lever past a foe under the Hearth alert', () => {
  it('waits while the foe stands there, says why, and is pulled when it is gone', () => {
    const w = new TestWorld({ seed: 'lever-foe', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    w.digRoom(14, 14, Z, 50, 14);
    for (let y = 14; y < 28; y += 1) for (let x = 14; x < 64; x += 1) w.discover(w.index(x, y, Z));
    w.build('hearth', w.index(20, 20, Z), 'granite');
    w.zone('hearth_hall', Array.from({ length: 49 }, (_, k) => w.index(17 + (k % 7), 17 + Math.floor(k / 7), Z)));
    const lever = w.build('lever', w.index(58, 21, Z), 'granite');
    for (const x of [18, 19]) w.spawnDwarf({ at: w.index(x, 19, Z) });
    const at = w.index(61, 21, Z);
    const foe = w.spawnCreature('gloam_warrior', at, 'hostile:gloam');
    const partyId = ent.create('party');
    ent.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [foe], leaderId: foe, state: 'loiter', goalTile: -1, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'e', size: 1 } as never);
    ent.add(foe, C.Hostile, { partyId, role: 'raider', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    const step = (n: number): void => { for (let k = 0; k < n; k += 1) { if (ent.alive(foe)) w.movement.teleport(foe, at); w.step(1); } };
    const pulled = (): boolean => w.events('MechanismTriggered').some((e) => e['sourceId'] === lever);
    const jobs = w.readers.of<JobsReader>('11');
    const why = (): string | undefined => {
      const job = jobs.list('open').find((j) => jobs.typeOf(j.id) === 'pull_lever');
      return job === undefined ? undefined : jobWait({ readers: w.readers, registry: w.game.registry, strings } as never, job)?.text;
    };
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'PullLever', leverId: lever }).ok).toBe(true);
    step(300);
    expect(pulled()).toBe(false);
    expect(why()).toBe('Nobody goes out to it under the Hearth alert: every way there leads past a foe. It is pulled when the way is clear.');
    ent.destroy(foe);
    step(400);
    expect(pulled()).toBe(true);
    expect(w.game.world.fortress.alert).toBe('hearth');
  }, 60_000);
});
