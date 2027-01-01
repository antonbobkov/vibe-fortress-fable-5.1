/** Play-test 75: a drawbridge one tile long over a channel was refused for every one of its four edges, and nothing said to make it longer. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { blockedText } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

describe('play-test 75: a bridge too short for its channel', () => {
  it('is told to be longer; one long enough with its hinge over the gap is told to turn', () => {
    const w = new TestWorld({ seed: 'pt75-bridge', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, peril: 1, traits: [] } });
    const gap = w.index(20, 20, Z);
    w.game.world.services.terrain.setKind(gap, TileKind.Open, 0);
    const said = (width: number, height: number, orientation: number): string | null =>
      blockedText({ readers: w.readers, registry: w.game.registry, strings }, 'drawbridge', w.readers.of<BuildingsReader>('14').ghost('drawbridge', gap, orientation, width, height));
    for (const [turn, side] of ['west', 'north', 'east', 'south'].entries()) expect(said(1, 1, turn)).toBe(`its ${side} edge must rest on floor: make it longer, or [r] turns it`);
    expect(said(2, 1, 0)).toBe('its west edge must rest on floor: [r] turns it');
    expect(said(2, 1, 2)).toBeNull();
  });
});
