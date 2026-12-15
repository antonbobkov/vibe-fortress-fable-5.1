/**
 * T-1115 (pass 8): the layer cache stamps a layer asked for with its count of asks and keeps, rather
 * than moving it to the end of its map, and lets go of the one with the lowest stamp past its 1024
 * layers: the same layer as when every ask moved it (the least recently asked for or kept).
 */

import { afterEach, describe, expect, it } from 'vitest';
import { LayerCache } from '@render/iso/layer-cache';
import { pass8Switch } from '@render/iso/look-switch';

afterEach(() => {
  pass8Switch.keysOff = false;
});

/** Which of `count` layers a cache still keeps after the same asks and keeps. */
function keptAfter(count: number): boolean[] {
  const cache = new LayerCache(64, 64, 1);
  for (let n = 0; n < count; n += 1) cache.put({ key: `k${n}`, version: 0 });
  // Asked for in an order of their own, one at a version gone (not a hit), then more kept past the cap.
  for (let n = 0; n < count; n += 7) cache.get(`k${n}`, 0);
  cache.get('k3', 1);
  for (let n = 5; n < count; n += 11) cache.get(`k${n}`, 0);
  cache.put({ key: 'k1', version: 2 });
  for (let n = count; n < count + 300; n += 1) cache.put({ key: `k${n}`, version: 0 });
  return Array.from({ length: count + 300 }, (_, n) => cache.peek(`k${n}`) !== undefined);
}

describe('T-1115 the layer cache stamps a layer asked for', () => {
  it('lets go of the same layers as when each layer asked for moved to the end', () => {
    const stamped = keptAfter(1000);
    pass8Switch.keysOff = true;
    const moved = keptAfter(1000);
    expect(stamped).toEqual(moved);
    // Some were let go, the ones asked for again kept longer than the rest.
    expect(stamped.filter((k) => !k).length).toBe(1300 - 1024);
    expect(stamped[0]).toBe(true);
    expect(stamped[1]).toBe(true);
    expect(stamped[2]).toBe(false);
  });
});
