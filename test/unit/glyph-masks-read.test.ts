/** The glyph shapes are read off a canvas that the browser keeps where it can be read: else a Safari without a working graphics process does not start the game. */

import { expect, it } from 'vitest';
import type { CanvasLike } from '@platform/canvas';
import { readGlyphMasks } from '@render/atlas';

it('asks for a canvas that is there to be read', () => {
  const asked: unknown[] = [];
  const make = (width: number, height: number): CanvasLike => ({
    width, height,
    getContext: (_id: '2d', options?: { readonly willReadFrequently: boolean }) => {
      asked.push(options);
      return { fillText: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) };
    },
  } as unknown as CanvasLike);
  expect(readGlyphMasks(make, ['A', 'B'], 'DeepholmMono')).toHaveLength(2);
  expect(asked).toEqual([{ willReadFrequently: true }]);
});
