/**
 * 17 § Wounds: a dwarf who has lost both arms or both legs does no more jobs. 11 § Assignment: once healed he is no
 * patient, and kept the hall's only pick for good; 11 § Labors and the Jobs panel took him for a hand like any other.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { HealthReader } from '@systems/health/reader';
import type { JobsReader } from '@systems/jobs';
import { jobWait } from '@ui/job-wait';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

function hall(seed: string): { w: TestWorld; dis: EntityId; bob: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dis = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Dis' });
  const bob = w.spawnDwarf({ at: w.index(12, 14, Z), name: 'Bob' });
  w.spawnItem('easy_meal', 'dimcap', w.index(20, 20, Z), 60);
  w.spawnItem('drink', 'ale', w.index(21, 20, Z), 60);
  return { w, dis, bob };
}

const only = (w: TestWorld, id: EntityId, on: string): void => { for (const l of w.game.registry.table('labors').ids()) w.setLabor(id, l, l === on); };

function maim(w: TestWorld, id: EntityId, limb: 'arm' | 'leg'): void {
  const { entities } = w.game.world;
  entities.add(id, C.Body, { ...entities.get(id, C.Body)!, permanent: [`lost_left_${limb}`, `lost_right_${limb}`] });
  expect(w.readers.of<HealthReader>('17').canWork(id)).toBe(false);
  expect(entities.has(id, C.Patient)).toBe(false);
}

const tree = (w: TestWorld): void => {
  const at = w.index(16, 20, Z);
  w.map.setKind(at, TileKind.Tree, w.game.registry.table('materials').index('pine'));
  w.step(2);
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'chop', tiles: [at], priority: 5 })).toEqual({ ok: true });
};

describe('a dwarf who works no more', () => {
  it('puts the only axe down for one who can use it', () => {
    const { w, dis, bob } = hall('maimed-axe');
    const { entities, services } = w.game.world;
    for (const id of [dis, bob]) only(w, id, 'woodcutting');
    const axe = w.spawnItem('axe', 'iron', w.index(12, 10, Z));
    services.items!.attachToCarrier(axe, dis);
    entities.add(dis, C.Worker, { ...entities.get(dis, C.Worker)!, toolId: axe });
    maim(w, dis, 'leg');
    tree(w);
    w.until(() => w.events('JobCompleted').some((e) => e['jobType'] === 'chop'), 2 * TICKS_PER_DAY);
    expect(w.events('JobCompleted').find((e) => e['jobType'] === 'chop')?.['workerId']).toBe(bob);
  }, 60_000);

  it('gives back the job he was at when he was maimed, for one who can do it', () => {
    for (const limb of ['arm', 'leg'] as const) {
      const { w, dis, bob } = hall(`maimed-at-work-${limb}`);
      only(w, dis, 'woodcutting');
      only(w, bob, 'hauling');
      w.spawnItem('axe', 'iron', w.index(12, 12, Z));
      tree(w);
      const jobs = w.readers.of<JobsReader>('11');
      w.until(() => jobs.list().some((j) => j.workerId === dis && j.state === 'working'), TICKS_PER_DAY);
      maim(w, dis, limb);
      w.step(20);
      expect(w.game.world.entities.get(dis, C.Worker)!.jobId).toBe(0);
      w.setLabor(bob, 'woodcutting', true);
      w.until(() => w.events('JobCompleted').some((e) => e['jobType'] === 'chop' && e['workerId'] === bob), 2 * TICKS_PER_DAY);
    }
  }, 60_000);

  it('is named by the Jobs panel as why his work waits', () => {
    const { w, dis, bob } = hall('maimed-wait');
    only(w, dis, 'woodcutting');
    only(w, bob, 'mining');
    w.spawnItem('axe', 'iron', w.index(12, 12, Z));
    maim(w, dis, 'arm');
    tree(w);
    w.step(20);
    const jobs = w.readers.of<JobsReader>('11');
    const chop = jobs.list('open').find((j) => jobs.typeOf(j.id) === 'chop')!;
    expect(jobWait({ readers: w.readers, registry: w.game.registry, strings }, chop)?.text)
      .toBe('Nobody takes it: Dis, the only dwarf with the woodcutting labor, has lost both arms or both legs and works no more. Give woodcutting to another dwarf [l].');
  }, 60_000);
});
