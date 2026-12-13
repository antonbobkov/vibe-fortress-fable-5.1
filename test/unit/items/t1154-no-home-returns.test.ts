/**
 * T-1154: the goods without a home go back to the wants set `NO_HOME_RETURNS_PER_TICK` an items tick, in id order,
 * after a re-examination (13 § The "wants hauling" set). A fortress whose stockpiles are all full holds some 24,500
 * of them, and a meal eaten from a full stockpile sent every one back at once: one items tick of 90 to 130 ms. They
 * find their homes as they did, a few items ticks later.
 */

import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import type { EntityId } from '@core/types';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { NO_HOME_RETURNS_PER_TICK } from '@systems/items/constants';
import type { Hauling } from '@systems/items/hauling';
import type { ItemsStateV1 } from '@systems/items/state';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;

function sys(w: TestWorld): ItemsSystem {
  return w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
}

type Private = { noHomeReturns(): void; returnSome(): void };

/** A hauling whose `noHome` holds the given ids and whose wants set is empty (ids only: the review moves ids). */
function withNoHome(ids: readonly EntityId[]): Hauling {
  const w = new TestWorld({ seed: 't1154-ids', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const h = sys(w).hauling;
  h.wants.length = 0;
  h.noHome.length = 0;
  h.noHome.push(...ids);
  return h;
}

const range = (from: number, n: number): number[] => Array.from({ length: n }, (_, k) => from + k);

describe('T-1154 the goods without a home go back a number an items tick', () => {
  it('returns NO_HOME_RETURNS_PER_TICK of noHome a tick in id order, and stops when round', () => {
    const n = 2 * NO_HOME_RETURNS_PER_TICK + 500;
    const h = withNoHome(range(100_000, n));
    const p = h as unknown as Private;
    p.noHomeReturns();
    expect(h.wants.length, 'nothing moves before the items tick').toBe(0);
    p.returnSome();
    expect(h.wants).toEqual(range(100_000, NO_HOME_RETURNS_PER_TICK));
    p.returnSome();
    p.returnSome();
    expect(h.wants.length).toBe(n);
    expect(h.noHome.length).toBe(0);
    expect(h.review).toBeNull();
  });

  it('a notice during a review goes on from the next good due and round again to it', () => {
    const n = 2 * NO_HOME_RETURNS_PER_TICK;
    const h = withNoHome(range(100_000, n));
    const p = h as unknown as Private;
    p.noHomeReturns();
    p.returnSome();
    // The first tick's goods found no home and wait again; a new notice comes.
    const first = h.wants.splice(0);
    h.noHome.unshift(...first);
    p.noHomeReturns();
    p.returnSome();
    expect(h.wants, 'the rest first').toEqual(range(100_000 + NO_HOME_RETURNS_PER_TICK, NO_HOME_RETURNS_PER_TICK));
    p.returnSome();
    expect(h.wants.length, 'then round to the start of the lap').toBe(n);
    expect(h.review).toBeNull();
  });

  it('a freed tile sends a good beyond the first ticks\' share to it a few items ticks later, and the review is saved', () => {
    const w = new TestWorld({ seed: 't1154-freed', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const h = sys(w).hauling;
    const apply = (cmd: Record<string, unknown>): void => {
      expect((w.game.world.applyCommand(cmd as never) as { ok: boolean }).ok).toBe(true);
    };
    // A stone stockpile of one tile and a wood stockpile of one tile, each full.
    const stoneSp = w.zone('stockpile', [w.index(10, 10, Z)]);
    apply({ type: 'SetStockpileFilter', zoneId: stoneSp, filter: 'stone' });
    const woodSp = w.zone('stockpile', [w.index(12, 10, Z)]);
    apply({ type: 'SetStockpileFilter', zoneId: woodSp, filter: 'wood' });
    w.spawnItem('raw_stone', 'granite', w.index(10, 10, Z));
    const log = w.spawnItem('log', 'oak', w.index(12, 10, Z));
    // More stone than one items tick returns, and then one log for the wood stockpile, the highest id.
    const tiles = rect(w, 20, 20, Z, 40, 40);
    for (let k = 0; k < NO_HOME_RETURNS_PER_TICK + 200; k += 1) w.spawnItem('raw_stone', 'granite', tiles[k] as number);
    const wood = w.spawnItem('log', 'oak', w.index(15, 15, Z));
    w.step(20);
    expect(items.haulState(wood)).toBe('full');
    expect(h.noHome.length).toBeGreaterThan(NO_HOME_RETURNS_PER_TICK);
    // The log is taken: the wood stockpile has room again.
    w.game.world.services.items?.consume(log, items.get(log)?.count ?? 1);
    const jobs = w.game.world.services.jobs;
    // The items tick that finds the room: the first share of the goods goes back, all stone.
    const notice = w.until(() => !h.full.includes(woodSp), 20);
    expect(notice).toBeLessThan(20);
    expect(jobs.exists(`haul:${wood}`), 'the first items tick returns the lowest ids, all stone').toBe(false);
    expect(h.review).not.toBeNull();
    // Saved and loaded mid-review, the review goes on where it was.
    expect((sys(w).serialize() as ItemsStateV1).noHomeReview).toEqual(h.review);
    const resumed = roundTrip(w.game).game;
    expect(resumed.hash()).toBe(w.hash());
    const waited = w.until(() => jobs.exists(`haul:${wood}`), 40);
    expect(waited, 'within a few items ticks').toBeLessThan(40);
    expect(h.review).toBeNull();
    expect(sys(w).serialize().noHomeReview).toBeUndefined();
    resumed.step(waited);
    expect(resumed.hash()).toBe(w.hash());
  });
});
