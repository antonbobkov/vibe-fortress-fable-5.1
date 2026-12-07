/**
 * T-912: on `three-years-p4-2` the mason's `make_memorial_slab` job stood open, neither claimed nor
 * blocked, for 156 days, with the mason's other orders behind it. The slab is engraving, a `crafts`
 * recipe, and the mason's assigned worker was the script's builder, who has masonry and not crafts:
 * the job was held for a worker who could not take it, and while some dwarf had crafts it never
 * blocked `no_worker`. Now (12 § Operation) the assigned worker holds the jobs of the labors he has;
 * a job of a labor he lacks is open to every worker with it, and a job held for him that he can no
 * longer take (its labor turned off since) is let go and made again.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../scenarios/test-world';

const Z = 40;

function ground(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let y = 10; y <= 30; y += 1) for (let x = 10; x <= 30; x += 1) {
    const t = w.index(x, y, Z);
    w.carve(t, TileKind.Floor, granite);
    w.map.setFlag(t, TileFlag.Grass, false);
  }
  return w;
}

/** A dwarf with only these labors enabled. */
function worker(w: TestWorld, x: number, labors: string[]): number {
  const id = w.spawnDwarf({ at: w.index(x, 12, Z) });
  w.step(1);
  for (const labor of w.game.registry.table<{ id: string }>('labors').ids()) {
    expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: id, labor, on: labors.includes(labor) }).ok).toBe(true);
  }
  return id;
}

const crafted = (w: TestWorld, recipe: string): Record<string, unknown>[] => w.events('ItemCrafted').filter((e) => e['recipeId'] === recipe);

describe('T-912 a workshop job of a labor its assigned worker lacks is not held for him', () => {
  it('a job of a labor the assigned worker lacks is open to the workers who have it', () => {
    const w = ground('t912-held');
    const mason = w.build('mason', w.index(20, 20, Z), 'granite');
    w.spawnItem('raw_stone', 'granite', w.index(22, 22, Z), 2);
    const engraver = worker(w, 12, ['crafts']);
    const stoneworker = worker(w, 14, ['masonry']);
    // The engraver may be the mason's worker (its memorial slab is a crafts recipe) and has no masonry.
    expect(w.game.world.applyCommand({ type: 'SetWorkshopWorker', workshopId: mason, dwarfId: engraver })).toEqual({ ok: true });
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_stone_block', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
    w.step(2);
    const jobs = w.readers.of<JobsReader>('11');
    const job = jobs.get(w.game.world.entities.get(mason, C.Workshop)!.currentJobId)!;
    expect(job.data['assignedWorker']).toBe(0);
    w.until(() => crafted(w, 'make_stone_block').length > 0, 3000);
    expect(crafted(w, 'make_stone_block')[0]!['crafterId']).toBe(stoneworker);
  });

  it('a job held for the assigned worker who loses its labor is let go and made again for the others', () => {
    const w = ground('t912-lost-labor');
    const mason = w.build('mason', w.index(20, 20, Z), 'granite');
    w.spawnItem('raw_stone', 'granite', w.index(22, 22, Z), 2);
    const builder = worker(w, 12, ['masonry']);
    const other = worker(w, 14, ['masonry']);
    expect(w.game.world.applyCommand({ type: 'SetWorkshopWorker', workshopId: mason, dwarfId: builder })).toEqual({ ok: true });
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_stone_block', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
    // The job is made for the builder; his masonry goes before he claims it.
    w.until(() => w.game.world.entities.get(mason, C.Workshop)!.currentJobId !== 0, 10);
    const jobs = w.readers.of<JobsReader>('11');
    const first = w.game.world.entities.get(mason, C.Workshop)!.currentJobId;
    expect(jobs.get(first)?.data['assignedWorker']).toBe(builder);
    expect(jobs.get(first)?.workerId).toBe(0);
    expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: builder, labor: 'masonry', on: false }).ok).toBe(true);
    w.step(2);
    expect(w.events('JobCancelled').some((e) => e['jobId'] === first && e['reason'] === 'no_labor')).toBe(true);
    const again = jobs.get(w.game.world.entities.get(mason, C.Workshop)!.currentJobId);
    expect(again?.data['assignedWorker']).toBe(0);
    w.until(() => crafted(w, 'make_stone_block').length > 0, 3000);
    expect(crafted(w, 'make_stone_block')[0]!['crafterId']).toBe(other);
  });
});
