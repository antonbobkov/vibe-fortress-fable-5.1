/**
 * T-1847: goods brought to a site or a bench stayed kept for the work when nobody took it up any more: a block five days for
 * a workshop no mason was left for, a bar of iron thirteen days for steel nobody made. After some days they go free.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { JobBoard } from '@systems/jobs';
import { GOODS_KEPT_DAYS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A kiln (three blocks) ordered, one mason, and the first of three single blocks brought to it. */
function scene(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const mason = w.spawnDwarf({ at: w.index(30, 30, Z) });
  for (const labor of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(mason, labor, labor === 'masonry');
  const blocks = [40, 60, 80].map((x) => w.spawnItem('stone_block', 'granite', w.index(x, 30, Z)));
  w.step(1);
  expect(world.applyCommand({ type: 'PlaceBuilding', buildingType: 'kiln', origin: w.index(30, 34, Z), orientation: 0, materialChoice: 'granite' } as never)).toMatchObject({ ok: true });
  const board = world.services.jobs as JobBoard;
  const job = () => [...board.jobs.values()].find((j) => board.typeId(j) === 'build');
  const live = (ticks: number, until: () => boolean = () => false): void => {
    for (let t = 0; t < ticks && !until(); t += 5) {
      for (const need of NEEDS) w.setNeed(mason, need, 0);
      w.step(5);
    }
  };
  const brought = (): readonly EntityId[] => job()?.inputs.flatMap((i) => i.delivered) ?? [];
  live(1500, () => brought().length > 0);
  expect(brought()).toHaveLength(1);
  const first = brought()[0]!;
  const keptFor = (): number => world.entities.get(first, C.Item)!.reservedBy;
  return { w, mason, blocks, board, job, live, brought, first, keptFor };
}

describe('T-1847 goods kept for work that nobody takes up', () => {
  it('go free after some mornings, and the work asks for them anew when somebody does it again', () => {
    const { w, mason, board, job, live, brought, keptFor } = scene('t1847');
    w.setLabor(mason, 'masonry', false);
    board.interrupt(mason, true);
    live(TICKS_PER_DAY * (GOODS_KEPT_DAYS - 1));
    expect(job()?.workerId).toBe(0);
    expect(keptFor(), 'a day or two they are kept').toBe(job()!.id);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    live(TICKS_PER_DAY * 2 + 10);
    expect(keptFor()).toBe(0);
    expect(brought()).toEqual([]);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    w.setLabor(mason, 'masonry', true);
    live(TICKS_PER_DAY * 3, () => job() === undefined);
    expect(job(), 'built').toBeUndefined();
  });

  it('stay with a site that only waits for its next material', () => {
    const { w, blocks, job, live, first, keptFor } = scene('t1847-waits');
    for (const id of blocks) if (id !== first) w.game.world.services.items!.destroy(id, 'test');
    live(TICKS_PER_DAY * (GOODS_KEPT_DAYS + 3));
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'missing_input' });
    expect(keptFor()).toBe(job()!.id);
  });
});
