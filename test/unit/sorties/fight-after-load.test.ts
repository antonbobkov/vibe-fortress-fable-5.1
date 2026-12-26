/** A game saved in the middle of a raid's fight: what the load forgot of it is worked out over the rest of the day, not in one tick (27 § The road). */

import { expect, it, vi } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FilmedFight } from '@app/pocket-film';
import { TICKS_PER_DAY } from '@core/constants';
import { POCKET_TICKS_PER_HALL_TICK } from '@core/pocket';
import type { SortiesSystem } from '@systems/sorties';
import { SEAL_TICKS } from '@systems/sorties/constants';
import { raidHall } from './raid-hall';

it('spreads the fight a load has forgotten, and seals the same end', () => {
  const h = raidHall({ squad: 'copper', minDays: 3 });
  const sortie = (system: SortiesSystem) => system.serialize().sorties![0]!;
  expect(h.send()).toBe('ok');
  h.w.until(() => sortie(h.system()).state === 'away', 2 * TICKS_PER_DAY);
  const left = sortie(h.system()).left!;
  const asked: number[] = [];
  const fought = Reflect.get(FilmedFight.prototype, 'runTo') as (this: FilmedFight, tick: number) => boolean;
  const runTo = vi.spyOn(FilmedFight.prototype, 'runTo').mockImplementation(function (this: FilmedFight, tick: number) {
    asked.push(tick);
    return fought.call(this, tick);
  });
  try {
    const steps = (): number[] => asked.splice(0).filter(Number.isFinite).map((t, k, all) => t - (all[k - 1] ?? 0));
    h.w.step(left + 600 - h.w.game.tick);
    // Nobody loaded: the clock's own pace.
    expect(Math.max(...steps())).toBe(POCKET_TICKS_PER_HALL_TICK);
    const twin = roundTrip(h.w.game, { worldMap: h.world }).game;
    twin.step(SEAL_TICKS - 601);
    const caught = steps();
    // Twice the way in the half of the day that is left.
    expect(Math.max(...caught)).toBeLessThanOrEqual(2 * POCKET_TICKS_PER_HALL_TICK);
    twin.step(2);
    h.w.step(SEAL_TICKS - 599);
    const [a, b] = [sortie(h.system()), sortie(twin.world.scheduler.byId('27') as SortiesSystem)];
    expect(a.result).toBeDefined();
    expect(b).toEqual(a);
    expect(twin.hash()).toBe(h.w.game.hash());
  } finally {
    runTo.mockRestore();
  }
}, 240_000);
