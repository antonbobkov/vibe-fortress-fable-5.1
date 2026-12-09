/**
 * T-971: the sprite raster draws in the projection's basis. `SpriteBasis` is the projection's
 * `IsoBasis`, and the steep bases the atlas draws with are the projection's, built from the
 * `ISO_*` constants of `render/constants.ts`.
 */
import { describe, expect, expectTypeOf, it } from 'vitest';
import { ISO_LEVEL_PX, ISO_OBJECT_PX, ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { ISO_OBJECT_BASIS, ISO_TILE_BASIS, type IsoBasis } from '@render/iso/projection';
import { STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, type SpriteBasis } from '@render/sprites/raster';
import type { SpriteDrawContext } from '@render/sprites/registry';

describe('T-971 the sprite basis from the projection', () => {
  it("is the projection's basis type and values", () => {
    expectTypeOf<SpriteBasis>().toEqualTypeOf<IsoBasis>();
    expectTypeOf<SpriteDrawContext['basis']>().toEqualTypeOf<IsoBasis>();
    expect(STEEP_TILE_BASIS).toBe(ISO_TILE_BASIS);
    expect(STEEP_OBJECT_BASIS).toBe(ISO_OBJECT_BASIS);
  });

  it('is built from the ISO_* constants', () => {
    expect(STEEP_TILE_BASIS).toEqual({ ax: ISO_TILE_W / 2, ay: ISO_TILE_H / 2, bx: -ISO_TILE_W / 2, by: ISO_TILE_H / 2, cx: 0, cy: -ISO_LEVEL_PX });
    expect(STEEP_OBJECT_BASIS).toEqual({ ...STEEP_TILE_BASIS, cy: -ISO_OBJECT_PX });
    expect(Object.isFrozen(STEEP_TILE_BASIS) && Object.isFrozen(STEEP_OBJECT_BASIS)).toBe(true);
  });
});
