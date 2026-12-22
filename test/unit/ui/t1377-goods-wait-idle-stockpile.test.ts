/**
 * T-1377 (play-test 27): goods that wait for "no stockpile" beside a stockpile that takes nothing
 * (a new one whose preset was never chosen, 13 § Stockpiles) name that stockpile in the goods-wait
 * line, on the wagon's panel and in the hover line, so "no stockpile" does not read as "you have none".
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { goodsWaiting, goodsWaitText } from '@ui/goods-wait';
import { tileContents } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function rectTiles(w: TestWorld, x0: number, y0: number, width: number, height: number): TileIndex[] {
  const out: TileIndex[] = [];
  for (let y = y0; y < y0 + height; y += 1) for (let x = x0; x < x0 + width; x += 1) out.push(w.index(x, y, z));
  return out;
}

describe('T-1377 the goods-wait line names a stockpile that takes nothing', () => {
  it('names it on the panel and the hover line, the others counted, and drops it once its preset is chosen', () => {
    const w = new TestWorld({ seed: 't1377', world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
    const b = w.readers.of<BuildingsReader>('14');
    const items = w.readers.of<ItemsReader>('13');
    const wagon = b.byTag('container').find((id) => b.get(id)?.typeId === 'wagon') as EntityId;
    const centre = items.tileOf(items.inContainer(wagon)[0] as EntityId);
    const cx = w.game.world.map.xOf(centre);
    const cy = w.game.world.map.yOf(centre);
    const line = (short: boolean): string => goodsWaitText(strings, goodsWaiting(w.readers, wagon, b.get(wagon)?.itemId ?? 0), short, w.readers);

    const first = w.zone('stockpile', rectTiles(w, cx - 8, cy + 4, 5, 4));
    w.step(30);
    expect(line(false)).toMatch(/^\d+ goods wait: \d+ have no stockpile that takes them \([^)]*\); Stockpile #1 takes nothing: choose its Preset \[z\]$/);
    expect(tileContents(w.readers, w.game.registry, strings, centre)).toMatch(/ · \d+ goods wait: \d+ no stockpile[^;]*; Stockpile #1 takes nothing$/);

    w.zone('stockpile', rectTiles(w, cx - 8, cy + 10, 3, 3));
    w.step(5);
    expect(line(false)).toMatch(/; Stockpile #1 and 1 other take nothing: choose their Presets \[z\]$/);
    expect(line(true)).toMatch(/; Stockpile #1 and 1 other take nothing$/);

    // A stockpile with a preset is not named; the one still empty is.
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: first, filter: 'food' } as never).ok).toBe(true);
    w.step(5);
    expect(line(false)).toMatch(/; Stockpile #2 takes nothing: choose its Preset \[z\]$/);
  });

  it('says nothing of an empty stockpile when no good waits for want of one', () => {
    const w = new TestWorld({ seed: 't1377-none', world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
    const b = w.readers.of<BuildingsReader>('14');
    const items = w.readers.of<ItemsReader>('13');
    const wagon = b.byTag('container').find((id) => b.get(id)?.typeId === 'wagon') as EntityId;
    const centre = items.tileOf(items.inContainer(wagon)[0] as EntityId);
    const cx = w.game.world.map.xOf(centre);
    const cy = w.game.world.map.yOf(centre);
    const everything = w.zone('stockpile', rectTiles(w, cx - 2, cy + 4, 12, 9));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: everything, filter: 'everything' } as never).ok).toBe(true);
    w.zone('stockpile', rectTiles(w, cx - 8, cy + 14, 3, 3));
    w.step(30);
    expect(goodsWaitText(strings, goodsWaiting(w.readers, wagon, b.get(wagon)?.itemId ?? 0), false, w.readers)).not.toContain('takes nothing');
  });
});
