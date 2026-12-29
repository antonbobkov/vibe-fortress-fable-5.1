/**
 * 13 § Stockpiles: a hospital wants buckets, and a chest takes no container. The bucket stands on the hospital's floor. (It was
 * sent to the chest, set down beside it and sent again, every few seconds for as long as the hall stood.)
 */
import { describe, expect, it } from 'vitest';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;

describe('a bucket for the hospital', () => {
  it('is carried there once, and stands on its floor', () => {
    const w = new TestWorld({ seed: 'hospital-bucket', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    w.spawnDwarf({ at: w.index(48, 24, Z) });
    const hospital = w.zone('hospital', rect(w, 50, 20, Z, 3, 1));
    w.build('chest', w.index(50, 20, Z), 'oak');
    const bucket = w.spawnItem('bucket', 'oak', w.index(46, 24, Z));
    let hauls = 0;
    w.game.world.onEvents((events) => { for (const e of events) if (e.type === 'JobCreated' && e['jobType'] === 'haul_to_stockpile' && e['target'] === bucket) hauls += 1; });
    w.until(() => items.stockpileAt(items.tileOf(bucket)) === hospital && items.get(bucket)?.carriedBy === 0, 2400);
    w.step(1200);
    expect(hauls).toBe(1);
    expect(items.tileOf(bucket)).toBe(w.index(51, 20, Z));
  });
});
