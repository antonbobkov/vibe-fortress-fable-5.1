/**
 * T-1601: the screenshot tool's canvas drawn onto itself is drawn from a copy of itself, as a
 * browser's is. The map's painter pans so, and a picture taken after a pan repeated the map.
 */
import { describe, expect, it } from 'vitest';
import { RasterCanvas } from '@app/raster-canvas';

describe('T-1601 a raster canvas drawn onto itself', () => {
  it.each([[3, 0], [-3, 0], [0, 2], [2, -1]])('moves its picture by (%i, %i) whole, repeating nothing', (dx, dy) => {
    const [w, h] = [10, 6];
    const canvas = new RasterCanvas(w, h);
    for (let i = 0; i < w * h; i += 1) canvas.data.set([i, 0, 0, 255], i * 4);
    canvas.ctx.drawImage(canvas, 0, 0, w, h, dx, dy, w, h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const inside = x - dx >= 0 && x - dx < w && y - dy >= 0 && y - dy < h;
        // Where nothing was moved to, the pixel is as it was.
        expect(canvas.data[(y * w + x) * 4], `${x},${y}`).toBe(inside ? (y - dy) * w + x - dx : y * w + x);
      }
    }
  });
});
