import { describe, it, expect } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLAT_TEST_SPEC } from '@app/headless';
import type { Edge } from '@core/types';
import { generateLocalMap } from '@systems/terrain/generate';
import { VOLCANO_EDGE_DISTANCE } from '@systems/terrain/constants';

const registry = contentRegistry();

describe('T-1417 the volcano stands 20 tiles from every tile of the arrival edge', () => {
  it('on 20 seeds, four of each edge, no arrival-edge tile is nearer than VOLCANO_EDGE_DISTANCE', () => {
    const edges: Edge[] = ['n', 'e', 's', 'w'];
    let placed = 0;
    for (let k = 0; k < 20; k += 1) {
      const arrivalEdge = edges[k % 4] as Edge;
      const spec = { ...FLAT_TEST_SPEC, seed: `volcano-edge-${k}`, traits: [], volcano: true, arrivalEdge };
      const { map, result } = generateLocalMap(spec, registry, { until: 'volcano' });
      if (result.volcano < 0) continue;
      placed += 1;
      const x = result.volcano % map.w;
      const y = Math.floor(result.volcano / map.w);
      let nearest = Infinity;
      for (let i = 0; i < (arrivalEdge === 'n' || arrivalEdge === 's' ? map.w : map.h); i += 1) {
        const ex = arrivalEdge === 'n' || arrivalEdge === 's' ? i : arrivalEdge === 'w' ? 0 : map.w - 1;
        const ey = arrivalEdge === 'w' || arrivalEdge === 'e' ? i : arrivalEdge === 'n' ? 0 : map.h - 1;
        nearest = Math.min(nearest, Math.max(Math.abs(x - ex), Math.abs(y - ey)));
      }
      expect(nearest).toBeGreaterThanOrEqual(VOLCANO_EDGE_DISTANCE);
    }
    expect(placed).toBe(20);
  });
});
