/**
 * The goods that want hauling stand in the set in id order, each once (13 § The "wants hauling" set). A round of `noHome`
 * that went past its end within one items tick put them in out of order; nothing was found in the set again, and each
 * pass entered the same goods anew: by Year 9 one hall's set had 317,586 entries for 1,966 goods, a tick took 65 ms and
 * its saves could not be loaded.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import { NO_HOME_RETURNS_PER_TICK } from '@systems/items/constants';
import type { Hauling } from '@systems/items/hauling';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}
function haulingOf(game: TestWorld['game']): Hauling {
  return (game.world.scheduler.byId('13') as unknown as ItemsSystem).hauling;
}
const range = (from: number, n: number): EntityId[] => Array.from({ length: n }, (_, k) => from + k);

describe('the set of goods that want hauling stays in order', () => {
  it('when a round goes past the end within one tick', () => {
    const h = haulingOf(world('wants-round').game);
    const p = h as unknown as { noHomeReturns(): void; returnSome(): void };
    const n = NO_HOME_RETURNS_PER_TICK + 500;
    h.wants.length = 0;
    h.noHome.length = 0;
    h.noHome.push(...range(100_000, n));
    p.noHomeReturns();
    p.returnSome();
    // The first thousand found no home and wait again; a new notice comes, and the round goes on from the last 500.
    h.noHome.unshift(...h.wants.splice(0));
    p.noHomeReturns();
    p.returnSome();
    expect(h.wants).toEqual([...range(100_000, 500), ...range(100_000 + NO_HOME_RETURNS_PER_TICK, 500)]);
    p.returnSome();
    expect(h.wants).toEqual(range(100_000, n));
  });

  it('a save whose set is out of order and 300,000 entries long loads, each good in it once, and plays on', () => {
    const w = world('wants-save');
    const ids = Array.from({ length: 6 }, (_, k) => w.spawnItem('raw_stone', 'granite', w.index(10 + k, 10, Z)));
    const stockpile = w.zone('stockpile', [20, 21, 22, 23, 24, 25].map((x) => w.index(x, 20, Z)));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: stockpile, filter: 'stone' } as never)).toMatchObject({ ok: true });
    w.spawnDwarf({ at: w.index(12, 12, Z) });
    const h = haulingOf(w.game);
    h.wants.length = 0;
    for (let k = 0; k < 300_000; k += 1) h.wants.push(ids[(k * 5) % 6] as EntityId);
    const game = roundTrip(w.game).game;
    const loaded = haulingOf(game);
    expect(loaded.wants).toEqual([...ids].sort((a, b) => a - b));
    // Saved and loaded once more it is the same world, and the two stay so while the goods go to the stockpile.
    const again = roundTrip(game).game;
    for (let k = 0; k < 1500; k += 1) {
      game.step(1);
      again.step(1);
      for (let n = 1; n < loaded.wants.length; n += 1) expect(loaded.wants[n]).toBeGreaterThan(loaded.wants[n - 1] as number);
    }
    expect(again.hash()).toBe(game.hash());
    const stored = ids.filter((id) => { const at = game.world.entities.get(id, C.Position); return at !== undefined && at.y === 20 && at.x >= 20 && at.x <= 25; });
    expect(stored).toHaveLength(6);
    expect(loaded.wants).toEqual([]);
  });
});
