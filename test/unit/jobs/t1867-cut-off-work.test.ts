/**
 * T-1867: whether anybody can come to a job was asked when it was made and not again while it stood open. Trees marked while
 * there was a way to them and cut off before anybody came stayed "open" for years, and were never told of as stuck.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { defaultUiState } from '@ui/ui-state';
import type { JobBoard } from '@systems/jobs';
import { BLOCKED_RETRY_TICKS } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;
const Y = Z - 5;

/** Two rooms joined by one tile of passage, a miner in the first with some days of digging there, and rock marked in the second that waits its turn. */
function scene(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  w.digRoom(20, 20, Y, 6, 6);
  w.digRoom(27, 20, Y, 6, 6);
  const gap = w.index(26, 22, Y);
  w.carve(gap, TileKind.Floor);
  const rock = w.index(33, 22, Y);
  w.discover(rock);
  const miner = w.spawnDwarf({ at: w.index(22, 22, Y) });
  for (const labor of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(miner, labor, labor === 'mining');
  const board = world.services.jobs as JobBoard;
  const live = (ticks: number, until: () => boolean = () => false): number => {
    let t = 0;
    for (; t < ticks && !until(); t += 1) {
      for (const need of NEEDS) w.setNeed(miner, need, 0);
      w.step(1);
    }
    return t;
  };
  w.spawnItem('pick', 'iron', w.index(22, 22, Y));
  const nearer = [20, 21, 22, 23, 24, 25].flatMap((x) => [19, 18, 17, 16].map((y) => w.index(x, y, Y)));
  for (const t of nearer) w.discover(t);
  live(2);
  expect(world.applyCommand({ type: 'Designate', kind: 'dig', tiles: nearer, priority: 1 }).ok).toBe(true);
  expect(world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [rock], priority: 9 }).ok).toBe(true);
  live(1);
  const job = () => [...board.jobs.values()].find((j) => j.target.ref === rock);
  const shut = (): void => { world.services.terrain.setKind(gap, TileKind.Wall, 1); };
  const open = (): void => { world.services.terrain.setKind(gap, TileKind.Floor, 1); };
  return { w, world, miner, board, job, live, shut, open, rock };
}

describe('T-1867 work that was cut off after it was marked', () => {
  it('is blocked within the hour after its first, and dug soon after the way is there again', () => {
    const { w, job, live, shut, open } = scene('t1867');
    expect(job()).toMatchObject({ state: 'open' });
    shut();
    live(TICKS_PER_HOUR - 2);
    expect(job(), 'not within the first hour').toMatchObject({ state: 'open' });
    live(TICKS_PER_HOUR + 2);
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'unreachable' });
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    live(TICKS_PER_DAY);
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'unreachable' });
    open();
    expect(live(BLOCKED_RETRY_TICKS + 5, () => job()?.state !== 'blocked')).toBeLessThanOrEqual(BLOCKED_RETRY_TICKS + 1);
    live(TICKS_PER_DAY * 4, () => job() === undefined);
    expect(job(), 'dug').toBeUndefined();
  });

  it('is blocked for want of a worker when nobody has the labor any more', () => {
    const { w, miner, job, live } = scene('t1867-nobody');
    w.setLabor(miner, 'mining', false);
    live(TICKS_PER_HOUR * 2);
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'no_worker' });
  });

  it('stays open while there is a way', () => {
    const { board, job, live } = scene('t1867-way');
    let blocked = 0;
    const block = board.block.bind(board);
    board.block = (j, reason): void => { if (reason === 'unreachable' || reason === 'no_worker') blocked += 1; block(j, reason); };
    live(TICKS_PER_HOUR * 4);
    expect(job()).toBeDefined();
    expect(blocked).toBe(0);
  });

  it('the hint about work without a way is not shown behind doors shut for an alert', () => {
    const { w, world, live, shut } = scene('t1867-hint');
    const ui = defaultUiState(Z);
    const hints = new HintEngine(w.game.registry, ui, new AnnouncementLog(strings, w.game.registry));
    const hours = (n: number): void => {
      for (let k = 0; k < n; k += 1) {
        live(TICKS_PER_HOUR);
        hints.onEvents([{ type: 'HourPassed', hour: 0 }], w.readers);
      }
    };
    shut();
    expect(world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never)).toMatchObject({ ok: true });
    hours(30);
    expect(ui.hintsShown).not.toContain('hint_no_path');
    expect(world.applyCommand({ type: 'SetAlert', level: 'calm' } as never)).toMatchObject({ ok: true });
    hours(1);
    expect(ui.hintsShown).toContain('hint_no_path');
  });
});
