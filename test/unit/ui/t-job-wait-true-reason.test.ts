/**
 * `panels.md` § Jobs, why nobody takes an open job. Two reasons that never pass were given as a queue ("3 more urgent jobs
 * come first"): a job whose way was cut after it was made (play-test 61: an engraving open for 243 days), and hunts whose
 * hunters all have a squad's melee weapon in hand (play-test 60: 21 days).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { jobWait } from '@ui/job-wait';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function hall(seed: string, labors: readonly string[]): { w: TestWorld; dis: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dis = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Dis' });
  for (const l of w.game.registry.table('labors').ids()) w.setLabor(dis, l, labors.includes(l));
  w.spawnItem('easy_meal', 'dimcap', w.index(20, 20, Z), 60);
  w.spawnItem('drink', 'ale', w.index(21, 20, Z), 60);
  return { w, dis };
}

const waits = (w: TestWorld, type: string, at?: number): string | undefined => {
  const jobs = w.readers.of<JobsReader>('11');
  const job = jobs.list('open').find((j) => jobs.typeOf(j.id) === type && (at === undefined || j.target.ref === at));
  return job === undefined ? undefined : jobWait({ readers: w.readers, registry: w.game.registry, strings }, job)?.text;
};

describe('why an open job waits', () => {
  it('names the way that was cut, and not the jobs before it', () => {
    const { w, dis } = hall('wait-cut-off', ['woodcutting']);
    const { items } = w.game.world.services;
    const table = w.game.registry.table('materials');
    const axe = w.spawnItem('axe', 'iron', w.index(12, 10, Z));
    items!.attachToCarrier(axe, dis);
    w.game.world.entities.add(dis, C.Worker, { ...w.game.world.entities.get(dis, C.Worker)!, toolId: axe });
    const trees = [w.index(14, 12, Z), w.index(18, 12, Z), w.index(22, 12, Z), w.index(50, 50, Z)];
    for (const t of trees) w.map.setKind(t, TileKind.Tree, table.index('pine'));
    w.step(2);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'chop', tiles: trees, priority: 5 })).toEqual({ ok: true });
    w.step(1);
    expect(waits(w, 'chop', trees[3])).toContain('lie nearer');
    for (let x = 48; x <= 52; x += 1) for (let y = 48; y <= 52; y += 1) if (x === 48 || x === 52 || y === 48 || y === 52) w.carve(w.index(x, y, Z), TileKind.Wall, table.index('granite'));
    w.step(2);
    expect(waits(w, 'chop', trees[3])).toContain('no free dwarf with the woodcutting labor can reach it');
  }, 60_000);

  it('names the weapon a hunter has in hand in place of a bow', () => {
    const { w, dis } = hall('wait-armed', ['hunting']);
    const spear = w.spawnItem('spear', 'iron', w.index(12, 10, Z));
    w.game.world.services.items!.attachToCarrier(spear, dis);
    w.game.world.entities.add(dis, C.Equipment, { weapon: spear, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
    w.spawnItem('crossbow', 'iron', w.index(13, 10, Z));
    w.spawnItem('bolt', 'iron', w.index(13, 11, Z), 20);
    w.spawnCreature('deer', w.index(50, 20, Z), 'wild');
    for (let t = 0; t < TICKS_PER_DAY && waits(w, 'hunt') === undefined; t += 1) w.step(1);
    w.step(100);
    expect(waits(w, 'hunt')).toBe('Nobody takes it: Dis, the only dwarf with the hunting labor, has a weapon in hand that is no bow or crossbow. Give hunting to a dwarf in no squad [l].');
  }, 60_000);
});
