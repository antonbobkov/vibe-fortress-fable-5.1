/**
 * T-1775: digging stood still for days, and no row of Jobs said why: one pick drilled with a squad and
 * two were with dwarves who hauled. Jobs says the sum in one line, and the squad page names the member
 * who keeps one of the hall's last picks (`panels.md` § Jobs, § Military).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { Job, JobsReader } from '@systems/jobs';
import { squadToolsText, toolLines } from '@ui/job-wait';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { makeSquad } from '../../scenarios/wild-squad-arena';
import { strings } from './ui-fixture';

function setup() {
  const w = new TestWorld({ seed: 't1775-picks', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const [hrolf, dis, orm] = ['Hrolf', 'Dis', 'Orm'].map((name, i) => w.spawnDwarf({ at: w.index(12 + i, 10, Z), name })) as [EntityId, EntityId, EntityId];
  for (const id of [hrolf, dis, orm]) {
    const p = world.entities.get(id, C.Position)!;
    const pick = w.spawnItem('pick', 'iron', w.index(p.x, p.y, p.z));
    world.services.items!.attachToCarrier(pick, id);
    world.entities.add(id, C.Worker, { ...world.entities.get(id, C.Worker)!, toolId: pick });
  }
  const ctx = { readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext;
  const now = w.readers.calendar.tick;
  /** `n` digs opened `days` ago. */
  const digs = (n: number, days: number): Pick<Job, 'state' | 'tool' | 'createdTick'>[] =>
    Array.from({ length: n }, () => ({ state: 'open' as const, tool: 'pick', createdTick: now - days * TICKS_PER_DAY }));
  return { w, world, ctx, digs, hrolf, dis, orm };
}

describe('T-1775 who has the picks', () => {
  it('says who drills with one and who hauls with one, once ten digs have waited two days', () => {
    const { w, world, ctx, digs, hrolf, dis, orm } = setup();
    expect(toolLines(ctx, digs(12, 3))).toEqual([]);
    makeSquad(w, 'Hearthguard', [hrolf], false, w.index(12, 10, Z));
    expect(toolLines(ctx, digs(9, 3))).toEqual([]);
    expect(toolLines(ctx, digs(12, 1))).toEqual([]);
    expect(toolLines(ctx, digs(12, 3))).toEqual(['12 digs wait. 3 picks: Hrolf has one, on duty with a squad. Put mining first in Labors, or make another pick and turn mining on for one more of us.']);
    // One of the two others fells a tree.
    const tree = w.index(20, 20, Z);
    w.map.setKind(tree, TileKind.Tree, w.game.registry.table('materials').index('pine'));
    const axe = w.spawnItem('axe', 'iron', w.index(13, 11, Z));
    expect(axe).toBeGreaterThan(0);
    world.applyCommand({ type: 'Designate', kind: 'chop', tiles: [tree], priority: 1 });
    const jobs = w.readers.of<JobsReader>('11');
    w.until(() => [dis, orm].some((d) => jobs.forWorker(d)?.tool === 'axe'), 400);
    expect(toolLines(ctx, digs(12, 3))[0]).toMatch(/^12 digs wait\. 3 picks: Hrolf has one, on duty with a squad; (Dis|Orm) has one, at other work \(woodcutting\)\./);
  }, 60_000);

  it('the squad page names the member who keeps one of the last three, and is silent with a fourth in store', () => {
    const { w, ctx, hrolf, dis } = setup();
    expect(squadToolsText(ctx, [hrolf])).toBe('Hrolf keeps one of our 3 picks.');
    expect(squadToolsText(ctx, [])).toBe('');
    w.map.setKind(w.index(18, 18, Z), TileKind.Floor, 1);
    w.spawnItem('pick', 'iron', w.index(18, 18, Z));
    expect(squadToolsText(ctx, [hrolf, dis])).toBe('');
  });
});
