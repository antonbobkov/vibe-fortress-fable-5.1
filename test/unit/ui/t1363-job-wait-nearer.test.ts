/**
 * T-1363: a chop waits because the woodcutter takes the nearer jobs of the same priority first (11 §
 * Assignment sorts a priority's jobs by distance). In `three-years-p4-6` at shift 50 the woodcutter
 * hauled at the chops' priority for fifty days while the Jobs panel said he was "busy with other
 * jobs. It comes next when one is free." The line now says that nearer jobs of its priority come
 * first (`panels.md` § Jobs).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { jobWait } from '@ui/job-wait';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function ctxOf(w: TestWorld): PanelContext {
  return {
    readers: w.readers, registry: w.game.registry, strings,
    submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
}

/** One woodcutter with an axe at (12,10); `near` trees beside him and one far off at priority 5, and `later` near trees at 6. */
function setup(near: number, later = 0) {
  const w = new TestWorld({ seed: 't1363-nearer', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  w.spawnItem('easy_meal', 'dimcap', w.index(20, 20, Z), 60);
  w.spawnItem('drink', 'ale', w.index(21, 20, Z), 60);
  const dis = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Dis' });
  for (const name of world.registry.table('labors').ids()) w.setLabor(dis, name, name === 'woodcutting');
  const p = world.entities.get(dis, C.Position)!;
  const axe = w.spawnItem('axe', 'iron', w.index(p.x, p.y, p.z));
  world.services.items!.attachToCarrier(axe, dis);
  world.entities.add(dis, C.Worker, { ...world.entities.get(dis, C.Worker)!, toolId: axe });
  const pine = w.game.registry.table('materials').index('pine');
  const nearTrees: number[] = [];
  for (let i = 0; i < near; i += 1) {
    const tree = w.index(14 + 2 * i, 12, Z);
    w.map.setKind(tree, TileKind.Tree, pine);
    nearTrees.push(tree);
  }
  const laterTrees: number[] = [];
  for (let i = 0; i < later; i += 1) {
    const tree = w.index(14 + 2 * i, 8, Z);
    w.map.setKind(tree, TileKind.Tree, pine);
    laterTrees.push(tree);
  }
  const far = w.index(50, 50, Z);
  w.map.setKind(far, TileKind.Tree, pine);
  w.step(2);
  expect(world.applyCommand({ type: 'Designate', kind: 'chop', tiles: [far], priority: 5 })).toEqual({ ok: true });
  if (nearTrees.length > 0) expect(world.applyCommand({ type: 'Designate', kind: 'chop', tiles: nearTrees, priority: 5 })).toEqual({ ok: true });
  if (laterTrees.length > 0) expect(world.applyCommand({ type: 'Designate', kind: 'chop', tiles: laterTrees, priority: 6 })).toEqual({ ok: true });
  w.step(1);
  const jobs = w.readers.of<JobsReader>('11');
  const farChop = () => jobs.list('open').find((j) => j.target.kind === 'tile' && j.target.ref === far);
  return { w, jobs, dis: dis as EntityId, farChop };
}

describe('T-1363 a job that waits behind nearer jobs of its priority says so', () => {
  it('the woodcutter at the near chops: the far chop names the nearer jobs, not "busy"', () => {
    const { w, jobs, dis, farChop } = setup(4);
    w.until(() => jobs.forWorker(dis) !== undefined, 50);
    expect(jobs.typeOf(jobs.forWorker(dis)!.id)).toBe('chop');
    expect(jobWait(ctxOf(w), farChop()!)).toEqual({ reason: 'nearer',
      text: 'Nobody takes it yet: 3 jobs of the same priority lie nearer Dis, the only dwarf with the woodcutting labor, and the nearest are taken first. Give it a lower number (more urgent) to have it sooner.' });
  }, 60_000);

  it('one nearer job gives the one line', () => {
    const { w, jobs, dis, farChop } = setup(2);
    w.until(() => jobs.forWorker(dis) !== undefined, 50);
    expect(jobWait(ctxOf(w), farChop()!)?.text).toBe(
      'Nobody takes it yet: 1 job of the same priority lies nearer Dis, the only dwarf with the woodcutting labor, and the nearest is taken first. Give it a lower number (more urgent) to have it sooner.');
  }, 60_000);

  it('with no other job open it is busy, and it comes next', () => {
    const { w, jobs, dis, farChop } = setup(1);
    w.until(() => jobs.forWorker(dis) !== undefined, 50);
    expect(jobWait(ctxOf(w), farChop()!)?.reason).toBe('busy');
  }, 60_000);

  it('a nearer job of a later priority does not count', () => {
    const { w, jobs, dis, farChop } = setup(1, 3);
    w.until(() => jobs.forWorker(dis) !== undefined, 50);
    expect(jobs.forWorker(dis)?.priority).toBe(5);
    expect(jobWait(ctxOf(w), farChop()!)?.reason).toBe('busy');
  }, 60_000);
});
