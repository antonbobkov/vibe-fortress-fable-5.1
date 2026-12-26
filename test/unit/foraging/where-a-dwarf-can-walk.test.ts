/**
 * 09 § Fishing, § Butchery: a fishing zone laid over a river has two banks and a hall may have two butcher's shops.
 * The first of each was the one worked at, though nobody could walk to it, and the other stood idle.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { Job, JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

/** A river from edge to edge at y 20, and the hall's dwarves south of it. */
function hall(): TestWorld {
  const w = new TestWorld({ seed: 'two-banks', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 0; x < w.map.w; x += 1) {
    w.carve(w.index(x, 20, z), TileKind.Open);
    w.carve(w.index(x, 20, z - 1), TileKind.Floor);
    w.setFluid(w.index(x, 20, z - 1), 7);
  }
  // Nobody takes up the butcher's work: the test looks at where it waits.
  w.setLabor(w.spawnDwarf({ at: w.index(12, 26, z), skills: { fishing: 5 } }), 'butchery', false);
  return w;
}
const job = (w: TestWorld, key: string): Readonly<Job> | undefined => w.readers.of<JobsReader>('11').byKey(key);
const takeApart = (w: TestWorld, id: EntityId): void => {
  (w.game.world.scheduler.byId('14') as unknown as { buildings: { remove(id: EntityId): void } }).buildings.remove(id);
};

describe('work goes where a dwarf can walk', () => {
  it('a fishing zone over a river is fished from the near bank', () => {
    const w = hall();
    const near = [11, 12, 13].map((x) => w.index(x, 21, z));
    const zone = w.zone('fishing', [...[11, 12, 13].map((x) => w.index(x, 19, z)), ...near]);
    w.until((t) => job(t, `fish:${zone}`) !== undefined, 200);
    expect(near).toContain(job(w, `fish:${zone}`)?.data['bank']);
    w.until((t) => (job(t, `fish:${zone}`)?.workerId ?? 0) !== 0, 400);
  });

  it('bodies are brought to the shop that can be walked to, and to another when it is taken apart', () => {
    const w = hall();
    const far = w.build('butcher', w.index(12, 10, z));
    const near = w.build('butcher', w.index(20, 30, z));
    const cow = w.spawnTame('cow', w.index(30, 32, z), { sex: 0 });
    killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), cow, 'killed', 0);
    w.until((t) => t.events('CorpseCreated').length === 1, 50);
    const key = `butcher:${String(w.events('CorpseCreated')[0]?.['id'])}`;
    const shop = (): unknown => job(w, key)?.data['workshop'];
    w.until(() => shop() !== undefined, 100);
    expect(shop()).toBe(near);
    // Another is built, and the one it was meant for taken apart: it is brought to the new one.
    const next = w.build('butcher', w.index(26, 36, z));
    takeApart(w, near);
    w.until(() => shop() === next, 100);
    takeApart(w, next);
    takeApart(w, far);
    w.until(() => job(w, key) === undefined, 100);
  });
});
